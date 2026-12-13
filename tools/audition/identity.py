"""Prepare private, short blind trials. Never use recordings in synthesis."""
from dataclasses import replace
from pathlib import Path
import wave

import numpy as np

from physics import HIGH, LOW, LENGTH, NECK, RATE, String, model
from pick import Stroke, pluck, repick

COUNT = round(1.5*RATE)
TECHS = Path('C:/code/reference-audio/Guitar-TECHS')
# Seconds verified against the 48 kHz P1 DI. The local MIDI export runs
# at half the audio timeline. Use the audio positions directly.
FRETTED = [
    ('D4 · B string, fret 3', 379.966, 59, 3),
    ('E3 · A string, fret 7', 119.998, 45, 7),
    ('E3 · D string, fret 2', 191.987, 50, 2),
    ('A3 · G string, fret 2', 283.986, 55, 2),
    ('B4 · High E, fret 7', 487.946, 64, 7),
    ('A2 · Low E, fret 5', 19.954, 40, 5),
]

# A separate set of notes, with frets on and off the near-quarter-length
# pickup node. Times in seconds in the original P1 direct input recording.
PLACEMENT = [
    ('D3 · A fret 5', 111.961, 45, 5),
    ('F3 · D fret 3', 195.964, 50, 3),
    ('B3 · G fret 4', 292.020, 55, 4),
    ('F#4 · B fret 7', 395.973, 59, 7),
]
POSITIONS = {
    'Original': (.14, .19),
    'Pick closer': (.07, .19),
    'Pickup closer': (.14, .06),
    'Both closer': (.07, .06),
}
# Reuse the exact 0119 controls. Interpolate physical distances only.
TONE_POSITIONS = {
    **POSITIONS,
    'Midpoint': tuple((a+b)/2 for a,b in zip(POSITIONS['Pick closer'],
                                              POSITIONS['Pickup closer'])),
}


