import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CreditCard,
  Eye,
  EyeOff,
  Landmark,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  PAYOUT_METHODS,
  formatCryptoPrice,
  formatUSD,
  type AuthSessionResponse,
  type AuthStatusResponse,
  type MarketAsset,
  type PayoutMethodConfig,
} from '../shared/types';
import { BrandMark } from './BrandMark';
import { Sparkline } from './Sparkline';

const ATRIUM_IMAGE = '/src/assets/images/login_architecture_atrium_1798478909645.jpg';

interface AuthViewProps {
  authStatus: AuthStatusResponse | null;
  onAuthenticated: (session: AuthSessionResponse) => void;
  onRefreshStatus: () => Promise<void>;
}

function railIcon(category: PayoutMethodConfig['category']) {
  switch (category) {
    case 'bank':
      return Landmark;
    case 'crypto':
      return Wallet;
    case 'card':
      return CreditCard;
    case 'mail':
      return Mail;
    default:
      return Smartphone;
  }
}

export function AuthView({ authStatus, onAuthenticated, onRefreshStatus }: AuthViewProps) {
  const needsAdminSetup = authStatus !== null && !authStatus.adminConfigured;
  const [mode, setMode] = useState<'user' | 'admin'>(needsAdminSetup ? 'admin' : 'user');
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [imageFailed, setImageFailed] = useState(false);
  const [markets, setMarkets] = useState<MarketAsset[]>([]);

  const idInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ assets: MarketAsset[] }>('/api/markets')
      .then((res) => {
        if (active && Array.isArray(res.assets)) setMarkets(res.assets);
      })
      .catch(() => {
        // Keep public view resilient if quotes fail briefly
      });
    return () => {
      active = false;
    };
  }, []);

  function focusLogin(targetRole: 'user' | 'admin') {
    switchTab(targetRole);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => idInputRef.current?.focus(), 250);
  }

  function switchTab(next: 'user' | 'admin') {
    setMode(next);
    setError('');
    setPassword('');
    setConfirmPassword('');
    if (next === 'admin' && authStatus?.envAdminIdHint) {
      setId(authStatus.envAdminIdHint);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (mode === 'admin' && needsAdminSetup) {
      if (password.length < 8) {
        setError('Admin password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await apiRequest<AuthSessionResponse>('/api/auth/setup-admin', {
          method: 'POST',
          body: JSON.stringify({ adminId: id.trim(), password }),
        });
        await onRefreshStatus();
        onAuthenticated(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to complete admin setup.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<AuthSessionResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          role: mode === 'admin' ? 'admin' : 'user',
          id: id.trim(),
          password,
        }),
      });
      onAuthenticated(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  const featuredMarkets = markets.slice(0, 4);

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900">
      {/* Top navigation bar (strict 3-zone contract) */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-6 lg:px-10">
          <a href="#top" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <BrandMark size="sm" tone="dark" />
            <span className="text-lg font-semibold tracking-tight text-slate-950">CryptoVest</span>
          </a>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#markets" className="whitespace-nowrap transition-colors hover:text-slate-950">
              Markets
            </a>
            <a href="#payouts" className="whitespace-nowrap transition-colors hover:text-slate-950">
              Withdrawals
            </a>
            <a href="#security" className="whitespace-nowrap transition-colors hover:text-slate-950">
              Security
            </a>
          </nav>

          <button
            type="button"
            onClick={() => focusLogin('user')}
            className="shrink-0 rounded-lg bg-slate-950 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
          >
            Customer Login
          </button>
        </div>
      </header>

      {/* Hero + Embedded Login Card */}
      <section id="top" className="relative overflow-hidden bg-slate-950 text-white">
        {!imageFailed ? (
          <img
            src={ATRIUM_IMAGE}
            alt="CryptoVest institutional financial architecture"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-40"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/80 to-slate-950/70" />

        <div className="relative z-10 mx-auto grid max-w-[1280px] grid-cols-1 items-start gap-10 px-6 py-10 sm:py-12 lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-10 lg:py-14">
          {/* Sign-In Card FIRST (top on mobile & left-first on desktop) */}
          <div className="order-1 lg:col-span-5">
            <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200/80 bg-white p-7 text-slate-900 shadow-2xl shadow-slate-950/35 sm:p-8">
              <div className="mb-6">
                <h2 className="text-xl font-semibold tracking-tight text-slate-950">
                  {mode === 'admin' && needsAdminSetup
                    ? 'Set up your Admin ID'
                    : mode === 'admin'
                      ? 'Administrator Sign In'
                      : 'Customer Login'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {mode === 'admin' && needsAdminSetup
                    ? 'Create your primary administrator ID and password to manage accounts, balances, and payouts.'
                    : mode === 'admin'
                      ? 'Sign in with your Admin ID to manage customer accounts and review withdrawals.'
                      : 'Enter the Email ID or User ID and password provided by your administrator.'}
                </p>
              </div>

              <div
                className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
                role="tablist"
                aria-label="Account type"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'user'}
                  onClick={() => switchTab('user')}
                  className={`flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === 'user'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  Customer Account
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'admin'}
                  onClick={() => switchTab('admin')}
                  className={`flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === 'admin'
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Admin Console
                </button>
              </div>

              {needsAdminSetup && mode === 'user' ? (
                <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  No admin ID exists yet. Switch to{' '}
                  <button
                    type="button"
                    onClick={() => switchTab('admin')}
                    className="font-semibold underline hover:text-amber-950"
                  >
                    Admin Console
                  </button>{' '}
                  to complete setup first.
                </div>
              ) : null}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="auth-id" className="mb-1.5 block text-xs font-medium text-slate-700">
                    {mode === 'admin' ? 'Admin ID' : 'Email ID or User ID'}
                  </label>
                  <input
                    ref={idInputRef}
                    id="auth-id"
                    type="text"
                    required
                    autoComplete="username"
                    value={id}
                    onChange={(e) => setId(e.target.value)}
                    placeholder={mode === 'admin' ? 'e.g. admin' : 'name@example.com or User ID'}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-950 placeholder:font-sans placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="mb-1.5 block text-xs font-medium text-slate-700">
                    {mode === 'admin' && needsAdminSetup ? 'Create Admin Password' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={
                        mode === 'admin' && needsAdminSetup ? 'new-password' : 'current-password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === 'admin' && needsAdminSetup ? 'Minimum 8 characters' : 'Enter your password'
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-950 placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {mode === 'admin' && needsAdminSetup ? (
                  <div>
                    <label htmlFor="auth-confirm" className="mb-1.5 block text-xs font-medium text-slate-700">
                      Confirm Admin Password
                    </label>
                    <input
                      id="auth-confirm"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
                    />
                  </div>
                ) : null}

                {error ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                  >
                    {error}
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-1 flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>
                    {submitting
                      ? 'Please wait…'
                      : mode === 'admin' && needsAdminSetup
                        ? 'Claim Admin ID & Continue'
                        : mode === 'admin'
                          ? 'Sign In to Admin Console'
                          : 'Sign In to Portfolio'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-4 text-[11px] text-slate-500">
                <Lock className="h-3 w-3 text-slate-400" />
                <span>Salted scrypt password verification · Session protected</span>
              </div>
            </div>
          </div>

          {/* Hero Copy SECOND (beside login on desktop, below login on mobile) */}
          <div className="order-2 lg:col-span-7">
            <h1 className="max-w-2xl text-3xl font-semibold leading-[1.15] tracking-tight text-white text-balance sm:text-5xl">
              Loan &amp; crypto investment accounts with instant payouts.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300">
              Manage loan-backed and digital asset investment portfolios with transparent balances, live
              market pricing, and withdrawals via PayPal, Wire Transfer, Chime, ACH, Cash App, Venmo, Zelle,
              Crypto Wallets, Debit Cards, or Paper Checks.
            </p>

            {/* Key platform figures */}
            <div className="mt-8 grid max-w-xl grid-cols-2 gap-6 border-t border-white/15 pt-7 sm:grid-cols-4">
              <div>
                <div className="font-mono text-2xl font-semibold text-white tabular-nums">10</div>
                <div className="mt-1 text-xs text-slate-400">Payout rails</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold text-white tabular-nums">8</div>
                <div className="mt-1 text-xs text-slate-400">Crypto assets</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold text-white tabular-nums">0%</div>
                <div className="mt-1 text-xs text-slate-400">Trade fee</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold text-white tabular-nums">24/7</div>
                <div className="mt-1 text-xs text-slate-400">Account access</div>
              </div>
            </div>

            {/* Live market quote preview */}
            {featuredMarkets.length > 0 ? (
              <div className="mt-8 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
                {featuredMarkets.map((m) => {
                  const pos = m.change24h >= 0;
                  return (
                    <div
                      key={m.symbol}
                      className="rounded-lg border border-white/12 bg-white/5 px-3.5 py-2.5 backdrop-blur-sm"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-medium text-slate-200">{m.symbol}</span>
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            pos ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {pos ? '+' : ''}
                          {m.change24h.toFixed(2)}%
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                        {formatCryptoPrice(m.price)}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Live Markets Section */}
      <section id="markets" className="mx-auto max-w-[1280px] px-6 py-16 lg:px-10">
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-950">Live Digital Asset Markets</h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Trade leading cryptocurrencies directly against your available USD balance with zero trading fees.
            </p>
          </div>
          <button
            type="button"
            onClick={() => focusLogin('user')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:text-emerald-900 whitespace-nowrap"
          >
            Sign in to trade
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3.5">Asset</th>
                  <th className="px-4 py-3.5 text-right">Price (USD)</th>
                  <th className="px-4 py-3.5 text-right">24h Change</th>
                  <th className="px-4 py-3.5 text-right">Market Cap</th>
                  <th className="px-6 py-3.5 text-right">Trend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {markets.map((asset) => {
                  const pos = asset.change24h >= 0;
                  return (
                    <tr key={asset.symbol} className="hover:bg-slate-50/70">
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-3">
                          <span
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white"
                            style={{ backgroundColor: asset.color }}
                          >
                            {asset.symbol.slice(0, 3)}
                          </span>
                          <div>
                            <div className="font-medium text-slate-900">{asset.name}</div>
                            <div className="font-mono text-xs text-slate-500">{asset.symbol}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {formatCryptoPrice(asset.price)}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-mono text-xs font-medium tabular-nums ${
                          pos ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {pos ? '+' : ''}
                        {asset.change24h.toFixed(2)}%
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                        ${asset.marketCapB}B
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex justify-end">
                          <Sparkline points={asset.sparkline} positive={pos} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {markets.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-sm text-slate-500">
                      Loading live market quotes…
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Supported Payout Methods */}
      <section id="payouts" className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-[1280px] px-6 py-16 lg:px-10">
          <div className="mb-10 max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-950">
              Flexible Withdrawal Options
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Withdraw available cash balances through ten supported payment rails with clear fees, speed
              estimates, and administrator verification.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {PAYOUT_METHODS.map((m) => {
              const Icon = railIcon(m.category);
              return (
                <div
                  key={m.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-5"
                >
                  <div>
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="mt-4 text-sm font-semibold text-slate-950">{m.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">{m.speed}</p>
                  </div>
                  <div className="mt-4 border-t border-slate-200/80 pt-3 text-xs text-slate-600">
                    {m.feeFlat === 0 && m.feePercent === 0
                      ? 'Fee-free'
                      : m.feePercent > 0
                        ? `${formatUSD(m.feeFlat)} + ${m.feePercent}%`
                        : `${formatUSD(m.feeFlat)} flat`}{' '}
                    · Min {formatUSD(m.minAmount)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Institutional Controls / Security */}
      <section id="security" className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-[1280px] px-6 py-16 lg:px-10">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            <div>
              <div className="text-xs font-medium text-emerald-700">01. Credential Security</div>
              <h3 className="mt-2 text-base font-semibold text-slate-950">Salted Password Protection</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Every administrator and customer password is protected with random-salted scrypt hashing and
                verified exclusively on the server using timing-safe comparison.
              </p>
            </div>
            <div>
              <div className="text-xs font-medium text-emerald-700">02. Balance Integrity</div>
              <h3 className="mt-2 text-base font-semibold text-slate-950">Atomic Account Ledger</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Deposits, manual adjustments, crypto trades, withdrawal holds, and refunds are logged
                automatically with timestamps, actors, and exact amounts.
              </p>
            </div>
            <div>
              <div className="text-xs font-medium text-emerald-700">03. Payout Oversight</div>
              <h3 className="mt-2 text-base font-semibold text-slate-950">Admin Review Workflow</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Withdrawal requests reserve funds immediately and remain pending until approved with a
                reference code or rejected with an automatic refund.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-col items-start justify-between gap-4 px-6 py-8 text-xs text-slate-500 sm:flex-row sm:items-center lg:px-10">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" tone="dark" />
            <span className="font-semibold text-slate-900">CryptoVest</span>
            <span aria-hidden="true">·</span>
            <span>Loan &amp; Crypto Investment Platform</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#markets" className="hover:text-slate-900">
              Markets
            </a>
            <a href="#payouts" className="hover:text-slate-900">
              Withdrawals
            </a>
            <button
              type="button"
              onClick={() => focusLogin('admin')}
              className="hover:text-slate-900"
            >
              Admin Console
            </button>
            <span>&copy; {new Date().getFullYear()} CryptoVest</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
