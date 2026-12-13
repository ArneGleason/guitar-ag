# 0130 · Six Strings

Working title for a separate physical-modeling VST3. Keep Guitar AG,
its presets and the Gen 2 realism study intact. The test of this
instrument is whether someone would write a part for its sound.

## First listening question

Can a single pluck become a sustained, moving voice without another
attack? Compare free decay, a held tone and a climb through the partials
on one fretted string. Keep the initial gesture identical for a given
material. Listen dry and stop here for feedback before a plug-in build.

Open [OnePluck.html](../OnePluck.html) in the checkout. Press Play.
Start on Wire and change Climb to Pluck during the second half of the
note. Restart to compare onsets. Try Fibre for a quick decay, then Glass
for a more inharmonic ring. Which version suggests a part you would write?

The browser study models A3 on the D string at fret 7. One pick sets
the string moving. After 400 ms the driven versions gradually return
energy to moving modes. Hold supports several partials. Climb shifts
the emphasis from the fundamental to the second and third partials.
Feedback tapers off at six seconds and a stop damps the tail. The
bars show modeled energy by partial, independent of pickup level.

These are invented stiffness and loss profiles. This is a single-string
modal feedback experiment, not a simulation of specific hardware. Switching
crossfades between aligned renders. The separate
[live browser prototype](../SixStrings.html) extends this experiment
to six playable strings. See [Plan 0131](0131-browser-instrument.md).

## Instrument design

**Keep the fretboard. Invent the strings.** A note owns one physical
string. A stroke supplies energy. A sustained driver can take over while
the note is still ringing. Pressure could turn a dry, short bass note
into a singing harmonic and let it fall back into silence without
retriggering. That handoff is the central performance gesture.

### The player and the instrument

- Reuse the six-string assignment and chord search in
  [FretboardMapper](../src/dsp/FretboardMapper.h). Keep frets, drop tuning,
  intonation, excess fret pressure, up/down strengths, selective muting,
  same-string legato and explicit bends. Preserve a literal Written mode.
  Keep interpretation separate from the string solver. A new material
  should never silently change fingering or overwrite an authored bend.
- Use six persistent string slots. Re-picking a held fret meets the
  current displacement and velocity. For a seventh note, prefer an idle
  playable string, then a released one, then damp and reuse the oldest
  playable held string. Ignore stale note-offs using note ownership.
  For oversized simultaneous chords, propose keeping bass and melody
  first and filling legal inner voices. Show dropped notes in diagnostics.
- Preserve the written register by default. Offer an explicit octave
  transpose for bass or high ensemble roles while retaining the same
  fretboard relationships. Keep pitch compensation separate from the
  stiffness, mass, string loss and brightness controls.
- Connect the six slots through a shared bridge. At zero coupling each
  string is isolated. At higher coupling energy from a picked string
  can wake an unmuted neighbour. Muting that neighbour absorbs energy.
  A passive bridge must lose or conserve energy with all drivers off.
  Sympathetic vibration never allocates another MIDI note.

### How to put energy into the string

Give each patch an **attack** and an optional **sustainer**. Both act on
the same moving string. A short attack and a continuous driver can
overlap. Muting should work even at full drive.

| Source | Musical behaviour | Controls worth performing |
| --- | --- | --- |
| Pick | Deflect, slip and release once | Strength, contact point, edge softness |
| Hammer | Strike and rebound, from felt to a hard tip | Mass, speed, hardness |
| Bow | Sustain through friction with the moving string | Speed, force, bow position |
| Magnetic driver | Reinforce selected vibration already present | Feed, harmonic focus, response to string energy |
| Rotary pick | Strike repeatedly within one held note | Rate, depth, pick count, alternate direction |
| Moving contact | Sweep or widen the driven region over the string | Centre, span, rate, pressure curve |

For self-modulation, begin with the string's own smoothed energy.
As it rises, back off the drive and move the contact point or harmonic
focus. As it falls, let the driver recover. Give both routes a signed
amount and response time. This is a control signal. A later audio
feedback path returns a filtered, phase-controlled force to the string.
Give that path a bounded return, DC rejection and an immediate mute.

### Colour and doubling

Use one bypassable resonant filter with input saturation after the
string mix. Let the dry mix envelope open or close cutoff. Start with
cutoff, resonance, drive, signed envelope amount and recovery time.
Keep it outside the string feedback loop until both are stable.
Leave ambience, delay, amp and cabinet processing to the host.

Double a string by running a second physical state under the same
note and expression. Offset tuning, damping and contact location,
then pan the two around their original centre. Separate **Difference**
from **Width** so an evolving pair can remain mono. One note-off
releases both. Six doubled notes cost up to twelve resonators but
still occupy only six playable strings. Compare at matched levels
and check the bass in mono.

## Bitwig performance plan

