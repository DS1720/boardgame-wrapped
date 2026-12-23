import { describe, expect, it } from 'vitest';
import {
  hasPlayTimeOverride,
  parseGamePlayTimes,
  playTimeFor,
  setGamePlayTime,
} from '../gamePlayTimes';
import { defaultSession, parseSession } from '../useSession';

describe('gamePlayTimes', () => {
  it('sets, checks, resolves, and resets per-game play times', () => {
    let overrides = setGamePlayTime({}, 10, 45);
    expect(hasPlayTimeOverride(overrides, 10)).toBe(true);
    expect(playTimeFor(overrides, 10, 30)).toBe(45);
    expect(playTimeFor(overrides, 99, 30)).toBe(30);

    overrides = setGamePlayTime(overrides, 10, null);
    expect(hasPlayTimeOverride(overrides, 10)).toBe(false);
    expect(playTimeFor(overrides, 10, 30)).toBe(30);
  });

  it('drops invalid entries when parsing stored overrides', () => {
    expect(
      parseGamePlayTimes({
        '1': 60,
        '2': 0,
        '-5': 15,
        bad: 30,
        '3': -10,
        '4': '45',
        '5': Number.NaN,
      }),
    ).toEqual({
      '1': 60,
      '2': 0,
      '-5': 15,
    });
  });

  it('round-trips gamePlayTimes through parseSession', () => {
    const raw = { ...defaultSession(), gamePlayTimes: { '12': 75, bad: 10 } };
    expect(parseSession(raw).gamePlayTimes).toEqual({ '12': 75 });
  });
});
