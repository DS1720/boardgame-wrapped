import { describe, expect, it } from 'vitest';
import {
  locationNameFor,
  parseLocationNames,
  rawLocationNameFor,
  setLocationName,
} from '../locationNames';
import { defaultSession, parseSession } from '../useSession';

describe('locationNames', () => {
  it('sets, resolves, and resets location names', () => {
    let overrides = setLocationName({}, 1, 'My Living Room');
    expect(rawLocationNameFor(overrides, 1)).toBe('My Living Room');
    expect(locationNameFor(overrides, 1, 'Kitchen table')).toBe('My Living Room');
    expect(locationNameFor(overrides, 2, 'Club')).toBe('Club');
    expect(locationNameFor(overrides, null, 'Unknown')).toBe('Unknown');

    overrides = setLocationName(overrides, 1, '');
    expect(rawLocationNameFor(overrides, 1)).toBe('');
    expect(locationNameFor(overrides, 1, 'Kitchen table')).toBe('Kitchen table');
  });

  it('drops invalid entries when parsing stored overrides', () => {
    expect(
      parseLocationNames({
        '1': 'Home',
        '-2': 'Club',
        bad: 'Cafe',
        '3': '',
        '4': 123,
      }),
    ).toEqual({
      '1': 'Home',
      '-2': 'Club',
    });
  });

  it('round-trips locationNames through parseSession', () => {
    const raw = { ...defaultSession(), locationNames: { '5': 'Game Café', bad: 'Nope' } };
    expect(parseSession(raw).locationNames).toEqual({ '5': 'Game Café' });
  });
});
