// Shared constants. Units are inches, +x toward the blue half, +y toward the rear wall,
// z is height. The player's alliance always uses the "red" layout (left half, audience-side
// start). The field is 180 degree symmetric, so a blue driver sees exactly the same view.

export const H = 70.674;        // half field width, measured off the official FIRST field CAD (141.35 in interior)
export const GRAV = 386.09;     // in/s^2
export const TILE = 23.528;

// Game-piece sizes (from DSIM's CAD measurements). Tip rule is a measured table: the up CELL tips
// when POLLEN >= TIP_POLLEN[min(NECTAR, 5)] (DSIM's BIOBUZZ rules, PolyForm Noncommercial).
export const PIECE = {
  pollen: { r: 1.4, w: 1.0 },
  nectar: { r: 1.81, w: 1.67 },
};
export const TIP_POLLEN = [8, 7, 6, 3, 1, 0];

export const MATCH = { auto: 30, transition: 8, teleop: 120, flowersOpenAt: 60 };

export const SCORE = {
  tip: 20, cellPiece: 2, flowerPiece: 2, nectarBonus: 5, garden: 1,
  leave: 3, autoPark: 5, park: 5,
};

// HIVE: a see-saw tray pivoting about x at z=43.95 in, tilted exactly 30 deg. Red (the player's
// layout) pivots at x=-12.75, its up CELL staged on the audience (south) side.
export const HIVE = {
  cx: -12.75, pivotZ: 43.95, tilt: Math.PI / 6,
  arm: 15.519, cellW: 20.141, cellNear: 9.644, cellFar: 21.394, cellFloorW: -1.468, cellTopW: 12.529,
  mouthY: 19.26,          // |y| of the up CELL mouth at its lowest edge (z 53.4); it leans inward going up
  mouthSlope: 0.5785,     // inward lean per inch of height (7.0 in over the 12.1 in mouth)
  upZ: [53.375, 65.497], downZ: [30.65, 46.1],
  plateY: 18.52,          // plan |y| of the cell mouth plane (used for solid parts of the tray)
  // static A-frame: foot bars and leg posts the robot can hit (x about the field centre)
  footX: [22.75, 24.733], footY: 19.472, legX: [19.2, 24.3], legY: [17.919, 19.067],
};

// FLOWER: a wall tube. bore centres are 2.63 in off the wall, 23.39 in along it.
export const FLOWER = {
  topZ: 21.404, midZ: 3.904, floorZ: 0.354, openR: 2.0855, retrieveZ: [0.354, 3.904],
  footAlong: 5.951, footDeep: 5.013, boreD: 2.629,
  spots: [[-68.045, -23.392], [-23.392, 68.045], [68.045, 23.392], [23.392, -68.045]],
  // outward normal of the wall each flower stands on, as (dx, dy) pointing into the field
  mouth: [[1, 0], [0, -1], [-1, 0], [0, 1]],
};

// Zones in the player's (red-layout) coordinates: [x0, y0, x1, y1]. GARDEN is only a 2.6 in band.
export const ZONES = {
  loading: [-70.674, 23.907, -59.101, 46.599],
  garden: [-70.674, -70.674, -47.409, -68.101],
  oppLoading: [59.101, -46.599, 70.674, -23.907],
  oppGarden: [47.409, 68.101, 70.674, 70.674],
};
// the robot's back (shooter) faces the HIVE, so it starts facing the audience wall
export const START = { x: -34, y: -63.17, th: -Math.PI / 2 };

export const ROBOT = {
  L: 18, W: 18, H: 18,
  maxSpeed: 58,        // in/s
  accel: 190,          // in/s^2
  maxTurn: 4.2,        // rad/s
  turnAccel: 24,
  slowFactor: 0.38,
  carry: 4,
  intake: { depth: 5, halfW: 7.5 },
  shooter: { minPower: 90, maxPower: 280, minHood: 40, maxHood: 85, exitZ: 21, exitX: 2 },
  arm: { tipZ: 40, reach: 8 },
};

export const COLORS = {
  red: 0xe5383b, blue: 0x2f6fed,
  honey: 0xffb703, teal: 0x0e9f8e, ink: 0x0f172a,
};

export const DEFAULT_BINDS = {
  forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
  turnLeft: ['KeyQ', 'ArrowLeft'], turnRight: ['KeyE', 'ArrowRight'],
  intake: ['ShiftLeft', 'KeyK'], shoot: ['Space'], arm: ['KeyF'],
  powerUp: ['ArrowUp'], powerDown: ['ArrowDown'], hoodUp: ['BracketRight'], hoodDown: ['BracketLeft'],
  slow: ['KeyZ'], camera: ['KeyC'], aim: ['KeyG'], driveMode: ['KeyV'],
  pause: ['Escape', 'KeyP'], restart: ['KeyR'],
};

export const DEFAULT_PAD = {
  intake: [6, 5], shoot: [7], arm: [0], slow: [4],
  powerUp: [12], powerDown: [13], hoodUp: [15], hoodDown: [14],
  camera: [3], aim: [2], driveMode: [1], pause: [9], restart: [8],
};

export const ACTIONS = [
  { id: 'forward', label: 'Drive forward', group: 'Driving' },
  { id: 'back', label: 'Drive backward', group: 'Driving' },
  { id: 'left', label: 'Strafe left', group: 'Driving' },
  { id: 'right', label: 'Strafe right', group: 'Driving' },
  { id: 'turnLeft', label: 'Turn left', group: 'Driving' },
  { id: 'turnRight', label: 'Turn right', group: 'Driving' },
  { id: 'slow', label: 'Precision (slow) mode', group: 'Driving', hold: true },
  { id: 'driveMode', label: 'Toggle field / robot centric', group: 'Driving' },
  { id: 'shoot', label: 'Shoot', group: 'Scoring', hold: true },
  { id: 'arm', label: 'Flower picker down (hold)', group: 'Scoring', hold: true },
  { id: 'powerUp', label: 'Shooter power +', group: 'Scoring' },
  { id: 'powerDown', label: 'Shooter power -', group: 'Scoring' },
  { id: 'hoodUp', label: 'Hood angle +', group: 'Scoring' },
  { id: 'hoodDown', label: 'Hood angle -', group: 'Scoring' },
  { id: 'camera', label: 'Cycle camera', group: 'Match' },
  { id: 'aim', label: 'Toggle shot preview', group: 'Match' },
  { id: 'pause', label: 'Pause', group: 'Match' },
  { id: 'restart', label: 'Restart', group: 'Match' },
];

export const DEFAULT_SETTINGS = {
  driveMode: 'robot',      // 'robot' | 'field'
  deadzone: 0.1,
  turnSens: 1,
  moveSens: 1,
  invertTurn: false,
  aim: true,
  sound: true,
  camera: 'driver',
  quality: 'high',
  refill: true,
  alliance: 'red',
  mode: 'match',
};
