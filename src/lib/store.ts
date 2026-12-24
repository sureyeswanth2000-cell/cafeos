import {
  addDoc, collection, doc, increment, onSnapshot, query, runTransaction,
  serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import type { MenuItem, Order, OrderLine, OrderStatus, Shop } from './types';

const shopRef = doc(db, 'shop', 'state');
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

/** Active orders, oldest first. */
export const watchActiveOrders = (cb: (orders: Order[]) => void, onError: OnError) =>
  onSnapshot(query(ordersCol, where('status', 'in', ['PENDING_PAYMENT', 'PREPARING', 'READY'])), (s) => {
    const orders = s.docs.map((d) => ({ ...d.data(), id: d.id }) as Order);
    const time = (o: Order) => o.createdAt?.toMillis() ?? Infinity;
    cb(orders.sort((a, b) => time(a) - time(b)));
  }, onError);

/** A problem the customer can act on; its message is shown as is. */
export class OrderError extends Error {}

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
      if (attempt === 8) throw new OrderError('The shop is very busy. Please tap Place Order again.');
      await new Promise((r) => setTimeout(r, Math.random() * 150 * attempt));
    }
  }
}

/** Takes stock and creates the order together, so two tables can never buy the same last cup. */
async function tryOrder(table: number, customerName: string, cart: { item: MenuItem; qty: number }[]) {
  const orderRef = doc(ordersCol);
  await runTransaction(db, async (tx) => {
    const fresh = await Promise.all(cart.map(({ item }) => tx.get(doc(menuCol, item.id))));
    const items: Record<string, OrderLine> = {};
    let total = 0;
    cart.forEach(({ item, qty }, i) => {
      const now = fresh[i]?.data() as Omit<MenuItem, 'id'> | undefined;
      if (!now || now.hidden || now.stock === 0) throw new OrderError(`${item.name} is sold out.`);
      if (now.stock < qty) throw new OrderError(`Only ${now.stock} ${item.name} left.`);
      if (now.price !== item.price) throw new OrderError(`The price of ${item.name} just changed. Please check your order.`);
      items[item.id] = { name: now.name, nameTe: now.nameTe, price: now.price, qty };
      total += now.price * qty;
      tx.update(doc(menuCol, item.id), { stock: now.stock - qty, lastOrder: orderRef.id });
    });
    tx.set(orderRef, {
      table, customerName: customerName.trim(), items, total,
      status: 'PENDING_PAYMENT', createdAt: serverTimestamp(),
    });
  });
  return orderRef.id;
}

export const setStatus = (id: string, status: OrderStatus) => updateDoc(doc(ordersCol, id), { status });

/** Cancels an unpaid order and puts its items back in stock. */
export async function cancelOrder(order: Order) {
  const batch = writeBatch(db);
  batch.update(doc(ordersCol, order.id), { status: 'CANCELLED' });
  for (const [id, line] of Object.entries(order.items)) {
    batch.update(doc(menuCol, id), { stock: increment(line.qty) });
  }
  await batch.commit();
}

export const saveShop = (patch: Partial<Shop>) => setDoc(shopRef, patch, { merge: true });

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
