import { type FormEvent, useState } from 'react';
import { addItem, addSampleMenu, type ItemFields, updateItem } from '../lib/store';
import type { MenuItem } from '../lib/types';

export default function MenuEditor({ items, canEdit, onFail }: { items: MenuItem[]; canEdit: boolean; onFail: () => void }) {
  const [editing, setEditing] = useState<string>(); // item id, or 'new'
  const save = async (work: Promise<unknown>) => {
    try {
      await work;
      setEditing(undefined);
    } catch {
      onFail();
    }
  };

  return (
    <>
      <h2 className="text-2xl font-bold">Menu</h2>
      {!canEdit && <p className="mt-1 text-lg">Only the owner can change the menu and prices.</p>}
      {items.length === 0 && canEdit && (
        <div className="space-y-3 py-6">
          <p className="text-xl">No items yet. Start with four samples you can change, or add your own.</p>
          <button className="btn-xl w-full bg-leaf text-white" onClick={() => save(addSampleMenu())}>Add sample menu</button>
        </div>
      )}
      <ul className="divide-y-2 divide-neutral-200">
        {items.map((i) => (
          <li key={i.id} className="py-4">
            {editing === i.id ? (
              <Form item={i} onCancel={() => setEditing(undefined)} onSave={(f) => save(updateItem(i.id, f))} />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className={i.hidden ? 'text-neutral-500' : ''}>
                  <h3 className="text-2xl font-bold">{i.name}{i.hidden && ' (hidden)'}</h3>
                  <p className="text-xl">₹{i.price}{i.nameTe && ` · ${i.nameTe}`}</p>
                </div>
                {canEdit && <div className="flex gap-3">
                  <button className="btn-xl border-2 border-neutral-400" onClick={() => save(updateItem(i.id, { hidden: !i.hidden }))}>{i.hidden ? 'Show' : 'Hide'}</button>
                  <button className="btn-xl bg-bottle text-white" onClick={() => setEditing(i.id)}>Edit</button>
                </div>}
              </div>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (editing === 'new' ? (
        <Form onCancel={() => setEditing(undefined)} onSave={(f) => save(addItem(f))} />
      ) : (
        <button className="btn-xl mt-4 w-full border-2 border-bottle text-bottle" onClick={() => setEditing('new')}>Add an item</button>
      ))}
    </>
  );
}

function Form({ item, onSave, onCancel }: { item?: MenuItem; onSave: (f: ItemFields) => Promise<void>; onCancel: () => void }) {
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const text = (k: string) => String(data.get(k)).trim();
    setBusy(true);
    await onSave({ name: text('name'), nameTe: text('nameTe'), price: Number(data.get('price')), hidden: item?.hidden ?? false });
    setBusy(false);
  };
  const field = 'mt-1 h-16 w-full rounded-xl border-2 border-neutral-500 px-4 text-xl';
  return (
    <form onSubmit={submit} className="mt-4 space-y-4">
      <label className="block text-lg font-medium">Name
        <input name="name" className={field} defaultValue={item?.name} required pattern=".*\S.*" maxLength={40} />
      </label>
      <label className="block text-lg font-medium">Telugu name, for voice (optional)
        <input name="nameTe" lang="te" className={field} defaultValue={item?.nameTe} maxLength={40} />
      </label>
      <label className="block text-lg font-medium">Price (₹)
        <input name="price" type="number" inputMode="numeric" min={1} max={9999} step={1} className={field} defaultValue={item?.price} required />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <button disabled={busy} className="btn-xl bg-leaf text-white">Save</button>
        <button type="button" className="btn-xl border-2 border-neutral-400" onClick={onCancel}>Back</button>
      </div>
    </form>
  );
}
