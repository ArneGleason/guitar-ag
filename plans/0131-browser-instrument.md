# 0131 · Browser instrument and web editor

Develop the instrument in [SixStrings.html](../SixStrings.html).
Refresh the page after source edits. This route needs neither a server
nor a plug-in rebuild. See the [listening guide](../tools/six-strings/README.md).

## What runs today

The editor reads snapshots and sends commands. Web Audio runs a
six-string model in an AudioWorklet. The mapper ports the C++ scoring
heuristics to JavaScript. A search over string occupancy masks assigns
chords without collisions. Each string owns one sounding note. A direct
fret click pins the string. The synthesized sound and displayed fingering
come from the same assignment. Preview mode simulates the first voicing
without starting audio.

The temporary model uses 32 primary partials and 13 side modes per string, one vibration plane,
an initial deflection or velocity impulse, and energy-dependent modal
drive. Repeated notes on the same string can retain motion. A new fret
replaces that state. The display uses a slower illustrative phase for
the string shape. It reads the vibration amplitudes from the solver.
The drive symbol indicates strength, not a measured actuator location.
The violet overlay uses measured side amplitudes with 64× display gain
before compression. It illustrates the separation by integrating the
gap at 1/20 speed. The Hz readout uses the actual audio rotation angles.
Hovering on the logarithmic bars isolates a partner in the display only.

## Transition to JUCE

Keep the editor assets independent of the renderer. Replace browserBackend
with a JUCE adapter and route parameter gestures, automation updates,
presets and state through the processor. Replace the editor's silent
preview call with an adapter-supplied snapshot. Bundle local web resources
with the new VST3 release and use JUCE 8 WebBrowserComponent with WebView2
on Windows. Keep the current GuitarAG browser flag disabled. Reference
[JUCE WebView integration](https://juce.com/blog/juce-8-feature-overview-webview-uis/).

Audio and note ownership must remain in the processor when the editor
closes. Send compact copies of fret positions, levels and drive values
to the message thread at display rate. Never call the web view from the
audio thread. Replace the browser's allocating note search with a bounded
native implementation. Compare saved MIDI and render traces before
assuming native parity. Verify automation while closed, controller focus,
resizing, state recall and MPE in Bitwig. None of these host checks has
been run for the new instrument.
