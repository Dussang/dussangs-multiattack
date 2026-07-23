const runningSeries = new Map();

export function getSeriesKey(activity) {
  const actorKey = activity?.actor?.uuid ?? activity?.actor?.id ?? "no-actor";
  const itemKey = activity?.item?.id ?? activity?.item?.uuid ?? "no-item";
  const activityKey = activity?.id ?? "no-activity";
  return `${actorKey}.${itemKey}.${activityKey}`;
}

export function isSeriesRunning(activity) {
  return runningSeries.has(getSeriesKey(activity));
}

export function acquireSeries(activity) {
  const key = getSeriesKey(activity);
  if ( runningSeries.has(key) ) return false;
  runningSeries.set(key, true);
  return true;
}

export function releaseSeries(activity) {
  runningSeries.delete(getSeriesKey(activity));
}
