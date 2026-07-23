export const MODULE_ID = "dussangs-multiattack";
export const MODULE_SAFE_ID = "dussangs-multiattack";
export const MODULE_TITLE = "Dussang’s Multiattack";

export const ACTOR_ATTACK_COUNT_KEY = "attackCount";
export const ACTOR_ATTACK_COUNT_PATH = `flags.${MODULE_ID}.${ACTOR_ATTACK_COUNT_KEY}`;
export const ACTIVITY_CONFIG_ROOT = "activities";

export const SETTINGS = Object.freeze({
  DEFAULT_COUNT: "defaultCount",
  AUTO_DAMAGE_DEFAULT: "autoDamageDefault",
  ATTACK_LIMIT: "attackLimit",
  SCHEMA_VERSION: "schemaVersion"
});

export const DEFAULT_COUNT_CHOICES = Object.freeze({
  ONE: "one",
  MAXIMUM: "maximum"
});

export const SCHEMA_VERSION = 1;
export const MIN_ATTACKS = 1;
export const DEFAULT_MAX_ATTACKS = 50;
export const MAX_ATTACKS = DEFAULT_MAX_ATTACKS;

export function localize(key) {
  return game.i18n.localize(`${MODULE_SAFE_ID}.${key}`);
}

export function format(key, data={}) {
  return game.i18n.format(`${MODULE_SAFE_ID}.${key}`, data);
}

export function warn(...args) {
  console.warn(`${MODULE_TITLE} |`, ...args);
}

export function error(...args) {
  console.error(`${MODULE_TITLE} |`, ...args);
}
