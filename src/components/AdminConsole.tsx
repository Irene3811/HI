import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  DollarSign,
  Eye,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Pencil,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  ShieldAlert,
  Trash2,
  TrendingUp,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  PAYOUT_METHOD_MAP,
  formatCryptoPrice,
  formatCryptoQty,
  formatDateTime,
  formatUSD,
  type AccountStatus,
  type AccountTier,
  type AdminUserView,
  type MarketAsset,
  type TransactionRecord,
  type WithdrawalRecord,
  type WithdrawalStatus,
} from '../shared/types';
import { BrandMark } from './BrandMark';
import { Modal } from './Modal';
import { Sparkline } from './Sparkline';

interface AdminStats {
  userCount: number;
  activeUserCount: number;
  totalCash: number;
  totalCrypto: number;
  totalAum: number;
  pendingWithdrawalCount: number;
  pendingWithdrawalAmount: number;
}

interface AdminOverviewResponse {
  stats: AdminStats;
  users: AdminUserView[];
  withdrawals: WithdrawalRecord[];
  transactions: TransactionRecord[];
  markets: MarketAsset[];
}

type AdminTab = 'dashboard' | 'accounts' | 'withdrawals' | 'markets' | 'ledger';

interface AdminConsoleProps {
  adminId: string;
  onSignOut: () => void;
}

function txTypeLabel(type: TransactionRecord['type']): string {
  switch (type) {
    case 'deposit':
      return 'Credit / Deposit';
    case 'debit':
      return 'Balance Debit';
    case 'balance_set':
      return 'Balance Set';
    case 'buy':
      return 'Crypto Buy';
    case 'sell':
      return 'Crypto Sell';
    case 'withdrawal_request':
      return 'Withdrawal Held';
    case 'withdrawal_approved':
      return 'Payout Sent';
    case 'withdrawal_refund':
      return 'Withdrawal Refund';
    case 'holding_adjust':
      return 'Position Adjust';
    default:
      return type;
  }
}

function WithdrawalStatusText({ status }: { status: WithdrawalStatus }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Approved
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
        <XCircle className="h-3.5 w-3.5" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
      <Clock className="h-3.5 w-3.5" />
      Pending
    </span>
  );
}

