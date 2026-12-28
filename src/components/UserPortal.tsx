import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  Clock,
  CreditCard,
  Landmark,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  RefreshCw,
  ScrollText,
  Search,
  Settings,
  Smartphone,
  Trash2,
  TrendingUp,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  PAYOUT_METHODS,
  PAYOUT_METHOD_MAP,
  formatCryptoPrice,
  formatCryptoQty,
  formatDateTime,
  formatUSD,
  type MarketAsset,
  type PayoutMethodConfig,
  type PublicUser,
  type SavedPayoutMethod,
  type TransactionRecord,
  type WithdrawalMethodId,
  type WithdrawalRecord,
  type WithdrawalStatus,
} from '../shared/types';
import { BrandMark } from './BrandMark';
import { PortfolioChart, Sparkline } from './Sparkline';

interface UserDashboardResponse {
  user: PublicUser;
  withdrawals: WithdrawalRecord[];
  transactions: TransactionRecord[];
  markets: MarketAsset[];
}

type UserTab = 'overview' | 'invest' | 'withdraw' | 'activity' | 'settings';

interface UserPortalProps {
  initialUser: PublicUser;
  onSignOut: () => void;
}

function methodIcon(category: PayoutMethodConfig['category']) {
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

function txLabel(type: TransactionRecord['type']): string {
  switch (type) {
    case 'deposit':
      return 'Account Credit';
    case 'debit':
      return 'Balance Adjustment';
    case 'balance_set':
      return 'Balance Update';
    case 'buy':
      return 'Buy Crypto';
    case 'sell':
      return 'Sell Crypto';
    case 'withdrawal_request':
      return 'Withdrawal Reserved';
    case 'withdrawal_approved':
      return 'Payout Completed';
    case 'withdrawal_refund':
      return 'Withdrawal Refunded';
    case 'holding_adjust':
      return 'Position Adjustment';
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
        Refunded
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

export function UserPortal({ initialUser, onSignOut }: UserPortalProps) {
  const [tab, setTab] = useState<UserTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [user, setUser] = useState<PublicUser>(initialUser);
  const [markets, setMarkets] = useState<MarketAsset[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState('');
  const [globalError, setGlobalError] = useState('');

  // Market filter
  const [marketSearch, setMarketSearch] = useState('');

  // Trade ticket state
  const [tradeAsset, setTradeAsset] = useState('BTC');
  const [tradeSide, setTradeSide] = useState<'buy' | 'sell'>('buy');
  const [tradeUsd, setTradeUsd] = useState('');
  const [tradeBusy, setTradeBusy] = useState(false);
  const [tradeError, setTradeError] = useState('');

  // Withdrawal form state
  const [categoryFilter, setCategoryFilter] = useState<'all' | PayoutMethodConfig['category']>('all');
  const [selectedMethod, setSelectedMethod] = useState<WithdrawalMethodId>('paypal');
  const [wdAmount, setWdAmount] = useState('');
  const [wdDetails, setWdDetails] = useState<Record<string, string>>({});
  const [saveMethod, setSaveMethod] = useState(false);
  const [saveLabel, setSaveLabel] = useState('');
  const [wdBusy, setWdBusy] = useState(false);
  const [wdError, setWdError] = useState('');

  // Settings password form
  const [currPw, setCurrPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? '' : curr)), 3500);
  }, []);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setGlobalError('');
    try {
      const res = await apiRequest<UserDashboardResponse>('/api/user/dashboard');
      setUser(res.user);
      setMarkets(res.markets);
      setWithdrawals(res.withdrawals);
      setTransactions(res.transactions);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Unable to refresh account data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  useEffect(() => {
    const cfg = PAYOUT_METHOD_MAP[selectedMethod];
    setWdDetails((prev) => {
      const next: Record<string, string> = {};
      for (const f of cfg.fields) {
        if (prev[f.key] !== undefined && prev[f.key] !== '') {
          next[f.key] = prev[f.key];
        } else if (f.type === 'select' && f.options && f.options.length > 0) {
          next[f.key] = f.options[0];
        } else {
          next[f.key] = '';
        }
      }
      return next;
    });
  }, [selectedMethod]);

  const marketMap = useMemo(() => {
    const map = new Map<string, MarketAsset>();
    markets.forEach((m) => map.set(m.symbol, m));
    return map;
  }, [markets]);

  const filteredMarkets = useMemo(() => {
    const q = marketSearch.trim().toLowerCase();
    if (!q) return markets;
    return markets.filter(
      (m) => m.symbol.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)
    );
  }, [markets, marketSearch]);

  const positions = useMemo(() => {
    return Object.entries(user.holdings)
      .map(([symbol, pos]) => {
        const market = marketMap.get(symbol);
        const price = market?.price || pos.avgCost || 0;
        const value = pos.quantity * price;
        const costBasis = pos.quantity * pos.avgCost;
        const pnl = value - costBasis;
        const pnlPct = costBasis > 0 ? (pnl / costBasis) * 100 : 0;
        return {
          symbol,
          name: market?.name || symbol,
          color: market?.color || '#475569',
          quantity: pos.quantity,
          avgCost: pos.avgCost,
          price,
          value,
          costBasis,
          pnl,
          pnlPct,
        };
      })
      .sort((a, b) => b.value - a.value);
  }, [user.holdings, marketMap]);

  const investedValue = useMemo(() => positions.reduce((sum, p) => sum + p.value, 0), [positions]);
  const totalCostBasis = useMemo(() => positions.reduce((sum, p) => sum + p.costBasis, 0), [positions]);
  const totalPnl = useMemo(() => positions.reduce((sum, p) => sum + p.pnl, 0), [positions]);
  const totalPnlPct = totalCostBasis > 0 ? (totalPnl / totalCostBasis) * 100 : 0;
  const totalValue = user.cashBalance + investedValue;

  const activeMarket = marketMap.get(tradeAsset) || markets[0];
  const heldPos = user.holdings[tradeAsset];
  const heldValueUsd = heldPos && activeMarket ? heldPos.quantity * activeMarket.price : 0;

  const parsedTradeUsd = Number(tradeUsd) || 0;
  const estQty = activeMarket && activeMarket.price > 0 ? parsedTradeUsd / activeMarket.price : 0;

  const methodConfig = PAYOUT_METHOD_MAP[selectedMethod];
  const parsedWdAmount = Number(wdAmount) || 0;
  const estWdFee =
    parsedWdAmount > 0
      ? Math.round((methodConfig.feeFlat + (parsedWdAmount * methodConfig.feePercent) / 100) * 100) / 100
      : 0;
  const estWdNet = Math.max(0, Math.round((parsedWdAmount - estWdFee) * 100) / 100);

  const visibleMethods = useMemo(() => {
    if (categoryFilter === 'all') return PAYOUT_METHODS;
    return PAYOUT_METHODS.filter((m) => m.category === categoryFilter);
  }, [categoryFilter]);

  function openTradeFor(symbol: string, side: 'buy' | 'sell') {
    setTradeAsset(symbol);
    setTradeSide(side);
    setTradeUsd('');
    setTradeError('');
    setTab('invest');
  }

  function applyPercent(pct: number) {
    const base = tradeSide === 'buy' ? user.cashBalance : heldValueUsd;
    const computed = Math.floor(base * pct * 100) / 100;
    setTradeUsd(computed > 0 ? computed.toFixed(2) : '');
  }

  function applySavedMethod(saved: SavedPayoutMethod) {
    setSelectedMethod(saved.method);
    setWdDetails({ ...saved.details });
    setSaveMethod(false);
    setWdError('');
    showToast(`Loaded saved ${PAYOUT_METHOD_MAP[saved.method]?.name || saved.method} details.`);
  }

  async function handleTrade(e: FormEvent) {
    e.preventDefault();
    setTradeError('');
    if (parsedTradeUsd <= 0) {
      setTradeError('Enter a valid USD amount.');
      return;
    }
    setTradeBusy(true);
    try {
      await apiRequest('/api/user/trade', {
        method: 'POST',
        body: JSON.stringify({
          side: tradeSide,
          asset: tradeAsset,
          usdAmount: parsedTradeUsd,
          sellAll: tradeSide === 'sell' && parsedTradeUsd >= heldValueUsd - 0.02,
        }),
      });
      setTradeUsd('');
      await loadDashboard(true);
      showToast(
        tradeSide === 'buy'
          ? `Purchased ${formatUSD(parsedTradeUsd)} of ${tradeAsset}.`
          : `Sold ${formatUSD(parsedTradeUsd)} of ${tradeAsset}.`
      );
    } catch (err) {
      setTradeError(err instanceof Error ? err.message : 'Trade could not be executed.');
    } finally {
      setTradeBusy(false);
    }
  }

  async function handleWithdraw(e: FormEvent) {
    e.preventDefault();
    setWdError('');
    if (parsedWdAmount <= 0) {
      setWdError('Enter a valid withdrawal amount.');
      return;
    }
    setWdBusy(true);
    try {
      const res = await apiRequest<{ withdrawal: WithdrawalRecord }>('/api/user/withdrawals', {
        method: 'POST',
        body: JSON.stringify({
          method: selectedMethod,
          amount: parsedWdAmount,
          details: wdDetails,
          saveMethod,
          label: saveLabel.trim(),
        }),
      });
      setWdAmount('');
      setSaveMethod(false);
      setSaveLabel('');
      await loadDashboard(true);
      showToast(`Withdrawal ${res.withdrawal.id} submitted via ${methodConfig.name}.`);
    } catch (err) {
      setWdError(err instanceof Error ? err.message : 'Could not submit withdrawal request.');
    } finally {
      setWdBusy(false);
    }
  }

  async function handleDeleteSavedMethod(id: string) {
    try {
      await apiRequest(`/api/user/payout-methods/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadDashboard(true);
      showToast('Removed saved payout method.');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Could not remove saved method.');
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwError('');
    if (newPw.length < 4) {
      setPwError('New password must be at least 4 characters.');
      return;
    }
    if (newPw !== confirmPw) {
      setPwError('New passwords do not match.');
      return;
    }
    setPwBusy(true);
    try {
      await apiRequest('/api/user/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: currPw, newPassword: newPw }),
      });
      setCurrPw('');
      setNewPw('');
      setConfirmPw('');
      showToast('Password updated successfully.');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setPwBusy(false);
    }
  }

  const navItems: Array<{ id: UserTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'invest', label: 'Invest', icon: TrendingUp },
    { id: 'withdraw', label: 'Withdraw', icon: ArrowDownToLine },
    { id: 'activity', label: 'Activity', icon: ScrollText },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const activeTitle = navItems.find((n) => n.id === tab)?.label || 'Overview';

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

        <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Customer navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white/10 text-white'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-400' : ''}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="mb-3 px-2">
            <div className="truncate text-xs font-medium text-white">{user.displayName}</div>
            <div className="truncate font-mono text-[11px] text-slate-400">{user.id}</div>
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
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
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
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden whitespace-nowrap text-slate-400 sm:inline">Customer Portal</span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="truncate font-semibold text-slate-950">{activeTitle}</span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadDashboard(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setTab('withdraw')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              Withdraw
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {toast ? (
            <div className="mb-5 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
              <span>{toast}</span>
              <button type="button" onClick={() => setToast('')} className="text-emerald-700">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {globalError ? (
            <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              {globalError}
            </div>
          ) : null}

          {loading ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
                ))}
              </div>
              <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
            </div>
          ) : (
            <>
              {/* OVERVIEW */}
              {tab === 'overview' ? (
                <div className="space-y-7">
                  {/* Refined portfolio hero + chart */}
                  <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-7">
                    <div className="mb-6 flex flex-col gap-5 border-b border-slate-100 pb-6 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <div className="text-xs font-medium text-slate-500">
                          Total Account Value ·{' '}
                          <span className="font-mono text-slate-700">{user.id}</span>
                        </div>
                        <div className="mt-2 font-mono text-4xl font-semibold tracking-tight text-slate-950 tabular-nums">
                          {formatUSD(totalValue)}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <span
                            className={`font-mono font-medium tabular-nums ${
                              totalPnl >= 0 ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {formatUSD(totalPnl, true)} ({totalPnlPct >= 0 ? '+' : ''}
                            {totalPnlPct.toFixed(2)}%)
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500">
                            {user.tier.charAt(0).toUpperCase() + user.tier.slice(1)} Tier
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setTab('invest')}
                          className="rounded-lg bg-slate-950 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                        >
                          Buy / Sell Crypto
                        </button>
                        <button
                          type="button"
                          onClick={() => setTab('withdraw')}
                          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                        >
                          Withdraw Funds
                        </button>
                      </div>
                    </div>

                    <PortfolioChart totalValue={totalValue} investedValue={investedValue} pnlValue={totalPnl} />

                    {totalValue > 0 ? (
                      <div className="mt-6 border-t border-slate-100 pt-5">
                        <div className="mb-2.5 text-xs font-semibold text-slate-800">Asset Allocation</div>
                        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          {user.cashBalance > 0 ? (
                            <div
                              style={{ width: `${(user.cashBalance / totalValue) * 100}%` }}
                              className="bg-slate-800"
                              title={`USD Cash: ${formatUSD(user.cashBalance)}`}
                            />
                          ) : null}
                          {positions.map((pos) => (
                            <div
                              key={pos.symbol}
                              style={{
                                width: `${(pos.value / totalValue) * 100}%`,
                                backgroundColor: pos.color,
                              }}
                              title={`${pos.symbol}: ${formatUSD(pos.value)}`}
                            />
                          ))}
                        </div>
                        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                            <span className="h-2.5 w-2.5 rounded-sm bg-slate-800" />
                            USD {Math.round((user.cashBalance / totalValue) * 100)}%
                          </span>
                          {positions.map((pos) => (
                            <span
                              key={pos.symbol}
                              className="inline-flex items-center gap-1.5 font-mono tabular-nums"
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-sm"
                                style={{ backgroundColor: pos.color }}
                              />
                              {pos.symbol} {Math.round((pos.value / totalValue) * 100)}%
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </section>

                  {/* Secondary metric strip */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <div className="text-xs font-medium text-slate-500">Available Cash</div>
                      <div className="mt-2 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                        {formatUSD(user.cashBalance)}
                      </div>
                      <div className="mt-1.5 text-xs text-slate-500">Ready to invest or withdraw</div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <div className="text-xs font-medium text-slate-500">Invested Crypto</div>
                      <div className="mt-2 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                        {formatUSD(investedValue)}
                      </div>
                      <div className="mt-1.5 text-xs text-slate-500">
                        {positions.length} active position{positions.length === 1 ? '' : 's'}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <div className="text-xs font-medium text-slate-500">Pending Withdrawals</div>
                      <div className="mt-2 font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                        {formatUSD(
                          withdrawals
                            .filter((w) => w.status === 'pending')
                            .reduce((sum, w) => sum + w.amount, 0)
                        )}
                      </div>
                      <div className="mt-1.5 text-xs text-slate-500">
                        {withdrawals.filter((w) => w.status === 'pending').length} in review
                      </div>
                    </div>
                  </div>

                  {/* Holdings */}
                  <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                      <h2 className="text-sm font-semibold text-slate-950">Your Crypto Holdings</h2>
                      <button
                        type="button"
                        onClick={() => setTab('invest')}
                        className="text-xs font-medium text-emerald-700 hover:text-emerald-900"
                      >
                        Explore Markets
                      </button>
                    </div>
                    {positions.length === 0 ? (
                      <div className="px-6 py-12 text-center">
                        <p className="text-sm text-slate-600">No crypto positions yet.</p>
                        <p className="mt-1 text-xs text-slate-400">
                          Use your available cash balance ({formatUSD(user.cashBalance)}) to buy BTC, ETH,
                          SOL, and more.
                        </p>
                        <button
                          type="button"
                          onClick={() => setTab('invest')}
                          className="mt-4 rounded-lg bg-slate-950 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                        >
                          Buy First Asset
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] text-left text-sm">
                          <thead className="border-b border-slate-100 bg-slate-50/60 text-xs font-medium text-slate-500">
                            <tr>
                              <th className="px-6 py-3">Asset</th>
                              <th className="px-4 py-3 text-right">Quantity</th>
                              <th className="px-4 py-3 text-right">Market Price</th>
                              <th className="px-4 py-3 text-right">Position Value</th>
                              <th className="px-4 py-3 text-right">Unrealized P&amp;L</th>
                              <th className="px-6 py-3 text-right">Trade</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {positions.map((pos) => (
                              <tr key={pos.symbol} className="hover:bg-slate-50/70">
                                <td className="px-6 py-3.5">
                                  <div className="flex items-center gap-3">
                                    <span
                                      className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white"
                                      style={{ backgroundColor: pos.color }}
                                    >
                                      {pos.symbol.slice(0, 3)}
                                    </span>
                                    <div>
                                      <div className="text-sm font-medium text-slate-900">{pos.name}</div>
                                      <div className="font-mono text-xs text-slate-500">{pos.symbol}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-800 tabular-nums">
                                  {formatCryptoQty(pos.quantity)}
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                                  {formatCryptoPrice(pos.price)}
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-950 tabular-nums">
                                  {formatUSD(pos.value)}
                                </td>
                                <td
                                  className={`px-4 py-3.5 text-right font-mono text-xs font-medium tabular-nums ${
                                    pos.pnl >= 0 ? 'text-emerald-700' : 'text-red-700'
                                  }`}
                                >
                                  {formatUSD(pos.pnl, true)}
                                </td>
                                <td className="px-6 py-3.5 text-right">
                                  <div className="flex justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openTradeFor(pos.symbol, 'buy')}
                                      className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100"
                                    >
                                      Buy
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openTradeFor(pos.symbol, 'sell')}
                                      className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100"
                                    >
                                      Sell
                                    </button>
                                  </div>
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

              {/* INVEST / TRADE */}
              {tab === 'invest' ? (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
                  <section className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-8">
                    <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-950">Crypto Markets</h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Click any asset to load it into the trade ticket.
                        </p>
                      </div>
                      <div className="relative w-full sm:w-56">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={marketSearch}
                          onChange={(e) => setMarketSearch(e.target.value)}
                          placeholder="Filter assets…"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[540px] text-left text-sm">
                        <thead className="border-b border-slate-100 bg-slate-50/60 text-xs font-medium text-slate-500">
                          <tr>
                            <th className="px-6 py-3">Asset</th>
                            <th className="px-4 py-3 text-right">Price</th>
                            <th className="px-4 py-3 text-right">24h</th>
                            <th className="px-4 py-3 text-right">Trend</th>
                            <th className="px-6 py-3 text-right">Held</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredMarkets.map((m) => {
                            const selected = m.symbol === tradeAsset;
                            const held = user.holdings[m.symbol]?.quantity || 0;
                            const pos = m.change24h >= 0;
                            return (
                              <tr
                                key={m.symbol}
                                onClick={() => setTradeAsset(m.symbol)}
                                className={`cursor-pointer transition-colors ${
                                  selected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                                }`}
                              >
                                <td className="px-6 py-3.5">
                                  <div className="flex items-center gap-3">
                                    <span
                                      className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white"
                                      style={{ backgroundColor: m.color }}
                                    >
                                      {m.symbol.slice(0, 3)}
                                    </span>
                                    <div>
                                      <div className="text-sm font-medium text-slate-900">{m.name}</div>
                                      <div className="font-mono text-xs text-slate-500">{m.symbol}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                  {formatCryptoPrice(m.price)}
                                </td>
                                <td
                                  className={`px-4 py-3.5 text-right font-mono text-xs font-medium tabular-nums ${
                                    pos ? 'text-emerald-700' : 'text-red-700'
                                  }`}
                                >
                                  {pos ? '+' : ''}
                                  {m.change24h.toFixed(2)}%
                                </td>
                                <td className="px-4 py-3.5">
                                  <div className="flex justify-end">
                                    <Sparkline points={m.sparkline} positive={pos} width={76} height={24} />
                                  </div>
                                </td>
                                <td className="px-6 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                                  {held > 0 ? formatCryptoQty(held) : '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Order ticket */}
                  <section className="rounded-xl border border-slate-200 bg-white p-6 lg:sticky lg:top-24 lg:col-span-4">
                    <div className="mb-4 flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-slate-950">
                          {tradeSide === 'buy' ? 'Buy' : 'Sell'} {activeMarket?.name || tradeAsset}
                        </h3>
                        <p className="font-mono text-xs text-slate-500 tabular-nums">
                          {activeMarket ? formatCryptoPrice(activeMarket.price) : '—'} per {tradeAsset}
                        </p>
                      </div>
                      {activeMarket ? (
                        <span
                          className={`font-mono text-xs font-medium tabular-nums ${
                            activeMarket.change24h >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {activeMarket.change24h >= 0 ? '+' : ''}
                          {activeMarket.change24h.toFixed(2)}%
                        </span>
                      ) : null}
                    </div>

                    <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setTradeSide('buy');
                          setTradeError('');
                        }}
                        className={`rounded-md py-2 text-xs font-medium transition-colors ${
                          tradeSide === 'buy'
                            ? 'bg-white text-slate-950 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Buy
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTradeSide('sell');
                          setTradeError('');
                        }}
                        className={`rounded-md py-2 text-xs font-medium transition-colors ${
                          tradeSide === 'sell'
                            ? 'bg-white text-slate-950 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Sell
                      </button>
                    </div>

                    <form onSubmit={handleTrade} className="space-y-4">
                      <div>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <label className="font-medium text-slate-700">Order Amount (USD)</label>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {tradeSide === 'buy'
                              ? `Cash: ${formatUSD(user.cashBalance)}`
                              : `Value: ${formatUSD(heldValueUsd)}`}
                          </span>
                        </div>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          value={tradeUsd}
                          onChange={(e) => setTradeUsd(e.target.value)}
                          placeholder="0.00"
                          className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-base tabular-nums focus:border-emerald-600 focus:outline-none"
                        />
                        <div className="mt-2 grid grid-cols-4 gap-1.5">
                          {[0.25, 0.5, 0.75, 1].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => applyPercent(pct)}
                              className="rounded-md border border-slate-200 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            >
                              {pct === 1 ? 'Max' : `${pct * 100}%`}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2 border-t border-slate-100 pt-4 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Estimated Quantity</span>
                          <span className="font-mono font-medium text-slate-900 tabular-nums">
                            {formatCryptoQty(estQty)} {tradeAsset}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Platform Fee</span>
                          <span className="font-mono text-slate-700">$0.00</span>
                        </div>
                      </div>

                      {tradeError ? (
                        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                          {tradeError}
                        </div>
                      ) : null}

                      <button
                        type="submit"
                        disabled={tradeBusy || user.status === 'frozen'}
                        className={`w-full rounded-lg py-2.5 text-sm font-medium text-white transition-colors disabled:opacity-60 ${
                          tradeSide === 'buy'
                            ? 'bg-emerald-700 hover:bg-emerald-800'
                            : 'bg-slate-950 hover:bg-slate-800'
                        }`}
                      >
                        {tradeBusy
                          ? 'Executing…'
                          : tradeSide === 'buy'
                            ? `Buy ${tradeAsset}`
                            : `Sell ${tradeAsset}`}
                      </button>
                    </form>
                  </section>
                </div>
              ) : null}

              {/* WITHDRAW */}
              {tab === 'withdraw' ? (
                <div className="space-y-8">
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
                    {/* Step 1: Payout rails selector */}
                    <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
                      <div className="mb-4 flex items-center justify-between gap-2">
                        <h2 className="text-sm font-semibold text-slate-950">01. Choose Payout Method</h2>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          Avail: {formatUSD(user.cashBalance)}
                        </span>
                      </div>

                      <div className="mb-4 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                        {([
                          { id: 'all', label: 'All' },
                          { id: 'digital', label: 'Digital' },
                          { id: 'bank', label: 'Bank' },
                          { id: 'crypto', label: 'Crypto' },
                          { id: 'card', label: 'Card' },
                        ] as const).map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setCategoryFilter(cat.id)}
                            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                              categoryFilter === cat.id
                                ? 'bg-white text-slate-950 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>

                      <div className="space-y-2">
                        {visibleMethods.map((m) => {
                          const Icon = methodIcon(m.category);
                          const active = selectedMethod === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setSelectedMethod(m.id);
                                setWdError('');
                              }}
                              className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                                active
                                  ? 'border-emerald-600 bg-emerald-50/50'
                                  : 'border-slate-200 bg-white hover:bg-slate-50'
                              }`}
                            >
                              <div
                                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                  active ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                <Icon className="h-4 w-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-sm font-medium text-slate-950">{m.name}</span>
                                  <span className="whitespace-nowrap text-[11px] text-slate-500">
                                    {m.feeFlat === 0 && m.feePercent === 0
                                      ? 'Free'
                                      : m.feePercent > 0
                                        ? `${formatUSD(m.feeFlat)} + ${m.feePercent}%`
                                        : formatUSD(m.feeFlat)}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-xs text-slate-500">
                                  {m.speed} · Min {formatUSD(m.minAmount)}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>

                    {/* Step 2: Withdrawal request form */}
                    <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                      <div className="mb-5 border-b border-slate-100 pb-4">
                        <h2 className="text-base font-semibold text-slate-950">
                          02. Withdraw via {methodConfig.name}
                        </h2>
                        <p className="mt-1 text-xs text-slate-500">{methodConfig.description}</p>
                      </div>

                      {user.savedPayoutMethods.length > 0 ? (
                        <div className="mb-5">
                          <div className="mb-2 text-xs font-medium text-slate-600">Use Saved Destination</div>
                          <div className="flex flex-wrap gap-2">
                            {user.savedPayoutMethods.map((sm) => (
                              <button
                                key={sm.id}
                                type="button"
                                onClick={() => applySavedMethod(sm)}
                                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-100"
                              >
                                {sm.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      <form onSubmit={handleWithdraw} className="space-y-4">
                        <div>
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <label className="font-medium text-slate-700">Withdrawal Amount (USD)</label>
                            <button
                              type="button"
                              onClick={() => setWdAmount(user.cashBalance.toFixed(2))}
                              className="font-medium text-emerald-700 hover:text-emerald-900"
                            >
                              Use max ({formatUSD(user.cashBalance)})
                            </button>
                          </div>
                          <input
                            type="number"
                            required
                            step="0.01"
                            min={methodConfig.minAmount}
                            max={methodConfig.maxAmount}
                            value={wdAmount}
                            onChange={(e) => setWdAmount(e.target.value)}
                            placeholder={`Min ${methodConfig.minAmount.toFixed(2)}`}
                            className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-base tabular-nums focus:border-emerald-600 focus:outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          {methodConfig.fields.map((field) => (
                            <div
                              key={field.key}
                              className={methodConfig.fields.length === 1 ? 'sm:col-span-2' : ''}
                            >
                              <label className="mb-1 block text-xs font-medium text-slate-700">
                                {field.label}
                                {field.required ? ' *' : ''}
                              </label>
                              {field.type === 'select' && field.options ? (
                                <select
                                  required={field.required}
                                  value={wdDetails[field.key] || field.options[0]}
                                  onChange={(e) =>
                                    setWdDetails((prev) => ({ ...prev, [field.key]: e.target.value }))
                                  }
                                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                                >
                                  {field.options.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <input
                                  type={field.type || 'text'}
                                  required={field.required}
                                  value={wdDetails[field.key] || ''}
                                  onChange={(e) =>
                                    setWdDetails((prev) => ({ ...prev, [field.key]: e.target.value }))
                                  }
                                  placeholder={field.placeholder}
                                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                                />
                              )}
                              {field.helper ? (
                                <p className="mt-1 text-[11px] text-slate-500">{field.helper}</p>
                              ) : null}
                            </div>
                          ))}
                        </div>

                        <div className="border-t border-slate-100 pt-4">
                          <label className="flex items-center gap-2 text-xs text-slate-700">
                            <input
                              type="checkbox"
                              checked={saveMethod}
                              onChange={(e) => setSaveMethod(e.target.checked)}
                              className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                            />
                            Save this {methodConfig.name} destination for future withdrawals
                          </label>
                          {saveMethod ? (
                            <input
                              type="text"
                              value={saveLabel}
                              onChange={(e) => setSaveLabel(e.target.value)}
                              placeholder="Optional nickname (e.g. Primary Chime Checking)"
                              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                            />
                          ) : null}
                        </div>

                        <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">Withdrawal Amount</span>
                            <span className="font-mono text-slate-900 tabular-nums">
                              {formatUSD(parsedWdAmount)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">Processing Fee</span>
                            <span className="font-mono text-slate-700 tabular-nums">{formatUSD(estWdFee)}</span>
                          </div>
                          <div className="flex items-center justify-between border-t border-slate-200 pt-2 font-medium">
                            <span className="text-slate-900">Estimated Net Payout</span>
                            <span className="font-mono text-sm text-emerald-700 tabular-nums">
                              {formatUSD(estWdNet)}
                            </span>
                          </div>
                        </div>

                        {wdError ? (
                          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                            {wdError}
                          </div>
                        ) : null}

                        <button
                          type="submit"
                          disabled={wdBusy}
                          className="w-full rounded-lg bg-emerald-700 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
                        >
                          {wdBusy ? 'Submitting Request…' : `Request ${methodConfig.name} Withdrawal`}
                        </button>
                      </form>
                    </section>
                  </div>

                  {/* Withdrawal History */}
                  <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <div className="border-b border-slate-200 px-6 py-4">
                      <h2 className="text-sm font-semibold text-slate-950">Your Withdrawal History</h2>
                    </div>
                    {withdrawals.length === 0 ? (
                      <div className="px-6 py-10 text-center text-sm text-slate-500">
                        You have not submitted any withdrawal requests yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[740px] text-left text-sm">
                          <thead className="border-b border-slate-100 bg-slate-50/60 text-xs font-medium text-slate-500">
                            <tr>
                              <th className="px-6 py-3">Request ID</th>
                              <th className="px-4 py-3">Method &amp; Destination</th>
                              <th className="px-4 py-3 text-right">Amount</th>
                              <th className="px-4 py-3 text-right">Net Payout</th>
                              <th className="px-4 py-3">Status</th>
                              <th className="px-6 py-3">Reference / Note</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {withdrawals.map((wd) => (
                              <tr key={wd.id} className="hover:bg-slate-50/70">
                                <td className="px-6 py-3.5">
                                  <div className="font-mono text-xs font-medium text-slate-900">{wd.id}</div>
                                  <div className="text-[11px] text-slate-500">{formatDateTime(wd.createdAt)}</div>
                                </td>
                                <td className="px-4 py-3.5">
                                  <div className="text-xs font-medium text-slate-800">
                                    {PAYOUT_METHOD_MAP[wd.method]?.name || wd.method}
                                  </div>
                                  <div className="text-[11px] text-slate-500">{wd.maskedDestination}</div>
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                                  {formatUSD(wd.amount)}
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                  {formatUSD(wd.netAmount)}
                                </td>
                                <td className="px-4 py-3.5">
                                  <WithdrawalStatusText status={wd.status} />
                                </td>
                                <td className="px-6 py-3.5 text-xs text-slate-600">
                                  {wd.referenceCode ? (
                                    <span className="font-mono text-slate-900">{wd.referenceCode}</span>
                                  ) : null}
                                  {wd.referenceCode && wd.adminNote ? ' · ' : ''}
                                  {wd.adminNote || (!wd.referenceCode ? '—' : '')}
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

              {/* ACTIVITY */}
              {tab === 'activity' ? (
                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-200 px-6 py-4">
                    <h2 className="text-sm font-semibold text-slate-950">Account Activity Ledger</h2>
                  </div>
                  {transactions.length === 0 ? (
                    <div className="px-6 py-12 text-center text-sm text-slate-500">
                      No account activity recorded yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[680px] text-left text-sm">
                        <thead className="border-b border-slate-100 bg-slate-50/60 text-xs font-medium text-slate-500">
                          <tr>
                            <th className="px-6 py-3">Date</th>
                            <th className="px-4 py-3">Type</th>
                            <th className="px-4 py-3">Description</th>
                            <th className="px-6 py-3 text-right">Amount (USD)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {transactions.map((tx) => (
                            <tr key={tx.id} className="hover:bg-slate-50/70">
                              <td className="whitespace-nowrap px-6 py-3 font-mono text-[11px] text-slate-500">
                                {formatDateTime(tx.createdAt)}
                              </td>
                              <td className="px-4 py-3 text-xs font-medium text-slate-800">
                                {txLabel(tx.type)}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-600">{tx.note}</td>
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
              ) : null}

              {/* SETTINGS */}
              {tab === 'settings' ? (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <section className="rounded-xl border border-slate-200 bg-white p-6">
                    <h2 className="text-sm font-semibold text-slate-950">Saved Payout Methods</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Save destinations when submitting a withdrawal to reuse them quickly.
                    </p>
                    {user.savedPayoutMethods.length === 0 ? (
                      <div className="mt-6 rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500">
                        No saved payout destinations yet.
                      </div>
                    ) : (
                      <ul className="mt-5 divide-y divide-slate-100">
                        {user.savedPayoutMethods.map((sm) => (
                          <li key={sm.id} className="flex items-center justify-between gap-3 py-3">
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium text-slate-900">{sm.label}</div>
                              <div className="truncate text-xs text-slate-500">
                                {PAYOUT_METHOD_MAP[sm.method]?.name || sm.method} · {sm.maskedSummary}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedMethod(sm.id)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                              aria-label={`Remove ${sm.label}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <section className="rounded-xl border border-slate-200 bg-white p-6">
                    <h2 className="text-sm font-semibold text-slate-950">Change Password</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Update the password for account <span className="font-mono text-slate-700">{user.id}</span>.
                    </p>
                    <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Current Password
                        </label>
                        <input
                          type="password"
                          required
                          value={currPw}
                          onChange={(e) => setCurrPw(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">New Password</label>
                        <input
                          type="password"
                          required
                          minLength={4}
                          value={newPw}
                          onChange={(e) => setNewPw(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">
                          Confirm New Password
                        </label>
                        <input
                          type="password"
                          required
                          minLength={4}
                          value={confirmPw}
                          onChange={(e) => setConfirmPw(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                        />
                      </div>
                      {pwError ? (
                        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                          {pwError}
                        </div>
                      ) : null}
                      <button
                        type="submit"
                        disabled={pwBusy}
                        className="rounded-lg bg-slate-950 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                      >
                        {pwBusy ? 'Updating…' : 'Update Password'}
                      </button>
                    </form>
                  </section>
                </div>
              ) : null}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
