/** Keep blank optional inputs null while normalizing native input values. */
export function nullableNumberInputValue(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return Number.NaN;

  const trimmed = value.trim();
  return trimmed === '' ? null : Number(trimmed);
}
