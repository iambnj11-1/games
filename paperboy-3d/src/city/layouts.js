// =====================================
// MAP LAYOUT DATA
// Everything the game modes need to know about a map lives here as plain
// numbers: where teams spawn, where flags/points/zones are, and where the
// flank lanes run. The 3D buildings themselves are built in main.js
// (Oakridge) and maps/downtown.js (Downtown).
// Coordinates are [x, z] in meters. -z is north (blue side), +z is south (red side).
// =====================================

export const OAKRIDGE = {
  id: "oakridge",
  name: "OAKRIDGE",
  tagline: "Suburban streets · 140 m",
  half: 69, // half the width of the arena; walls sit at ±70
  laneX: 46, // x of the left/right flank alleys
  laneMid: 16, // waypoint partway down a flank lane
  laneEnd: 38, // end of a flank lane, near the enemy base
  ctf: { blueHome: [0, -48], redHome: [0, 52] },
  blueSpawns: [[0, -53], [-7, -47], [7, -47], [-46, -44], [46, -44]],
  redSpawns: [[0, 57], [-8, 51], [8, 51], [-46, 48], [46, 48]],
  ffaSpawns: [[-46, -30], [46, -28], [-46, 26], [46, 26], [0, 46], [-22, 12], [22, -12], [0, -34]],
  ffaPlayerStart: [0, -24],
  wavePlayerStart: [0, 22],
  allyAnchors: { 1: [-4, -4], 2: [6, -24] },
  dom: [
    { id: "A", name: "POINT A — NORTH CROSSING", pos: [0, -16], radius: 6.5 },
    { id: "B", name: "POINT B — CENTRAL INTERSECTION", pos: [0, 0], radius: 7.0 },
    { id: "C", name: "POINT C — SOUTH BOULEVARD", pos: [0, 34], radius: 6.5 },
  ],
  zones: [
    { name: "NORTH CROSSING", pos: [0, 0], radius: 7.0 },
    { name: "WATER TOWER PARK", pos: [21, -17.5], radius: 7.0 },
    { name: "OAKRIDGE COURTYARD", pos: [-31, -17.5], radius: 6.5 },
    { name: "SOUTH BOULEVARD", pos: [0, 34], radius: 7.0 },
    { name: "SOUTH FOUNTAIN PLAZA", pos: [31, 51], radius: 7.0 },
    { name: "WEST WAREHOUSE YARD", pos: [-32, 51], radius: 6.5 },
  ],
  barrels: [[-6.5, -8], [6.5, 8], [-46, -24], [46, -24], [-46, 34], [46, 34], [-25, -17.5], [25, 17.5], [25, 51], [-26, 51], [-6.5, 17.5], [0, -22]],
  frenzyBarrels: [[-11, -22], [11, -22], [-11, 20], [11, 20], [0, 48], [-36, 12], [36, -12], [-55, 18]],
  jumpPads: [
    { pos: [12.5, -14], launchXZ: 11.5, launchY: 14.5 },
    { pos: [-11.5, 12.5], launchXZ: 12.0, launchY: 14.0 },
    { pos: [-46, 0], launchXZ: 10.5, launchY: 13.5 },
    { pos: [46, 28], launchXZ: 10.5, launchY: 13.5 },
    { pos: [23.5, 45], launchXZ: 12.5, launchY: 15.0 },
    { pos: [-12, 42], launchXZ: 11.5, launchY: 14.0 },
  ],
  waveSpawns: [[-8, -56], [8, -56], [-46, -36], [46, -36], [-54, 0], [54, 0], [-46, 46], [46, 46], [-8, 60], [8, 60]],
  // Light road shapes drawn on the minimap: [x, z, width, depth] centered rectangles
  radarRoads: [[0, 0, 11, 140], [0, 0, 140, 9.5], [0, 34, 140, 9.5], [-46, 0, 6, 140], [46, 0, 6, 140]],
  hvt: { blueGuard: [0, -40], redGuard: [0, 44] },
};

// Downtown: a bigger 200 m grid city. Avenues run north-south, streets east-west.
const AVENUES = [-66, -33, 0, 33, 66];
const STREETS = [-60, -30, 0, 30, 60];

export const DOWNTOWN = {
  id: "downtown",
  name: "DOWNTOWN",
  tagline: "City grid · 200 m · more cover",
  half: 99,
  avenues: AVENUES,
  streets: STREETS,
  roadWidth: 10,
  laneX: 66,
  laneMid: 20,
  laneEnd: 58,
  ctf: { blueHome: [0, -84], redHome: [0, 84] },
  blueSpawns: [[0, -91], [-8, -84], [8, -84], [-66, -80], [66, -80]],
  redSpawns: [[0, 91], [-8, 84], [8, 84], [-66, 80], [66, 80]],
  ffaSpawns: [[-66, -60], [66, -60], [-66, 60], [66, 60], [0, -60], [0, 60], [-33, 0], [33, 0]],
  ffaPlayerStart: [0, -30],
  wavePlayerStart: [0, 22],
  allyAnchors: { 1: [-4, -8], 2: [8, -64] },
  dom: [
    { id: "A", name: "POINT A — NORTH MARKET", pos: [-33, -30], radius: 7.0 },
    { id: "B", name: "POINT B — CITY HALL CROSSING", pos: [0, 0], radius: 7.0 },
    { id: "C", name: "POINT C — SOUTH TERRACE", pos: [33, 30], radius: 7.0 },
  ],
  zones: [
    { name: "CITY HALL CROSSING", pos: [0, 0], radius: 7.0 },
    { name: "EAST MARKET", pos: [33, -30], radius: 7.0 },
    { name: "WEST TERRACE", pos: [-33, 30], radius: 7.0 },
    { name: "NORTH GATE", pos: [0, -60], radius: 7.0 },
    { name: "RAIL YARD", pos: [66, 0], radius: 7.0 },
    { name: "SOUTH GATE", pos: [0, 60], radius: 7.0 },
  ],
  barrels: [[-5, -36], [5, 36], [-37, -4], [37, 4], [-29, -56], [29, 56], [-62, -26], [62, 26], [-4, -66], [4, 66], [-70, 34], [70, -34], [-37, 64], [37, -64]],
  frenzyBarrels: [[-5, -24], [5, 24], [-27, -34], [27, 34], [-39, 26], [39, -26], [-62, 4], [62, -4]],
  jumpPads: [
    { pos: [-33, -15], launchXZ: 13, launchY: 15 },
    { pos: [33, 15], launchXZ: 13, launchY: 15 },
    { pos: [0, -45], launchXZ: 12, launchY: 14 },
    { pos: [0, 45], launchXZ: 12, launchY: 14 },
    { pos: [-66, 15], launchXZ: 12, launchY: 14 },
    { pos: [66, -15], launchXZ: 12, launchY: 14 },
  ],
  waveSpawns: [[-8, -92], [8, -92], [-66, -62], [66, -62], [-66, 0], [66, 0], [-66, 62], [66, 62], [-8, 92], [8, 92]],
  radarRoads: [
    ...AVENUES.map((x) => [x, 0, 10, 200]),
    ...STREETS.map((z) => [0, z, 200, 10]),
  ],
  hvt: { blueGuard: [0, -74], redGuard: [0, 76] },
};

export const MAPS = { oakridge: OAKRIDGE, downtown: DOWNTOWN };
