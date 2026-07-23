import { DEFAULT_COUNT_CHOICES, DEFAULT_MAX_ATTACKS, MODULE_ID, MODULE_SAFE_ID, SETTINGS } from "./constants.mjs";

export function registerSettings() {
  game.settings.register(MODULE_ID, SETTINGS.DEFAULT_COUNT, {
    name: `${MODULE_SAFE_ID}.Settings.DefaultCount.Name`,
    hint: `${MODULE_SAFE_ID}.Settings.DefaultCount.Hint`,
    scope: "client",
    config: true,
    type: String,
    default: DEFAULT_COUNT_CHOICES.ONE,
    choices: {
      [DEFAULT_COUNT_CHOICES.ONE]: `${MODULE_SAFE_ID}.Settings.DefaultCount.Choices.One`,
      [DEFAULT_COUNT_CHOICES.MAXIMUM]: `${MODULE_SAFE_ID}.Settings.DefaultCount.Choices.Maximum`
    }
  });

  game.settings.register(MODULE_ID, SETTINGS.AUTO_DAMAGE_DEFAULT, {
    name: `${MODULE_SAFE_ID}.Settings.AutoDamageDefault.Name`,
    hint: `${MODULE_SAFE_ID}.Settings.AutoDamageDefault.Hint`,
    scope: "client",
    config: true,
    type: Boolean,
    default: false
  });

  game.settings.register(MODULE_ID, SETTINGS.ATTACK_LIMIT, {
    name: `${MODULE_SAFE_ID}.Settings.AttackLimit.Name`,
    hint: `${MODULE_SAFE_ID}.Settings.AttackLimit.Hint`,
    scope: "world",
    config: true,
    type: Number,
    default: DEFAULT_MAX_ATTACKS
  });

  game.settings.register(MODULE_ID, SETTINGS.SCHEMA_VERSION, {
    scope: "world",
    config: false,
    type: Number,
    default: 0
  });
}
