# BIOBUZZ Driver Practice Sim

Open `sim/index.html` on the site (or any static server). No build step. Needs WebGL.
Practice logs are saved per member in the browser (localStorage); use Export backup / Import to combine devices.

## Field
The field, hives, flowers, tape and POLLEN/NECTAR models are DSIM's, converted from FIRST's field CAD (see NOTICE.txt and
`models/biobuzz/`). Dimensions in `js/config.js` come from DSIM's CAD measurements: 141.35 in interior, HIVE pivots at x = -/+12.75,
30 degree tilt, FLOWER bore 4.17 in, 2.6 in GARDEN band, LOADING ZONE 11.6 x 22.7 in.

## Game rules implemented
AUTO 30s, transition 8s, TELEOP 2:00. HIVE tip 20 points. The up CELL tips when POLLEN >= [8,7,6,3,1,0][NECTAR] (measured table).
CELL pieces 2, FLOWER pieces 2 for a flower holding your NECTAR (pieces above the 3.9 in plate), bottom NECTAR bonus 5, GARDEN 1 each,
LEAVE 3, PARK 5 (AUTO and end). Robot carries at most 4. Human player feeds one NECTAR per tip, the rest when 1:00 remains.
Staging: 4 POLLEN in each FLOWER, 4 in each GARDEN, 4 preloaded, 3 NECTAR in each up CELL, 5 NECTAR with the human player.

## Approximations (edit `js/config.js` to tune)
The robot's shooter and flower arm behaviour are guesses. The flower arm snaps into a flower within 7 in as a practice assist.
Pinning fouls, the opposing alliance, the tray braces that stay frozen when the hive tips, and clearing POLLEN from the FLOWER
bottom opening are not simulated.

## Files
`js/config.js` constants and default controls, `js/sim.js` rules and physics, `js/world.js` field, hives and flowers,
`js/robotModel.js` the robot, `js/ui.js` menus and HUD, `js/store.js` practice log, `js/controls.js` input.
