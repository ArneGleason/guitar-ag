# Guitar AG audition

## Gen 2 · Control preview

Open **Gen2.cmd** or **dist/Guitar-AG-Gen2.html**. No server is needed.
Play Glass Harbour, select a starting sound, then drag a dial vertically.
Open **Fine tune** to adjust an individual setting. The amber dot marks
a manual offset. Double-click a slider to clear just that adjustment.
Use **A → B**, switch to B and make a change. Compare A and B while
the loop plays. **Save as** stores the sound in this browser if permitted.
The question mark opens the gesture guide.

Choose **Group**, then **Demo** beside Play. Changing either during
playback starts the selected loop from the beginning. Your current
sound and player stay in place. Each group remembers its last demo
when browser storage is available. Tempo counts quarter notes.

| Group | Demos | Try first |
| --- | ---: | --- |
| Picking | 6 | Second Touch for repeated notes and a fretted unison |
| Strumming | 5 | Open Road for a full brush alternating with lighter upstrokes |
| Solos | 7 | Hammer & Pull for a fretting-hand comparison |
| Rock | 5 | Breaker for low E chugs between power chords |
| Funk & soul | 5 | Pocket Change for syncopated ninth chords |
| Angular prog | 5 | Split Prism for 7/8 or Fault Line for tritones in 11/8 |

In the rhythm groups, player styles change accents and note lengths.
The solo group uses the lead interpreter. Click the strip to start at
a bar, or a beat in the short two-bar solos.

### Picking and fretting

**Second Touch** switches the active slot to Written and Continuous.
Start with Intonation and Fret pressure at zero. Compare Fresh with
Continuous during the first bar. The former starts every pick from
rest. The latter keeps the string moving between adjacent strokes.
Listen to the stops in bar two and raise Fret pressure in bar four
to hear the fretted E against an open E.

Try **Down** at 100% and **Up** at 70%. Both range from 0 to 150%.
Fresh and Continuous change contact with the string. Original scales
stroke levels on the existing renders. On Glass Harbour, switch away
from Original to enable pitch offsets. Intonation changes the saddle
offset by string. Pressure raises fretted pitches. Both spare open notes.

**Hammer & Pull** starts Written and Continuous with Forced legato on.
Toggle Forced legato while it loops to compare 5 picked starts against
21. Connected single notes on the same string up to five frets apart
can join. Repeats, chords, rests, bends and string changes keep their
attacks. A style that shortens notes may break the connection. The
player row reports the resulting counts. Both shortcuts retain the
current tone and hand sliders. Double-click a hand slider to reset it.

Choose **Try blues lead** under the waveform. It starts **Hold the bend**
with **Soulful blues**. Compare **Written** in the Player style menu.
Gray bars show the score and the amber line traces the performed pitch.
Expression shapes phrasing and vibrato. With Soulful blues, lower Freedom
below 60% to hear the quiet D picked again. Feel controls timing and
touch independently. **One bent string** keeps the written bend in all
four styles. Glass Harbour keeps chord pitches intact.

Player settings follow the sound in A/B and saved presets. Both slots
play the same selected passage. Older presets open with Written selected.

Run `python tools/audition/build_controls.py` with NumPy to generate the
standalone page. For interface-only changes add `--reuse` to keep the
existing stems. Run `node --test tools/audition/test-controls.mjs` after
building. This preview does not need reference recordings, JUCE or the
old plugin. See [the control map](../../plans/0126-controls.md).

## Guitar AG 0.3.1

The VST3 and offline engine choices in Performance audition both use
the existing generation. For the new engine, open **Gen 2 · String Physics**.

Double-click **Audition.cmd** in the project root on Windows. Leave the
console open while editing. It serves only this computer at
http://127.0.0.1:3187/ and opens your browser. Close the console to stop.
The VST3 loads for each render, then releases the bundle. Playback uses
the browser's audio output. No DAW, plug-in scan or installation is needed.

## Gen 2 · String Physics

The explorer and Glass Harbour play offline renders of the new model.
Earlier tests also contain references and old-engine comparisons. The
new real-time VST3 is still to come.

Run **StringPhysics.cmd** or open **dist/Guitar-AG-Physics.html** directly.
The top of Audition also links to it when available. Restart the local
launcher to pick up server changes. Performance mode remains separate.

### 0124 · Glass Harbour

Press **Play loop** for eight bars of cross-picking at 112 BPM, or click
a chord to start from that bar. Switch between **Balanced** (fixed gains),
**Core + wrap** (estimated magnetic sensitivity) and **Raw model** (unit
sensitivity) at the same position. **Stop loop** or playing a separate
note ends playback.