Give the new JUCE VST3 its own identifiers, preset namespace and
versioned state. Share the same C++ solver between offline audition
and plug-in. Expose stable, named continuous parameters for Bitwig
automation. Keep an eight-control Perform page and the familiar
Gen 2 fine adjustments. The ranges below are trial values.

| Remote | Suggested range | Audible result |
| --- | --- | --- |
| Material | 0–100% | Move between the patch's two material profiles while holding pitch |
| Attack | 0–100% | Set energy of the next strike or pluck |
| Position | 2–48% of speaking length | Shift the contact point from bridge toward centre |
| Ring | 0.08–30 s, logarithmic | Set passive decay with the driver off |
| Feed | 0–100% bounded | Bring in sustained energy on a held note |
| Focus | Partials 1–8, continuous | Move emphasis between neighbouring modes |
| Coupling | 0–100% passive | Open up sympathetic strings |
| Width | 0–100% | Spread the two physical layers |

Map additional pages by function. **Hand** holds pick, hammer, bow,
rotor and contact span controls. **Motion** holds envelope response,
signed modulation depths and feedback. **Colour** holds saturation
and filter controls. **Pair** holds layer level, position offset,
decay offset, detune up to ±15 cents and pan. Keep the meaning of each
host parameter stable across presets. Show inactive controls clearly.

| Signal | Default destination | Scope |
| --- | --- | --- |
| Note velocity | Initial exciter force | New note |
| Pitch bend | Compensated speaking pitch | One MPE note, including both layers |
| Pressure | Sustainer feed or bow force | One MPE note |
| CC74 / timbre | Contact position or harmonic focus | One MPE note |
| String energy | Driver recovery and focus | One string |
| Mix envelope | Saturated filter cutoff | Instrument |
| Bitwig automation and modulators | Exposed parameters and route depths | Instrument |

Show each route's source, target, signed depth and scope. Combine a
preset base value, macro, host movement and local expression clearly.
Smooth and bound the result before applying it. Plain MIDI must work
with velocity, channel bend, pressure and assignable controls. Match
the MPE bend range in both places. Test note isolation with coupling
off, then listen to the intended acoustic response with coupling on.
Do not depend on host access to individual VST3 voices.

Bitwig references for implementation and host testing include
[remote pages](https://www.bitwig.com/userguide/latest/midi_controllers/),
[plug-in parameters](https://www.bitwig.com/userguide/latest/vst_plug-ins/)
and [modulation and the MPE inspector](https://www.bitwig.com/userguide/latest/the_unified_modulation_system/).

## Presets by musical role

Each starting sound needs a dry phrase and a useful move under the hand.
These sketches are targets to audition, not factory presets already built.

| Role | Starting sound | Performance move |
| --- | --- | --- |
| Bass · Rubber Core | Heavy, lossy string, short pick, centre image | Raise pressure on the last note to make the octave emerge |
| Pluck · Porcelain | Stiff string, small hard hammer, fast stop | Sweep contact point over an arpeggio |
| Section · Long Grain | Soft bow, slow attack, slightly different paired strings | Swell pressure on one inner voice of a held chord |
| Lead · Wire Bloom | Pick into magnetic sustain | Slide focus from fundamental to third partial while bending |
| Rhythm · Ratchet | Tight damping and repeated rotary contact | Move from eighths to a fast unmetered roll |
| Texture · Afterglow | Long decay, light shared bridge, moving contact | Mute individual strings to reshape the remaining chord |

## Build order and listening checks

1. **One note, now.** Compare the three drives in the browser. Ask
   whether the sustained sound is interesting enough to phrase with.
   Listen for a second attack, a level jump or a thin whistle.
2. **Browser first, then one playable VST3 string.** Develop the editor,
   mapping and models in the live browser preview. Port the preferred contact and
   sustain behaviour. Test a held note with pressure and CC74 in Bitwig,
   automation while ringing, clean release, state recall and offline
   render agreement. Keep the first four performance controls usable.
3. **Six-string performance.** Bring across fretting, articulation and
   note ownership. Test repeated notes, a seventh note, late note-offs,
   a bend beside a steady note and the same quantized part across roles.
4. **Shared instrument.** Add passive bridge coupling, then a hammer
   and bow one at a time. Compare the same held voicing with one
   neighbouring string damped. Keep only audible, useful interactions.
5. **Active motion.** Try the rotary and moving drivers, then energy
   modulation and bounded audio feedback. Sweep every return through
   silence and high input. Require finite output, predictable release
   and a panic reset that clears all stored energy.
6. **Stereo and colour.** Introduce the paired strings and saturated
   filter separately. Check mono, loudness, automation zipper noise,
   aliasing and worst-case CPU with six doubled notes. Keep dry bypass.
7. **Performance set.** Save and reopen a Bitwig session with mapped
   controls, per-note expression and role-based presets. Check small
   buffers and different sample rates. Keep allocations and locks out
   of the audio callback. Stop for listening feedback after each stage.
