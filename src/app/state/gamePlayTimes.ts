/**
 * Per-game play time overrides, in minutes.
 *
 * Stored sparsely by game id (as a string key for JSON / localStorage), so only
 * games whose time was edited by hand have an entry. Clearing an entry restores
 * the export's default `estimatedPlayMinutes` value.
 */
export type GamePlayTimeOverrides = Record<string, number>;

export const parseGamePlayTimes = (raw: unknown): GamePlayTimeOverrides => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: GamePlayTimeOverrides = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^-?\d+$/.test(key)) continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) continue;
    out[key] = value;
  }
  return out;
};

export const setGamePlayTime = (
  overrides: GamePlayTimeOverrides,
  gameId: number,
  minutes: number | null,
): GamePlayTimeOverrides => {
  const key = String(gameId);
  const next = { ...overrides };
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0) {
    delete next[key];
  } else {
    next[key] = minutes;
  }
  return next;
};

export const hasPlayTimeOverride = (
  overrides: GamePlayTimeOverrides,
  gameId: number,
): boolean => Object.prototype.hasOwnProperty.call(overrides, String(gameId));

export const playTimeFor = (
  overrides: GamePlayTimeOverrides,
  gameId: number,
  fallback: number | null,
): number | null => {
  const key = String(gameId);
  return Object.prototype.hasOwnProperty.call(overrides, key) ? overrides[key] : fallback;
};
