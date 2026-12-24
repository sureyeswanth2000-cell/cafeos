import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router';
import './index.css';
import { configured } from './lib/firebase';
import TablePage from './pages/TablePage';

// Customers never download the owner's screen.
const AdminPage = lazy(() => import('./pages/AdminPage'));

function Home() {
  return (
    <main className="mx-auto max-w-md p-6 pt-20">
      <h1 className="text-3xl font-bold text-bottle">ChaiFlow</h1>
      <p className="mt-3 text-lg">To order, scan the QR code on your table.</p>
      <Link to="/admin" className="mt-8 inline-block py-2 text-bottle underline">Café owner sign in</Link>
    </main>
  );
}

function App() {
  if (!configured) {
    return (
      <main className="mx-auto max-w-md p-6 pt-20">
        <h1 className="text-2xl font-bold">Firebase is not set up yet</h1>
        <p className="mt-3">Copy <code>.env.example</code> to <code>.env</code>, fill it in, and restart. The README has the steps.</p>
      </main>
    );
  }
  return (
    <BrowserRouter>
      <Suspense fallback={<p className="p-6 text-lg">Loading…</p>}>
        <Routes>
          <Route path="/table/:tableNumber" element={<TablePage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
