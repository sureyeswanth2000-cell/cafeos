import { describe, expect, test } from 'vitest';
import { parseCommand } from '../../src/lib/voice';

const items = [
  { id: 'tea', name: 'Masala Tea', nameTe: 'మసాలా టీ' },
  { id: 'coffee', name: 'Filter Coffee', nameTe: 'ఫిల్టర్ కాఫీ' },
  { id: 'biscuit', name: 'Osmania Biscuit', nameTe: 'ఉస్మానియా బిస్కెట్' },
  { id: 'bun', name: 'Bun Maska', nameTe: 'బన్ మస్కా' },
];
const parse = (t: string) => parseCommand(t, items);
const stock = (t: string) => {
  const c = parse(t);
  return c.type === 'stock' ? Object.fromEntries(c.updates.map((u) => [u.id, u.stock])) : c;
};

describe('orders', () => {
  test.each([
    ['Table 4 paid', 'paid', 4],
    ['4 paid', 'paid', 4],
    ['table four paid', 'paid', 4],
    ['table number 4 order ready', 'ready', 4],
    ['table for paid', 'paid', 4],
    ['payment received for table 2', 'paid', 2],
    ['table twelve ready', 'ready', 12],
    ['Table 4 ready.', 'ready', 4],
    ['టేబుల్ 4 పెయిడ్', 'paid', 4],
    ['టేబుల్ నాలుగు పేమెంట్', 'paid', 4],
    ['టేబుల్ రెండు రెడీ', 'ready', 2],
  ])('%s', (text, type, number) => expect(parse(text)).toEqual({ type, by: 'table', number }));

  test.each([
    ['order 44 ready', 'ready', 44],
    ['order number 44 paid', 'paid', 44],
    ['number 44 paid', 'paid', 44],
    ['ఆర్డర్ 44 రెడీ', 'ready', 44],
  ])('%s', (text, type, number) => expect(parse(text)).toEqual({ type, by: 'order', number }));

  test.each(['table 4 not paid', 'table 4 and 5 paid', 'paid', 'table paid', 'table 4', 'table 4 paid and ready', 'order 44 table 4 ready', 'hello', ''])(
    'does nothing for "%s"',
    (text) => expect(parse(text)).toEqual({ type: 'unknown' }),
  );

  test.each(['open orders', 'Open order', 'pending orders', 'ఓపెన్ ఆర్డర్స్'])('%s', (text) =>
    expect(parse(text)).toEqual({ type: 'openOrders' }),
  );
});

describe('stock', () => {
  test.each([
    ['100 tea, 60 coffee, 50 biscuit', { tea: 100, coffee: 60, biscuit: 50 }],
    ['100 teas 60 coffees and 50 biscuits', { tea: 100, coffee: 60, biscuit: 50 }],
    ['one hundred and twenty tea sixty five coffee', { tea: 120, coffee: 65 }],
    ['two hundred chai', { tea: 200 }],
    ['tea 100 coffee 60', { tea: 100, coffee: 60 }],
    ['1,000 tea', { tea: 1000 }],
    ['0 bun maska', { bun: 0 }],
    ['వంద టీ అరవై కాఫీ యాభై బిస్కెట్లు', { tea: 100, coffee: 60, biscuit: 50 }],
    ['నూట ఇరవై టీ', { tea: 120 }],
    ['రెండు వందలు కాఫీ', { coffee: 200 }],
    ['౧౦౦ టీ', { tea: 100 }],
  ])('%s', (text, expected) => expect(stock(text)).toEqual(expected));

  test('reports what it could not match instead of guessing', () => {
    expect(parse('100 tea 20 samosa')).toEqual({
      type: 'stock', updates: [{ id: 'tea', stock: 100 }], unclear: ['20 samosa'],
    });
    const twoTeas = [...items, { id: 'ginger', name: 'Ginger Tea', nameTe: '' }];
    expect(parseCommand('100 tea', twoTeas)).toEqual({ type: 'stock', updates: [], unclear: ['100 tea'] });
    expect(parseCommand('100 ginger tea', twoTeas)).toMatchObject({ updates: [{ id: 'ginger', stock: 100 }] });
  });
});
