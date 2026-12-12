import base64
import io
import json
import unittest
import wave

import numpy as np

from build_physics import DIST, TAKES, rms
from physics import HIGH, LOW, RATE, SAMPLES, model


class PhysicsTests(unittest.TestCase):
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
