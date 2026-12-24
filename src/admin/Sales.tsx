import { useEffect, useState } from 'react';
import { watchSales } from '../lib/store';
import type { Order } from '../lib/types';

/** Local date as YYYY-MM-DD, the format a date input uses. */
const dayString = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export default function Sales({ unpaid }: { unpaid: number }) {
  const [picked, setPicked] = useState<string>(); // undefined follows today, also past midnight
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 60_000);
    return () => clearInterval(timer);
  }, []);
  const today = dayString(new Date());
  const day = picked ?? today;
  const [result, setResult] = useState<{ day: string; orders?: Order[] }>();

  useEffect(() => {
    const from = new Date(`${day}T00:00`);
    const to = new Date(from);
    to.setDate(to.getDate() + 1);
    return watchSales(from, to, (orders) => setResult({ day, orders }), () => setResult({ day }));
  }, [day]);

  const orders = result?.day === day ? result.orders : undefined;
  const items = new Map<string, { qty: number; money: number }>();
  for (const l of (orders ?? []).flatMap((o) => Object.values(o.items))) {
    const sum = items.get(l.name) ?? { qty: 0, money: 0 };
    items.set(l.name, { qty: sum.qty + l.qty, money: sum.money + l.qty * l.price });
  }
  const rows = [...items].sort(([, a], [, b]) => b.money - a.money);
  const figures = orders && [
    ['Money received', rupees(orders.reduce((sum, o) => sum + o.total, 0))],
    ['Paid orders', String(orders.length)],
    ['Items sold', String(rows.reduce((sum, [, r]) => sum + r.qty, 0))],
  ];

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-2xl font-bold">{day === today ? "Today's sales" : 'Sales'}</h2>
        <label className="text-lg font-medium">Day
          <input type="date" max={today} value={day} onChange={(e) => setPicked(e.target.value === today ? undefined : e.target.value || undefined)}
            className="ml-3 h-14 rounded-xl border-2 border-neutral-500 px-3 text-xl" />
        </label>
      </div>
      {!figures ? (
        <p className="py-8 text-xl">{result?.day === day ? 'Could not load the sales. Please check the internet and reload.' : 'Loading…'}</p>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
            {figures.map(([label, value], i) => (
              <div key={label} className={i === 0 ? 'col-span-2 sm:col-span-1' : ''}>
                <dt className="text-lg text-neutral-700">{label}</dt>
                <dd className="text-4xl font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {day === today && unpaid > 0 && <p className="mt-4 text-lg">{rupees(unpaid)} more is in unpaid bills, not counted here.</p>}
          {rows.length > 0 && (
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
          )}
        </>
      )}
    </>
  );
}
