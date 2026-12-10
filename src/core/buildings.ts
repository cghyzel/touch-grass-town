import { addLog, type BuildingId, type GameState, type Resources } from "./state";

export type Cost = Partial<Resources>;

export interface BuildingDef {
  name: string;
  emoji: string;
  description: string;
  cost: Cost;
  tier: number;
}

export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  hut: {
    name: "Hut",
    emoji: "🏠",
    description: "Houses 4 villagers",
    cost: { gold: 15, wood: 10 },
    tier: 0,
  },
  farm: {
    name: "Farm",
    emoji: "🌾",
    description: "+3 Food / min",
    cost: { gold: 20, wood: 5 },
    tier: 0,
  },
  lumber: {
    name: "Lumber mill",
    emoji: "🪓",
    description: "+2 Wood / min",
    cost: { gold: 25 },
    tier: 0,
  },
  market: {
    name: "Market",
    emoji: "🏪",
    description: "+3 Gold / min",
    cost: { gold: 40, wood: 20 },
    tier: 1,
  },
  well: {
    name: "Well",
    emoji: "⛲",
    description: "+10% all production",
    cost: { gold: 60, wood: 40 },
    tier: 1,
  },
  park: {
    name: "Park",
    emoji: "🌳",
    description: "Warmth fades 15% slower",
    cost: { gold: 100, wood: 30, sunlight: 2 },
    tier: 1,
  },
  bakery: {
    name: "Bakery",
    emoji: "🥖",
    description: "+4 Food, +1 Gold / min",
    cost: { gold: 80, wood: 40 },
    tier: 2,
  },
};

export const COST_GROWTH = 1.15;

const TOWN_HALL_COSTS: Record<number, Cost> = {
  1: { gold: 100, wood: 50, focus: 2, sunlight: 1 },
  2: { gold: 400, wood: 200, focus: 6, sunlight: 4 },
  3: { gold: 1500, wood: 800, focus: 12, sunlight: 10 },
};
export const MAX_TOWN_HALL = 3;

export function isUnlocked(s: GameState, id: BuildingId): boolean {
  return s.townHall >= BUILDINGS[id].tier;
}

export function costOf(s: GameState, id: BuildingId): Cost {
  const owned = s.buildings[id];
  const out: Cost = {};
  for (const [k, v] of Object.entries(BUILDINGS[id].cost) as [keyof Resources, number][]) {
    out[k] = Math.ceil(v * COST_GROWTH ** owned);
  }
  return out;
}

export function townHallCost(tier: number): Cost | null {
  return TOWN_HALL_COSTS[tier] ? { ...TOWN_HALL_COSTS[tier] } : null;
}

export function canAfford(s: GameState, cost: Cost): boolean {
  return (Object.entries(cost) as [keyof Resources, number][]).every(([k, v]) => s.res[k] >= v);
}

function pay(s: GameState, cost: Cost): void {
  for (const [k, v] of Object.entries(cost) as [keyof Resources, number][]) s.res[k] -= v;
}

export function buy(s: GameState, id: BuildingId, now: number): boolean {
  const cost = costOf(s, id);
  if (!isUnlocked(s, id) || !canAfford(s, cost)) return false;
  pay(s, cost);
  s.buildings[id] += 1;
  s.buildOrder.push(id);
  addLog(s, now, `Built a ${BUILDINGS[id].name}.`, "info");
  return true;
}

export function upgradeTownHall(s: GameState, now: number): boolean {
  const cost = townHallCost(s.townHall + 1);
  if (!cost || !canAfford(s, cost)) return false;
  pay(s, cost);
  s.townHall += 1;
  addLog(s, now, `The Town hall reached tier ${s.townHall}!`, "good");
  return true;
}

/** Is the building at this build-order index frozen or damaged? */
export function isDisabled(s: GameState, index: number): boolean {
  return s.frozen.includes(index) || s.damaged.includes(index);
}

export function activeCount(s: GameState, id: BuildingId): number {
  if (id === "well" && s.wellsFrozen) return 0;
  let n = 0;
  s.buildOrder.forEach((b, i) => {
    if (b === id && !isDisabled(s, i)) n++;
  });
  return n;
}

export function parkDecayFactor(s: GameState): number {
  return Math.max(0.4, 1 - 0.15 * activeCount(s, "park"));
}
