import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, type Firestore, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';

const OWNER = '+919999999999';
let env: RulesTestEnvironment;
let customer: Firestore;
let owner: Firestore;
let stranger: Firestore;
let staff: Firestore;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cafeos',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  const as = (c: { firestore(): unknown }) => c.firestore() as Firestore;
  customer = as(env.unauthenticatedContext());
  owner = as(env.authenticatedContext('o', { phone_number: OWNER }));
  staff = as(env.authenticatedContext('f', { phone_number: '+917777777777' }));
  stranger = as(env.authenticatedContext('s', { phone_number: '+918888888888' }));
});
afterAll(() => env.cleanup());

const item = (name: string, price: number, stock = 10) => ({ name, nameTe: '', price, stock, hidden: false });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore() as unknown as Firestore;
    await setDoc(doc(db, 'owners', OWNER), {});
    await setDoc(doc(db, 'owners', '+917777777777'), { role: 'staff', name: 'Sita' });
    await setDoc(doc(db, 'shop/counter'), { number: 43, day: 'x', lastOrder: '' });
    await setDoc(doc(db, 'shop/state'), { open: true, tables: 10 });
    for (let i = 0; i < 9; i++) await setDoc(doc(db, `menu/i${i}`), item(`Item ${i}`, 10 + i));
  });
});

type Opts = { n?: number; qty?: number; takes?: number; order?: object; line?: object; number?: number; first?: boolean; queue?: boolean };
/** Places an order the way the app does, with optional tampering. */
function place(db: Firestore, id: string, { n = 1, qty = 2, takes = qty, order = {}, line = {}, number = 44, first = true, queue = true }: Opts = {}) {
  const batch = writeBatch(db);
  const items: Record<string, object> = {};
  let total = 0;
  for (let i = 0; i < n; i++) {
    items[`i${i}`] = { name: `Item ${i}`, nameTe: '', price: 10 + i, qty, ...line };
    total += (10 + i) * qty;
    if (takes) batch.update(doc(db, `menu/i${i}`), { stock: 10 - takes, lastOrder: id });
  }
  if (first) {
    batch.update(doc(db, 'shop/counter'), { number, lastOrder: id });
    batch.set(doc(db, 'tabs/4'), { number, order: id });
  }
  if (queue) batch.set(doc(db, 'queue', id), { number, createdAt: serverTimestamp() });
  batch.set(doc(db, 'orders', id), {
    number, table: 4, customerName: '', items, total, status: 'PREPARING', createdAt: serverTimestamp(), paidAt: null, ...order,
  });
  return batch.commit();
}

test('a customer can order 1 to 6 different items, and stock goes down', async () => {
  await assertSucceeds(place(customer, 'a', { n: 6 }));
  expect((await getDoc(doc(customer, 'menu/i5'))).data()?.stock).toBe(8);
  await assertFails(place(customer, 'b', { n: 7, first: false }));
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
  ['a skipped order number', { number: 50 }],
  ['a number already used by another order', { number: 43 }],
  ['no order number taken', { first: false }],
  ['no place in the queue', { queue: false }],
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
  batch.update(doc(customer, 'shop/counter'), { number: 44, lastOrder: 'a' });
  batch.set(doc(customer, 'tabs/4'), { number: 44, order: 'a' });
  batch.set(doc(customer, 'queue/a'), { number: 44, createdAt: serverTimestamp() });
  batch.set(doc(customer, 'orders/a'), {
    number: 44, table: 4, customerName: '', items: { i0: { name: 'Item 0', nameTe: '', price: 10, qty: 2 } },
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

test('items added before paying keep the order number; after paying the table gets a new one', async () => {
  await place(customer, 'a');
  await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore() as unknown as Firestore, 'menu/i0'), { stock: 10 }));
  await assertFails(place(customer, 'b', { number: 45 })); // cannot take a second number
  await assertSucceeds(place(customer, 'b', { first: false }));
  await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore() as unknown as Firestore, 'menu/i0'), { stock: 10 }));
  await assertSucceeds(deleteDoc(doc(staff, 'tabs/4')));
  await assertSucceeds(place(customer, 'c', { number: 45 }));
});

test('customers can read the queue but not change it, the numbers or a table', async () => {
  await place(customer, 'a');
  await assertSucceeds(getDocs(collection(customer, 'queue')));
  expect(Object.keys((await getDoc(doc(customer, 'queue/a'))).data()!).sort()).toEqual(['createdAt', 'number']);
  await assertFails(deleteDoc(doc(customer, 'queue/a')));
  await assertFails(setDoc(doc(customer, 'queue/x'), { number: 1, createdAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(customer, 'shop/counter'), { number: 45, lastOrder: 'a' }));
  await assertFails(deleteDoc(doc(customer, 'tabs/4')));
  await assertFails(setDoc(doc(customer, 'tabs/5'), { number: 44, order: 'a' }));
});

test('staff run orders, bills and stock, and see sales', async () => {
  await place(customer, 'a');
  await assertSucceeds(getDocs(collection(staff, 'orders')));
  await assertSucceeds(updateDoc(doc(staff, 'orders/a'), { status: 'READY' }));
  await assertSucceeds(updateDoc(doc(staff, 'orders/a'), { paidAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(staff, 'menu/i0'), { stock: 99 }));
  await assertSucceeds(updateDoc(doc(staff, 'shop/state'), { open: false }));
  await assertSucceeds(setDoc(doc(staff, 'shop/counter'), { number: 0, day: 'y', lastOrder: '' }));
});

test('staff cannot change prices, the menu, tables or the team', async () => {
  await assertFails(updateDoc(doc(staff, 'menu/i0'), { price: 1 }));
  await assertFails(updateDoc(doc(staff, 'menu/i0'), { stock: 5, price: 1 }));
  await assertFails(updateDoc(doc(staff, 'menu/i0'), { hidden: true }));
  await assertFails(setDoc(doc(staff, 'menu/new'), item('New', 5)));
  await assertFails(updateDoc(doc(staff, 'shop/state'), { tables: 50 }));
  await assertFails(setDoc(doc(staff, 'owners', '+916666666666'), { role: 'staff', name: 'x' }));
  await assertFails(updateDoc(doc(staff, 'owners', '+917777777777'), { role: 'owner' }));
  await assertFails(getDocs(collection(staff, 'owners')));
});

test('the owner adds and removes staff, but the app cannot create or remove an owner', async () => {
  const person = doc(owner, 'owners', '+916666666666');
  await assertFails(setDoc(person, { role: 'owner', name: 'x' }));
  await assertSucceeds(setDoc(person, { role: 'staff', name: 'Ravi' }));
  await assertSucceeds(deleteDoc(person));
  await assertFails(deleteDoc(doc(owner, 'owners', OWNER)));
});
