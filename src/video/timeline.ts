import type { SlideId, Stat, WrappedStats } from '@/stats/types';
import { MODULES } from '@/stats/index';
import { framesPerBar } from '@/shared/audio';
import { VIDEO } from './config';

/**
 * The slide plan.
 *
 * Pure and React-free, so the two rules that matter most about a timeline can
 * be tested without rendering anything: a missing stat leaves no gap, and the
 * total duration is exactly the sum of the parts.
 *
 * Lengths are expressed in bars rather than frames because step 8 puts a track
 * under this. A slide that lasts a whole number of bars can land on the beat;
 * one that lasts 87 frames never can.
 */

/** Default tempo. Step 8 replaces this with the chosen track's real tempo. */
export const DEFAULT_BPM = 120;

export type TimelineSlideId = 'intro' | 'outro' | SlideId;

/**
 * The default cut, in order.
 *
 * This list is also the filter: a stat with no entry here gets no slide.
 * Optional slides stay out of a fresh cut, but `ALL_SLIDES` keeps their
 * catalogue positions so enabling one drops it into the narrative spot it
 * belongs to.
 */
export const DEFAULT_CUT: TimelineSlideId[] = [
  'intro',
  'totalPlays',
  'timePlayed',
  'topFiveByTime',
  'distinctGames',
  'topTheme',
  'winRate',
  'longestWinStreak',
  'gamesLearned',
  'topGame',
  'topFive',
  'bestGame',
  'worstGame',
  'topMechanic',
  'topMechanics',
  'highestScore',
  'coPlayerCount',
  'topCoPlayer',
  'gameRecord',
  'nemesis',
  'busiestDay',
  'topLocation',
  'topLocations',
  'firstAndLastPlay',
  'outro',
];

/**
 * Every slide that exists, in narrative order.
 *
 * Derived from `MODULES` rather than listed again, so the order a stat appears
 * in the video is the order step 4 already chose for it and the two cannot
 * drift apart.
 */
export const ALL_SLIDES: TimelineSlideId[] = ['intro', ...MODULES.map((m) => m.id), 'outro'];

/** Shown beside each toggle in the UI. */
export const SLIDE_LABELS: Record<TimelineSlideId, string> = {
  intro: 'Intro',
  totalPlays: 'Total plays',
  timePlayed: 'Time played',
  topFiveByTime: 'Top 5 by time',
  distinctGames: 'Different games',
  topGame: 'Top game (by plays)',
  topFive: 'Top 5 games (by plays)',
  winRate: 'Win rate',
  topCoPlayer: 'Top co-player',
  nemesis: 'Nemesis',
  gamesLearned: 'Games learned',
  topLocation: 'Top location',
  topLocations: 'Top 5 locations',
  outro: 'Outro',
  longestWinStreak: 'Longest win streak',
  bestGame: 'Best game',
  worstGame: 'Worst game',
  highestScore: 'Highest score',
  gameRecord: 'Highscore Records',
  coPlayerCount: 'People played with',
  busiestDay: 'Busiest day',
  nightOwl: 'Night owl',
  firstAndLastPlay: 'First and last play',
  groupShare: 'Nights attended',
  topTheme: 'Top theme',
  topThemes: 'Top 5 themes',
  topMechanic: 'Top mechanic',
  topMechanics: 'Top 5 mechanics',
  topDesigners: 'Top 5 designers',
  topArtists: 'Top 5 artists',
  topPublishers: 'Top 5 publishers',
};

/** The stat slides on by default, minus the bookends. */
export const DEFAULT_SLIDE_IDS: SlideId[] = DEFAULT_CUT.filter(
  (id): id is SlideId => id !== 'intro' && id !== 'outro',
);

/**
 * Turn an **ordered** list of enabled stat slides into a cut.
 *
 * The order given is the order they play in: the UI lets a person move slides
 * up and down, so this preserves what they arranged rather than re-imposing the
 * catalogue order.
 *
 * The bookends are always present and always at the ends. A video with no intro
 * is not a shorter video, it is a broken one, and an outro in the middle is not
 * an outro.
 */
