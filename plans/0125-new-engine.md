# 0125 · Guitar AG, new generation

Gen 2 is a working name for the new VST3. Keep the existing instrument
at 0.3.1. Develop the new voice separately. There is no need to match
the sound of old sessions or build a legacy compatibility mode.

## Listening references

- Use the String Physics moving-pick model for dry single-string attacks,
  two-axis motion, stiffness, support losses and pickup response.
- Use Glass Harbour to check cross-picking, chords and a new pick stroke
  encountering existing displacement and velocity. Its fixed balance
  and core-and-wrap sensitivity are alternatives under evaluation.
- Keep Side modes adjustable across the full range. Compare bypass,
  9–10% on Glass Harbour, 50% on single notes and the chorus-like 100%.
  The browser blends renders. The real-time voice should generate the
  changing sound directly.
- Preserve the musical goal of interpreting square piano-roll input
  while respecting explicit bends and per-note expression.

## First implementation milestone

Build one real-time-safe C++ string voice. Use the same implementation
in an offline comparison renderer and later in the new plugin. Start
with an isolated pluck and repeated strokes at a held fret. Compare
the new voice with the corresponding String Physics renders at matched
levels. Check timing, stability and CPU cost before scaling to six strings.

## Instrument milestones

1. Run the Glass Harbour score through six modeled strings and compare
   against the current listening loop. Keep the score and pickup
   assumptions explicit so differences are attributable.
2. Host that engine in a new VST3 target. Connect MIDI, MPE, fretboard
   assignment, performance controls and automation. Reuse supporting
   code where useful without tying the new voice to legacy behavior.
3. Give the new plugin a clear audition source. Verify that automation
   works on ringing strings, the instrument recalls its own saved state
   and the hosted sound agrees with the comparison renderer.
