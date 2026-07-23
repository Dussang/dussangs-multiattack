import { format, MODULE_SAFE_ID } from "../constants.mjs";
import { getActivityConfig, isAttackActivity } from "../data/activity-config.mjs";
import { clampRequestedCount, getAttackLimit } from "../data/formula.mjs";
import { repeatActivityConsumption } from "./consumption.mjs";
import { acquireSeries, releaseSeries } from "./guards.mjs";

const MIDI_ATTACK_TIMEOUT_MS = 8000;

export async function runAttackSeries(activity, {
  adapter,
  count=1,
  rollConfig={},
  dialogConfig={ configure: false },
  messageConfig={},
  usageConfig=null,
  selection=null,
  autoDamage=false,
  damageConfig={},
  damageDialogConfig={ configure: false },
  damageMessageConfig=null,
  repeatConsumption,
  suppressAdditionalAmmo,
  preSeriesAlreadyCalled=false,
  firstRolls=null,
  lockAlreadyHeld=false
}={}) {
  if ( !adapter ) throw new Error("A dnd5e adapter is required to run an attack series.");
  if ( !isAttackActivity(activity) ) return { rolls: [], stopped: true, reason: "unsupported" };
  if ( !activity.item?.isOwner && !game.user.isGM ) {
    ui.notifications.warn("DND5E.DocumentUseWarn", { localize: true });
    return { rolls: [], stopped: true, reason: "permission" };
  }

  const attackLimit = getAttackLimit();
  const total = clampRequestedCount(count, attackLimit);
  const config = getActivityConfig(activity);
  const useMidiCards = shouldUseMidiActivityCards(rollConfig, adapter);
  repeatConsumption ??= config.repeatConsumption;
  suppressAdditionalAmmo ??= !repeatConsumption;
  const hookBase = makeHookData(activity, { total, repeatConsumption, rollMode: selection?.rollMode });

  if ( !preSeriesAlreadyCalled && (Hooks.call(`${MODULE_SAFE_ID}.preSeries`, hookBase) === false) ) {
    return { rolls: [], stopped: true, reason: "hook" };
  }

  if ( !lockAlreadyHeld && !acquireSeries(activity) ) {
    ui.notifications.warn(format("Warnings.SeriesAlreadyRunning"));
    return { rolls: [], stopped: true, reason: "running" };
  }

  const rolls = [];
  const damageRolls = [];
  let stopped = false;
  let reason = null;
  let thrownError = null;

  try {
    if ( firstRolls?.length ) {
      rolls.push(...firstRolls);
      if ( autoDamage && !useMidiCards ) {
        const firstDamageRolls = await rollDamageForAttack(activity, adapter, firstRolls, {
          damageConfig,
          damageDialogConfig,
          messageConfig: damageMessageConfig ?? messageConfig,
          selection
        });
        if ( firstDamageRolls?.length ) damageRolls.push(...firstDamageRolls);
      }
    }

    const start = firstRolls?.length ? 2 : 1;
    for ( let index = start; index <= total; index++ ) {
      const liveActivity = adapter.getLiveActivity(activity);
      const attackData = makeHookData(liveActivity, {
        total,
        index,
        repeatConsumption,
        rollMode: selection?.rollMode
      });

      if ( index > 1 && repeatConsumption && usageConfig ) {
        const consumed = await repeatActivityConsumption(liveActivity, usageConfig, { rollMode: selection?.rollMode });
        if ( consumed === false ) {
          stopped = true;
          reason = "resource";
          break;
        }
      }

      if ( index > 1 && repeatConsumption && !hasRequiredAttackResource(liveActivity, selection) ) {
        ui.notifications.warn(format("Warnings.ResourceUnavailable"));
        stopped = true;
        reason = "resource";
        break;
      }

      if ( Hooks.call(`${MODULE_SAFE_ID}.preAttack`, attackData) === false ) {
        stopped = true;
        reason = "hook";
        break;
      }

      const useMidiActivity = index > 1 && useMidiCards;
      const attackRolls = useMidiActivity
        ? await useMidiActivityForAttack(liveActivity, adapter, {
          rollConfig,
          usageConfig,
          messageConfig,
          selection,
          autoDamage,
          repeatConsumption
        })
        : await adapter.rollAttack(liveActivity, {
          rollConfig: buildRollConfig(rollConfig, selection),
          dialogConfig,
          messageConfig: buildMessageConfig(messageConfig, selection),
          suppressAmmo: index > 1 && suppressAdditionalAmmo
        });

      if ( !attackRolls?.length ) {
        stopped = true;
        reason = "cancelled";
        if ( index > 1 ) ui.notifications.warn(format("Warnings.SeriesStopped"));
        break;
      }

      rolls.push(...attackRolls);
      const attackDamageRolls = autoDamage && !useMidiActivity
        ? await rollDamageForAttack(liveActivity, adapter, attackRolls, {
          damageConfig,
          damageDialogConfig,
          messageConfig: damageMessageConfig ?? messageConfig,
          selection
        })
        : [];
      if ( attackDamageRolls?.length ) damageRolls.push(...attackDamageRolls);
      Hooks.callAll(`${MODULE_SAFE_ID}.postAttack`, {
        ...attackData,
        rolls: attackRolls,
        damageRolls: attackDamageRolls
      });
    }
  } catch(err) {
    stopped = true;
    reason = "error";
    thrownError = err;
    ui.notifications.error(format("Errors.AttackFailed"));
    console.error("Dussang’s Multiattack | Attack series failed.", err);
  } finally {
    if ( !lockAlreadyHeld ) releaseSeries(activity);
    Hooks.callAll(`${MODULE_SAFE_ID}.postSeries`, {
      ...hookBase,
      rolls,
      damageRolls,
      stopped,
      reason,
      error: thrownError
    });
  }

  return { rolls, damageRolls, stopped, reason, error: thrownError };
}

