import {
  DEFAULT_COUNT_CHOICES,
  MODULE_ID,
  SETTINGS
} from "../constants.mjs";
import { clampRequestedCount, getAttackLimit } from "../data/formula.mjs";

let DialogClass;

export function getMultiattackRollDialogClass() {
  if ( DialogClass ) return DialogClass;

  const BaseDialog = dnd5e.applications.dice.AttackRollConfigurationDialog;

  DialogClass = class MultiattackRollDialog extends BaseDialog {
    static PARTS = {
      formulas: BaseDialog.PARTS.formulas,
      configuration: BaseDialog.PARTS.configuration,
      multiattack: {
        template: `modules/${MODULE_ID}/templates/roll-dialog-controls.hbs`
      },
      buttons: BaseDialog.PARTS.buttons
    };

    async _preparePartContext(partId, context, options) {
      if ( partId === "multiattack" ) return this._prepareMultiattackContext(context, options);
      return super._preparePartContext(partId, context, options);
    }

    _prepareMultiattackContext(context, options) {
      const state = this.options.multiattack?.state;
      if ( !state ) return context;
      const attackLimit = getAttackLimit();
      state.maximum = clampRequestedCount(state.maximum ?? attackLimit, attackLimit);
      const initialCount = clampRequestedCount(state.configuredCount ?? state.maximum, state.maximum);
      state.count = clampRequestedCount(state.count ?? getInitialCount(initialCount), state.maximum);
      state.allCount = clampRequestedCount(state.allCount ?? state.configuredCount ?? state.maximum, state.maximum);
      state.autoDamage ??= getInitialAutoDamage();
      context.multiattack = {
        maximum: state.maximum,
        count: state.count,
        autoDamage: state.autoDamage
      };
      return context;
    }

    _finalizeRolls(action) {
      const rolls = super._finalizeRolls(action);
      this.#captureMultiattackState(action, rolls);
      return rolls;
    }

    _onRender(context, options) {
      super._onRender(context, options);
      this.#activateMultiattackControls();
    }

    static async configure(config={}, dialog={}, message={}) {
      return new Promise(resolve => {
        const app = new this(config, message, dialog.options);
        app.addEventListener("close", async () => {
          const rolls = app.rolls;
          const state = app.options.multiattack?.state;
          if ( rolls.length && state?.onSubmit ) {
            try {
              const proceed = await state.onSubmit({ app, rolls, state });
              if ( proceed === false ) return resolve([]);
            } catch(err) {
              ui.notifications.error("dussangs-multiattack.Errors.AttackFailed", { localize: true });
              console.error("Dussang’s Multiattack | Dialog submit hook failed.", err);
              return resolve([]);
            }
          }
          resolve(rolls);
        }, { once: true });
        app.render({ force: true });
      });
    }

    #activateMultiattackControls() {
      const state = this.options.multiattack?.state;
      const section = this.element.querySelector("[data-multiattack-roll-controls]");
      if ( !state || !section ) return;

      const input = section.querySelector("[data-multiattack-count]");
      const decrease = section.querySelector("[data-multiattack-decrease]");
      const increase = section.querySelector("[data-multiattack-increase]");
      const all = section.querySelector("[data-multiattack-all]");
      const autoDamage = section.querySelector("[data-multiattack-auto-damage]");
      const sync = value => {
        state.count = clampRequestedCount(value, state.maximum);
        input.value = String(state.count);
        decrease.disabled = state.count <= 1;
        increase.disabled = state.count >= state.maximum;
      };

      input.addEventListener("change", event => {
        event.stopPropagation();
        sync(input.value);
      });
      input.addEventListener("input", event => {
        event.stopPropagation();
      });
      decrease.addEventListener("click", event => {
        event.preventDefault();
        sync(state.count - 1);
      });
      increase.addEventListener("click", event => {
        event.preventDefault();
        sync(state.count + 1);
      });
      all.addEventListener("click", event => {
        event.preventDefault();
        sync(state.allCount);
      });
      autoDamage.addEventListener("change", event => {
        event.stopPropagation();
        state.autoDamage = autoDamage.checked;
      });

      sync(state.count);
      autoDamage.checked = !!state.autoDamage;
    }

    #captureMultiattackState(action, rolls) {
      const state = this.options.multiattack?.state;
      if ( !state ) return;

      const formData = new FormDataExtended(this.form);
      const firstRoll = rolls[0];
      const autoDamage = this.form.elements["multiattack.autoDamage"];
      state.count = clampRequestedCount(formData.get("multiattack.count") ?? state.count, state.maximum);
      state.autoDamage = !!autoDamage?.checked;
      state.selection = {
        action,
        rollMode: formData.get("rollMode") || this.message.rollMode,
        situational: formData.get("roll.0.situational") ?? "",
        ammunition: formData.has("ammunition") ? formData.get("ammunition") : firstRoll?.options?.ammunition,
        attackMode: formData.has("attackMode") ? formData.get("attackMode") : firstRoll?.options?.attackMode,
        mastery: formData.has("mastery") ? formData.get("mastery") : firstRoll?.options?.mastery,
        advantageMode: firstRoll?.options?.advantageMode
      };
    }
  };

  return DialogClass;
}

function getInitialCount(maximum) {
  const setting = game.settings.get(MODULE_ID, SETTINGS.DEFAULT_COUNT);
  return setting === DEFAULT_COUNT_CHOICES.MAXIMUM ? maximum : 1;
}

function getInitialAutoDamage() {
  return !!game.settings.get(MODULE_ID, SETTINGS.AUTO_DAMAGE_DEFAULT);
}
