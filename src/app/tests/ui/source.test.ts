import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import en from '../../src/locales/en.json';
import nl from '../../src/locales/nl.json';
import * as tokens from '../../src/ui/tokens';

const src = join(__dirname, '../../src');

describe('tokens', () => {
  const css = readFileSync(join(__dirname, '../../../web/src/tokens.css'), 'utf8');
  const declarations = (selector: RegExp) => {
    const block = selector.exec(css)?.[1];
    if (!block) throw new Error('tokens.css has changed shape');
    return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!]));
  };
  const dark = declarations(/\[data-theme="dark"\]\s*\{([^}]*)\}/);
  const common = declarations(/\n:root \{([^}]*)\}/);
  const camel = (name: string) => name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());

  it('has exactly the dark colours of the web app', () => {
    const resolve = (value: string): string => {
      const name = /^var\(--([\w-]+)\)$/.exec(value)?.[1];
      return name ? resolve(dark[name]!) : value;
    };
    expect(Object.keys(dark).length).toBeGreaterThan(10);
    expect(tokens.colors).toEqual(
      Object.fromEntries(Object.entries(dark).map(([name, value]) => [camel(name), resolve(value)])));
  });

  it('has the same spacing, slant and fonts', () => {
    expect(tokens.space).toEqual(Object.fromEntries(
      Object.entries(common).filter(([n]) => n.startsWith('space-')).map(([n, v]) => [n.slice(6), parseInt(v, 10)])));
    expect(tokens.skew).toEqual({ display: common['skew-display'], bar: common['skew-bar'] });
    expect(common['font-display']).toContain(`"${tokens.fonts.display}"`);
    expect(common['font-sans']).toContain(`"${tokens.fonts.sans}"`);
  });
});

it('never writes to the log: it could hold a password or a location', () => {
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
  expect(files.filter((f) => /\bconsole\./.test(readFileSync(join(src, f), 'utf8')))).toEqual([]);
});

it('calls the native Autofill module by the names that it has', () => {
  // Without a match the app goes on without it, so nothing else would show a mistake.
  const read = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8');
  const kotlin = read('modules/autofill/android/src/main/java/run/draf/autofill/AutofillModule.kt');
  const typescript = read('src/platform/autofill.ts');
  const name = /requireOptionalNativeModule<.*>\('(\w+)'\)/.exec(typescript)?.[1];
  expect(/Name\("(\w+)"\)/.exec(kotlin)?.[1]).toBe(name);
  expect([...kotlin.matchAll(/Function\("(\w+)"\)/g)].map((m) => m[1])).toEqual([...typescript.matchAll(/attempt\('(\w+)'\)/g)].map((m) => m[1]));
  for (const action of ['commit', 'cancel']) {
    expect(kotlin.replace(/\s+/g, ' ')).toContain(`Function("${action}") { manage { it.${action}() } }`);
  }
  const { modules } = JSON.parse(read('modules/autofill/expo-module.config.json')).android;
  expect(modules).toEqual([`${/^package (.*)$/m.exec(kotlin)?.[1]}.${/^class (\w+)/m.exec(kotlin)?.[1]}`]);
});

it('calls the native module for gzip by the names that it has', () => {
  const read = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8');
  const kotlin = read('modules/gzip/android/src/main/java/run/draf/gzip/GzipModule.kt');
  const typescript = read('src/platform/gzip.ts');
  expect(/Name\("(\w+)"\)/.exec(kotlin)?.[1]).toBe(/requireOptionalNativeModule<.*>\('(\w+)'\)/.exec(typescript)?.[1]);
  expect([...kotlin.matchAll(/Function\("(\w+)"\) \{ (.*) ->/g)].map(([, name, input]) => [name, input])).toEqual([['unpack', 'source: String, target: String, maxBytes: Double']]);
  expect(typescript).toContain('native.unpack(source.uri, target.uri, maxBytes)');
  const { modules } = JSON.parse(read('modules/gzip/expo-module.config.json')).android;
  expect(modules).toEqual([`${/^package (.*)$/m.exec(kotlin)?.[1]}.${/^class (\w+)/m.exec(kotlin)?.[1]}`]);
});

it('marks no other field for a password manager', () => {
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx$/.test(f));
  expect(files.filter((f) => readFileSync(join(src, f), 'utf8').includes('importantForAutofill="yes"'))).toEqual([join('ui', 'PasswordFields.tsx')]);
  const inputs = files.filter((f) => /<TextInput\b/.test(readFileSync(join(src, f), 'utf8')));
  expect(inputs).toEqual([join('ui', 'Input.tsx')]);
  expect(readFileSync(join(src, 'ui/Input.tsx'), 'utf8')).toContain('autoComplete="off" importantForAutofill="no"');
});