export function buildRollConfig(baseConfig={}, selection={}) {
  const config = foundry.utils.deepClone(baseConfig ?? {});
  delete config.workflow;
  delete config.midi;
  delete config.midiOptions?.workflow;
  delete config.midiOptions?.workflowOptions;
  delete config.event;
  if ( baseConfig?.event ) config.event = baseConfig.event;

  setIfDefined(config, "ammunition", selection?.ammunition);
  setIfDefined(config, "attackMode", selection?.attackMode);
  setIfDefined(config, "mastery", selection?.mastery);

  const mode = selection?.advantageMode;
  const advMode = CONFIG.Dice.D20Roll.ADV_MODE;
  if ( selection?.action === "advantage" || mode === advMode.ADVANTAGE ) config.advantage = true;
  else if ( selection?.action === "disadvantage" || mode === advMode.DISADVANTAGE ) config.disadvantage = true;

  const situational = String(selection?.situational ?? "").trim();
  if ( situational ) {
    config.rolls = [{
      parts: ["@situational"],
      data: { situational }
    }];
  }

  return config;
}

export function buildMessageConfig(baseMessage={}, selection={}) {
  const message = foundry.utils.deepClone(baseMessage ?? {});
  delete message.workflow;
  const originatingMessage = foundry.utils.getProperty(message, "data.flags.dnd5e.originatingMessage");
  if ( originatingMessage ) {
    foundry.utils.setProperty(message, "data.flags.dnd5e.originatingMessage", originatingMessage);
  }
  if ( selection?.rollMode ) message.rollMode = selection.rollMode;
  return message;
}

export function buildDamageMessageConfig(baseMessage={}, selection={}) {
  const message = {};
  if ( baseMessage?.create === false ) message.create = false;

  const rollMode = selection?.rollMode ?? baseMessage?.rollMode;
  if ( rollMode ) message.rollMode = rollMode;

  const originatingMessage = foundry.utils.getProperty(baseMessage, "data.flags.dnd5e.originatingMessage");
  if ( originatingMessage ) {
    foundry.utils.setProperty(message, "data.flags.dnd5e.originatingMessage", originatingMessage);
  }

  return message;
}

export function shouldUseMidiActivityCards(baseRollConfig={}, adapter={}) {
  if ( !game.modules.get("midi-qol")?.active || typeof adapter.useActivity !== "function" ) return false;
  return !!(
    baseRollConfig?.workflow
    || baseRollConfig?.midiOptions?.workflow
    || baseRollConfig?.midiOptions?.workflowOptions
  );
}

export async function useMidiActivityForAttack(activity, adapter, {
  rollConfig={},
  usageConfig=null,
  messageConfig={},
  selection={},
  autoDamage=false,
  repeatConsumption=false
}={}) {
  const observed = [];
  let messageUuid = null;
  let resolveWorkflow;
  let timer;

  const done = workflow => {
    if ( !workflow ) return;
    globalThis.clearTimeout(timer);
    cleanup();
    resolveWorkflow?.(workflow);
  };
  const observe = workflow => {
    if ( !matchesMidiWorkflow(workflow, activity, messageUuid) ) return;
    observed.push(workflow);
    if ( messageUuid ) done(workflow);
  };
  const cleanup = () => {
    Hooks.off("midi-qol.AttackRollComplete", observe);
    Hooks.off("midi-qol.RollComplete", observe);
  };

  Hooks.on("midi-qol.AttackRollComplete", observe);
  Hooks.on("midi-qol.RollComplete", observe);

  try {
    const useResults = await adapter.useActivity(activity, {
      usageConfig: buildMidiUseConfig(usageConfig, rollConfig, selection, { autoDamage, repeatConsumption }),
      dialogConfig: { configure: false },
      messageConfig: buildMidiUseMessageConfig(messageConfig, selection)
    });
    messageUuid = useResults?.message?.uuid ?? useResults?.message?.id ?? null;
    const current = observed.find(workflow => matchesMidiWorkflow(workflow, activity, messageUuid));
    if ( current?.attackRoll ) return [current.attackRoll];

    const workflow = await new Promise(resolve => {
      resolveWorkflow = resolve;
      timer = globalThis.setTimeout(() => {
        cleanup();
        resolve(null);
      }, MIDI_ATTACK_TIMEOUT_MS);
    });
    return workflow?.attackRoll ? [workflow.attackRoll] : [];
  } finally {
    cleanup();
    globalThis.clearTimeout(timer);
  }
}

