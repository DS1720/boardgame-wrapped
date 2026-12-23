import { describe, expect, it } from 'vitest';
import { buildDataset } from '@/ingest/parse';
import { yearRange } from '@/ingest/select';
import { buildWrappedStats, CORE_SLIDES, MODULES } from '../index';
import type { SlideId, Stat } from '../types';
import { game, play, score, smallExport } from './fixtures';

const ds = buildDataset(smallExport());
const range2026 = yearRange(2026);
const ALL: SlideId[] = MODULES.map((m) => m.id);

const statsFor = (playerId: number, enabled: SlideId[] = ALL) =>
  buildWrappedStats(ds, playerId, range2026, enabled);

const pick = <T extends Stat['id']>(playerId: number, id: T) =>
  statsFor(playerId).stats.find((s) => s.id === id) as Extract<Stat, { id: T }> | undefined;

describe('core stats on a hand-checked fixture', () => {
  it('counts plays, nights and distinct games', () => {
    const s = pick(1, 'totalPlays')!;
    expect(s.plays).toBe(5);
    expect(s.nights).toBe(4);
    expect(s.distinctGames).toBe(3);

    const distinct = pick(1, 'distinctGames')!;
    expect(distinct.count).toBe(3);
    expect(new Set(distinct.games.map((g) => g.name))).toEqual(
      new Set(['Azul', 'Cascadia', 'Pandemic']),
    );
    expect(distinct.games.map((g) => g.name)).not.toEqual(['Azul', 'Cascadia', 'Pandemic']);
  });

  it('samples different games without previewing the most-played reveal', () => {
    const raw = smallExport();
    raw.games = Array.from({ length: 8 }, (_, i) => game(i + 1, `Game ${i + 1}`));
    raw.plays = [
      ...Array.from({ length: 4 }, (_, i) =>
        play(`2026-01-0${i + 1} 20:00:00`, 1, [score(1)]),
      ),
      ...Array.from({ length: 7 }, (_, i) =>
        play(`2026-02-0${i + 1} 20:00:00`, i + 2, [score(1)]),
      ),
    ];

    const stat = buildWrappedStats(buildDataset(raw), 1, range2026, ALL).stats.find(
      (s) => s.id === 'distinctGames',
    );
    expect(stat?.id).toBe('distinctGames');
    if (stat?.id !== 'distinctGames') return;

    expect(stat.count).toBe(8);
    expect(stat.games.slice(0, 6).map((g) => g.name)).not.toContain('Game 1');
    const again = buildWrappedStats(buildDataset(raw), 1, range2026, ALL).stats.find(
      (s) => s.id === 'distinctGames',
    );
    expect(again?.id).toBe('distinctGames');
    if (again?.id !== 'distinctGames') return;
    expect(stat.games.map((g) => g.name)).toEqual(again.games.map((g) => g.name));
  });

  it('finds the most played game', () => {
    const s = pick(1, 'topGame')!;
    expect(s.game.name).toBe('Azul');
    expect(s.plays).toBe(3);
  });

  it('builds a top five in descending order', () => {
    const s = pick(1, 'topFive')!;
    expect(s.games.map((g) => g.name)).toEqual(['Azul', 'Cascadia', 'Pandemic']);
    expect(s.games[0].plays).toBe(3);
  });

  it('excludes cooperative games from win rate', () => {
    const s = pick(1, 'winRate')!;
    expect(s.wins).toBe(2);
    expect(s.losses).toBe(2);
    expect(s.ratio).toBe(0.5);
    expect(s.coopOnly).toBe(false);
  });

  it('finds the most frequent co-player', () => {
    const s = pick(1, 'topCoPlayer')!;
    expect(s.name).toBe('Ben');
    expect(s.shared).toBe(4);
  });

  it('uses display names for the owner and named co-players', () => {
    const named = buildWrappedStats(ds, 1, range2026, ALL, {
      displayNameOf: (id, actual) => (id === 1 ? 'Annie' : id === 2 ? 'Benny' : actual),
    });

    expect(named.playerName).toBe('Annie');
    const s = named.stats.find((x) => x.id === 'topCoPlayer');
    expect(s?.id).toBe('topCoPlayer');
    if (s?.id !== 'topCoPlayer') return;
    expect(s.name).toBe('Benny');
    expect(s.others.find((other) => other.playerId === 2)?.name).toBe('Benny');
  });

  it('counts games learned from newPlayer flags', () => {
    const s = pick(1, 'gamesLearned')!;
    expect(s.count).toBe(1);
    expect(s.games[0].name).toBe('Azul');
  });

  it('counts locations in nights and breaks ties by earliest visit', () => {
    const s = pick(1, 'topLocation')!;
    expect(s.name).toBe('Kitchen table');
    expect(s.nights).toBe(2);

    const list = pick(1, 'topLocations')!;
    expect(list.locations).toEqual([
      { name: 'Kitchen table', nights: 2 },
      { name: 'Club', nights: 2 },
    ]);
  });
});

