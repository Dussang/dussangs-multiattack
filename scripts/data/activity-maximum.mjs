import { getActorAttackCount } from "./actor-attack-count.mjs";
import { getActivityConfig, isAttackActivity } from "./activity-config.mjs";
import { evaluateAttackCountFormula } from "./formula.mjs";

export async function getActivityMaximum(activity, { notify=true }={}) {
  if ( !isAttackActivity(activity) ) return 1;

  const config = getActivityConfig(activity);
  if ( config.useActorAttackCount ) return getActorAttackCount(activity.actor);

  const rollData = getActivityRollData(activity);
  return evaluateAttackCountFormula(config.attackCountFormula, rollData, { notify });
}

export function getActivityRollData(activity) {
  if ( typeof activity?.getRollData === "function" ) {
    try {
      return activity.getRollData({ deterministic: true }) ?? {};
    } catch(err) {
      try {
        return activity.getRollData() ?? {};
      } catch(innerErr) {
        console.warn("Dussang’s Multiattack | Unable to read activity roll data.", { activity, err, innerErr });
      }
    }
  }
  return activity?.item?.getRollData?.() ?? activity?.actor?.getRollData?.() ?? {};
}
