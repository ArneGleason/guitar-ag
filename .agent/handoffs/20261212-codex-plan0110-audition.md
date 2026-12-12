# Plan 0110 - Local performance audition

Windows implementation f9384c547a91dc8fe76bb82a703f61643cd8f999 on
codex/0110-performance-audition, based on Plan 0109. The Windows checkout
has read-only Git metadata. Compare its working files with this branch
before switching. Preserve any new local edits.

Open Audition.cmd for the browser editor or dist/Guitar-AG-Audition.html
for the generated listening copy. See tools/audition/README.md to rebuild.
The JUCE host built with no warnings. Five tests passed, including native
pitch isolation and layer comparisons. Standalone playback and switching
were exercised. The sandbox timed out on loopback, so verify the full
editable launcher in a normal Windows session.

Listen to Hold the bend and Pick attack first. Ask for the preferred take
and settings. No production changes or Plan 0109 listening verdict implied.
