import {
  addDoc, and, collection, deleteDoc, doc, getDoc, increment, onSnapshot, or, orderBy, query, runTransaction,
  serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import type { MenuItem, Order, OrderLine, QueueEntry, Shop, StaffMember } from './types';

const shopRef = doc(db, 'shop', 'state');
const counterRef = doc(db, 'shop', 'counter');
const tabRef = (table: number) => doc(db, 'tabs', String(table));
const queueCol = collection(db, 'queue');
const teamCol = collection(db, 'owners');
const menuCol = collection(db, 'menu');
const ordersCol = collection(db, 'orders');

type OnError = (e: Error) => void;

export const watchShop = (cb: (s: Shop) => void, onError: OnError) =>
  onSnapshot(shopRef, (s) => cb({ open: false, tables: 0, ...s.data() }), onError);

export const watchMenu = (cb: (items: MenuItem[]) => void, onError: OnError) =>
  onSnapshot(menuCol, (s) => {
    const items = s.docs.map((d) => ({ ...d.data(), id: d.id }) as MenuItem);
    cb(items.sort((a, b) => a.price - b.price || a.name.localeCompare(b.name)));
  }, onError);

export const watchOrder = (id: string, cb: (o: Order | null) => void, onError: OnError) =>
  onSnapshot(doc(ordersCol, id), (d) => cb(d.exists() ? ({ ...d.data(), id: d.id } as Order) : null), onError);

/** Orders still to be delivered or paid, oldest first. */
export const watchOpenOrders = (cb: (orders: Order[]) => void, onError: OnError) =>
  onSnapshot(query(ordersCol, or(
    where('status', 'in', ['PREPARING', 'READY']),
    and(where('status', '==', 'DELIVERED'), where('paidAt', '==', null)),
  )), (s) => {
    const orders = s.docs.map((d) => ({ ...d.data(), id: d.id }) as Order);
    const time = (o: Order) => o.createdAt?.toMillis() ?? Infinity;
    cb(orders.sort((a, b) => time(a) - time(b)));
  }, onError);

/** Orders being prepared, first in line first. */
export const watchQueue = (cb: (queue: QueueEntry[]) => void, onError: OnError) =>
  onSnapshot(query(queueCol, orderBy('createdAt')), (s) => cb(s.docs.map((d) => ({ ...d.data(), id: d.id }) as QueueEntry)), onError);

/** Orders paid between two times. */
export const watchSales = (from: Date, to: Date, cb: (orders: Order[]) => void, onError: OnError) =>
  onSnapshot(
    query(ordersCol, where('paidAt', '>=', Timestamp.fromDate(from)), where('paidAt', '<', Timestamp.fromDate(to))),
    (s) => cb(s.docs.map((d) => ({ ...d.data(), id: d.id }) as Order)),
    onError,
  );

export type OrderProblem =
  | { kind: 'soldOut' | 'priceChanged'; item: MenuItem }
  | { kind: 'onlyLeft'; item: MenuItem; left: number }
  | { kind: 'busy' };

/** A problem the customer can act on. */
export class OrderError extends Error {
  constructor(readonly problem: OrderProblem) {
    super(problem.kind);
  }
}

/**
 * Places the order, trying again if another table changed the stock at the same moment.
 * The security rules then answer "permission-denied", which Firestore does not retry itself.
 */
export async function placeOrder(table: number, customerName: string, cart: { item: MenuItem; qty: number }[]) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await tryOrder(table, customerName, cart);
    } catch (e) {
      const busy = ['permission-denied', 'aborted', 'failed-precondition'].includes((e as { code?: string }).code ?? '');
      if (!busy) throw e;
      if (attempt === 8) throw new OrderError({ kind: 'busy' });
      await new Promise((r) => setTimeout(r, Math.random() * 150 * attempt));
    }
  }
}

/** Takes stock and creates the order together, so two tables can never buy the same last cup. */
async function tryOrder(table: number, customerName: string, cart: { item: MenuItem; qty: number }[]) {
  const orderRef = doc(ordersCol);
  await runTransaction(db, async (tx) => {
    const fresh = await Promise.all(cart.map(({ item }) => tx.get(doc(menuCol, item.id))));
    const tab = await tx.get(tabRef(table));
    let number = tab.data()?.number as number | undefined;
    if (number === undefined) {
      number = (((await tx.get(counterRef)).data()?.number as number | undefined) ?? 0) + 1;
      tx.update(counterRef, { number, lastOrder: orderRef.id });
      tx.set(tabRef(table), { number, order: orderRef.id });
    }
    const items: Record<string, OrderLine> = {};
    let total = 0;
    cart.forEach(({ item, qty }, i) => {
      const now = fresh[i]?.data() as Omit<MenuItem, 'id'> | undefined;
      if (!now || now.hidden || now.stock === 0) throw new OrderError({ kind: 'soldOut', item });
      if (now.stock < qty) throw new OrderError({ kind: 'onlyLeft', item, left: now.stock });
      if (now.price !== item.price) throw new OrderError({ kind: 'priceChanged', item });
      items[item.id] = { name: now.name, nameTe: now.nameTe, price: now.price, qty };
      total += now.price * qty;
      tx.update(doc(menuCol, item.id), { stock: now.stock - qty, lastOrder: orderRef.id });
    });
    tx.set(orderRef, {
      number, table, customerName: customerName.trim(), items, total,
      status: 'PREPARING', createdAt: serverTimestamp(), paidAt: null,
    });
    tx.set(doc(queueCol, orderRef.id), { number, createdAt: serverTimestamp() });
  });
  return orderRef.id;
}