Drag **Side modes** while the loop plays. **Dry 10%** is the starting
point for Glass Harbour. **Original 50%** matches 0123. **Full 100%**
brings out the chorus-like movement. 0% removes the extra resonances.
**Bypass** toggles them off and back at the selected amount. Moving the
slider or choosing a shortcut also exits bypass.
The browser remembers the amount for Glass Harbour when local storage
is available. Original beat speed stays fixed. Intermediate settings
blend adjacent renders at 25% intervals.

The build also writes Glass-Harbour.wav and Glass-Harbour-Core-Wrap.wav
at 50% in dist. The single-note controls apply only to the explorer below.

### 0122 · String explorer

Press **Play selection** for F♯4, G♯4 and A4 on the B string. Click a
string name for its line, a pitch above the grid to follow that pitch
across strings, or a fret to hear one note. **Lower strings** moves the
line down an octave. Each note starts from rest. Set the spacing and
repeat as desired.

**A** plays the moving pick on a two-axis string. **B** adds nearby
resonances to some upper partials. **C** starts at 50% with Original
beat speed, the preferred clean tone from 0122. Click an amount or beat
speed to replay C. **D** removes bending stiffness from A (formerly C).
The buttons and letter keys replay the selected notes. **Open Es**
also offers the original 0111 stripped model and the Wolfgang DI.
Listening notes are optional and local to this page until you refresh.
Use **Copy all listening notes** to keep them.

### 0120 · Tone preference (under Earlier tests)

Copy any notes before refreshing with Ctrl+F5. Press **Play** and score
how much you like the tone. Click 1–10 or use keys 1–9 and 0 for 10. Space
replays the current sound. Rating starts the next unrated clip by default.
Turn off **Play next after rating** for manual navigation. Use the bars
or arrows to revisit a clip. Keep the listening mode consistent if possible.
The report records the modes heard before each vote.

**0120 · 12 phrases** compares the two joint favourites from 0119 with
one new placement halfway between them. Each uses the same five strokes
on each of four notes. **0119 · 16 phrases** retains all four original
placements with separate ratings. **First pluck only** plays
the first 240 ms of the selected phrase. **0118 · 20 single notes** uses
the original bank with separate scores, including the recorded controls.
The single-note set requires the private Guitar-TECHS P1 file.

**Reveal results** locks the completed set and ranks tones by mean score
across four pitches. Click any score under **Scores by note** to replay
that exact clip. You can add a separate follow-up note.
**Copy all listening notes** includes rated sources even on a partial run.
Scores stay in this tab until refreshed or closed.

### 0117 · Guitar identity

Select **Earlier tests**. Begin with **Play all** or Space. Use 1, 2 and 3
to replay individual clips. Rate each one independently as a plausible
electric guitar. Use **Compressed** on the same group before revealing.
Try the first 100 ms or the sustain from 350 ms to isolate what gives
the source away. The order stays fixed within a group during the session.
Each listening setting has its own votes and note. Choose **Reveal sources**
after rating all three, or skip the reveal. Copy notes before refreshing.
The report includes the source mapping and flags edits after reveal.

The two open strings use local Wolfgang captures. Six fretted groups
use the 48 kHz Guitar-TECHS P1 single-note DI from the reference folder
in LOCAL_DEV_NOTES.md. Pass `--techs-root` to the builder on another
machine. Without that file the four Wolfgang and model-only groups remain.
The final two groups test the moving pick alone at different strengths
and locations with the early body level held constant.

### Open tests 01–13

Space starts R → A → R → B. Press R, A or B to switch at the current
instant. Enter restarts the selected attack. Select an individual comparison,
then use **Copy all listening notes** before closing. Notes stay in the tab.
Single-string R is an actual Wolfgang recording. The paired R is an aligned
sum of separate upstrokes. It contains no live interaction between the takes.

The earlier tests open on **12 · Pick attack**, high E up, with the first 0.8 s
selected. A is 11 B with the position-sensitive pickup. Switch to
**13 · Let it ring** for the full note against 11 A. B is the same new
pluck in both tests. Its extra damping decreases with vibration energy.
Each test retains its own notes.

In **10 · High E attack**, A is 09 B near.
B changes how the pickup responds to string excursion. Try **Attack only**.
**Show R outline** draws the recording's peaks over A or B at the same scale.
**11 · High E sustain** returns to the full note. Choose 10 A or 10 B as
the pickup for both clips. Only B increases damping along one axis. Compare
the first second, then the tail. Each pickup gets separate notes.

In **08 · High E pickup**, A is step 3 from 07. B moves
the pickup toward the bridge. Listen for the vowel quality at the start.
In **09 · High E ringing**, choose either position from 08 for both
takes. Only B adds a flexible, lossy support at the nut. Leave Attack only
off and compare the first second or two of ringing. Votes and notes are
kept separately for each pickup position.

