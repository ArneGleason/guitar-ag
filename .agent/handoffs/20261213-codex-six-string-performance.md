# Six String Theory 0144 handoff

The original listening reference with 48 presets is on
`codex/0143-six-string-theory` at 51e003897dcd097a6396e5ee2cac417f7ab73564.
Use `codex/0144-six-string-performance` for further work. The tested code
is 5a5fd4995c534e20c592ae4b64a9e461eb1c527b. Felt Piano was retired separately.

On the Windows PC the original checkout has read-only Git metadata.
The server uses its working files. The synchronized Git checkout for
this pass is at `C:\workspace\guitar-ag-publish-0143`. Check for edits
before switching checkouts. Other machines can fetch the branch directly.

## Validation

- All 59 Six String Theory tests passed. Run the four test-*.mjs files
  under tools/six-strings with Node's test runner.
- Full matched both channels across 11,496,576 stereo frames. See
  [Plan 0144](../../plans/0144-six-string-performance.md) for timings.
- In Chrome the loop stayed active when switching to Economy. The choice
  survived refresh. Restored Full. Quality changes apply per new strike.

## Next session

Audition bright strikes, feedback and moving side modes in Economy.
Check real-time load with a slower computer and small audio buffers.
Keep Full selected by default until there is evidence for automatic
selection. The guide always uses Full. This pass covers the browser
instrument only. No native VST3 build or DAW performance test was run.