export const buildCut = (enabled: Iterable<SlideId>): TimelineSlideId[] => {
  const seen = new Set<string>();
  const middle: TimelineSlideId[] = [];

  for (const id of enabled) {
    // Unknown ids and repeats are dropped rather than trusted: this list can
    // come from localStorage written by an older version of the app, and the
    // bookends must not appear twice if one sneaks in.
    const slide = id as TimelineSlideId;
    if (slide === 'intro' || slide === 'outro') continue;
    if (seen.has(slide) || !ALL_SLIDES.includes(slide)) continue;
    seen.add(slide);
    middle.push(slide);
  }

  return ['intro', ...linkPairs(middle), 'outro'];
};

/**
 * Pull each linked pair together, first immediately before second.
 *
 * Only the leading slide moves; the trailing one keeps whatever position the
 * arrangement gave it, so someone who has dragged "Played most with" somewhere
 * particular still gets it there — with its setup now in front of it.
 */
const linkPairs = (order: TimelineSlideId[]): TimelineSlideId[] => {
  let next = order;
  for (const [first, second] of LINKED_PAIRS) {
    const at = next.indexOf(first);
    const to = next.indexOf(second);
    if (at === -1 || to === -1 || at === to - 1) continue;
    const without = next.filter((id) => id !== first);
    const before = without.indexOf(second);
    next = [...without.slice(0, before), first, ...without.slice(before)];
  }
  return next;
};

/**
 * Split an arrangement into the blocks that move as one.
 *
 * A linked pair is a single unit: its leading slide is pinned in front of its
 * partner, so stepping the partner one place would otherwise just swap the two
 * and `buildCut` would undo it — the move would look like nothing happened.
 *
 * With no pairs in the list every slide is its own unit, which is why the two
 * move functions below can be unit-aware without behaving any differently for
 * everyone who has no pair in their cut.
 */
export const unitsOf = (order: SlideId[]): SlideId[][] => {
  const leads = new Set<SlideId>(
    LINKED_PAIRS.filter(
      ([first, second]) =>
        order.includes(first as SlideId) && order.includes(second as SlideId),
    ).map(([first]) => first as SlideId),
  );

  const units: SlideId[][] = [];
  let pending: SlideId[] = [];

  for (const id of order) {
    pending.push(id);
    if (leads.has(id)) continue;
    units.push(pending);
    pending = [];
  }
  // A lead with nothing after it: not reachable through buildCut, but this is
  // also called on raw lists from storage.
  if (pending.length > 0) units.push(pending);

  return units;
};

/**
 * Move one slide up or down in an ordered selection.
 *
 * Returns the list unchanged when the move would run off either end, so the UI
 * can call it without checking first. A slide in a linked pair carries the
 * whole pair with it.
 */
export const moveSlide = (order: SlideId[], id: SlideId, delta: number): SlideId[] => {
  const units = unitsOf(order);
  const from = units.findIndex((unit) => unit.includes(id));
  if (from === -1) return order;

  const to = from + delta;
  if (to < 0 || to >= units.length) return order;

  const next = [...units];
  const [moving] = next.splice(from, 1);
  next.splice(to, 0, moving);
  return next.flat();
};

/**
 * Move one slide to an absolute position.
 *
 * The arrows ask "one step that way"; a drop asks "put it *here*". So unlike
 * `moveSlide` this clamps rather than refusing — a drop past either end is a
 * clear instruction to put the slide at that end, not a mistake to ignore.
 *
 * `index` is the position the slide ends up at in the returned list, which is
 * what makes `moveSlideTo(order, id, i)` mean "where row i is now".
 */
