"""Glass Harbour. A dry, original eight-bar cross-picking study."""
import numpy as np

from identity import POSITIONS, fretted
from physics import RATE
from pick import repick

BPM = 112
BEAT = round(60*RATE/BPM)
BAR = 4*BEAT
TUNING = (40, 45, 50, 55, 59, 64)
# Fixed pickup balance. The exploratory strings all have unit flux,
# giving ~5x as much voltage on high E as low E for the same stroke.
# Keep the bass audible without leveling individual strokes.
BALANCE = (3.5, 2.4, 1.45, 1.2, 1., .83)
# Illustrative 10–46 set. Outer and assumed core diameters in mils.
# Zollner, Physics of the Electric Guitar §3.2: in a wound-string test,
# seven times the area gave twice the bare-core voltage. Approximate the
# extra annulus at 1/6 effectiveness, holding pickup clearance constant.
GAUGES = ((46,16), (36,15), (26,13), (17,17), (13,13), (10,10))


def magnetic_area(outer, core):
    return (core**2 + (outer**2-core**2)/6)/100

# Low E to high E. A change halfway through the last bar resolves the sus4.
# Each stroke is (sixteenth, string numbers in pick order, strength).
# 1 is the high E. Adjacent numbers form a single brushed chord.
SCORE = (
    ('Dadd9', 'x54230', (
        (0,5,102), (2,3,79), (4,4,86), (6,21,98), (8,3,78),
        (10,4,86), (12,2,94), (14,3,76))),
    ('Bm7', 'x20232', (
        (0,5,104), (2,3,76), (4,4,83), (6,21,100), (8,3,77),
        (10,5,89), (12,1,96), (14,2,75))),
    ('Gmaj7', '3x0002', (
        (0,6,106), (2,4,82), (4,3,87), (6,21,97), (8,4,78),
        (10,3,84), (12,123,93), (15,4,72))),
    ('Asus2', 'x02200', (
        (0,5,102), (2,3,78), (4,4,85), (6,321,98), (10,5,86),
        (12,3,91), (13,2,75), (14,1,88))),
    ('D/F♯', '2x0232', (
        (0,6,105), (2,3,78), (4,4,88), (6,21,100), (8,3,79),
        (10,4,87), (12,2,96), (14,3,77))),
    ('Em9', '024032', (
        (0,6,105), (2,5,78), (4,4,92), (6,32,98), (8,1,97),
        (10,3,78), (12,4,89), (14,2,81))),
    ('G6/9', '3x0200', (
        (0,6,104), (2,4,82), (4,3,89), (6,21,99), (8,4,81),
        (10,3,86), (12,123,96), (14,4,77))),
    ('Asus4 → A', 'x02230', (
        (0,5,104), (2,3,79), (4,4,87), (6,21,98),
        (8,4321,101), (12,2,78), (14,3,83), (15,4,73))),
)
FRAMES = BAR*len(SCORE)


def holds(index):
    """Group strokes into uninterrupted frettings, including across the seam."""
    spans = []
    for bar, (_, shape, strokes) in enumerate(SCORE):
        for half in (0, 8):
            start = bar*BAR + half*BEAT//4
            fret = ('x02220' if bar == 7 and half == 8 else shape)[index]
            if not spans or spans[-1][1] != fret:
                spans.append((start, fret, []))
            for tick, sweep, strength in strokes:
                order = str(sweep)
                number = str(6-index)
                if not half <= tick < half+8 or number not in order:
                    continue
                assert fret != 'x'
                brush = len(order) > 1
                up = order[0] < order[-1] if brush else tick%4 >= 2
                # A lighter stroke on the inner strings of a brush.
                weight = strength/100 * (.86 if brush else 1.)
                time = bar*BAR + round(tick*BEAT/4 + order.index(number)*.009*RATE)
                spans[-1][2].append((time, 'up' if up else 'down',
                                      .98*weight, .00060*weight, 0.))
    if spans[0][1] == spans[-1][1]:
        _, _, lead = spans.pop(0)
        spans[-1][2].extend((t+FRAMES,*stroke) for t,*stroke in lead)
    for i, (_, fret, strokes) in enumerate(spans):
        if not strokes:
            continue
        stop = spans[i+1][0] if i+1 < len(spans) else spans[0][0]+FRAMES
        start = strokes[0][0]
        yield int(fret), start, stop, [(t-start,*stroke) for t,*stroke in strokes]


def string_track(index, amount=50):
    pick, pickup = POSITIONS['Pickup closer']
    track = np.zeros(FRAMES)
    for fret,start,stop,gesture in holds(index):
        string,length = fretted(TUNING[index], fret)
        x = repick(string,length,pick,pickup,gesture=gesture,samples=stop-start,
                   split=amount/100,step_samples=1)
        # The hand lifts for a different fret or mute. A held common note
        # can continue ringing through a chord change and the loop boundary.
        x[:22] *= np.linspace(0,1,22)
        fade = min(round(.055*RATE), len(x)-gesture[-1][0])
        x[-fade:] *= .5+.5*np.cos(np.linspace(0,np.pi,fade))
        first = min(len(x),FRAMES-start)
        track[start:start+first] = x[:first]
        track[:len(x)-first] = x[first:]
    return track


def level(mix):
    rms = np.sqrt(np.mean(mix**2))
    if not np.isfinite(mix).all() or rms < 1e-7:
        raise ValueError('Invalid loop')
    return mix*min(.085/rms,.85/abs(mix).max())


def mixes(amount):
    tracks = [string_track(i, amount) for i in range(6)]
    balanced = sum(g*x for g,x in zip(BALANCE,tracks))
    magnetic = sum(magnetic_area(*g)*x for g,x in zip(GAUGES,tracks))
    return dict(audio=level(balanced), magnetic=level(magnetic), raw=level(sum(tracks)))


def harbour(encode):
    # Keep the score, stroke timing and pickup geometry identical. Each
    # amount gets a full contact and free-motion solve on each string.
    renders = {str(amount): {key: encode(x) for key,x in mixes(amount).items()}
               for amount in range(0,101,25)}
    return dict(renders=renders, bpm=BPM, chords=[name for name,_,_ in SCORE])
