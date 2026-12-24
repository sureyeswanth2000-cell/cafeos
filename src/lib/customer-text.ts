import type { OrderProblem } from './store';
import type { Lang, MenuItem } from './types';

/** Everything the customer reads or hears, in both languages. */

export const itemName = (l: Lang, i: Pick<MenuItem, 'name' | 'nameTe'>) => (l === 'te' && i.nameTe ? i.nameTe : i.name);

const en = {
  table: 'Table',
  sound: 'Voice updates',
  on: 'on',
  off: 'off',
  offlineTitle: 'Could not connect',
  offline: 'Please check your internet and reload this page.',
  loading: 'Loading the menu…',
  noTableTitle: 'Table not found',
  noTable: 'Please scan the QR code on your table again.',
  closedTitle: 'We are closed right now',
  closed: 'Orders start when the shop opens.',
  menu: 'Menu',
  emptyMenu: 'The menu is empty right now.',
  left: (n: number) => `${n} left`,
  onlyLeft: (n: number) => `Only ${n} left!`,
  soldOut: 'Sold Out',
  less: (name: string) => `One less ${name}`,
  more: (name: string) => `One more ${name}`,
  yourName: 'Your name (optional)',
  choose: 'Choose something to order',
  place: 'Place Order',
  sending: 'Sending…',
  notSent: 'The order was not sent. Please check your internet and try again.',
  yourOrders: 'Your orders',
  yourNumber: 'Your order number',
  nowPreparing: 'Now preparing',
  waiting: (n: number) => (n === 0 ? 'No orders waiting' : n === 1 ? '1 order waiting' : `${n} orders waiting`),
  before: (n: number) => (n === 0 ? 'No orders before you' : n === 1 ? '1 order before you' : `${n} orders before you`),
  PREPARING: (_table: number) => 'Preparing your order...',
  READY: (table: number) => `Ready! Bringing to Table ${table}`,
  DELIVERED: (_table: number) => 'Delivered',
  CANCELLED: (_table: number) => 'Cancelled. Please ask at the counter.',
  readyAlert: (table: number) => `Order Ready! Delivering to Table ${table}.`,
  paid: 'Paid',
  bill: 'Your bill so far',
  payLater: 'Pay at the counter when you finish. You can order more any time.',
  thanks: 'Paid. Thank you!',
};

const te: typeof en = {
  table: 'టేబుల్',
  sound: 'వాయిస్ అప్‌డేట్స్',
  on: 'ఆన్',
  off: 'ఆఫ్',
  offlineTitle: 'కనెక్ట్ కాలేదు',
  offline: 'ఇంటర్నెట్ చూసి, ఈ పేజీని మళ్ళీ తెరవండి.',
  loading: 'మెనూ లోడ్ అవుతోంది…',
  noTableTitle: 'టేబుల్ దొరకలేదు',
  noTable: 'మీ టేబుల్ మీద ఉన్న QR కోడ్‌ను మళ్ళీ స్కాన్ చేయండి.',
  closedTitle: 'ఇప్పుడు షాప్ మూసి ఉంది',
  closed: 'షాప్ తెరిచాక ఆర్డర్ చేయవచ్చు.',
  menu: 'మెనూ',
  emptyMenu: 'ప్రస్తుతం మెనూలో ఏమీ లేవు.',
  left: (n) => `${n} ఉన్నాయి`,
  onlyLeft: (n) => `${n} మాత్రమే మిగిలాయి!`,
  soldOut: 'అయిపోయింది',
  less: (name) => `${name} ఒకటి తగ్గించండి`,
  more: (name) => `${name} ఒకటి పెంచండి`,
  yourName: 'మీ పేరు (ఇష్టమైతే)',
  choose: 'ఆర్డర్ కోసం ఐటమ్ ఎంచుకోండి',
  place: 'ఆర్డర్ చేయండి',
  sending: 'పంపుతున్నాం…',
  notSent: 'ఆర్డర్ వెళ్ళలేదు. ఇంటర్నెట్ చూసి మళ్ళీ ప్రయత్నించండి.',
  yourOrders: 'మీ ఆర్డర్లు',
  yourNumber: 'మీ ఆర్డర్ నంబర్',
  nowPreparing: 'ఇప్పుడు తయారవుతోంది',
  waiting: (n) => (n === 0 ? 'వెయిటింగ్‌లో ఆర్డర్లు లేవు' : n === 1 ? '1 ఆర్డర్ వెయిటింగ్‌లో ఉంది' : `${n} ఆర్డర్లు వెయిటింగ్‌లో ఉన్నాయి`),
  before: (n) => (n === 0 ? 'మీ ముందు ఆర్డర్లు లేవు' : n === 1 ? 'మీ ముందు 1 ఆర్డర్ ఉంది' : `మీ ముందు ${n} ఆర్డర్లు ఉన్నాయి`),
  PREPARING: () => 'మీ ఆర్డర్ తయారవుతోంది...',
  READY: (table) => `రెడీ! టేబుల్ ${table} కి తెస్తున్నాం`,
  DELIVERED: () => 'అందించాం',
  CANCELLED: () => 'రద్దు అయింది. కౌంటర్‌లో అడగండి.',
  readyAlert: (table) => `ఆర్డర్ రెడీ! టేబుల్ ${table} కి తెస్తున్నాం.`,
  paid: 'చెల్లించారు',
  bill: 'ఇప్పటివరకు మీ బిల్లు',
  payLater: 'చివర్లో కౌంటర్‌లో చెల్లించండి. ఎప్పుడైనా ఇంకా ఆర్డర్ చేయవచ్చు.',
  thanks: 'పేమెంట్ అందింది. ధన్యవాదాలు!',
};

export const TEXT: Record<Lang, typeof en> = { en, te };

export function problemText(l: Lang, p: OrderProblem): string {
  if (p.kind === 'busy') return l === 'te' ? 'చాలా ఆర్డర్లు వస్తున్నాయి. మళ్ళీ నొక్కండి.' : 'The shop is very busy. Please tap Place Order again.';
  const name = itemName(l, p.item);
  if (p.kind === 'soldOut') return l === 'te' ? `${name} అయిపోయింది.` : `${name} is sold out.`;
  if (p.kind === 'onlyLeft') return l === 'te' ? `${name} ${p.left} మాత్రమే ఉన్నాయి.` : `Only ${p.left} ${name} left.`;
  return l === 'te' ? `${name} ధర ఇప్పుడే మారింది. ఆర్డర్ చూసుకోండి.` : `The price of ${name} just changed. Please check your order.`;
}
