import { MODULE_ID, MODULE_TITLE, format } from "./constants.mjs";
import { registerSettings } from "./settings.mjs";
import { createApi } from "./api.mjs";
import { registerActivitySheetIntegration } from "./applications/activity-sheet-integration.mjs";
import { setupDnd5eV4Adapter } from "./adapters/dnd5e-v4.mjs";
import { registerDaeAdapter } from "./adapters/dae.mjs";
import { registerCreationHooks, runMigrations } from "./migrations/index.mjs";

let adapter = null;

Hooks.once("init", () => {
  registerSettings();
  registerCreationHooks();
});

Hooks.once("ready", async () => {
  if ( game.system.id !== "dnd5e" ) {
    ui.notifications.warn(format("Warnings.UnsupportedVersion", { version: game.system.id }));
    return;
  }

  try {
    adapter = setupDnd5eV4Adapter();
    registerActivitySheetIntegration();
    registerDaeAdapter();
    game.modules.get(MODULE_ID).api = createApi(adapter);
    await runMigrations();
  } catch(err) {
    ui.notifications.error(`${MODULE_TITLE}: ${err.message}`);
    console.error("Dussang’s Multiattack | Initialization failed.", err);
  }
});
