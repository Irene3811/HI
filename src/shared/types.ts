export type UserRole = 'admin' | 'user';
export type AccountStatus = 'active' | 'frozen';
export type AccountTier = 'standard' | 'premier' | 'institutional';

export type WithdrawalMethodId =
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

export type WithdrawalStatus = 'pending' | 'approved' | 'rejected';

export type TransactionType =
  | 'deposit'
  | 'debit'
  | 'balance_set'
  | 'buy'
  | 'sell'
  | 'withdrawal_request'
  | 'withdrawal_approved'
  | 'withdrawal_refund'
  | 'holding_adjust';

export interface MarketAsset {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  marketCapB: number;
  color: string;
  sparkline: number[];
}

export interface HoldingPosition {
  quantity: number;
  avgCost: number;
}

export interface SavedPayoutMethod {
  id: string;
  method: WithdrawalMethodId;
  label: string;
  details: Record<string, string>;
  maskedSummary: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  displayName: string;
  email: string;
  status: AccountStatus;
  tier: AccountTier;
  cashBalance: number;
  holdings: Record<string, HoldingPosition>;
  savedPayoutMethods: SavedPayoutMethod[];
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface AdminUserView extends PublicUser {
  notes: string;
}

export interface WithdrawalRecord {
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

export interface TransactionRecord {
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

export interface AuthSessionResponse {
  token: string;
  role: UserRole;
  adminId?: string;
  user?: PublicUser;
}

export interface AuthStatusResponse {
  adminConfigured: boolean;
  adminUsesEnv: boolean;
  envAdminIdHint: string | null;
}

export interface PayoutFieldDefinition {
  key: string;
  label: string;
  placeholder: string;
  type?: 'text' | 'email' | 'tel' | 'select';
  required: boolean;
  options?: string[];
  helper?: string;
}

export interface PayoutMethodConfig {
  id: WithdrawalMethodId;
  name: string;
  category: 'digital' | 'bank' | 'crypto' | 'card' | 'mail';
  speed: string;
  feeFlat: number;
  feePercent: number;
  minAmount: number;
  maxAmount: number;
  description: string;
  fields: PayoutFieldDefinition[];
}

export const PAYOUT_METHODS: PayoutMethodConfig[] = [
  {
    id: 'paypal',
    name: 'PayPal',
    category: 'digital',
    speed: 'Instant – 24 hrs',
    feeFlat: 0,
    feePercent: 0,
    minAmount: 10,
    maxAmount: 50000,
    description: 'Send funds directly to a verified PayPal email address.',
    fields: [
      { key: 'email', label: 'PayPal Email', placeholder: 'name@example.com', type: 'email', required: true },
      { key: 'accountName', label: 'Account Holder Name', placeholder: 'Full name on PayPal', required: true },
    ],
  },
  {
    id: 'wire',
    name: 'Wire Transfer',
    category: 'bank',
    speed: '1 – 2 business days',
    feeFlat: 15,
    feePercent: 0,
    minAmount: 100,
    maxAmount: 500000,
    description: 'Domestic or international bank wire settlement.',
    fields: [
      { key: 'bankName', label: 'Bank Name', placeholder: 'JPMorgan Chase Bank', required: true },
      { key: 'accountHolder', label: 'Account Holder Name', placeholder: 'Legal name on account', required: true },
      { key: 'routingOrSwift', label: 'Routing Number / SWIFT', placeholder: '021000021 or CHASUS33', required: true },
      { key: 'accountNumber', label: 'Account Number / IBAN', placeholder: 'Account or IBAN number', required: true },
      {
        key: 'wireType',
        label: 'Transfer Type',
        placeholder: 'Domestic',
        type: 'select',
        options: ['Domestic Wire (US)', 'International Wire (SWIFT)'],
        required: true,
      },
      { key: 'bankAddress', label: 'Bank City / Country', placeholder: 'New York, USA', required: false },
    ],
  },
  {
    id: 'chime',
    name: 'Chime',
    category: 'digital',
    speed: 'Same day – 1 day',
    feeFlat: 0,
    feePercent: 0,
    minAmount: 10,
    maxAmount: 25000,
    description: 'Transfer via Chime $ChimeSign or linked Chime checking details.',
    fields: [
      { key: 'chimeSign', label: 'ChimeSign / Email / Phone', placeholder: '$yourchimesign or email', required: true },
      { key: 'accountHolder', label: 'Account Holder Name', placeholder: 'Full name on Chime', required: true },
      { key: 'routingNumber', label: 'Routing Number (Optional)', placeholder: '031101279', required: false },
      { key: 'accountNumber', label: 'Account Number (Optional)', placeholder: 'Checking account number', required: false },
    ],
  },
  {
    id: 'ach',
    name: 'ACH Bank Transfer',
    category: 'bank',
    speed: '1 – 3 business days',
    feeFlat: 0,
    feePercent: 0,
    minAmount: 25,
    maxAmount: 100000,
    description: 'Standard fee-free US checking or savings transfer.',
    fields: [
      { key: 'bankName', label: 'Bank Name', placeholder: 'Bank of America', required: true },
      { key: 'accountHolder', label: 'Account Holder Name', placeholder: 'Full legal name', required: true },
      { key: 'routingNumber', label: 'ABA Routing Number', placeholder: '9-digit routing number', required: true },
      { key: 'accountNumber', label: 'Account Number', placeholder: 'Account number', required: true },
      {
        key: 'accountType',
        label: 'Account Type',
        placeholder: 'Checking',
        type: 'select',
        options: ['Checking', 'Savings'],
        required: true,
      },
    ],
  },
  {
    id: 'cashapp',
    name: 'Cash App',
    category: 'digital',
    speed: 'Instant – 24 hrs',
    feeFlat: 0,
    feePercent: 0,
    minAmount: 10,
    maxAmount: 25000,
    description: 'Disburse to a verified $Cashtag handle.',
    fields: [
      { key: 'cashtag', label: '$Cashtag', placeholder: '$example', required: true },
      { key: 'accountName', label: 'Full Name', placeholder: 'Name on Cash App', required: true },
    ],
  },
  {
    id: 'venmo',
    name: 'Venmo',
    category: 'digital',
    speed: 'Instant – 24 hrs',
    feeFlat: 0,
    feePercent: 0,
    minAmount: 10,
    maxAmount: 20000,
    description: 'Send to a verified Venmo handle.',
    fields: [
      { key: 'handle', label: 'Venmo Username', placeholder: '@username', required: true },
      { key: 'accountName', label: 'Full Name', placeholder: 'Name on Venmo', required: true },
    ],
  },
  {
    id: 'zelle',
    name: 'Zelle',
    category: 'digital',
    speed: 'Same day',
    feeFlat: 0,
    feePercent: 0,
    minAmount: 10,
    maxAmount: 15000,
    description: 'Send directly to a Zelle-enrolled email or US phone number.',
    fields: [
      { key: 'recipient', label: 'Enrolled Email or US Phone', placeholder: 'name@example.com or (555) 123-4567', required: true },
      { key: 'accountName', label: 'Enrolled Legal Name', placeholder: 'Full name registered with Zelle', required: true },
    ],
  },
  {
    id: 'crypto',
    name: 'Crypto Wallet',
    category: 'crypto',
    speed: '10 – 60 mins',
    feeFlat: 2,
    feePercent: 0,
    minAmount: 25,
    maxAmount: 500000,
    description: 'Withdraw USD value to an external blockchain wallet address.',
    fields: [
      {
        key: 'asset',
        label: 'Asset',
        placeholder: 'USDT',
        type: 'select',
        options: ['BTC', 'ETH', 'USDC', 'USDT', 'SOL', 'LTC'],
        required: true,
      },
      {
        key: 'network',
        label: 'Network',
        placeholder: 'ERC-20',
        type: 'select',
        options: ['Bitcoin', 'ERC-20 (Ethereum)', 'TRC-20 (Tron)', 'Solana', 'Base', 'Arbitrum', 'Litecoin'],
        required: true,
      },
      { key: 'walletAddress', label: 'Destination Wallet Address', placeholder: '0x... / bc1... / T...', required: true },
      { key: 'memoTag', label: 'Memo / Tag (Optional)', placeholder: 'Required for some exchanges', required: false },
    ],
  },
  {
    id: 'debit',
    name: 'Instant Debit Card',
    category: 'card',
    speed: 'Instant – 30 mins',
    feeFlat: 1.5,
    feePercent: 0.5,
    minAmount: 10,
    maxAmount: 10000,
    description: 'Push payout reference to a linked Visa or Mastercard debit card.',
    fields: [
      { key: 'cardHolder', label: 'Cardholder Name', placeholder: 'Name printed on card', required: true },
      { key: 'bankIssuer', label: 'Issuing Bank', placeholder: 'e.g., Capital One, Chase', required: true },
      {
        key: 'network',
        label: 'Card Network',
        placeholder: 'Visa',
        type: 'select',
        options: ['Visa Debit', 'Mastercard Debit'],
        required: true,
      },
      {
        key: 'lastFour',
        label: 'Last 4 Digits Only',
        placeholder: '4821',
        required: true,
        helper: 'For security, enter only the last 4 digits — never enter a full card number or CVV.',
      },
    ],
  },
  {
    id: 'check',
    name: 'Paper Check',
    category: 'mail',
    speed: '5 – 7 business days',
    feeFlat: 5,
    feePercent: 0,
    minAmount: 50,
    maxAmount: 100000,
    description: 'Physical cashier check mailed to your verified address.',
    fields: [
      { key: 'payeeName', label: 'Payee Full Name', placeholder: 'Name to print on check', required: true },
      { key: 'mailingAddress', label: 'Street Address', placeholder: '123 Main St, Apt 4B', required: true },
      { key: 'cityStateZip', label: 'City, State & ZIP', placeholder: 'Austin, TX 78701', required: true },
    ],
  },
];

export const PAYOUT_METHOD_MAP: Record<WithdrawalMethodId, PayoutMethodConfig> = PAYOUT_METHODS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<WithdrawalMethodId, PayoutMethodConfig>
);

export function formatUSD(value: number, showSign = false): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe));
  if (safe < 0) return `-${formatted}`;
  if (showSign && safe > 0) return `+${formatted}`;
  return formatted;
}

export function formatCryptoPrice(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (safe >= 1000) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  }
  if (safe >= 1) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }).format(safe);
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 4,
    maximumFractionDigits: 6,
  }).format(safe);
}

export function formatCryptoQty(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (safe === 0) return '0';
  if (Math.abs(safe) >= 100) return safe.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (Math.abs(safe) >= 1) return safe.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return safe.toLocaleString('en-US', { maximumFractionDigits: 6 });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}
