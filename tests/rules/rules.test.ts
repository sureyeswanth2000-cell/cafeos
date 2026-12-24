import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, doc, type Firestore, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

const OWNER = '+919999999999';
let env: RulesTestEnvironment;
let customer: Firestore;
let owner: Firestore;
let stranger: Firestore;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cafeos',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  const as = (c: { firestore(): unknown }) => c.firestore() as Firestore;
  customer = as(env.unauthenticatedContext());
  owner = as(env.authenticatedContext('o', { phone_number: OWNER }));
  stranger = as(env.authenticatedContext('s', { phone_number: '+918888888888' }));
});
afterAll(() => env.cleanup());

const item = (name: string, price: number, stock = 10) => ({ name, nameTe: '', price, stock, hidden: false });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore() as unknown as Firestore;
    await setDoc(doc(db, 'owners', OWNER), {});
    await setDoc(doc(db, 'shop/state'), { open: true, tables: 10 });
    for (let i = 0; i < 9; i++) await setDoc(doc(db, `menu/i${i}`), item(`Item ${i}`, 10 + i));
  });
});

type Opts = { n?: number; qty?: number; takes?: number; order?: object; line?: object };
/** Places an order the way the app does, with optional tampering. */
function place(db: Firestore, id: string, { n = 1, qty = 2, takes = qty, order = {}, line = {} }: Opts = {}) {
  const batch = writeBatch(db);
  const items: Record<string, object> = {};
  let total = 0;
  for (let i = 0; i < n; i++) {
    items[`i${i}`] = { name: `Item ${i}`, nameTe: '', price: 10 + i, qty, ...line };
    total += (10 + i) * qty;
    if (takes) batch.update(doc(db, `menu/i${i}`), { stock: 10 - takes, lastOrder: id });
  }
  batch.set(doc(db, 'orders', id), {
    table: 4, customerName: '', items, total, status: 'PREPARING', createdAt: serverTimestamp(), paidAt: null, ...order,
  });
  return batch.commit();
}

test('a customer can order 1 to 8 different items, and stock goes down', async () => {
  await assertSucceeds(place(customer, 'a', { n: 8 }));
  expect((await getDoc(doc(customer, 'menu/i7'))).data()?.stock).toBe(8);
  await assertFails(place(customer, 'b', { n: 9 }));
});

test.each<[string, Opts]>([
  ['a lower price', { line: { price: 1 }, order: { total: 2 } }],
  ['a wrong total', { order: { total: 1 } }],
  ['stock not taken', { takes: 0 }],
  ['less stock taken than ordered', { takes: 1 }],
  ['more than is in stock', { qty: 11 }],
  ['a table that does not exist', { order: { table: 11 } }],
  ['already marked as paid', { order: { paidAt: serverTimestamp() } }],
  ['already marked as delivered', { order: { status: 'DELIVERED' } }],
  ['a quantity that is not a whole number', { qty: 1.5, takes: 1.5 }],
  ['a negative quantity', { qty: -1 }],
  ['a renamed item', { line: { name: 'Free tea' } }],
  ['extra fields on a line', { line: { note: 'x' } }],
  ['extra fields', { order: { note: 'x' } }],
])('rejects an order with %s', (_, opts) => assertFails(place(customer, 'a', opts)));

test('no orders while the shop is closed', async () => {
  await updateDoc(doc(owner, 'shop/state'), { open: false });
  await assertFails(place(customer, 'a'));
});

test('a hidden item cannot be ordered', async () => {
  await updateDoc(doc(owner, 'menu/i0'), { hidden: true });
  await assertFails(place(customer, 'a'));
});

test('a customer cannot take stock for an item that is not in the order', async () => {
  const batch = writeBatch(customer);
  batch.update(doc(customer, 'menu/i0'), { stock: 8, lastOrder: 'a' });
  batch.update(doc(customer, 'menu/i1'), { stock: 0, lastOrder: 'a' });
  batch.set(doc(customer, 'orders/a'), {
    table: 4, customerName: '', items: { i0: { name: 'Item 0', nameTe: '', price: 10, qty: 2 } },
    total: 20, status: 'PREPARING', createdAt: serverTimestamp(), paidAt: null,
  });
  await assertFails(batch.commit());
});

test('customers cannot change stock, prices, the shop or an order status', async () => {
  await place(customer, 'a');
  for (const db of [customer, stranger]) {
    await assertFails(updateDoc(doc(db, 'menu/i0'), { stock: 0 }));
    await assertFails(updateDoc(doc(db, 'menu/i0'), { stock: 6, lastOrder: 'a' })); // reusing an old order
    await assertFails(updateDoc(doc(db, 'menu/i0'), { price: 1 }));
    await assertFails(setDoc(doc(db, 'shop/state'), { open: false, tables: 1 }));
    await assertFails(updateDoc(doc(db, 'orders/a'), { status: 'READY' }));
    await assertFails(updateDoc(doc(db, 'orders/a'), { paidAt: serverTimestamp() }));
    await assertFails(setDoc(doc(db, 'owners', '+918888888888'), {}));
  }
});

test('only the owner can list orders; a customer can open their own by id', async () => {
  await place(customer, 'a');
  await assertSucceeds(getDoc(doc(customer, 'orders/a')));
  await assertFails(getDocs(collection(customer, 'orders')));
  await assertFails(getDocs(collection(stranger, 'orders')));
  await assertSucceeds(getDocs(collection(owner, 'orders')));
});

test('the owner moves an order forward one step at a time', async () => {
  await place(customer, 'a');
  const to = (status: string) => updateDoc(doc(owner, 'orders/a'), { status });
  await assertFails(to('DELIVERED'));
  await assertSucceeds(to('READY'));
  await assertFails(to('PREPARING'));
  await assertSucceeds(to('DELIVERED'));
});

test('an order can be paid once, at any stage, and is then final', async () => {
  await place(customer, 'a');
  const order = doc(owner, 'orders/a');
  await assertFails(updateDoc(order, { paidAt: new Date(0) }));
  await assertSucceeds(updateDoc(order, { paidAt: serverTimestamp() }));
  await assertFails(updateDoc(order, { paidAt: serverTimestamp() })); // a second counter pressing the button
  await assertFails(updateDoc(order, { paidAt: null }));
  await assertFails(updateDoc(order, { status: 'CANCELLED' }));
  await assertSucceeds(updateDoc(order, { status: 'READY' }));
});

test('an unpaid order can be cancelled once, and not paid afterwards', async () => {
  await place(customer, 'a');
  const order = doc(owner, 'orders/a');
  await assertSucceeds(updateDoc(order, { status: 'CANCELLED' }));
  await assertFails(updateDoc(order, { status: 'CANCELLED' }));
  await assertFails(updateDoc(order, { paidAt: serverTimestamp() }));
});
