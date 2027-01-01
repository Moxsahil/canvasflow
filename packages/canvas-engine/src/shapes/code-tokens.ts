/** The languages a code block can be coloured as, and the name its tab carries. */
export const CODE_LANGUAGES = {
  javascript: { name: 'JavaScript', file: 'code.js' },
  typescript: { name: 'TypeScript', file: 'code.ts' },
  python: { name: 'Python', file: 'code.py' },
  java: { name: 'Java', file: 'Main.java' },
  cpp: { name: 'C++', file: 'main.cpp' },
  csharp: { name: 'C#', file: 'Program.cs' },
  go: { name: 'Go', file: 'main.go' },
  rust: { name: 'Rust', file: 'main.rs' },
  sql: { name: 'SQL', file: 'query.sql' },
  html: { name: 'HTML', file: 'index.html' },
  css: { name: 'CSS', file: 'style.css' },
  json: { name: 'JSON', file: 'data.json' },
  bash: { name: 'Bash', file: 'script.sh' },
  text: { name: 'Plain text', file: 'notes.txt' },
} as const;

export type CodeLanguage = keyof typeof CODE_LANGUAGES;

export function isCodeLanguage(value: unknown): value is CodeLanguage {
  return typeof value === 'string' && Object.hasOwn(CODE_LANGUAGES, value);
}

/** What a run of code is, which decides its colour. */
const COLORS = {
  plain: '#d4d4d4',
  comment: '#6a9955',
  string: '#ce9178',
  number: '#b5cea8',
  /** Words that steer: if, return, import. */
  control: '#c586c0',
  /** Words that name or are values: const, class, true. */
  word: '#569cd6',
  call: '#dcdcaa',
  type: '#4ec9b0',
  name: '#9cdcfe',
  selector: '#d7ba7d',
  tag: '#808080',
} as const;
/** Brackets take turns by how deep they are. */
const BRACKETS = ['#ffd700', '#da70d6', '#179fff'];

/** What each of those is on a light page, where the pale ones could not be read. */
const ON_LIGHT: Readonly<Record<string, string>> = {
  [COLORS.plain]: '#3b3b3b',
  [COLORS.comment]: '#008000',
  [COLORS.string]: '#a31515',
  [COLORS.number]: '#098658',
  [COLORS.control]: '#af00db',
  [COLORS.word]: '#0000ff',
  [COLORS.call]: '#795e26',
  [COLORS.type]: '#267f99',
  [COLORS.name]: '#001080',
  [COLORS.selector]: '#800000',
  [COLORS.tag]: '#6b6b6b',
  '#ffd700': '#0431fa',
  '#da70d6': '#267a26',
  '#179fff': '#7b3814',
};

/** A token's colour for the board it is drawn on; tokens carry the dark page's. */
export function codeInk(color: string, darkMode: boolean): string {
  return darkMode ? color : (ON_LIGHT[color] ?? color);
}

/** A run of one line in one colour. */
export interface CodeToken {
  readonly text: string;
  /** Characters into its line. */
  readonly start: number;
  readonly color: string;
}

interface Grammar {
  readonly control: ReadonlySet<string>;
  readonly words: ReadonlySet<string>;
  readonly lineComment?: string;
  readonly blockComment?: readonly [string, string];
  /** What opens a string that ends with the same, over as many lines as it takes. */
  readonly longQuotes: readonly string[];
  readonly quotes: string;
  readonly ignoreCase?: boolean;
}

const set = (words: string): ReadonlySet<string> => new Set(words.split(' '));
const C_COMMENTS = { lineComment: '//', blockComment: ['/*', '*/'] as const };

const JS_CONTROL =
  'return if else for while do of in switch case break continue try catch finally throw await yield import export from default as';
const JS_WORDS =
  'const let var function class extends new this super async typeof instanceof void delete static get set true false null undefined';

