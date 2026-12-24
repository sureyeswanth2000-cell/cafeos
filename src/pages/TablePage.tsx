import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { OrderError, placeOrder, watchMenu, watchOrder, watchShop } from '../lib/store';
import { LOW_STOCK, MAX_LINES, MAX_QTY, type MenuItem, type Order, type Shop } from '../lib/types';

const ONE_DAY = 24 * 60 * 60 * 1000;

export default function TablePage() {
  const { tableNumber = '' } = useParams();
  const table = /^\d+$/.test(tableNumber) ? Number(tableNumber) : 0;
  const key = `chaiflow-order-table-${table}`;

  const [shop, setShop] = useState<Shop>();
  const [menu, setMenu] = useState<MenuItem[]>();
  const [offline, setOffline] = useState(false);
  const [orderId, setOrderId] = useState(() => localStorage.getItem(key));
  const [order, setOrder] = useState<Order>();

  useEffect(() => {
    const failed = () => setOffline(true);
    const stop = [watchShop(setShop, failed), watchMenu(setMenu, failed)];
    return () => stop.forEach((f) => f());
  }, []);

  const forget = () => {
    localStorage.removeItem(key);
    setOrderId(null);
    setOrder(undefined);
  };

  useEffect(() => {
    if (!orderId) return;
    return watchOrder(orderId, (o) => {
      const old = o?.createdAt && Date.now() - o.createdAt.toMillis() > ONE_DAY;
      if (!o || old) forget();
      else setOrder(o);
    }, () => setOffline(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  const header = (
    <header className="sticky top-0 z-10 flex items-baseline justify-between bg-bottle px-4 py-3 text-white">
      <span className="text-lg font-semibold">ChaiFlow</span>
      <span className="text-2xl font-bold">Table {table || '?'}</span>
    </header>
  );
  const note = (title: string, text: string) => (
    <>
      {header}
      <main className="mx-auto max-w-md p-6 pt-12">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-2 text-lg text-neutral-700">{text}</p>
      </main>
    </>
  );

  if (offline) return note('Could not connect', 'Please check your internet and reload this page.');
  if (orderId) return <>{header}{order ? <OrderStatus order={order} onDone={forget} /> : <p className="p-6 text-lg">Loading your order…</p>}</>;
  if (!shop || !menu) return <>{header}<p className="p-6 text-lg">Loading the menu…</p></>;
  if (table < 1 || table > shop.tables) return note('Table not found', 'Please scan the QR code on your table again.');
  if (!shop.open) return note('We are closed right now', 'Orders start when the shop opens.');

  return (
    <>
      {header}
      <Menu
        table={table}
        items={menu.filter((i) => !i.hidden)}
        onPlaced={(id) => {
          localStorage.setItem(key, id);
          setOrderId(id);
        }}
      />
    </>
  );
}

function Menu({ table, items, onPlaced }: { table: number; items: MenuItem[]; onPlaced: (id: string) => void }) {
  const [wanted, setWanted] = useState<Record<string, number>>({});
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Stock can drop while the customer is choosing, so never keep more than what is left.
  const cart = items
    .map((item) => ({ item, qty: Math.min(wanted[item.id] ?? 0, item.stock) }))
    .filter((l) => l.qty > 0);
  const total = cart.reduce((sum, l) => sum + l.item.price * l.qty, 0);
  const count = cart.reduce((sum, l) => sum + l.qty, 0);

  const place = async () => {
    setBusy(true);
    setError('');
    try {
      onPlaced(await placeOrder(table, name, cart));
    } catch (e) {
      setError(e instanceof OrderError ? e.message : 'The order was not sent. Please check your internet and try again.');
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-md px-4 pb-40">
      <h1 className="sr-only">Menu</h1>
      {items.length === 0 && <p className="py-8 text-lg">The menu is empty right now.</p>}
      <ul className="divide-y divide-neutral-200">
        {items.map((item) => {
          const qty = Math.min(wanted[item.id] ?? 0, item.stock);
          const change = (by: number) => setWanted((s) => ({ ...s, [item.id]: qty + by }));
          const soldOut = item.stock === 0;
          const full = qty >= Math.min(item.stock, MAX_QTY) || (qty === 0 && cart.length >= MAX_LINES);
          return (
            <li key={item.id} className="flex items-center gap-3 py-4">
              <div className={`min-w-0 flex-1 ${soldOut ? 'text-neutral-500' : ''}`}>
                <h2 className="text-lg font-semibold break-words">{item.name}</h2>
                <p className="text-lg tabular-nums">₹{item.price}</p>
                {!soldOut && (
                  <p className={item.stock <= LOW_STOCK ? 'mt-1 inline-block rounded-md bg-marigold px-2 py-0.5 text-sm font-semibold' : 'text-sm text-neutral-600'}>
                    {item.stock <= LOW_STOCK ? `Only ${item.stock} left!` : `${item.stock} left`}
                  </p>
                )}
              </div>
              {soldOut ? (
                <span className="rounded-md bg-neutral-200 px-3 py-2 font-semibold text-neutral-700">Sold Out</span>
              ) : (
                <div className="flex items-center">
                  <Step label={`One less ${item.name}`} disabled={qty === 0} onClick={() => change(-1)}>−</Step>
                  <span className="w-10 text-center text-xl font-bold tabular-nums" aria-live="polite">{qty}</span>
                  <Step label={`One more ${item.name}`} disabled={full} onClick={() => change(1)}>+</Step>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {items.length > 0 && (
        <label className="mt-4 block">
          <span className="font-medium">Your name (optional)</span>
          <input
            className="mt-1 h-12 w-full rounded-lg border border-neutral-400 px-3 text-lg"
            value={name} maxLength={40} autoComplete="given-name" onChange={(e) => setName(e.target.value)}
          />
        </label>
      )}

      <div className="fixed inset-x-0 bottom-0 border-t border-neutral-200 bg-white p-4">
        <div className="mx-auto max-w-md">
          {error && <p role="alert" className="mb-2 font-semibold text-brick">{error}</p>}
          <button
            onClick={place} disabled={busy || count === 0}
            className="flex h-14 w-full items-center justify-between rounded-xl bg-bottle px-5 text-lg font-bold text-white disabled:bg-neutral-300 disabled:text-neutral-700"
          >
            <span>{busy ? 'Sending…' : count === 0 ? 'Choose something to order' : 'Place Order'}</span>
            {count > 0 && <span className="tabular-nums">₹{total}</span>}
          </button>
        </div>
      </div>
    </main>
  );
}

function Step({ label, ...props }: { label: string; disabled: boolean; onClick: () => void; children: string }) {
  return (
    <button aria-label={label} {...props}
      className="size-12 rounded-full border-2 border-bottle text-2xl leading-none font-bold text-bottle disabled:border-neutral-300 disabled:text-neutral-400" />
  );
}

const STEPS = ['PENDING_PAYMENT', 'PREPARING', 'READY', 'DELIVERED'] as const;

function OrderStatus({ order, onDone }: { order: Order; onDone: () => void }) {
  const { status, table } = order;
  const labels = {
    PENDING_PAYMENT: 'Waiting for payment confirmation',
    PREPARING: 'Preparing your order...',
    READY: `Ready! Bringing to Table ${table}`,
    DELIVERED: 'Delivered',
  };
  const at = STEPS.indexOf(status as (typeof STEPS)[number]);

  useEffect(() => {
    if (status === 'READY') navigator.vibrate?.([300, 150, 300]);
  }, [status]);

  return (
    <main>
      {status === 'READY' && (
        <p role="alert" className="ready-flash bg-leaf px-4 py-8 text-center text-3xl font-bold text-balance text-white">
          Order Ready! Delivering to Table {table}.
        </p>
      )}
      <div className="mx-auto max-w-md p-4">
        {status === 'CANCELLED' ? (
          <div role="status" className="py-6">
            <h1 className="text-2xl font-bold">This order was cancelled</h1>
            <p className="mt-2 text-lg">Please ask at the counter if this is a mistake.</p>
          </div>
        ) : (
          <>
            <h1 className="sr-only">Your order</h1>
            <ol className="py-4" aria-live="polite">
              {STEPS.map((s, i) => (
                <li key={s} aria-current={i === at ? 'step' : undefined}
                  className={`flex items-center gap-3 py-3 text-xl ${i === at ? 'font-bold' : i < at ? 'text-neutral-600' : 'text-neutral-500'}`}>
                  <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-full text-base font-bold ${i < at || status === 'DELIVERED' ? 'bg-leaf text-white' : i === at ? 'bg-marigold' : 'border-2 border-neutral-300'}`}>
                    {(i < at || status === 'DELIVERED') && '✓'}
                  </span>
                  {labels[s]}
                </li>
              ))}
            </ol>
            {status === 'PENDING_PAYMENT' && (
              <p className="rounded-xl bg-neutral-100 p-4 text-lg">Please pay <strong>₹{order.total}</strong> at the counter.</p>
            )}
          </>
        )}

        <h2 className="mt-6 text-lg font-bold">Your items</h2>
        <ul className="mt-1 divide-y divide-neutral-200 text-lg">
          {Object.entries(order.items).map(([id, l]) => (
            <li key={id} className="flex justify-between py-2">
              <span>{l.qty} × {l.name}</span>
              <span className="tabular-nums">₹{l.price * l.qty}</span>
            </li>
          ))}
          <li className="flex justify-between py-2 font-bold"><span>Total</span><span className="tabular-nums">₹{order.total}</span></li>
        </ul>

        {(status === 'DELIVERED' || status === 'CANCELLED') && (
          <button onClick={onDone} className="mt-6 h-14 w-full rounded-xl bg-bottle text-lg font-bold text-white">Order again</button>
        )}
      </div>
    </main>
  );
}
