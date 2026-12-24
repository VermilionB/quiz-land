export function getTzOffsetMinutes(): number {
  const offset = -new Date().getTimezoneOffset();
  if (!Number.isFinite(offset)) return 0;
  return Math.min(840, Math.max(-840, Math.trunc(offset)));
}
