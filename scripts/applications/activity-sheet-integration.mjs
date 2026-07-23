import { MODULE_ID } from "../constants.mjs";
import { getActivityConfig, isAttackActivity, setActivityConfig } from "../data/activity-config.mjs";

export function registerActivitySheetIntegration() {
  Hooks.on("renderAttackSheet", injectActivityConfig);
}

async function injectActivityConfig(app, html) {
  const element = html instanceof HTMLElement ? html : html?.[0];
  const activity = app.activity ?? app.document;
  if ( !element || !isAttackActivity(activity) ) return;

  element.querySelector("[data-multiattack-activity-config]")?.remove();

  const target = element.querySelector('section.activity-effect[data-tab="effect"][data-group="sheet"]')
    ?? element.querySelector('section[data-tab="effect"][data-group="sheet"]')
    ?? element.querySelector(".activity-effect")
    ?? element.querySelector(".window-content");
  if ( !target ) return;

  const config = getActivityConfig(activity);
  const content = await renderTemplate(`modules/${MODULE_ID}/templates/activity-multiattack-config.hbs`, {
    activity,
    config,
    editable: app.isEditable
  });

  const effectsList = target.querySelector(".effects-list");
  const effectsFieldset = effectsList?.closest("fieldset");
  if ( effectsFieldset ) effectsFieldset.insertAdjacentHTML("beforebegin", content);
  else target.insertAdjacentHTML("beforeend", content);
  activateListeners(app, target.querySelector("[data-multiattack-activity-config]"));
}

function activateListeners(app, section) {
  if ( !section ) return;

  const activity = app.activity ?? app.document;
  const useActor = section.querySelector('[data-key="useActorAttackCount"]');
  const formula = section.querySelector('[data-key="attackCountFormula"]');
  const repeat = section.querySelector('[data-key="repeatConsumption"]');
  const editable = app.isEditable;

  const syncDisabled = () => {
    formula.disabled = !editable || useActor.checked;
  };
  const readConfig = () => ({
    useActorAttackCount: useActor.checked,
    attackCountFormula: formula.value,
    repeatConsumption: repeat.checked
  });
  const save = async event => {
    event.preventDefault();
    event.stopPropagation();
    if ( !editable ) return;
    syncDisabled();
    try {
      await setActivityConfig(activity, readConfig());
    } catch(err) {
      ui.notifications.error("dussangs-multiattack.Errors.SaveFailed", { localize: true });
      console.error("Dussang’s Multiattack | Unable to save Activity configuration.", err);
    }
  };

  for ( const input of [useActor, formula, repeat] ) {
    input.addEventListener("change", save);
    input.addEventListener("input", event => event.stopPropagation());
  }
  syncDisabled();
}
