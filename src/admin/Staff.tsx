import { type FormEvent, useEffect, useState } from 'react';
import { addStaff, removeStaff, watchStaff } from '../lib/store';
import type { StaffMember } from '../lib/types';
import Confirm from './Confirm';

export default function Staff({ onFail }: { onFail: () => void }) {
  const [staff, setStaff] = useState<StaffMember[]>();
  useEffect(() => watchStaff(setStaff, onFail), [onFail]);

  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    addStaff({ name: String(data.get('name')).trim(), phone: `+91${data.get('phone')}` }).then(() => form.reset(), onFail);
  };

  const field = 'mt-1 h-16 w-full rounded-xl border-2 border-neutral-500 px-4 text-xl';
  return (
    <>
      <h2 className="text-2xl font-bold">Staff</h2>
      <p className="mt-1 text-lg">Staff can handle orders, bills and stock, open or close the shop, and see prices and sales. Only you can change the menu, prices, tables and staff.</p>
      {staff?.length === 0 && <p className="mt-4 text-lg">No staff yet.</p>}
      <ul className="mt-2 divide-y-2 divide-neutral-200">
        {staff?.map((s) => (
          <li key={s.phone} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div>
              <h3 className="text-xl font-bold break-words">{s.name}</h3>
              <p className="text-lg tabular-nums">{s.phone}</p>
            </div>
            <Confirm label="Remove" yes="Yes, remove" onYes={() => removeStaff(s.phone).catch(onFail)} />
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="mt-4 max-w-xl space-y-4">
        <label className="block text-lg font-medium">Name
          <input name="name" className={field} required pattern=".*\S.*" maxLength={40} />
        </label>
        <label className="block text-lg font-medium">10-digit mobile number
          <input name="phone" className={field} type="tel" inputMode="numeric" required pattern="[6-9][0-9]{9}" title="10-digit mobile number" maxLength={10} />
        </label>
        <button className="btn-xl w-full bg-bottle text-white">Add staff</button>
      </form>
    </>
  );
}
