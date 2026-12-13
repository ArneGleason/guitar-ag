import base64
import io
import json
import unittest
import wave

import numpy as np

from build_physics import DIST, TAKES, rms
from harbour import BAR, BPM, FRAMES, SCORE, TUNING, holds, magnetic_area, string_track
from physics import HIGH, LOW, LENGTH, NECK, RATE, SAMPLES, energy_drag, free_motion, model, modes, system
from physics import beat_curve, settling_motion
from strings import BEATS, REGIONS, SUSTAIN, VARIANTS
from pick import GESTURE, PHRASE_SAMPLES, Stroke, contact, pluck, repick
from identity import COUNT, FRETTED, PLACEMENT, POSITIONS, TONE_POSITIONS, fretted


class PhysicsTests(unittest.TestCase):
    def test_harbour_score(self):
        self.assertEqual(magnetic_area(10,10),1.)
        self.assertEqual(magnetic_area(20,20),4.)
        self.assertAlmostEqual(magnetic_area(10*np.sqrt(7),10),2.)
        self.assertEqual(FRAMES,8*BAR)
        self.assertEqual(FRAMES*BPM,32*60*RATE)
        attacks = []
        for i in range(6):
            for fret,start,stop,gesture in holds(i):
                self.assertTrue(0 <= fret <= 5)
                self.assertEqual(gesture[0][0],0)
                times = [t for t,*_ in gesture]
                self.assertTrue(np.all(np.diff(times)>0))
                self.assertLess(start+times[-1],stop)
                attacks.extend((start+t)%FRAMES for t in times)
        self.assertEqual(len(attacks),80)
        self.assertEqual(len(set(attacks)),len(attacks))
        self.assertEqual(sum(stop>FRAMES for i in range(len(TUNING))
                             for _,_,stop,_ in holds(i)),2)

    @unittest.skipUnless((DIST/'Guitar-AG-Physics.html').exists(), 'Build the listening page first')
    def test_harbour_loop(self):
        page = (DIST/'Guitar-AG-Physics.html').read_text(encoding='utf8')
        data = json.loads(page.split('const harbourLoop=',1)[1].split('\n',1)[0])
        self.assertEqual(data['chords'],[name for name,_,_ in SCORE])
        renders = data['renders']
        self.assertEqual(set(renders),{'0','25','50','75','100'})
        for key in ('audio','magnetic','raw'):
            previous = None
            for depth in range(0,101,25):
                binary = base64.b64decode(renders[str(depth)][key])
                with wave.open(io.BytesIO(binary)) as w:
                    self.assertEqual((w.getframerate(),w.getnchannels(),w.getnframes()),
                                     (RATE,1,FRAMES))
                    x = np.frombuffer(w.readframes(FRAMES),'<i2')/32768.
                self.assertAlmostEqual(rms(x),.085,places=5)
                self.assertLess(abs(x).max(),.86)
                if previous is not None:
                    self.assertGreater(rms(previous-x),.001)
                    self.assertLess(abs(20*np.log10(rms((previous+x)/2)/.085)),.02)
                previous = x
        data = renders['50']
        audio = base64.b64decode(data['audio'])
        self.assertEqual(audio,(DIST/'Glass-Harbour.wav').read_bytes())
        with wave.open(io.BytesIO(audio)) as w:
            self.assertEqual((w.getframerate(),w.getnchannels(),w.getnframes()),(RATE,1,FRAMES))
            mix = np.frombuffer(w.readframes(FRAMES),'<i2')/32768.
        self.assertLess(abs(mix).max(),.86)
        with wave.open(io.BytesIO(base64.b64decode(data['raw']))) as w:
            self.assertEqual((w.getframerate(),w.getnframes()),(RATE,FRAMES))
            raw = np.frombuffer(w.readframes(FRAMES),'<i2')/32768.
        self.assertLess(abs(raw).max(),.86)
        self.assertAlmostEqual(rms(mix),rms(raw),places=5)
        self.assertGreater(rms(mix-raw),.01)
        other = base64.b64decode(data['magnetic'])
        self.assertEqual(other,(DIST/'Glass-Harbour-Core-Wrap.wav').read_bytes())
        with wave.open(io.BytesIO(other)) as w:
            self.assertEqual((w.getframerate(),w.getnframes()),(RATE,FRAMES))
            magnetic = np.frombuffer(w.readframes(FRAMES),'<i2')/32768.
        self.assertAlmostEqual(rms(mix),rms(magnetic),places=5)
        self.assertGreater(rms(mix-magnetic),.005)
        self.assertLess(abs(mix[0]-mix[-1]),np.percentile(abs(np.diff(mix)),95))
        for bar in np.split(mix,8):
            self.assertGreater(rms(bar),.04)
        # Check that the final G-string hold wraps into the next section.
        g = string_track(3)
        self.assertGreater(rms(g[:RATE//5]),.001)
        self.assertGreater(rms(g[-RATE//5:]),.001)

    def test_beat_rate_and_phase(self):
        t = np.linspace(0, 1, 100001)
        for tau in (BEATS['slow'], BEATS['settle']):
            delay, drift = beat_curve(t, tau)
            self.assertEqual(delay[0], 0.)
            self.assertEqual(drift[0], 0.)
            self.assertTrue(np.all(np.diff(drift) <= 0))
            self.assertAlmostEqual(1+drift[-1], .125, places=3)
            np.testing.assert_allclose(np.gradient(delay, t)[1:-1], drift[1:-1], atol=5e-7)
        self.assertLess(1+beat_curve(.03, BEATS['slow'])[1], .14)
        self.assertGreater(1+beat_curve(.03, BEATS['settle'])[1], .8)

    def test_settling_pairs(self):
        # Isolate the eighth upper pole. Check relative phase against a
        # known partner and velocity against the displacement derivative.
        freq = np.r_[100*np.arange(1,18),100*np.arange(4,17)+8]
        poles = -.5 + 2j*np.pi*freq
        weights = np.zeros_like(poles)
        weights[freq==808] = poles[freq==808]
        rate = 4*RATE
        side,(v,x) = settling_motion(poles, weights, rate, rate, .125)
        np.testing.assert_array_equal(freq[side], freq[17:])
        self.assertAlmostEqual(x[0],1)
        self.assertAlmostEqual(v[0],-.5)
        t = np.arange(rate)/rate
        phase = 2*np.pi*(801*t + 7*.125*(1-np.exp(-t/.125)))
        np.testing.assert_allclose(x,np.cos(phase)*np.exp(-.5*t),atol=1e-10)
        self.assertLess(rms(np.gradient(x,1/rate)[1:-1]-v[1:-1])/rms(v),.0002)

    def test_split_mode_participation(self):
        for plane in (0,1):
            base = modes(HIGH, .06, .8, plane)
            split = modes(HIGH, .06, .8, plane, split=True)
            n = len(base[0])
            np.testing.assert_array_equal(base[0],split[0][:n])
            self.assertEqual(len(split[0])-n,13)
            self.assertTrue(np.all(split[0][n:]>base[0][3:16]))
            self.assertTrue(np.all(split[0][n:]<base[0][4:17]))
            for index in (1,3,4):
                a,b = base[index],split[index]
                np.testing.assert_array_equal(a[:3],b[:3])
                np.testing.assert_allclose(a[3:16]**2,b[3:16]**2+b[n:]**2)
                half = modes(HIGH, .06, .8, plane, split=.5)[index]
                np.testing.assert_allclose(half[n:]**2,.11*a[3:16]**2)

    @unittest.skipUnless((DIST/'Guitar-AG-Physics.html').exists(), 'Build the listening page first')
    def test_string_explorer(self):
        page = (DIST/'Guitar-AG-Physics.html').read_text(encoding='utf8')
        data = json.loads(page.split('const stringBank=',1)[1].splitlines()[0])
        keys = {'40/40','64/64'}
        for name,(opens,pitches) in REGIONS.items():
            self.assertEqual(data['regions'][name],[list(opens),list(pitches)])
            for midi in opens:
                for pitch in pitches:
                    self.assertTrue(1<=pitch-midi<=22)
                    keys.add(f'{midi}/{pitch}')
        self.assertEqual(len(keys),20)
        self.assertEqual(set(data['clips']),keys)
        self.assertEqual(len({v for group in data['clips'].values() for v in group.values()}),220)
        for key,group in data['clips'].items():
            hz = 440*2**((int(key.split('/')[1])-69)/12)
            self.assertEqual(set(group),set(VARIANTS))
            for audio in group.values():
                with wave.open(io.BytesIO(base64.b64decode(audio))) as w:
                    self.assertEqual((w.getframerate(),w.getnchannels(),w.getsampwidth()),(RATE,1,2))
                    self.assertEqual(w.getnframes(),SUSTAIN)
                    x = np.frombuffer(w.readframes(SUSTAIN),'<i2')/32768.
                self.assertLess(abs(x).max(),.86)
                self.assertAlmostEqual(rms(x[1323:19845]),.085,places=4)
                spectrum = abs(np.fft.rfft(x*np.hanning(len(x))))
                i = round(1.9*hz)
                peak = (i+np.argmax(spectrum[i:round(2.1*hz)]))/2
                self.assertLess(abs(1200*np.log2(peak/hz)),8,key)

    def test_repick_uses_both_motion_coordinates(self):
        string, length = fretted(45,5)
        planes = [system([string], 'down', i, .19, False, length=length) for i in range(2)]
        _, q, v, _ = contact(planes, Stroke())
        states = []
        for j,(k,loss,_,sensor) in enumerate(planes):
            args = (k,loss,sensor,np.r_[q[j],v[j]],4,0.)
            full = free_motion(*args, samples=500)
            left, boundary = free_motion(*args, until_contact=991)
            right, _ = free_motion(k,loss,sensor,boundary,4,0.,until_contact=1009)
            np.testing.assert_allclose(np.hstack((left,right)),full,atol=1e-10)
            states.append(boundary)
        state = np.stack(states)
        attack, _, _, force = contact(planes, Stroke(), state=state, approach=530)
        sensor = np.stack([p[3] for p in planes])
        pos, vel = np.split(state,2,axis=1)
        np.testing.assert_allclose(attack[:,0], [np.sum(vel*sensor),np.sum(pos*sensor)])
        self.assertEqual(force[0],0)
        self.assertGreater(force.max(),.6)
        # With identical strokes, the second strike must still differ from a restart.
        x = repick(string,length,.14,.19,gesture=(GESTURE[0],(2,*GESTURE[0][1:])))
        single = pluck(string,'down',PHRASE_SAMPLES,pickup=.19,length=length)
        np.testing.assert_allclose(x[:RATE//5],single[:RATE//5],atol=1e-9)
        start = RATE//4
        self.assertGreater(rms(x[start:start+4410]-single[:4410]), .1*rms(single[:4410]))

    @unittest.skipUnless((DIST/'Guitar-AG-Physics.html').exists(), 'Build the listening page first')
    def test_tone_bank(self):
        page = (DIST/'Guitar-AG-Physics.html').read_text(encoding='utf8')
        trials = json.loads(page.split('const toneBank=',1)[1].splitlines()[0])
        self.assertEqual(set(trials), {item[0] for item in PLACEMENT})
        np.testing.assert_allclose(TONE_POSITIONS['Midpoint'], (.105,.125))
        levels = []
        for group in trials.values():
            self.assertEqual(set(group),set(TONE_POSITIONS))
            self.assertEqual(len({clip for pair in group.values() for clip in pair}),10)
            for pair in group.values():
                for clip in pair:
                    with wave.open(io.BytesIO(base64.b64decode(clip))) as w:
                        self.assertEqual((w.getframerate(),w.getnchannels(),w.getsampwidth()),(RATE,1,2))
                        self.assertEqual(w.getnframes(),PHRASE_SAMPLES)
                        x = np.frombuffer(w.readframes(PHRASE_SAMPLES),'<i2')/32768.
                    self.assertEqual((x[0],x[-1]),(0,0))
                    self.assertLess(abs(x).max(),.86)
                    levels.append(20*np.log10(rms(x[:2*RATE])))
                    for step,*_ in GESTURE:
                        onset = round(step*RATE/8)
                        self.assertGreater(rms(x[onset:onset+4000]),.01)
        self.assertLess(np.ptp(levels),.01)

    def test_contact_releases_a_moving_string(self):
        for string in [LOW, HIGH]:
            planes = [system([string], 'down', i, NECK, False) for i in range(2)]
            attack, q, v, force = contact(planes, Stroke())
            self.assertEqual(attack.shape, (2,len(force)))
            self.assertTrue(np.all(force >= 0))
            self.assertGreater(force.max(), .60)
            self.assertLess(force.max(), .72)
            self.assertLess(force[-1], .2*force.max())
            self.assertGreater(np.linalg.norm(q), 1.e-7)
            self.assertGreater(np.linalg.norm(v), .001)
            self.assertGreater(rms(attack[0]), .001)
            # Pickup location cannot feed back into the mechanical release.
            other = [system([string], 'down', i, .14, False) for i in range(2)]
            _, q2, v2, _ = contact(other, Stroke())
            np.testing.assert_array_equal(q,q2)
            np.testing.assert_array_equal(v,v2)
        with self.assertRaises(ValueError):
            pluck(HIGH, 'up', COUNT, pickup=.19, length=LENGTH, stroke=Stroke(speed=0))

    def test_fretted_geometry(self):
        for midi in (40,45,50,55,59,64):
            string, length = fretted(midi, 0)
            octave, short = fretted(midi, 12)
            self.assertEqual(length, 2*short)
            self.assertAlmostEqual(octave.hz, 2*string.hz, places=10)
            self.assertEqual(octave.stiffness, 4*string.stiffness)

    @unittest.skipUnless((DIST/'Guitar-AG-Physics.html').exists(), 'Build the listening page first')
    def test_placement_bank(self):
        page = (DIST/'Guitar-AG-Physics.html').read_text(encoding='utf8')
        trials = json.loads(page.split('const placementBank=',1)[1].splitlines()[0])
        if not trials:
            self.assertNotIn('Guitar-TECHS DI',page.split('const identityBank=',1)[1].splitlines()[0])
            self.skipTest('Build with P1 for placement comparisons')
        self.assertEqual(set(trials), {item[0] for item in PLACEMENT})
        self.assertTrue(set(trials).isdisjoint(item[0] for item in FRETTED))
        self.assertEqual(set(POSITIONS.values()),{(x,y) for x in (.07,.14) for y in (.06,.19)})
        for group in trials.values():
            self.assertEqual(set(group), set(POSITIONS)|{'Recorded DI'})
            self.assertEqual(len({clip for pair in group.values() for clip in pair}),10)
            levels = []
            for pair in group.values():
                for i,clip in enumerate(pair):
                    with wave.open(io.BytesIO(base64.b64decode(clip))) as w:
                        self.assertEqual((w.getframerate(),w.getnchannels(),w.getsampwidth()),(RATE,1,2))
                        self.assertEqual(w.getnframes(),COUNT)
                        x = np.frombuffer(w.readframes(COUNT),'<i2')/32768.
                    self.assertEqual((x[0],x[-1]),(0,0))
                    self.assertLess(abs(x).max(),.86)
                    levels.append(20*np.log10(rms(x[1323:19845])))
                    if i == 0:
                        first = np.flatnonzero(abs(x)>=.1*abs(x).max())[0]
                        self.assertLessEqual(abs(first-round(.007*RATE)),2)
            self.assertLess(np.ptp(levels),.01)

    @unittest.skipUnless((DIST/'Guitar-AG-Physics.html').exists(), 'Build the listening page first')
    def test_identity_bank(self):
        page = (DIST/'Guitar-AG-Physics.html').read_text(encoding='utf8')
        trials = json.loads(page.split('const identityBank=',1)[1].splitlines()[0])
        self.assertIn(len(trials), (4, 4+len(FRETTED)))
        for title, group in trials.items():
            self.assertEqual(len(group),3)
            if 'Model only' not in title:
                self.assertIn('Moving pick', group)
                self.assertEqual(sum(name.endswith(' DI') for name in group),1)
            self.assertEqual(len({pair[0] for pair in group.values()}),3)
            levels = []
            for pair in group.values():
                self.assertEqual(len(pair),2)
                ranges = []
                for clip in pair:
                    with wave.open(io.BytesIO(base64.b64decode(clip))) as w:
                        self.assertEqual((w.getframerate(),w.getnchannels(),w.getsampwidth()),(RATE,1,2))
                        self.assertEqual(w.getnframes(),COUNT)
                        x = np.frombuffer(w.readframes(COUNT),'<i2')/32768.
                    self.assertEqual((x[0],x[-1]),(0,0))
                    self.assertLess(abs(x).max(),.86)
                    self.assertGreater(abs(x[:RATE//50]).max(),.02)
                    levels.append(20*np.log10(rms(x[1323:19845])))
                    ranges.append(abs(np.log(rms(x[1500:6000])/rms(x[-11025:-2205]))))
                self.assertLess(ranges[1],ranges[0])
            self.assertLess(np.ptp(levels),.01)

    def test_energy_drag(self):
        # One mode with E0(t) = exp(-2t) joules and k = 2 per joule-second.
        poles = np.array([-1+2000j])
        velocity = np.array([[np.sqrt(.5)]])
        scale, loss = energy_drag(poles, velocity, 2., 2000, 4001)
        t = np.arange(len(scale))/2000
        expected = 1/np.sqrt(3 - 2*np.exp(-2*t))
        np.testing.assert_allclose(scale, expected)
        np.testing.assert_allclose(loss, 2*np.exp(-2*t)*expected**2)
        self.assertTrue(np.all(np.diff(loss) < 0))
        with self.assertRaises(ValueError):
            model([HIGH], 'up', energy_loss=-1)
        with self.assertRaises(ValueError):
            model([LOW,HIGH], 'up', energy_loss=5800)

    def test_field_linear_limit(self):
        # Check release timing and gain through the oversampled path.
        params = dict(release_samples=7, pickup=.19, neck_mode=True)
        linear = model([HIGH], 'up', **params)
        weak = model([HIGH], 'up', field_gradient=1e-6, **params)
        self.assertLess(rms((weak-linear)[100:-100])/rms(linear), .0001)
        with self.assertRaises(ValueError):
            model([LOW,HIGH], 'up', field_gradient=1600.)

    def test_independent_sum(self):
        a = model([LOW], 'up') + model([HIGH], 'up')
        np.testing.assert_allclose(a, model([LOW, HIGH], 'up'), rtol=0, atol=1e-8)

    def test_energy_reaches_unpicked_string_only_through_shared_support(self):
        for quiet in (0, 1):
            args = dict(muted=(quiet,), listen=quiet)
            isolated = model([LOW, HIGH], 'up', **args)
            coupled = model([LOW, HIGH], 'up', shared=True, **args)
            self.assertLess(rms(isolated), 1e-9)
            self.assertGreater(rms(coupled), 1e-5)

    def test_polarization(self):
        for string in [LOW, HIGH]:
            one = model([string], 'down', axes=1)
            two = model([string], 'down', axes=2)
            self.assertTrue(np.isfinite(two).all())
            self.assertEqual(len(two), SAMPLES)
            self.assertLess(rms(two[-RATE:]), rms(two[:RATE]))
            self.assertGreater(rms(one/rms(one) - two/rms(two)), .01)

    @unittest.skipUnless((DIST/'Guitar-AG-Physics.html').exists(), 'Build local page for capture checks')
    def test_page(self):
        page = (DIST/'Guitar-AG-Physics.html').read_text(encoding='utf8')
        bank = json.loads(page.split('const bank=', 1)[1].splitlines()[0])
        self.assertEqual(set(bank), set(TAKES) | {'pair'})
        levels = []
        signals = {}
        for name, group in bank.items():
            expected = {'real','shared','independent'} if name=='pair' else {'real','bare','moved','single','dual'}
            if name.startswith('high-'):
                expected.update(('quick', 'quickLoss'))
                expected.update(f'loss{i}' for i in range(1,6))
                expected.update(('bridgeward','bridgewardNeck','originalNeck'))
                expected.update(('field','planeLoss','fieldLoss','energyLoss'))
            self.assertEqual(set(group), expected)
            for version, audio in group.items():
                with wave.open(io.BytesIO(base64.b64decode(audio))) as w:
                    self.assertEqual((w.getframerate(),w.getnchannels(),w.getsampwidth()), (RATE,1,2))
                    self.assertEqual(w.getnframes(),round(RATE*(3.85 if name=='high-down' else 5)))
                    x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(float) / 32768
                levels.append(20*np.log10(rms(x[round(.03*RATE):round(.45*RATE)])))
                self.assertGreater(abs(x[:RATE//100]).max(), .01)
                self.assertLess(abs(x).max(), .89)
                self.assertEqual(x[0], 0)
                self.assertEqual(x[-1], 0)
                signals[name,version] = x
        self.assertLess(np.ptp(levels), .01)
        # Compare with the player's two preferred models, independent of R.
        new = signals['high-up','energyLoss']
        attack = signals['high-up','fieldLoss']
        sustain = signals['high-up','field']
        peak = lambda x: abs(x[:RATE//20]).max()
        self.assertLess(abs(20*np.log10(peak(new)/peak(attack))), .3)
        for start in [1, 2, 3]:
            window = slice(start*RATE-RATE//10,start*RATE+RATE//10)
            self.assertLess(abs(20*np.log10(rms(new[window])/rms(sustain[window]))), .8)
        for a,b in [('bridgewardNeck','field'),('planeLoss','fieldLoss')]:
            attack = slice(0, RATE//20)
            self.assertGreater(abs(signals['high-up',b][attack]).max(),
                               1.15*abs(signals['high-up',a][attack]).max())
        for a,b in [('bridgewardNeck','planeLoss'),('field','fieldLoss')]:
            body = slice(round(.9*RATE),round(1.1*RATE))
            self.assertLess(rms(signals['high-up',b][body]), .85*rms(signals['high-up',a][body]))
        # Allow independent per-clip gains and 16-bit quantisation.
        for solo, pair in [('real','real'), ('dual','independent')]:
            mix = signals['pair',pair]
            sources = np.stack([signals['low-up',solo], signals['high-up',solo]], axis=1)
            gains = np.linalg.lstsq(sources,mix,rcond=None)[0]
            self.assertTrue(np.all(gains>0))
            self.assertLess(rms(mix - sources@gains), .00005)
        self.assertFalse(np.array_equal(signals['pair','shared'], signals['pair','independent']))
        # Check the direction of change, without using the reference as a target.
        def upper(x, start, length):
            band = x[start:start+length] * np.hanning(length)
            power = abs(np.fft.rfft(band))**2
            return power[np.fft.rfftfreq(length, 1/RATE) > 3000].sum()/power.sum()
        for key in ('high-up', 'high-down'):
            old, quick, loss = [signals[key,s] for s in ('dual','quick','quickLoss')]
            self.assertGreater(upper(quick,0,1103), upper(old,0,1103))
            self.assertLess(upper(loss,RATE,RATE//4), upper(quick,RATE,RATE//4))
            ladder = [quick, *(signals[key,f'loss{i}'] for i in range(1,6)), loss]
            early = [upper(x,0,1103) for x in ladder]
            self.assertLess(max(early)/min(early), 1.05)
            body = [upper(x,round(.35*RATE),round(.30*RATE)) for x in ladder]
            self.assertTrue(np.all(np.diff(body)<0), (key,body))
            # Probe the two physical controls without matching a reference.
            def relative_db(label, harmonic, time):
                i = round(time*RATE)
                x = signals[key,label][i-2205:i+2205]
                p = abs(np.fft.rfft(x*np.hanning(len(x))))**2
                f = np.fft.rfftfreq(len(x),1/RATE)
                power = lambda h: p[abs(f-329.63*h)<65].sum()
                return 10*np.log10(power(harmonic)/power(1))
            self.assertGreater(relative_db('bridgeward',4,.08)-relative_db('loss3',4,.08),8)
            for a,b in [('loss3','originalNeck'),('bridgeward','bridgewardNeck')]:
                self.assertLess(abs(relative_db(a,2,.08)-relative_db(b,2,.08)),2)
                self.assertGreater(relative_db(a,2,1)-relative_db(b,2,1),8)


if __name__ == '__main__':
    unittest.main()
