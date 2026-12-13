# Guitar AG

Guitar AG is an experimental **source-available physical-model electric guitar VST3 instrument** with **MPE** support, built with **C++**, **JUCE**, and **CMake**.

It is **not sample based**. It synthesizes a clean DI-style electric guitar voice from modeled string behavior, pickup readout, and performance controls. The goal is a lightweight virtual instrument that can sit before a normal amp/cab simulator and respond more like a playable guitar-style synth than a static sample library.

## Six String Theory · Separate instrument

Open [SixStrings.html](SixStrings.html) in Chrome to play the new
physical-modeling instrument. It runs locally without a plug-in build.
Select **▶ Guide** for an animated introduction and ten listening comparisons.
See the [listening guide](tools/six-strings/README.md) and
[roadmap](plans/0130-six-strings.md). Guitar AG remains separate.

## Instrument generations

**Guitar AG 0.3.1** is the existing VST3. **Gen 2** is the working name
for a new instrument in development. Its new string engine is currently
auditioned through offline renders in String Physics. See the
[development plan](plans/0125-new-engine.md) and [listening guide](tools/audition/README.md).

The [Gen 2 control preview](plans/0126-controls.md) lets you try the
controls on 33 loops. Open **Gen2.cmd** after building the preview,
then select a **Group** and **Demo** beside Play.

## Latest Release

**v0.3.1 - Fretboard Assignment and Diagnostics** is the current release. It focuses the v0.3 series on dependable guitar-style string assignment in real DAW/MPE sessions: input-octave selection, auto drop tuning, chord-aware same-sample assignment, panic reset tools, and a copyable assignment diagnostics log.