const GRAMMARS: Partial<Record<CodeLanguage, Grammar>> = {
  javascript: {
    ...C_COMMENTS,
    control: set(JS_CONTROL),
    words: set(JS_WORDS),
    longQuotes: ['`'],
    quotes: `"'`,
  },
  typescript: {
    ...C_COMMENTS,
    control: set(JS_CONTROL),
    words: set(
      `${JS_WORDS} interface type enum implements readonly public private protected abstract declare namespace keyof infer satisfies string number boolean unknown never any`,
    ),
    longQuotes: ['`'],
    quotes: `"'`,
  },
  python: {
    lineComment: '#',
    control: set(
      'return if elif else for while in import from as with try except finally raise break continue pass yield await match case del assert',
    ),
    words: set(
      'def class lambda and or not is None True False global nonlocal async self int str float bool list dict tuple',
    ),
    longQuotes: ['"""', "'''"],
    quotes: `"'`,
  },
  java: {
    ...C_COMMENTS,
    control: set(
      'return if else for while do switch case break continue try catch finally throw import package default',
    ),
    words: set(
      'public private protected static final class interface enum extends implements new this super void int long double float boolean char byte short abstract throws true false null var record',
    ),
    longQuotes: ['"""'],
    quotes: `"'`,
  },
  cpp: {
    ...C_COMMENTS,
    control: set(
      'return if else for while do switch case break continue try catch throw default using goto',
    ),
    words: set(
      'include define const constexpr static class struct enum union namespace template typename public private protected virtual override new delete this void int long double float bool char short unsigned signed auto true false nullptr',
    ),
    longQuotes: [],
    quotes: `"'`,
  },
  csharp: {
    ...C_COMMENTS,
    control: set(
      'return if else for foreach in while do switch case break continue try catch finally throw default yield await using',
    ),
    words: set(
      'public private protected internal static readonly const class struct interface enum record namespace new this base void int long double float decimal bool char string object var async override virtual abstract sealed get set true false null',
    ),
    longQuotes: ['"""'],
    quotes: `"'`,
  },
  go: {
    ...C_COMMENTS,
    control: set(
      'return if else for range switch case break continue default go defer select import package fallthrough',
    ),
    words: set(
      'func var const type struct interface map chan string int int64 float64 bool byte rune error true false nil',
    ),
    longQuotes: ['`'],
    quotes: `"'`,
  },
  rust: {
    ...C_COMMENTS,
    control: set('return if else for while loop in match break continue use mod as await'),
    words: set(
      'fn let mut const static struct enum impl trait pub self Self super crate where move ref dyn async unsafe true false i32 i64 u8 u32 u64 usize f64 bool str',
    ),
    longQuotes: [],
    // Not the single quote, which more often marks a lifetime here.
    quotes: '"',
  },
  sql: {
    lineComment: '--',
    blockComment: ['/*', '*/'],
    ignoreCase: true,
    control: set(''),
    words: set(
      'select from where insert into values update set delete create alter drop table view index primary key foreign references join left right inner outer full on as and or not null is in like between exists group by order having limit offset distinct union all case when then else end asc desc default unique with returning true false',
    ),
    longQuotes: [],
    quotes: `'"`,
  },
  css: {
    blockComment: ['/*', '*/'],
    control: set(''),
    words: set(''),
    longQuotes: [],
    quotes: `"'`,
  },
  json: { control: set(''), words: set('true false null'), longQuotes: [], quotes: '"' },
  bash: {
    lineComment: '#',
    control: set('if then else elif fi for while until do done case esac in return exit break'),
    words: set('function local export readonly declare echo cd source set unset true false'),
    longQuotes: [],
    quotes: `"'`,
  },
};