/**
 * The arrangement as it will actually play, without the bookends.
 *
 * `buildCut` can move a slide — it pulls each linked pair together — so the
 * list someone is looking at has to be this one and not the raw selection.
 * Otherwise the picker shows one order and the video plays another.
 *
 * Idempotent, which is what lets the UI feed its own output back in: the pairs
 * are already adjacent the second time through.
 */
export const arrangementOf = (order: SlideId[]): SlideId[] =>
  buildCut(order).filter((id): id is SlideId => id !== 'intro' && id !== 'outro');

export const moveSlideTo = (order: SlideId[], id: SlideId, index: number): SlideId[] => {
  const units = unitsOf(order);
  const from = units.findIndex((unit) => unit.includes(id));
  if (from === -1) return order;

  // `index` is a row, and rows are not units — resolve it to the unit that row
  // belongs to, so dropping on either half of a pair means the same thing.
  const row = Math.max(0, Math.min(order.length - 1, index));
  const to = units.findIndex((unit) => unit.includes(order[row]));
  if (to === -1 || to === from) return order;

  const next = [...units];
  const [moving] = next.splice(from, 1);
  next.splice(to, 0, moving);
  return next.flat();
};

/**
 * Fold a newly enabled slide into an existing order.
 *
 * A slide switched on lands where the catalogue would have put it relative to
 * the slides already there, rather than at the end — turning one on should not
 * silently rewrite the arrangement someone made.
 */
export const insertSlide = (order: SlideId[], id: SlideId): SlideId[] => {
  if (order.includes(id)) return order;
  const rank = (slide: SlideId) => ALL_SLIDES.indexOf(slide);
  const at = order.findIndex((existing) => rank(existing) > rank(id));
  const next = [...order];
  next.splice(at === -1 ? next.length : at, 0, id);
  return next;
};

/**
 * Frames a lead-in line holds before its slide starts arriving.
 *
 * Comfortably inside one bar at any sensible tempo, which is what the extra bar
 * below pays for.
 */
export const LEAD_IN_FRAMES = 46;

/** An extra bar for any slide that has a line to deliver first. */
export const LEAD_IN_BARS = 1;

/**
 * Which slides open with a line, and what it says.
 *
 * Deliberately not every slide. A setup before each one would be a narrator,
 * and the video would stop being about the numbers. These are the slides where
 * a beat of anticipation actually pays — a name, a rate, a verdict — and each
 * line trails off because the next beat delivers the thing.
 */
export const LEAD_INS: Partial<Record<TimelineSlideId, string>> = {
  topGame: 'One game more than any other…',
  // The fallback for when the time slide is not in the cut, so the line never
  // refers back to a number nobody was shown.
  topFiveByTime: 'Some of them took whole evenings…',
  distinctGames: 'That time covered a lot of ground…',
  topFive: 'The five that defined the year…',
  bestGame: 'You were particularly good at one of them…',
  worstGame: 'And then there was this one…',
  nemesis: 'Someone had your number…',
  gamesLearned: 'You did not just replay old favourites…',
  highestScore: 'Your best night at the table…',
  /*
    The credit block's one lead-in, and it belongs to the designers slide
    specifically: it is the line that turns the video from games to the people
    who made them, and the four slides around it do not each need announcing.
    A line costs a bar, and five of them would cost five.
  */
  topDesigners: 'Somebody made all of this…',
  /*
    The two hero credit slides introduce their own section, and their lists
    inherit the introduction by sitting directly behind them — see `leadInFor`.
    The lists keep a line of their own for when the hero is switched off, so a
    section can never start cold.
  */
  topTheme: 'One thing your year kept coming back to…',
  topThemes: 'One thing your year kept coming back to…',
  topMechanic: 'And one way of playing above all others…',
  topMechanics: 'And one way of playing above all others…',
};

/**
 * Lines that only appear when one particular slide runs directly before.
 *
 * "Played with" counts the people; "Played most with" names one of them. Back
 * to back they are two halves of the same thought, and the line in between is
 * what makes them read that way instead of as two unrelated counts. Alone,
 * either slide is still a perfectly good slide — which is why this is keyed on
 * what actually precedes it rather than baked into the component.
 */
