interface BrandMarkProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'light' | 'dark';
}

export function BrandMark({ className = '', size = 'md', tone = 'dark' }: BrandMarkProps) {
  const dim = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-9 w-9' : 'h-8 w-8';
  const bg = tone === 'light' ? 'bg-white/15 ring-1 ring-white/20' : 'bg-emerald-600/15 ring-1 ring-emerald-500/30';
  const strokePrimary = tone === 'light' ? '#34d399' : '#10b981';
  const strokeSecondary = tone === 'light' ? '#f8fafc' : '#e2e8f0';

  return (
    <span
      className={`inline-flex ${dim} shrink-0 items-center justify-center rounded-lg ${bg} ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none">
        <path
          d="M12 3L20 7.5V16.5L12 21L4 16.5V7.5L12 3Z"
          stroke={strokeSecondary}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M8.5 13.5L12 10L15.5 13.5"
          stroke={strokePrimary}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12 10V16.2"
          stroke={strokePrimary}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
