import { signOut } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { auth } from '../lib/auth';
import { say } from '../lib/messages';
import { canListen, canSpeak, hasVoice, listen, onVoicesChanged, speak } from '../lib/speech';
import { payBill, setOpen, setStatus, setStock, watchOpenOrders, watchMenu, watchShop } from '../lib/store';
import { billTotal, isAddition } from '../lib/tables';
import { type Lang, LOW_STOCK, type MenuItem, type Order, type Role, type Shop } from '../lib/types';
import { parseCommand } from '../lib/voice';
import Bills from './Bills';
import History from './History';
import MenuEditor from './MenuEditor';
import Orders from './Orders';
import Staff from './Staff';
import Stock from './Stock';
import Tables from './Tables';

const TABS = ['Orders', 'Bills', 'History', 'Stock', 'Menu', 'Tables', 'Staff'] as const;
type Tab = (typeof TABS)[number];

export default function Dashboard({ role }: { role: Role }) {
  const isOwner = role === 'owner';
  const [tab, setTab] = useState<Tab>('Orders');
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('chaiflow-voice') === 'te' ? 'te' : 'en'));
  const [shop, setShop] = useState<Shop>();
  const [menu, setMenu] = useState<MenuItem[]>();
  const [orders, setOrders] = useState<Order[]>();
  const [notice, setNotice] = useState<{ text: string; bad?: boolean }>();
  const [soundOn, setSoundOn] = useState(false);
  const [listening, setListening] = useState(false);
  const [, voicesChanged] = useState(0);

  // Subscriptions live as long as the page, so they read the current values from here.
  const latest = useRef({ lang, shop, menu, orders });
  latest.current = { lang, shop, menu, orders };
  const announce = useCallback((message: (l: Lang) => string) => speak(latest.current.lang, message), []);
  const fail = useCallback(() => {
    setNotice({ text: say.failed('en'), bad: true });
    announce(say.failed);
  }, [announce]);

  useEffect(() => onVoicesChanged(() => voicesChanged((n) => n + 1)), []);
  useEffect(() => localStorage.setItem('chaiflow-voice', lang), [lang]);

  useEffect(() => {
    const lost = () => setNotice({ text: 'Lost the connection. Please reload this page.', bad: true });
    let known: Set<string> | undefined; // orders already on screen are not announced again
    let stock: Map<string, number> | undefined;
    const stop = [
      watchShop(setShop, lost),
      watchOpenOrders((list) => {
        for (const o of list) {
          if (known && !known.has(o.id) && o.status === 'PREPARING') {
            const bill = billTotal(list.filter((x) => x.table === o.table && x.paidAt === null));
            announce((l) => (isAddition(o, list) ? say.added(l, o, bill) : say.newOrder(l, o)));
          }
        }
        known = new Set([...(known ?? []), ...list.map((o) => o.id)]);
        setOrders(list);
      }, lost),
      watchMenu((items) => {
        for (const i of items) {
          const before = stock?.get(i.id);
          if (before === undefined || i.hidden || !latest.current.shop?.open) continue;
          if (before > 0 && i.stock === 0) announce((l) => say.soldOut(l, i));
          else if (before > LOW_STOCK && i.stock <= LOW_STOCK) announce((l) => say.lowStock(l, i));
        }
        stock = new Map(items.map((i) => [i.id, i.stock]));
        setMenu(items);
      }, lost),
    ];
    return () => stop.forEach((f) => f());
  }, [announce]);

  // Keep the counter phone's screen on. Browsers release the lock when the page is hidden.
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    const keepOn = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock?.request('screen');
      } catch {
        // Low battery or unsupported: the owner can change the phone's own screen timeout.
      }
    };
    void keepOn();
    document.addEventListener('visibilitychange', keepOn);
    return () => {
      document.removeEventListener('visibilitychange', keepOn);
      void lock?.release();
    };
  }, []);

  const move = useCallback(async (order: Order, to: 'READY' | 'DELIVERED') => {
    try {
      await setStatus(order.id, to);
      if (to === 'READY') announce((l) => say.ready(l, order.table));
    } catch {
      fail();
    }
  }, [announce, fail]);

  const pay = useCallback(async (table: number, bill: Order[]) => {
    try {
      await payBill(table, bill);
      announce((l) => say.paid(l, table, billTotal(bill)));
    } catch {
      fail();
    }
  }, [announce, fail]);

  const saveStock = useCallback(async (updates: { id: string; stock: number }[]) => {
    try {
      await setStock(updates);
      return true;
    } catch {
      fail();
      return false;
    }
  }, [fail]);

  const run = async (text: string) => {
    const { menu: items = [], orders: open = [] } = latest.current;
    const command = parseCommand(text, items);
    setNotice({ text: `Heard: “${text}”` });

    if (command.type === 'paid' || command.type === 'ready') {
      const matches = open.filter((o) => (command.by === 'table' ? o.table : o.number) === command.number && (command.type === 'paid' ? o.paidAt === null : o.status === 'PREPARING'));
      if (command.type === 'paid' && matches.length > 0) return pay(matches[0]!.table, matches); // the whole bill
      if (matches.length === 1) return move(matches[0]!, 'READY');
      const problem = matches.length === 0 ? say.noMatch : say.several;
      setNotice({ text: `Heard: “${text}”. ${problem('en', command)}`, bad: true });
      return announce((l) => problem(l, command));
    }
    if (command.type === 'openOrders') {
      return announce((l) => say.openOrders(l, open.filter((o) => o.status === 'PREPARING')));
    }
    if (command.type === 'stock') {
      const unclear = command.unclear.length > 0 ? ` Not understood: ${command.unclear.join(', ')}.` : '';
      if (unclear) setNotice({ text: `Heard: “${text}”.${unclear}`, bad: true });
      if (command.updates.length > 0) {
        if (!(await saveStock(command.updates))) return;
        const set = command.updates.map((u) => ({ item: items.find((i) => i.id === u.id)!, stock: u.stock }));
        announce((l) => say.stockSet(l, set));
      }
      if (unclear) announce(say.notUnderstood);
      return;
    }
    setNotice({ text: `Heard: “${text}”. ${say.notUnderstood('en')}`, bad: true });
    announce(say.notUnderstood);
  };

  const stopListening = useRef(() => {});
  useEffect(() => () => stopListening.current(), []);
  const mic = () => {
    if (listening) return stopListening.current();
    setNotice(undefined);
    setListening(true);
    stopListening.current = listen(lang, {
      heard: (text) => void run(text),
      error: (text) => setNotice({ text, bad: true }),
      end: () => setListening(false),
    });
  };

  const toggleShop = async () => {
    const open = !shop?.open;
    setSoundOn(true);
    if (open) {
      setTab('Stock');
      announce(say.goodMorning); // must start inside the tap, or mobile browsers block it
    }
    try {
      await setOpen(open);
    } catch {
      fail();
    }
  };

  if (!shop || !menu || !orders) {
    return <p className={`p-6 text-lg ${notice?.bad ? 'font-semibold text-brick' : ''}`}>{notice?.text ?? 'Loading…'}</p>;
  }

  const toServe = orders.filter((o) => o.status !== 'DELIVERED');
  const unpaid = orders.filter((o) => o.paidAt === null);
  const badge: Partial<Record<Tab, number>> = { Orders: toServe.length, Bills: new Set(unpaid.map((o) => o.table)).size };

  return (
    <div className="mx-auto max-w-5xl pb-44 print:max-w-none print:pb-0">
      {shop.open && (
        <dl aria-label="Waiting now" className="sticky top-0 z-10 grid grid-cols-3 bg-marigold text-center print:hidden">
          {[['Waiting', toServe.filter((o) => o.status === 'PREPARING').length], ['Ready', toServe.filter((o) => o.status === 'READY').length], ['Unpaid tables', badge.Bills]].map(([label, n]) => (
            <div key={label} className="flex flex-col-reverse py-2">
              <dt className="font-semibold">{label}</dt>
              <dd className="text-3xl leading-tight font-bold tabular-nums">{n}</dd>
            </div>
          ))}
        </dl>
      )}
      <header className="space-y-3 bg-bottle p-4 text-white print:hidden">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold">ChaiFlow counter{!isOwner && ' · Staff'}</h1>
          <button className="min-h-12 px-2 underline" onClick={() => signOut(auth)}>Sign out</button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <button onClick={toggleShop} aria-pressed={shop.open}
            className={`btn-xl col-span-2 ${shop.open ? 'bg-white text-bottle' : 'bg-marigold text-neutral-900'}`}>
            {shop.open ? 'Shop is open. Tap to close' : 'Open shop'}
          </button>
          <button disabled={!canSpeak} onClick={() => { setSoundOn(true); announce(say.test); }}
            className={`btn-xl ${soundOn ? 'border-2 border-white' : 'bg-marigold text-neutral-900'}`}>
            Test Audio
          </button>
          <button onClick={() => setLang(lang === 'en' ? 'te' : 'en')} className="btn-xl border-2 border-white">
            Voice: {lang === 'en' ? 'English' : 'తెలుగు'}
          </button>
        </div>
        {!canSpeak && <p>This browser cannot speak. Please use Chrome.</p>}
        {canSpeak && !soundOn && <p>Tap Test Audio once after opening this page, or announcements stay silent.</p>}
        {canSpeak && lang === 'te' && !hasVoice('te') && (
          <p>This device has no Telugu voice, so it will speak English. Add Telugu in the phone's Text-to-speech settings. You can still speak commands in Telugu.</p>
        )}
      </header>

      <nav className={`grid border-b-2 border-neutral-300 print:hidden ${isOwner ? 'grid-cols-4 sm:grid-cols-7' : 'grid-cols-3 sm:grid-cols-6'}`}>
        {TABS.filter((t) => isOwner || t !== 'Staff').map((t) => (
          <button key={t} onClick={() => setTab(t)} aria-current={t === tab ? 'page' : undefined}
            className={`min-h-16 text-lg font-bold ${t === tab ? 'border-b-4 border-bottle text-bottle' : 'text-neutral-600'}`}>
            {t}{badge[t] ? ` (${badge[t]})` : ''}
          </button>
        ))}
      </nav>

      <main className="p-4 print:p-0">
        {tab === 'Orders' && <Orders orders={orders} onMove={move} onFail={fail} />}
        {tab === 'Bills' && <Bills orders={unpaid} onPaid={pay} onFail={fail} />}
        {tab === 'History' && <History unpaid={billTotal(unpaid)} />}
        {tab === 'Stock' && <Stock items={menu} onSave={saveStock} onFail={fail} onDone={() => setTab('Orders')} />}
        {tab === 'Menu' && <MenuEditor items={menu} canEdit={isOwner} onFail={fail} />}
        {tab === 'Tables' && <Tables count={shop.tables} canEdit={isOwner} onFail={fail} />}
        {tab === 'Staff' && isOwner && <Staff onFail={fail} />}
      </main>

      <div className="fixed inset-x-0 bottom-0 border-t-2 border-neutral-300 bg-white p-3 print:hidden">
        <div className="mx-auto max-w-5xl">
          <p role="status" className={`mb-2 text-lg ${notice?.bad ? 'font-semibold text-brick' : ''}`}>
            {listening
              ? 'Listening…'
              : (notice?.text ?? (canListen ? 'Say “Table 4 ready”, “Table 4 paid”, “Open orders” or “100 tea, 60 coffee”.' : 'Voice commands need Chrome. The buttons still work.'))}
          </p>
          <button onClick={mic} disabled={!canListen} aria-pressed={listening}
            className={`btn-xl min-h-20 w-full text-2xl ${listening ? 'bg-brick text-white' : 'bg-bottle text-white'}`}>
            {listening ? 'Stop' : '🎤 Speak'}
          </button>
        </div>
      </div>
    </div>
  );
}
