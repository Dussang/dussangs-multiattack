import { getActorAttackCount } from "./data/actor-attack-count.mjs";
import { getActivityConfig, setActivityConfig } from "./data/activity-config.mjs";
import { getActivityMaximum } from "./data/activity-maximum.mjs";
import { runAttackSeries } from "./workflow/attack-series.mjs";

export function createApi(adapter) {
  return {
    getActivityConfig,
    setActivityConfig,
    getActorAttackCount,
    getActivityMaximum,
    runAttackSeries: (activity, options={}) => runAttackSeries(activity, { ...options, adapter })
  };
}
