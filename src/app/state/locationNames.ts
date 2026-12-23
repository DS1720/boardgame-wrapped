/**
 * Per-location display name overrides for the video.
 *
 * Stored sparsely by location id (as a string key for JSON / localStorage),
 * so only renamed places have an entry. Clearing an entry restores the
 * export's original location name.
 */
export type LocationNameOverrides = Record<string, string>;

export const MAX_LOCATION_NAME = 60;
export const MAX_LOCATION_NAME_RAW = 200;

const usable = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, MAX_LOCATION_NAME);
  return trimmed.length > 0 ? trimmed : null;
};

export const parseLocationNames = (raw: unknown): LocationNameOverrides => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: LocationNameOverrides = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^-?\d+$/.test(key)) continue;
    if (typeof value !== 'string' || value.length === 0) continue;
    out[key] = value.slice(0, MAX_LOCATION_NAME_RAW);
  }
  return out;
};

export const setLocationName = (
  overrides: LocationNameOverrides,
  locationId: number,
  name: string,
): LocationNameOverrides => {
  const key = String(locationId);
  const next = { ...overrides };
  if (name.length === 0) {
    delete next[key];
  } else {
    next[key] = name.slice(0, MAX_LOCATION_NAME_RAW);
  }
  return next;
};

export const rawLocationNameFor = (
  overrides: LocationNameOverrides,
  locationId: number,
): string => overrides[String(locationId)] ?? '';

export const locationNameFor = (
  overrides: LocationNameOverrides,
  locationId: number | null,
  actual: string,
): string => {
  if (locationId === null) return actual;
  return usable(overrides[String(locationId)]) ?? actual;
};
