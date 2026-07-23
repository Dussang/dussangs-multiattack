import { ACTIVITY_CONFIG_ROOT, MODULE_ID } from "../constants.mjs";

export function isAttackActivity(activity) {
  return activity?.type === "attack";
}

export function getDefaultActivityConfig(activity) {
  const isWeapon = activity?.item?.type === "weapon";
  return {
    useActorAttackCount: isWeapon,
    attackCountFormula: "1",
    repeatConsumption: isWeapon
  };
}

export function normalizeActivityConfig(config={}, fallback={}) {
  return {
    useActorAttackCount: typeof config.useActorAttackCount === "boolean"
      ? config.useActorAttackCount
      : !!fallback.useActorAttackCount,
    attackCountFormula: String(config.attackCountFormula ?? fallback.attackCountFormula ?? "1").trim() || "1",
    repeatConsumption: typeof config.repeatConsumption === "boolean"
      ? config.repeatConsumption
      : !!fallback.repeatConsumption
  };
}

export function getStoredActivityConfig(activity) {
  if ( !activity?.item ) return null;
  return activity.item.getFlag(MODULE_ID, `${ACTIVITY_CONFIG_ROOT}.${activity.id}`) ?? null;
}

export function hasStoredActivityConfig(activity) {
  return getStoredActivityConfig(activity) !== null;
}

export function getActivityConfig(activity) {
  const fallback = getDefaultActivityConfig(activity);
  return normalizeActivityConfig(getStoredActivityConfig(activity) ?? {}, fallback);
}

export async function setActivityConfig(activity, config) {
  if ( !activity?.item ) throw new Error("Cannot save multiattack config without a parent Item.");
  if ( !activity.item.isOwner && !game.user.isGM ) {
    ui.notifications.warn("DND5E.DocumentUseWarn", { localize: true });
    return;
  }

  const fallback = getDefaultActivityConfig(activity);
  const normalized = normalizeActivityConfig(config, fallback);
  await activity.item.setFlag(MODULE_ID, `${ACTIVITY_CONFIG_ROOT}.${activity.id}`, normalized);
}
