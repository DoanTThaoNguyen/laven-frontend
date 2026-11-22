// [TV2] UC05 – Đăng nhập. Sai 5 lần liên tiếp thì backend tạm khóa 15 phút (hiển thị đúng message backend trả).
import { useEffect, useState } from 'react';
import { Link, navigate } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import { Field } from '../../components/ui.jsx';
import ProductArt from '../../components/ProductArt.jsx';
import { useAuth, useToast } from '../../store/hooks.js';
import { getDemoAccounts } from '../../services/authService.js';
import { USE_MOCK } from '../../api/http.js';
import { ROLE, initials } from '../../utils/format.js';

export function AuthShell({ title, subtitle, children }) {
  return (
    <div className="auth-wrap">
      <div className="auth-art">
        <div className="logo">LAVEN<span>.</span></div>
        <div>
          <h2>Mỗi chuyến đi đẹp hơn với hành lý vừa ý.</h2>
          <p style={{ color: 'var(--text-muted)', maxWidth: 400 }}>Theo dõi đơn hàng, lưu giỏ hàng trên mọi thiết bị và nhận mã ưu đãi dành riêng cho bạn.</p>
        </div>
        <div className="row" style={{ gap: 16 }}>
          {[['Vali', '#C8963E'], ['Túi xách', '#7A1F2B'], ['Balo', '#3D5A47']].map(([c, col], i) => (
            <div key={c} style={{ width: 120, height: 120, borderRadius: 16, overflow: 'hidden', border: '3px solid #fff', boxShadow: 'var(--shadow)' }}><ProductArt categoryName={c} color={col} index={i} /></div>
          ))}
        </div>
      </div>
      <div className="auth-form">
        <div className="auth-card">
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 800, letterSpacing: '-.02em' }}>{title}</h1>
          <p className="muted mb-24">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage({ query }) {
  const { login } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [demos, setDemos] = useState([]);
  useEffect(() => { if (USE_MOCK) getDemoAccounts().then(setDemos).catch(() => {}); }, []);

  async function doLogin(e, p) {
    setBusy(true); setError('');
    try {
      const u = await login(e, p);
      toast.success(`Xin chào, ${u.fullName}!`);
      const to = query.redirect ? decodeURIComponent(query.redirect) : u.role === 'CUSTOMER' ? '/' : '/admin';
      navigate(to);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <AuthShell title="Đăng nhập" subtitle="Chào mừng bạn quay lại LAVEN">
      <form className="stack" style={{ gap: 16 }} onSubmit={(ev) => { ev.preventDefault(); doLogin(email, password); }}>
        <Field label="Email" required><input className="input" type="email" placeholder="ten@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
        <Field label="Mật khẩu" required>
          <div style={{ position: 'relative' }}>
            <input className="input" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="button" className="btn btn-ghost btn-sm" style={{ position: 'absolute', right: 4, top: 5 }} onClick={() => setShow(!show)}><Icon name="eye" size={16} /></button>
          </div>
        </Field>
        <div className="row-between small">
          <span />
          <Link to="/forgot-password" className="link">Quên mật khẩu?</Link>
        </div>
        {error && <div className="alert alert-danger"><Icon name="alert" size={18} /> {error}</div>}
        <button className="btn btn-primary btn-lg" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
        <div className="center small muted">Chưa có tài khoản? <Link to="/register" className="link">Đăng ký ngay</Link></div>
      </form>

      {demos.length > 0 && <>
      <hr className="mt-24" />
      <div className="small bold mb-8">Tài khoản mẫu (chỉ ở giai đoạn giao diện)</div>
      <div className="demo-accounts">
        {demos.map((u) => (
          <button key={u.userId} className="demo-account" onClick={() => doLogin(u.email, 'demo')}>
            <span className={`avatar ${u.role === 'CUSTOMER' ? 'accent' : ''}`}>{initials(u.fullName)}</span>
            <span className="flex-1"><b className="small">{ROLE[u.role]}</b> – {u.fullName}<br /><span className="xs muted">{u.email}</span></span>
            <Icon name="chevronRight" size={16} />
          </button>
        ))}
      </div>
      </>}
    </AuthShell>
  );
}
