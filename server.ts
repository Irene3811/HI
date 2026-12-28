import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createServer as createViteServer } from 'vite';

const scryptAsync = promisify(crypto.scrypt);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type AccountStatus = 'active' | 'frozen';
type AccountTier = 'standard' | 'premier' | 'institutional';
type WithdrawalStatus = 'pending' | 'approved' | 'rejected';
type WithdrawalMethodId =
  | 'paypal'
  | 'wire'
  | 'chime'
  | 'cashapp'
  | 'venmo'
  | 'zelle'
  | 'ach'
  | 'crypto'
  | 'debit'
  | 'check';

type TransactionType =
  | 'deposit'
  | 'debit'
  | 'balance_set'
  | 'buy'
  | 'sell'
  | 'withdrawal_request'
  | 'withdrawal_approved'
  | 'withdrawal_refund'
  | 'holding_adjust';

interface HoldingPosition {
  quantity: number;
  avgCost: number;
}

interface SavedPayoutMethod {
  id: string;
  method: WithdrawalMethodId;
  label: string;
  details: Record<string, string>;
  maskedSummary: string;
  createdAt: string;
}

interface StoredUser {
  id: string;
  displayName: string;
  email: string;
  passwordHash: string;
  status: AccountStatus;
  tier: AccountTier;
  cashBalance: number;
  holdings: Record<string, HoldingPosition>;
  savedPayoutMethods: SavedPayoutMethod[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

interface WithdrawalRecord {
  id: string;
  userId: string;
  userDisplayName: string;
  amount: number;
  fee: number;
  netAmount: number;
  method: WithdrawalMethodId;
  details: Record<string, string>;
  maskedDestination: string;
  status: WithdrawalStatus;
  adminNote: string;
  referenceCode: string;
  createdAt: string;
  processedAt: string | null;
  processedBy: string | null;
}

interface TransactionRecord {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  asset: string | null;
  quantity: number | null;
  price: number | null;
  note: string;
  actor: string;
  createdAt: string;
}

interface AdminAuthRecord {
  adminId: string;
  passwordHash: string;
  updatedAt: string;
}

interface StoreData {
  adminAuth: AdminAuthRecord | null;
  users: StoredUser[];
  withdrawals: WithdrawalRecord[];
  transactions: TransactionRecord[];
}

interface Session {
  token: string;
  role: 'admin' | 'user';
  subjectId: string;
  expiresAt: number;
}

interface MarketAsset {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  marketCapB: number;
  color: string;
  sparkline: number[];
}

interface MethodRule {
  feeFlat: number;
  feePercent: number;
  minAmount: number;
  maxAmount: number;
  requiredFields: string[];
  allowedFields: string[];
}

const METHOD_RULES: Record<WithdrawalMethodId, MethodRule> = {
  paypal: {
    feeFlat: 0,
    feePercent: 0,
    minAmount: 10,
    maxAmount: 50000,
    requiredFields: ['email', 'accountName'],
    allowedFields: ['email', 'accountName'],
  },
  wire: {
    feeFlat: 15,
    feePercent: 0,
    minAmount: 100,
    maxAmount: 500000,
    requiredFields: ['bankName', 'accountHolder', 'routingOrSwift', 'accountNumber', 'wireType'],
    allowedFields: ['bankName', 'accountHolder', 'routingOrSwift', 'accountNumber', 'wireType', 'bankAddress'],
  },
  chime: {
    feeFlat: 0,
    feePercent: 0,
    minAmount: 10,
    maxAmount: 25000,
    requiredFields: ['chimeSign', 'accountHolder'],
    allowedFields: ['chimeSign', 'accountHolder', 'routingNumber', 'accountNumber'],
  },
  ach: {
    feeFlat: 0,
    feePercent: 0,
    minAmount: 25,
    maxAmount: 100000,
    requiredFields: ['bankName', 'accountHolder', 'routingNumber', 'accountNumber', 'accountType'],
    allowedFields: ['bankName', 'accountHolder', 'routingNumber', 'accountNumber', 'accountType'],
  },
  cashapp: {
    feeFlat: 0,
    feePercent: 0,
    minAmount: 10,
    maxAmount: 25000,
    requiredFields: ['cashtag', 'accountName'],
    allowedFields: ['cashtag', 'accountName'],
  },
  venmo: {
    feeFlat: 0,
    feePercent: 0,
    minAmount: 10,
    maxAmount: 20000,
    requiredFields: ['handle', 'accountName'],
    allowedFields: ['handle', 'accountName'],
  },
  zelle: {
    feeFlat: 0,
    feePercent: 0,
    minAmount: 10,
    maxAmount: 15000,
    requiredFields: ['recipient', 'accountName'],
    allowedFields: ['recipient', 'accountName'],
  },
  crypto: {
    feeFlat: 2,
    feePercent: 0,
    minAmount: 25,
    maxAmount: 500000,
    requiredFields: ['asset', 'network', 'walletAddress'],
    allowedFields: ['asset', 'network', 'walletAddress', 'memoTag'],
  },
  debit: {
    feeFlat: 1.5,
    feePercent: 0.5,
    minAmount: 10,
    maxAmount: 10000,
    requiredFields: ['cardHolder', 'bankIssuer', 'network', 'lastFour'],
    allowedFields: ['cardHolder', 'bankIssuer', 'network', 'lastFour'],
  },
  check: {
    feeFlat: 5,
    feePercent: 0,
    minAmount: 50,
    maxAmount: 100000,
    requiredFields: ['payeeName', 'mailingAddress', 'cityStateZip'],
    allowedFields: ['payeeName', 'mailingAddress', 'cityStateZip'],
  },
};

const COINGECKO_MAP: Array<{
  id: string;
  symbol: string;
  name: string;
  fallbackPrice: number;
  fallbackChange: number;
  fallbackMcapB: number;
  color: string;
}> = [
  { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', fallbackPrice: 94280.5, fallbackChange: 2.14, fallbackMcapB: 1865, color: '#f59e0b' },
  { id: 'ethereum', symbol: 'ETH', name: 'Ethereum', fallbackPrice: 3420.75, fallbackChange: 1.62, fallbackMcapB: 412, color: '#4f46e5' },
  { id: 'solana', symbol: 'SOL', name: 'Solana', fallbackPrice: 214.4, fallbackChange: 4.38, fallbackMcapB: 101, color: '#0ea5e9' },
  { id: 'usd-coin', symbol: 'USDC', name: 'USD Coin', fallbackPrice: 1.0, fallbackChange: 0.01, fallbackMcapB: 42, color: '#2563eb' },
  { id: 'avalanche-2', symbol: 'AVAX', name: 'Avalanche', fallbackPrice: 43.2, fallbackChange: -1.12, fallbackMcapB: 18, color: '#dc2626' },
  { id: 'chainlink', symbol: 'LINK', name: 'Chainlink', fallbackPrice: 23.85, fallbackChange: 3.05, fallbackMcapB: 15, color: '#3b82f6' },
  { id: 'ripple', symbol: 'XRP', name: 'XRP', fallbackPrice: 2.38, fallbackChange: 1.85, fallbackMcapB: 136, color: '#334155' },
  { id: 'cardano', symbol: 'ADA', name: 'Cardano', fallbackPrice: 0.94, fallbackChange: -0.64, fallbackMcapB: 33, color: '#0d9488' },
];

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const STORE_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(STORE_DIR, 'meridian-store.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const sessions = new Map<string, Session>();
const authAttempts = new Map<string, { count: number; resetAt: number }>();

let storeCache: StoreData | null = null;
let writeQueue: Promise<void> = Promise.resolve();
let marketCache: { fetchedAt: number; assets: MarketAsset[] } | null = null;

function roundUSD(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

function roundQty(val: number): number {
  return Math.round((val + Number.EPSILON) * 100000000) / 100000000;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function isSafeKey(key: string): boolean {
  return key !== '__proto__' && key !== 'constructor' && key !== 'prototype';
}

function isValidUserId(id: string): boolean {
  return /^[A-Za-z0-9._@+\-]{2,64}$/.test(id);
}

function makeCode(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  if (!salt || !hex) return false;
  const expected = Buffer.from(hex, 'hex');
  const actual = (await scryptAsync(password, salt, expected.length)) as Buffer;
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHmac('sha256', SESSION_SECRET).update(a).digest();
  const hashB = crypto.createHmac('sha256', SESSION_SECRET).update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function envAdminConfig(): { adminId: string; passcode: string } | null {
  const passcode = (process.env.ADMIN_PASSCODE || '').trim();
  if (!passcode) return null;
  const adminId = (process.env.ADMIN_ID || 'admin').trim();
  return { adminId, passcode };
}

async function loadStore(): Promise<StoreData> {
  if (storeCache) return storeCache;
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    storeCache = {
      adminAuth: parsed.adminAuth ?? null,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      withdrawals: Array.isArray(parsed.withdrawals) ? parsed.withdrawals : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    };
  } catch {
    storeCache = {
      adminAuth: null,
      users: [],
      withdrawals: [],
      transactions: [],
    };
  }
  return storeCache;
}

async function saveStore(data: StoreData): Promise<void> {
  storeCache = data;
  const snapshot = JSON.stringify(data, null, 2);
  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(STORE_DIR, { recursive: true });
    const tmpPath = `${STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    await fs.writeFile(tmpPath, snapshot, { encoding: 'utf8', mode: 0o600 });
    await fs.rename(tmpPath, STORE_PATH);
  });
  await writeQueue;
}

function toPublicUser(u: StoredUser) {
  return {
    id: u.id,
    displayName: u.displayName,
    email: u.email,
    status: u.status,
    tier: u.tier,
    cashBalance: roundUSD(u.cashBalance),
    holdings: u.holdings,
    savedPayoutMethods: u.savedPayoutMethods,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    lastLoginAt: u.lastLoginAt,
  };
}

function toAdminUser(u: StoredUser) {
  return {
    ...toPublicUser(u),
    notes: u.notes,
  };
}

function maskEmail(email: string): string {
  const idx = email.indexOf('@');
  if (idx <= 1) return email.length > 0 ? `${email[0]}***` : '••••';
  return `${email.slice(0, Math.min(2, idx))}***${email.slice(idx)}`;
}

function maskTail(val: string): string {
  const clean = val.trim();
  if (clean.length <= 4) return `••••${clean}`;
  return `••••${clean.slice(-4)}`;
}

function buildMaskedDestination(method: WithdrawalMethodId, details: Record<string, string>): string {
  switch (method) {
    case 'paypal':
      return `PayPal · ${maskEmail(details.email || '')}`;
    case 'wire':
      return `${details.bankName || 'Wire'} · ${maskTail(details.accountNumber || '')}`;
    case 'chime':
      return `Chime · ${details.chimeSign || maskTail(details.accountNumber || '')}`;
    case 'ach':
      return `${details.bankName || 'ACH'} · ${maskTail(details.accountNumber || '')}`;
    case 'cashapp':
      return `Cash App · ${details.cashtag || ''}`;
    case 'venmo':
      return `Venmo · ${details.handle || ''}`;
    case 'zelle':
      return `Zelle · ${(details.recipient || '').includes('@') ? maskEmail(details.recipient || '') : maskTail(details.recipient || '')}`;
    case 'crypto': {
      const addr = details.walletAddress || '';
      const shortAddr = addr.length > 12 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
      return `${details.asset || 'Crypto'} (${details.network || ''}) · ${shortAddr}`;
    }
    case 'debit':
      return `${details.network || 'Debit'} · ••••${details.lastFour || ''}`;
    case 'check':
      return `Check · ${details.payeeName || ''} (${details.cityStateZip || ''})`;
    default:
      return method;
  }
}

function buildSparkline(symbol: string, currentPrice: number, change24h: number): number[] {
  const seed = symbol.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const points: number[] = [];
  const startFactor = 1 / (1 + change24h / 100);
  const startPrice = currentPrice * startFactor;
  const steps = 16;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const wave =
      Math.sin((t * Math.PI * 2.5) + seed * 0.3) * 0.012 +
      Math.cos((t * Math.PI * 5.0) + seed * 0.7) * 0.005;
    const base = startPrice + (currentPrice - startPrice) * t;
    const value = i === steps - 1 ? currentPrice : base * (1 + wave * (1 - Math.abs(t - 0.5) * 1.4));
    points.push(Number(value.toFixed(currentPrice >= 10 ? 2 : 4)));
  }
  return points;
}

async function getMarketAssets(): Promise<MarketAsset[]> {
  if (marketCache && Date.now() - marketCache.fetchedAt < 60_000) {
    return marketCache.assets;
  }

  let liveMap: Record<string, { usd?: number; usd_24h_change?: number; usd_market_cap?: number }> | null = null;
  try {
    const ids = COINGECKO_MAP.map((c) => c.id).join(',');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true&include_market_cap=true`;
    const resp = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    clearTimeout(timer);
    if (resp.ok) {
      liveMap = (await resp.json()) as Record<string, { usd?: number; usd_24h_change?: number; usd_market_cap?: number }>;
    }
  } catch {
    liveMap = null;
  }

  const assets: MarketAsset[] = COINGECKO_MAP.map((item) => {
    const live = liveMap?.[item.id];
    const price = typeof live?.usd === 'number' && Number.isFinite(live.usd) && live.usd > 0 ? live.usd : item.fallbackPrice;
    const change24h =
      typeof live?.usd_24h_change === 'number' && Number.isFinite(live.usd_24h_change)
        ? Math.round(live.usd_24h_change * 100) / 100
        : item.fallbackChange;
    const marketCapB =
      typeof live?.usd_market_cap === 'number' && Number.isFinite(live.usd_market_cap) && live.usd_market_cap > 0
        ? Math.round(live.usd_market_cap / 1e9)
        : item.fallbackMcapB;
    return {
      symbol: item.symbol,
      name: item.name,
      price,
      change24h,
      marketCapB,
      color: item.color,
      sparkline: buildSparkline(item.symbol, price, change24h),
    };
  });

  marketCache = { fetchedAt: Date.now(), assets };
  return assets;
}

function createSession(role: 'admin' | 'user', subjectId: string): string {
  const token = crypto.randomBytes(32).toString('base64url');
  sessions.set(token, {
    token,
    role,
    subjectId,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

function revokeUserSessions(userId: string): void {
  for (const [token, session] of sessions.entries()) {
    if (session.role === 'user' && session.subjectId === userId) {
      sessions.delete(token);
    }
  }
}

function getSessionFromReq(req: Request): Session | null {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    sessions.delete(token);
    return null;
  }
  return session;
}

function checkRateLimit(req: Request, bucket: string, maxAttempts: number, windowMs: number): boolean {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || entry.resetAt < now) {
    authAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxAttempts) {
    return false;
  }
  entry.count += 1;
  return true;
}

function recordTransaction(
  store: StoreData,
  input: Omit<TransactionRecord, 'id' | 'createdAt'>
): TransactionRecord {
  const tx: TransactionRecord = {
    ...input,
    id: makeCode('TX'),
    createdAt: new Date().toISOString(),
  };
  store.transactions.unshift(tx);
  if (store.transactions.length > 2000) {
    store.transactions.length = 2000;
  }
  return tx;
}

interface AuthedRequest extends Request {
  session?: Session;
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = getSessionFromReq(req);
  if (!session || session.role !== 'admin') {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  req.session = session;
  next();
}

function requireUser(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = getSessionFromReq(req);
  if (!session || session.role !== 'user') {
    res.status(401).json({ error: 'User sign-in required.' });
    return;
  }
  req.session = session;
  next();
}

function validateMethodDetails(
  methodRaw: unknown,
  detailsRaw: unknown
): { ok: true; method: WithdrawalMethodId; details: Record<string, string> } | { ok: false; error: string } {
  if (typeof methodRaw !== 'string' || !Object.prototype.hasOwnProperty.call(METHOD_RULES, methodRaw)) {
    return { ok: false, error: 'Unsupported withdrawal method.' };
  }
  const method = methodRaw as WithdrawalMethodId;
  const rule = METHOD_RULES[method];
  if (!isPlainObject(detailsRaw)) {
    return { ok: false, error: 'Withdrawal destination details are required.' };
  }

  const sanitized: Record<string, string> = {};
  for (const field of rule.allowedFields) {
    if (!isSafeKey(field)) continue;
    sanitized[field] = sanitizeText(detailsRaw[field], 160);
  }

  for (const reqField of rule.requiredFields) {
    if (!sanitized[reqField]) {
      return { ok: false, error: `Missing required field: ${reqField}.` };
    }
  }

  if (method === 'paypal' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sanitized.email)) {
    return { ok: false, error: 'Enter a valid PayPal email address.' };
  }

  if (method === 'debit' && !/^\d{4}$/.test(sanitized.lastFour)) {
    return { ok: false, error: 'Enter only the last 4 digits of the debit card.' };
  }

  return { ok: true, method, details: sanitized };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Periodic expired-session cleanup
  setInterval(() => {
    const now = Date.now();
    for (const [token, s] of sessions.entries()) {
      if (s.expiresAt < now) sessions.delete(token);
    }
  }, 60_000).unref();

  // ---- AUTH ----
  app.get('/api/auth/status', async (_req, res) => {
    const store = await loadStore();
    const envCfg = envAdminConfig();
    res.json({
      adminConfigured: Boolean(envCfg || store.adminAuth),
      adminUsesEnv: Boolean(envCfg),
      envAdminIdHint: envCfg ? envCfg.adminId : null,
    });
  });

  app.post('/api/auth/setup-admin', async (req, res) => {
    if (!checkRateLimit(req, 'setup', 10, 60_000)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a moment.' });
      return;
    }
    const store = await loadStore();
    if (envAdminConfig()) {
      res.status(409).json({ error: 'Admin credentials are already configured via environment variables.' });
      return;
    }
    if (store.adminAuth) {
      res.status(409).json({ error: 'Admin account has already been set up. Please sign in.' });
      return;
    }

    const adminId = sanitizeText(req.body?.adminId, 64);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!isValidUserId(adminId)) {
      res.status(400).json({ error: 'Admin ID must be 2–64 characters using letters, numbers, or . _ - @ +' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Admin password must be between 8 and 128 characters.' });
      return;
    }

    const passwordHash = await hashPassword(password);
    store.adminAuth = {
      adminId,
      passwordHash,
      updatedAt: new Date().toISOString(),
    };
    await saveStore(store);

    const token = createSession('admin', adminId);
    res.status(201).json({ token, role: 'admin', adminId });
  });

  app.post('/api/auth/login', async (req, res) => {
    if (!checkRateLimit(req, 'login', 20, 60_000)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute and try again.' });
      return;
    }

    const role = req.body?.role === 'admin' ? 'admin' : 'user';
    const id = sanitizeText(req.body?.id, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!id || !password) {
      res.status(400).json({ error: 'Enter your Email ID / User ID and password.' });
      return;
    }

    const store = await loadStore();

    if (role === 'admin') {
      const envCfg = envAdminConfig();
      if (envCfg) {
        const idOk = timingSafeStringEqual(id.toLowerCase(), envCfg.adminId.toLowerCase());
        const pwOk = timingSafeStringEqual(password, envCfg.passcode);
        if (!idOk || !pwOk) {
          res.status(401).json({ error: 'Invalid admin ID or password.' });
          return;
        }
        const token = createSession('admin', envCfg.adminId);
        res.json({ token, role: 'admin', adminId: envCfg.adminId });
        return;
      }

      if (!store.adminAuth) {
        res.status(400).json({ error: 'No admin ID is set up yet. Complete first-run admin setup first.' });
        return;
      }

      const idOk = timingSafeStringEqual(id.toLowerCase(), store.adminAuth.adminId.toLowerCase());
      const pwOk = await verifyPassword(password, store.adminAuth.passwordHash);
      if (!idOk || !pwOk) {
        res.status(401).json({ error: 'Invalid admin ID or password.' });
        return;
      }
      const token = createSession('admin', store.adminAuth.adminId);
      res.json({ token, role: 'admin', adminId: store.adminAuth.adminId });
      return;
    }

    const lookup = id.toLowerCase();
    const user = store.users.find(
      (u) => u.id.toLowerCase() === lookup || (u.email && u.email.toLowerCase() === lookup)
    );
    if (!user) {
      res.status(401).json({ error: 'Invalid email / user ID or password.' });
      return;
    }
    const pwOk = await verifyPassword(password, user.passwordHash);
    if (!pwOk) {
      res.status(401).json({ error: 'Invalid email / user ID or password.' });
      return;
    }
    if (user.status === 'frozen') {
      res.status(403).json({ error: 'This account is currently frozen. Please contact your administrator.' });
      return;
    }

    user.lastLoginAt = new Date().toISOString();
    await saveStore(store);

    const token = createSession('user', user.id);
    res.json({ token, role: 'user', user: toPublicUser(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const header = req.headers.authorization || '';
    if (header.startsWith('Bearer ')) {
      sessions.delete(header.slice(7).trim());
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', async (req, res) => {
    const session = getSessionFromReq(req);
    if (!session) {
      res.status(401).json({ error: 'Not signed in.' });
      return;
    }
    if (session.role === 'admin') {
      res.json({ role: 'admin', adminId: session.subjectId });
      return;
    }
    const store = await loadStore();
    const user = store.users.find((u) => u.id === session.subjectId);
    if (!user || user.status === 'frozen') {
      sessions.delete(session.token);
      res.status(401).json({ error: 'Account unavailable.' });
      return;
    }
    res.json({ role: 'user', user: toPublicUser(user) });
  });

  // ---- MARKETS ----
  app.get('/api/markets', async (_req, res) => {
    const assets = await getMarketAssets();
    res.json({ assets, updatedAt: new Date(marketCache?.fetchedAt || Date.now()).toISOString() });
  });

  // ---- ADMIN ROUTES ----
  app.get('/api/admin/overview', requireAdmin, async (_req: AuthedRequest, res) => {
    const store = await loadStore();
    const markets = await getMarketAssets();
    const priceMap = new Map(markets.map((m) => [m.symbol, m.price]));

    const users = store.users.map(toAdminUser);
    const totalCash = roundUSD(store.users.reduce((sum, u) => sum + u.cashBalance, 0));
    const totalCrypto = roundUSD(
      store.users.reduce((sum, u) => {
        const userHoldings = Object.entries(u.holdings).reduce((hSum, [sym, pos]) => {
          return hSum + pos.quantity * (priceMap.get(sym) || pos.avgCost || 0);
        }, 0);
        return sum + userHoldings;
      }, 0)
    );
    const pendingWithdrawals = store.withdrawals.filter((w) => w.status === 'pending');
    const pendingAmount = roundUSD(pendingWithdrawals.reduce((sum, w) => sum + w.amount, 0));

    res.json({
      stats: {
        userCount: store.users.length,
        activeUserCount: store.users.filter((u) => u.status === 'active').length,
        totalCash,
        totalCrypto,
        totalAum: roundUSD(totalCash + totalCrypto),
        pendingWithdrawalCount: pendingWithdrawals.length,
        pendingWithdrawalAmount: pendingAmount,
      },
      users,
      withdrawals: store.withdrawals,
      transactions: store.transactions.slice(0, 200),
      markets,
    });
  });

  app.post('/api/admin/users', requireAdmin, async (req: AuthedRequest, res) => {
    const id = sanitizeText(req.body?.id, 64);
    const displayName = sanitizeText(req.body?.displayName, 100);
    const email = sanitizeText(req.body?.email, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const notes = sanitizeText(req.body?.notes, 500);
    const tierRaw = req.body?.tier;
    const tier: AccountTier =
      tierRaw === 'premier' || tierRaw === 'institutional' ? tierRaw : 'standard';
    const initialBalanceRaw = Number(req.body?.initialBalance ?? 0);

    if (!isValidUserId(id)) {
      res.status(400).json({ error: 'User ID must be 2–64 characters (letters, numbers, . _ - @ +).' });
      return;
    }
    if (!displayName) {
      res.status(400).json({ error: 'Display name is required.' });
      return;
    }
    if (password.length < 4 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 4 and 128 characters.' });
      return;
    }
    if (!Number.isFinite(initialBalanceRaw) || initialBalanceRaw < 0 || initialBalanceRaw > 100_000_000) {
      res.status(400).json({ error: 'Initial balance must be between $0 and $100,000,000.' });
      return;
    }

    const store = await loadStore();
    if (store.users.some((u) => u.id.toLowerCase() === id.toLowerCase())) {
      res.status(409).json({ error: `User ID "${id}" already exists.` });
      return;
    }
    if (email && store.users.some((u) => u.email && u.email.toLowerCase() === email.toLowerCase())) {
      res.status(409).json({ error: `Email "${email}" is already assigned to another customer.` });
      return;
    }

    const now = new Date().toISOString();
    const initialBalance = roundUSD(initialBalanceRaw);
    const passwordHash = await hashPassword(password);

    const newUser: StoredUser = {
      id,
      displayName,
      email,
      passwordHash,
      status: 'active',
      tier,
      cashBalance: initialBalance,
      holdings: {},
      savedPayoutMethods: [],
      notes,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    };

    store.users.unshift(newUser);
    if (initialBalance > 0) {
      recordTransaction(store, {
        userId: id,
        type: 'deposit',
        amount: initialBalance,
        asset: 'USD',
        quantity: initialBalance,
        price: 1,
        note: 'Initial account funding',
        actor: `admin:${req.session?.subjectId || 'admin'}`,
      });
    }

    await saveStore(store);
    res.status(201).json({ user: toAdminUser(newUser) });
  });

  app.patch('/api/admin/users/:userId', requireAdmin, async (req: AuthedRequest, res) => {
    const store = await loadStore();
    const user = store.users.find((u) => u.id === req.params.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (typeof req.body?.displayName === 'string') {
      const name = sanitizeText(req.body.displayName, 100);
      if (name) user.displayName = name;
    }
    if (typeof req.body?.email === 'string') {
      const nextEmail = sanitizeText(req.body.email, 120);
      if (
        nextEmail &&
        store.users.some((u) => u.id !== user.id && u.email && u.email.toLowerCase() === nextEmail.toLowerCase())
      ) {
        res.status(409).json({ error: `Email "${nextEmail}" is already assigned to another customer.` });
        return;
      }
      user.email = nextEmail;
    }
    if (typeof req.body?.notes === 'string') {
      user.notes = sanitizeText(req.body.notes, 500);
    }
    if (req.body?.tier === 'standard' || req.body?.tier === 'premier' || req.body?.tier === 'institutional') {
      user.tier = req.body.tier;
    }
    if (req.body?.status === 'active' || req.body?.status === 'frozen') {
      user.status = req.body.status;
      if (user.status === 'frozen') revokeUserSessions(user.id);
    }

    user.updatedAt = new Date().toISOString();
    await saveStore(store);
    res.json({ user: toAdminUser(user) });
  });

  app.post('/api/admin/users/:userId/reset-password', requireAdmin, async (req: AuthedRequest, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 4 || password.length > 128) {
      res.status(400).json({ error: 'New password must be between 4 and 128 characters.' });
      return;
    }
    const store = await loadStore();
    const user = store.users.find((u) => u.id === req.params.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    user.passwordHash = await hashPassword(password);
    user.updatedAt = new Date().toISOString();
    revokeUserSessions(user.id);
    await saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/admin/users/:userId/balance', requireAdmin, async (req: AuthedRequest, res) => {
    const mode = req.body?.mode;
    const amountRaw = Number(req.body?.amount);
    const note = sanitizeText(req.body?.note, 200) || 'Admin balance adjustment';

    if (mode !== 'set' && mode !== 'add' && mode !== 'subtract') {
      res.status(400).json({ error: 'Adjustment mode must be set, add, or subtract.' });
      return;
    }
    if (!Number.isFinite(amountRaw) || amountRaw < 0 || amountRaw > 100_000_000) {
      res.status(400).json({ error: 'Enter a valid amount between $0 and $100,000,000.' });
      return;
    }

    const store = await loadStore();
    const user = store.users.find((u) => u.id === req.params.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const amount = roundUSD(amountRaw);
    const prev = user.cashBalance;
    let next = prev;
    let txType: TransactionType = 'balance_set';
    let txDelta = 0;

    if (mode === 'set') {
      next = amount;
      txDelta = roundUSD(next - prev);
      txType = 'balance_set';
    } else if (mode === 'add') {
      next = roundUSD(prev + amount);
      txDelta = amount;
      txType = 'deposit';
    } else {
      next = roundUSD(Math.max(0, prev - amount));
      txDelta = roundUSD(next - prev);
      txType = 'debit';
    }

    user.cashBalance = next;
    user.updatedAt = new Date().toISOString();

    recordTransaction(store, {
      userId: user.id,
      type: txType,
      amount: txDelta,
      asset: 'USD',
      quantity: txDelta,
      price: 1,
      note,
      actor: `admin:${req.session?.subjectId || 'admin'}`,
    });

    await saveStore(store);
    res.json({ user: toAdminUser(user) });
  });

  app.post('/api/admin/users/:userId/holdings', requireAdmin, async (req: AuthedRequest, res) => {
    const asset = sanitizeText(req.body?.asset, 10).toUpperCase();
    const mode = req.body?.mode;
    const qtyRaw = Number(req.body?.quantity);
    const note = sanitizeText(req.body?.note, 200) || 'Admin position adjustment';

    const markets = await getMarketAssets();
    const market = markets.find((m) => m.symbol === asset);
    if (!market) {
      res.status(400).json({ error: 'Unsupported crypto asset.' });
      return;
    }
    if (mode !== 'set' && mode !== 'add' && mode !== 'subtract') {
      res.status(400).json({ error: 'Invalid mode.' });
      return;
    }
    if (!Number.isFinite(qtyRaw) || qtyRaw < 0 || qtyRaw > 10_000_000) {
      res.status(400).json({ error: 'Enter a valid quantity.' });
      return;
    }

    const store = await loadStore();
    const user = store.users.find((u) => u.id === req.params.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const current = user.holdings[asset] || { quantity: 0, avgCost: market.price };
    const providedAvgCost = Number(req.body?.avgCost);
    const refCost =
      Number.isFinite(providedAvgCost) && providedAvgCost > 0 ? providedAvgCost : current.avgCost || market.price;

    let nextQty = current.quantity;
    if (mode === 'set') nextQty = roundQty(qtyRaw);
    if (mode === 'add') nextQty = roundQty(current.quantity + qtyRaw);
    if (mode === 'subtract') nextQty = roundQty(Math.max(0, current.quantity - qtyRaw));

    const deltaQty = roundQty(nextQty - current.quantity);
    if (nextQty <= 0) {
      delete user.holdings[asset];
    } else {
      user.holdings[asset] = {
        quantity: nextQty,
        avgCost: mode === 'set' ? refCost : current.quantity > 0 ? current.avgCost : market.price,
      };
    }

    user.updatedAt = new Date().toISOString();
    recordTransaction(store, {
      userId: user.id,
      type: 'holding_adjust',
      amount: roundUSD(deltaQty * market.price),
      asset,
      quantity: deltaQty,
      price: market.price,
      note,
      actor: `admin:${req.session?.subjectId || 'admin'}`,
    });

    await saveStore(store);
    res.json({ user: toAdminUser(user) });
  });

  app.delete('/api/admin/users/:userId', requireAdmin, async (req: AuthedRequest, res) => {
    const store = await loadStore();
    const idx = store.users.findIndex((u) => u.id === req.params.userId);
    if (idx === -1) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const [removed] = store.users.splice(idx, 1);
    revokeUserSessions(removed.id);
    await saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/admin/withdrawals/:id/process', requireAdmin, async (req: AuthedRequest, res) => {
    const action = req.body?.action;
    const adminNote = sanitizeText(req.body?.adminNote, 240);
    const referenceCode = sanitizeText(req.body?.referenceCode, 80);

    if (action !== 'approve' && action !== 'reject') {
      res.status(400).json({ error: 'Action must be approve or reject.' });
      return;
    }

    const store = await loadStore();
    const wd = store.withdrawals.find((w) => w.id === req.params.id);
    if (!wd) {
      res.status(404).json({ error: 'Withdrawal request not found.' });
      return;
    }
    if (wd.status !== 'pending') {
      res.status(409).json({ error: `Withdrawal is already ${wd.status}.` });
      return;
    }

    const now = new Date().toISOString();
    wd.processedAt = now;
    wd.processedBy = req.session?.subjectId || 'admin';
    wd.adminNote = adminNote;
    if (referenceCode) wd.referenceCode = referenceCode;

    if (action === 'approve') {
      wd.status = 'approved';
      if (!wd.referenceCode) wd.referenceCode = makeCode('PAY');
      recordTransaction(store, {
        userId: wd.userId,
        type: 'withdrawal_approved',
        amount: -wd.amount,
        asset: 'USD',
        quantity: -wd.netAmount,
        price: 1,
        note: `Approved ${wd.method.toUpperCase()} payout (${wd.referenceCode})${adminNote ? ` · ${adminNote}` : ''}`,
        actor: `admin:${wd.processedBy}`,
      });
    } else {
      wd.status = 'rejected';
      const user = store.users.find((u) => u.id === wd.userId);
      if (user) {
        user.cashBalance = roundUSD(user.cashBalance + wd.amount);
        user.updatedAt = now;
      }
      recordTransaction(store, {
        userId: wd.userId,
        type: 'withdrawal_refund',
        amount: wd.amount,
        asset: 'USD',
        quantity: wd.amount,
        price: 1,
        note: `Refunded rejected ${wd.method.toUpperCase()} withdrawal${adminNote ? ` · ${adminNote}` : ''}`,
        actor: `admin:${wd.processedBy}`,
      });
    }

    await saveStore(store);
    res.json({ withdrawal: wd });
  });

  app.get('/api/admin/transactions', requireAdmin, async (req: AuthedRequest, res) => {
    const store = await loadStore();
    const userIdFilter = sanitizeText(req.query.userId, 64);
    const list = userIdFilter
      ? store.transactions.filter((t) => t.userId === userIdFilter)
      : store.transactions;
    res.json({ transactions: list.slice(0, 300) });
  });

  // ---- USER ROUTES ----
  app.get('/api/user/dashboard', requireUser, async (req: AuthedRequest, res) => {
    const store = await loadStore();
    const user = store.users.find((u) => u.id === req.session?.subjectId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const markets = await getMarketAssets();
    const withdrawals = store.withdrawals.filter((w) => w.userId === user.id);
    const transactions = store.transactions.filter((t) => t.userId === user.id).slice(0, 100);

    res.json({
      user: toPublicUser(user),
      withdrawals,
      transactions,
      markets,
    });
  });

  app.post('/api/user/trade', requireUser, async (req: AuthedRequest, res) => {
    const side = req.body?.side;
    const asset = sanitizeText(req.body?.asset, 10).toUpperCase();
    const usdAmountRaw = Number(req.body?.usdAmount);

    if (side !== 'buy' && side !== 'sell') {
      res.status(400).json({ error: 'Trade side must be buy or sell.' });
      return;
    }
    if (!Number.isFinite(usdAmountRaw) || usdAmountRaw <= 0 || usdAmountRaw > 10_000_000) {
      res.status(400).json({ error: 'Enter a valid USD trade amount.' });
      return;
    }

    const markets = await getMarketAssets();
    const market = markets.find((m) => m.symbol === asset);
    if (!market) {
      res.status(400).json({ error: 'Unsupported crypto asset.' });
      return;
    }

    const store = await loadStore();
    const user = store.users.find((u) => u.id === req.session?.subjectId);
    if (!user || user.status === 'frozen') {
      res.status(403).json({ error: 'Account is not available for trading.' });
      return;
    }

    const usdAmount = roundUSD(usdAmountRaw);
    const price = market.price;
    const qty = roundQty(usdAmount / price);

    if (side === 'buy') {
      if (usdAmount > user.cashBalance) {
        res.status(400).json({ error: 'Insufficient available cash balance for this purchase.' });
        return;
      }
      user.cashBalance = roundUSD(user.cashBalance - usdAmount);
      const prev = user.holdings[asset] || { quantity: 0, avgCost: 0 };
      const totalQty = roundQty(prev.quantity + qty);
      const totalCost = prev.quantity * prev.avgCost + usdAmount;
      user.holdings[asset] = {
        quantity: totalQty,
        avgCost: totalQty > 0 ? totalCost / totalQty : price,
      };
      recordTransaction(store, {
        userId: user.id,
        type: 'buy',
        amount: -usdAmount,
        asset,
        quantity: qty,
        price,
        note: `Bought ${qty} ${asset} @ $${price.toLocaleString('en-US')}`,
        actor: `user:${user.id}`,
      });
    } else {
      const prev = user.holdings[asset];
      if (!prev || prev.quantity <= 0) {
        res.status(400).json({ error: `You do not hold any ${asset} to sell.` });
        return;
      }
      const maxUsdValue = prev.quantity * price;
      const sellAll = req.body?.sellAll === true || usdAmount >= maxUsdValue - 0.01;
      const sellQty = sellAll ? prev.quantity : roundQty(Math.min(prev.quantity, usdAmount / price));
      const proceeds = roundUSD(sellQty * price);
      const remainingQty = roundQty(prev.quantity - sellQty);

      if (remainingQty <= 0.00000001) {
        delete user.holdings[asset];
      } else {
        user.holdings[asset] = { quantity: remainingQty, avgCost: prev.avgCost };
      }
      user.cashBalance = roundUSD(user.cashBalance + proceeds);

      recordTransaction(store, {
        userId: user.id,
        type: 'sell',
        amount: proceeds,
        asset,
        quantity: -sellQty,
        price,
        note: `Sold ${sellQty} ${asset} @ $${price.toLocaleString('en-US')}`,
        actor: `user:${user.id}`,
      });
    }

    user.updatedAt = new Date().toISOString();
    await saveStore(store);
    res.json({ user: toPublicUser(user) });
  });

  app.post('/api/user/withdrawals', requireUser, async (req: AuthedRequest, res) => {
    const validated = validateMethodDetails(req.body?.method, req.body?.details);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const rule = METHOD_RULES[validated.method];
    const amountRaw = Number(req.body?.amount);
    if (!Number.isFinite(amountRaw) || amountRaw <= 0) {
      res.status(400).json({ error: 'Enter a valid withdrawal amount.' });
      return;
    }
    const amount = roundUSD(amountRaw);
    if (amount < rule.minAmount) {
      res.status(400).json({ error: `Minimum withdrawal for this method is $${rule.minAmount}.` });
      return;
    }
    if (amount > rule.maxAmount) {
      res.status(400).json({ error: `Maximum withdrawal for this method is $${rule.maxAmount.toLocaleString('en-US')}.` });
      return;
    }

    const store = await loadStore();
    const user = store.users.find((u) => u.id === req.session?.subjectId);
    if (!user || user.status === 'frozen') {
      res.status(403).json({ error: 'Account is not eligible for withdrawals.' });
      return;
    }
    if (amount > user.cashBalance) {
      res.status(400).json({ error: 'Withdrawal amount exceeds your available cash balance.' });
      return;
    }

    const fee = roundUSD(rule.feeFlat + (amount * rule.feePercent) / 100);
    const netAmount = roundUSD(Math.max(0, amount - fee));
    const maskedDestination = buildMaskedDestination(validated.method, validated.details);
    const now = new Date().toISOString();

    user.cashBalance = roundUSD(user.cashBalance - amount);
    user.updatedAt = now;

    if (req.body?.saveMethod === true) {
      const label = sanitizeText(req.body?.label, 60) || maskedDestination;
      user.savedPayoutMethods.unshift({
        id: makeCode('PM'),
        method: validated.method,
        label,
        details: validated.details,
        maskedSummary: maskedDestination,
        createdAt: now,
      });
      if (user.savedPayoutMethods.length > 20) {
        user.savedPayoutMethods.length = 20;
      }
    }

    const wd: WithdrawalRecord = {
      id: makeCode('WD'),
      userId: user.id,
      userDisplayName: user.displayName,
      amount,
      fee,
      netAmount,
      method: validated.method,
      details: validated.details,
      maskedDestination,
      status: 'pending',
      adminNote: '',
      referenceCode: '',
      createdAt: now,
      processedAt: null,
      processedBy: null,
    };

    store.withdrawals.unshift(wd);
    recordTransaction(store, {
      userId: user.id,
      type: 'withdrawal_request',
      amount: -amount,
      asset: 'USD',
      quantity: -amount,
      price: 1,
      note: `Requested payout via ${maskedDestination}`,
      actor: `user:${user.id}`,
    });

    await saveStore(store);
    res.status(201).json({ withdrawal: wd, user: toPublicUser(user) });
  });

  app.post('/api/user/payout-methods', requireUser, async (req: AuthedRequest, res) => {
    const validated = validateMethodDetails(req.body?.method, req.body?.details);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const store = await loadStore();
    const user = store.users.find((u) => u.id === req.session?.subjectId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const maskedSummary = buildMaskedDestination(validated.method, validated.details);
    const label = sanitizeText(req.body?.label, 60) || maskedSummary;
    const saved: SavedPayoutMethod = {
      id: makeCode('PM'),
      method: validated.method,
      label,
      details: validated.details,
      maskedSummary,
      createdAt: new Date().toISOString(),
    };

    user.savedPayoutMethods.unshift(saved);
    if (user.savedPayoutMethods.length > 20) {
      user.savedPayoutMethods.length = 20;
    }
    user.updatedAt = new Date().toISOString();
    await saveStore(store);
    res.status(201).json({ method: saved, user: toPublicUser(user) });
  });

  app.delete('/api/user/payout-methods/:id', requireUser, async (req: AuthedRequest, res) => {
    const store = await loadStore();
    const user = store.users.find((u) => u.id === req.session?.subjectId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    user.savedPayoutMethods = user.savedPayoutMethods.filter((m) => m.id !== req.params.id);
    user.updatedAt = new Date().toISOString();
    await saveStore(store);
    res.json({ user: toPublicUser(user) });
  });

  app.post('/api/user/change-password', requireUser, async (req: AuthedRequest, res) => {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 4 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 4 and 128 characters.' });
      return;
    }

    const store = await loadStore();
    const user = store.users.find((u) => u.id === req.session?.subjectId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const ok = await verifyPassword(currentPassword, user.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    user.passwordHash = await hashPassword(newPassword);
    user.updatedAt = new Date().toISOString();
    await saveStore(store);
    res.json({ ok: true });
  });

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint not found.' });
  });

  // Serve frontend
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`CryptoVest listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
