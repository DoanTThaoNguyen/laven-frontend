// Các thành phần giao diện dùng lại nhiều nơi.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';
import ProductArt from './ProductArt.jsx';
import { ORDER_STATUS, PAYMENT_STATUS, RETURN_STATUS } from '../utils/format.js';

/** Gọi hàm async khi component hiện ra; trả { data, loading, error, reload } */
export function useAsync(fn, deps = [], refreshMs = 0) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const generation = useRef(0);
  const pending = useRef(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback((background = false) => {
    if (background && pending.current) return;
    const request = ++generation.current;
    pending.current = true;
    if (!background) setState((s) => ({ ...s, loading: true, error: null }));
    // StrictMode cleans up the first mount before this microtask runs.
    return Promise.resolve().then(() => request === generation.current ? fn() : undefined).then(
      (data) => { if (request === generation.current) setState({ data, loading: false, error: null }); },
      (error) => { if (request === generation.current && !background) setState({ data: null, loading: false, error }); },
    ).finally(() => { if (request === generation.current) pending.current = false; });
  }, deps);
  useEffect(() => {
    run();
    return () => { generation.current += 1; };
  }, [run]);
  useEffect(() => {
    if (!refreshMs) return;
    const refresh = () => { if (document.visibilityState === 'visible') run(true); };
    const interval = window.setInterval(refresh, refreshMs);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [run, refreshMs]);
  return { ...state, reload: useCallback(() => run(), [run]), refresh: useCallback(() => run(true), [run]) };
}

export function Spinner() { return <div className="spinner" />; }

export function ErrorBox({ error }) {
  if (!error) return null;
  return <div className="alert alert-danger"><Icon name="alert" size={18} /> {error.message || String(error)}</div>;
}

export function Empty({ icon = 'box', title, children }) {
  return (
    <div className="empty">
      <Icon name={icon} size={44} stroke={1.4} />
      <h3>{title}</h3>
      {children && <div className="muted">{children}</div>}
    </div>
  );
}

export function Badge({ tone = 'neutral', children, plain }) {
  return <span className={`badge badge-${tone}${plain ? ' plain' : ''}`}>{children}</span>;
}
export const OrderStatusBadge = ({ s }) => <Badge tone={ORDER_STATUS[s]?.tone}>{ORDER_STATUS[s]?.label || s}</Badge>;
export const PaymentBadge = ({ s }) => <Badge tone={PAYMENT_STATUS[s]?.tone}>{PAYMENT_STATUS[s]?.label || s}</Badge>;
export const ReturnBadge = ({ s }) => <Badge tone={RETURN_STATUS[s]?.tone}>{RETURN_STATUS[s]?.label || s}</Badge>;

export function Modal({ title, onClose, children, footer, size }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${size || ''}`}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Đóng"><Icon name="x" /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

/** Hộp nhập lý do (hủy đơn, từ chối, khóa tài khoản…) */
export function ReasonModal({ title, label = 'Lý do', placeholder, confirmText = 'Xác nhận', danger, suggestions = [], onSubmit, onClose, children }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function submit() {
    if (!reason.trim()) { setErr('Vui lòng nhập ' + label.toLowerCase()); return; }
    setBusy(true);
    try { await onSubmit(reason.trim()); onClose(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <Modal title={title} onClose={onClose} footer={<>
      <button className="btn btn-outline" onClick={onClose}>Đóng</button>
      <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={submit}>{busy ? 'Đang xử lý…' : confirmText}</button>
    </>}>
      {children}
      <div className="field">
        <label className="label">{label}<span className="req">*</span></label>
        {suggestions.length > 0 && (
          <div className="chips mb-8">
            {suggestions.map((s) => <button key={s} type="button" className={`chip ${reason === s ? 'active' : ''}`} onClick={() => setReason(s)}>{s}</button>)}
          </div>
        )}
        <textarea className="textarea" value={reason} placeholder={placeholder} onChange={(e) => { setReason(e.target.value); setErr(''); }} />
        {err && <span className="field-error">{err}</span>}
      </div>
    </Modal>
  );
}

export function ConfirmModal({ title, message, confirmText = 'Xác nhận', danger, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <Modal title={title} onClose={onClose} footer={<>
      <button className="btn btn-outline" onClick={onClose}>Hủy</button>
      <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={async () => {
        setBusy(true);
        try { await onConfirm(); onClose(); } catch (e) { setErr(e.message); setBusy(false); }
      }}>{busy ? 'Đang xử lý…' : confirmText}</button>
    </>}>
      <div>{message}</div>
      {err && <div className="alert alert-danger mt-16">{err}</div>}
    </Modal>
  );
}

export function QtyInput({ value, min = 1, max = 99, onChange, disabled }) {
  return (
    <div className="qty">
      <button type="button" disabled={disabled || value <= min} onClick={() => onChange(value - 1)} aria-label="Giảm"><Icon name="minus" size={16} /></button>
      <input aria-label="Số lượng" inputMode="numeric" value={value} disabled={disabled} onChange={(e) => {
        const n = parseInt(e.target.value, 10);
        if (!Number.isNaN(n)) onChange(Math.max(min, Math.min(max, n)));
      }} />
      <button type="button" disabled={disabled || value >= max} onClick={() => onChange(value + 1)} aria-label="Tăng"><Icon name="plus" size={16} /></button>
    </div>
  );
}

export function Field({ label, required, hint, error, children, className }) {
  return (
    <div className={`field ${className || ''}`}>
      {label && <label className="label">{label}{required && <span className="req">*</span>}</label>}
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function ProductImage({ product, color, index = 0, priority = false, transparentArt = false }) {
  const [failedImage, setFailedImage] = useState(null);
  const image = (product?.images ?? product?.imageUrls)?.[index];
  const src = (typeof image === 'string' ? image : image?.imageUrl ?? image?.url)
    || (index === 0 ? product?.imageUrl : null);
  if (src && src !== failedImage) {
    return <img className="product-photo" src={src} alt={product?.displayName || product?.productName || 'Ảnh sản phẩm'}
      loading={priority ? 'eager' : 'lazy'} decoding="async" onError={() => setFailedImage(src)} />;
  }
  const c = color || product?.colors?.[0]?.colorId;
  return <ProductArt categoryName={product?.categoryName || product?.category?.categoryName} color={c} index={index} transparent={transparentArt} />;
}

/** Phân trang phía client */
export function usePaged(list, size = 10, resetKey) {
  const [page, setPage] = useState(1);
  const total = list ? Math.max(1, Math.ceil(list.length / size)) : 1;
  useEffect(() => { setPage(1); }, [list?.length, resetKey]);
  const items = list ? list.slice((page - 1) * size, page * size) : [];
  return { items, page, total, setPage, count: list?.length || 0, size };
}
export function Pager({ p }) {
  if (p.count <= p.size) return null;
  return (
    <div className="pager">
      <span className="muted">{(p.page - 1) * p.size + 1}–{Math.min(p.page * p.size, p.count)} / {p.count}</span>
      <button className="btn btn-outline btn-sm" disabled={p.page === 1} onClick={() => p.setPage(p.page - 1)}><Icon name="chevronLeft" size={16} /></button>
      <span className="bold">{p.page}/{p.total}</span>
      <button className="btn btn-outline btn-sm" disabled={p.page === p.total} onClick={() => p.setPage(p.page + 1)}><Icon name="chevronRight" size={16} /></button>
    </div>
  );
}

/** Mã QR minh họa (giả lập). Backend thật trả link ảnh VietQR. */
export function MockQR({ text, size = 232 }) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const n = 29, cell = size / n, cells = [];
  const rnd = () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296);
  const finder = (x, y) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!finder(x, y) && rnd() > 0.52) cells.push([x, y]);
  const F = ({ x, y }) => (<g>
    <rect x={x * cell} y={y * cell} width={7 * cell} height={7 * cell} fill="#0b1726" />
    <rect x={(x + 1) * cell} y={(y + 1) * cell} width={5 * cell} height={5 * cell} fill="#fff" />
    <rect x={(x + 2) * cell} y={(y + 2) * cell} width={3 * cell} height={3 * cell} fill="#0b1726" />
  </g>);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <rect width={size} height={size} fill="#fff" />
      {cells.map(([x, y]) => <rect key={`${x}-${y}`} x={x * cell} y={y * cell} width={cell + .3} height={cell + .3} fill="#0b1726" />)}
      <F x={0} y={0} /><F x={n - 7} y={0} /><F x={0} y={n - 7} />
    </svg>
  );
}

export function copyText(text, toast) {
  navigator.clipboard?.writeText(text).then(() => toast?.success('Đã sao chép ' + text)).catch(() => {});
}
