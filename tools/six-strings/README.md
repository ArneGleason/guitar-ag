# Six String Theory · Listening guide

Open **SixStrings.html** in the checkout using Chrome. After editing,
refresh the same page. To make a portable copy, run
`node tools/six-strings/render.mjs` and open **dist/SixStrings.html**.
That command also makes the single-note study and a 24-second Wire
comparison in Pluck, Hold, Climb order. The generated files stay local.

For a consistent MIDI permission in desktop Chrome, run
`node tools/six-strings/serve.mjs` from the project root and open
[Six String Theory](http://127.0.0.1:3188/). This serves the current editor
and engine from the checkout. Stop the server with Ctrl+C.

Select **▶ Guide** for a 20-second overview. Ten further chapters each
compare three to five sounds, five seconds each. Select an example to play it again,
pause to study a diagram, or scrub to a particular moment. **Control
reference** opens the written instructions. Close the guide to hear
the live instrument again. If a phrase was running, its clock has
continued in the background.

Each chapter renders locally from the same synth as the live instrument.
The illustrations use its measured string assignments, partial levels
and plate response, with motion slowed and magnified for visibility.
Examples use their own settings and follow the main Output slider.

## Upper beats

Select the **Side modes** phrase, then choose **Wire · Original** under
**Try with loop**. Switch between the three Wire sounds while the first
high E rings. Only the upper beat curve changes. Listen again as the
single note becomes a pair, an arpeggio and a chord.

In **Banks → Side modes**, all seven sounds use 200% depth. Compare
**Close Unison** at 14% spacing with **Wide Brush** at 185%. **Glass Tide**
sweeps spacing once every 6.25 seconds. **Spinning Wire** sweeps 1.4 times
per second. Change the phrase next to Play to hear any sound on another
loop. The guide's **Side modes** chapter also compares all three curves.

Try **Bare Wire** on **Same pitch** with **Side modes** at 200% and
**Spacing** at 100%. Open **Fine tune** under **Side modes**. Switch
from **Original** to **Smooth** during the first sustained high E. The
fastest active pair slows from about 40 Hz to 12.5 Hz. **Slow** takes
it to about 7.4 Hz. Listen again as the lower notes join. Keep the
setting you like when saving your patch. The readout follows the string
in Motion, and hovering a partial shows its individual gap.

## Quality

Use **Quality** beside MIDI input. **Full** is the default. **Economy**
reduces the upper partials and display updates. It keeps all six strings,
all plate modes, the same note timing and all modulation. Switch during
a loop and listen to the next attacks. Bright strikes and deep side modes
make the difference easiest to hear. The browser remembers your choice
across sounds. The listening guide always plays in Full.

Run `node tools/six-strings/benchmark.mjs` for a comparison or add
`--verify` for a sample comparison with Upper beats set to Original in
both engines. Both commands need the 0143 commit
in Git history or the path to its engine.js in SIX_REFERENCE.

## Preset banks

Open **Banks** beside the sound name. Choose a bank or search across
all 54 factory sounds and your own. Select a row to load it in the
active A/B slot. Use Play in the browser to compare while the current
phrase loops. **Done** keeps your choice. The arrows beside the sound
selector step through that bank. **Return** restores the starting sound,
including edits, until you save or start comparing from another edit.

Each loop has three suggestions under **Try with loop**. Choosing a
loop only changes the notes. A sound takes effect when you select it.
Try **String crossing** with Nylon Parlor, Touch Carousel and Tin Roof.
In **Workshop**, compare Bare Wire with Side Pairs, or One Bridge with
Six Bridges. In **In motion**, Everything Moves uses all 29 destinations.

Choose **Save** and enter a new name. To update a personal sound, keep
its name and choose **Update existing**. To delete it, select the saved
sound in **Banks** and confirm **Delete**. The working settings remain
in the editor. Factory presets are read-only. An asterisk marks edits.

**My sounds** stays in the current browser profile at the current address.
Use **Export** for a JSON backup before clearing site data or changing
machines. **Import** merges a backup. Identical presets are skipped and
conflicting names receive a numbered suffix. A bank contains sound and
playing settings, including oscillator assignments. Output level, loop
and MIDI device remain independent.

## Try it yourself

1. A fresh tab opens on **Workshop → Across the Neck** with **Open voicings**.
   Press Play to hear a downstroke travel from low to high. Compare
   **Concert Harp** and **String Choir** for longer tails. Try **Nylon
   Parlor** in Traditional for a gentle alternating strum. The six dots show the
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
   B, edit one side and compare. The editor keeps both edits, the selected
   phrase and detail panel on refresh in the same tab when session storage
   is available. Playback and MIDI connections start off. MIDI input
   requests browser permission only when enabled. Choose a keyboard for
   note on, note off and velocity in the current range E1 to E6.
5. Play **Copper Key** and hold an A below middle C. Sweep **Side modes**
   from 10% to 50%, past the violet tick at 100% and up to 200% for deeper
   beating. Open **Fine tune** below that dial and lower
   **Spacing** to 50% for half-speed beating. **Bypass** preserves your
   amount and spacing. The violet bars show the side resonances.
6. In **Motion**, toggle **Sides ×64** to compare the violet overlay with
   the combined mint trace. Hover over a bar in **Partials** to isolate its
   partner visually. The Hz readout follows the strongest partner when
   the pointer leaves. Dragging the string still sets the contact point.
7. Choose **Feather Tap** and **Held single**, or hold a key for two seconds.
   Under **Feed → Fine tune**, try **Swell level** at 40% and 80%. Keep
   Feed at 100% and compare Force at 1% and 80%. A softer attack takes
   longer to reach the same target. Zero force on a resting string is silent.
   Switch Sustainer to **Hold** to hear the touch-dependent version.
8. **Held only** damps released notes quickly while allowing a held key
   mapped to an open string. **Fretted only** also removes open strings.
   Try E4 on open high E and on B fret 5. The mapper looks for fretted
   alternatives for unpinned notes. Unplayable notes are counted as unassigned.
9. Try **Harmonic Touch** on **Held single**. The finger arrives at 320 ms,
   touches the midpoint for 120 ms and lifts. Try ⅓ and ¼. In Manual, hold
   **Z** or **Touch**. Drag the pink handle or Shift-drag across Motion.
   Hold applies sustained contact after the delay. Full stop silences the
   entire string after the delay regardless of contact pressure or point.
10. **Quick Swell** triples feedback growth speed. Swell level now sits
    below Sustainer as well as in Feed detail. Moving it selects Feedback.
11. In **0133 Stereo**, play **String crossing**. Start with **Pan** centred
    and move **Width** from 0% to 100%. The six dots at the right of the
    fretboard show the positions. Low E moves left, high E moves right.
    Pan moves the group, narrowing the spread near the edges. Double-click
    both sliders for centred mono. Sounds start at 50% width.
12. Above Damper, change **Picking** from **Manual** to **Strum**.
    Choose **Long · 30 ms** and **First key**. Hold
    a chord on the MIDI keyboard and check the key count and spread.
    Try **Short · 5 ms** for tighter groups. First key attacks immediately
    and reserves its string. Whole chord waits for the entire group, then
    sweep in physical string order. Per string sets the gap between
    attacks. Try **Open voicings** to hear a written chord strummed on
    the beat. Manual restores direct playing and hides the timing row.
    Switching back to Strum recalls the previous window, start and gap.
13. In **Manual**, choose **Alternate** under Direction and try
    **String crossing**. Move **Force balance** left to favour downstrokes
    or right to favour upstrokes. At either end one direction gets 150%
    of the original force and the other gets 50%. Double-click for even.
    Try **Open voicings** with Strum on. Each chord counts as one stroke.
    Use **Whole chord** for a strict sweep on live keyboard chords.
14. **Next** outlines the upcoming direction. Click a direction to
    cue it once (orange) or click again to cancel. Alternate resumes
    with the opposite direction. Fixed Down or Up returns to that setting.
    Each built-in loop starts down in Alternate unless a cue is waiting.
    For Bitwig, route both notes and stepped MIDI CC 20 pulses to a MIDI
    port selected in Chrome. Send 32 for down (1–63) or 96 for up (64–127)
    just before the note or chord. Return to zero between pulses. Zero
    leaves the cue armed. Mute all clears it.
15. Choose **Moving Touch** and **String crossing**. Watch the hollow
    orange marker travel to the next contact while the pink damper moves
    independently. Hold one note to isolate the moving damper, then play
    repeated notes to hear the changing pluck. In Manual, hold Z to make
    contact. Halfway up Pressure gives 20% pressure.
16. Click the wave beside a slider or dial to open its sine controls.
    The first click starts a gentle sweep. Violet waves are active.
    Adjust **Amount** and **Speed** (0.02–10 Hz). At 100%, the peak
    offset is half the control range, clipped at the ends. The control
    itself sets the centre. Close the row to keep the oscillator running.
    Click **On** to bypass it without losing its settings.
17. In **Timed touch**, Delay and Duration give short times more travel.
    Their midpoints are 190 ms and 141 ms. Focus either slider and use
    the arrow keys for 1 ms adjustments. Double-click for the preset value.

18. Try **Cedar Table**, **Poly Keys** and **Silver Sheet** with
    **Open voicings**. Hold the material fixed and compare **Shared**
    and **Separate**. Drag the mount diagram or move **Mount spread**
    from 0% to 100%. The dots show local vibration and the Hz label
    shows the lowest resonance of the unloaded plate.
19. **Material** blends wood at 0%, plastic at 50% and metal at 100%.
    Larger Size lowers the resonances. Greater Thickness raises them.
    **Coupling** sets how much energy passes between strings and plate.
    **Body mix** at 100% isolates the plate. At 0% the strings still
    feel its load. Select **Off** for the original disconnected sound.

The page is a browser prototype. Doubling, bow,
effects, full MPE and host automation remain on the
[roadmap](../../plans/0130-six-strings.md).

Run `node --test tools/six-strings/test-engine.mjs tools/six-strings/test-study.mjs tools/six-strings/test-lessons.mjs tools/six-strings/test-banks.mjs`.
