export type DaedalusEligibilityAction =
  | "unknown-count"
  | "augmentations"
  | "join"
  | "liquidate"
  | "money"
  | "hack-xp"
  | "skills";

type DaedalusSkillName = "hacking" | "strength" | "defense" | "dexterity" | "agility";

export interface DaedalusEligibilityInput {
  installed: number | null | undefined;
  required?: number | null;
  skills?: Partial<Record<DaedalusSkillName, number>>;
  cash: number;
  stocks?: number;
}

export interface DaedalusEligibilityResult {
  action: DaedalusEligibilityAction;
  missing: number | null;
  skillReady: boolean;
  cashReady: boolean;
  worthReady: boolean;
}

export function evaluateDaedalusEligibility({
  installed,
  required,
  skills = {},
  cash,
  stocks = 0,
}: DaedalusEligibilityInput): DaedalusEligibilityResult {
  const missing = typeof installed === "number" && Number.isInteger(installed) && installed >= 0 &&
    typeof required === "number" && Number.isInteger(required) && required > 0
    ? Math.max(0, required - installed)
    : null;
  const combatSkills: readonly Exclude<DaedalusSkillName, "hacking">[] = ["strength", "defense", "dexterity", "agility"];
  const skillReady = (skills.hacking !== undefined && skills.hacking >= 2500) ||
    combatSkills.every((skill) => (skills[skill] ?? 0) >= 1500);
  const cashReady = Number.isFinite(cash) && cash >= 100e9;
  const worthReady = Number.isFinite(cash) && Number.isFinite(stocks) && cash + Math.max(0, stocks) >= 100.1e9;
  const action: DaedalusEligibilityAction = missing === null ? "unknown-count" : missing > 0 ? "augmentations" : skillReady ?
    cashReady ? "join" : worthReady ? "liquidate" : "money" :
      (cashReady || worthReady) && skills.hacking !== undefined && skills.hacking >= 1875 ? "hack-xp" : "skills";
  return { action, missing, skillReady, cashReady, worthReady };
}

export interface DaedalusCountCrossingInput {
  installedNames: string[];
  pendingNames: string[];
  required: number | null | undefined;
}

export function daedalusCountCrossing({ installedNames, pendingNames, required }: DaedalusCountCrossingInput): number {
  if (!Array.isArray(installedNames) || !Array.isArray(pendingNames) || typeof required !== "number" ||
    !Number.isInteger(required) || required < 1) return 0;
  const installed = new Set(installedNames);
  const missing = required - installed.size;
  // Repeated NeuroFlux levels cannot open another count slot. Do not force a NeuroFlux-only reset.
  const concrete = new Set(pendingNames.filter((name) => name !== "NeuroFlux Governor" && !installed.has(name)));
  return missing > 0 && concrete.size >= missing ? missing : 0;
}

export interface DaedalusXpHoldInput {
  now: number;
  priorDeadline?: number;
  action: DaedalusEligibilityAction;
  pendingUnique: number;
}

export function evaluateDaedalusXpHold({
  now,
  priorDeadline = 0,
  action,
  pendingUnique,
}: DaedalusXpHoldInput): { deadline: number; hold: boolean } {
  // One fixed opportunity per augmentation cycle, even if cash/skills later fluctuate.
  const deadline = priorDeadline > 0 ? priorDeadline : action === "hack-xp" && pendingUnique > 0 ? now + 15 * 60000 : 0;
  return { deadline, hold: action === "hack-xp" && pendingUnique > 0 && now < deadline };
}

export interface DaedalusShareSaleCorp { public: boolean; shareSaleCooldown?: number; numShares: number; sharePrice: number }
export interface DaedalusShareSaleInput {
  eligibility: DaedalusEligibilityResult | null | undefined;
  corp: DaedalusShareSaleCorp | null | undefined;
  cash: number;
  inDaedalus?: boolean;
  hasRedPill?: boolean;
  target?: number;
}
export type DaedalusShareSalePlan = { shares: number; reason: string; gap?: number };

// Corporate shares are illiquid wealth the invite gate ignores. Sell only when cash
// is the last missing Daedalus requirement; oversize the order because the sale
// price falls as shares are sold and the game allows one sale per cooldown.
// Ported from claude/exciting-bardeen-alynup cedf919.
export function planDaedalusShareSale({ eligibility, corp, cash, inDaedalus = false, hasRedPill = false, target = 100.5e9 }: DaedalusShareSaleInput): DaedalusShareSalePlan {
  const none = (reason: string): DaedalusShareSalePlan => ({ shares: 0, reason });
  if (inDaedalus || hasRedPill) return none("not-needed");
  if (!eligibility || eligibility.missing !== 0 || !eligibility.skillReady) return none("other-requirements");
  if (eligibility.cashReady) return none("cash-ready");
  if (!corp?.public) return none("not-public");
  if ((corp.shareSaleCooldown || 0) > 0) return none("cooldown");
  if (!(corp.numShares > 0) || !(corp.sharePrice > 0) || !Number.isFinite(cash)) return none("no-shares");
  const gap = Math.max(0, target - cash);
  if (gap <= 0) return none("cash-ready");
  return { shares: Math.min(corp.numShares, Math.ceil(2 * gap / corp.sharePrice)), reason: "sell", gap };
}
