import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { itemName, problemText, TEXT } from '../lib/customer-text';
import { place } from '../lib/queue';
import { canSpeak, speak } from '../lib/speech';
import { OrderError, placeOrder, watchMenu, watchOrder, watchQueue, watchShop } from '../lib/store';
import { type Lang, LOW_STOCK, MAX_LINES, MAX_QTY, type MenuItem, type Order, type QueueEntry, type Shop } from '../lib/types';

const ONE_DAY = 24 * 60 * 60 * 1000;
const LANG_KEY = 'chaiflow-customer-language';

/** The orders this phone placed at this table, live. Each customer's phone keeps its own list. */
function useMyOrders(table: number, onError: () => void) {
  const key = `chaiflow-orders-table-${table}`;
  const [ids, setIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '[]') as string[];
    } catch {
      return [];
    }
  });
  const [orders, setOrders] = useState<Record<string, Order>>({});

  useEffect(() => localStorage.setItem(key, JSON.stringify(ids)), [key, ids]);
  useEffect(() => {
    const stop = ids.map((id) => watchOrder(id, (o) => {
      const old = o?.createdAt && Date.now() - o.createdAt.toMillis() > ONE_DAY;
      if (!o || old) setIds((all) => all.filter((x) => x !== id));
      else setOrders((all) => ({ ...all, [id]: o }));
    }, onError));
    return () => stop.forEach((f) => f());
  }, [ids, onError]);

  const mine = ids.map((id) => orders[id]).filter((o) => o !== undefined);
  const finished = (o: Order) => o.status === 'CANCELLED' || (o.status === 'DELIVERED' && o.paidAt !== null);
  /** Adds a new order and drops the ones from an earlier, settled visit. */
  const add = (id: string) => setIds((all) => [...all.filter((x) => !orders[x] || !finished(orders[x])), id]);
  return { mine, add };
}

