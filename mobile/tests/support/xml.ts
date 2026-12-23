export type XmlNode = { name: string; attrs: Record<string, string>; children: XmlNode[]; text: string };

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(raw: string): string {
  if (/[<>]/.test(raw)) throw new Error(`unescaped < or > in "${raw}"`);
  return raw.replace(/&([^;&]*);?/g, (all, body: string) => {
    if (!all.endsWith(';')) throw new Error(`bare & in "${raw}"`);
    if (body.startsWith('#x')) return String.fromCodePoint(parseInt(body.slice(2), 16));
    if (body.startsWith('#')) return String.fromCodePoint(parseInt(body.slice(1), 10));
    const char = NAMED[body];
    if (!char) throw new Error(`unknown entity &${body};`);
    return char;
  });
}

/** Small strict parser for the XML subset GPX files use. Throws when the text is not well formed. */
export function parseXml(source: string): XmlNode {
  const forbidden = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u.exec(source);
  if (forbidden) throw new Error(`character U+${forbidden[0].codePointAt(0)!.toString(16)} is not allowed in XML 1.0`);

  const text = source.replace(/^<\?xml [^>]*\?>/, '');
  const root: XmlNode = { name: '#root', attrs: {}, children: [], text: '' };
  const stack = [root];
  let position = 0;
  for (const match of text.matchAll(/<(\/?)([\w:]+)((?:\s+[\w:]+="[^"<]*")*)\s*(\/?)>/g)) {
    const top = stack[stack.length - 1]!;
    top.text += decode(text.slice(position, match.index));
    position = match.index + match[0].length;
    const [, close, name, attrText, selfClosing] = match as unknown as string[];
    if (close) {
      if (top.name !== name) throw new Error(`</${name}> closes <${top.name}>`);
      stack.pop();
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const a of attrText!.matchAll(/([\w:]+)="([^"]*)"/g)) attrs[a[1]!] = decode(a[2]!);
    const node: XmlNode = { name: name!, attrs, children: [], text: '' };
    top.children.push(node);
    if (!selfClosing) stack.push(node);
  }
  root.text += decode(text.slice(position));
  if (stack.length !== 1) throw new Error(`<${stack[stack.length - 1]!.name}> is not closed`);
  if (root.children.length !== 1 || root.text.trim()) throw new Error('expected exactly one root element');
  return stripLayout(root.children[0]!);
}

/** Indentation between elements carries no meaning. */
function stripLayout(node: XmlNode): XmlNode {
  if (node.children.length && !node.text.trim()) node.text = '';
  node.children.forEach(stripLayout);
  return node;
}

export const childrenOf = (node: XmlNode, name: string) => node.children.filter((c) => c.name === name);
export const child = (node: XmlNode, name: string): XmlNode => {
  const found = childrenOf(node, name);
  if (found.length !== 1) throw new Error(`expected one <${name}> in <${node.name}>, found ${found.length}`);
  return found[0]!;
};
