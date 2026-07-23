export async function waitForMidiWorkflow(activity, rolls, { timeout=1500 }={}) {
  if ( !game.modules.get("midi-qol")?.active ) return;
  if ( !rolls?.length ) return;

  const hookNames = [
    "midi-qol.RollComplete",
    "midi-qol.postAttackRollComplete",
    "midi-qol.WorkflowComplete"
  ].filter(name => Hooks.events[name]);

  if ( !hookNames.length ) {
    await Promise.resolve();
    return;
  }

  await new Promise(resolve => {
    const ids = [];
    const done = () => {
      window.clearTimeout(timer);
      for ( const id of ids ) Hooks.off(id.name, id.fn);
      resolve();
    };
    for ( const name of hookNames ) {
      const fn = workflow => {
        const itemUuid = workflow?.item?.uuid ?? workflow?.itemUuid;
        if ( itemUuid && (itemUuid !== activity.item.uuid) ) return;
        done();
      };
      ids.push({ name, fn });
      Hooks.on(name, fn);
    }
    const timer = window.setTimeout(done, timeout);
  });
}