export default function TablePage() {
  const { tableNumber = '' } = useParams();
  const table = /^\d+$/.test(tableNumber) ? Number(tableNumber) : 0;

  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem(LANG_KEY) === 'te' ? 'te' : 'en'));
  const [sound, setSound] = useState(false); // off until tapped: browsers need a tap before they speak
  const [shop, setShop] = useState<Shop>();
  const [menu, setMenu] = useState<MenuItem[]>();
  const [queue, setQueue] = useState<QueueEntry[]>();
  const [offline, setOffline] = useState(false);
  const failed = useCallback(() => setOffline(true), []);
  const { mine, add } = useMyOrders(table, failed);
  const t = TEXT[lang];

  useEffect(() => {
    const stop = [watchShop(setShop, failed), watchMenu(setMenu, failed)];
    return () => stop.forEach((f) => f());
  }, [failed]);

  // Only followed while the shop is open.
  const open = shop?.open ?? false;
  useEffect(() => (open ? watchQueue(setQueue, failed) : undefined), [open, failed]);

  // Tell the customer when an order moves on.
  const seen = useRef(new Map<string, Order['status']>());
  useEffect(() => {
    for (const o of mine) {
      const before = seen.current.get(o.id);
      seen.current.set(o.id, o.status);
      if (!before || before === o.status) continue;
      if (o.status === 'READY') navigator.vibrate?.([300, 150, 300]);
      if (sound) speak(lang, (l) => (o.status === 'READY' ? TEXT[l].readyAlert(o.table) : TEXT[l][o.status](o.table)));
    }
  }, [mine, sound, lang]);

  const pickLang = (l: Lang) => {
    localStorage.setItem(LANG_KEY, l);
    setLang(l);
  };
  const toggleSound = () => {
    if (!sound) speak(lang, (l) => `${TEXT[l].sound} ${TEXT[l].on}`);
    setSound(!sound);
  };

  const body = () => {
    const note = (title: string, text: string) => (
      <div className="p-6 pt-10">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-2 text-lg text-neutral-700">{text}</p>
      </div>
    );
    if (offline) return note(t.offlineTitle, t.offline);
    if (!shop || !menu) return <p className="p-6 text-lg">{t.loading}</p>;
    if (table < 1 || table > shop.tables) return note(t.noTableTitle, t.noTable);
    return (
      <>
        {shop.open && queue && <Queue queue={queue} mine={mine} lang={lang} />}
        {mine.length > 0 && <MyOrders orders={mine} lang={lang} />}
        {shop.open
          ? <Menu table={table} lang={lang} items={menu.filter((i) => !i.hidden)} onPlaced={(id) => { add(id); window.scrollTo({ top: 0 }); }} />
          : note(t.closedTitle, t.closed)}
      </>
    );
  };

  const option = 'min-h-12 rounded-lg px-3 font-semibold';
  return (
    <div lang={lang}>
      <header className="sticky top-0 z-10 bg-bottle text-white">
        <div className="mx-auto flex max-w-md items-baseline justify-between px-4 pt-3">
          <span className="text-lg font-semibold">ChaiFlow</span>
          <span className="text-2xl font-bold">{t.table} {table || '?'}</span>
        </div>
        <div className="mx-auto flex max-w-md items-center justify-between px-2 pb-1">
          <div role="group" aria-label="Language">
            <button lang="en" aria-pressed={lang === 'en'} onClick={() => pickLang('en')} className={`${option} ${lang === 'en' ? 'underline underline-offset-4' : 'opacity-80'}`}>English</button>
            <button lang="te" aria-pressed={lang === 'te'} onClick={() => pickLang('te')} className={`${option} ${lang === 'te' ? 'underline underline-offset-4' : 'opacity-80'}`}>తెలుగు</button>
          </div>
          {canSpeak && (
            <button aria-pressed={sound} onClick={toggleSound} className={option}>{t.sound}: {sound ? t.on : t.off}</button>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-md">{body()}</main>
    </div>
  );
}

function Queue({ queue, mine, lang }: { queue: QueueEntry[]; mine: Order[]; lang: Lang }) {
  const t = TEXT[lang];
  const { waiting, now, own, before } = place(queue, mine.map((o) => o.id));
  if (own === undefined) return <p className="bg-marigold px-4 py-2 text-center text-lg font-semibold">{t.waiting(waiting)}</p>;
  return (
    <section aria-live="polite" className="bg-marigold px-4 py-3 text-center">
      <dl className="grid grid-cols-2 gap-3">
        {[[t.yourNumber, own], [t.nowPreparing, now]].map(([label, n]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="font-semibold text-balance">{label}</dt>
            <dd className="text-4xl leading-tight font-bold tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xl font-bold">{t.before(before)}</p>
    </section>
  );
}

const PROGRESS = { PREPARING: 1, READY: 2, DELIVERED: 3, CANCELLED: 0 };

function MyOrders({ orders, lang }: { orders: Order[]; lang: Lang }) {
  const t = TEXT[lang];
  const unpaid = orders.filter((o) => o.paidAt === null && o.status !== 'CANCELLED');
  const bill = unpaid.reduce((sum, o) => sum + o.total, 0);
  const ready = orders.find((o) => o.status === 'READY');
  const allPaid = unpaid.length === 0 && orders.some((o) => o.paidAt !== null);
  return (
    <section className="border-b-8 border-neutral-100 pb-4">
      {ready && (
        <p key={ready.id} role="alert" className="ready-flash bg-leaf px-4 py-6 text-center text-2xl font-bold text-balance text-white">
          {t.readyAlert(ready.table)}
        </p>
      )}
      <h1 className="px-4 pt-4 text-xl font-bold">{t.yourOrders}</h1>
      <ul className="divide-y divide-neutral-200 px-4" aria-live="polite">
        {[...orders].reverse().map((o) => (
          <li key={o.id} className="py-3">
            <p className={`flex justify-between gap-3 text-lg font-bold ${o.status === 'CANCELLED' ? 'text-brick' : ''}`}>
              <span>{t[o.status](o.table)}</span><span className="tabular-nums">#{o.number}</span>
            </p>
            {PROGRESS[o.status] > 0 && (
              <div aria-hidden className="mt-1 grid grid-cols-3 gap-1">
                {[1, 2, 3].map((n) => <span key={n} className={`h-1.5 rounded-full ${n <= PROGRESS[o.status] ? 'bg-leaf' : 'bg-neutral-200'}`} />)}
              </div>
            )}
            <div className="mt-1 flex justify-between gap-3 text-lg">
              <span>{Object.values(o.items).map((l) => `${l.qty} × ${itemName(lang, l)}`).join(', ')}</span>
              <span className="shrink-0 tabular-nums">₹{o.total}{o.paidAt !== null && ` · ${t.paid}`}</span>
            </div>
          </li>
        ))}
      </ul>
      {bill > 0 && (
        <div className="mx-4 mt-2 rounded-xl bg-neutral-100 p-4">
          <p className="flex justify-between text-xl font-bold"><span>{t.bill}</span><span className="tabular-nums">₹{bill}</span></p>
          <p className="mt-1">{t.payLater}</p>
        </div>
      )}
      {allPaid && <p className="mx-4 mt-2 text-xl font-bold text-leaf">{t.thanks}</p>}
    </section>
  );
}

function Menu({ table, lang, items, onPlaced }: { table: number; lang: Lang; items: MenuItem[]; onPlaced: (id: string) => void }) {
  const t = TEXT[lang];
  const [wanted, setWanted] = useState<Record<string, number>>({});
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<(l: Lang) => string>();

  // Stock can drop while the customer is choosing, so never keep more than what is left.
  const cart = items
    .map((item) => ({ item, qty: Math.min(wanted[item.id] ?? 0, item.stock) }))
    .filter((l) => l.qty > 0);
  const total = cart.reduce((sum, l) => sum + l.item.price * l.qty, 0);

  const place = async () => {
    setBusy(true);
    setProblem(undefined);
    try {
      const id = await placeOrder(table, name, cart);
      setWanted({});
      onPlaced(id);
    } catch (e) {
      setProblem(() => (l: Lang) => (e instanceof OrderError ? problemText(l, e.problem) : TEXT[l].notSent));
    }
    setBusy(false);
  };

  return (
    <section className="px-4 pt-4 pb-40">
      <h2 className="text-xl font-bold">{t.menu}</h2>
      {items.length === 0 && <p className="py-8 text-lg">{t.emptyMenu}</p>}
      <ul className="divide-y divide-neutral-200">
        {items.map((item) => {
          const label = itemName(lang, item);
          const qty = Math.min(wanted[item.id] ?? 0, item.stock);
          const change = (by: number) => setWanted((s) => ({ ...s, [item.id]: qty + by }));
          const soldOut = item.stock === 0;
          const full = qty >= Math.min(item.stock, MAX_QTY) || (qty === 0 && cart.length >= MAX_LINES);
          return (
            <li key={item.id} className="flex items-center gap-3 py-4">
              <div className={`min-w-0 flex-1 ${soldOut ? 'text-neutral-500' : ''}`}>
                <h3 className="text-lg font-semibold break-words">{label}</h3>
                <p className="text-lg tabular-nums">₹{item.price}</p>
                {!soldOut && (
                  <p className={item.stock <= LOW_STOCK ? 'mt-1 inline-block rounded-md bg-marigold px-2 py-0.5 text-sm font-semibold' : 'text-sm text-neutral-600'}>
                    {item.stock <= LOW_STOCK ? t.onlyLeft(item.stock) : t.left(item.stock)}
                  </p>
                )}
              </div>
              {soldOut ? (
                <span className="rounded-md bg-neutral-200 px-3 py-2 font-semibold text-neutral-700">{t.soldOut}</span>
              ) : (
                <div className="flex items-center">
                  <Step label={t.less(label)} disabled={qty === 0} onClick={() => change(-1)}>−</Step>
                  <span className="w-10 text-center text-xl font-bold tabular-nums" aria-live="polite">{qty}</span>
                  <Step label={t.more(label)} disabled={full} onClick={() => change(1)}>+</Step>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {items.length > 0 && (
        <label className="mt-4 block">
          <span className="font-medium">{t.yourName}</span>
          <input
            className="mt-1 h-12 w-full rounded-lg border border-neutral-400 px-3 text-lg"
            value={name} maxLength={40} autoComplete="given-name" onChange={(e) => setName(e.target.value)}
          />
        </label>
      )}

      <div className="fixed inset-x-0 bottom-0 border-t border-neutral-200 bg-white p-4">
        <div className="mx-auto max-w-md">
          {problem && <p role="alert" className="mb-2 font-semibold text-brick">{problem(lang)}</p>}
          <button
            onClick={place} disabled={busy || cart.length === 0}
            className="flex min-h-14 w-full items-center justify-between rounded-xl bg-bottle px-5 text-lg font-bold text-white disabled:bg-neutral-300 disabled:text-neutral-700"
          >
            <span>{busy ? t.sending : cart.length === 0 ? t.choose : t.place}</span>
            {total > 0 && <span className="tabular-nums">₹{total}</span>}
          </button>
        </div>
      </div>
    </section>
  );
}

function Step({ label, ...props }: { label: string; disabled: boolean; onClick: () => void; children: string }) {
  return (
    <button aria-label={label} {...props}
      className="size-12 rounded-full border-2 border-bottle text-2xl leading-none font-bold text-bottle disabled:border-neutral-300 disabled:text-neutral-400" />
  );
}
