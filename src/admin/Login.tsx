import { type ConfirmationResult, RecaptchaVerifier, signInWithPhoneNumber } from 'firebase/auth';
import { type FormEvent, useRef, useState } from 'react';
import { auth } from '../lib/auth';

const MESSAGES: Record<string, string> = {
  'auth/invalid-phone-number': 'That phone number is not valid.',
  'auth/invalid-verification-code': 'Wrong code. Please check the SMS.',
  'auth/code-expired': 'The code has expired. Please ask for a new one.',
  'auth/too-many-requests': 'Too many tries. Please wait a while.',
  'auth/quota-exceeded': 'The daily SMS limit is used up.',
  'auth/billing-not-enabled': 'SMS needs the Blaze plan in Firebase. See the README.',
  'auth/operation-not-allowed': 'Turn on Phone sign-in (and India as an SMS region) in the Firebase console.',
  'auth/network-request-failed': 'Please check the internet.',
};
const explain = (e: unknown) => {
  const code = (e as { code?: string }).code ?? '';
  return MESSAGES[code] ?? `Sign in did not work${code ? ` (${code})` : ''}. Please try again.`;
};

export default function Login() {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<ConfirmationResult>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const captchaBox = useRef<HTMLDivElement>(null);

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError(explain(e));
    }
    setBusy(false);
  };

  const sendCode = (e: FormEvent) => {
    e.preventDefault();
    void attempt(async () => {
      // A fresh element each time: reCAPTCHA cannot be drawn twice in the same one.
      const el = captchaBox.current!.appendChild(document.createElement('div'));
      const verifier = new RecaptchaVerifier(auth, el, { size: 'invisible' });
      try {
        setSent(await signInWithPhoneNumber(auth, `+91${phone}`, verifier));
      } finally {
        verifier.clear();
        el.remove();
      }
    });
  };
  const checkCode = (e: FormEvent) => {
    e.preventDefault();
    void attempt(async () => void (await sent!.confirm(code)));
  };

  const field = 'mt-1 h-16 w-full rounded-xl border-2 border-neutral-500 px-4 text-2xl tabular-nums';
  return (
    <main className="mx-auto max-w-md p-6 pt-12">
      <h1 className="text-3xl font-bold text-bottle">Café owner sign in</h1>
      {!sent ? (
        <form onSubmit={sendCode} className="mt-6 space-y-4">
          <label className="block text-lg font-medium">
            Mobile number
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold">+91</span>
              <input className={field} type="tel" inputMode="numeric" autoComplete="tel-national" autoFocus required
                pattern="[6-9][0-9]{9}" title="10-digit mobile number" maxLength={10}
                value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />
            </div>
          </label>
          <button disabled={busy} className="btn-xl w-full bg-bottle text-white">{busy ? 'Sending…' : 'Send code by SMS'}</button>
        </form>
      ) : (
        <form onSubmit={checkCode} className="mt-6 space-y-4">
          <label className="block text-lg font-medium">
            6-digit code sent to +91 {phone}
            <input className={field} inputMode="numeric" autoComplete="one-time-code" autoFocus required
              pattern="[0-9]{6}" title="6-digit code" maxLength={6}
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          </label>
          <button disabled={busy} className="btn-xl w-full bg-bottle text-white">{busy ? 'Checking…' : 'Sign in'}</button>
          <button type="button" className="py-3 text-lg text-bottle underline"
            onClick={() => { setSent(undefined); setCode(''); setError(''); }}>
            Use another number or send a new code
          </button>
        </form>
      )}
      {error && <p role="alert" className="mt-4 text-lg font-semibold text-brick">{error}</p>}
      <div ref={captchaBox} />
    </main>
  );
}
