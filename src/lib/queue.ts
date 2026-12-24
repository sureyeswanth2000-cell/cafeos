import type { QueueEntry } from './types';

/** Where a customer stands. `queue` is first in line first; `mine` are this phone's order ids. */
export function place(queue: QueueEntry[], mine: string[]) {
  const at = queue.findIndex((q) => mine.includes(q.id));
  const count = (entries: QueueEntry[], except?: number) => new Set(entries.map((q) => q.number).filter((n) => n !== except)).size;
  const own = queue[at]?.number;
  return {
    waiting: count(queue),
    now: queue[0]?.number,
    own,
    before: own === undefined ? 0 : count(queue.slice(0, at), own),
  };
}
