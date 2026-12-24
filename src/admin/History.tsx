import { useEffect, useState } from 'react';
import { watchSales } from '../lib/store';
import { billTotal, dayStart, paidTogether } from '../lib/tables';
import type { Order } from '../lib/types';

const PERIODS = ['One day', 'One week', 'Custom'] as const;
type Period = (typeof PERIODS)[number];

const two = (n: number) => String(n).padStart(2, '0');
/** YYYY-MM-DD in local time, the format a date input uses. */
const dateValue = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const when = (d: Date) => d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const nextDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);

export default function History({ unpaid }: { unpaid: number }) {
  const [period, setPeriod] = useState<Period>('One day');
  const [pickedDay, setPickedDay] = useState<string>(); // undefined follows today, also past midnight
  const [custom, setCustom] = useState(() => ({ from: `${dateValue(new Date())}T00:00`, to: `${dateValue(new Date())}T23:59` }));
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(timer);
  }, []);

  const today = dateValue(new Date());
  const day = pickedDay ?? today;
  let from: Date;
  let to: Date; // not included
  if (period === 'One day') {
    from = new Date(`${day}T00:00`);
    to = nextDay(from);
  } else if (period === 'One week') {
    from = dayStart(6);
    to = nextDay(new Date());
  } else {
    from = new Date(custom.from);
    to = new Date(new Date(custom.to).getTime() + 60_000); // include the last minute chosen
  }
  const start = from.getTime();
  const end = to.getTime();
  const valid = start < end; // also false when a date is empty
  const key = `${start}-${end}`;

  const [result, setResult] = useState<{ key: string; orders?: Order[] }>();
  useEffect(() => {
    if (!valid) return;
    return watchSales(new Date(start), new Date(end), (orders) => setResult({ key, orders }), () => setResult({ key }));
  }, [start, end, valid, key]);

  const input = 'mt-1 block h-14 w-full rounded-xl border-2 border-neutral-500 px-3 text-lg';
  return (
    <>
      <h2 className="text-2xl font-bold">Sales history</h2>
      <div role="group" aria-label="Period" className="mt-3 grid grid-cols-3 gap-2">
        {PERIODS.map((p) => (
          <button key={p} aria-pressed={p === period} onClick={() => setPeriod(p)}
            className={`min-h-16 rounded-xl border-2 border-bottle px-2 text-lg font-bold ${p === period ? 'bg-bottle text-white' : 'text-bottle'}`}>{p}</button>
        ))}
      </div>
      <div className="mt-3 max-w-xl">
        {period === 'One day' && (
          <label className="block text-lg font-medium">Day
            <input type="date" className={input} max={today} value={day}
              onChange={(e) => setPickedDay(!e.target.value || e.target.value === today ? undefined : e.target.value)} />
          </label>
        )}
        {period === 'One week' && <p className="text-lg">Last 7 days, including today.</p>}
        {period === 'Custom' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-lg font-medium">From
              <input type="datetime-local" className={input} value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
            </label>
            <label className="block text-lg font-medium">To
              <input type="datetime-local" className={input} value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
            </label>
          </div>
        )}
      </div>

      {!valid ? (
        <p className="py-8 text-xl font-semibold text-brick">Choose a “From” time that is before the “To” time.</p>
      ) : result?.key !== key ? (
        <p className="py-8 text-xl">Loading…</p>
      ) : !result.orders ? (
        <p className="py-8 text-xl">Could not load the sales. Please check the internet and reload.</p>
      ) : (
        <Report orders={result.orders} />
      )}
      {unpaid > 0 && valid && end > Date.now() && <p className="mt-4 text-lg">{rupees(unpaid)} more is in unpaid bills, not counted here.</p>}
    </>
  );
}

function Report({ orders }: { orders: Order[] }) {
  const items = new Map<string, { qty: number; money: number }>();
  for (const l of orders.flatMap((o) => Object.values(o.items))) {
    const sum = items.get(l.name) ?? { qty: 0, money: 0 };
    items.set(l.name, { qty: sum.qty + l.qty, money: sum.money + l.qty * l.price });
  }
  const rows = [...items].sort(([, a], [, b]) => b.money - a.money);
  const bills = paidTogether(orders).reverse(); // newest first
  const figures = [
    ['Money received', rupees(billTotal(orders))],
    ['Paid orders', String(bills.length)],
    ['Items sold', String(rows.reduce((sum, [, r]) => sum + r.qty, 0))],
  ];
  return (
    <>
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
        {figures.map(([label, value], i) => (
          <div key={label} className={i === 0 ? 'col-span-2 sm:col-span-1' : ''}>
            <dt className="text-lg text-neutral-700">{label}</dt>
            <dd className="text-4xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {orders.length > 0 && (
        <>
          <table className="mt-6 w-full text-xl">
            <thead>
              <tr className="border-b-2 border-neutral-400 text-left text-lg">
                <th className="py-2">Item</th><th className="text-right">Sold</th><th className="text-right">Money</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([name, r]) => (
                <tr key={name} className="border-b border-neutral-200 tabular-nums">
                  <td className="py-3">{name}</td><td className="text-right">{r.qty}</td><td className="text-right">{rupees(r.money)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3 className="mt-8 text-xl font-bold">Paid orders</h3>
          <ul className="divide-y divide-neutral-200">
            {bills.map((bill) => {
              const { id, number, table, paidAt } = bill[0]!;
              const names = [...new Set(bill.map((o) => o.customerName).filter(Boolean))].join(', ');
              return (
                <li key={id} className="py-3 text-lg">
                  <p className="flex justify-between gap-3 font-semibold"><span>#{number} · Table {table}</span><span className="tabular-nums">{rupees(billTotal(bill))}</span></p>
                  <p>{bill.flatMap((o) => Object.values(o.items)).map((l) => `${l.qty} × ${l.name}`).join(', ')}</p>
                  <p className="text-neutral-700">{paidAt && when(paidAt.toDate())}{names && ` · ${names}`}</p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
