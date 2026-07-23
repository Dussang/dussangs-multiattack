import { format, MODULE_SAFE_ID, MODULE_TITLE } from "../constants.mjs";
import { getActorAttackCount } from "../data/actor-attack-count.mjs";
import { getActivityConfig, isAttackActivity } from "../data/activity-config.mjs";
import { getActivityMaximum } from "../data/activity-maximum.mjs";
import { clampRequestedCount, getAttackLimit } from "../data/formula.mjs";
import { getMultiattackRollDialogClass } from "../applications/multiattack-roll-dialog.mjs";
import { runAttackSeries, makeHookData } from "../workflow/attack-series.mjs";
import { acquireSeries, isSeriesRunning, releaseSeries } from "../workflow/guards.mjs";

const BYPASS = Symbol("dussangs-multiattack.bypassRollAttack");
const usageContext = new WeakMap();
const suppressAmmo = new WeakSet();

let installed = false;
let originalRollAttack;
let originalTriggerSubsequentActions;

export function setupDnd5eV4Adapter() {
  const version = game.system.version ?? "0";
  if ( game.system.id !== "dnd5e" || !version.startsWith("4.") ) {
    ui.notifications.warn(format("Warnings.UnsupportedVersion", { version }));
  }

  const AttackActivity = CONFIG.DND5E.activityTypes?.attack?.documentClass;
  if ( !AttackActivity?.prototype?.rollAttack ) {
    throw new Error(`${MODULE_TITLE} requires dnd5e AttackActivity.rollAttack.`);
  }

  if ( !installed ) {
    originalRollAttack = AttackActivity.prototype.rollAttack;
    originalTriggerSubsequentActions = AttackActivity.prototype._triggerSubsequentActions;
    AttackActivity.prototype.rollAttack = patchedRollAttack;
    AttackActivity.prototype._triggerSubsequentActions = patchedTriggerSubsequentActions;
    Hooks.on("dnd5e.rollAttackV2", suppressAmmoUpdate);
    installed = true;
  }

  return createAdapter();
}

function createAdapter() {
  return {
    rollAttack: (activity, { rollConfig={}, dialogConfig={}, messageConfig={}, suppressAmmo: shouldSuppressAmmo=false }={}) => {
      const config = { ...rollConfig, [BYPASS]: true };
      const roll = () => originalRollAttack.call(activity, config, dialogConfig, messageConfig);
      if ( !shouldSuppressAmmo ) return roll();
      suppressAmmo.add(activity);
      return Promise.resolve(roll()).finally(() => suppressAmmo.delete(activity));
    },
    rollDamage: (activity, { damageConfig={}, dialogConfig={}, messageConfig={} }={}) =>
      activity.rollDamage(damageConfig, dialogConfig, messageConfig),
    useActivity: (activity, { usageConfig={}, dialogConfig={}, messageConfig={} }={}) =>
      activity.use(usageConfig, dialogConfig, messageConfig),
    getLiveActivity
  };
}