export function buildMidiUseConfig(baseUsageConfig={}, baseRollConfig={}, selection={}, {
  autoDamage=false,
  repeatConsumption=false
}={}) {
  const usage = foundry.utils.deepClone(baseUsageConfig ?? {});
  delete usage.workflow;
  usage.event = baseRollConfig?.event ?? usage.event;
  if ( !repeatConsumption ) {
    usage.consume = false;
    usage.concentration = false;
  }

  usage.midiOptions ??= {};
  usage.midiOptions.configureDialog = false;
  usage.midiOptions.workflowOptions = {
    ...(usage.midiOptions.workflowOptions ?? {}),
    autoRollAttack: true,
    fastForwardAttack: true,
    targetConfirmation: "never",
    [MODULE_SAFE_ID]: { bypassRollAttack: true }
  };

  if ( autoDamage ) {
    usage.midiOptions.workflowOptions.autoRollDamage = "always";
    usage.midiOptions.workflowOptions.fastForwardDamage = true;
  }

  const mode = selection?.advantageMode;
  const advMode = CONFIG.Dice.D20Roll.ADV_MODE;
  if ( selection?.action === "advantage" || mode === advMode.ADVANTAGE ) {
    usage.midiOptions.workflowOptions.advantage = true;
    usage.midiOptions.workflowOptions.disadvantage = false;
  } else if ( selection?.action === "disadvantage" || mode === advMode.DISADVANTAGE ) {
    usage.midiOptions.workflowOptions.advantage = false;
    usage.midiOptions.workflowOptions.disadvantage = true;
  }

  const targets = baseRollConfig?.workflow?.targets
    ?? baseRollConfig?.midiOptions?.targetsToUse
    ?? baseRollConfig?.midiOptions?.targets;
  if ( targets?.size ) usage.midiOptions.targetsToUse = new Set(targets);

  return usage;
}

export function buildMidiUseMessageConfig(baseMessage={}, selection={}) {
  const message = { create: true };
  const rollMode = selection?.rollMode ?? baseMessage?.rollMode;
  if ( rollMode ) message.rollMode = rollMode;
  return message;
}

function matchesMidiWorkflow(workflow, activity, messageUuid=null) {
  if ( !workflow ) return false;
  if ( messageUuid && ((workflow.itemCardUuid === messageUuid) || (workflow.id === messageUuid)) ) return true;
  const activityUuid = workflow.activity?.uuid;
  if ( activityUuid && activity?.uuid && (activityUuid === activity.uuid) ) return true;
  const itemUuid = workflow.item?.uuid ?? workflow.itemUuid;
  return !!itemUuid && !!activity.item?.uuid && (itemUuid === activity.item.uuid);
}

export function makeHookData(activity, { total, index=0, repeatConsumption, rollMode }={}) {
  return {
    actor: activity.actor,
    item: activity.item,
    activity,
    total,
    index,
    repeatConsumption,
    rollMode
  };
}

function setIfDefined(object, key, value) {
  if ( value !== undefined ) object[key] = value;
}

function hasRequiredAttackResource(activity, selection={}) {
  const ammunition = selection?.ammunition;
  if ( ammunition ) {
    const ammo = activity.actor?.items?.get(ammunition);
    return !!ammo && (Number(ammo.system.quantity) > 0);
  }

  if ( selection?.attackMode?.startsWith("thrown") && !activity.item.system.properties?.has("ret") ) {
    return Number(activity.item.system.quantity) > 0;
  }

  return true;
}

async function rollDamageForAttack(activity, adapter, attackRolls, {
  damageConfig={},
  damageDialogConfig={ configure: false },
  messageConfig={},
  selection={}
}={}) {
  if ( typeof adapter.rollDamage !== "function" ) throw new Error("A dnd5e adapter with rollDamage is required.");
  if ( !attackRolls?.length ) return [];

  const damageRolls = await adapter.rollDamage(activity, {
    damageConfig: buildDamageConfig(activity, attackRolls, damageConfig, selection),
    dialogConfig: damageDialogConfig,
    messageConfig: buildDamageMessageConfig(messageConfig, selection)
  });
  return damageRolls ?? [];
}

function buildDamageConfig(activity, attackRolls, baseConfig={}, selection={}) {
  const config = foundry.utils.deepClone(baseConfig ?? {});
  const firstRoll = attackRolls[0];
  const ammunitionId = firstRoll?.options?.ammunition ?? selection?.ammunition;
  const ammunition = getAmmunition(activity, ammunitionId);
  if ( ammunition ) config.ammunition = ammunition;

  setIfDefined(config, "attackMode", firstRoll?.options?.attackMode ?? selection?.attackMode);
  config.isCritical = attackRolls.some(roll => roll?.isCritical);
  return config;
}

function getAmmunition(activity, ammunitionId) {
  if ( !ammunitionId ) return undefined;
  return activity.actor?.items?.get(ammunitionId);
}
