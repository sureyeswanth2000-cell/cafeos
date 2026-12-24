/** Turns what the owner said (English or Telugu) into a command. Pure, no browser APIs. */

type Item = { id: string; name: string; nameTe: string };

export type Command =
  | { type: 'paid' | 'ready'; by: 'table' | 'order'; number: number }
  | { type: 'openOrders' }
  | { type: 'stock'; updates: { id: string; stock: number }[]; unclear: string[] }
  | { type: 'unknown' };

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
  సున్నా: 0, ఒకటి: 1, ఒక: 1, రెండు: 2, మూడు: 3, నాలుగు: 4, ఐదు: 5, ఆరు: 6, ఏడు: 7, ఎనిమిది: 8,
  తొమ్మిది: 9, పది: 10, పదకొండు: 11, పన్నెండు: 12, పదమూడు: 13, పద్నాలుగు: 14, పదిహేను: 15,
  పదహారు: 16, పదిహేడు: 17, పద్దెనిమిది: 18, పందొమ్మిది: 19,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  ఇరవై: 20, ముప్పై: 30, నలభై: 40, యాభై: 50, అరవై: 60, డెబ్బై: 70, ఎనభై: 80, తొంభై: 90,
};
const HUNDRED = new Set(['hundred', 'వంద', 'వందల', 'వందలు', 'నూట', 'నూరు']);

// Common spellings and mishearings, across both scripts.
const ALIASES: Record<string, string> = {
  t: 'tea', tee: 'tea', chai: 'tea', chaay: 'tea', టీ: 'tea', చాయ్: 'tea', చాయి: 'tea',
  cofee: 'coffee', kaapi: 'coffee', kapi: 'coffee', కాఫీ: 'coffee',
  biscut: 'biscuit', biskut: 'biscuit', బిస్కెట్: 'biscuit', బిస్కట్: 'biscuit', బిస్కట్స్: 'biscuit',
  ban: 'bun', బన్: 'bun', muska: 'maska', mask: 'maska', మస్కా: 'maska',
};

const TABLE = new Set(['table', 'tables', 'టేబుల్', 'టేబుల్కి']);
const PAID = new Set(['paid', 'payment', 'received', 'పెయిడ్', 'పేమెంట్', 'కట్టారు', 'చెల్లించారు', 'ఇచ్చారు']);
const READY = new Set(['ready', 'రెడీ', 'సిద్ధం']);
const ORDERS = new Set(['order', 'orders', 'ఆర్డర్', 'ఆర్డర్స్', 'ఆర్డర్లు']);
const NUMBER = new Set(['number', 'నంబర్', 'నెంబర్']);
const OPEN = new Set(['open', 'pending', 'ఓపెన్', 'పెండింగ్']);
const NOT = new Set(['not', "didn't", 'didnt', 'no', 'cancel', 'లేదు', 'కాలేదు', 'కట్టలేదు', 'రాలేదు']);
// Heard instead of a number, right after "table".
const SOUNDS_LIKE: Record<string, string> = { for: 'four', to: 'two', too: 'two', won: 'one' };

