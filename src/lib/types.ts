import type { Timestamp } from 'firebase/firestore';

export type Lang = 'en' | 'te';

export type MenuItem = {
  id: string;
  name: string;
  /** Telugu name, used for voice. May be empty. */
  nameTe: string;
  price: number;
  stock: number;
  hidden: boolean;
};

export type Shop = { open: boolean; tables: number };

export type OrderStatus = 'PREPARING' | 'READY' | 'DELIVERED' | 'CANCELLED';

export type OrderLine = { name: string; nameTe: string; price: number; qty: number };

export type Order = {
  id: string;
  table: number;
  customerName: string;
  items: Record<string, OrderLine>;
  total: number;
  status: OrderStatus;
  /** null for a moment on the device that wrote it, until the server fills it in. */
  createdAt: Timestamp | null;
  /** null until the owner confirms payment. */
  paidAt: Timestamp | null;
};

export const LOW_STOCK = 10;
export const MAX_LINES = 8; // same limits as firestore.rules
export const MAX_QTY = 20;
