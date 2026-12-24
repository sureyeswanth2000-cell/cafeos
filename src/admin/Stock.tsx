import { useState } from 'react';
import { changeStock } from '../lib/store';
import { LOW_STOCK, type MenuItem } from '../lib/types';

type Props = {
  items: MenuItem[];
  onSave: (updates: { id: string; stock: number }[]) => Promise<boolean>;
  onFail: () => void;
  onDone: () => void;
};

export default function Stock({ items, onSave, onFail, onDone }: Props) {
  const shown = items.filter((i) => !i.hidden);
  if (shown.length === 0) return <p className="py-10 text-xl">Add items in the Menu tab first.</p>;
  return (
    <>
      <h2 className="text-2xl font-bold">Today's stock</h2>
      <p className="mt-1 text-lg">Type a count, use − and +, or tap Speak and say “100 tea, 60 coffee”. Changes save right away.</p>
      <ul className="mt-2 divide-y-2 divide-neutral-200">
        {shown.map((i) => <Row key={i.id} item={i} onSave={onSave} onFail={onFail} />)}
      </ul>
      <button onClick={onDone} className="btn-xl mt-4 w-full bg-leaf text-white">Done. Go to orders</button>
    </>
  );
}

function Row({ item, onSave, onFail }: Pick<Props, 'onSave' | 'onFail'> & { item: MenuItem }) {
  const [draft, setDraft] = useState<string>(); // only while typing; otherwise show live stock
  const save = () => {
    if (draft !== undefined && draft !== '' && Number(draft) !== item.stock) void onSave([{ id: item.id, stock: Number(draft) }]);
    setDraft(undefined);
  };
  const step = 'size-16 shrink-0 rounded-xl bg-bottle text-4xl leading-none font-bold text-white disabled:opacity-30';
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div>
        <h3 className="text-2xl font-bold">{item.name}</h3>
        {item.stock <= LOW_STOCK && <p className="text-lg font-semibold text-brick">{item.stock === 0 ? 'Sold out' : 'Low stock'}</p>}
      </div>
      <div className="flex items-center gap-3">
        <button className={step} aria-label={`One less ${item.name}`} disabled={item.stock === 0} onClick={() => changeStock(item.id, -1).catch(onFail)}>−</button>
        <input aria-label={`${item.name} stock`} inputMode="numeric" maxLength={4}
          className="h-16 w-24 rounded-xl border-2 border-neutral-500 text-center text-3xl font-bold tabular-nums"
          value={draft ?? item.stock}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))}
          onBlur={save}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        <button className={step} aria-label={`One more ${item.name}`} onClick={() => changeStock(item.id, 1).catch(onFail)}>+</button>
      </div>
    </li>
  );
}
