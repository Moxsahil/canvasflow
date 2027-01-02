/* global self, performance */
// Comes first in the worker a code block is run in, above the code itself, and
// is read as text rather than imported. It sends what the code prints to the
// frame around the worker, says when the code has finished, and is the same
// for every run.
(function () {
  const scope = self;
  const post = scope.postMessage.bind(scope);
  const later = scope.setTimeout.bind(scope);
  const MAX_LINES = 500;
  const MAX_TEXT = 10000;
  const MAX_ITEMS = 100;
  const MAX_DEPTH = 4;
  const WIDE = 72;

  // ---- Writing a value out ----

  const quoted = (text) =>
    "'" + text.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'";

  const wrapped = (name, open, parts, close) => {
    const head = name ? name + ' ' : '';
    if (parts.length === 0) return head + open + close;
    const line = head + open + ' ' + parts.join(', ') + ' ' + close;
    if (line.length <= WIDE && !line.includes('\n')) return line;
    const inner = parts.map((part) => '  ' + part.replace(/\n/g, '\n  ')).join(',\n');
    return head + open + '\n' + inner + '\n' + close;
  };

  const errorText = (error) => {
    const name = String(error.name || 'Error');
    return error.message ? name + ': ' + error.message : name;
  };

  const write = (value, above) => {
    if (typeof value === 'string') return above.length === 0 ? value : quoted(value);
    if (typeof value === 'bigint') return value + 'n';
    if (typeof value === 'function') {
      const kind = /^class\b/.test(Function.prototype.toString.call(value)) ? 'class' : 'Function';
      return '[' + kind + (value.name ? ': ' + value.name : '') + ']';
    }
    if (typeof value !== 'object' || value === null) return String(value);
    if (value instanceof Error) return errorText(value);
    if (value instanceof Date) return Number.isNaN(+value) ? 'Invalid Date' : value.toISOString();
    if (value instanceof RegExp) return String(value);
    if (value instanceof Promise) return 'Promise {}';
    if (above.includes(value)) return '[Circular]';

    const name = (value.constructor && value.constructor.name) || '';
    if (above.length >= MAX_DEPTH) return '[' + (name || 'Object') + ']';
    const inside = above.concat([value]);
    const some = (items, count, one) => {
      const parts = [];
      for (const item of items) {
        if (parts.length === MAX_ITEMS) break;
        parts.push(one(item));
      }
      if (count > parts.length) parts.push('… ' + (count - parts.length) + ' more');
      return parts;
    };

    if (Array.isArray(value) || (ArrayBuffer.isView(value) && 'length' in value)) {
      const parts = some(value, value.length, (item) => write(item, inside));
      const title = Array.isArray(value) ? '' : name + '(' + value.length + ')';
      return wrapped(title, '[', parts, ']');
    }
    if (value instanceof Map) {
      const parts = some(
        value,
        value.size,
        ([key, item]) => write(key, inside) + ' => ' + write(item, inside),
      );
      return wrapped('Map(' + value.size + ')', '{', parts, '}');
    }
    if (value instanceof Set) {
      const parts = some(value, value.size, (item) => write(item, inside));
      return wrapped('Set(' + value.size + ')', '{', parts, '}');
    }
    const keys = Object.keys(value);
    const parts = some(
      keys,
      keys.length,
      (key) => (/^[\w$]+$/.test(key) ? key : quoted(key)) + ': ' + write(value[key], inside),
    );
    return wrapped(name === 'Object' ? '' : name, '{', parts, '}');
  };

  /** A getter or a proxy may throw when read, which is not the code's own error. */
  const show = (value) => {
    try {
      return write(value, []);
    } catch {
      return '[Unreadable]';
    }
  };

  const sentence = (args) => {
    const rest = args.slice();
    let start = '';
    if (typeof rest[0] === 'string' && rest.length > 1 && /%[sdifoOjc%]/.test(rest[0])) {
      start = rest.shift().replace(/%([sdifoOjc%])/g, (all, kind) => {
        if (kind === '%') return '%';
        if (rest.length === 0) return all;
        const value = rest.shift();
        if (kind === 'c') return '';
        if (kind === 'd' || kind === 'f') return String(Number(value));
        if (kind === 'i') return String(parseInt(value, 10));
        return show(value);
      });
      if (rest.length === 0) return start;
      start += ' ';
    }
    return start + rest.map(show).join(' ');
  };

  // ---- What the code prints ----

  let printed = 0;
  let indent = '';
  const print = (kind, text) => {
    if (printed > MAX_LINES) return;
    printed += 1;
    if (printed > MAX_LINES) {
      post({ type: 'full' });
      return;
    }
    const shown = text.length > MAX_TEXT ? text.slice(0, MAX_TEXT) + '…' : text;
    post({ type: 'print', kind, text: indent + shown.replace(/\n/g, '\n' + indent) });
  };

  const counts = new Map();
  const timers = new Map();
  const log = (...args) => print('log', sentence(args));
  const group = (...args) => {
    if (args.length > 0) log(...args);
    indent += '  ';
  };
  const elapsed = (label) =>
    label + ': ' + (performance.now() - timers.get(label)).toFixed(2) + ' ms';
  const logger = {
    log,
    info: log,
    debug: log,
    dir: (value) => log(value),
    table: (value) => log(value),
    trace: log,
    warn: (...args) => print('warn', sentence(args)),
    error: (...args) => print('error', sentence(args)),
    assert: (ok, ...args) => {
      if (!ok) print('error', ['Assertion failed', sentence(args)].filter(Boolean).join(': '));
    },
    count: (label = 'default') => {
      counts.set(label, (counts.get(label) || 0) + 1);
      log(label + ': ' + counts.get(label));
    },
    countReset: (label = 'default') => void counts.delete(label),
    time: (label = 'default') => void timers.set(label, performance.now()),
    timeLog: (label = 'default') => {
      if (timers.has(label)) log(elapsed(label));
    },
    timeEnd: (label = 'default') => {
      if (timers.has(label)) log(elapsed(label));
      timers.delete(label);
    },
    group,
    groupCollapsed: group,
    groupEnd: () => {
      indent = indent.slice(2);
    },
    clear: () => {},
  };
  Object.defineProperty(scope, 'console', { value: logger, writable: true, configurable: true });
  scope.alert = log;
  scope.fetch = () => Promise.reject(new Error('Code on a board cannot use the network'));

  // The way out is this script's alone, so that printing is always counted.
  for (let at = scope; at; at = Object.getPrototypeOf(at)) delete at.postMessage;

  // ---- When it has finished ----

  const waiting = new Set();
  let returned = false;
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    post({ type: 'end' });
  };
  // Nothing tells a worker that no more is coming, so it is over once the code
  // has run to its end and no timer of its is left. The wait is for a promise
  // still being settled by then.
  const settle = () => {
    if (!returned || waiting.size > 0) return;
    later(() => {
      if (waiting.size === 0) end();
    }, 20);
  };

  const { setTimeout, setInterval, clearTimeout, clearInterval } = scope;
  const callable = (fn) => {
    if (typeof fn !== 'function') throw new TypeError('The callback must be a function');
  };
  scope.setTimeout = (fn, ms, ...args) => {
    callable(fn);
    const id = setTimeout.call(
      scope,
      () => {
        waiting.delete(id);
        try {
          fn(...args);
        } finally {
          settle();
        }
      },
      ms,
    );
    waiting.add(id);
    return id;
  };
  scope.setInterval = (fn, ms, ...args) => {
    callable(fn);
    const id = setInterval.call(scope, fn, ms, ...args);
    waiting.add(id);
    return id;
  };
  scope.clearTimeout = scope.clearInterval = (id) => {
    clearTimeout.call(scope, id);
    clearInterval.call(scope, id);
    if (waiting.delete(id)) settle();
  };

  // ---- Running it ----

  /** The line of the code an error came from; `first` is where the code starts in this script. */
  const lineOf = (error, first) => {
    const stack = error instanceof Error && typeof error.stack === 'string' ? error.stack : '';
    for (const [, line] of stack.matchAll(/blob:[^\s)]*:(\d+):\d+/g)) {
      if (Number(line) >= first) return Number(line) - first + 1;
    }
    return null;
  };

  scope.__run = (main, first) => {
    delete scope.__run;
    const fail = (error) => {
      if (ended) return;
      const text = error instanceof Error ? errorText(error) : 'Uncaught ' + show(error);
      post({ type: 'fail', text: text.slice(0, MAX_TEXT), line: lineOf(error, first) });
      end();
    };
    scope.addEventListener('error', (event) => {
      event.preventDefault();
      fail(event.error);
    });
    scope.addEventListener('unhandledrejection', (event) => {
      event.preventDefault();
      fail(event.reason);
    });
    const module = { exports: {} };
    const require = (name) => {
      throw new Error("Code on a board cannot load packages: '" + name + "'");
    };
    main(require, module.exports, module).then(() => {
      returned = true;
      settle();
    }, fail);
  };
})();
