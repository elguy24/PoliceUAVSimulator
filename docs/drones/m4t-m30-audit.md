# Matrice 4T / Matrice 30T audit (Dec 2026)

> **Rule (Guy, Dec 2026): do not change the Matrice 4T body / arm / leg / battery colours.** He restored the GLB colours on purpose in 1.9.201 (code marker M4TPAINT0). The light-grey repaint in round 2 below is superseded. Propeller colours also stay as they are.

Sources: https://enterprise.dji.com/matrice-4-series/specs , https://enterprise.dji.com/matrice-30/specs , official product galleries on enterprise.dji.com.

## Gap table

| Item | Real (official) | Sim before | Fix |
|---|---|---|---|
| M4T gimbal tilt (controllable) | −90° … +35° (mechanical −140° … +113°), 120°/s, no pan control | −90° … +70° | gimbalRange [-90, 35] |
| M30T service ceiling | 5000 m with standard 1671 props (7000 m only with 1676 high-altitude props) | 7000 m | ceiling 5000 |
| M30T IR palettes | White Hot, Black Hot, Tint, Iron Red, Hot Iron, Arctic, Medical, Fulgurite, Rainbow 1, Rainbow 2 | all 11 sim palettes (incl. Red Hot) | irPalettes = official 10 |
| Airframes, props, beacon, gimbal | official photos | CAD-based models, match in shape and colour | no change |
| Pilot 2 camera screen | Pilot 2 screenshots on the product pages | close recreation (top bar, SPD/ALT/VS, compass, map, camera panel) | no change |

## Confirmed (already correct)

- M4T: 1219 g / MTOW 1420 g, 21/19/18 m/s, ascent 10 / descent 8 m/s, 6000 m, 49 min (hover 42), wind 12 m/s, IR 640×512 DFOV 45° 28× digital, tele 112× hybrid, LRF 1–1800 m, 10 palettes, −10…40 °C, no IP rating.
- M30T: 3770 g / MTOW 4069 g, 23 m/s, ascent 6 / descent 5 m/s, tilt 35°, pitch 150°/s, yaw 100°/s, IP55, −20…50 °C, 41 min (hover 36), gimbal pan ±90° / tilt −120…+45°, zoom 5–16× optical / 200× hybrid, IR DFOV 61°, LRF 3–1200 m.

## Still estimated

- N-mode max speed and yaw rates for both aircraft (not published).

## Round 2: Guy's M4T photos (gimbal close-up, side, back, bottom, Pilot 2 screenshots)

