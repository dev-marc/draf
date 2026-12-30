import type * as ReactNative from 'react-native';
import { StyleSheet } from 'react-native';
import type { ActivityType } from '../../src/core/activityType';
import type { Gear } from '../../src/core/gear';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
import nl from '../../src/locales/nl.json';
import { colors } from '../../src/ui/tokens';
import { fixAt, newRun } from '../support/fixtures';
import { closeApp, launch, T0 } from '../support/launch';
import type { Phone } from '../support/native';

jest.mock('expo-location/next', () => require('../support/native').expoLocationNext);
jest.mock('expo-sqlite', () => require('../support/native').expoSqlite);
jest.mock('expo-file-system', () => require('../support/native').expoFileSystem);
jest.mock('expo-sharing', () => require('../support/native').expoSharing);
jest.mock('react-native-zip-archive', () => require('../support/native').zipArchive);
jest.mock('expo-secure-store', () => require('../support/native').expoSecureStore);
jest.mock('expo-clipboard', () => require('../support/native').expoClipboard);
jest.mock('expo-crypto', () => require('../support/native').expoCrypto);
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native/Libraries/Components/ToastAndroid/ToastAndroid', () => ({
  __esModule: true, default: { SHORT: 0, show: jest.fn() },
}));
jest.mock('@maplibre/maplibre-react-native', () => require('../support/native').mapLibre());

