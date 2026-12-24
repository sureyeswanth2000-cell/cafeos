import type { Lang, MenuItem, Order, OrderLine } from './types';

type Named = Pick<MenuItem, 'name' | 'nameTe'>;
const nameIn = (lang: Lang, i: Named) => (lang === 'te' && i.nameTe ? i.nameTe : i.name);
const lines = (lang: Lang, items: Record<string, OrderLine>) =>
  Object.values(items).map((l) => `${l.qty} ${nameIn(lang, l)}`).join(', ');

/** Everything the counter phone says out loud, in both languages. */
export const say = {
  test: (l: Lang) => (l === 'te' ? 'సౌండ్ పనిచేస్తోంది.' : 'Sound is working.'),
  goodMorning: (l: Lang) =>
    l === 'te'
      ? 'శుభోదయం. ఈరోజు ఐటమ్స్ స్టాక్ ఎంటర్ చేయండి లేదా చెప్పండి.'
      : "Good morning. Please enter or speak today's item stock count.",
  newOrder: (l: Lang, o: Order) =>
    l === 'te'
      ? `టేబుల్ ${o.table} నుండి కొత్త ఆర్డర్. ${lines(l, o.items)}. మొత్తం ${o.total} రూపాయలు. పేమెంట్ కన్ఫర్మ్ చేయండి.`
      : `New order from Table ${o.table}. ${lines(l, o.items)}. Total ${o.total} rupees. Please confirm payment.`,
  lowStock: (l: Lang, i: MenuItem) =>
    l === 'te'
      ? `స్టాక్ తక్కువగా ఉంది. ${nameIn(l, i)} ${i.stock} మాత్రమే మిగిలాయి.`
      : `Low stock alert. Only ${i.stock} ${i.name} left.`,
  soldOut: (l: Lang, i: MenuItem) => (l === 'te' ? `${nameIn(l, i)} అయిపోయింది.` : `${i.name} is sold out.`),
  paid: (l: Lang, table: number) =>
    l === 'te' ? `టేబుల్ ${table} పేమెంట్ వచ్చింది.` : `Table ${table} payment confirmed.`,
  ready: (l: Lang, table: number) => (l === 'te' ? `టేబుల్ ${table} ఆర్డర్ రెడీ.` : `Table ${table} order ready.`),
  noMatch: (l: Lang, table: number) =>
    l === 'te' ? `టేబుల్ ${table} కి అలాంటి ఆర్డర్ లేదు.` : `No matching order for Table ${table}.`,
  several: (l: Lang, table: number) =>
    l === 'te'
      ? `టేబుల్ ${table} కి ఒకటి కంటే ఎక్కువ ఆర్డర్లు ఉన్నాయి. బటన్ నొక్కండి.`
      : `Table ${table} has more than one order. Please use the button.`,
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
