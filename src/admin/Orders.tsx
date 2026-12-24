import { useState } from 'react';
import { cancelOrder } from '../lib/store';
import type { Order } from '../lib/types';
import Confirm from './Confirm';

type Props = {
  orders: Order[];
  onMove: (order: Order, to: 'READY' | 'DELIVERED') => Promise<void>;
  onFail: () => void;
};

export default function Orders({ orders, ...rest }: Props) {
  if (orders.length === 0) return <p className="py-10 text-xl">Nothing to prepare. New orders appear here and are read out loud.</p>;
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {orders.map((o) => <Card key={o.id} order={o} {...rest} />)}
    </ul>
  );
}

function Card({ order, onMove, onFail }: Omit<Props, 'orders'> & { order: Order }) {
  const [busy, setBusy] = useState(false);
  const ready = order.status === 'READY';
  const move = async (to: 'READY' | 'DELIVERED') => {
    setBusy(true);
    await onMove(order, to);
    setBusy(false);
  };
  return (
    <li className="flex flex-col overflow-hidden rounded-xl border-2 border-neutral-400">
      <div className={`flex items-center justify-between px-4 py-2 ${ready ? 'bg-leaf text-white' : 'bg-marigold'}`}>
        <h2 className="text-3xl font-bold">Table {order.table}</h2>
        <span className="text-lg font-bold">{ready ? 'Ready' : 'Preparing'}</span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <p className="text-neutral-700">
          {order.createdAt?.toDate().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
          {order.customerName && <span className="break-words"> · {order.customerName}</span>}
        </p>
        <ul className="flex-1 text-2xl font-semibold">
          {Object.entries(order.items).map(([id, l]) => <li key={id}>{l.qty} × {l.name}</li>)}
        </ul>
        <p className="text-2xl font-bold tabular-nums">₹{order.total}{order.paidAt !== null && ' · Paid'}</p>
        {ready ? (
          <button disabled={busy} className="btn-xl min-h-20 w-full bg-bottle text-white" onClick={() => move('DELIVERED')}>Delivered</button>
        ) : (
          <button disabled={busy} className="btn-xl min-h-20 w-full bg-leaf text-white" onClick={() => move('READY')}>
            Mark Ready & Deliver to Table {order.table}
          </button>
        )}
        {order.paidAt === null && <Confirm label="Cancel order" yes="Yes, cancel" onYes={() => cancelOrder(order).catch(onFail)} />}
      </div>
    </li>
  );
}
