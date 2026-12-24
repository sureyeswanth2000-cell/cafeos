import { expect, test } from 'vitest';
import { place } from '../../src/lib/queue';

const queue = [['a', 42], ['b', 43], ['c', 42], ['d', 44]].map(([id, number]) => ({ id: String(id), number: Number(number), createdAt: null }));

test('two orders before number 44, while 42 is being prepared', () => {
  expect(place(queue, ['d'])).toEqual({ waiting: 3, now: 42, own: 44, before: 2 });
});
test('the first in line has nobody before it', () => {
  expect(place(queue, ['a', 'c'])).toMatchObject({ own: 42, before: 0 });
});
test('without an order, only the queue is known', () => {
  expect(place(queue, [])).toEqual({ waiting: 3, now: 42, own: undefined, before: 0 });
  expect(place([], ['x'])).toEqual({ waiting: 0, now: undefined, own: undefined, before: 0 });
});
