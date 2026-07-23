import { DEFAULT_MAX_ATTACKS, format, MIN_ATTACKS, MODULE_ID, SETTINGS } from "../constants.mjs";

export function normalizeAttackLimit(value) {
  let number = Number(value);
  if ( !Number.isFinite(number) ) number = DEFAULT_MAX_ATTACKS;
  number = Math.floor(number);
  return Math.max(number, MIN_ATTACKS);
}

export function getAttackLimit() {
  try {
    return normalizeAttackLimit(game.settings.get(MODULE_ID, SETTINGS.ATTACK_LIMIT));
  } catch(err) {
    return DEFAULT_MAX_ATTACKS;
  }
}

export function normalizeAttackCount(value, { notify=false }={}) {
  const limit = getAttackLimit();
  let number = Number(value);
  if ( !Number.isFinite(number) ) number = MIN_ATTACKS;
  number = Math.floor(number);
  if ( number < MIN_ATTACKS ) number = MIN_ATTACKS;
  if ( number > limit ) number = limit;
  return number;
}

export function clampRequestedCount(value, maximum=getAttackLimit()) {
  const max = normalizeAttackLimit(maximum);
  return Math.min(normalizeAttackCount(value), max);
}

export async function evaluateAttackCountFormula(formula, rollData={}, { notify=true }={}) {
  formula = String(formula ?? "").trim();
  if ( !formula ) return MIN_ATTACKS;

  try {
    const roll = new Roll(formula, rollData);
    if ( !roll.isDeterministic ) {
      if ( notify ) ui.notifications.warn(format("Warnings.RandomFormula", { formula }));
      return MIN_ATTACKS;
    }
    return normalizeAttackCount(roll.evaluateSync().total);
  } catch(err) {
    if ( notify ) ui.notifications.warn(format("Warnings.InvalidFormula", { formula }));
    console.warn("Dussang’s Multiattack | Invalid attack count formula.", { formula, err });
    return MIN_ATTACKS;
  }
}

export function evaluateNumericExpression(value, rollData={}) {
  if ( typeof value === "number" ) return Number.isFinite(value) ? value : 0;
  const formula = String(value ?? "0").trim();
  if ( !formula ) return 0;
  try {
    const roll = new Roll(formula, rollData);
    return roll.isDeterministic ? Number(roll.evaluateSync().total) : Number(formula);
  } catch(err) {
    return Number(formula);
  }
}
