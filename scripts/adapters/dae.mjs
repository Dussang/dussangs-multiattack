import { ACTOR_ATTACK_COUNT_PATH, localize } from "../constants.mjs";

export function registerDaeAdapter() {
  const register = () => {
    if ( !game.modules.get("dae")?.active ) return;
    const label = localize("Effects.AttackCount");
    const field = { key: ACTOR_ATTACK_COUNT_PATH, label, name: label, type: Number };
    const dae = game.modules.get("dae")?.api ?? globalThis.DAE ?? globalThis.dae;

    try {
      if ( typeof dae?.addAutoFields === "function" ) dae.addAutoFields([ACTOR_ATTACK_COUNT_PATH]);
      else if ( typeof dae?.addAutoField === "function" ) dae.addAutoField(ACTOR_ATTACK_COUNT_PATH, field);
      else if ( typeof dae?.addCustomField === "function" ) dae.addCustomField(ACTOR_ATTACK_COUNT_PATH, field);
    } catch(err) {
      console.warn("Dussang’s Multiattack | DAE field registration failed.", err);
    }
  };

  register();
  Hooks.once("dae.ready", register);
}
