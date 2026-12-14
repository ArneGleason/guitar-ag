# 0145 upper beats

Tested code cb7c7b78016a70ecedd9e79a42d3579143cf4cdf on
`codex/0145-six-string-clarity`. The Windows server still uses the
original working files. The separate Git checkout is described in
the [0144 handoff](20261213-codex-six-string-performance.md).

Use Bare Wire with Same pitch, Full, Side modes 200%, Spacing 100%.
Open Side modes fine tuning. Compare Original, Smooth and Slow. The
first E4 shows 39.9, 12.5 and 7.4 Hz for the fastest pair. The user
hears fizz with high side participation. A listening verdict is pending.
No oversampling, filtering, preset revoicing or native builds in this pass.

62 tests passed. Original Full matched the 0143 reference for 11,496,576
stereo frames. Chrome verified live switching, the readout and recall.
Median render time on this PC in milliseconds per second for the three
curves was 18.91 / 19.10 / 18.97 on Bare Wire and 35.81 / 36.70 / 36.07
on Everything Moves. These were nine Node trials after three warmups
using Open voicings at 48 kHz in stereo blocks of 128, Side modes 200%.
