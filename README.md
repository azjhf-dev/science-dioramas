# science-dioramas

Interactive three.js science dioramas for MOE primary school science (P3/P4, 2027 cohort prep).
Static pages, mobile-first, single-threaded (no SharedArrayBuffer) so they host on surge.sh.

Original work. Inspired by the publicly described techniques in u/evorjh's offline-rendered
three.js dioramas (sine-sum water, instanced leaf cards) — no code from that project; it is
closed source.

## Demos
- `index.html` — Pond Life Cycles (P3 "Cycles: plants and animals"): tap the frog, dragonfly,
  plant or fish to step through its life cycle; "Watch it grow" auto-plays the stages.
  Live: https://ash-science-dioramas.surge.sh
- `water-cycle.html` — The Water Cycle (P5 "Cycles: water"): tap the sun, sea, cloud or rain to step
  through evaporation, condensation, precipitation and collection.
  Live: https://ash-science-dioramas.surge.sh/water-cycle.html
- `light-shadows.html` — Light and Shadows (P3 "Energy: light"): move the sun through the day,
  sweep a torch at night, and swap the object between opaque, translucent and transparent to see
  how shadows form and change. Live: https://ash-science-dioramas.surge.sh/light-shadows.html

## Stack
Vanilla ES modules + vendored three.js 0.187.0 (`vendor/`, MIT, licence included). No build
step; publish the folder as-is (`surge ./ <domain>`).
