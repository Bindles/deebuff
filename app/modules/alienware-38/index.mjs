export function retryDelay(failures) {
  if (!Number.isInteger(failures) || failures < 1) return 0;
  if (failures >= 6) return 60;
  return 2 ** failures;
}
