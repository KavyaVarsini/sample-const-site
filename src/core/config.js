/**
 * Shared constants, palette, material catalog, and gameplay tuning values.
 */

export const WORLD = {
  width: 1280,
  height: 760,
  padding: 46,
};

export const GAME = {
  startingCash: 320,
  baseHireCost: 120,
  hireCostStep: 65,
  deliveryCost: 40,
  deliveryRewardPerBuild: 28,
  zoneCompleteBonus: 95,
  autoRestockInterval: 18,
  playerSpeed: 235,
  workerSpeed: 138,
  workerCarrySpeedMult: 0.86,
  playerCarrySpeedMult: 0.92,
  playerBuildPower: 1.55,
  workerBuildPower: 0.95,
  interactRadius: 56,
};

export const MATERIALS = {
  concrete: {
    id: 'concrete',
    label: 'Concrete',
    short: 'CON',
    color: '#9aa3ad',
    accent: '#cfd6de',
    dark: '#636c75',
  },
  timber: {
    id: 'timber',
    label: 'Timber',
    short: 'TMB',
    color: '#c78b47',
    accent: '#e2b174',
    dark: '#8a5923',
  },
  brick: {
    id: 'brick',
    label: 'Brick',
    short: 'BRK',
    color: '#c8543d',
    accent: '#e17c65',
    dark: '#873324',
  },
  steel: {
    id: 'steel',
    label: 'Steel',
    short: 'STL',
    color: '#547da3',
    accent: '#82aad0',
    dark: '#314f6c',
  },
};

export const MATERIAL_LIST = Object.keys(MATERIALS);

export const PALETTE = {
  grassEdge: '#6f9154',
  grassDark: '#5b7b44',
  roadAsphalt: '#4a5058',
  roadStripe: '#e5d48a',
  dirtBase: '#d4b88d',
  dirtDark: '#b8986b',
  gravelPad: '#b8bcc2',
  fencePost: '#5f4934',
  hazardYellow: '#f5b31a',
  hazardBlack: '#242930',
  blueprintBg: 'rgba(29, 92, 148, 0.20)',
  blueprintLine: '#44a8f5',
  playerHat: '#2563eb',
  playerVest: '#60a5fa',
  workerHat: '#f5b31a',
  workerVest: '#ff8a2a',
  masonHat: '#f97316',
  masonVest: '#fde047',
  skin: '#f2c6a0',
  shadow: 'rgba(20, 22, 18, 0.24)',
};