| Item | Real | Sim before | Fix |
|---|---|---|---|
| Body, arms, legs colour | light grey (~#a9acb0) | dark grey / near black | shell, trim, battery repainted from the photos |
| Gimbal head | mid grey (~#6c6f73) | near black | repainted |
| Lens windows | thermal (germanium, silver), 3x zoom (upper-right window), 7x, wide, NIR light (frosted white), LRF (cream) | flat black discs; no 3x lens at all | lens faces with coatings and sky reflection; 3x lens added; NIR frosted; LRF cream |
| Vision sensors | glass fisheye lenses | black discs | lens faces |
| Pilot 2 side-by-side (SBS) | IR left + zoom right, "IR x.xX" / "ZOOM x.xX" boxes | not available | SBS button in the M4T toolbar |

## Round 3: M30T look + Pilot 2 IR screen for every DJI thermal drone

| Item | Real | Sim before | Fix |
|---|---|---|---|
| M30T gimbal lenses | LRF window top-left (silver-white), wide top-right, zoom bottom-left, thermal bottom-right | black discs, dark LRF window | lens faces (same builder as the M4T), silver LRF window |
| M30T vision sensors | glass lenses | black discs | lens faces |
| SBS (side-by-side) | Pilot 2: M300 H20T, M400 H30T, M30T, Mavic 3T, M4T | M4T only | "SBS" button under the lens tabs (WIDE / ZOOM / IR) |
| IR camera-settings box | palette bar with min/max, hottest/coldest point, Mode (gain range), FFC, storage | ISO / Shutter / EV (visible-camera values) + a vertical bar | Pilot 2 IR box; ranges per payload from DJI specs (H20T −40~150 / −40~550, H30T −20~150 / 0~1600, M30T and Mavic 3T −20~150 / 0~500, M4T −20~150 / 0~550) |

## Round 4: lens faces on Mavic 3T, M300, M400 (approved by Guy from a before/after sheet)

- Mavic 3T: gimbal window had no visible lenses → tele (top) + wide (bottom) lens faces; vision sensors as lenses. Open gap: the CAD is the Mavic 3E (2 lenses); the real 3T also has a thermal lens. Needs a front photo of the 3T gimbal.
- M300 / M400: vision-sensor windows as lenses. Payload cameras (H20T / H30T) unchanged.

## Round 5: M300 RTK (H20T), M400 (H30T), Mavic 3T specs vs enterprise.dji.com (Dec 2026)

| Item | Official | Sim before | Fix |
|---|---|---|---|
| M300 max wind resistance | 12 m/s (matrice-300/specs) | 15 m/s | 12 |
| H20T palettes | 10 (no Red Hot) | 11 incl. Red Hot | official 10 |
| H30T palettes | 10 (no Red Hot) | 11 incl. Red Hot | official 10 |
| H30T low-gain range | 0–600 °C (1600 only with the IR density filter) | 0–1600 | 0–600 |

Confirmed: M300 P 17 / S 23 m/s, ascent 5/6, descent 4/5, tilt 30° (25° with vision), IP45, 55 min, 5000 m (7000 m with 2195 props), 6.3 kg / MTOW 9 kg; H20T gimbal −120…+30° / yaw ±320°, 23× / 200×, IR DFOV 40.6° 1–8×, LRF 3–1200 m, −40~150 / −40~550 °C.
M400 25 m/s, ascent 10 / descent 8, tilt 35°, yaw 100°/s, 7000 m, 59 min, IP55, vision 0.4–21 m; H30T gimbal −120…+60° / ±320°, 34× / 400×, IR 1280×1024 DFOV 45.2° 32×, LRF 3–3000 m.
Mavic 3T 920 g / 1050 g, N 15 / S 21-20-19 m/s, ascent 6/8, descent 6, tilt 30/35°, 200°/s, 12 m/s, 45 min, −10…40 °C, wide 84°, tele 162 mm 56× hybrid, IR DFOV 61° 28×, −20~150 / 0~500 °C, gimbal −90…+35°, 10 palettes.

## Round 6: Mavic 3T camera head (1.9.211, Dec 2026)

No public 3D model of the 3T head exists (only the plain Mavic 3), so the head is built in code (`m3tFace`, marker `M3THEAD1`) from Guy's photos; the 3E camera box is cut out of the CAD gimbal (triangle cut plus six clip planes) and the 3E yoke and motors are kept.
- Box 35.7 × 34 × 34 mm, one seamless mesh from a distance function. Front corners R 5.6 mm at the top and 7.6 mm at the bottom, 2.8 mm round-over on the edges.
- The top-left of the box (above "dji") is 2.6 mm lower, with a soft 3 mm edge and an S curve up to the zoom housing (Guy: "lower above the word DJI, like in the photos").
- Positions measured on the straight-on photo (box 605 × 575 px): zoom window top-centre-right in a raised frame; wide lens bottom-left (thin silver ring, dark glass); thermal boss bottom-right (ribbed barrel, dark germanium).
- Also: "dji" decal, 16 cooling fins under the front edge, warning sticker on top.
- Lens textures are the head's own (the shared `m4LensTex` used by the M4T / M30T is unchanged). Every material tagged `m4lens` must use the same skyRefl F0, because they share one compiled program.
- The clip region (48 mm back, 40 mm down) removes the old box's rear fins, the jagged teeth Guy marked.
