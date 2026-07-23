export async function repeatActivityConsumption(activity, usageConfig, { rollMode }={}) {
  if ( !activity || !usageConfig ) return {};
  const config = foundry.utils.deepClone(usageConfig);
  const messageConfig = {
    rollMode,
    data: {
      flags: {
        dnd5e: {
          messageType: "usage"
        }
      }
    },
    hasConsumption: config.hasConsumption
  };

  return activity.consume(config, messageConfig);
}