export const PAIRED_LEAD_INS: Partial<
  Record<TimelineSlideId, { after: TimelineSlideId; line: string }>
> = {
  topCoPlayer: {
    after: 'coPlayerCount',
    line: 'But one of them was at the table more than anyone…',
  },
  // "114h at the table", then this. The line only works with that number
  // still on screen behind it, which is what makes it a paired one.
  topFiveByTime: {
    after: 'timePlayed',
    line: 'And this is where it went…',
  },
  topGame: {
    after: 'topFiveByTime',
    line: 'That was time. By plays, one game led the table…',
  },
};

/**
 * Slide pairs that are kept together, in this order, whenever both are in.
 *
 * `buildCut` pulls the first up against the second, so the bridging line above
 * always has its setup immediately before it.
 */
export const LINKED_PAIRS: ReadonlyArray<readonly [TimelineSlideId, TimelineSlideId]> = [
  ['coPlayerCount', 'topCoPlayer'],
  ['timePlayed', 'topFiveByTime'],
  // The claim, then the ranking it came from. Apart, the hero is a slide with
  // no context and the list is a slide with no answer.
  ['topTheme', 'topThemes'],
  ['topMechanic', 'topMechanics'],
  ['topLocation', 'topLocations'],
];

export const leadInFor = (
  id: TimelineSlideId,
  previous: TimelineSlideId | null = null,
): string | null => {
  /*
    A custom cut can still put the most-played slide after the two verdicts.
    This bridge only makes sense when the losing record actually ran before it,
    so it lives here instead of replacing the default top-game line.
  */
  if (id === 'topGame' && previous === 'worstGame') {
    return 'Win or lose, one game more than any other…';
  }
  if (id === 'topGame' && previous === 'distinctGames') {
    return 'And out of all of them, one came back most…';
  }
  const paired = PAIRED_LEAD_INS[id];
  if (paired && previous === paired.after) return paired.line;
  /*
    A linked pair gets one introduction, not two.

    Both halves of the theme and mechanic pairs carry the same line, so that
    either can open its section when the other is switched off. Run together —
    which is what `LINKED_PAIRS` guarantees — the second would say it again, a
    bar after the first said it. A pair with a *paired* line is unaffected: that
    line exists precisely to be said on the join, and it is returned above.
  */
  if (previous && LINKED_PAIRS.some(([first, second]) => first === previous && second === id)) {
    return null;
  }
  return LEAD_INS[id] ?? null;
};

/** Custom text shown before a slide. Empty strings intentionally suppress it. */
export type SlideTextOverrides = Partial<Record<TimelineSlideId, string>>;

export const parseSlideTextOverrides = (raw: unknown): SlideTextOverrides => {
  if (!raw || typeof raw !== 'object') return {};
  const known = new Set<string>(ALL_SLIDES);
  const result: SlideTextOverrides = {};
  for (const [id, text] of Object.entries(raw as Record<string, unknown>)) {
    if (known.has(id) && typeof text === 'string') result[id as TimelineSlideId] = text.slice(0, 500);
  }
  return result;
};

/**
 * How long each slide runs, in **whole bars**.
 *
 * Whole numbers only. A slide lasting 1.5 bars puts the next cut on a half-bar,
 * which lands between downbeats however good the tempo detection is — and it
 * would make the video's total length a fraction of a bar, failing step 8's
 * first test case. Four bars for the three slides that carry an image or a
 * grid, two for the rest, as the plan specifies.
 */
