import { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from './lib/api';
import type { AuthSessionResponse, AuthStatusResponse, PublicUser } from './shared/types';
import { AuthView } from './components/AuthView';
import { AdminConsole } from './components/AdminConsole';
import { UserPortal } from './components/UserPortal';
import { BrandMark } from './components/BrandMark';

type SessionState =
  | { role: 'none' }
  | { role: 'admin'; adminId: string }
  | { role: 'user'; user: PublicUser };

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [session, setSession] = useState<SessionState>({ role: 'none' });
  const [booting, setBooting] = useState(true);

  const loadStatus = useCallback(async () => {
    try {
      const status = await apiRequest<AuthStatusResponse>('/api/auth/status');
      setAuthStatus(status);
    } catch {
      setAuthStatus({ adminConfigured: false, adminUsesEnv: false, envAdminIdHint: null });
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  function handleAuthenticated(res: AuthSessionResponse) {
    setAuthToken(res.token);
    if (res.role === 'admin') {
      setSession({ role: 'admin', adminId: res.adminId || 'admin' });
    } else if (res.user) {
      setSession({ role: 'user', user: res.user });
    }
  }

  async function handleSignOut() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout errors while clearing local session state
    }
    setAuthToken(null);
    setSession({ role: 'none' });
    await loadStatus();
  }

  if (booting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50">
        <BrandMark size="lg" tone="dark" />
        <div className="text-sm font-medium text-slate-600">Loading CryptoVest…</div>
      </div>
    );
  }

  if (session.role === 'admin') {
    return <AdminConsole adminId={session.adminId} onSignOut={handleSignOut} />;
  }

  if (session.role === 'user') {
    return <UserPortal initialUser={session.user} onSignOut={handleSignOut} />;
  }

  return (
    <AuthView
      authStatus={authStatus}
      onAuthenticated={handleAuthenticated}
      onRefreshStatus={loadStatus}
    />
  );
}
