import { useState } from 'react';
import { cancelOrder } from '../lib/store';
import type { Order } from '../lib/types';

const STATUS = {
  PENDING_PAYMENT: { label: 'Payment pending', style: 'bg-marigold text-neutral-900' },
  PREPARING: { label: 'Preparing', style: 'bg-sky-800 text-white' },
  READY: { label: 'Ready', style: 'bg-leaf text-white' },
};

type Props = {
  orders: Order[];
  onMove: (order: Order, to: 'PREPARING' | 'READY' | 'DELIVERED') => Promise<void>;
  onFail: () => void;
};

export default function Orders({ orders, ...rest }: Props) {
  if (orders.length === 0) return <p className="py-10 text-xl">No open orders. New orders appear here and are read out loud.</p>;
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {orders.map((o) => <Card key={o.id} order={o} {...rest} />)}
    </ul>
  );
}

function Card({ order, onMove, onFail }: Omit<Props, 'orders'> & { order: Order }) {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const status = STATUS[order.status as keyof typeof STATUS];
  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    await work();
    setBusy(false);
  };
  const big = 'btn-xl min-h-20 w-full text-white';

  return (
    <li className="flex flex-col overflow-hidden rounded-xl border-2 border-neutral-400">
      <div className={`flex items-center justify-between px-4 py-2 ${status.style}`}>
        <h2 className="text-3xl font-bold">Table {order.table}</h2>
        <span className="text-lg font-bold">{status.label}</span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <p className="text-neutral-700">
          {order.createdAt?.toDate().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
          {order.customerName && <span className="break-words"> · {order.customerName}</span>}
        </p>
        <ul className="flex-1 text-2xl font-semibold">
          {Object.entries(order.items).map(([id, l]) => <li key={id}>{l.qty} × {l.name}</li>)}
        </ul>
        <p className="text-2xl font-bold tabular-nums">₹{order.total}</p>

        {order.status === 'PENDING_PAYMENT' && (
          <>
            <button disabled={busy} className={`${big} bg-leaf`} onClick={() => act(() => onMove(order, 'PREPARING'))}>Payment Received</button>
            {!asking ? (
              <button className="min-h-12 text-lg text-brick underline" onClick={() => setAsking(true)}>Cancel order</button>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <button disabled={busy} className="btn-xl bg-brick text-white" onClick={() => act(() => cancelOrder(order).catch(onFail))}>Yes, cancel</button>
                <button className="btn-xl border-2 border-neutral-400" onClick={() => setAsking(false)}>Keep it</button>
              </div>
            )}
          </>
        )}
        {order.status === 'PREPARING' && (
          <button disabled={busy} className={`${big} bg-sky-800`} onClick={() => act(() => onMove(order, 'READY'))}>
            Mark Ready & Deliver to Table {order.table}
          </button>
        )}
        {order.status === 'READY' && (
          <button disabled={busy} className={`${big} bg-bottle`} onClick={() => act(() => onMove(order, 'DELIVERED'))}>Delivered</button>
        )}
      </div>
    </li>
  );
}
