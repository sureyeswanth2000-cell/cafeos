import { useState } from 'react';
import { cancelOrder } from '../lib/store';
import { isAddition } from '../lib/tables';
import type { Order } from '../lib/types';
import Confirm from './Confirm';

type Props = {
  /** Every open order, including delivered ones still to be paid. */
  orders: Order[];
  onMove: (order: Order, to: 'READY' | 'DELIVERED') => Promise<void>;
  onFail: () => void;
};

/** One card per table. Later orders from the same table are added to its card. */
export default function Orders({ orders, ...rest }: Props) {
  const tables = [...Map.groupBy(orders.filter((o) => o.status !== 'DELIVERED'), (o) => o.table)];
  if (tables.length === 0) return <p className="py-10 text-xl">Nothing to prepare. New orders appear here and are read out loud.</p>;
  return (
    <ul className="grid items-start gap-4 sm:grid-cols-2">
      {tables.map(([table, list]) => (
        <li key={table} className="overflow-hidden rounded-xl border-2 border-neutral-400">
          <h2 className="bg-marigold flex items-baseline justify-between px-4 py-2 text-3xl font-bold"><span>Table {table}</span><span className="tabular-nums">#{list[0]!.number}</span></h2>
          <ul className="divide-y-2 divide-neutral-300">
            {list.map((o) => <Part key={o.id} order={o} added={isAddition(o, orders)}
              last={!orders.some((x) => x.id !== o.id && x.table === table && x.paidAt === null)} {...rest} />)}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function Part({ order, added, last, onMove, onFail }: Omit<Props, 'orders'> & { order: Order; added: boolean; last: boolean }) {
  const [busy, setBusy] = useState(false);
  const ready = order.status === 'READY';
  const move = async (to: 'READY' | 'DELIVERED') => {
    setBusy(true);
    await onMove(order, to);
    setBusy(false);
  };
  return (
    <li className="flex flex-col gap-3 p-4">
      <p className="flex items-baseline justify-between gap-3 text-lg">
        <strong>{added ? 'Added to this order' : 'Order'}</strong>
        <strong className={ready ? 'text-leaf' : ''}>{ready ? 'Ready' : 'Preparing'}</strong>
      </p>
      <ul className="text-2xl font-semibold">
        {Object.entries(order.items).map(([id, l]) => <li key={id}>{l.qty} × {l.name}</li>)}
      </ul>
      <p className="text-lg">
        <span className="font-bold tabular-nums">₹{order.total}{order.paidAt !== null && ' · Paid'}</span>
        <span className="break-words text-neutral-700">
          {' · '}{order.createdAt?.toDate().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
          {order.customerName && ` · ${order.customerName}`}
        </span>
      </p>
      {ready ? (
        <button disabled={busy} className="btn-xl min-h-20 w-full bg-bottle text-white" onClick={() => move('DELIVERED')}>Delivered</button>
      ) : (
        <button disabled={busy} className="btn-xl min-h-20 w-full bg-leaf text-balance text-white" onClick={() => move('READY')}>
          Mark Ready & Deliver to Table {order.table}
        </button>
      )}
      {order.paidAt === null && <Confirm label="Cancel this" yes="Yes, cancel" onYes={() => cancelOrder(order, last).catch(onFail)} />}
    </li>
  );
}