const words = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[\u200b-\u200d]/g, '')
    .replace(/[౦-౯]/g, (d) => String(d.charCodeAt(0) - 0x0c66))
    .replace(/(\d),(\d{3})(?!\d)/g, '$1$2')
    .match(/[\p{L}\p{M}']+|\d+/gu) ?? [];

/** Replaces number words with numbers: ["one","hundred","twenty","tea"] -> [120,"tea"]. */
export function withNumbers(tokens: string[]): (string | number)[] {
  const out: (string | number)[] = [];
  let value: number | null = null;
  let room = 0; // the next part must be smaller than this to join the current number
  const flush = () => {
    if (value !== null) out.push(value);
    value = null;
    room = 0;
  };
  for (const t of tokens) {
    if (HUNDRED.has(t)) {
      if (value !== null && value > 0 && value < 10) value *= 100;
      else {
        flush();
        value = 100;
      }
      room = 100;
      continue;
    }
    const part = /^\d+$/.test(t) ? Number(t) : (UNITS[t] ?? TENS[t]);
    if (part === undefined) {
      if (t === 'and' && room === 100) continue; // "one hundred and twenty"
      flush();
      out.push(t);
      continue;
    }
    if (value !== null && part > 0 && part < room) value += part;
    else {
      flush();
      value = part;
    }
    room = t in TENS ? 10 : 0;
  }
  flush();
  return out;
}

const normal = (w: string): string => {
  const singular = w.replace(/లు$/, '').replace(/(?<=[a-z]{2})s$/, '');
  return ALIASES[w] ?? ALIASES[singular] ?? singular;
};

/** The one item these words clearly mean; null if none or more than one fits. */
function findItem(said: string[], items: Item[]): Item | 'ambiguous' | null {
  const heard = new Set(said.map(normal));
  let best: Item[] = [];
  let bestScore = 0;
  for (const item of items) {
    const names = [item.name, item.nameTe].map((n) => new Set(words(n).map(normal))).filter((n) => n.size > 0);
    // A full name match beats a partial one: "tea" means "Tea" before "Lemon Tea".
    const score = Math.max(0, ...names.map((n) => {
      const hits = [...n].filter((w) => heard.has(w)).length;
      return hits === 0 ? 0 : hits + (hits === n.size ? 0.5 : 0);
    }));
    if (score > bestScore) [best, bestScore] = [[item], score];
    else if (score > 0 && score === bestScore) best.push(item);
  }
  if (best.length > 1) return 'ambiguous';
  return best[0] ?? null;
}

function parseStock(tokens: (string | number)[], items: Item[]): Command {
  const updates = new Map<string, number>();
  const unclear: string[] = [];

  // Split into [words, number, words, number, words...] and see which side the names are on.
  const numbers: number[] = [];
  const gaps: string[][] = [[]];
  for (const t of tokens) {
    if (typeof t === 'number') {
      numbers.push(t);
      gaps.push([]);
    } else gaps.at(-1)!.push(t);
  }
  const nameFirst = findItem(gaps[0]!, items) !== null; // "tea 100" instead of "100 tea"
  numbers.forEach((n, i) => {
    const said = gaps[nameFirst ? i : i + 1]!;
    const item = findItem(said, items);
    if (item && item !== 'ambiguous') updates.set(item.id, n);
    else unclear.push([n, ...said].join(' '));
  });
  if (updates.size === 0 && unclear.length === 0) return { type: 'unknown' };
  return { type: 'stock', updates: [...updates].map(([id, stock]) => ({ id, stock })), unclear };
}

export function parseCommand(text: string, items: Item[]): Command {
  const raw = words(text).map((w, i, all) => (TABLE.has(all[i - 1] ?? '') ? (SOUNDS_LIKE[w] ?? w) : w));
  const has = (set: Set<string>) => raw.some((w) => set.has(w));
  const tokens = withNumbers(raw);

  const paid = has(PAID);
  const ready = has(READY);
  if (paid || ready) {
    // Money and food are involved, so anything uncertain does nothing.
    const numbers = tokens.filter((t) => typeof t === 'number');
    if (paid === ready || has(NOT) || numbers.length !== 1) return { type: 'unknown' };
    // "4 paid" and "table number 4 paid" mean the table; "order 44 paid" means the order number.
    const by = !has(TABLE) && (has(ORDERS) || has(NUMBER)) ? 'order' : 'table';
    return { type: paid ? 'paid' : 'ready', by, number: numbers[0]! };
  }
  if (has(ORDERS) && (has(OPEN) || raw.length === 1)) return { type: 'openOrders' };
  if (has(TABLE)) return { type: 'unknown' };
  return parseStock(tokens, items);
}
