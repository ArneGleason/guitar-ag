"""Build the private, standalone DI listening page. Run from any directory."""
import argparse
import base64
import io
import json
import subprocess
import tempfile
import wave
from dataclasses import replace
from pathlib import Path

import numpy as np

from identity import TECHS, placement_trials, tone_trials, trials
from harbour import harbour
from strings import string_trials
from physics import HIGH, LOW, NECK, RATE, SAMPLES, model

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BUILD = ROOT / 'build-vs2022-x64'
DIST = ROOT / 'dist'
# Final sustained picks in the existing Plan 0109 Wolfgang sessions. The last
# downstroke on high E has only four seconds. Never stretch or loop the tail.
TAKES = {
    'low-down': (2, 13.299229, 5.0),
    'low-up': (2, 15.312109, 5.0),
    'high-up': (1, 4.986485, 5.0),
    'high-down': (2, 5.934150, 3.85),
}


def read(path, onset, seconds):
    with wave.open(str(path)) as w:
        if w.getframerate() != RATE or w.getsampwidth() != 3:
            raise ValueError(f'Expected 44.1 kHz PCM24: {path}')
        n = round(seconds*RATE)
        w.setpos(round(onset*RATE))
        raw = w.readframes(n)
        if len(raw) != n*w.getnchannels()*3:
            raise ValueError(f'Truncated note: {path}')
        b = np.frombuffer(raw, np.uint8).reshape(n, w.getnchannels(), 3)[:, 0].astype(np.int32)
        samples = ((b[:, 0] + (b[:, 1] << 8) + (b[:, 2] << 16)) << 8) / 2**31
        if abs(samples).max() >= .99999:
            raise ValueError(f'Clipped input: {path}')
        return samples


def engine(exe, pitch, direction, pickup, temp):
    # 500 ticks/quarter, 120 BPM. Pre-roll for controls to settle.
    mid = temp / 'pluck.mid'
    wav = temp / 'pluck.wav'
    # Variable-length deltas for 250 and 5500 ticks.
    track = bytes([0,255,81,3,7,161,32,129,122,144,pitch,100,170,124,128,pitch,0,0,255,47,0])
    mid.write_bytes(b'MThd' + bytes([0,0,0,6,0,0,0,1,1,244]) + b'MTrk'
                    + len(track).to_bytes(4,'big') + track)
    subprocess.run([str(exe), '--midi', str(mid), '--output', str(wav),
        '--sample-rate','44100','--input-octave','midi','--gain','0.15',
        '--player-feel','0','--strum-speed','0','--pick-stroke',direction,
        '--pick-texture','0','--legacy-attack-modes','0','--legacy-additive-pick-mix','0',
        '--legacy-contact-layer','0','--legacy-pick-transient','0',
        '--legacy-pluck-position','0.14','--pickup-model','1',
        '--pickup-position',str((pickup-.055)/.28),'--tail-seconds','0.1'],
        check=True, stdout=subprocess.DEVNULL, timeout=20)
    return read(wav, .25, 5)


def rms(x):
    return float(np.sqrt(np.mean(x*x)))


def encode(x):
    with io.BytesIO() as output:
        with wave.open(output, 'wb') as w:
            w.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
            w.writeframes(np.rint(32767*x).astype('<i2').tobytes())
        return base64.b64encode(output.getvalue()).decode('ascii')


