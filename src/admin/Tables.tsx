import QRCode from 'qrcode';
import { type FormEvent, useEffect, useState } from 'react';
import { setTables } from '../lib/store';

const MAX_TABLES = 100;

export default function Tables({ count, canEdit, onFail }: { count: number; canEdit: boolean; onFail: () => void }) {
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTables(Number(new FormData(e.currentTarget).get('tables'))).catch(onFail);
  };
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  return (
    <>
      <div className="print:hidden">
        <h2 className="text-2xl font-bold">Tables and QR codes</h2>
        {canEdit && <form onSubmit={save} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-lg font-medium">Number of tables
            <input key={count} name="tables" type="number" inputMode="numeric" min={1} max={MAX_TABLES} required defaultValue={count || ''}
              className="mt-1 block h-16 w-32 rounded-xl border-2 border-neutral-500 text-center text-3xl font-bold" />
          </label>
          <button className="btn-xl bg-bottle text-white">Make QR codes</button>
        </form>}
        {count > 0 && <button onClick={() => window.print()} className="btn-xl mt-4 w-full bg-leaf text-white">Print All QR Codes</button>}
        {local && count > 0 && <p className="mt-3 text-lg font-semibold text-brick">These codes open {location.host}, which only works on this computer. Print them from your live website.</p>}
      </div>
      <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 print:mt-0">
        {Array.from({ length: count }, (_, i) => <Code key={i} table={i + 1} />)}
      </ul>
    </>
  );
}

function Code({ table }: { table: number }) {
  const url = `${location.origin}/table/${table}`;
  const [src, setSrc] = useState('');
  useEffect(() => {
    void QRCode.toDataURL(url, { width: 480, margin: 2, errorCorrectionLevel: 'M' }).then(setSrc);
  }, [url]);
  return (
    <li className="break-inside-avoid rounded-xl border-2 border-neutral-400 p-3 text-center">
      <p className="text-3xl font-bold">Table {table}</p>
      {src && <img src={src} alt={`QR code for Table ${table}`} className="mx-auto w-full max-w-60" />}
      <p className="text-lg font-semibold">Scan to order</p>
      <p className="text-xs break-all text-neutral-600">{url}</p>
    </li>
  );
}
