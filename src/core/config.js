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
    label: 'Cement',
    short: 'CEM',
    color: '#9aa3ad',
    accent: '#cfd6de',
    dark: '#636c75',
    orderCost: 18,
    orderQty: 3,
    lowThreshold: 2,
  },
  timber: {
    id: 'timber',
    label: 'Timber',
    short: 'TMB',
    color: '#c78b47',
    accent: '#e2b174',
    dark: '#8a5923',
    orderCost: 18,
    orderQty: 3,
    lowThreshold: 2,
  },
  brick: {
    id: 'brick',
    label: 'Bricks',
    short: 'BRK',
    color: '#c8543d',
    accent: '#e17c65',
    dark: '#873324',
    orderCost: 20,
    orderQty: 3,
    lowThreshold: 2,
  },
  steel: {
    id: 'steel',
    label: 'Steel',
    short: 'STL',
    color: '#547da3',
    accent: '#82aad0',
    dark: '#314f6c',
    orderCost: 26,
    orderQty: 3,
    lowThreshold: 2,
  },
  electrical: {
    id: 'electrical',
    label: 'Electrical',
    short: 'ELC',
    color: '#0ea5e9',
    accent: '#7dd3fc',
    dark: '#0369a1',
    orderCost: 28,
    orderQty: 3,
    lowThreshold: 2,
  },
};

export const MATERIAL_LIST = Object.keys(MATERIALS);

export function normalizeMaterialType(type) {
  if (type === 'cement') return 'concrete';
  if (type === 'bricks') return 'brick';
  if (type === 'electric' || type === 'wiring') return 'electrical';
  return MATERIALS[type] ? type : 'concrete';
}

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
  masonHat: '#ea580c',
  masonVest: '#fde047',
  electricianHat: '#f8fafc',
  electricianVest: '#0d9488',
  skin: '#f2c6a0',
  shadow: 'rgba(20, 22, 18, 0.24)',
};

export const WORKER_ROLES = {
  foreman: {
    id: 'foreman',
    label: 'Foreman',
    shortLabel: 'LEAD',
    hatColor: PALETTE.playerHat,
    vestColor: PALETTE.playerVest,
    beltColor: '#1e3a8a',
    accentColor: '#93c5fd',
    speedMult: 1.0,
    buildPower: GAME.playerBuildPower,
    specialtyBonus: 1.0,
    preferredMaterials: ['concrete', 'timber', 'brick', 'steel'],
    specialtyLabel: 'All Zones',
    tool: 'hammer',
  },
  mason: {
    id: 'mason',
    label: 'Mason',
    shortLabel: 'MSN',
    hatColor: PALETTE.masonHat,
    vestColor: PALETTE.masonVest,
    beltColor: '#78350f',
    accentColor: '#fb923c',
    speedMult: 0.96,
    buildPower: GAME.workerBuildPower * 1.05,
    specialtyBonus: 1.35,
    preferredMaterials: ['brick', 'concrete'],
    specialtyLabel: 'Brick & Concrete (+35%)',
    tool: 'trowel',
  },
  electrician: {
    id: 'electrician',
    label: 'Electrician',
    shortLabel: 'ELC',
    hatColor: PALETTE.electricianHat,
    vestColor: PALETTE.electricianVest,
    beltColor: '#0f172a',
    accentColor: '#38bdf8',
    speedMult: 1.02,
    buildPower: GAME.workerBuildPower * 1.05,
    specialtyBonus: 1.35,
    preferredMaterials: ['steel', 'timber'],
    specialtyLabel: 'Steel & Framing (+35%)',
    tool: 'wrench',
  },
  laborer: {
    id: 'laborer',
    label: 'General Labourer',
    shortLabel: 'LAB',
    hatColor: PALETTE.workerHat,
    vestColor: PALETTE.workerVest,
    beltColor: '#5c3a1d',
    accentColor: '#fcd34d',
    speedMult: 1.12,
    buildPower: GAME.workerBuildPower,
    specialtyBonus: 1.15,
    preferredMaterials: ['timber', 'concrete', 'brick', 'steel'],
    specialtyLabel: 'Fast Hauling (+12% spd)',
    tool: 'hammer',
  },
};

export const HIRE_ROLE_ORDER = ['laborer', 'mason', 'electrician'];

export function normalizeWorkerRole(role) {
  if (!role || role === 'worker') return 'laborer';
  return WORKER_ROLES[role] ? role : 'laborer';
}