export async function setStatus(id: string, status: 'READY' | 'DELIVERED') {
  const batch = writeBatch(db);
  batch.update(doc(ordersCol, id), { status });
  if (status === 'READY') batch.delete(doc(queueCol, id));
  await batch.commit();
}

/** Marks a table's whole bill as paid. Its next order gets a new number. */
export async function payBill(table: number, orders: Order[]) {
  const batch = writeBatch(db);
  for (const o of orders) batch.update(doc(ordersCol, o.id), { paidAt: serverTimestamp() });
  batch.delete(tabRef(table));
  await batch.commit();
}

/** Closes a delivered bill nobody paid. It is not counted as a sale, and nothing returns to stock. */
export async function closeUnpaid(table: number, orders: Order[]) {
  const batch = writeBatch(db);
  for (const o of orders) batch.update(doc(ordersCol, o.id), { status: 'CANCELLED' });
  batch.delete(tabRef(table));
  await batch.commit();
}

/** Cancels an unpaid order that was not delivered and puts its items back in stock. `last`: nothing else is on the table's bill. */
export async function cancelOrder(order: Order, last: boolean) {
  const batch = writeBatch(db);
  batch.update(doc(ordersCol, order.id), { status: 'CANCELLED' });
  batch.delete(doc(queueCol, order.id));
  if (last) batch.delete(tabRef(order.table));
  for (const [id, line] of Object.entries(order.items)) {
    batch.update(doc(menuCol, id), { stock: increment(line.qty) });
  }
  await batch.commit();
}

export const setTables = (tables: number) => setDoc(shopRef, { tables }, { merge: true });

/** Opens or closes the shop. Order numbers start from 1 again the first time it opens each day. */
export async function setOpen(open: boolean) {
  if (open) {
    const day = new Date().toDateString();
    const counter = await getDoc(counterRef);
    if (counter.data()?.day !== day) await setDoc(counterRef, { number: 0, day, lastOrder: '' });
  }
  await setDoc(shopRef, { open }, { merge: true });
}

export const watchStaff = (cb: (staff: StaffMember[]) => void, onError: OnError) =>
  onSnapshot(query(teamCol, where('role', '==', 'staff')), (s) =>
    cb(s.docs.map((d) => ({ phone: d.id, name: String(d.data().name) }))), onError);
export const addStaff = ({ phone, name }: StaffMember) => setDoc(doc(teamCol, phone), { role: 'staff', name });
export const removeStaff = (phone: string) => deleteDoc(doc(teamCol, phone));

export async function setStock(updates: { id: string; stock: number }[]) {
  const batch = writeBatch(db);
  for (const { id, stock } of updates) batch.update(doc(menuCol, id), { stock });
  await batch.commit();
}

export const changeStock = (id: string, by: number) => updateDoc(doc(menuCol, id), { stock: increment(by) });

export type ItemFields = Pick<MenuItem, 'name' | 'nameTe' | 'price' | 'hidden'>;
export const addItem = (fields: ItemFields) => addDoc(menuCol, { ...fields, stock: 0 });
export const updateItem = (id: string, fields: Partial<ItemFields>) => updateDoc(doc(menuCol, id), fields);

export async function addSampleMenu() {
  const batch = writeBatch(db);
  const samples = [
    ['masala-tea', 'Masala Tea', 'మసాలా టీ', 20],
    ['filter-coffee', 'Filter Coffee', 'ఫిల్టర్ కాఫీ', 30],
    ['osmania-biscuit', 'Osmania Biscuit', 'ఉస్మానియా బిస్కెట్', 15],
    ['bun-maska', 'Bun Maska', 'బన్ మస్కా', 40],
  ] as const;
  for (const [id, name, nameTe, price] of samples) {
    batch.set(doc(menuCol, id), { name, nameTe, price, stock: 0, hidden: false });
  }
  await batch.commit();
}