async function patchedRollAttack(config={}, dialog={}, message={}) {
  if ( shouldBypassRollAttack(config) || !isAttackActivity(this) ) {
    return originalRollAttack.call(this, config, dialog, message);
  }

  if ( dialog?.configure === false ) return originalRollAttack.call(this, config, dialog, message);

  const triggeredUsage = usageContext.get(this)?.usageConfig ?? config?.usageConfig ?? null;

  if ( isSeriesRunning(this) || !acquireSeries(this) ) {
    ui.notifications.warn(format("Warnings.SeriesAlreadyRunning"));
    return null;
  }

  const activity = this;
  const activityConfig = getActivityConfig(activity);
  const attackLimit = getAttackLimit();
  const configuredCount = clampRequestedCount(await getActivityMaximum(activity), attackLimit);
  const actorAttackCount = clampRequestedCount(getActorAttackCount(activity.actor), attackLimit);
  const maximum = attackLimit;
  const state = {
    activity,
    maximum,
    configuredCount,
    allCount: actorAttackCount,
    selection: null,
    preSeriesCalled: false
  };
  state.onSubmit = ({ state: dialogState }) => {
    syncDialogState(state, dialogState);
    configureMidiAutoDamage(config, state.autoDamage);
    const total = clampRequestedCount(state.count, state.maximum);
    const data = makeHookData(activity, {
      total,
      repeatConsumption: activityConfig.repeatConsumption,
      rollMode: state.selection?.rollMode
    });
    if ( Hooks.call(`${MODULE_SAFE_ID}.preSeries`, data) === false ) return false;
    state.preSeriesCalled = true;
    return true;
  };

  const DialogClass = getMultiattackRollDialogClass();
  const patchedDialog = foundry.utils.mergeObject(dialog ?? {}, {
    configure: true,
    applicationClass: DialogClass,
    options: {
      multiattack: { state, activity }
    }
  }, { inplace: false });

  try {
    const firstRolls = await originalRollAttack.call(activity, config, patchedDialog, message);
    if ( !firstRolls?.length ) return firstRolls;

    const total = clampRequestedCount(state.count, maximum);
    if ( !state.preSeriesCalled ) {
      const data = makeHookData(activity, {
        total,
        repeatConsumption: activityConfig.repeatConsumption,
        rollMode: state.selection?.rollMode
      });
      if ( Hooks.call(`${MODULE_SAFE_ID}.preSeries`, data) === false ) return null;
      state.preSeriesCalled = true;
    }

    const result = await runAttackSeries(activity, {
      adapter: createAdapter(),
      count: total,
      firstRolls,
      preSeriesAlreadyCalled: true,
      lockAlreadyHeld: true,
      rollConfig: config,
      messageConfig: message,
      usageConfig: triggeredUsage,
      selection: state.selection,
      autoDamage: state.autoDamage,
      repeatConsumption: activityConfig.repeatConsumption,
      suppressAdditionalAmmo: !activityConfig.repeatConsumption
    });
    return result.rolls;
  } catch(err) {
    ui.notifications.error(format("Errors.AttackFailed"));
    console.error("Dussang’s Multiattack | rollAttack wrapper failed.", err);
    return null;
  } finally {
    releaseSeries(activity);
  }
}

function shouldBypassRollAttack(config={}) {
  if ( config?.[BYPASS] ) return true;
  const path = `${MODULE_SAFE_ID}.bypassRollAttack`;
  return !!(
    foundry.utils.getProperty(config, `midiOptions.workflowOptions.${path}`)
    || foundry.utils.getProperty(config?.workflow, `workflowOptions.${path}`)
  );
}

function configureMidiAutoDamage(config={}, autoDamage=false) {
  if ( !autoDamage || !game.modules.get("midi-qol")?.active ) return;
  const workflow = config?.workflow;
  if ( !workflow ) return;

  workflow.workflowOptions ??= {};
  workflow.workflowOptions.autoRollDamage = "always";
  workflow.workflowOptions.fastForwardDamage = true;

  config.midiOptions ??= {};
  config.midiOptions.workflowOptions = {
    ...(config.midiOptions.workflowOptions ?? {}),
    autoRollDamage: "always",
    fastForwardDamage: true
  };
}

function patchedTriggerSubsequentActions(config, results) {
  usageContext.set(this, {
    usageConfig: foundry.utils.deepClone(config),
    results
  });
  try {
    return originalTriggerSubsequentActions.call(this, config, results);
  } finally {
    usageContext.delete(this);
  }
}

function suppressAmmoUpdate(rolls, data) {
  if ( !data?.subject || !suppressAmmo.has(data.subject) || !data.ammoUpdate ) return;
  const item = data.subject.actor?.items?.get(data.ammoUpdate.id);
  if ( !item ) return;
  data.ammoUpdate.quantity = item.system.quantity;
  data.ammoUpdate.destroy = false;
}

function getLiveActivity(activity) {
  const actorItem = activity?.actor?.items?.get(activity.item?.id);
  if ( !actorItem ) return activity;

  const scaling = activity.item?.getFlag?.("dnd5e", "scaling");
  if ( scaling ) {
    const clone = actorItem.clone({ "flags.dnd5e.scaling": scaling }, { keepId: true });
    return clone.system.activities.get(activity.id) ?? activity;
  }

  return actorItem.system.activities.get(activity.id) ?? activity;
}

function syncDialogState(state, dialogState={}) {
  const attackLimit = getAttackLimit();
  state.maximum = clampRequestedCount(dialogState.maximum ?? state.maximum, attackLimit);
  state.count = clampRequestedCount(dialogState.count ?? state.count, state.maximum);
  state.allCount = clampRequestedCount(dialogState.allCount ?? state.allCount ?? state.configuredCount, state.maximum);
  state.autoDamage = !!(dialogState.autoDamage ?? state.autoDamage);
  state.selection = dialogState.selection ?? state.selection;
}
