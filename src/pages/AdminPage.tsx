import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import Dashboard from '../admin/Dashboard';
import Login from '../admin/Login';
import { auth } from '../lib/auth';
import { db } from '../lib/firebase';

type Access = 'checking' | 'owner' | 'not-owner' | 'error';

export default function AdminPage() {
  const [user, setUser] = useState<User | null>();
  const [access, setAccess] = useState<Access>('checking');
  const [tries, setTries] = useState(0);

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => {
    if (!user) return;
    let current = true;
    setAccess('checking');
    getDoc(doc(db, 'owners', user.phoneNumber ?? 'none'))
      .then((d) => current && setAccess(d.exists() ? 'owner' : 'not-owner'))
      .catch(() => current && setAccess('error'));
    return () => { current = false; };
  }, [user, tries]);

  if (user === null) return <Login />;
  if (!user || access === 'checking') return <p className="p-6 text-lg">Loading…</p>;
  if (access === 'owner') return <Dashboard />;

  return (
    <main className="mx-auto max-w-md space-y-4 p-6 pt-12">
      <h1 className="text-2xl font-bold">{access === 'error' ? 'Could not check your access' : 'This number is not an owner'}</h1>
      <p className="text-lg">
        {access === 'error'
          ? 'Please check the internet and try again.'
          : `In the Firebase console, add a document named ${user.phoneNumber} to the "owners" collection. Then try again.`}
      </p>
      <button className="btn-xl w-full bg-bottle text-white" onClick={() => setTries((n) => n + 1)}>Try again</button>
      <button className="btn-xl w-full border-2 border-neutral-400" onClick={() => signOut(auth)}>Use another number</button>
    </main>
  );
}
