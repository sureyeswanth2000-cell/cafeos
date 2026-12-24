import { useState } from 'react';

/** A small link that asks once more before doing something that cannot be undone. */
export default function Confirm({ label, yes, onYes }: { label: string; yes: string; onYes: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!asking) return <button className="min-h-12 text-lg text-brick underline" onClick={() => setAsking(true)}>{label}</button>;
  return (
    <div className="grid grid-cols-2 gap-3">
      <button disabled={busy} className="btn-xl bg-brick text-white" onClick={async () => {
        setBusy(true);
        await onYes();
        setBusy(false);
      }}>{yes}</button>
      <button className="btn-xl border-2 border-neutral-400" onClick={() => setAsking(false)}>Go back</button>
    </div>
  );
}
