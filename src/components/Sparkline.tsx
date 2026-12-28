import { useMemo, useState } from 'react';
import { formatUSD } from '../shared/types';

interface SparklineProps {
  points: number[];
  positive: boolean;
  width?: number;
  height?: number;
}

export function Sparkline({ points, positive, width = 96, height = 28 }: SparklineProps) {
  if (!points || points.length < 2) {
    return <div style={{ width, height }} />;
  }
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const pad = 2;

  const coords = points.map((val, i) => {
    const x = (i / (points.length - 1)) * (width - pad * 2) + pad;
    const y = height - pad - ((val - min) / range) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const strokeColor = positive ? '#059669' : '#dc2626';

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
    </svg>
  );
}

interface PortfolioChartProps {
  totalValue: number;
  investedValue: number;
  pnlValue: number;
}

export function PortfolioChart({ totalValue, investedValue, pnlValue }: PortfolioChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 760;
  const height = 200;
  const padTop = 18;
  const padBottom = 20;

  const series = useMemo(() => {
    const safeTotal = Math.max(0, totalValue);
    const baseStart = Math.max(0, safeTotal - pnlValue * 1.15);
    const steps = 24;
    const list: Array<{ label: string; value: number }> = [];
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const wave =
        investedValue > 0
          ? Math.sin(t * Math.PI * 3.1) * investedValue * 0.015 +
            Math.cos(t * Math.PI * 5.7) * investedValue * 0.006
          : 0;
      const value = i === steps - 1 ? safeTotal : Math.max(0, baseStart + (safeTotal - baseStart) * t + wave);
      const daysAgo = Math.round((1 - t) * 30);
      const label = daysAgo === 0 ? 'Today' : `${daysAgo}d ago`;
      list.push({ label, value });
    }
    return list;
  }, [totalValue, investedValue, pnlValue]);

  const min = Math.min(...series.map((s) => s.value));
  const max = Math.max(...series.map((s) => s.value));
  const range = max - min || Math.max(100, totalValue * 0.05);

  const linePoints = series.map((pt, i) => {
    const x = (i / (series.length - 1)) * width;
    const y = height - padBottom - ((pt.value - min) / range) * (height - padTop - padBottom);
    return { x, y, ...pt };
  });

  const linePath = linePoints
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${width} ${height - padBottom} L 0 ${height - padBottom} Z`;
  const isPositive = pnlValue >= 0;
  const stroke = isPositive ? '#059669' : '#dc2626';
  const fillId = isPositive ? 'cv-area-pos' : 'cv-area-neg';
  const activePt = hoverIdx !== null ? linePoints[hoverIdx] : linePoints[linePoints.length - 1];

  return (
    <div className="w-full">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="text-slate-500">
          {hoverIdx !== null ? `Estimated value (${activePt.label})` : '30-day portfolio curve'}
        </span>
        <span className="font-mono font-semibold text-slate-900 tabular-nums">
          {formatUSD(activePt.value)}
        </span>
      </div>

      <div
        className="relative w-full"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[190px] w-full overflow-visible"
          preserveAspectRatio="none"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            setHoverIdx(Math.round(ratio * (linePoints.length - 1)));
          }}
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.18" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0.01" />
            </linearGradient>
          </defs>
          <line x1="0" y1={padTop} x2={width} y2={padTop} stroke="#e2e8f0" strokeDasharray="3 4" />
          <line
            x1="0"
            y1={(height - padBottom + padTop) / 2}
            x2={width}
            y2={(height - padBottom + padTop) / 2}
            stroke="#e2e8f0"
            strokeDasharray="3 4"
          />
          <line x1="0" y1={height - padBottom} x2={width} y2={height - padBottom} stroke="#e2e8f0" />
          <path d={areaPath} fill={`url(#${fillId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={stroke}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {hoverIdx !== null ? (
            <line
              x1={activePt.x}
              y1={padTop}
              x2={activePt.x}
              y2={height - padBottom}
              stroke="#94a3b8"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          ) : null}
          <circle cx={activePt.x} cy={activePt.y} r="4.5" fill="#ffffff" stroke={stroke} strokeWidth="2.2" />
        </svg>

        <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-slate-400 tabular-nums">
          <span>30 days ago</span>
          <span>15 days ago</span>
          <span>Today</span>
        </div>
      </div>
    </div>
  );
}