export const SLIDE_BARS: Record<TimelineSlideId, number> = {
  // Two bars, not four. The intro carries a name and a date — there is nothing
  // to read for eight seconds, and a title card that outstays its content is
  // the fastest way to lose someone before the first number.
  intro: 2,
  totalPlays: 2,
  timePlayed: 2,
  // Two, matching the other countdown while keeping the time section brisk.
  topFiveByTime: 2,
  distinctGames: 1,
  // Two. At one it had a lead-in line ahead of it and the top five right
  // behind, which was argument enough that landing a cover and a number was
  // all it had to do — but one bar is two seconds, and the cover is the
  // largest single image in the video. It was gone before it had been looked
  // at. Two is still the shortest stat slide in the cut.
  topGame: 2,
  // Two: the countdown still lands five to one, and the list holds briefly
  // rather than sitting finished.
  topFive: 2,
  winRate: 2,
  topCoPlayer: 2,
  nemesis: 2,
  gamesLearned: 2,
  topLocation: 2,
  topLocations: 3,
  // The outro is the screenshot. It has to sit on screen long enough to take one.
  outro: 4,
  bestGame: 2,
  worstGame: 2,
  longestWinStreak: 2,
  busiestDay: 2,
  coPlayerCount: 2,
  firstAndLastPlay: 3,
  gameRecord: 2,
  nightOwl: 2,
  // The one module not in the default cut; it keeps a length here so adding it
  // is a one-line change.
  groupShare: 2,
  highestScore: 2,
  // The five credit lists, each the same length as the other countdowns.
  topThemes: 2,
  topMechanics: 3,
  // The two hero credit slides. Two, like the most-played slide they are built
  // from — the covers stagger in over the first second and a half, so the extra
  // bar was spent holding a finished card rather than filling it.
  topTheme: 2,
  topMechanic: 2,
  topDesigners: 2,
  topArtists: 2,
  topPublishers: 2,
};

export interface PlannedSlide {
  id: TimelineSlideId;
  /** First frame of this slide, relative to the video. */
  from: number;
  durationInFrames: number;
  /** The stat this slide renders. Null for intro and outro. */
  stat: Stat | null;
  /**
   * The line that introduces this slide, or null.
   *
   * Resolved here rather than by the component, because it can depend on what
   * runs before it and **the slide's length depends on it**. Two places working
   * that out separately is two places to get it wrong.
   */
  leadIn: string | null;
}

export interface Timeline {
  slides: PlannedSlide[];
  durationInFrames: number;
  /** Whole bars the video occupies. Step 8's first test case. */
  bars: number;
  bpm: number;
}

/**
 * The index of the slide showing at `frame`, clamped into the video.
 *
 * Separate from `slideAt` because the ground needs the *position*, not the id:
 * the palette cycle is indexed, and two different slides are meant to be two
 * different colours even when they would answer the same id.
 */
export const slideIndexAt = (timeline: Timeline, frame: number): number => {
  for (let i = 0; i < timeline.slides.length; i += 1) {
    const slide = timeline.slides[i];
    if (frame >= slide.from && frame < slide.from + slide.durationInFrames) return i;
  }
  // Before the first frame, and on the very last one, the answer is still a
  // slide: the ground is painted from this, and there is no frame of the video
  // that is allowed to have no colour.
  return frame < 0 ? 0 : Math.max(0, timeline.slides.length - 1);
};

/**
 * The slide showing at `frame`, or null if the frame is outside the video.
 *
 * A plain scan rather than a binary search: eleven slides, called once per
 * frame update, and being obviously correct is worth more here than being fast.
 */
export const slideAt = (timeline: Timeline, frame: number): TimelineSlideId | null => {
  for (const slide of timeline.slides) {
    if (frame >= slide.from && frame < slide.from + slide.durationInFrames) return slide.id;
  }
  // The very last frame is inside the last slide, not past it.
  const last = timeline.slides[timeline.slides.length - 1];
  if (last && frame >= last.from) return last.id;
  return null;
};

/**
 * Per-slide lengths chosen by hand, overriding `SLIDE_BARS`.
 *
 * Bars rather than seconds, for the same reason the table is: the video is cut
 * to a track, and a slide lasting a whole number of bars can land on the beat
 * where one lasting 87 frames never can. Someone dragging a length around in
 * the UI is choosing how many bars, not how many seconds — the seconds follow
 * from the tempo.
 */