In **07 · High E balance**, A and B start at damping 2
and 4. Higher settings shorten the upper harmonics. Steps 0 and 6 are
the two takes from 06. Listen through the first second with Attack only
off. Try step 3 if the reference falls between A and B. Each pairing
retains its own vote and notes until you close or reload the page.

In **05 · High E release**, A is 01's B. B has the same
string and a quicker release. **06 · High E decay** compares that quicker
release (A) with faster loss in the upper modes (B). **Attack only** plays
the first 0.8 seconds with a short fade. Turn it off for a full-note verdict.
Copy notes before refreshing an already open page.

Rebuild with Python 3.10+, NumPy, the offline renderer and the original
Plan 0109 capture folders. Generated pages include private reference audio.
Keep them local. Only the scripts and blank template belong in Git.

```powershell
python tools/audition/build_physics.py --capture-root "$([Environment]::GetFolderPath('MyDocuments'))\Guitar AG Reference Captures"
python tools/audition/test_physics.py
node tools/audition/snapshot.mjs --reuse
```

Omit `--reuse` if the performance cache has never been generated. No
performance cache is needed to open String Physics directly.

## First listen

1. Press Space on **Hold the bend**. Switch A and B while the phrase loops.
   A plays nine attacks. B uses a bend and plays through a weak D, giving
   seven attacks. Try turning Freedom below 60, or increasing the quiet
   D's velocity from 54 to 105. The D should return. The threshold is an
   experimental switch and has no effect on the other styles.
2. Select **Pick attack**, switch to **Offline engine**, then **Copy A → B**.
   Set B to **Attack only**. Compare the isolated string attack with the
   standard sound. Then try **No transient** and **No contact** separately.
   **Soft pick** reduces texture and bite in either source. These comparisons
   change the sound of the pick independently of the written note velocities.
3. **One bent string** holds A3 while E4 bends up two semitones. The second
   bar repeats the chord without the bend. **Block chords** tests strums
   with Tight rhythm. Compare Singing lead and Soulful blues on Rising line
   or Room to breathe. Some settings intentionally sound alike on passages
   with no applicable gestures.

**Written** is grid-faithful. **Soulful blues** can merge two notes, add
delayed vibrato and omit one weak return. **Singing lead** uses quicker
bends, narrower vibrato and softer offbeats. **Tight rhythm** shortens
single notes and spreads chord attacks. These are provisional rules in the
test rig. They do not change the installed instrument.

## Edit and compare

- Click a grid cell to create a note. Click a note to change pitch, length
  (sixteenths), velocity or bend. A nonzero bend draws a fixed ramp to
  the selected interval in semitones. It takes priority over auto phrasing.
- Both takes share the score and tempo. Pick a take before changing its
  style or pick sound. The written grid stays visible. A dashed note is
  skipped. Click the ruler to seek. A/B switches keep the current beat.
- The two-bar loop ends at the bar line. Turn Loop off to hear release tails.
  Playback roughly matches RMS with peak headroom. Saved WAVs retain raw
  render levels. MIDI contains the active performance at ±48 semitones
  MPE range. Pick controls and engine strum are outside the MIDI file.
- **Save session** preserves both takes, the score and listening notes as
  JSON. Reopen it in the editable app. Use **Copy settings & notes** to
  send a reproducible verdict. Save before changing passage or reloading.
- **Re-render** reloads the local audio binaries. Reload the browser after
  editing the UI. Restart the launcher after changing the interpreter or
  server so client and renderer run the same version.

## Build and verify

Requires Node 22+, Visual Studio 2022, CMake and a JUCE checkout with the
headless audio processors module. From the repository root in PowerShell:

```powershell
cmake -S . -B build-vs2022-x64 -A x64 -DJUCE_PATH=C:/code/JUCE -DGUITAR_AG_BUILD_AUDITION_HOST=ON
cmake --build build-vs2022-x64 --config Release --target GuitarAGAuditionHost GuitarAGOfflineRender GuitarAG_VST3 -- /m:1
node --test tools/audition/test.mjs
.\Audition.cmd
```

Use GUITAR_AG_BUILD to override the build directory. Tests skip missing
native targets. Check the skip count. No npm install is needed.

## Standalone listening copy

Run `node tools/audition/snapshot.mjs` with FFmpeg on PATH to generate
`dist/Guitar-AG-Audition.html`. Open in Chrome or Edge. Contains 168 local
renders as mono 16-bit FLACs. The supplied phrases, style and pick choices
work without a server. Editing, new renders and session import require
Audition.cmd. Use `--reuse` only after UI-only changes. The local audio cache
is deliberately excluded from Git.
