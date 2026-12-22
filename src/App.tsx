import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer, type ToastMessage } from './components/Toast';
import { LandingPage } from './pages/LandingPage';
import { RegistrationPage } from './pages/RegistrationPage';
import { DashboardShell } from './pages/DashboardShell';
import { auth, db, googleProvider } from './lib/firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_CLUB_SETTINGS,
  toEmailKey,
} from './lib/constants';
import type { ClubSettings, UserRole } from './types';

function isRegistrationRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const pageParam = (params.get('page') || '').trim().toLowerCase();
  const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  return pageParam === 'daftar' || path === '/daftar';
}

function AppInner() {
  const [view, setView] = useState<'landing' | 'register' | 'dashboard'>(() =>
    isRegistrationRoute() ? 'register' : 'landing',
  );

  useEffect(() => {
    const onPopState = () => {
      if (isRegistrationRoute()) {
        setView('register');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [settings, setSettings] = useState<ClubSettings>(DEFAULT_CLUB_SETTINGS);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>('guest');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, 'settings', 'club_config'));
      if (snap.exists()) {
        setSettings({ ...DEFAULT_CLUB_SETTINGS, ...(snap.data() as Partial<ClubSettings>) });
      }
    } catch {
      // Keep default settings if not yet initialized
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const resolveUserRole = useCallback(async (u: User): Promise<UserRole> => {
    const email = (u.email || '').trim().toLowerCase();
    if (!email || !u.emailVerified) return 'guest';
    if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) return 'admin';

    try {
      const adminSnap = await getDoc(doc(db, 'admins', u.uid));
      if (adminSnap.exists()) return 'admin';
    } catch {
      // continue checking staff_roles
    }

    try {
      const staffSnap = await getDoc(doc(db, 'staff_roles', toEmailKey(email)));
      if (staffSnap.exists()) {
        const data = staffSnap.data();
        if (data.status === 'Aktif') {
          return data.role === 'admin' ? 'admin' : 'coach';
        }
      }
    } catch {
      // unauthorized user
    }
    return 'guest';
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const r = await resolveUserRole(u);
        setRole(r);
        if (r !== 'guest' && view === 'landing') {
          setView('dashboard');
        }
      } else {
        setRole('guest');
      }
      setAuthReady(true);
    });
    return unsub;
  }, [resolveUserRole, view]);

  const handleStaffLogin = async (intent: 'admin' | 'coach') => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await signInWithPopup(auth, googleProvider);
      const r = await resolveUserRole(res.user);
      if (r === 'guest') {
        await signOut(auth);
        setAuthError(
          `Akun ${res.user.email} belum terdaftar sebagai Administrator atau Coach AJ WARRIOS. Hubungi administrator untuk menambahkan email Anda.`,
        );
        return;
      }
      if (intent === 'admin' && r !== 'admin') {
        setAuthError('Akun Anda memiliki hak akses Coach. Membuka dashboard Coach.');
        addToast('info', 'Membuka dashboard Coach sesuai hak akses akun Anda.');
      } else {
        addToast('success', `Selamat datang, ${res.user.displayName || res.user.email}!`);
      }
      setRole(r);
      setView('dashboard');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login Google dibatalkan atau gagal.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setUser(null);
    setRole('guest');
    setView('landing');
    addToast('info', 'Anda telah keluar dari sistem.');
  };

  const openRegistration = () => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('page', 'daftar');
      window.history.replaceState({}, '', url.toString());
    }
    setView('register');
  };

  const backToHome = () => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('page');
      window.history.replaceState({}, '', url.toString());
    }
    setView('landing');
  };

  if (!authReady && view === 'dashboard') {
    return (
      <div className="min-h-screen bg-[#0A0D12] text-white flex items-center justify-center text-sm">
        Memuat sesi AJ WARRIOS...
      </div>
    );
  }

  return (
    <>
      {view === 'register' && (
        <RegistrationPage
          settings={settings}
          onBackHome={backToHome}
          onToast={addToast}
        />
      )}

      {view === 'dashboard' && user && role !== 'guest' && (
        <DashboardShell
          role={role}
          userEmail={user.email || ''}
          userName={user.displayName || user.email || 'Pengguna'}
          settings={settings}
          onRefreshSettings={loadSettings}
          onLogout={handleLogout}
          onToast={addToast}
        />
      )}

      {(view === 'landing' || (view === 'dashboard' && (!user || role === 'guest'))) && (
        <LandingPage
          settings={settings}
          authLoading={authLoading}
          authError={authError}
          onLoginAdmin={() => handleStaffLogin('admin')}
          onLoginCoach={() => handleStaffLogin('coach')}
          onOpenRegistration={openRegistration}
        />
      )}

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}
