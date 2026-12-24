import { expect, test } from 'vitest';
import { say } from '../../src/lib/messages';
import { Timestamp } from 'firebase/firestore';
import { dayStart, isAddition, paidTogether } from '../../src/lib/tables';
import type { Order } from '../../src/lib/types';

const order = (id: string, table: number, more: Partial<Order> = {}): Order => ({
  id, number: 7, table, customerName: '', total: 30, status: 'PREPARING', createdAt: null, paidAt: null,
  items: { c: { name: 'Filter Coffee', nameTe: 'ఫిల్టర్ కాఫీ', price: 30, qty: 1 } }, ...more,
});

test('a second order joins the table\'s unpaid order, delivered or not', () => {
  const second = order('b', 44);
  expect(isAddition(second, [order('a', 44), second])).toBe(true);
  expect(isAddition(second, [order('a', 44, { status: 'DELIVERED' }), second])).toBe(true);
});

test('the first order, another table, or a table that has paid starts a new order', () => {
  const o = order('b', 44);
  expect(isAddition(o, [o, order('c', 44)])).toBe(false);
  expect(isAddition(o, [order('a', 4), o])).toBe(false);
  expect(isAddition(o, [order('a', 44, { paidAt: {} as Order['paidAt'] }), o])).toBe(false);
});

test('says how many items were added, in both languages', () => {
  const o = order('b', 44);
  expect(say.added('en', o, 50)).toBe('1 more item added to order number 7, Table 44. 1 Filter Coffee. The bill is now 50 rupees.');
  o.items.c!.qty = 3;
  expect(say.added('en', o, 110)).toContain('3 more items added');
  expect(say.added('te', o, 110)).toContain('టేబుల్ 44');
});

test('orders a table paid together count as one', () => {
  const at = (s: number) => ({ paidAt: new Timestamp(s, 5) });
  const paid = [order('a', 4, at(1)), order('b', 4, at(1)), order('c', 5, at(1)), order('d', 4, at(2))];
  expect(paidTogether(paid).map((bill) => bill.map((o) => o.id))).toEqual([['a', 'b'], ['c'], ['d']]);
});

test('one week starts at midnight six days before today, across a month end', () => {
  expect(dayStart(6, new Date(2026, 2, 3, 15, 30))).toEqual(new Date(2026, 1, 25));
});
