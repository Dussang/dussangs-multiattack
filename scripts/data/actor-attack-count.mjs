import { ACTOR_ATTACK_COUNT_PATH, MODULE_ID } from "../constants.mjs";
import { evaluateNumericExpression, normalizeAttackCount } from "./formula.mjs";

const SUPPORTED_ACTOR_TYPES = new Set(["character", "npc"]);

export function supportsActorAttackCount(actor) {
  return !!actor && SUPPORTED_ACTOR_TYPES.has(actor.type);
}

export function getSourceActorAttackCount(actor) {
  const sourceValue = foundry.utils.getProperty(actor?._source ?? {}, ACTOR_ATTACK_COUNT_PATH);
  return normalizeAttackCount(sourceValue ?? actor?.getFlag?.(MODULE_ID, "attackCount") ?? 1);
}

export function getPreparedActorAttackCount(actor) {
  const prepared = foundry.utils.getProperty(actor ?? {}, ACTOR_ATTACK_COUNT_PATH);
  return normalizeAttackCount(prepared ?? getSourceActorAttackCount(actor));
}

export function getActorAttackCount(actor) {
  if ( !supportsActorAttackCount(actor) ) return 1;

  const prepared = getPreparedActorAttackCount(actor);
  const source = getSourceActorAttackCount(actor);
  const manual = applyAttackCountEffects(actor, source);

  // If Foundry/dnd5e applied the foreign flag path itself, prefer that prepared value.
  if ( prepared !== source ) return prepared;
  return manual;
}

export function applyAttackCountEffects(actor, initialValue=1) {
  const modes = CONST.ACTIVE_EFFECT_MODES;
  let value = normalizeAttackCount(initialValue);
  const rollData = actor?.getRollData?.({ deterministic: true }) ?? actor?.getRollData?.() ?? {};
  const effects = getApplicableEffects(actor);
  const changes = [];

  for ( const effect of effects ) {
    for ( const change of effect.changes ?? [] ) {
      if ( change.key !== ACTOR_ATTACK_COUNT_PATH ) continue;
      if ( ![modes.ADD, modes.MULTIPLY, modes.OVERRIDE].includes(change.mode) ) continue;
      changes.push({
        effect,
        change,
        priority: change.priority ?? (change.mode * 10)
      });
    }
  }

  changes.sort((a, b) => a.priority - b.priority);
  for ( const { change } of changes ) {
    const delta = evaluateNumericExpression(change.value, rollData);
    if ( !Number.isFinite(delta) ) continue;
    if ( change.mode === modes.ADD ) value += delta;
    else if ( change.mode === modes.MULTIPLY ) value *= delta;
    else if ( change.mode === modes.OVERRIDE ) value = delta;
  }

  return normalizeAttackCount(value);
}

function getApplicableEffects(actor) {
  if ( !actor ) return [];
  const effects = typeof actor.allApplicableEffects === "function"
    ? Array.from(actor.allApplicableEffects())
    : Array.from(actor.effects ?? []);
  return effects.filter(effect => !effect.disabled && !effect.isSuppressed);
}
