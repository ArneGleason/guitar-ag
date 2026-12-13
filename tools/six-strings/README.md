# Six Strings · Listening guide

Open **SixStrings.html** in the checkout using Chrome. After editing,
refresh the same page. To make a portable copy, run
`node tools/six-strings/render.mjs` and open **dist/SixStrings.html**.
That command also makes the single-note study and a 24-second Wire
comparison in Pluck, Hold, Climb order. The generated files stay local.

1. Play **Wire Bloom** with **Open voicings**. The six dots show the
   selected frets. Amber marks fresh contact. Mint marks a held string.
   Set Motion to a specific string to follow it through every chord.
2. Try **Held single**. Change Feed and Ring while it sounds. Compare
   Hold and Climb. Move the contact marker for the next attack. Select
   Fibre, Wire or Glass, then open Fine tune under Position to adjust
   stiffness or under Ring to change the loss of upper partials.
3. Stop the phrase. Play A S D F G H J K for C3 to C4, with W E T Y U
   as the accidentals. Hold a chord or click a particular fret. Compare
   the same E4 at open high E, B fret 5 and G fret 9.
4. Use the top menu for sounds and the Play menu for phrases. Copy A to
   B, edit one side and compare. A/B edits last until refresh. MIDI input
   requests browser permission only when enabled. Choose a keyboard for
   note on, note off and velocity in the current range E1 to E6.

The page is a browser prototype. Cross-string coupling, doubling, bow,
effects, full MPE and host automation remain on the
[roadmap](../../plans/0130-six-strings.md).

Run `node --test tools/six-strings/test-engine.mjs tools/six-strings/test-study.mjs`.