describe('guard rails', () => {
  it('requires five head-to-head plays before naming a nemesis', () => {
    // The fixture's rivalries are all shorter than five games, so nobody
    // qualifies. The bar is higher than it was because the ranking is now a
    // rate: two losses from two games is a 100% loss rate and means nothing.
    expect(pick(1, 'nemesis')).toBeUndefined();
    expect(pick(3, 'nemesis')).toBeUndefined();
  });

  it('ranks a nemesis by loss rate, not by how often you play them', () => {
    const raw = smallExport();
    raw.games = [game(12, 'Duel')];
    // Ana plays Ben eight times and loses three; she plays Cid six times and
    // loses five. Ben is the more frequent opponent, Cid is the nemesis.
    raw.plays = [
      ...Array.from({ length: 3 }, (_, i) =>
        play(`2026-02-0${i + 1} 20:00:00`, 12, [score(1), score(2, { winner: true })]),
      ),
      ...Array.from({ length: 5 }, (_, i) =>
        play(`2026-03-0${i + 1} 20:00:00`, 12, [score(1, { winner: true }), score(2)]),
      ),
      ...Array.from({ length: 5 }, (_, i) =>
        play(`2026-04-0${i + 1} 20:00:00`, 12, [score(1), score(3, { winner: true })]),
      ),
      play('2026-04-06 20:00:00', 12, [score(1, { winner: true }), score(3)]),
    ];

    const nem = buildWrappedStats(buildDataset(raw), 1, range2026, ALL, {
      displayNameOf: (id, actual) => (id === 3 ? 'Captain Cid' : actual),
    }).stats.find((x) => x.id === 'nemesis');
    expect(nem?.id).toBe('nemesis');
    if (nem?.id !== 'nemesis') return;
    expect(nem.name).toBe('Captain Cid');
    expect(nem.lossesTo).toBe(5);
    expect(nem.headToHead).toBe(6);
    expect(nem.lossRate).toBeCloseTo(5 / 6);
  });

  it('does not divide by zero when every play is cooperative', () => {
    const raw = smallExport();
    raw.games = [game(12, 'Pandemic', { cooperative: true })];
    raw.plays = [
      play('2026-01-01 20:00:00', 12, [score(1, { winner: true }), score(2, { winner: true })]),
    ];
    const coopDs = buildDataset(raw);
    const s = buildWrappedStats(coopDs, 1, range2026, ALL).stats.find((x) => x.id === 'winRate');
    expect(s).toBeDefined();
    expect((s as Extract<Stat, { id: 'winRate' }>).coopOnly).toBe(true);
    expect((s as Extract<Stat, { id: 'winRate' }>).ratio).toBe(1);
  });

  it('omits a streak slide when the best streak is a single win', () => {
    expect(pick(1, 'longestWinStreak')).toBeUndefined();
  });

  it('skips the score slide when the player has no numeric scores', () => {
    expect(pick(1, 'highestScore')!.score).toBe(88);
    expect(pick(3, 'highestScore')).toBeUndefined();
  });

  it('omits the night-owl slide below ten plays', () => {
    expect(pick(1, 'nightOwl')).toBeUndefined();
  });

  it('returns no stats at all for a player with no plays in range', () => {
    const empty = buildWrappedStats(ds, 999, range2026, ALL);
    expect(empty.stats).toHaveLength(0);
    expect(empty.thin).toBe(true);
  });

  it('never throws for any player and any module', () => {
    for (const playerId of [1, 2, 3, 999]) {
      for (const module of MODULES) {
        expect(() => buildWrappedStats(ds, playerId, range2026, [module.id])).not.toThrow();
      }
    }
  });
});