beforeEach(() => jest.useFakeTimers({ now: T0 }));
afterEach(async () => {
  await closeApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

type Store = ReturnType<typeof createSqlRunStore>;
const text = en.statistics;
const at = (month: number, day: number, year = 2026) => Date.UTC(year, month - 1, day, 8);
type Run = { at: number; km: number; minutes: number | null; type?: ActivityType; labels?: string[]; gear?: Gear };

/** Already analysed, without GPS points, so that the figures stay as they are. The total time is longer than the moving time. */
function phoneWith(runs: Run[], fill: (store: Store) => void = () => {}): { phone: Phone; store: Store } {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  const store = createSqlRunStore(phone.db);
  runs.forEach(({ at: startedAt, km, minutes, type = 'road', labels = [], gear = null }, n) => {
    const id = `run-${n}`;
    store.createRun(newRun({ id, type, startedAt, gear }));
    store.finish(id, startedAt + 60_000, { elapsedMs: 99 * 60_000, distanceM: km * 1000, pointCount: 0 });
    store.saveAnalysis(id, { distanceM: km * 1000, movingS: minutes === null ? 0 : minutes * 60 });
    if (minutes === null) phone.db.execSync(`UPDATE runs SET moving_s = NULL WHERE id = '${id}'`);
    if (labels.length > 0) store.editRun(id, { type, name: null, description: null, gear, labels }, null, 1);
  });
  // Most tests are about months. Those about the default remove this choice.
  store.setStatisticsUnit('month');
  fill(store);
  return { phone, store };
}

/** 12 km by foot in December and 5 km in October, and 40 km on a bike in December 2025. All are races. */
const RACES: Run[] = [
  { at: at(12, 2), km: 10, minutes: 50, labels: ['draf:race'] }, { at: at(12, 20), km: 2, minutes: 14, labels: ['draf:race', 'Hills'] },
  { at: at(10, 14), km: 5, minutes: 30, labels: ['draf:race'] }, { at: at(12, 31, 2025), km: 40, minutes: 90, type: 'cycling', labels: ['draf:race'] },
];

async function start(phone: Phone) {
  const app = await launch(phone);
  const { screen } = app;
  const labels = (role: 'button' | 'radio', name: RegExp) => screen.queryAllByRole(role, { name }).map(({ props }) => String(props.accessibilityLabel));
  const choose = async (name: string) => {
    await app.fireEvent.press(screen.getByRole('radio', { name }));
    await app.wait(0);
  };
  return Object.assign(app, {
    choose,
    sees: (words: string) => screen.queryByText(words) !== null,
    /** The rows of a list with totals. */
    rows: () => labels('button', / km, \d+ activit| km, No activities/),
    /** The months or weeks. */
    groups: () => labels('button', /, \d+ activit(y|ies), .* km, /),
    total: () => String(screen.getByLabelText(/^(Total|Totaal), /).props.accessibilityLabel),
    activities: () => labels('button', / 20\d\d \d\d:\d\d$/),
    openList: async (name: 'distance' | 'gear' | 'labels') => {
      await app.tap(text.title);
      await app.tap(name === 'distance' ? `${text.distance}, ${text.distanceHint}` : name === 'gear' ? `${en.gear.title}, ${text.gearHint}` : `${en.labels.title}, ${text.labelsHint}`);
    },
    filter: async (label: string, name: string) => {
      await app.tap(new RegExp(`^${label}: `));
      await choose(name);
    },
    chosen: (label: string) => screen.queryByRole('button', { name: new RegExp(`^${label}: `) })?.props.accessibilityLabel as string | undefined,
    isOpen: (name: RegExp) => app.button(name).props.accessibilityState.expanded as boolean,
    openRow: async (index = 0) => {
      await app.fireEvent.press(screen.getAllByRole('button', { name: / 20\d\d \d\d:\d\d$/ })[index]!);
      await app.wait(0);
    },
    /** `part` is how far to the right the finger is. */
    touchChart: async (part: number) => {
      const area = screen.getByTestId('totalsChartArea', { includeHiddenElements: true });
      await app.report(() => area.props.onLayout({ nativeEvent: { layout: { width: 600 } } }));
      await app.report(() => screen.getByTestId('totalsChartArea', { includeHiddenElements: true }).props.onResponderRelease({ nativeEvent: { locationX: part * 600 } }));
    },
  });
}

async function openRaces(runs = RACES) {
  const { phone, store } = phoneWith(runs);
  const app = await start(phone);
  await app.openList('labels');
  await app.tap(/^Race, /);
  return { app, phone, store };
}

describe('the lists', () => {
  it('have the types, the longest distance first, and go back to the menu', async () => {
    const app = await start(phoneWith(RACES).phone);
    await app.openList('distance');
    expect(app.rows()).toEqual(['Cycling, 40.0 km, 1 activity', 'Road running, 17.0 km, 3 activities']);
    await app.tap(/^Road running, /);
    expect([app.total(), app.chosen(text.type)]).toEqual(['Total, 3 activities, 17.00 km, Moving time 1:34:00, Moving pace 5:32 /km', undefined]);
    await app.back();
    expect(app.rows()).toHaveLength(2);
    await app.back();
    expect(app.sees(text.labelsHint)).toBe(true);
    await app.back();
    expect(app.mode()).toBe('idle');
  });

  it('have other activities as a type of its own, with the speed', async () => {
    const app = await start(phoneWith([...RACES, { at: at(12, 6), km: 18, minutes: 60, type: 'other' }]).phone);
    await app.openList('distance');
    expect(app.rows()).toEqual(['Cycling, 40.0 km, 1 activity', 'Other, 18.0 km, 1 activity', 'Road running, 17.0 km, 3 activities']);
    await app.tap(/^Other, /);
    expect(app.total()).toBe('Total, 1 activity, 18.00 km, Moving time 1:00:00, Moving speed 18.0 km/h');
  });

  it('have the labels in use, and hidden ones below a heading', async () => {
    const { phone } = phoneWith([...RACES, { at: at(12, 3), km: 90, minutes: 300, labels: ['Commute'] }], (store) => {
      for (const label of ['Unused', 'Commute']) store.addLabel(label);
      store.setLabelHidden('Commute', true);
    });
    const app = await start(phone);
    await app.openList('labels');
    expect(app.rows()).toEqual(['Race, 57.0 km, 4 activities', 'Hills, 2.0 km, 1 activity', 'Commute, 90.0 km, 1 activity']);
    expect([app.sees(text.hidden), app.sees('Unused')]).toEqual([true, false]);
    await app.tap(/^Commute, /);
    expect(app.total()).toContain('90.00 km');
    await app.back();
    expect(app.rows()).toHaveLength(3);
  });

  it('say what to do when they are empty', async () => {
    const app = await start(phoneWith([]).phone);
    await app.openList('labels');
    expect([app.sees(text.noLabels), app.sees(text.hidden)]).toEqual([true, false]);
    await app.back();
    await app.tap(`${text.distance}, ${text.distanceHint}`);
    expect(app.sees(text.noTypes)).toBe(true);
  });
});

describe('the page of a label', () => {
  it('has months, and opens them to the activities with that label', async () => {
    const { app } = await openRaces([...RACES, { at: at(12, 5), km: 7, minutes: 40 }]);
    // Running and cycling together, so the speed.
    expect(app.total()).toBe('Total, 4 activities, 57.00 km, Moving time 3:04:00, Moving speed 18.6 km/h');
    expect(app.groups()).toEqual([
      'December 2026, 2 activities, 12.00 km, Moving time 1:04:00, Moving speed 11.3 km/h', 'October 2026, 1 activity, 5.00 km, Moving time 30:00, Moving speed 10.0 km/h',
      'December 2025, 1 activity, 40.00 km, Moving time 1:30:00, Moving speed 26.7 km/h',
    ]);
    expect([app.activities(), app.isOpen(/^December 2026/)]).toEqual([[], false]);
    await app.tap(/^December 2026, 2/);
    await app.tap(/^October 2026, 1/);
    expect([app.isOpen(/^December 2026, 2/), app.isOpen(/^October 2026, 1/), app.isOpen(/^December 2025, 1/)]).toEqual([true, true, false]);
    expect(app.activities().map((label) => /[\d.]+ km/.exec(label)![0])).toEqual(['2.00 km', '10.00 km', '5.00 km']);
    // Their labels are only on their own page.
    expect(app.screen.queryByText('Hills', { includeHiddenElements: true })).toBeNull();
    expect(app.activities().join()).not.toMatch(/labels|Hills/);
    await app.tap(/^December 2026, 2/);
    expect(app.activities()).toHaveLength(1);
  });

  it('has weeks with their dates, and remembers that for every page and after a restart', async () => {
    const { app, phone } = await openRaces();
    await app.tap(/^December 2026, 2/);
    await app.choose('Week');
    expect(app.activities()).toEqual([]);
    expect(app.groups().map((name) => name.split(', ').slice(0, 2).join(', '))).toEqual([
      'Week 51, 14 – 20 Dec 2026', 'Week 49, 30 Nov – 6 Dec 2026', 'Week 42, 12 – 18 Oct 2026', 'Week 1, 29 Dec 2025 – 4 Jan 2026',
    ]);
    const again = await start(phone);
    await again.openList('distance');
    await again.tap(/^Cycling, /);
    expect(again.screen.getByRole('radio', { name: 'Week' }).props.accessibilityState.checked).toBe(true);
    expect(again.groups()).toHaveLength(1);
    await again.choose('Month');
    await again.back();
    await again.tap(/^Road running, /);
    expect(again.groups()[0]).toMatch(/^December 2026/);
  });

  it('filters on type and period together, with the unit of the type', async () => {
    const { app } = await openRaces();
    await app.filter(text.type, 'Road running');
    expect(app.total()).toBe('Total, 3 activities, 17.00 km, Moving time 1:34:00, Moving pace 5:32 /km');
    expect(app.groups()).toHaveLength(2);
    await app.filter(text.period, text.spans.year);
    expect(app.total()).toContain('17.00 km');
    await app.filter(text.type, text.allTypes);
    // The ride was on 31 December 2025.
    expect(app.total()).toBe('Total, 3 activities, 17.00 km, Moving time 1:34:00, Moving pace 5:32 /km');
    await app.filter(text.type, 'Cycling');
    expect([app.sees(text.none), app.screen.queryByTestId('totalsChart'), app.groups()]).toEqual([true, null, []]);
    await app.filter(text.period, text.spans.years5);
    expect(app.total()).toBe('Total, 1 activity, 40.00 km, Moving time 1:30:00, Moving speed 26.7 km/h');
    expect([app.chosen(text.period), app.chosen(text.type)]).toEqual(['Period: Last 5 years', 'Type of activity: Cycling']);
    await app.back();
    await app.tap(/^Race, /);
    expect([app.chosen(text.period), app.chosen(text.type)]).toEqual(['Period: All', 'Type of activity: All']);
  });

  it('closes a menu without choosing', async () => {
    const { app } = await openRaces();
    await app.tap(/^Period: /);
    expect(app.screen.getByRole('radio', { name: text.spans.all }).props.accessibilityState.checked).toBe(true);
    await app.tap(en.activity.closeMenu);
    expect([app.screen.queryByRole('radio', { name: text.spans.all }), app.chosen(text.period)]).toEqual([null, 'Period: All']);
  });

  it('is the same after an activity', async () => {
    const { app } = await openRaces();
    await app.filter(text.type, 'Road running');
    await app.filter(text.period, text.spans.months12);
    await app.tap(/^October 2026, 1/);
    const before = [app.total(), app.groups(), app.activities(), app.chosen(text.type), app.chosen(text.period)];
    await app.openRow();
    expect(app.mode()).toBe('activity');
    // Still there: that keeps the place on the page.
    expect(app.screen.queryByTestId('totalsChart', { includeHiddenElements: true })).not.toBeNull();
    // It keeps its place behind the activity, and does not go back itself.
    await app.back();
    expect([app.total(), app.groups(), app.activities(), app.chosen(text.type), app.chosen(text.period)]).toEqual(before);
    await app.back();
    expect(app.rows()).toHaveLength(2);
  });

  it('is the same after the settings that an activity opened, and shows the list when the label is gone there', async () => {
    const { phone, store } = phoneWith(RACES);
    const id = 'run-1';
    for (let i = 0; i <= 100; i++) store.appendFix(id, 0, { ...fixAt(0, i * 3), t: at(12, 20) + i * 1000 });
    phone.db.execSync(`UPDATE runs SET point_count = 101 WHERE id = '${id}'`);
    const app = await start(phone);
    await app.openList('labels');
    await app.tap(/^Hills, /);
    await app.filter(text.period, text.spans.year);
    await app.tap(/^December 2026, 1/);
    const visit = async (what: () => Promise<void> = async () => {}) => {
      await app.openRow();
      await app.fireEvent.press(app.screen.getByRole('link', { name: en.route.settings }));
      await app.wait(0);
      await what();
      await app.back();
      expect(app.mode()).toBe('activity');
      await app.back();
    };
    await visit();
    expect([app.activities().length, app.chosen(text.period)]).toEqual([1, 'Period: This year']);
    await visit(async () => { store.deleteLabel('Hills', 2); });
    // The route is analysed meanwhile, and is only 300 metres.
    expect(app.rows()).toEqual(['Race, 55.3 km, 4 activities']);
  });

  it('follows an activity that changes, also when its type is gone', async () => {
    const { app } = await openRaces();
    await app.filter(text.type, 'Cycling');
    await app.tap(/^December 2025, 1/);
    await app.openRow();
    await app.tap(en.edit.title);
    await app.choose('Road running');
    await app.tap(en.edit.save);
    await app.back();
    expect([app.chosen(text.type), app.total()]).toEqual([undefined, 'Total, 4 activities, 57.00 km, Moving time 3:04:00, Moving pace 3:14 /km']);
  });

  it('does not choose a type again by itself when it was gone', async () => {
    const { app } = await openRaces();
    await app.filter(text.type, 'Cycling');
    await app.tap(/^December 2025, 1/);
    for (const type of ['Road running', 'Cycling']) {
      await app.openRow();
      await app.tap(en.edit.title);
      await app.choose(type);
      await app.tap(en.edit.save);
      await app.back();
    }
    expect(app.chosen(text.type)).toBe('Type of activity: All');
  });

  it('opens a month to only the activities that match the filters', async () => {
    const { app } = await openRaces([...RACES, { at: at(12, 6), km: 33, minutes: 90, type: 'cycling', labels: ['draf:race'] }]);
    await app.filter(text.type, 'Road running');
    await app.tap(/^December 2026, /);
    expect(app.activities().map((label) => /[\d.]+ km/.exec(label)![0])).toEqual(['2.00 km', '10.00 km']);
  });

  it('closes everything when the unit changes', async () => {
    const { app } = await openRaces();
    await app.tap(/^December 2026, 2/);
    await app.choose('Week');
    await app.choose('Month');
    expect(app.activities()).toEqual([]);
  });

  it('has a run on Sunday evening in the week that ends that day, on the clock where it was', async () => {
    const { phone, store } = phoneWith([]);
    // 23:30 at UTC-5.
    const startedAt = Date.UTC(2026, 11, 21, 4, 30);
    store.createRun(newRun({ id: 'x', startedAt, utcOffsetMin: -300 }));
    store.finish('x', startedAt + 60_000, { elapsedMs: 60_000, distanceM: 1000, pointCount: 0 });
    store.saveAnalysis('x', { distanceM: 1000, movingS: 600 });
    const app = await start(phone);
    await app.openList('distance');
    await app.tap(/^Road running, /);
    await app.choose('Week');
    expect(app.groups()[0]).toMatch(/^Week 51, 14 – 20 Dec 2026/);
  });

  it('starts this year on the clock of the phone', async () => {
    const { phone } = phoneWith(RACES);
    // It is 2027 on a phone at UTC+5:30.
    jest.setSystemTime(Date.UTC(2026, 11, 31, 20));
    const app = await start(phone);
    await app.openList('labels');
    await app.tap(/^Race, /);
    await app.filter(text.period, text.spans.year);
    expect(app.sees(text.none)).toBe(true);
  });

  it('goes to the list when the last activity is deleted', async () => {
    const { phone } = phoneWith(RACES);
    const app = await start(phone);
    await app.openList('labels');
    await app.tap(/^Hills, /);
    await app.tap(/^December 2026, 1/);
    await app.openRow();
    await app.fromMenu(en.deleteActivity.open);
    await app.tap(en.deleteActivity.confirm);
    expect(app.rows()).toEqual(['Race, 55.0 km, 3 activities']);
    await app.back();
    expect(app.sees(text.labelsHint)).toBe(true);
  });

  it('has a dash when no moving time is known, and otherwise adds those that are', async () => {
    const { app } = await openRaces([
      { at: at(12, 2), km: 10, minutes: null, labels: ['draf:race'] }, { at: at(11, 2), km: 5, minutes: 25, labels: ['draf:race'] },
    ]);
    expect(app.total()).toBe('Total, 2 activities, 15.00 km, Moving time 25:00, Moving pace 5:00 /km');
    expect(app.groups()[0]).toBe('December 2026, 1 activity, 10.00 km, Moving time –, Moving pace –');
    await app.touchChart(1);
    // In the month, and in the chart.
    expect([app.screen.getAllByText('December 2026', { includeHiddenElements: true }), app.screen.getAllByText('–')].map(({ length }) => length)).toEqual([2, 3]);
  });
});

describe('the switch between week and month', () => {
  const forget = (phone: Phone) => phone.db.execSync("DELETE FROM settings WHERE name = 'statistics_unit'");
  const units = (app: Awaited<ReturnType<typeof start>>) =>
    app.screen.getAllByRole('radio').map(({ props }) => [props.accessibilityLabel, props.accessibilityState.checked]);

  it('has week first, and starts with it on the page of a type, gear and a label', async () => {
    const gear: Gear = { id: 'g', kind: 'shoes', name: 'Fast', startKm: 0, isHidden: false, changedAt: 1 };
    const { phone } = phoneWith(RACES.map((run) => ({ ...run, gear })), (store) => store.saveGear(gear, 1));
    forget(phone);
    for (const [list, row] of [['distance', /^Road running, /], ['gear', /^Fast, /], ['labels', /^Race, /]] as const) {
      const app = await start(phone);
      await app.openList(list);
      await app.tap(row);
      expect(units(app)).toEqual([['Week', true], ['Month', false]]);
      expect(app.groups()[0]).toMatch(/^Week 51, /);
      expect(app.screen.getByTestId('totalsChart').props.accessibilityLabel).toBe(text.chart.altWeek);
      await closeApp();
    }
  });

  it('is in Dutch too, in the same order', () => {
    expect([nl.statistics.units.week, nl.statistics.units.month]).toEqual(['Week', 'Maand']);
  });

  it('is apart from the chart for a screen reader, and high enough to tap', async () => {
    const { app } = await openRaces();
    expect(app.screen.getByTestId('totalsChart').queryAll(({ props }) => props.accessibilityRole === 'radio')).toEqual([]);
    for (const { props } of app.screen.getAllByRole('radio')) expect(StyleSheet.flatten(props.style).minHeight).toBeGreaterThanOrEqual(48);
  });

  it('forgets the chosen point, also after going back to the first unit', async () => {
    const { app } = await openRaces();
    await app.touchChart(1);
    expect(app.screen.queryAllByText('December 2026', { includeHiddenElements: true })).toHaveLength(2);
    await app.choose('Week');
    await app.choose('Month');
    expect(app.screen.queryAllByText('December 2026', { includeHiddenElements: true })).toHaveLength(1);
    expect(app.screen.queryAllByText(text.chart.month, { includeHiddenElements: true })).toHaveLength(1);
  });

  it('is not there without activities in the period, and keeps the choice', async () => {
    const { app } = await openRaces([{ at: at(12, 31, 2025), km: 40, minutes: 90, labels: ['draf:race'] }]);
    await app.filter(text.period, text.spans.year);
    expect([app.sees(text.none), app.screen.queryAllByRole('radio')]).toEqual([true, []]);
    await app.filter(text.period, text.spans.all);
    expect(units(app)).toEqual([['Week', false], ['Month', true]]);
  });
});

describe('the chart', () => {
  const shown = (app: Awaited<ReturnType<typeof start>>, words: string) =>
    app.screen.queryAllByText(words, { includeHiddenElements: true }).length;

  it('shows the figures under the finger, and hides them again', async () => {
    const { app } = await openRaces();
    expect([shown(app, text.chart.month), shown(app, 'December 2026')]).toEqual([1, 1]);
    await app.touchChart(1);
    expect([shown(app, text.chart.month), shown(app, 'December 2026'), shown(app, '12.00 km'), shown(app, '1:04:00')]).toEqual([0, 2, 2, 2]);
    // A month without activities.
    await app.touchChart(0.83);
    expect([shown(app, 'November 2026'), shown(app, '0.00 km'), shown(app, '0:00')]).toEqual([1, 1, 1]);
    await app.touchChart(0);
    expect(shown(app, 'December 2025')).toBe(2);
    await app.touchChart(0);
    expect(shown(app, text.chart.month)).toBe(1);
  });

  it('draws the figures, each with its own scale', async () => {
    // 30 km in 1 hour, nothing in November, and 10 km in 2 hours.
    const { app } = await openRaces([{ at: at(12, 2), km: 30, minutes: 60, labels: ['draf:race'] }, { at: at(10, 2), km: 10, minutes: 120, labels: ['draf:race'] }]);
    const drawn = (type: string) => app.screen.getByTestId('totalsChart').queryAll((node) => String(node.type) === type).map(({ props }) => props);
    // 110 is 0, and 10 is the top: 30 km at the left and 2.25 hours at the right.
    expect(drawn('RNSVGPath').map(({ d }) => d as string)).toEqual(['M42.0 76.7 151.0 110.0 260.0 10.0', 'M42.0 21.1 151.0 110.0 260.0 65.6']);
    expect(drawn('RNSVGTSpan').map(({ content }) => content as string)).toEqual(['0', '0', '10', '0.75', '20', '1.5', '30', '2.25', 'Oct ’26', 'Nov ’26', 'Dec ’26']);
    expect(drawn('RNSVGCircle')).toHaveLength(6);
    await app.filter(text.period, text.spans.years5);
    expect(drawn('RNSVGCircle')).toHaveLength(0);
  });

  it('forgets the chosen month after another choice', async () => {
    const { app } = await openRaces();
    await app.touchChart(1);
    await app.filter(text.period, text.spans.year);
    expect(shown(app, text.chart.month)).toBe(1);
  });

  it('works for one month, and for five years of weeks', async () => {
    const { app } = await openRaces([RACES[0]!]);
    await app.touchChart(0.1);
    expect(shown(app, 'December 2026')).toBe(2);
    await app.choose('Week');
    expect(shown(app, text.chart.week)).toBe(1);
    await app.filter(text.period, text.spans.years5);
    await app.touchChart(0);
    expect(shown(app, 'Week 52, 2021')).toBe(1);
  });

  it('has a description for a screen reader', async () => {
    const { app } = await openRaces();
    expect(app.screen.getByTestId('totalsChart').props.accessibilityLabel).toBe(text.chart.altMonth);
  });
});

describe('the page of gear', () => {
  const bike = (store: Store, startKm = 800) => store.saveGear({ id: 'b', kind: 'mountainbike', name: 'Mud', startKm }, 1);
  function phoneWithBike() {
    const phone: Phone = jest.requireActual('../support/native').newPhone();
    const gear = bike(createSqlRunStore(phone.db));
    const store = createSqlRunStore(phone.db);
    store.setStatisticsUnit('month');
    ([['road', 5, 12], ['mountainbiking', 20, 11]] as const).forEach(([type, km, month]) => {
      store.createRun(newRun({ id: type, type, startedAt: at(month, 2), gear }));
      store.finish(type, at(month, 2) + 60_000, { elapsedMs: 60_000, distanceM: km * 1000, pointCount: 0 });
      store.saveAnalysis(type, { distanceM: km * 1000, movingS: 3600 });
    });
    return { phone, store };
  }
  const start800 = 'With starting distance of 800 km: 825.0 km';

  it('has the same parts, and the starting distance of all time', async () => {
    const { phone } = phoneWithBike();
    const app = await start(phone);
    await app.openList('gear');
    expect(app.rows()).toEqual(['Mud, Mountain bike, 825.0 km, 2 activities']);
    await app.tap(/^Mud, /);
    expect([app.total(), app.sees(start800)]).toEqual(['Total, 2 activities, 25.00 km, Moving time 2:00:00, Moving speed 12.5 km/h', true]);
    await app.filter(text.type, 'Road running');
    expect([app.total().includes(' 5.00 km'), app.sees(start800)]).toEqual([true, true]);
  });

  it('changes the gear and stays, and goes to the list after deleting it', async () => {
    const { phone, store } = phoneWithBike();
    const app = await start(phone);
    await app.openList('gear');
    await app.tap(/^Mud, /);
    await app.tap(text.edit);
    await app.fireEvent.changeText(app.screen.getByLabelText(en.gear.name), 'Clean');
    await app.fireEvent.changeText(app.screen.getByLabelText(en.gear.start), '');
    await app.tap(en.gear.save);
    expect([app.sees('Clean'), app.sees('Mud'), app.screen.queryByText(/starting distance/)]).toEqual([true, false, null]);
    await app.tap(text.edit);
    await app.tap(en.gear.delete);
    await app.tap(en.gear.delete);
    expect([app.sees(en.gear.empty), store.listGear(), store.listFinished().length]).toEqual([true, [], 2]);
    await app.back();
    expect(app.sees(text.labelsHint)).toBe(true);
  });

  it('goes to the list when the gear was deleted behind an activity', async () => {
    const { phone, store } = phoneWithBike();
    for (let i = 0; i <= 100; i++) store.appendFix('road', 0, { ...fixAt(0, i * 3), t: at(12, 2) + i * 1000 });
    phone.db.execSync("UPDATE runs SET point_count = 101 WHERE id = 'road'");
    const app = await start(phone);
    await app.openList('gear');
    await app.tap(/^Mud, /);
    await app.tap(/^December 2026, 1/);
    await app.openRow();
    await app.fireEvent.press(app.screen.getByRole('link', { name: en.route.settings }));
    await app.wait(0);
    store.deleteGear('b', 2);
    await app.back();
    await app.back();
    expect(app.sees(en.gear.empty)).toBe(true);
  });

  it('has a text without activities', async () => {
    const { phone } = phoneWith([], (store) => { bike(store); });
    const app = await start(phone);
    await app.openList('gear');
    await app.tap(/^Mud, /);
    expect([app.sees(text.noGear), app.sees('With starting distance of 800 km: 800.0 km'), app.chosen(text.period)]).toEqual([true, true, undefined]);
    expect(app.screen.queryByTestId('totalsChart')).toBeNull();
  });
});

it('is in Dutch too', async () => {
  const { phone } = phoneWith(RACES);
  phone.language = 'nl_NL';
  const app = await start(phone);
  await app.tap(nl.statistics.title);
  await app.tap(`${nl.labels.title}, ${nl.statistics.labelsHint}`);
  await app.tap(/^Wedstrijd, 57,0 km, 4 activiteiten/);
  expect(app.total()).toBe('Totaal, 4 activiteiten, 57,00 km, Beweegtijd 3:04:00, Snelheid 18,6 km/u');
  await app.choose('Week');
  expect(app.button(/^Week 1, 29 dec 2025 – 4 jan 2026, 1 activiteit/)).toBeTruthy();
});

it('has the distance in green in the total and the months, and the other figures in white', async () => {
  const { app } = await openRaces([RACES[0]!]);
  const RN: typeof ReactNative = require('react-native');
  const colorsOf = (words: string) => app.screen.getAllByText(words).map(({ props }) => RN.StyleSheet.flatten(props.style).color);
  expect([colorsOf('10.00 km'), colorsOf('50:00'), colorsOf('5:00')]).toEqual([[colors.limeText, colors.limeText], [colors.ink, colors.ink], [colors.ink, colors.ink]]);
});

it('makes all figures smaller together when one does not fit', async () => {
  const { app } = await openRaces([{ at: at(12, 2), km: 12_345.67, minutes: 60 * 600, labels: ['draf:race'] }]);
  const size = (words: string) => (require('react-native') as typeof ReactNative).StyleSheet.flatten(app.screen.getAllByText(words, { includeHiddenElements: true })[0]!.props.style).fontSize;
  const RN: typeof ReactNative = require('react-native');
  const wide = size('12,345.67 km');
  await app.report(() => RN.Dimensions.set({ window: { width: 320, height: 640, scale: 2, fontScale: 1.3 }, screen: { width: 320, height: 640, scale: 2, fontScale: 1.3 } }));
  const small = size('12,345.67 km');
  expect(small).toBeLessThan(wide!);
  expect(size('600:00:00')).toBe(small);
});