export type SlideBarOverrides = Partial<Record<TimelineSlideId, number>>;

/** Shortest a slide can be and still be watchable. */
export const MIN_SLIDE_BARS = 1;

/**
 * Longest. Eight bars is sixteen seconds at 120 BPM, which is already twice the
 * longest slide in the default cut — past this the number is not a design
 * choice, it is a typo.
 */
export const MAX_SLIDE_BARS = 8;

/** The neutral video length multiplier. */
export const DEFAULT_LENGTH_MULTIPLIER = 1;

/** Smallest multiplier that still leaves one-bar slides meaningful. */
export const MIN_LENGTH_MULTIPLIER = 0.25;

/**
 * Longest multiplier exposed by the UI.
 *
 * Four times a long cut is already several minutes; beyond that the setting is
 * more likely a typo than an edit.
 */
export const MAX_LENGTH_MULTIPLIER = 4;

/**
 * A chosen bar count, made safe.
 *
 * Whole bars only, and inside the range. This runs on values that arrive from
 * localStorage and from an HTTP request as much as from a stepper, so it is the
 * boundary rather than a convenience: a fractional or negative length would put
 * every cut after it off the beat, and a huge one would hang a render.
 */
export const clampBars = (bars: number): number =>
  Math.min(MAX_SLIDE_BARS, Math.max(MIN_SLIDE_BARS, Math.round(bars)));

export const clampLengthMultiplier = (value: number): number => {
  if (!Number.isFinite(value)) return DEFAULT_LENGTH_MULTIPLIER;
  const rounded = Math.round(value * 100) / 100;
  return Math.min(MAX_LENGTH_MULTIPLIER, Math.max(MIN_LENGTH_MULTIPLIER, rounded));
};

/** Whole bars after applying the global multiplier. */
const multiplyBars = (bars: number, multiplier: number): number =>
  Math.max(MIN_SLIDE_BARS, Math.round(bars * clampLengthMultiplier(multiplier)));

export const parseLengthMultiplier = (raw: unknown): number =>
  typeof raw === 'number' ? clampLengthMultiplier(raw) : DEFAULT_LENGTH_MULTIPLIER;

/** Whole bars only, and only ids that exist. Used on stored and posted values. */
export const parseBarOverrides = (raw: unknown): SlideBarOverrides => {
  if (!raw || typeof raw !== 'object') return {};
  const known = new Set<string>(ALL_SLIDES);
  const out: SlideBarOverrides = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!known.has(id) || typeof value !== 'number' || !Number.isFinite(value)) continue;
    out[id as TimelineSlideId] = clampBars(value);
  }
  return out;
};

export interface PlanOptions {
  bpm?: number;
  fps?: number;
  /** Overrides the default cut. Used by tests and, later, by the preview UI. */
  cut?: TimelineSlideId[];
  /** Per-slide lengths chosen in the UI. Absent ids keep their default. */
  bars?: SlideBarOverrides;
  /**
   * Global multiplier applied after per-slide lengths are resolved. It never
   * changes the picker values; it only changes the planned timeline.
   */
  lengthMultiplier?: number;
  /** Per-slide text shown before the slide. Missing entries use built in text. */
  textBefore?: SlideTextOverrides;
}

/** A composition still needs a positive duration when there is nothing to show. */
export const EMPTY_DURATION_FRAMES = VIDEO.fps * 2;

/**
 * A slide's length, including the bar its lead-in needs.
 *
 * Added here rather than baked into `SLIDE_BARS` so the two stay separable: the
 * table says how long the content wants, this says what it actually gets.
 */
export const slideBars = (
  id: TimelineSlideId,
  previous: TimelineSlideId | null = null,
  overrides: SlideBarOverrides = {},
): number =>
  // The override replaces the table's content length, not the total: a slide
  // with a lead-in still gets its extra bar, so setting a length to 2 means the
  // same amount of content time wherever the slide happens to sit.
  clampBars(overrides[id] ?? SLIDE_BARS[id] ?? 2) + (leadInFor(id, previous) ? LEAD_IN_BARS : 0);

