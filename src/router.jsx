// Router tối giản dựa trên hash (#/products/PRO...). Không cần thư viện ngoài.
// URL dạng:  http://localhost:5173/#/products?category=CAT001
import { useEffect, useState } from 'react';

function readHash() {
  const raw = window.location.hash.slice(1) || '/';
  const [path, query = ''] = raw.split('?');
  return { path: path || '/', query: Object.fromEntries(new URLSearchParams(query)) };
}

export function useLocation() {
  const [loc, setLoc] = useState(readHash);
  useEffect(() => {
    const onChange = () => { setLoc(readHash()); window.scrollTo(0, 0); };
    const onLocalChange = () => setLoc(readHash());
    window.addEventListener('hashchange', onChange);
    window.addEventListener('laven:locationchange', onLocalChange);
    return () => {
      window.removeEventListener('hashchange', onChange);
      window.removeEventListener('laven:locationchange', onLocalChange);
    };
  }, []);
  return loc;
}

export function navigate(to, { preserveScroll = false } = {}) {
  if (preserveScroll) {
    const hash = `#${to}`;
    if (window.location.hash === hash) return;
    window.history.pushState(null, '', hash);
    window.dispatchEvent(new Event('laven:locationchange'));
    return;
  }
  window.location.hash = to;
}

/** Ghép query object thành chuỗi, bỏ giá trị rỗng. */
export function buildQuery(obj) {
  const q = new URLSearchParams();
  Object.entries(obj).forEach(([k, v]) => { if (v !== '' && v != null) q.set(k, v); });
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** So khớp '/products/:id' với '/products/PRO123' → { id: 'PRO123' } hoặc null */
export function matchPath(pattern, path) {
  const p = pattern.split('/').filter(Boolean);
  const a = path.split('/').filter(Boolean);
  if (p.length !== a.length) return null;
  const params = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return params;
}

export function Link({ to, children, className, onClick, ...rest }) {
  return (
    <a href={`#${to}`} className={className} onClick={onClick} {...rest}>
      {children}
    </a>
  );
}