describe('interface text', () => {
  const flatten = (o: object, prefix = ''): [string, string][] => Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'string' ? [[prefix + k, v] as [string, string]] : flatten(v, `${prefix}${k}.`));

  it('calls nothing a run, in both languages', () => {
    const wrong = [en, nl].flatMap((texts) => flatten(texts))
      .filter(([, text]) => /\bruns?\b|\brunners?\b|(?<!deve)loper/i.test(text.replaceAll('draf.run', '')));
    expect(wrong).toEqual([]);
  });

  it('names the Draf developers instead of "we", in both languages', () => {
    const wrong = [en, nl].flatMap((texts) => flatten(texts)).filter(([, text]) => /\b(we|us|our|ours|wij|ons|onze)\b/i.test(text));
    expect(wrong).toEqual([]);
  });

  it('has the agreed English copy', () => {
    expect(Object.fromEntries(flatten(en))).toMatchObject({
      'record.start': 'Go', 'record.pause': 'Pause', 'record.resume': 'Resume', 'record.stop': 'Stop',
      'record.time': 'Time', 'record.distance': 'Distance', 'list.title': 'Activities', 'backup.title': 'Export', 'settings.title': 'Settings',
      'activity.movingTime': 'Moving time', 'activity.movingPace': 'Moving pace',
      'activity.totalTime': 'Total time', 'activity.averagePace': 'Average pace',
      'activity.gain': 'Elevation gain', 'activity.loss': 'Elevation loss',
      'activity.noPointsText': 'This activity has no GPS points, so there are no statistics and no route.',
      'activity.failed': 'The statistics could not be calculated. Your activity is saved.',
      'activity.download': 'Download GPX',
      'deleteActivity.open': 'Delete activity', 'deleteActivity.title': 'Delete activity?',
      'deleteActivity.notBackedUp': 'This activity is not in an export. If you delete it, it is gone for good.',
      'deleteActivity.backedUp': 'This activity is deleted from your phone. You can only get it back by restoring an export that contains it.',
      'deleteActivity.confirm': 'Delete activity', 'deleteActivity.cancel': 'Cancel',
      'deleteActivity.done': 'Activity deleted', 'deleteActivity.failed': 'Deleting does not work. Try again.',
      'route.show': 'Show map', 'route.once': 'Show once', 'route.settings': 'Map settings', 'record.mapOff': 'The map is off',
      'edit.title': 'Edit activity', 'share.open': 'Share as an image', 'share.send': 'Share', 'route.retry': 'Try again',
      'image.title': 'Image', 'share.what': 'What you share',
      'image.slogan': 'Recorded with Draf: the privacy-first activity tracker',
      'images.notInCloud': 'Images are not in your encrypted cloud backup. Make an export to keep them.',
      'route.privacy': 'The map comes from OpenStreetMap. OpenStreetMap can then see your IP address and which area you view.',
      'route.failed': 'The map could not be loaded. Check your internet connection. Your route is still shown.',
      'route.attribution': '© OpenStreetMap contributors',
      'charts.paceHint': 'Higher is faster. Outliers are not shown.', 'charts.elevation': 'Elevation (m)',
      'splits.title': 'Splits', 'splits.climb': 'Climb',
    });
  });

  it('has the agreed names for time and pace in Dutch', () => {
    const { movingTime, movingPace, totalTime, averagePace } = nl.activity;
    expect([movingTime, movingPace, totalTime, averagePace]).toEqual(['Beweegtijd', 'Beweegtempo', 'Totale tijd', 'Gemiddeld tempo']);
  });

  it('is the same in both languages: keys and values to fill in', () => {
    const shape = (texts: object) => flatten(texts)
      .map(([key, text]) => [key, ...(text.match(/{{\w+}}/g) ?? []).sort()].join(' ')).sort();
    expect(shape(nl)).toEqual(shape(en));
  });

  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));

  it('is never written in the code', () => {
    const copy = new Set([...flatten(en), ...flatten(nl)].map(([, text]) => text));
    const props = /^(title|label|text|placeholder|dialogTitle|accessibility(Label|Hint|Value)|notification(Title|Body))$/;
    const found: string[] = [];
    for (const file of files) {
      const source = ts.createSourceFile(file, readFileSync(join(src, file), 'utf8'), ts.ScriptTarget.Latest, true,
        file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const visit = (node: ts.Node) => {
        const report = (text: string) => found.push(`${file.replaceAll('\\', '/')}: ${text.trim()}`);
        if (ts.isJsxText(node) && /\p{L}/u.test(node.text)) report(node.text);
        // Text from the translations anywhere, or any words in a place that the user sees or hears.
        if (ts.isStringLiteralLike(node) && !ts.isImportDeclaration(node.parent)) {
          const inBraces = ts.isJsxExpression(node.parent);
          const owner = inBraces ? node.parent.parent : node.parent;
          const name = ts.isJsxAttribute(owner) || ts.isPropertyAssignment(owner) ? owner.name.getText(source) : '';
          const shown = props.test(name) || (inBraces && !ts.isJsxAttribute(owner));
          if (copy.has(node.text) || (shown && /\p{L}/u.test(node.text))) report(node.text);
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(files.length).toBeGreaterThan(10);
    // Equal by chance: the word in the names of a bootcamp, and names in the files of Strava.
    expect(found.sort()).toEqual([
      'core/activityType.ts: Bootcamp', 'core/strava/activities.ts: Afstand', 'core/strava/activities.ts: Fiets', 'core/strava/route.ts: Time',
    ]);
  });

  it('uses only keys that exist', () => {
    const keys = new Set(flatten(en).map(([key]) => key));
    const used = files.flatMap((f) => [...readFileSync(join(src, f), 'utf8').matchAll(/\bt\('([\w.]+)'/g)].map((m) => m[1]!));
    expect(used.length).toBeGreaterThan(20);
    expect(used.filter((key) => !keys.has(key))).toEqual([]);
  });
});