export const multipliedSlideBars = (
  id: TimelineSlideId,
  previous: TimelineSlideId | null = null,
  overrides: SlideBarOverrides = {},
  lengthMultiplier: number = DEFAULT_LENGTH_MULTIPLIER,
): number =>
  multiplyBars(clampBars(overrides[id] ?? SLIDE_BARS[id] ?? 2), lengthMultiplier) +
  (leadInFor(id, previous) ? LEAD_IN_BARS : 0);

export const slideFrames = (id: TimelineSlideId, bpm = DEFAULT_BPM, fps: number = VIDEO.fps): number =>
  Math.round(slideBars(id) * framesPerBar(bpm, fps));

/** The length a row in the picker is showing, override or default. */
export const barsFor = (id: TimelineSlideId, overrides: SlideBarOverrides = {}): number =>
  clampBars(overrides[id] ?? SLIDE_BARS[id] ?? 2);

/**
 * Build the timeline for one player's stats.
 *
 * Slides are laid end to end in cut order. A stat the engine did not emit —
 * a player with no nemesis, say — simply is not in the list, and the slides
 * after it move up. There is never a gap, because `from` is accumulated from
 * the durations rather than from a slide's index in the cut.
 */
export const planTimeline = (
  stats: WrappedStats | null,
  {
    bpm = DEFAULT_BPM,
    fps = VIDEO.fps as number,
    cut = DEFAULT_CUT,
    bars = {},
    lengthMultiplier = DEFAULT_LENGTH_MULTIPLIER,
    textBefore = {},
  }: PlanOptions = {},
): Timeline => {
  if (!stats) {
    return { slides: [], durationInFrames: EMPTY_DURATION_FRAMES, bars: 0, bpm };
  }

  const byId = new Map(stats.stats.map((stat) => [stat.id, stat]));
  const perBar = framesPerBar(bpm, fps);
  const slides: PlannedSlide[] = [];

  let barCursor = 0;
  let frameCursor = 0;
  // The slide actually emitted before this one, which is not the same as the
  // one before it in the cut: a stat the player has no data for is skipped.
  let previous: TimelineSlideId | null = null;

  for (const id of cut) {
    const isBookend = id === 'intro' || id === 'outro';
    const stat = isBookend ? null : byId.get(id as SlideId);
    if (!isBookend && !stat) continue;

    const defaultLeadIn = leadInFor(id, previous);
    const leadIn = Object.prototype.hasOwnProperty.call(textBefore, id)
      ? textBefore[id]?.trim() || null
      : defaultLeadIn;
    const contentBars = multipliedSlideBars(id, previous, bars, lengthMultiplier) -
      (defaultLeadIn ? LEAD_IN_BARS : 0) + (leadIn ? LEAD_IN_BARS : 0);
    barCursor += contentBars;
    // Each boundary is rounded from its absolute bar position, never
    // accumulated from rounded durations. At 128 BPM a bar is 56.25 frames;
    // rounding every slide to 56 would lose a quarter frame per slide and put
    // the last cut a fifth of a second off the beat.
    const nextFrame = Math.round(barCursor * perBar);
    slides.push({
      id,
      from: frameCursor,
      durationInFrames: Math.max(1, nextFrame - frameCursor),
      stat: stat ?? null,
      leadIn,
    });
    frameCursor = nextFrame;
    previous = id;
  }

  return {
    slides,
    durationInFrames: Math.max(frameCursor, 1),
    bars: barCursor,
    bpm,
  };
};

/** The top five games, for the outro grid. Empty when the player has no topFive stat. */
export const topFiveOf = (stats: WrappedStats | null) => {
  const stat = stats?.stats.find((s) => s.id === 'topFive');
  return stat?.id === 'topFive' ? stat.games : [];
};
