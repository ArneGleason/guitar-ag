# 0126 · Gen 2 control workflow

The control preview tests a proposed layout while the new C++ voice is
in development. Its desktop surface is about 870 × 620 pixels with one
detail group open. Collapse the group for a smaller playing surface.

## Working from a sound to a detail

1. Start with Glass Harbour, Warm fingerstyle, Tight rhythm, Open chords
   or Silver shimmer. The written score is identical in every preset.
2. Shape Tone, Attack, Sustain and Feel. Keep Side modes directly
   accessible for both subtle movement and the full chorus-like effect.
3. Open Fine tune under a macro. A fine slider sets the effective value.
   Store the difference from the macro as an offset. Show an amber mark
   on both the field and the group. Clamp the output at its limits while
   preserving the offset for the return trip.
4. Copy A to B before experimenting. Compare the two at the same point
   in the phrase. Clear one adjustment or a group, undo a change, or save
   a named sound. Listening volume stays independent of the two sounds.

## Where the original controls belong

This is a proposed home for every parameter in the 0.3.1 processor.
Only the preview column describes audible controls available today.

| Group | Working Glass Harbour preview | Original settings to consider for the real-time instrument |
| --- | --- | --- |
| Tone | Six string levels, Balanced, Core + wrap and Raw pickup balance | Pickup model and position, string age, bridge intonation |
| Attack | Pick bite, attack length, chord brush and accent contrast | Pick stiffness, texture, bite, stroke, harmonic touch |
| Sustain | Bass and treble decay, palm mute and release | Tail sustain, palm mute, fret pressure, amp feedback and distorted return |
| Feel | Timing variation, strum spacing, offbeat delay and touch variation | Player feel and recovery, strum speed and balance, legato articulation |
| Articulation | Future panel | Neck slide, fret steps, lift, upward and downward squeak, finger noise, lookahead |
| Expression | Future panel | Vibrato speed, depth and delay, wheel routing to speed and depth, aftertouch bend, whammy enable, up and down ranges and spread |
| Input and MPE | Future setup panel | Input octave, MPE enable, bend range, pressure and timbre amounts |
| Utility | Play and stop the audition | Panic reset stays available without opening setup |

Use a separate setup view for input and MPE so switching sounds does
not unexpectedly remap the player's controller. Keep per-note bends
and explicit directions independent of the Feel macro. The 0127 player
strip exposes style, expression and freedom directly under the timeline.
Each A/B slot carries its own player settings. The passage is shared.
Keep diagnostics out of the playing surface.

## Audio boundary

The preview renders each of six strings at five side-mode amounts with
the existing offline model. The browser combines those strings using
the selected pickup balance and applies per-stroke envelopes and timing
changes. The original performance remains underneath the edits.
No new spectral matching, post-EQ, noise layer or amp simulation is used.
The macro responses are audition approximations. In the real-time voice,
pick force, release, damping and timing should act on the string itself.
The saved browser sounds are design references, not VST3 state files.
