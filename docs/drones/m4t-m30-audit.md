# Matrice 4T / Matrice 30T audit (Dec 2026)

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
