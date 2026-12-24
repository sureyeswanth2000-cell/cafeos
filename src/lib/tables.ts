import type { Order } from './types';

/** Whether a table already had an unpaid order when this one arrived. `open` is oldest first. */
export const isAddition = (order: Order, open: Order[]) =>
  open.slice(0, open.findIndex((o) => o.id === order.id)).some((o) => o.table === order.table && o.paidAt === null);

export const billTotal = (orders: Order[]) => orders.reduce((sum, o) => sum + o.total, 0);

/** Orders a table paid together count as one. They were saved in one step, so they share an exact time. */
export const paidTogether = (orders: Order[]) => [...Map.groupBy(orders, (o) => `${o.table} ${o.paidAt?.valueOf()}`).values()];

/** Start of the day `daysAgo` days before today, in the device's own time zone. */
export function dayStart(daysAgo: number, now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
}
