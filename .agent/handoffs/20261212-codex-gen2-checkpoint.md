# Gen 2 listening checkpoint · December 12, 2026

Arne stopped after Plan 0129. Keep the compact interface and its
macro-to-detail workflow. The guitar still falls well short of the
electric sound he wants. No specific solver or diagnosis was endorsed.

## Resume

Use the tip of `codex/0111-string-physics` on ArneGleason/guitar-ag.
The last playable code commit is `2dbafa5c5046bec7de91bb525d06cd16f05bd374`.
The Windows working files matched its tree before this handoff, even
though the local Git checkout still pointed to the older 0109 branch.
Check for subsequent edits before reconciling worktrees.

Open **Gen2.cmd** on this PC. A fresh checkout needs Python with NumPy
and `python tools/audition/build_controls.py` from the project root.
Open **dist/Guitar-AG-Gen2.html**. The page has 33 demos, player styles,
string controls, A/B and local presets. Generated files, browser settings
and private reference recordings stay off GitHub. VST3 0.3.1 is unchanged.

## Listening direction

The earlier concerns were an FM-like quality, a sharp chirp at the pick
and mechanical engagement and release. Establish which of those survives
comparison with real clean DI on a short phrase. A useful first experiment
would isolate attack, sustained motion and stopping on the same passage.
Let Arne judge the difference before more parameter sweeps or a C++ port.

- **Second Touch** compares Fresh and Continuous on the same moving-pick
  model. Start at zero intonation and pressure. Compare the repeated
  notes, stops and fretted E against open E separately.
- **Hammer & Pull** compares 21 picked attacks with five picked starts
  and 16 fretting gestures. The shortcut selects Written and Continuous.
- **Glass Harbour** is the longer cross-picking reference. Arne preferred
  roughly 10% side modes here. The earlier 50% preference was for isolated
  plucks. Keep Original available as a baseline.

The browser computes loops ahead of playback. Its contact solver is an
experiment. See [DSP notes](../../docs/dsp-notes.md) and the
[new engine plan](../../plans/0125-new-engine.md).
