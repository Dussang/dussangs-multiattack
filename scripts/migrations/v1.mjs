import { ACTOR_ATTACK_COUNT_PATH, MODULE_ID } from "../constants.mjs";
import { getDefaultActivityConfig, hasStoredActivityConfig, isAttackActivity } from "../data/activity-config.mjs";

const ACTOR_TYPES = new Set(["character", "npc"]);

export async function migrateV1() {
  await migrateActors();
  await migrateWorldWeapons();
}

async function migrateActors() {
  for ( const actor of game.actors ) {
    if ( !ACTOR_TYPES.has(actor.type) ) continue;
    const actorUpdate = {};
    if ( !foundry.utils.hasProperty(actor._source, ACTOR_ATTACK_COUNT_PATH) ) {
      actorUpdate[ACTOR_ATTACK_COUNT_PATH] = 1;
    }

    const itemUpdates = getWeaponActivityUpdates(actor.items);
    if ( Object.keys(actorUpdate).length ) await actor.update(actorUpdate);
    if ( itemUpdates.length ) await actor.updateEmbeddedDocuments("Item", itemUpdates);
  }
}

async function migrateWorldWeapons() {
  for ( const item of game.items ) {
    if ( item.type !== "weapon" ) continue;
    const update = getWeaponActivityUpdate(item);
    if ( update ) await item.update(update);
  }
}

function getWeaponActivityUpdates(items) {
  const updates = [];
  for ( const item of items ) {
    const update = getWeaponActivityUpdate(item);
    if ( update ) updates.push({ _id: item.id, ...update });
  }
  return updates;
}

function getWeaponActivityUpdate(item) {
  if ( item.type !== "weapon" ) return null;
  const update = {};
  for ( const activity of item.system.activities ?? [] ) {
    if ( !isAttackActivity(activity) || hasStoredActivityConfig(activity) ) continue;
    update[`flags.${MODULE_ID}.activities.${activity.id}`] = getDefaultActivityConfig(activity);
  }
  return Object.keys(update).length ? update : null;
}
