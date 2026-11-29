// Every tuning number and colour for Gale & Gunpowder in one place. The sea is a fixed
// 6400x4800 world; the camera shows a 1280x720 window of it, so no rule depends on the
// screen size. Distances are world units (one unit is one pixel at 1:1 zoom).

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 6400, height: 4800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Sail settings: furled, half and full. Speed scales with the setting and the wind. */
export const SAILS = [0, 0.55, 1];

/** Ship handling per hull class. */
export const SHIP = {
  player: { speed: 150, turn: 1.35, hull: 100, radius: 30, cannons: 3 },
  navy: { speed: 142, turn: 1.25, hull: 85, radius: 28, cannons: 3 },
  pirate: { speed: 148, turn: 1.3, hull: 75, radius: 27, cannons: 3 },
  merchant: { speed: 105, turn: 0.95, hull: 60, radius: 32, cannons: 1 },
};

/** Cannon fire: balls fly this far, this fast, and hurt this much. */
export const GUN = {
  range: 460,
  ballSpeed: 560,
  damage: 6,
  reload: 2.4,
  spread: 0.09,
  arc: 0.62, // half-angle of the broadside wedge, radians
};

/** How many cannonballs and particles can exist at once; pools are allocated once. */
export const POOLS = { balls: 240, particles: 420, loot: 40 };

/** Trade goods: base price in gold; each port bends it up or down. */
export const GOODS = [
  { id: 'rum', name: 'Rum', base: 12 },
  { id: 'spice', name: 'Spice', base: 26 },
  { id: 'timber', name: 'Timber', base: 8 },
  { id: 'silk', name: 'Silk', base: 34 },
  { id: 'powder', name: 'Gunpowder', base: 18 },
  { id: 'fruit', name: 'Fruit', base: 6 },
];

export const START = { gold: 120, crew: 6, cargoCap: 40 };

/** Port upgrade prices and caps. */
export const UPGRADES = {
  repairPerPoint: 1,
  crewPrice: 25,
  crewMax: 20,
  cannonPrice: 90,
  cannonMax: 8,
  sailPrices: [0, 140, 320],
  hullPrices: [0, 160, 380],
  hullBonus: [0, 40, 90],
};

/** Fame (the score) for deeds. */
export const FAME = { navy: 40, pirate: 30, merchant: 15, treasure: 100, tradePerGold: 0.05 };

export const PALETTE = {
  seaDeep: '#0d3b4c',
  seaMid: '#12607a',
  seaLight: '#1b7f9e',
  foam: '#cfeef2',
  sand: '#e3c98f',
  grass: '#4d8f57',
  grassDark: '#3a6e43',
  palm: '#2f7d46',
  rock: '#8a8f8c',
  hullPlayer: '#5a3a22',
  sailPlayer: '#23202b',
  hullNavy: '#33506e',
  sailNavy: '#f2ead8',
  hullPirate: '#4a2c2c',
  sailPirate: '#a83232',
  hullMerchant: '#6e5133',
  sailMerchant: '#e8dcc0',
  deck: '#8a6a45',
  gold: '#f2c94c',
  ink: '#f4ead2',
  inkDim: '#c9bfa5',
  panel: 'rgba(16, 28, 36, 0.82)',
  panelEdge: '#c9a45c',
  danger: '#e5534b',
  good: '#7fc97f',
  arcReady: 'rgba(127, 201, 127, 0.10)',
  arcReload: 'rgba(160, 170, 180, 0.05)',
  arcEnemy: 'rgba(229, 83, 75, 0.10)',
};

export const FONT = 'Georgia, "Times New Roman", serif';
export const FONT_SMALL = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best fame is kept between visits (this browser only). */
export const BEST_KEY = 'gale-and-gunpowder.best';

/** Island names, west to east. Ports sell and buy; the rest are scenery and treasure ground. */
export const ISLANDS = [
  { name: 'Port Mercy', x: 900, y: 1100, r: 210, port: true },
  { name: 'Sable Cay', x: 2100, y: 700, r: 150, port: false },
  { name: 'Tortuga Verde', x: 3300, y: 1300, r: 240, port: true },
  { name: 'Widow Reef Isle', x: 4600, y: 800, r: 170, port: false },
  { name: 'Kraken Shoals', x: 5600, y: 1500, r: 190, port: false },
  { name: 'San Brisa', x: 1400, y: 2700, r: 230, port: true },
  { name: 'Gullrock', x: 2800, y: 3300, r: 160, port: false },
  { name: 'Port Aurum', x: 4300, y: 2900, r: 220, port: true },
  { name: 'The Teeth', x: 5400, y: 3600, r: 180, port: false },
  { name: 'Lowwater Cay', x: 1900, y: 4200, r: 170, port: false },
  { name: 'Cape Lantern', x: 3600, y: 4300, r: 200, port: true },
  { name: 'Ember Isle', x: 5000, y: 4400, r: 150, port: false },
];
