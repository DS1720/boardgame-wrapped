import { describe, expect, it } from 'vitest';
import { emptyBggManifest, indexOf, type BggManifest } from '@/shared/bgg';
import { shouldPollForBggCredits } from '../useBggIndex';

describe('BGG credit index polling', () => {
  it('keeps polling for an empty or failed manifest', () => {
    expect(shouldPollForBggCredits(indexOf(emptyBggManifest()))).toBe(true);

    const failed: BggManifest = {
      ...emptyBggManifest(),
      entries: {
        '1': {
          bggId: 1,
          name: 'Unavailable game',
          mechanics: [],
          categories: [],
          designers: [],
          artists: [],
          publisher: null,
          fetchedAt: '',
          error: 'Request failed',
        },
      },
    };
    expect(shouldPollForBggCredits(indexOf(failed))).toBe(true);
  });

  it('stops polling once usable credits are available', () => {
    const ready: BggManifest = {
      ...emptyBggManifest(),
      entries: {
        '1': {
          bggId: 1,
          name: 'A game',
          mechanics: ['Drafting'],
          categories: [],
          designers: [],
          artists: [],
          publisher: null,
          fetchedAt: '',
        },
      },
    };
    expect(shouldPollForBggCredits(indexOf(ready))).toBe(false);
  });
});
