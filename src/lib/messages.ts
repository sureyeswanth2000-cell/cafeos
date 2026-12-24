import type { Lang, MenuItem, Order, OrderLine } from './types';

type Named = Pick<MenuItem, 'name' | 'nameTe'>;
const nameIn = (lang: Lang, i: Named) => (lang === 'te' && i.nameTe ? i.nameTe : i.name);
const lines = (lang: Lang, items: Record<string, OrderLine>) =>
  Object.values(items).map((l) => `${l.qty} ${nameIn(lang, l)}`).join(', ');

type Which = { by: 'table' | 'order'; number: number };
const called = (l: Lang, { by, number }: Which) =>
  by === 'table' ? `${l === 'te' ? 'టేబుల్' : 'Table'} ${number}` : `${l === 'te' ? 'ఆర్డర్ నంబర్' : 'order number'} ${number}`;

/** Everything the counter phone says out loud, in both languages. */
export const say = {
  test: (l: Lang) => (l === 'te' ? 'సౌండ్ పనిచేస్తోంది.' : 'Sound is working.'),
  goodMorning: (l: Lang) =>
    l === 'te'
      ? 'శుభోదయం. ఈరోజు ఐటమ్స్ స్టాక్ ఎంటర్ చేయండి లేదా చెప్పండి.'
      : "Good morning. Please enter or speak today's item stock count.",
  newOrder: (l: Lang, o: Order) =>
    l === 'te'
      ? `కొత్త ఆర్డర్ నంబర్ ${o.number}, టేబుల్ ${o.table}. ${lines(l, o.items)}. మొత్తం ${o.total} రూపాయలు.`
      : `New order number ${o.number} from Table ${o.table}. ${lines(l, o.items)}. Total ${o.total} rupees.`,
  /** A table that already has an unpaid order wants more. */
  added: (l: Lang, o: Order, bill: number) => {
    const n = Object.values(o.items).reduce((sum, i) => sum + i.qty, 0);
    return l === 'te'
      ? `ఆర్డర్ నంబర్ ${o.number}, టేబుల్ ${o.table} కి ఇంకా ${n} ఐటమ్${n === 1 ? '' : 'స్'} చేర్చారు. ${lines(l, o.items)}. మొత్తం బిల్లు ${bill} రూపాయలు.`
      : `${n} more ${n === 1 ? 'item' : 'items'} added to order number ${o.number}, Table ${o.table}. ${lines(l, o.items)}. The bill is now ${bill} rupees.`;
  },
  lowStock: (l: Lang, i: MenuItem) =>
    l === 'te'
      ? `స్టాక్ తక్కువగా ఉంది. ${nameIn(l, i)} ${i.stock} మాత్రమే మిగిలాయి.`
      : `Low stock alert. Only ${i.stock} ${i.name} left.`,
  soldOut: (l: Lang, i: MenuItem) => (l === 'te' ? `${nameIn(l, i)} అయిపోయింది.` : `${i.name} is sold out.`),
  paid: (l: Lang, table: number, total: number) =>
    l === 'te' ? `టేబుల్ ${table}, ${total} రూపాయల పేమెంట్ వచ్చింది.` : `Table ${table} paid ${total} rupees.`,
  ready: (l: Lang, table: number) => (l === 'te' ? `టేబుల్ ${table} ఆర్డర్ రెడీ.` : `Table ${table} order ready.`),
  noMatch: (l: Lang, which: Which) =>
    l === 'te' ? `${called(l, which)} కి అలాంటిది ఏమీ లేదు.` : `Nothing to update for ${called(l, which)}.`,
  several: (l: Lang, which: Which) =>
    l === 'te'
      ? `${called(l, which)} లో ఒకటి కంటే ఎక్కువ తయారవుతున్నాయి. బటన్ నొక్కండి.`
      : `${called(l, which)} has more than one part being prepared. Please use the button.`,
  openOrders: (l: Lang, orders: Order[]) => {
    if (orders.length === 0) return l === 'te' ? 'ఓపెన్ ఆర్డర్లు లేవు.' : 'No open orders.';
    const table = l === 'te' ? 'టేబుల్' : 'Table';
    return orders.map((o) => `${table} ${o.table}: ${lines(l, o.items)}.`).join(' ');
  },
  stockSet: (l: Lang, set: { item: MenuItem; stock: number }[]) => {
    const list = set.map((s) => `${nameIn(l, s.item)} ${s.stock}`).join(', ');
    return l === 'te' ? `స్టాక్ సేవ్ అయింది. ${list}.` : `Stock saved. ${list}.`;
  },
  notUnderstood: (l: Lang) => (l === 'te' ? 'అర్థం కాలేదు. మళ్ళీ చెప్పండి.' : 'Sorry, I did not understand. Please try again.'),
  failed: (l: Lang) => (l === 'te' ? 'సేవ్ కాలేదు. ఇంటర్నెట్ చూడండి.' : 'Could not save. Please check the internet.'),
};
