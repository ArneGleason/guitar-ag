"""Build the self-contained Gen 2 control study from Glass Harbour stems."""
import argparse
import base64
import json
from pathlib import Path

import numpy as np

from harbour import BALANCE, BPM, FRAMES, GAUGES, SCORE, TUNING, magnetic_area, string_track
from identity import POSITIONS, fretted
from pick import Stroke, pluck
from physics import RATE

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DIST = ROOT/'dist'
CACHE = DIST/'gen2-stems.json'
LEADS = DIST/'gen2-strings.json'


def lead_bank():
    """Share a small set of physical string positions across all scores."""
    pick,pickup = POSITIONS['Pickup closer']
    notes = {}
    # Include the exact fifth-position lead notes from 0127.
    frets = ((0,5),(0,5),(0,5,7),(0,5,7,10),(0,5,10),(0,5,10,15))
    for index,fret in ((i,f) for i,row in enumerate(frets) for f in row):
        string,length = fretted(TUNING[index],fret)
        takes = []
        for depth in range(0,101,25):
            x = pluck(string,'down',round(3.25*RATE),pickup=pickup,length=length,
                      stroke=Stroke(pick=pick),split=depth/100)
            peak = float(abs(x).max())
            if not np.isfinite(peak) or peak<=0:
                raise ValueError('Invalid lead pluck')
            pcm = np.rint(x*(32767/peak)).astype('<i2')
            takes.append(dict(peak=peak,pcm=base64.b64encode(pcm).decode('ascii')))
        notes.setdefault(index,[]).append(dict(pitch=TUNING[index]+fret,takes=takes,
                 balance=[BALANCE[index],magnetic_area(*GAUGES[index])*.54,1.12]))
    return notes


def render_bank():
    # Keep the exact stroke timing and relative gain of each string.
    gains = [BALANCE, [magnetic_area(*g) for g in GAUGES], [1.]*6]
    events = [[] for _ in range(6)]
    for bar, (_, _, strokes) in enumerate(SCORE):
        for tick, sweep, velocity in strokes:
            for order, string in enumerate(str(sweep)):
                events[6-int(string)].append([bar*16+tick,order,len(str(sweep)),velocity])
    bank = []
    for depth in range(0,101,25):
        tracks = [string_track(i, depth) for i in range(6)]
        weights = []
        for gain in gains:
            mix = sum(g*x for g,x in zip(gain,tracks))
            scale = min(.085/np.sqrt(np.mean(mix**2)),.85/abs(mix).max())
            weights.append([g*scale for g in gain])
        # Independent PCM scaling preserves the quiet strings. Reapply
        # their calibrated gains before summation in the browser.
        peaks = [float(abs(x).max()) for x in tracks]
        if not all(np.isfinite(p) and p>0 for p in peaks):
            raise ValueError('Invalid string motion')
        pcm = [base64.b64encode(np.rint(x*(32767/p)).astype('<i2')).decode('ascii')
               for x,p in zip(tracks,peaks)]
        bank.append(dict(pcm=pcm, gain=[[v*p/32767 for v,p in zip(row,peaks)]
                                       for row in weights]))
    return dict(bpm=BPM, frames=FRAMES, rate=RATE, chords=[c for c,_,_ in SCORE],
                events=events, bank=bank)


def harbour_score():
    """Expose the same grips and stroke directions to the browser solver."""
    events, directions = [], [[] for _ in TUNING]
    last = [None]*6
    for bar, (_,shape,pattern) in enumerate(SCORE):
        for tick,sweep,v in pattern:
            route = str(sweep)
            up = route[0]<route[-1] if len(route)>1 else tick%4>=2
            start = bar*16+tick
            for order,s in enumerate(route):
                i = 6-int(s)
                grip = 'x02220' if bar==7 and tick>=8 else shape
                pitch = TUNING[i]+int(grip[i])
                directions[i].append(up)
                if last[i]:
                    last[i]['end'] = min(last[i]['end'],start)
                end = (bar+1)*16
                if bar==7 and tick<8 and i==4:
                    end = bar*16+8
                event = dict(start=start,end=end,v=v,index=i,pitch=pitch,up=up,
                             order=order,count=len(route),curve=[],bend=0)
                events.append(event)
                last[i] = event
    return events,directions


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reuse',action='store_true',help='Reuse local stems for UI edits')
    args = parser.parse_args()
    DIST.mkdir(exist_ok=True)
    if not args.reuse:
        CACHE.write_text(json.dumps(render_bank(),separators=(',',':')),encoding='utf8')
    if not args.reuse or not LEADS.exists():
        LEADS.write_text(json.dumps(lead_bank(),separators=(',',':')),encoding='utf8')
    page = (HERE/'controls.html').read_text(encoding='utf8')
    for key,file in [('STYLE','controls.css'),('MODEL','controls-model.js'),('UI','controls.js'),
                     ('CATALOG','catalog.js'),('CONTACT','contact.js')]:
        page = page.replace('/*'+key+'*/',(HERE/file).read_text(encoding='utf8'))
    interpreter = (HERE/'performance.mjs').read_text(encoding='utf8').replace('export ','')
    page = page.replace('/*INTERPRETER*/',interpreter)
    page = page.replace('/*HARBOUR*/[]',json.dumps(harbour_score(),separators=(',',':')))
    page = page.replace('/*LEADS*/{}',LEADS.read_text(encoding='utf8'))
    page = page.replace('/*BANK*/{}',CACHE.read_text(encoding='utf8'))
    target = DIST/'Guitar-AG-Gen2.html'
    target.write_text(page,encoding='utf8',newline='\n')
    print(target)


if __name__ == '__main__':
    main()
