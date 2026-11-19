// [CHUNG] Biểu đồ đơn giản bằng CSS (không cần thư viện) – dùng cho Dashboard và Thống kê
import { Icon } from './Icon.jsx';
import { money } from '../utils/format.js';

/** 1.250.000 → "1,3 tr";  2.100.000.000 → "2,1 tỷ" */
export const short = (v) => {
  const a = Math.abs(v || 0);
  if (a >= 1e9) return (v / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' tỷ';
  if (a >= 1e6) return (v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' tr';
  if (a >= 1e3) return (v / 1e3).toLocaleString('vi-VN', { maximumFractionDigits: 0 }) + 'k';
  return String(v || 0);
};
export const pct = (a, b) => (b ? ((a / b) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + '%' : '0%');
export const num = (v) => (v ?? 0).toLocaleString('vi-VN');

/** data: [{ key, label, value, title }] */
export function BarChart({ data, height = 240, mini, format = short }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const dense = data.length > 14;
  const step = Math.ceil(data.length / 12);
  return (
    <div className={`bar-chart ${dense ? 'dense' : ''} ${mini ? 'mini' : ''}`} style={mini ? undefined : { height }}>
      {data.map((d, i) => (
        <div key={d.key} className="bar-col" title={d.title || `${d.label}: ${money(d.value)}`}>
          {!dense && !mini && <span className="val">{d.value ? format(d.value) : '0'}</span>}
          <div className="bar" style={{ height: `${(d.value / max) * (mini ? 100 : 85)}%` }} />
          <span className="lbl" style={{ visibility: i % step === 0 || i === data.length - 1 ? 'visible' : 'hidden' }}>{d.label}</span>
        </div>
      ))}
    </div>
  );
}

/** items: [{ key, label, value, text, color }] – thanh ngang có %, total mặc định = tổng value */
export function HBarList({ items, total, empty = 'Chưa có dữ liệu' }) {
  const t = total ?? items.reduce((s, x) => s + x.value, 0);
  if (!items.length) return <div className="muted small">{empty}</div>;
  return (
    <div className="hlist">
      {items.map((x) => (
        <div key={x.key} className="stack-sm">
          <div className="row-between"><span>{x.label}</span><span><b>{x.text ?? num(x.value)}</b> <span className="muted xs">· {pct(x.value, t)}</span></span></div>
          <div className="hbar"><div style={{ width: `${t ? (x.value / t) * 100 : 0}%`, background: x.color }} /></div>
        </div>
      ))}
    </div>
  );
}

/** So với kỳ trước: ▲ 12,5% / ▼ 3% */
export function Delta({ cur, prev }) {
  if (!prev) return <span className="delta flat">kỳ trước = 0</span>;
  const d = ((cur - prev) / prev) * 100;
  const cls = Math.abs(d) < 0.05 ? 'flat' : d > 0 ? 'up' : 'down';
  return <span className={`delta ${cls}`}>{d > 0 ? '▲' : d < 0 ? '▼' : ''} {Math.abs(d).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%</span>;
}

export function Kpi({ icon, label, value, sub, tone, children }) {
  const style = tone ? { background: `var(--${tone}-soft)`, color: `var(--${tone === 'accent' ? 'accent-dark' : tone})` } : undefined;
  return (
    <div className="card stat-card">
      <div className="k"><span className="stat-icon" style={style}><Icon name={icon} size={18} /></span>{label}</div>
      <div className="v">{value}</div>
      {(sub || children) && <div className="d row" style={{ gap: 8, flexWrap: 'wrap' }}>{children}{sub}</div>}
    </div>
  );
}