export function AdminConsole({ adminId, onSignOut }: AdminConsoleProps) {
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [wdFilter, setWdFilter] = useState<'all' | WithdrawalStatus>('all');
  const [ledgerUserFilter, setLedgerUserFilter] = useState('');

  // Modals state
  const [createOpen, setCreateOpen] = useState(false);
  const [detailUser, setDetailUser] = useState<AdminUserView | null>(null);
  const [balanceUser, setBalanceUser] = useState<AdminUserView | null>(null);
  const [holdingsUser, setHoldingsUser] = useState<AdminUserView | null>(null);
  const [profileUser, setProfileUser] = useState<AdminUserView | null>(null);
  const [resetPwUser, setResetPwUser] = useState<AdminUserView | null>(null);
  const [deleteUser, setDeleteUser] = useState<AdminUserView | null>(null);
  const [reviewWd, setReviewWd] = useState<WithdrawalRecord | null>(null);

  // Create form
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newBalance, setNewBalance] = useState('0');
  const [newTier, setNewTier] = useState<AccountTier>('standard');
  const [newNotes, setNewNotes] = useState('');
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState('');

  // Balance edit form
  const [balMode, setBalMode] = useState<'set' | 'add' | 'subtract'>('set');
  const [balAmount, setBalAmount] = useState('');
  const [balNote, setBalNote] = useState('');

  // Holdings edit form
  const [holdAsset, setHoldAsset] = useState('BTC');
  const [holdMode, setHoldMode] = useState<'add' | 'set' | 'subtract'>('add');
  const [holdQty, setHoldQty] = useState('');
  const [holdCost, setHoldCost] = useState('');
  const [holdNote, setHoldNote] = useState('');

  // Profile edit form
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editTier, setEditTier] = useState<AccountTier>('standard');
  const [editStatus, setEditStatus] = useState<AccountStatus>('active');
  const [editNotes, setEditNotes] = useState('');

  // Reset password form
  const [resetPwValue, setResetPwValue] = useState('');

  // Withdrawal process form
  const [wdNote, setWdNote] = useState('');
  const [wdRef, setWdRef] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? '' : curr)), 3500);
  }, []);

  const copyText = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(text);
      setTimeout(() => setCopiedId((c) => (c === text ? null : c)), 1500);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  }, []);

  const loadOverview = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const res = await apiRequest<AdminOverviewResponse>('/api/admin/overview');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin console data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOverview(false);
  }, [loadOverview]);

  const priceMap = useMemo(() => {
    const map = new Map<string, number>();
    (data?.markets || []).forEach((m) => map.set(m.symbol, m.price));
    return map;
  }, [data?.markets]);

  const userHoldingsUsd = useCallback(
    (u: AdminUserView) =>
      Object.entries(u.holdings).reduce((sum, [sym, pos]) => {
        return sum + pos.quantity * (priceMap.get(sym) || pos.avgCost || 0);
      }, 0),
    [priceMap]
  );

  const filteredUsers = useMemo(() => {
    const list = data?.users || [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.id.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [data?.users, userSearch]);

  const filteredWithdrawals = useMemo(() => {
    const list = data?.withdrawals || [];
    if (wdFilter === 'all') return list;
    return list.filter((w) => w.status === wdFilter);
  }, [data?.withdrawals, wdFilter]);

  const filteredTransactions = useMemo(() => {
    const list = data?.transactions || [];
    const q = ledgerUserFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (t) =>
        t.userId.toLowerCase().includes(q) ||
        t.note.toLowerCase().includes(q) ||
        (t.asset || '').toLowerCase().includes(q)
    );
  }, [data?.transactions, ledgerUserFilter]);

  function openCreateModal() {
    setNewId('');
    setNewName('');
    setNewEmail('');
    setNewPass('');
    setNewBalance('0');
    setNewTier('standard');
    setNewNotes('');
    setFormError('');
    setCreateOpen(true);
  }

  function openBalanceModal(u: AdminUserView) {
    setDetailUser(null);
    setBalanceUser(u);
    setBalMode('set');
    setBalAmount(u.cashBalance.toFixed(2));
    setBalNote('');
    setFormError('');
  }

  function openHoldingsModal(u: AdminUserView) {
    setDetailUser(null);
    setHoldingsUser(u);
    setHoldAsset('BTC');
    setHoldMode('add');
    setHoldQty('');
    setHoldCost('');
    setHoldNote('');
    setFormError('');
  }

  function openProfileModal(u: AdminUserView) {
    setDetailUser(null);
    setProfileUser(u);
    setEditName(u.displayName);
    setEditEmail(u.email);
    setEditTier(u.tier);
    setEditStatus(u.status);
    setEditNotes(u.notes);
    setFormError('');
  }

  function openResetPwModal(u: AdminUserView) {
    setDetailUser(null);
    setResetPwUser(u);
    setResetPwValue('');
    setFormError('');
  }

  function openReviewWd(wd: WithdrawalRecord) {
    setReviewWd(wd);
    setWdNote(wd.adminNote || '');
    setWdRef(wd.referenceCode || '');
    setFormError('');
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    setFormBusy(true);
    try {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          id: newId.trim(),
          displayName: newName.trim(),
          email: newEmail.trim(),
          password: newPass,
          initialBalance: Number(newBalance || 0),
          tier: newTier,
          notes: newNotes.trim(),
        }),
      });
      setCreateOpen(false);
      await loadOverview(true);
      showToast(`Created customer account ${newId.trim()}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setFormBusy(false);
    }
  }

  async function handleEditBalance(e: FormEvent) {
    e.preventDefault();
    if (!balanceUser) return;
    setFormError('');
    setFormBusy(true);
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(balanceUser.id)}/balance`, {
        method: 'POST',
        body: JSON.stringify({
          mode: balMode,
          amount: Number(balAmount),
          note: balNote.trim(),
        }),
      });
      const updatedId = balanceUser.id;
      setBalanceUser(null);
      await loadOverview(true);
      showToast(`Updated cash balance for ${updatedId}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update balance.');
    } finally {
      setFormBusy(false);
    }
  }

  async function handleEditHoldings(e: FormEvent) {
    e.preventDefault();
    if (!holdingsUser) return;
    setFormError('');
    setFormBusy(true);
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(holdingsUser.id)}/holdings`, {
        method: 'POST',
        body: JSON.stringify({
          asset: holdAsset,
          mode: holdMode,
          quantity: Number(holdQty),
          avgCost: holdCost ? Number(holdCost) : undefined,
          note: holdNote.trim(),
        }),
      });
      const targetId = holdingsUser.id;
      setHoldingsUser(null);
      await loadOverview(true);
      showToast(`Updated ${holdAsset} position for ${targetId}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update crypto holding.');
    } finally {
      setFormBusy(false);
    }
  }

  async function handleUpdateProfile(e: FormEvent) {
    e.preventDefault();
    if (!profileUser) return;
    setFormError('');
    setFormBusy(true);
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(profileUser.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: editName.trim(),
          email: editEmail.trim(),
          tier: editTier,
          status: editStatus,
          notes: editNotes.trim(),
        }),
      });
      const targetId = profileUser.id;
      setProfileUser(null);
      await loadOverview(true);
      showToast(`Saved profile updates for ${targetId}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setFormBusy(false);
    }
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    if (!resetPwUser) return;
    setFormError('');
    setFormBusy(true);
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(resetPwUser.id)}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password: resetPwValue }),
      });
      const targetId = resetPwUser.id;
      setResetPwUser(null);
      showToast(`Password reset for ${targetId}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setFormBusy(false);
    }
  }

  async function handleDeleteUser() {
    if (!deleteUser) return;
    setFormError('');
    setFormBusy(true);
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(deleteUser.id)}`, {
        method: 'DELETE',
      });
      const targetId = deleteUser.id;
      setDeleteUser(null);
      await loadOverview(true);
      showToast(`Deleted customer account ${targetId}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not delete account.');
    } finally {
      setFormBusy(false);
    }
  }

  async function handleProcessWithdrawal(action: 'approve' | 'reject') {
    if (!reviewWd) return;
    setFormError('');
    setFormBusy(true);
    try {
      await apiRequest(`/api/admin/withdrawals/${encodeURIComponent(reviewWd.id)}/process`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          adminNote: wdNote.trim(),
          referenceCode: wdRef.trim(),
        }),
      });
      const wdId = reviewWd.id;
      setReviewWd(null);
      await loadOverview(true);
      showToast(action === 'approve' ? `Approved withdrawal ${wdId}.` : `Rejected and refunded ${wdId}.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not process withdrawal.');
    } finally {
      setFormBusy(false);
    }
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard; count?: number }> = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'accounts', label: 'Customers', icon: Users, count: data?.stats.userCount },
    {
      id: 'withdrawals',
      label: 'Withdrawals',
      icon: ArrowLeftRight,
      count: data?.stats.pendingWithdrawalCount || undefined,
    },
    { id: 'markets', label: 'Markets', icon: TrendingUp },
    { id: 'ledger', label: 'Ledger', icon: ScrollText },
  ];

  const activeNavTitle = navItems.find((n) => n.id === tab)?.label || 'Overview';
  const cashPct = data && data.stats.totalAum > 0 ? Math.round((data.stats.totalCash / data.stats.totalAum) * 100) : 0;
  const cryptoPct = data && data.stats.totalAum > 0 ? 100 - cashPct : 0;

  return (
    <div className="flex min-h-screen w-full bg-slate-50 text-slate-900">
      {/* Executive Dark Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col bg-[#0B1220] text-slate-300 lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-white/10 px-6">
          <BrandMark size="sm" tone="light" />
          <span className="text-base font-semibold tracking-tight text-white whitespace-nowrap">
            CryptoVest
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Admin navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white/10 text-white'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-400' : ''}`} />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined ? (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      item.id === 'withdrawals'
                        ? 'font-semibold text-amber-400'
                        : active
                          ? 'text-slate-200'
                          : 'text-slate-500'
                    }`}
                  >
                    {item.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="mb-3 px-2">
            <div className="truncate font-mono text-xs font-medium text-white">{adminId}</div>
            <div className="text-[11px] text-slate-400">Administrator</div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-xs font-medium text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileNavOpen(false)} />
          <div className="relative flex w-64 flex-col bg-[#0B1220] text-slate-300 shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
              <div className="flex items-center gap-2">
                <BrandMark size="sm" tone="light" />
                <span className="text-base font-semibold text-white">CryptoVest</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {item.count !== undefined ? (
                      <span className="font-mono text-xs tabular-nums">{item.count}</span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-white/10 p-4">
              <button
                type="button"
                onClick={onSignOut}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-400 hover:bg-white/5 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden whitespace-nowrap text-slate-400 sm:inline">Admin Console</span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="truncate font-semibold text-slate-950">{activeNavTitle}</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadOverview(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Customer
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {toast ? (
            <div className="mb-5 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
              <span>{toast}</span>
              <button type="button" onClick={() => setToast('')} className="text-emerald-700 hover:text-emerald-950">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {error ? (
            <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
                ))}
              </div>
              <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
            </div>
          ) : data ? (
            <>
              {/* OVERVIEW */}
              {tab === 'dashboard' ? (
                <div className="space-y-7">
                  {/* Context summary */}
                  <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h1 className="text-lg font-semibold tracking-tight text-slate-950">
                        Platform Operations Summary
                      </h1>
                      <p className="mt-1 text-xs text-slate-500">
                        Manage customer IDs, balances, crypto allocations, and withdrawal approvals from one ledger.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('accounts')}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Manage Customers
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setWdFilter('pending');
                          setTab('withdrawals');
                        }}
                        className="rounded-lg bg-slate-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                      >
                        Review Payouts ({data.stats.pendingWithdrawalCount})
                      </button>
                    </div>
                  </div>

                  {/* KPIs */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <div className="text-xs font-medium text-slate-500">Total Assets Managed</div>
                      <div className="mt-2 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                        {formatUSD(data.stats.totalAum)}
                      </div>
                      <div className="mt-2 text-xs text-slate-500">
                        {data.stats.activeUserCount} active · {data.stats.userCount} total customers
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <div className="text-xs font-medium text-slate-500">Customer Cash Balances</div>
                      <div className="mt-2 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                        {formatUSD(data.stats.totalCash)}
                      </div>
                      <div className="mt-2 text-xs text-slate-500">
                        {cashPct}% of total managed assets
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <div className="text-xs font-medium text-slate-500">Crypto Positions Value</div>
                      <div className="mt-2 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                        {formatUSD(data.stats.totalCrypto)}
                      </div>
                      <div className="mt-2 text-xs text-slate-500">
                        {cryptoPct}% of total managed assets
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <div className="text-xs font-medium text-slate-500">Pending Withdrawals</div>
                      <div className="mt-2 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                        {formatUSD(data.stats.pendingWithdrawalAmount)}
                      </div>
                      <div className="mt-2 text-xs font-medium text-amber-700">
                        {data.stats.pendingWithdrawalCount} awaiting review
                      </div>
                    </div>
                  </div>

                  {/* AUM distribution bar */}
                  {data.stats.totalAum > 0 ? (
                    <section className="rounded-xl border border-slate-200 bg-white px-6 py-4">
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800">Platform Asset Split</span>
                        <div className="flex items-center gap-4 font-mono tabular-nums text-slate-600">
                          <span>Cash USD: {cashPct}%</span>
                          <span>Crypto: {cryptoPct}%</span>
                        </div>
                      </div>
                      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div style={{ width: `${cashPct}%` }} className="bg-slate-800" />
                        <div style={{ width: `${cryptoPct}%` }} className="bg-emerald-600" />
                      </div>
                    </section>
                  ) : null}

                  {/* Pending withdrawals */}
                  <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-950">Pending Withdrawal Queue</h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Review PayPal, Wire, Chime, and wallet payouts before release.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setWdFilter('pending');
                          setTab('withdrawals');
                        }}
                        className="text-xs font-medium text-emerald-700 hover:text-emerald-900 whitespace-nowrap"
                      >
                        View all
                      </button>
                    </div>
                    {data.withdrawals.filter((w) => w.status === 'pending').length === 0 ? (
                      <div className="px-6 py-10 text-center text-sm text-slate-500">
                        No pending withdrawal requests right now.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] text-left text-sm">
                          <thead className="border-b border-slate-100 bg-slate-50/60 text-xs font-medium text-slate-500">
                            <tr>
                              <th className="px-6 py-3">Request</th>
                              <th className="px-4 py-3">Customer</th>
                              <th className="px-4 py-3">Method &amp; Destination</th>
                              <th className="px-4 py-3 text-right">Amount</th>
                              <th className="px-6 py-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {data.withdrawals
                              .filter((w) => w.status === 'pending')
                              .slice(0, 5)
                              .map((wd) => (
                                <tr key={wd.id} className="hover:bg-slate-50/70">
                                  <td className="px-6 py-3.5">
                                    <div className="font-mono text-xs font-medium text-slate-900">{wd.id}</div>
                                    <div className="text-[11px] text-slate-500">{formatDateTime(wd.createdAt)}</div>
                                  </td>
                                  <td className="px-4 py-3.5">
                                    <div className="text-xs font-medium text-slate-900">{wd.userDisplayName}</div>
                                    <div className="font-mono text-[11px] text-slate-500">{wd.userId}</div>
                                  </td>
                                  <td className="px-4 py-3.5 text-xs text-slate-700">
                                    <div>{PAYOUT_METHOD_MAP[wd.method]?.name || wd.method}</div>
                                    <div className="text-[11px] text-slate-500">{wd.maskedDestination}</div>
                                  </td>
                                  <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                    {formatUSD(wd.amount)}
                                  </td>
                                  <td className="px-6 py-3.5 text-right">
                                    <button
                                      type="button"
                                      onClick={() => openReviewWd(wd)}
                                      className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                                    >
                                      Review
                                    </button>
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* Customers quick preview */}
                  <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-950">Customer Accounts</h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Manage custom IDs, passwords, cash balances, and crypto holdings.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('accounts')}
                        className="text-xs font-medium text-emerald-700 hover:text-emerald-900 whitespace-nowrap"
                      >
                        View all customers
                      </button>
                    </div>
                    {data.users.length === 0 ? (
                      <div className="px-6 py-12 text-center">
                        <p className="text-sm font-medium text-slate-700">No customer accounts created yet.</p>
                        <p className="mt-1 text-xs text-slate-400">
                          Create a customer with any custom ID, password, and starting balance to get started.
                        </p>
                        <button
                          type="button"
                          onClick={openCreateModal}
                          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Create First Customer
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[700px] text-left text-sm">
                          <thead className="border-b border-slate-100 bg-slate-50/60 text-xs font-medium text-slate-500">
                            <tr>
                              <th className="px-6 py-3">Customer</th>
                              <th className="px-4 py-3">User ID</th>
                              <th className="px-4 py-3">Status</th>
                              <th className="px-4 py-3 text-right">Cash Balance</th>
                              <th className="px-4 py-3 text-right">Crypto Value</th>
                              <th className="px-6 py-3 text-right">Quick Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {data.users.slice(0, 6).map((u) => {
                              const cryptoVal = userHoldingsUsd(u);
                              return (
                                <tr key={u.id} className="hover:bg-slate-50/70">
                                  <td className="px-6 py-3.5">
                                    <div className="text-xs font-medium text-slate-900">{u.displayName}</div>
                                    <div className="text-[11px] text-slate-500">
                                      {u.tier.charAt(0).toUpperCase() + u.tier.slice(1)}
                                      {u.email ? ` · ${u.email}` : ''}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3.5 font-mono text-xs text-slate-700">{u.id}</td>
                                  <td className="px-4 py-3.5">
                                    <span
                                      className={`text-xs font-medium ${
                                        u.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                                      }`}
                                    >
                                      {u.status === 'active' ? 'Active' : 'Frozen'}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3.5 text-right font-mono text-xs font-medium text-slate-900 tabular-nums">
                                    {formatUSD(u.cashBalance)}
                                  </td>
                                  <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                                    {formatUSD(cryptoVal)}
                                  </td>
                                  <td className="px-6 py-3.5 text-right">
                                    <button
                                      type="button"
                                      onClick={() => openBalanceModal(u)}
                                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                                    >
                                      Edit Balance
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              ) : null}

              {/* CUSTOMERS */}
              {tab === 'accounts' ? (
                <div className="space-y-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative max-w-sm flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search by User ID, name, or email…"
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div className="text-xs text-slate-500">
                      Showing {filteredUsers.length} of {data.users.length} customers
                    </div>
                  </div>

                  <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    {filteredUsers.length === 0 ? (
                      <div className="px-6 py-14 text-center">
                        <p className="text-sm font-medium text-slate-800">
                          {data.users.length === 0 ? 'No customer accounts yet' : 'No matching customers'}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {data.users.length === 0
                            ? 'Click Create Customer to assign any User ID, password, and starting balance.'
                            : 'Try clearing your search filter.'}
                        </p>
                        {data.users.length === 0 ? (
                          <button
                            type="button"
                            onClick={openCreateModal}
                            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Create Customer
                          </button>
                        ) : null}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[960px] text-left text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                            <tr>
                              <th className="px-6 py-3">Customer</th>
                              <th className="px-4 py-3">User ID</th>
                              <th className="px-4 py-3">Status / Tier</th>
                              <th className="px-4 py-3 text-right">Cash (USD)</th>
                              <th className="px-4 py-3 text-right">Crypto Value</th>
                              <th className="px-4 py-3 text-right">Total</th>
                              <th className="px-6 py-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredUsers.map((u) => {
                              const cryptoVal = userHoldingsUsd(u);
                              const total = u.cashBalance + cryptoVal;
                              return (
                                <tr key={u.id} className="hover:bg-slate-50/70">
                                  <td className="px-6 py-4">
                                    <div className="text-sm font-medium text-slate-900">{u.displayName}</div>
                                    <div className="text-xs text-slate-500">
                                      {u.email || 'No email'}
                                      {u.notes ? ` · ${u.notes}` : ''}
                                    </div>
                                  </td>
                                  <td className="px-4 py-4">
                                    <div className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-slate-800">
                                      <span>{u.id}</span>
                                      <button
                                        type="button"
                                        onClick={() => copyText(u.id)}
                                        className="rounded p-0.5 text-slate-400 hover:text-slate-700"
                                        title="Copy User ID"
                                        aria-label={`Copy ${u.id}`}
                                      >
                                        {copiedId === u.id ? (
                                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                                        ) : (
                                          <Copy className="h-3.5 w-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  </td>
                                  <td className="px-4 py-4 text-xs">
                                    <span
                                      className={`font-medium ${
                                        u.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                                      }`}
                                    >
                                      {u.status === 'active' ? 'Active' : 'Frozen'}
                                    </span>
                                    <span className="mx-1.5 text-slate-300">·</span>
                                    <span className="text-slate-600">
                                      {u.tier.charAt(0).toUpperCase() + u.tier.slice(1)}
                                    </span>
                                  </td>
                                  <td className="px-4 py-4 text-right font-mono text-xs font-medium text-slate-900 tabular-nums">
                                    {formatUSD(u.cashBalance)}
                                  </td>
                                  <td className="px-4 py-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                                    {formatUSD(cryptoVal)}
                                  </td>
                                  <td className="px-4 py-4 text-right font-mono text-xs font-semibold text-slate-950 tabular-nums">
                                    {formatUSD(total)}
                                  </td>
                                  <td className="px-6 py-4">
                                    <div className="flex items-center justify-end gap-1">
                                      <button
                                        type="button"
                                        onClick={() => openBalanceModal(u)}
                                        title="Edit cash balance"
                                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                                      >
                                        <DollarSign className="h-3.5 w-3.5" />
                                        Balance
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openHoldingsModal(u)}
                                        title="Edit crypto holdings"
                                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                                      >
                                        <Coins className="h-3.5 w-3.5" />
                                        Crypto
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDetailUser(u)}
                                        title="View account summary"
                                        aria-label={`View details for ${u.id}`}
                                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                      >
                                        <Eye className="h-4 w-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openResetPwModal(u)}
                                        title="Reset password"
                                        aria-label={`Reset password for ${u.id}`}
                                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                      >
                                        <KeyRound className="h-4 w-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openProfileModal(u)}
                                        title="Edit profile & status"
                                        aria-label={`Edit profile for ${u.id}`}
                                        className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                      >
                                        <Pencil className="h-4 w-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setFormError('');
                                          setDeleteUser(u);
                                        }}
                                        title="Delete account"
                                        aria-label={`Delete ${u.id}`}
                                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              ) : null}

              {/* WITHDRAWALS */}
              {tab === 'withdrawals' ? (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                      {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setWdFilter(status)}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                            wdFilter === status
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {status}
                        </button>
                      ))}
                    </div>
                    <div className="text-xs text-slate-500">
                      {filteredWithdrawals.length} withdrawal request
                      {filteredWithdrawals.length === 1 ? '' : 's'}
                    </div>
                  </div>

                  <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    {filteredWithdrawals.length === 0 ? (
                      <div className="px-6 py-14 text-center text-sm text-slate-500">
                        No withdrawal requests match this filter.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[860px] text-left text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                            <tr>
                              <th className="px-6 py-3">Request ID</th>
                              <th className="px-4 py-3">Customer</th>
                              <th className="px-4 py-3">Rail &amp; Destination</th>
                              <th className="px-4 py-3 text-right">Gross</th>
                              <th className="px-4 py-3 text-right">Net Payout</th>
                              <th className="px-4 py-3">Status</th>
                              <th className="px-6 py-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredWithdrawals.map((wd) => (
                              <tr key={wd.id} className="hover:bg-slate-50/70">
                                <td className="px-6 py-3.5">
                                  <div className="font-mono text-xs font-medium text-slate-900">{wd.id}</div>
                                  <div className="text-[11px] text-slate-500">{formatDateTime(wd.createdAt)}</div>
                                </td>
                                <td className="px-4 py-3.5">
                                  <div className="text-xs font-medium text-slate-900">{wd.userDisplayName}</div>
                                  <div className="font-mono text-[11px] text-slate-500">{wd.userId}</div>
                                </td>
                                <td className="px-4 py-3.5">
                                  <div className="text-xs font-medium text-slate-800">
                                    {PAYOUT_METHOD_MAP[wd.method]?.name || wd.method}
                                  </div>
                                  <div className="text-[11px] text-slate-500">{wd.maskedDestination}</div>
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                                  {formatUSD(wd.amount)}
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                  {formatUSD(wd.netAmount)}
                                </td>
                                <td className="px-4 py-3.5">
                                  <WithdrawalStatusText status={wd.status} />
                                </td>
                                <td className="px-6 py-3.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => openReviewWd(wd)}
                                    className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                                  >
                                    {wd.status === 'pending' ? 'Review' : 'Details'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              ) : null}

              {/* MARKETS */}
              {tab === 'markets' ? (
                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-200 px-6 py-4">
                    <h2 className="text-sm font-semibold text-slate-950">Supported Crypto Assets</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Reference USD prices used for customer buy/sell orders and portfolio valuations.
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-sm">
                      <thead className="border-b border-slate-100 bg-slate-50/60 text-xs font-medium text-slate-500">
                        <tr>
                          <th className="px-6 py-3">Asset</th>
                          <th className="px-4 py-3 text-right">Price (USD)</th>
                          <th className="px-4 py-3 text-right">24h Change</th>
                          <th className="px-4 py-3 text-right">Market Cap</th>
                          <th className="px-6 py-3 text-right">Trend</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.markets.map((asset) => {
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
                                    <div className="text-sm font-medium text-slate-900">{asset.name}</div>
                                    <div className="font-mono text-xs text-slate-500">{asset.symbol}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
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
                      </tbody>
                    </table>
                  </div>
                </section>
              ) : null}

              {/* LEDGER */}
              {tab === 'ledger' ? (
                <div className="space-y-5">
                  <div className="relative max-w-sm">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={ledgerUserFilter}
                      onChange={(e) => setLedgerUserFilter(e.target.value)}
                      placeholder="Filter by User ID, asset, or note…"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    {filteredTransactions.length === 0 ? (
                      <div className="px-6 py-12 text-center text-sm text-slate-500">
                        No ledger entries recorded yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] text-left text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                            <tr>
                              <th className="px-6 py-3">Timestamp</th>
                              <th className="px-4 py-3">User ID</th>
                              <th className="px-4 py-3">Entry Type</th>
                              <th className="px-4 py-3">Details</th>
                              <th className="px-4 py-3">Actor</th>
                              <th className="px-6 py-3 text-right">Amount (USD)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredTransactions.map((tx) => (
                              <tr key={tx.id} className="hover:bg-slate-50/70">
                                <td className="px-6 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                  {formatDateTime(tx.createdAt)}
                                </td>
                                <td className="px-4 py-3 font-mono text-xs font-medium text-slate-900">
                                  {tx.userId}
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-700">{txTypeLabel(tx.type)}</td>
                                <td className="px-4 py-3 text-xs text-slate-600">{tx.note}</td>
                                <td className="px-4 py-3 font-mono text-[11px] text-slate-400">{tx.actor}</td>
                                <td
                                  className={`px-6 py-3 text-right font-mono text-xs font-semibold tabular-nums ${
                                    tx.amount > 0
                                      ? 'text-emerald-700'
                                      : tx.amount < 0
                                        ? 'text-red-700'
                                        : 'text-slate-600'
                                  }`}
                                >
                                  {formatUSD(tx.amount, true)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              ) : null}
            </>
          ) : null}
        </main>
      </div>

      {/* CUSTOMER DETAIL MODAL */}
      <Modal
        open={detailUser !== null}
        onClose={() => setDetailUser(null)}
        title={detailUser ? `${detailUser.displayName} (${detailUser.id})` : 'Customer Account'}
        description={
          detailUser
            ? `${detailUser.tier.charAt(0).toUpperCase() + detailUser.tier.slice(1)} Tier · ${detailUser.status === 'active' ? 'Active' : 'Frozen'}`
            : undefined
        }
        maxWidthClass="max-w-xl"
      >
        {detailUser ? (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
              <div>
                <div className="text-slate-500">Cash Balance</div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {formatUSD(detailUser.cashBalance)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Crypto Value</div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {formatUSD(userHoldingsUsd(detailUser))}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Total Value</div>
                <div className="mt-1 font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                  {formatUSD(detailUser.cashBalance + userHoldingsUsd(detailUser))}
                </div>
              </div>
            </div>

            <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-slate-500">Email</dt>
                <dd className="text-slate-900">{detailUser.email || 'Not provided'}</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-slate-500">Created</dt>
                <dd className="text-slate-900">{formatDateTime(detailUser.createdAt)}</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-slate-500">Last Login</dt>
                <dd className="text-slate-900">
                  {detailUser.lastLoginAt ? formatDateTime(detailUser.lastLoginAt) : 'Never'}
                </dd>
              </div>
              {detailUser.notes ? (
                <div className="px-4 py-2.5">
                  <dt className="text-slate-500">Admin Note</dt>
                  <dd className="mt-1 text-slate-900">{detailUser.notes}</dd>
                </div>
              ) : null}
            </dl>

            <div>
              <div className="mb-2 text-xs font-semibold text-slate-800">Crypto Holdings</div>
              {Object.keys(detailUser.holdings).length === 0 ? (
                <div className="rounded-lg border border-slate-200 px-4 py-4 text-center text-xs text-slate-500">
                  No crypto positions held.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
                  {Object.entries(detailUser.holdings).map(([sym, pos]) => {
                    const mktPrice = priceMap.get(sym) || pos.avgCost || 0;
                    return (
                      <div key={sym} className="flex items-center justify-between px-4 py-2.5 font-mono tabular-nums">
                        <span className="font-semibold text-slate-900">
                          {sym} · {formatCryptoQty(pos.quantity)}
                        </span>
                        <span className="text-slate-700">{formatUSD(pos.quantity * mktPrice)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => openResetPwModal(detailUser)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset Password
              </button>
              <button
                type="button"
                onClick={() => openHoldingsModal(detailUser)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Edit Crypto
              </button>
              <button
                type="button"
                onClick={() => openBalanceModal(detailUser)}
                className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800"
              >
                Edit Cash Balance
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* CREATE CUSTOMER MODAL */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Customer Account"
        description="Assign any custom User ID, password, and initial USD balance."
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">User ID *</label>
              <input
                type="text"
                required
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                placeholder="e.g. client-401"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Password *</label>
              <input
                type="text"
                required
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="Initial sign-in password"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Full Name *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Jordan Ellis"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Email ID (for login)</label>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="jordan@example.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Initial Balance (USD)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={newBalance}
                onChange={(e) => setNewBalance(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Account Tier</label>
              <select
                value={newTier}
                onChange={(e) => setNewTier(e.target.value as AccountTier)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                <option value="standard">Standard</option>
                <option value="premier">Premier</option>
                <option value="institutional">Institutional</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Internal Admin Note</label>
            <input
              type="text"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Visible only in the admin console"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          {formError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {formError}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formBusy}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {formBusy ? 'Creating…' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* EDIT BALANCE MODAL */}
      <Modal
        open={balanceUser !== null}
        onClose={() => setBalanceUser(null)}
        title={`Edit Cash Balance — ${balanceUser?.displayName || ''}`}
        description={
          balanceUser
            ? `User ID: ${balanceUser.id} · Current balance: ${formatUSD(balanceUser.cashBalance)}`
            : undefined
        }
      >
        <form onSubmit={handleEditBalance} className="space-y-4">
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
            {([
              { id: 'set', label: 'Set Exact' },
              { id: 'add', label: 'Add (+)' },
              { id: 'subtract', label: 'Subtract (−)' },
            ] as const).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setBalMode(m.id);
                  if (m.id === 'set' && balanceUser) setBalAmount(balanceUser.cashBalance.toFixed(2));
                  else setBalAmount('');
                }}
                className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                  balMode === m.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Amount (USD)</label>
            <input
              type="number"
              required
              step="0.01"
              min="0"
              value={balAmount}
              onChange={(e) => setBalAmount(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Reason / Ledger Note</label>
            <input
              type="text"
              value={balNote}
              onChange={(e) => setBalNote(e.target.value)}
              placeholder="e.g. Wire deposit confirmed, Credit, Manual adjustment"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          {formError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {formError}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBalanceUser(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formBusy}
              className="rounded-lg bg-slate-950 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {formBusy ? 'Updating…' : 'Apply Balance Update'}
            </button>
          </div>
        </form>
      </Modal>

      {/* EDIT CRYPTO HOLDINGS MODAL */}
      <Modal
        open={holdingsUser !== null}
        onClose={() => setHoldingsUser(null)}
        title={`Edit Crypto Position — ${holdingsUser?.displayName || ''}`}
        description={holdingsUser ? `User ID: ${holdingsUser.id}` : undefined}
      >
        <form onSubmit={handleEditHoldings} className="space-y-4">
          {holdingsUser && Object.keys(holdingsUser.holdings).length > 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <div className="mb-1.5 font-medium text-slate-600">Current Positions</div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-slate-800 tabular-nums">
                {Object.entries(holdingsUser.holdings).map(([sym, pos]) => (
                  <span key={sym}>
                    {sym}: {formatCryptoQty(pos.quantity)}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Asset</label>
              <select
                value={holdAsset}
                onChange={(e) => setHoldAsset(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                {(data?.markets || []).map((m) => (
                  <option key={m.symbol} value={m.symbol}>
                    {m.symbol} — {m.name} ({formatCryptoPrice(m.price)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Action</label>
              <select
                value={holdMode}
                onChange={(e) => setHoldMode(e.target.value as 'add' | 'set' | 'subtract')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                <option value="add">Add Quantity (+)</option>
                <option value="set">Set Exact Quantity</option>
                <option value="subtract">Subtract Quantity (−)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Quantity ({holdAsset})</label>
              <input
                type="number"
                required
                step="any"
                min="0"
                value={holdQty}
                onChange={(e) => setHoldQty(e.target.value)}
                placeholder="0.50"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Avg Cost (Optional USD)</label>
              <input
                type="number"
                step="any"
                min="0"
                value={holdCost}
                onChange={(e) => setHoldCost(e.target.value)}
                placeholder="Current market price"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Note</label>
            <input
              type="text"
              value={holdNote}
              onChange={(e) => setHoldNote(e.target.value)}
              placeholder="e.g. Portfolio transfer or manual allocation"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          {formError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {formError}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setHoldingsUser(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formBusy}
              className="rounded-lg bg-slate-950 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {formBusy ? 'Saving…' : 'Update Position'}
            </button>
          </div>
        </form>
      </Modal>

      {/* EDIT PROFILE / STATUS MODAL */}
      <Modal
        open={profileUser !== null}
        onClose={() => setProfileUser(null)}
        title={`Edit Account — ${profileUser?.id || ''}`}
      >
        <form onSubmit={handleUpdateProfile} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Full Name</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
            <input
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Account Tier</label>
              <select
                value={editTier}
                onChange={(e) => setEditTier(e.target.value as AccountTier)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                <option value="standard">Standard</option>
                <option value="premier">Premier</option>
                <option value="institutional">Institutional</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Status</label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as AccountStatus)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                <option value="active">Active</option>
                <option value="frozen">Frozen (Block login &amp; payouts)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Admin Note</label>
            <textarea
              rows={2}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          {formError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {formError}
            </div>
          ) : null}
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setProfileUser(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formBusy}
              className="rounded-lg bg-slate-950 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {formBusy ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* RESET PASSWORD MODAL */}
      <Modal
        open={resetPwUser !== null}
        onClose={() => setResetPwUser(null)}
        title={`Reset Password — ${resetPwUser?.id || ''}`}
        description="Updates the salted password hash immediately and signs out any active sessions for this customer."
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">New Password</label>
            <input
              type="text"
              required
              minLength={4}
              value={resetPwValue}
              onChange={(e) => setResetPwValue(e.target.value)}
              placeholder="Enter new password"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          {formError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {formError}
            </div>
          ) : null}
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setResetPwUser(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={formBusy}
              className="rounded-lg bg-slate-950 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {formBusy ? 'Updating…' : 'Set New Password'}
            </button>
          </div>
        </form>
      </Modal>

      {/* DELETE USER CONFIRM */}
      <Modal
        open={deleteUser !== null}
        onClose={() => setDeleteUser(null)}
        title={`Delete Account — ${deleteUser?.id || ''}`}
        description="This permanently removes the customer profile and signs out their sessions."
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Account <strong>{deleteUser?.displayName}</strong> currently holds{' '}
              <span className="font-mono font-semibold">{formatUSD(deleteUser?.cashBalance || 0)}</span> in
              cash. Deleting the account cannot be undone.
            </p>
          </div>
          {formError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {formError}
            </div>
          ) : null}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteUser(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDeleteUser}
              disabled={formBusy}
              className="rounded-lg bg-red-700 px-4 py-2 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60"
            >
              {formBusy ? 'Deleting…' : 'Delete Account'}
            </button>
          </div>
        </div>
      </Modal>

      {/* REVIEW WITHDRAWAL MODAL */}
      <Modal
        open={reviewWd !== null}
        onClose={() => setReviewWd(null)}
        title={`Withdrawal ${reviewWd?.id || ''}`}
        description={
          reviewWd
            ? `${reviewWd.userDisplayName} (${reviewWd.userId}) · ${PAYOUT_METHOD_MAP[reviewWd.method]?.name || reviewWd.method}`
            : undefined
        }
        maxWidthClass="max-w-xl"
      >
        {reviewWd ? (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
              <div>
                <div className="text-slate-500">Requested</div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {formatUSD(reviewWd.amount)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Method Fee</div>
                <div className="mt-1 font-mono text-sm text-slate-700 tabular-nums">
                  {formatUSD(reviewWd.fee)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Net Payout</div>
                <div className="mt-1 font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                  {formatUSD(reviewWd.netAmount)}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold text-slate-800">Submitted Payout Details</div>
              <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {Object.entries(reviewWd.details).map(([key, val]) => {
                  if (!val) return null;
                  const fieldDef = PAYOUT_METHOD_MAP[reviewWd.method]?.fields.find((f) => f.key === key);
                  return (
                    <div key={key} className="grid grid-cols-3 gap-3 px-4 py-2.5 text-xs">
                      <dt className="text-slate-500">{fieldDef?.label || key}</dt>
                      <dd className="col-span-2 flex items-center justify-between gap-2 break-all font-mono text-slate-900">
                        <span>{val}</span>
                        <button
                          type="button"
                          onClick={() => copyText(val)}
                          className="shrink-0 rounded p-0.5 text-slate-400 hover:text-slate-700"
                          title="Copy value"
                        >
                          {copiedId === val ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>

            {reviewWd.status === 'pending' ? (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Payout Reference / Confirmation ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={wdRef}
                    onChange={(e) => setWdRef(e.target.value)}
                    placeholder="e.g. PP-9482019 or Wire FedRef"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Note to Customer</label>
                  <input
                    type="text"
                    value={wdNote}
                    onChange={(e) => setWdNote(e.target.value)}
                    placeholder="Optional approval or rejection reason"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                {formError ? (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                    {formError}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleProcessWithdrawal('reject')}
                    disabled={formBusy}
                    className="rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                  >
                    Reject &amp; Refund
                  </button>
                  <button
                    type="button"
                    onClick={() => handleProcessWithdrawal('approve')}
                    disabled={formBusy}
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    Approve &amp; Mark Paid
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
                <div className="flex items-center justify-between">
                  <span className="font-medium">Status</span>
                  <WithdrawalStatusText status={reviewWd.status} />
                </div>
                {reviewWd.referenceCode ? (
                  <div className="flex items-center justify-between">
                    <span>Reference</span>
                    <span className="font-mono text-slate-900">{reviewWd.referenceCode}</span>
                  </div>
                ) : null}
                {reviewWd.processedAt ? (
                  <div className="flex items-center justify-between">
                    <span>Processed</span>
                    <span>{formatDateTime(reviewWd.processedAt)}</span>
                  </div>
                ) : null}
                {reviewWd.adminNote ? (
                  <div className="pt-1 text-slate-600">Note: {reviewWd.adminNote}</div>
                ) : null}
              </div>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