def build(root, exe, techs=TECHS):
    groups = {}
    with tempfile.TemporaryDirectory() as tmp:
        for key, (take, onset, seconds) in TAKES.items():
            part, direction = key.split('-')
            string, pitch = (LOW, 40) if part == 'low' else (HIGH, 64)
            path = root / 'sessions' / f'{part}-e-eval-ringing-{direction}' / f'take-{take:03d}.wav'
            ref = read(path, onset, seconds)
            n = len(ref)
            groups[key] = {
                'real': ref,
                'bare': engine(exe, pitch, direction, .335, Path(tmp))[:n],
                'moved': engine(exe, pitch, direction, NECK, Path(tmp))[:n],
                'single': model([string], direction, axes=1)[:n],
                'dual': model([string], direction)[:n],
            }
            if part == 'high':
                # Re-solve the same physical string at each loss setting.
                for step in range(7):
                    label = {0: 'quick', 6: 'quickLoss'}.get(step, f'loss{step}')
                    loss = .002 * step
                    groups[key][label] = model([replace(HIGH, extra_loss=loss)],
                                               direction, release_samples=7)[:n]
                # Hold 07's midpoint fixed across the pickup and nut tests.
                for label, pickup, neck_mode in [('bridgeward', .190, False),
                                                  ('bridgewardNeck', .190, True),
                                                  ('originalNeck', NECK, True)]:
                    groups[key][label] = model([replace(HIGH, extra_loss=.006)],
                                               direction, release_samples=7,
                                               pickup=pickup, neck_mode=neck_mode)[:n]
                # Keep test 09 B as the fourth corner of a two-by-two trial.
                for label, gradient, loss, drag in [('field', 1600., 0., 0.),
                                                    ('planeLoss', 0., .60, 0.),
                                                    ('fieldLoss', 1600., .60, 0.),
                                                    ('energyLoss', 1600., 0., 5800.)]:
                    groups[key][label] = model([replace(HIGH, extra_loss=.006)],
                                               direction, release_samples=7,
                                               pickup=.190, neck_mode=True,
                                               field_gradient=gradient, primary_loss=loss,
                                               energy_loss=drag)[:n]

    # No staggering, tuning correction or processing on individual captures.
    # Preserve their recorded relative level. The physical sum uses the same
    # two signals and relative levels as the single-string calculations.
    low, high = groups['low-up'], groups['high-up']
    groups['pair'] = {
        'real': low['real'] + high['real'],
        'independent': low['dual'] + high['dual'],
        'shared': model([LOW, HIGH], 'up', shared=True),
    }
    # Static gain per clip, matched over the initial body. No follower,
    # compressor, time warp, EQ or matching of decay contours.
    gains = {}
    for key, group in groups.items():
        for name, x in group.items():
            if not np.isfinite(x).all() or rms(x[:RATE//2]) < 1e-7:
                raise ValueError(f'Invalid signal: {key}/{name}')
            gains[key,name] = 1/rms(x[round(.03*RATE):round(.45*RATE)])
    peak = max(abs(x).max()*gains[key,name] for key,g in groups.items() for name,x in g.items())
    scale = min(.1, .88/peak)
    print(f'Body level {20*np.log10(scale):.1f} dBFS, max peak {20*np.log10(scale*peak):.1f} dBFS')
    data = {}
    for key, group in groups.items():
        data[key] = {}
        for name,x in group.items():
            x = x * (scale*gains[key,name])
            x[:22] *= np.linspace(0,1,22)
            x[-661:] *= np.linspace(1,0,661)
            data[key][name] = encode(x)
    return data, trials(groups, techs, encode)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--capture-root', type=Path, default=Path.home()/'Documents'/'Guitar AG Reference Captures')
    parser.add_argument('--renderer', type=Path, default=BUILD/'GuitarAGOfflineRender_artefacts'/'Release'/'GuitarAGOfflineRender.exe')
    parser.add_argument('--techs-root', type=Path, default=TECHS)
    args = parser.parse_args()
    clips, identity = build(args.capture_root, args.renderer, args.techs_root)
    html = (HERE/'physics.html').read_text(encoding='utf8')
    page = html.replace('/*AUDIO*/{}',json.dumps(clips,separators=(',',':')))
    if page == html:
        raise ValueError('Missing embedded audio slot')
    if '/*TRIALS*/{}' not in page:
        raise ValueError('Missing blind trials slot')
    page = page.replace('/*TRIALS*/{}',json.dumps(identity,separators=(',',':')))
    page = page.replace('/*IDENTITY_JS*/', (HERE/'identity.js').read_text(encoding='utf8'))
    placement = placement_trials(args.techs_root, encode)
    page = page.replace('/*PLACEMENT*/{}',json.dumps(placement,separators=(',',':')))
    page = page.replace('/*TONES*/{}',json.dumps(tone_trials(encode),separators=(',',':')))
    page = page.replace('/*PLACEMENT_JS*/', (HERE/'placement.js').read_text(encoding='utf8'))
    page = page.replace('/*STRINGS*/{}',json.dumps(string_trials(encode),separators=(',',':')))
    loop = harbour(encode)
    page = page.replace('/*HARBOUR*/{}',json.dumps(loop,separators=(',',':')))
    page = page.replace('/*STRINGS_JS*/', (HERE/'strings.js').read_text(encoding='utf8'))
    DIST.mkdir(exist_ok=True)
    default = loop['renders']['50']
    (DIST/'Glass-Harbour.wav').write_bytes(base64.b64decode(default['audio']))
    (DIST/'Glass-Harbour-Core-Wrap.wav').write_bytes(base64.b64decode(default['magnetic']))
    target = DIST/'Guitar-AG-Physics.html'
    target.write_text(page,encoding='utf8',newline='\n')
    print(target)


if __name__ == '__main__':
    main()
