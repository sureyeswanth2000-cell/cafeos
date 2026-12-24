import { useState } from 'react';
import { closeUnpaid } from '../lib/store';
import type { Order } from '../lib/types';
import Confirm from './Confirm';

type Props = { orders: Order[]; onPaid: (table: number, orders: Order[]) => Promise<void>; onFail: () => void };

/** One bill per table, covering every order it has not paid for yet. */
export default function Bills({ orders, ...rest }: Props) {
  const tables = [...Map.groupBy(orders, (o) => o.table)].sort(([a], [b]) => a - b);
  if (tables.length === 0) return <p className="py-10 text-xl">No unpaid bills.</p>;
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {tables.map(([table, list]) => <Bill key={table} table={table} orders={list} {...rest} />)}
    </ul>
  );
}

function Bill({ table, orders, onPaid, onFail }: Props & { table: number }) {
  const [busy, setBusy] = useState(false);
  const total = orders.reduce((sum, o) => sum + o.total, 0);
  const waiting = orders.filter((o) => o.status !== 'DELIVERED').length;
  const names = [...new Set(orders.map((o) => o.customerName).filter(Boolean))].join(', ');
  return (
    <li className="flex flex-col gap-3 rounded-xl border-2 border-neutral-400 p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-3xl font-bold">Table {table}</h2>
        <span className="text-3xl font-bold tabular-nums">₹{total}</span>
      </div>
      <p className="text-lg">
        Order {[...new Set(orders.map((o) => `#${o.number}`))].join(', ')}{names && ` · ${names}`}
        {waiting > 0 && <strong className="block text-brick">{waiting} not delivered yet</strong>}
      </p>
      <ul className="flex-1 text-xl">
        {orders.flatMap((o) => Object.entries(o.items).map(([id, l]) => (
          <li key={o.id + id} className="flex justify-between"><span>{l.qty} × {l.name}</span><span className="tabular-nums">₹{l.qty * l.price}</span></li>
        )))}
      </ul>
      <button disabled={busy} className="btn-xl min-h-20 w-full bg-leaf text-white" onClick={async () => {
        setBusy(true);
        await onPaid(table, orders);
        setBusy(false);
      }}>Payment Received ₹{total}</button>
      {waiting === 0 && <Confirm label="Left without paying" yes="Close bill" onYes={() => closeUnpaid(table, orders).catch(onFail)} />}
    </li>
  );
}