Download it from [GitHub Releases](https://github.com/ArneGleason/guitar-ag/releases/latest). Release assets are packaged as platform VST3 zips.

If you have been looking for a small modeled alternative to multi-gigabyte sampled guitar libraries, this project is exploring that space: independent modeled string voices, guitar-like articulation, MPE per-note pitch bend/expression, and a DI output designed for external amp sims.

It can be played as a performance instrument, but the original need was composition: writing guitar parts in a DAW piano roll without relying on keyswitches. Guitar AG favors automatable parameters, MPE/note-expression lanes, and a controllable amount of built-in player interpretation so guitar-like bends, pressure, timbre, legato, muting, pickup movement, and feedback can be drawn or automated over time.

Search terms this project intentionally fits:

```text
physical modeling guitar VST3, modeled electric guitar plugin, MPE guitar synth,
virtual guitar instrument, JUCE audio plugin, sample-free guitar VST,
piano-roll guitar composition, keyswitch-free guitar articulation
```

The project is also a practical example of AI-assisted audio plugin development: a human musician/developer gave listening feedback in Bitwig, while Codex iterated on DSP, UI, build tooling, documentation, analysis scripts, and versioned VST3 builds in small testable steps.

## Current Status

The current build is a working VST3 instrument. The current GitHub release includes a macOS VST3 asset; Windows remains buildable from source and can receive a matching binary asset after a Windows build pass.

Implemented so far:

- Polyphonic modeled string voices.
- Clean DI-style electric guitar tone.
- Standard MIDI note on/off and velocity.
- Fretboard/string assignment heuristic.
- Pickup type and pickup position controls.
- Pick Bite, Pick Stroke, Pick Stiffness, and Pick Texture controls for a direction-aware plastic plectrum model.
- Palm mute, harmonic touch, string age, sustain, bridge intonation, and fret pressure controls.
- Lookahead finger-noise mode for rendered playback.
- Neck Slide, Fret Steps, Slide Lift, and direction-aware slide squeak controls for authored glissando/slide gestures.
- Finger vibrato controls with optional mod-wheel routing.
- Global pitch-wheel whammy mode.
- Per-note key/poly aftertouch bend.
- First MPE pitch-bend milestone: one held note can bend independently while other notes remain stable, provided the DAW sends notes on separate MPE member channels.
- MPE/channel expression routing for pressure and CC74/timbre, scoped to the matching MIDI channel/voice.
- MPE-compatible whammy behavior: member-channel pitch wheel stays per-note, while channel 1 pitch wheel can drive global whammy in lower-zone MPE.
- Player-articulation interpretation for picked notes, hammer-ons, pull-offs, and right-hand taps.
- Auto Strum for exact same-time block chords, wired into pick-stroke direction and strum balance.
- Deterministic Player Feel timing/energy interpretation with cognitive, dexterity, and endurance meters.
- Copyable JSON settings export for DAW audition handoffs.
- `Amp Feedback` control with onset-ducked dominant-band/string-focus feedback for controlled harmonic takeover.
- Six-string voice allocation: repeated or dense MIDI input reuses physical string voices instead of accumulating generic synth voices.
- Dedicated feature-audition, player-articulation, slide, pick-stroke, and auto-strum MIDI clips plus offline render tooling.

Current model label:

```text
StringVoice EG-089 ModalFormantTone
```

## Demo

![Guitar AG running as a VST3 instrument in Bitwig](assets/demo/guitar-ag-bitwig-screenshot.png)

Short MP3 render from an earlier modeled guitar voice:

<audio controls src="assets/demo/guitar-ag-test-2026-05-03-1341.mp3"></audio>

[Download or play the MP3 demo](assets/demo/guitar-ag-test-2026-05-03-1341.mp3)

Planned demo clips:

- Clean DI modeled guitar demo: coming soon at `assets/demo/guitar-ag-v0.3.1-clean-di.mp3`.
- Amp-sim context demo: coming soon at `assets/demo/guitar-ag-v0.3.1-through-amp-sim.mp3`.
- MPE independent bend demo: coming soon at `assets/demo/guitar-ag-v0.3.1-mpe-bend.mp3`.
- Player articulation and Auto Strum demo: coming soon at `assets/demo/guitar-ag-v0.3.1-articulation-strum.mp3`.
- Slide and feedback demo: coming soon at `assets/demo/guitar-ag-v0.3.1-slide-feedback.mp3`.

The most useful first demos are short, dry, and direct: a clean DI clip that proves the plugin is not a sample library, and an MPE clip where one held chord tone bends while the others stay fixed.

## Why This Exists

Many virtual guitar instruments rely on large sample libraries, keyswitch maps, or fixed articulation sets. Guitar AG explores a different direction: a compact physical model with continuous controls for the in-between behaviors that are hard to cover with samples.

The motivating question is simple:

> What if an expressive electric guitar VST could be modeled instead of sampled, small enough to download quickly, and easy to compose with directly in a piano roll using notes, automation, and MPE expression instead of keyswitch-heavy sample programming?

The instrument is meant to be performance-capable, but it is especially aimed at authored parts: write the notes, draw or record the expressive curves, then let the model add a tunable amount of guitar-player interpretation. `Legato Articulation` is one example: at low values it stays closer to picked-note playback; at higher values it can interpret eligible note transitions as hammer-ons, pull-offs, or taps.

The first major success condition was:

> Hold a chord and bend one note independently with MPE while the other notes stay put.

That milestone is now implemented.

The current frontier is more musical than infrastructural: turning ordinary MIDI notes into plausible guitar-player gestures, and giving the modeled strings enough amp-adjacent behavior that feedback and sustain can become part of the performance instead of only a post-effect.

Perfect guitar realism is not claimed. This is a playable research instrument, a useful DI tone source, and a living example of how an AI-assisted development loop can move from idea to working VST3.

## Quick Start

### macOS

Prerequisites:

- CMake 3.22 or newer.
- Apple Command Line Tools or Xcode.
- Git.
- A local JUCE checkout.

Example setup:

```bash
git clone https://github.com/juce-framework/JUCE.git ~/code/JUCE
git clone https://github.com/ArneGleason/guitar-ag.git
cd guitar-ag
cmake -S . -B build -DJUCE_PATH=~/code/JUCE -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release --target GuitarAG_VST3
```

Install to the user VST3 folder:

```bash
scripts/install-vst3.sh --build
```

Installed location:

```text
~/Library/Audio/Plug-Ins/VST3/Guitar AG.vst3
```

### Windows

Windows builds should be made on Windows.

Prerequisites:

- Visual Studio 2022 or Visual Studio Build Tools with MSVC C++ tools.
- CMake.
- Git.
- A local JUCE checkout.

Example PowerShell flow:

```powershell
git clone https://github.com/juce-framework/JUCE.git C:\code\JUCE
git clone https://github.com/ArneGleason/guitar-ag.git
cd guitar-ag
cmake -S . -B build -DJUCE_PATH=C:\code\JUCE
cmake --build build --config Release --target GuitarAG_VST3
```

Typical Windows VST3 install location:

```text
C:\Program Files\Common Files\VST3\
```

Cross-compiling a Windows VST3 from macOS is not the recommended path. JUCE/CMake keeps the source portable, but VST3 binaries are platform-specific and are easiest to build and test on the target OS.

## Releases And Downloads

Compiled plugin binaries should be distributed through **GitHub Releases**, not committed directly into the repository.

Current release assets:

- `GuitarAG-v0.3.1-macOS-vst3.zip`
- `GuitarAG-v0.3.1-Windows-vst3.zip`

Recent earlier assets:

- `GuitarAG-v0.3.0-macOS-vst3.zip`
- `GuitarAG-v0.2.6-macOS-vst3.zip`
- `Guitar-AG-macOS-v0.2.0.zip`

Future release assets should use consistent names:

- `GuitarAG-vX.Y.Z-macOS-vst3.zip`
- `GuitarAG-vX.Y.Z-Windows-vst3.zip`

Release packaging can be automated later with GitHub Actions so macOS and Windows builds are attached automatically to tagged releases.

Download the latest release from:

```text
https://github.com/ArneGleason/guitar-ag/releases
```

## MPE Setup Notes

In the plugin UI:

- Enable `MPE Mode`.
- Leave `MPE Bend Range` at `48.0 st` for Bitwig's default MPE pitch-expression range.
- Use `MPE Pressure Amount` and `MPE CC74 Amount` to scale per-note pressure/timbre response.

In the DAW:

- Enable MPE/note expression for the instrument track.
- Match the DAW note-expression pitch range to the plugin's `MPE Bend Range`.

If the DAW and plugin ranges disagree, a drawn two-semitone bend will not sound like two semitones. This is why the bend range is visible in the UI.

## Feature Audition MIDI

The repo includes structured MIDI audition clips:

```text
tests/midi/guitar-ag-feature-audition.mid
tests/midi/guitar-ag-player-articulation-audition.mid
```

The feature-audition file walks through open strings, velocity dynamics, strummed chords, short releases, mod-wheel vibrato, key/poly aftertouch, MPE pitch bend, MPE pressure, and MPE CC74.

The player-articulation file focuses on guitar-like arpeggios, hammer-on and pull-off candidates, mixed legato phrases, and right-hand tapping patterns. It is useful for testing `Legato Articulation` from 0% through 100%.

See `docs/audition-midi.md` for the bar-by-bar guide, suggested plugin setup, and offline A/B examples.

## Offline Render Tool

The repo includes a command-line renderer that uses the same `AudioEngine` as the plugin. This made it possible to run quick experiments without opening a DAW.

Example:

```bash
cmake --build build --config Release --target GuitarAGOfflineRender

build/GuitarAGOfflineRender_artefacts/Release/GuitarAGOfflineRender \
  --midi tests/midi/single-note-calibration.mid \
  --output build/diagnostics/guitar-ag-test.wav \
  --sample-rate 48000 \
  --block-size 512 \
  --tail-seconds 2.0 \
  --legato-articulation 1.0 \
  --amp-feedback 0.75
```

The offline renderer is useful for DSP comparison and regression checks. Its
default legacy-engine tone is the same EG-089 recipe used by the VST3;
`--legacy-tone-recipe previous` restores the EG-088 tone for controlled
regressions. It does not replace testing the VST3 in a real host such as Bitwig,
Reaper, Ableton Live, or another DAW.

## Reference Capture Tool

The repo also builds `GuitarAGReferenceCapture`, a separate JUCE desktop app for
recording clean DI research references through an audio interface. An agent can
prepare a focused JSON brief, the human can record and audition multiple takes,
and approved/rejected decisions are preserved in a session manifest beside
external mono 24-bit WAVs. The recordings guide synthesized model parameters;
they are not playback assets for the plugin.

See `docs/reference-capture-tool.md` for the Focusrite setup, request generator,
approval loop, and muted-versus-ringing comparison method. The ordered capture
checklist is in `docs/reference-capture-inventory.md`; complete only its setup
and minimum-baseline phases before returning for analysis.

## Development Process

We started with a rough idea: a lightweight physical-model electric guitar VST that could act as a clean DI instrument without samples, then built it in small auditionable steps. First we made the JUCE/CMake VST3 shell and a simple plucked string, then repeatedly listened, measured, and adjusted the model through pickup behavior, sustain, wound/plain string character, pick stiffness and texture, palm muting, harmonics, string age, intonation, fret pressure, finger noise, vibrato, whammy behavior, aftertouch bend, MPE per-note pitch bend, and MPE pressure/CC74 expression.

The v0.3.0 iteration moved the project from a playable modeled guitar core toward a more guitar-aware performance surface. `Neck Slide` lets a held note or chord shape move like an authored slide lane, while `Fret Steps`, `Slide Lift`, and separate up/down squeak controls keep it from sounding like only a whammy bend. `Pick Bite`, `Pick Stroke`, `Strum Speed`, and `Strum Balance` model more of the right hand: repeated notes can alternate, string crossings use economy direction, and exact same-time block chords can be fanned across strings by the instrument instead of hand-staggered in MIDI. `Player Feel` adds deterministic timing and energy variation from cognitive load, dexterity load, and endurance, with visible meters and recovery/reset controls so a DAW part can feel performed without becoming random. The Articulation and Performance pages now use primary rows with disclosure tweaks so the control surface is less crowded.

The v0.3.1 iteration tightens the performance interpreter around real DAW authoring. It adds `Input Octave` for host octave-label differences, auto drop tuning for sub-E2 guitar parts, more robust simultaneous chord assignment, panic reset controls, and assignment diagnostics. It also fixes a Bitwig/MPE case where pitch wheel, CC74, and pressure resets arriving in the same sample as chord note-ons could bypass chord-aware assignment and collapse E2+B2-style dyads onto the low E string.

Under the hood, the weekend also included a code-level optimization cycle. Pitch modulation is cached at a short control interval, feedback weights are cached outside the modal inner loop, transient contact trigonometry uses narrow fast approximations, and the large render path was split into clearer helper stages. The intent is still the same: a clean DI modeled guitar source that can feed external amp/cab tools, with MPE and automation doing the expressive work.

The process is very "warmer/colder": Codex makes a narrow hypothesis and builds it, the human tests in Bitwig and gives musical feedback, and the project keeps or redirects each experiment based on what actually sounds convincing. The repo has grown from documentation and an empty shell to a buildable, installed, versioned VST3 with real-time modeled guitar-like sound, useful performance controls, offline render tooling, and the core MPE goal working: independent pitch and expression control for notes via MPE.

## By The Numbers

As of the `EG-081 ArticGroups` release-candidate milestone:

- Git commits before the release-prep commit: 119.
- Model checkpoints documented or build-labeled: 82.
- VST parameters: 40.
- Editor pages: Setup, Pickup, Perform, Vibrato, MPE, Whammy, and Artic.
- Plan files: 95, including slide gesture, finger squeak, pick-stroke, player-feel, Auto Strum, and tone-realism plans.
- Audition MIDI files: 10 fixtures covering feature, articulation, slide, pick, strum, register, promotion, and calibration checks.
- Offline renderer flags now cover core tone controls, slide controls, MPE expression, pick/strum controls, player feel, legato articulation, and amp feedback.

## Repo Guide

- `src/dsp/` — audio engine, string voice, pickup/tone stage, fretboard mapper.
- `src/plugin/` — JUCE processor and editor.
- `tools/` — offline render and reference-capture companion apps.
- `scripts/` — analysis, MIDI generation, reference-data, and install helpers.
- `docs/requirements.md` — product requirements.
- `docs/architecture.md` — component boundaries.
- `docs/mpe-behavior.md` — MPE behavior and routing notes.
- `docs/dsp-notes.md` — DSP experiments and listening notes.
- `docs/realism-vision.md` — longer-term research direction.
- `docs/build-notes.md` — build and install details.
- `plans/` — milestone-by-milestone implementation plans.
- `DECISIONS.md` — accepted decisions.
- `LEARNINGS.md` — accumulated project memory.

## Contributions And Feedback

Guitar AG is early and experimental. The most useful feedback right now is practical and specific:

- Does the VST3 load in your DAW?
- Does it produce clean output at normal levels?
- Does MPE pitch bend affect only the intended note?
- Do MPE pressure and CC74/timbre affect the intended voice?
- Which controls feel musically useful, and which ones feel synthetic or confusing?
- Are the automatable controls useful for piano-roll composition without keyswitches?
- Do the Mac and Windows release zips install cleanly?
- Are there DSP, guitar-performance, or JUCE/plugin-hosting bugs worth fixing first?

Good contribution areas:

- DAW compatibility checks in Bitwig, Reaper, Ableton Live, and other VST3 hosts.
- MPE controller testing with LinnStrument, Seaboard, Push, Osmose, or other expressive controllers.
- Short demo clips and MIDI test cases.
- Real-time-safe DSP improvements.
- Build packaging and GitHub Actions automation.

## Non-Goals

For now, Guitar AG does not aim to be:

- A sample library.
- A full amp/cab/effects suite.
- A perfect named guitar emulation.
- A finished commercial-grade release.
- A complete MPE implementation for every possible zone/master-channel edge case.

The current aim is simpler and more fun: a compact modeled electric guitar instrument that is playable, inspectable, hackable, and useful enough to keep improving.

## License

Guitar AG's own source code is released for **noncommercial** use under the [PolyForm Noncommercial License 1.0.0](LICENSE).

In practical terms: you may study it, build it, modify it, share it, fork it, and contribute changes back for noncommercial purposes, provided the license and required notices stay with the software. Commercial use, paid redistribution, commercial plugin bundles, and commercial modified builds require separate permission from the repository owner.

Because the license restricts commercial use, this is best described as **source-available noncommercial software**, not OSI-approved open source.

See [NOTICE](NOTICE) for required attribution notices, [COMMERCIAL.md](COMMERCIAL.md) for commercial-use guidance, and [CONTRIBUTING.md](CONTRIBUTING.md) for contribution notes. External dependencies such as JUCE remain under their own licenses.
