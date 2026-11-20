// Dev tool: converts the <main> of a design prototype (design/prototype/*.dc.html) into JSX.
// The output is a starting point that is then wired to real data by hand.
//
//   node scripts/dc-to-jsx.mjs design/prototype/Settings.dc.html > out.tsx
//
// Template syntax handled: {{expr}}, <sc-for list as>, <sc-if value>. Values from the
// prototype's renderVals() are read from `v`; loop variables keep their own names.
import { readFileSync } from 'node:fs';

const VOID_TAGS = new Set(['input', 'br', 'img', 'hr', 'meta', 'link']);
const KEEP_KEBAB = /^(aria-|data-)/;
const RENAMES = { class: 'className', for: 'htmlFor', tabindex: 'tabIndex', maxlength: 'maxLength' };
const NUMERIC_ATTRS = new Set(['rows', 'cols', 'tabIndex', 'maxLength', 'colSpan', 'rowSpan']);

const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/dc-to-jsx.mjs <prototype.dc.html>');
  process.exit(1);
}
const html = readFileSync(file, 'utf8');
const mainMatch = html.match(/<main[\s\S]*<\/main>/);
if (!mainMatch) throw new Error('no <main> element found');

const scope = [];
const expr = (source) => {
  const text = source.trim();
  if (text === 'true' || text === 'false' || /^\d+$/.test(text)) return text;
  const root = text.split(/[.[(]/)[0];
  return scope.includes(root) ? text : `v.${text}`;
};
const PURE = /^\{\{([^}]+)\}\}$/;

function attrName(name) {
  if (RENAMES[name]) return RENAMES[name];
  if (KEEP_KEBAB.test(name)) return name;
  return name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

function attrValue(name, value) {
  const pure = value.match(PURE);
  if (name === 'style')
    return `{css(${pure ? expr(pure[1]) : JSON.stringify(value.replace(/\s+/g, ' ').trim())})}`;
  if (pure) return `{${expr(pure[1])}}`;
  if (value.includes('{{')) {
    const template = value
      .replace(/`/g, '\\`')
      .replace(/\{\{([^}]+)\}\}/g, (_, inner) => '${' + expr(inner) + '}');
    return '{`' + template + '`}';
  }
  if (NUMERIC_ATTRS.has(name)) return `{${value}}`;
  return JSON.stringify(value);
}

function attrs(source) {
  const out = [];
  for (const match of source.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) {
    const [, rawName, value] = match;
    if (rawName.startsWith('hint-')) continue;
    const name = attrName(rawName);
    out.push(value === undefined ? name : `${name}=${attrValue(name, value)}`);
  }
  return out.length ? ' ' + out.join(' ') : '';
}

function text(source) {
  if (!source.trim()) return source.includes('\n') ? '\n' : source;
  return source
    .split(/(\{\{[^}]+\}\})/)
    .map((part) => {
      const pure = part.match(PURE);
      if (pure) return `{${expr(pure[1])}}`;
      return part.replace(/[{}>]/g, (char) => `{'${char}'}`);
    })
    .join('');
}

let out = '';
let loopIndex = 0;
const TOKEN = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g;
for (const token of mainMatch[0].matchAll(TOKEN)) {
  const [, closing, tag, attrSource, selfClosing, textNode] = token;
  if (textNode !== undefined) {
    out += text(textNode);
    continue;
  }
  if (tag === 'sc-for') {
    if (closing) {
      scope.pop();
      out += '</Fragment>))}';
    } else {
      const list = attrSource.match(/list="\{\{([^}]+)\}\}"/)[1];
      const as = attrSource.match(/as="([^"]+)"/)[1];
      const index = `i${loopIndex++}`;
      out += `{${expr(list)}.map((${as}, ${index}) => (<Fragment key={${index}}>`;
      scope.push(as);
    }
    continue;
  }
  if (tag === 'sc-if') {
    if (closing) out += '</>)}';
    else out += `{${expr(attrSource.match(/value="\{\{([^}]+)\}\}"/)[1])} && (<>`;
    continue;
  }
  if (closing) out += `</${tag}>`;
  else out += `<${tag}${attrs(attrSource)}${selfClosing || VOID_TAGS.has(tag) ? ' /' : ''}>`;
}

process.stdout.write(out + '\n');
