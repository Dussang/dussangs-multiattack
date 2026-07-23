import { MODULE_ID, SCHEMA_VERSION, SETTINGS } from "../constants.mjs";
import { migrateV1 } from "./v1.mjs";

export async function runMigrations() {
  if ( !game.user.isGM ) return;

  const current = game.settings.get(MODULE_ID, SETTINGS.SCHEMA_VERSION) ?? 0;
  if ( current >= SCHEMA_VERSION ) return;

  if ( current < 1 ) await migrateV1();
  await game.settings.set(MODULE_ID, SETTINGS.SCHEMA_VERSION, SCHEMA_VERSION);
}

export function registerCreationHooks() {
  Hooks.on("preCreateActor", actor => {
    if ( !["character", "npc"].includes(actor.type) ) return;
    if ( foundry.utils.hasProperty(actor._source, `flags.${MODULE_ID}.attackCount`) ) return;
    actor.updateSource({ [`flags.${MODULE_ID}.attackCount`]: 1 });
  });
}
