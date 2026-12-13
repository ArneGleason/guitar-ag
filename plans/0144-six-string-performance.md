# 0144 · Six String Theory performance

Start from the listening checkpoint 51e003897dcd097a6396e5ee2cac417f7ab73564.
Keep that branch available with its original presets.

1. Retire Felt Piano and update the Same pitch suggestions separately.
2. Benchmark stereo rendering with realistic 128-frame calls, including
   idle, single, six-note, shared, separate and modulated workloads.
3. Optimize Full with unchanged samples. Compare both channels to 0143
   across factory sounds, live changes, note releases and multiple rates.
4. Offer Economy as a manual local preference, independent of the patch.
   Check switching under held notes, dynamic modulation and guide isolation.
5. Document how to reproduce results before any native plug-in port. A
   JavaScript benchmark cannot predict CPU use in a DAW.

## Measurements

Node v24.14.0, Windows, Intel Core i9-14900KF. Median wall time in
milliseconds to render one second of stereo at 48 kHz, 128 frames per
call, nine trials after three warmups. Excludes UI and worklet messaging.
These numbers describe this run on this PC. Lower is better.

| Workload | 0143 | Full | Economy |
| --- | ---: | ---: | ---: |
| Idle | 0.67 | 0.28 | 0.30 |
| Single | 5.47 | 3.92 | 2.57 |
| Six dry | 28.48 | 19.47 | 12.09 |
| Picking | 11.21 | 8.54 | 5.23 |
| Shared | 42.76 | 36.62 | 26.33 |
| Separate | 53.14 | 44.15 | 33.95 |
| All mods | 43.22 | 39.72 | 28.46 |

Full matched 0143 byte for byte across 11,496,576 stereo frames in
the scripted checks. Each of 47 retained sounds was exercised at 44.1,
48 and 96 kHz with chord attacks, parameter edits, touching, additional
notes and mute. These are finite checks. Economy is an intentional
approximation and should be auditioned separately.