def reference(path, onset, hz):
    # Windowed-sinc 48 -> 44.1 kHz conversion with pre/post context.
    with wave.open(str(path)) as w:
        if (w.getnchannels(), w.getsampwidth(), w.getframerate()) != (1, 3, 48000):
            raise ValueError('Expected mono 48 kHz PCM24 Guitar-TECHS P1')
        w.setpos(round(onset*48000)-32)
        b = np.frombuffer(w.readframes(72064), np.uint8).reshape(-1,3).astype(np.int32)
    x = ((b[:,0]+(b[:,1]<<8)+(b[:,2]<<16)) << 8) / 2**31
    if len(x) != 72064 or abs(x).max() >= .99999:
        raise ValueError('Truncated or clipped P1 note')
    phase = np.arange(147)*160/147
    offset = np.arange(-31,33)
    distance = offset[None,:] - (phase % 1)[:,None]
    kernel = np.sinc(.87*distance)*np.kaiser(64, 8.)
    kernel /= kernel.sum(axis=1)[:,None]
    windows = np.lib.stride_tricks.sliding_window_view(x, 64)
    start = 1 + np.arange(COUNT//147)[:,None]*160 + phase.astype(int)
    y = np.einsum('ijk,jk->ij', windows[start], kernel).ravel()
    # Catch wrong editions/timelines even when an overtone dominates.
    spectrum = abs(np.fft.rfft(y[4410:26460]*np.hanning(22050), RATE))
    peak = np.argmax(spectrum)
    if min(abs(peak/(n*hz)-1) for n in range(1,6)) > .025:
        raise ValueError(f'Unexpected reference pitch at {onset} s')
    return y


def fretted(open_midi, fret):
    # Trial gauges. Shortening preserves linear density and changes the
    # stiffness coefficient as inverse length squared.
    tension, stiffness, loss = {
        40: (73, .000105, .21), 45: (76, .000080, .28),
        50: (72, .000060, .38), 55: (67, .000045, .52),
        59: (62, .000030, .68), 64: (59, .000020, .95),
    }[open_midi]
    ratio = 2**(fret/12)
    hz = 440*2**((open_midi+fret-69)/12)
    return String(hz, tension, stiffness*ratio**2, loss, 1.), LENGTH/ratio


def match(x):
    level = np.sqrt(np.mean(x[round(.03*RATE):round(.45*RATE)]**2))
    if not np.isfinite(x).all() or level < 1e-7:
        raise ValueError('Invalid identity trial')
    return x*(.085/level)


def compress(x):
    # Offline 8:1 above -34 dBFS. Two centred box averages give a smooth
    # triangular RMS detector. Apply to every source before excerpting.
    power = x*x
    radius = round(.012*RATE)
    n = 2*radius+1
    for _ in range(2):
        total = np.cumsum(np.pad(power, (radius+1, radius)))
        power = (total[n:]-total[:-n])/n
    return x * np.maximum(1., power/10**(-34/10))**(-7/16)


def prepare(sources, encode):
    signals = {}
    for label, raw in sources.items():
        dry = match(raw[:COUNT])
        signals[label] = [dry, match(compress(dry))]
    # Preserve equal early levels even for a group with an unusually high crest.
    gain = min(1., .85/max(abs(x).max() for pair in signals.values() for x in pair))
    for pair in signals.values():
        for i,x in enumerate(pair):
            x[:22] *= np.linspace(0,1,22)
            x[-661:] *= np.linspace(1,0,661)
            pair[i] = encode(gain*x)
    return signals


def placement_trials(root, encode):
    path = root/'extracted/P1_singlenotes/audio/directinput/directinput_allsinglenotes.wav'
    if not path.is_file():
        return {}
    result = {}
    for title, onset, midi, fret in PLACEMENT:
        string, length = fretted(midi, fret)
        sources = {'Recorded DI': reference(path, onset, string.hz)}
        for name, (pick, pickup) in POSITIONS.items():
            sources[name] = pluck(string, 'down', COUNT, length=length,
                                  pickup=pickup, stroke=Stroke(pick=pick))
        # Remove a systematic start-time cue. Keep the natural lead-in
        # and add silence so the first 10% peak crossing is at 7 ms.
        for name, x in sources.items():
            first = np.flatnonzero(abs(x) >= .10*abs(x).max())[0]
            delay = round(.007*RATE)-first
            if delay < 0:
                raise ValueError(f'Check placement onset for {title}, {name}')
            sources[name] = np.pad(x, (delay,0))[:COUNT]
        result[title] = prepare(sources, encode)
    return result


def tone_trials(encode):
    """Apply one fixed gain to the whole phrase, preserving stroke dynamics."""
    def normalize(x):
        level = np.sqrt(np.mean(x[:2*RATE]**2))
        if not np.isfinite(x).all() or level < 1.e-7:
            raise ValueError('Invalid phrase')
        return x*(.085/level)

    result = {}
    for title, _, midi, fret in PLACEMENT:
        string, length = fretted(midi, fret)
        result[title] = {}
        for name, (pick, pickup) in TONE_POSITIONS.items():
            dry = normalize(repick(string, length, pick, pickup))
            pair = [dry, normalize(compress(dry))]
            for x in pair:
                if abs(x).max() > .85:
                    raise ValueError(f'Insufficient headroom for {title} / {name}')
                x[:22] *= np.linspace(0,1,22)
                x[-661:] *= np.linspace(1,0,661)
            result[title][name] = [encode(x) for x in pair]
    return result


def trials(groups, root, encode):
    path = root/'extracted/P1_singlenotes/audio/directinput/directinput_allsinglenotes.wav'
    trials = {}
    for title, key, string, options, baseline in [
        ('Low E · Open, down', 'low-down', LOW, dict(pickup=NECK), 'dual'),
        ('High E · Open, up', 'high-up', replace(HIGH, extra_loss=.006),
         dict(pickup=.19, neck_mode=True, energy_loss=5800., field_gradient=1600.), 'energyLoss'),
    ]:
        trials[title] = prepare({
            'Wolfgang DI': groups[key]['real'],
            'Static · '+baseline: groups[key][baseline],
            'Moving pick': pluck(string, key.split('-')[1], COUNT, length=LENGTH, **options)
        }, encode)
    if path.is_file():
        for title, onset, midi, fret in FRETTED:
            string, length = fretted(midi, fret)
            options = dict(length=length, pickup=.19)
            trials[title] = prepare({
                'Guitar-TECHS DI': reference(path, onset, string.hz),
                'Static · fretted': model([string], 'down', release_samples=7, **options),
                'Moving pick': pluck(string, 'down', COUNT, **options)
            }, encode)
    else:
        print('Guitar-TECHS P1 unavailable. Skipping fretted DI trials.')
    for title, strokes in [
        ('Strength · Model only', {'Light': Stroke(.65, slip=.00037),
                                   'Medium': Stroke(), 'Firm': Stroke(1.6, slip=.00087)}),
        ('Pick position · Model only', {'Bridge side': Stroke(pick=.07),
                                        'Middle': Stroke(), 'Neck side': Stroke(pick=.205)})
    ]:
        trials[title] = prepare({name: pluck(replace(HIGH, extra_loss=.006), 'up', COUNT,
            length=LENGTH, pickup=.19, neck_mode=True, energy_loss=5800., field_gradient=1600.,
            stroke=stroke) for name,stroke in strokes.items()}, encode)
    return trials
