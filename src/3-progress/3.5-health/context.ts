// 3.5 health — where you live and how you eat, the two things food cannot tell: they decide which vitamin lines apply
/** Latitude (-90 to 90) and diet type, as the user sets them in Health. Both optional. */
export interface HealthContext { latitude?: number; vegan?: boolean }

/** The stored context: one object with an optional latitude (-90 to 90) and an optional vegan flag. A list validator, so it can be saved and synced like the other lists. */
export function validateContext(raw: unknown): { items: HealthContext[]; errors: string[] } {
  const o = Array.isArray(raw) ? raw[0] : undefined;
  if (o === undefined) return { items: [], errors: [] };
  const c = o as Record<string, unknown>;
  const bad = (c.latitude !== undefined && !(typeof c.latitude === 'number' && c.latitude >= -90 && c.latitude <= 90)) || (c.vegan !== undefined && typeof c.vegan !== 'boolean');
  return bad || typeof o !== 'object' || o === null
    ? { items: [], errors: ['context: latitude must be -90 to 90 and vegan true or false'] }
    : { items: [{ ...(typeof c.latitude === 'number' ? { latitude: c.latitude } : {}), ...(c.vegan === true ? { vegan: true } : {}) }], errors: [] };
}