const NUMBER = /\d[\w.]*/y;
const WORD = /[\p{L}_$][\p{L}\p{N}_$]*/uy;
const CSS_WORD = /[@#.]?-?[\p{L}_][\p{L}\p{N}_-]*/uy;
const CSS_NUMBER = /#[\da-fA-F]{3,8}\b|-?\d[\d.]*[a-z%]*/y;
const SPACE = /\s+/y;

function matchAt(rule: RegExp, code: string, at: number): string | null {
  rule.lastIndex = at;
  return rule.exec(code)?.[0] ?? null;
}

/** Where a string opened at `at` ends: past its closing quote, or at the line's end. */
function stringEnd(code: string, at: number): number {
  const quote = code[at];
  for (let i = at + 1; i < code.length; i++) {
    if (code[i] === '\\') i++;
    else if (code[i] === quote) return i + 1;
    else if (code[i] === '\n') return i;
  }
  return code.length;
}

/** Past the next `closing`, or the end of the code when it is never closed. */
function endOf(code: string, closing: string, from: number): number {
  const at = code.indexOf(closing, from);
  return at === -1 ? code.length : at + closing.length;
}

type Emit = (length: number, color: string) => void;

/**
 * The code cut into coloured runs. A reading of the letters, not of the
 * program: close enough to tell strings from names at a glance, and never
 * wrong about what the letters are.
 */
function scan(code: string, language: CodeLanguage, emit: Emit): void {
  if (language === 'html') {
    scanHtml(code, emit);
    return;
  }
  const grammar = GRAMMARS[language];
  if (!grammar) {
    emit(code.length, COLORS.plain);
    return;
  }
  const css = language === 'css';
  let depth = 0;
  // In CSS, whether what comes next is a declaration's value.
  let value = false;
  let at = 0;
  const take = (length: number, color: string) => {
    emit(length, color);
    at += length;
  };
  while (at < code.length) {
    const character = code[at]!;
    const space = matchAt(SPACE, code, at);
    if (space) {
      take(space.length, COLORS.plain);
      continue;
    }
    if (grammar.blockComment && code.startsWith(grammar.blockComment[0], at)) {
      take(endOf(code, grammar.blockComment[1], at + 2) - at, COLORS.comment);
      continue;
    }
    if (grammar.lineComment && code.startsWith(grammar.lineComment, at)) {
      const end = code.indexOf('\n', at);
      take((end === -1 ? code.length : end) - at, COLORS.comment);
      continue;
    }
    const long = grammar.longQuotes.find((quote) => code.startsWith(quote, at));
    if (long) {
      take(endOf(code, long, at + long.length) - at, COLORS.string);
      continue;
    }
    if (grammar.quotes.includes(character)) {
      const end = stringEnd(code, at);
      const key = language === 'json' && /^\s*:/.test(code.slice(end, end + 40));
      take(end - at, key ? COLORS.name : COLORS.string);
      continue;
    }
    if ('([{'.includes(character)) {
      take(1, BRACKETS[depth++ % BRACKETS.length]!);
      value = false;
      continue;
    }
    if (')]}'.includes(character)) {
      depth = Math.max(0, depth - 1);
      take(1, BRACKETS[depth % BRACKETS.length]!);
      value = false;
      continue;
    }
    if (css) {
      if (character === ':' && depth > 0) value = true;
      if (character === ';') value = false;
      const number = depth > 0 && value ? matchAt(CSS_NUMBER, code, at) : null;
      const word = number ?? matchAt(CSS_WORD, code, at);
      if (word) {
        const color = number
          ? COLORS.number
          : word.startsWith('@')
            ? COLORS.control
            : value
              ? COLORS.string
              : depth === 0 || /^[.#]/.test(word)
                ? COLORS.selector
                : COLORS.name;
        take(word.length, color);
      } else take(1, COLORS.plain);
      continue;
    }
    const number = matchAt(NUMBER, code, at);
    if (number) {
      take(number.length, COLORS.number);
      continue;
    }
    const word = matchAt(WORD, code, at);
    if (word) {
      const known = grammar.ignoreCase ? word.toLowerCase() : word;
      const color = grammar.control.has(known)
        ? COLORS.control
        : grammar.words.has(known)
          ? COLORS.word
          : code[at + word.length] === '('
            ? COLORS.call
            : /^\p{Lu}/u.test(word)
              ? COLORS.type
              : COLORS.name;
      take(word.length, color);
      continue;
    }
    take(code.codePointAt(at)! > 0xffff ? 2 : 1, COLORS.plain);
  }
}

const TAG_NAME = /[\p{L}\d:!-]+/uy;

function scanHtml(code: string, emit: Emit): void {
  let at = 0;
  let inTag = false;
  let named = false;
  const take = (length: number, color: string) => {
    emit(length, color);
    at += length;
  };
  while (at < code.length) {
    if (code.startsWith('<!--', at)) {
      take(endOf(code, '-->', at + 4) - at, COLORS.comment);
    } else if (!inTag) {
      if (/^<[/!\p{L}]/u.test(code.slice(at, at + 3))) {
        take(code[at + 1] === '/' ? 2 : 1, COLORS.tag);
        inTag = true;
        named = false;
      } else {
        const next = code.indexOf('<', at + 1);
        take((next === -1 ? code.length : next) - at, COLORS.plain);
      }
    } else if (code[at] === '>') {
      take(1, COLORS.tag);
      inTag = false;
    } else if (code[at] === '"' || code[at] === "'") {
      // A value may run over lines, up to its own closing quote.
      take(endOf(code, code[at]!, at + 1) - at, COLORS.string);
    } else {
      const word = matchAt(TAG_NAME, code, at);
      if (word) {
        take(word.length, named ? COLORS.name : COLORS.word);
        named = true;
      } else take(1, /\s/.test(code[at]!) ? COLORS.plain : COLORS.tag);
    }
  }
}

/** The last few codes coloured: a block is drawn many times between edits. */
const cache = new Map<string, readonly (readonly CodeToken[])[]>();
const CACHED = 64;

/** Each line of `code` as the coloured runs it is drawn in, spaces left out. */
export function codeTokens(
  code: string,
  language: CodeLanguage,
): readonly (readonly CodeToken[])[] {
  const key = `${language}\n${code}`;
  const known = cache.get(key);
  if (known) return known;

  const lines: CodeToken[][] = [[]];
  let at = 0;
  let column = 0;
  scan(code, language, (length, color) => {
    code
      .slice(at, at + length)
      .split('\n')
      .forEach((text, i) => {
        if (i > 0) {
          lines.push([]);
          column = 0;
        }
        const line = lines[lines.length - 1]!;
        const last = line[line.length - 1];
        // Runs side by side in one colour are one run.
        if (last && last.color === color && last.start + last.text.length === column) {
          line[line.length - 1] = { ...last, text: last.text + text };
        } else if (text.trim() !== '') {
          line.push({ text, start: column, color });
        }
        column += text.length;
      });
    at += length;
  });

  if (cache.size >= CACHED) cache.delete(cache.keys().next().value!);
  cache.set(key, lines);
  return lines;
}