describe('determinism', () => {
  it('produces byte-identical output on repeated runs', () => {
    const a = JSON.stringify(statsFor(1));
    const b = JSON.stringify(statsFor(1));
    expect(a).toBe(b);
  });

  it('emits slides in the declared order', () => {
    const order = statsFor(1, CORE_SLIDES).stats.map((s) => s.id);
    const expected = MODULES.filter((m) => CORE_SLIDES.includes(m.id)).map((m) => m.id);
    expect(order).toEqual(expected.filter((id) => order.includes(id)));
  });

  it('counts a participant with a null score toward total plays', () => {
    // Ana's Cascadia and Pandemic plays carry no score but must still count.
    expect(pick(1, 'totalPlays')!.plays).toBe(5);
  });

  it('picks the most-played game among those tied at the highest win percentage', () => {
    const raw = smallExport();
    raw.games = [game(1, 'Short Streak'), game(2, 'Longer Streak')];
    raw.plays = [
      // Game 1: 13/17 = 76.47% -> 76%
      ...Array.from({ length: 17 }, (_, i) =>
        play(`2026-01-${String(i + 1).padStart(2, '0')} 20:00:00`, 1, [
          score(1, { winner: i < 13 }),
          score(2, { winner: i >= 13 }),
        ]),
      ),
      // Game 2: 19/25 = 76.00% -> 76%, with more plays than Game 1
      ...Array.from({ length: 25 }, (_, i) =>
        play(`2026-02-${String(i + 1).padStart(2, '0')} 20:00:00`, 2, [
          score(1, { winner: i < 19 }),
          score(2, { winner: i >= 19 }),
        ]),
      ),
    ];

    const stat = buildWrappedStats(buildDataset(raw), 1, range2026, ['bestGame']).stats.find(
      (s) => s.id === 'bestGame',
    );
    expect(stat?.id).toBe('bestGame');
    if (stat?.id !== 'bestGame') return;
    expect(stat.game.name).toBe('Longer Streak');
    expect(stat.plays).toBe(25);
    expect(stat.tied?.map((g) => ({ name: g.game.name, plays: g.plays }))).toEqual([
      { name: 'Longer Streak', plays: 25 },
      { name: 'Short Streak', plays: 17 },
    ]);
  });

  it('breaks bestGame ties on percentage and plays by higher play time', () => {
    const raw = smallExport();
    raw.games = [
      game(1, 'Quick Filler', { minPlayTime: 15, maxPlayTime: 15 }),
      game(2, 'Heavy Euro', { minPlayTime: 90, maxPlayTime: 120 }),
    ];
    raw.plays = [
      ...Array.from({ length: 4 }, (_, i) =>
        play(`2026-01-0${i + 1} 20:00:00`, 1, [
          score(1, { winner: true }),
          score(2, { winner: false }),
        ]),
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        play(`2026-02-0${i + 1} 20:00:00`, 2, [
          score(1, { winner: true }),
          score(2, { winner: false }),
        ]),
      ),
    ];

    const stat = buildWrappedStats(buildDataset(raw), 1, range2026, ['bestGame']).stats.find(
      (s) => s.id === 'bestGame',
    );
    expect(stat?.id).toBe('bestGame');
    if (stat?.id !== 'bestGame') return;
    expect(stat.game.name).toBe('Heavy Euro');
    expect(stat.tied?.map((g) => g.game.name)).toEqual(['Heavy Euro', 'Quick Filler']);
  });

  it('applies playTimeOf overrides to timePlayed, topFiveByTime, and bestGame tie-breaking', () => {
    const raw = smallExport();
    raw.games = [
      game(1, 'Alpha', { minPlayTime: 10, maxPlayTime: 10 }),
      game(2, 'Beta', { minPlayTime: 20, maxPlayTime: 20 }),
    ];
    raw.plays = [
      ...Array.from({ length: 3 }, (_, i) =>
        play(`2026-01-0${i + 1} 20:00:00`, 1, [
          score(1, { winner: true }),
          score(2, { winner: false }),
        ]),
      ),
      ...Array.from({ length: 3 }, (_, i) =>
        play(`2026-02-0${i + 1} 20:00:00`, 2, [
          score(1, { winner: true }),
          score(2, { winner: false }),
        ]),
      ),
    ];

    const stats = buildWrappedStats(
      buildDataset(raw),
      1,
      range2026,
      ['timePlayed', 'topFiveByTime', 'bestGame'],
      {
        playTimeOf: (id, est) => (id === 1 ? 100 : est),
      },
    ).stats;

    const time = stats.find((s) => s.id === 'timePlayed');
    const topByTime = stats.find((s) => s.id === 'topFiveByTime');
    const best = stats.find((s) => s.id === 'bestGame');
    expect(time?.id).toBe('timePlayed');
    expect(topByTime?.id).toBe('topFiveByTime');
    expect(best?.id).toBe('bestGame');
    if (time?.id !== 'timePlayed' || topByTime?.id !== 'topFiveByTime' || best?.id !== 'bestGame') return;

    expect(time.minutes).toBe(3 * 100 + 3 * 20);
    expect(topByTime.games[0].name).toBe('Alpha');
    expect(topByTime.games[0].minutes).toBe(300);
    expect(best.game.name).toBe('Alpha');
    expect(best.minutes).toBe(300);
    expect(best.tied?.map((g) => ({ name: g.game.name, minutes: g.minutes }))).toEqual([
      { name: 'Alpha', minutes: 300 },
      { name: 'Beta', minutes: 60 },
    ]);
  });

  it('applies locationNameOf overrides to topLocation and topLocations', () => {
    const stats = buildWrappedStats(ds, 1, range2026, ['topLocation', 'topLocations'], {
      locationNameOf: (id, actual) => (id === 1 ? 'Living Room' : actual),
    }).stats;

    const top = stats.find((s) => s.id === 'topLocation');
    const list = stats.find((s) => s.id === 'topLocations');
    expect(top?.id).toBe('topLocation');
    expect(list?.id).toBe('topLocations');
    if (top?.id !== 'topLocation' || list?.id !== 'topLocations') return;

    expect(top.name).toBe('Living Room');
    expect(list.locations).toEqual([
      { name: 'Living Room', nights: 2 },
      { name: 'Club', nights: 2 },
    ]);
  });
});
