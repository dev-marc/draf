import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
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

describe('interface text', () => {
  const flatten = (o: object, prefix = ''): [string, string][] => Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'string' ? [[prefix + k, v] as [string, string]] : flatten(v, `${prefix}${k}.`));

  it('has the agreed Dutch copy', () => {
    expect(Object.fromEntries(flatten(nl))).toMatchObject({
      'record.start': 'Start', 'record.pause': 'Pauze', 'record.resume': 'Verder', 'record.stop': 'Stop',
      'record.stopHint': 'Houd 3 seconden vast om te stoppen', 'record.paused': 'Gepauzeerd',
      'record.time': 'Tijd', 'record.distance': 'Afstand',
      'record.interrupted': 'Je opname is onderbroken om {{time}}. Alles tot dat moment is bewaard.',
      'record.batteryHint': 'Zet het batterijgebruik van Draf op Onbeperkt om dit te voorkomen.',
      'record.saveFailed': 'Opslaan lukt niet. Controleer je opslagruimte.',
      'record.startFailed': 'Opnemen lukt niet. Probeer het opnieuw.',
      'stopDialog.title': 'Activiteit stoppen?', 'stopDialog.confirm': 'Stoppen', 'stopDialog.cancel': 'Annuleren',
      'gps.searching': 'Zoeken naar GPS…', 'gps.ok': 'GPS goed', 'gps.weak': 'GPS zwak',
      'permission.location': 'Draf heeft je precieze locatie nodig om je run op te nemen.',
      'permission.notifications': 'Zonder meldingen zie je niet dat de opname loopt.',
      'permission.settings': 'Instellingen openen',
      'list.title': 'Activiteiten', 'list.empty': 'Nog geen activiteiten.', 'list.download': 'GPX downloaden',
      'list.downloadLabel': 'GPX downloaden van {{date}}', 'list.noPoints': 'Geen GPS-punten',
      'list.shareFailed': 'Delen lukt niet. Probeer het opnieuw.',
      'notification.recording': 'Opname loopt', 'notification.paused': 'Gepauzeerd',
    });
  });

  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));

  it('is never written in the code', () => {
    const copy = new Set(flatten(nl).map(([, text]) => text));
    const props = /^(title|label|text|placeholder|dialogTitle|accessibility(Label|Hint|Value)|notification(Title|Body))$/;
    const found: string[] = [];
    for (const file of files) {
      const source = ts.createSourceFile(file, readFileSync(join(src, file), 'utf8'), ts.ScriptTarget.Latest, true,
        file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const visit = (node: ts.Node) => {
        const report = (text: string) => found.push(`${file}: ${text.trim()}`);
        if (ts.isJsxText(node) && /\p{L}/u.test(node.text)) report(node.text);
        // Text from nl.json anywhere, or any words in a place that the user sees or hears.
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
    expect(found).toEqual([]);
  });

  it('uses only keys that exist', () => {
    const keys = new Set(flatten(nl).map(([key]) => key));
    const used = files.flatMap((f) => [...readFileSync(join(src, f), 'utf8').matchAll(/\bt\('([\w.]+)'/g)].map((m) => m[1]!));
    expect(used.length).toBeGreaterThan(20);
    expect(used.filter((key) => !keys.has(key))).toEqual([]);
  });
});
