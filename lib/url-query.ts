export type QueryValue =
  string | number | boolean | readonly string[] | null | undefined;
export type QueryPatch = Record<string, QueryValue>;

export function patchQuery(search: string, patch: QueryPatch): URLSearchParams {
  const params = new URLSearchParams(search);
  for (const [key, value] of Object.entries(patch)) {
    const values =
      value === null || value === undefined || value === ''
        ? []
        : Array.isArray(value)
          ? value
          : [String(value)];
    const existing = params.getAll(key);
    if (
      existing.length === values.length &&
      existing.every((item, index) => item === values[index])
    )
      continue;
    params.delete(key);
    for (const item of values) params.append(key, item);
  }
  return params;
}

export function queryEnum<const T extends readonly string[]>(
  params: Pick<URLSearchParams, 'get'>,
  key: string,
  values: T,
  fallback: T[number],
): T[number] {
  const value = params.get(key);
  return value !== null && values.includes(value) ? value : fallback;
}

export function queryInteger(
  params: Pick<URLSearchParams, 'get'>,
  key: string,
  fallback: number,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
): number {
  const raw = params.get(key);
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= min && value <= max
    ? value
    : fallback;
}

export function queryUuid(
  params: Pick<URLSearchParams, 'get'>,
  key: string,
): string | null {
  const value = params.get(key);
  return value &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
    ? value
    : null;
}
