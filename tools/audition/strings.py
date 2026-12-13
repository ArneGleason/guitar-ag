"""Controlled fretboard comparisons for the clean string listening page."""
from dataclasses import replace

import numpy as np

from identity import POSITIONS, fretted
from physics import RATE
from pick import Stroke, pluck


REGIONS = {
    'lower': ((40, 45, 50), (54, 56, 57)),
    'upper': ((55, 59, 64), (66, 68, 69)),
}
SUSTAIN = 2*RATE
# Time constants in seconds. The short ramp keeps velocity continuous
# through release while reaching the slow rate within the attack.
BEATS = {'original': None, 'slow': .006, 'settle': .125}
VARIANTS = {'current': (0, None), 'flexible': (0, None), 'split': (1, None)}
for amount in (25, 50, 100):
    for label, tau in BEATS.items():
        if amount != 100 or label != 'original':
            VARIANTS[f'{amount}-{label}'] = (amount/100, tau)


def string_trials(encode):
    # The same physical hand and pickup locations on every string.
    pick, pickup = POSITIONS['Pickup closer']
    result = {}
    for opens, pitches in REGIONS.values():
        for midi in opens:
            for pitch in pitches:
                result[f'{midi}/{pitch}'] = (midi, pitch)
    # Keep two previous reference directions for the open string comparisons.
    result['40/40'] = (40,40)
    result['64/64'] = (64,64)
    bank = {}
    for key,(midi,pitch) in result.items():
        string,length = fretted(midi,pitch-midi)
        direction = 'up' if key == '64/64' else 'down'
        versions = {}
        for name,(amount, tau) in VARIANTS.items():
            trial = replace(string, stiffness=0.) if name == 'flexible' else string
            raw = pluck(trial, direction, SUSTAIN, pickup=pickup, length=length,
                        stroke=Stroke(pick=pick), split=amount, settle=tau)
            rms = np.sqrt(np.mean(raw[1323:19845]**2))
            if not np.isfinite(raw).all() or rms < 1e-7:
                raise ValueError(f'Invalid motion for {key}/{name}')
            x = raw*(.085/rms)
            if abs(x).max() > .85:
                raise ValueError(f'Check headroom for {key}/{name}')
            x[:22] *= np.linspace(0,1,22)
            x[-661:] *= np.linspace(1,0,661)
            versions[name] = encode(x)
        bank[key] = versions
    return dict(regions=REGIONS, clips=bank)
