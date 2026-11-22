// [TV2] UC06 – Quên mật khẩu / đặt lại mật khẩu, và trang kết quả xác thực email (link trong email trỏ về đây).
import { useEffect, useState } from 'react';
import { Link } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import { Field, Spinner } from '../../components/ui.jsx';
import { AuthShell } from './LoginPage.jsx';
import { forgotPassword, resetPassword, verifyEmail } from '../../services/authService.js';
import { USE_MOCK } from '../../api/http.js';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <AuthShell title="Quên mật khẩu" subtitle="Nhập email đã đăng ký, chúng tôi sẽ gửi link đặt lại mật khẩu">
      {msg ? (
        <>
          <div className="alert alert-success"><Icon name="mail" size={18} /> {msg}</div>
          {/* Chỉ có khi chạy dữ liệu mẫu. Backend thật gửi link http://localhost:5173/reset-password?token=... qua Gmail */}
          {USE_MOCK && <Link to="/reset-password?token=demo" className="link small mt-16" style={{ display: 'inline-block' }}>(Dữ liệu mẫu) Mở trang đặt lại mật khẩu →</Link>}
        </>
      ) : (
        <form className="stack" style={{ gap: 16 }} onSubmit={async (e) => {
          e.preventDefault(); setBusy(true); setErr('');
          try { setMsg((await forgotPassword(email)).message); } catch (x) { setErr(x.message); } finally { setBusy(false); }
        }}>
          <Field label="Email" required><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
          {err && <div className="alert alert-danger">{err}</div>}
          <button className="btn btn-primary btn-lg" disabled={busy}>Gửi link đặt lại</button>
        </form>
      )}
      <div className="center small mt-24"><Link to="/login" className="link">← Quay lại đăng nhập</Link></div>
    </AuthShell>
  );
}

export function ResetPasswordPage({ query }) {
  const [pw, setPw] = useState('');
  const [cf, setCf] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  return (
    <AuthShell title="Đặt lại mật khẩu" subtitle="Tạo mật khẩu mới cho tài khoản của bạn">
      {msg ? (
        <><div className="alert alert-success"><Icon name="check" size={18} /> {msg}</div><Link to="/login" className="btn btn-primary btn-block mt-16">Đăng nhập</Link></>
      ) : (
        <form className="stack" style={{ gap: 16 }} onSubmit={async (e) => {
          e.preventDefault(); setErr('');
          if (pw !== cf) { setErr('Mật khẩu nhập lại không khớp'); return; }
          if (!query.token) { setErr('Link đặt lại mật khẩu không hợp lệ hoặc đã hết hạn'); return; }
          try { setMsg((await resetPassword({ token: query.token, newPassword: pw })).message); } catch (x) { setErr(x.message); }
        }}>
          <Field label="Mật khẩu mới" required hint="Tối thiểu 8 ký tự"><input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          <Field label="Nhập lại mật khẩu" required><input className="input" type="password" value={cf} onChange={(e) => setCf(e.target.value)} /></Field>
          {err && <div className="alert alert-danger">{err}</div>}
          <button className="btn btn-primary btn-lg">Cập nhật mật khẩu</button>
        </form>
      )}
    </AuthShell>
  );
}

export function VerifyEmailPage({ query }) {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    verifyEmail(query.token).then((r) => setState({ ok: r.message })).catch((e) => setState({ err: e.message }));
  }, [query.token]);
  return (
    <AuthShell title="Xác thực email" subtitle="Kích hoạt tài khoản LAVEN">
      {state.loading && <Spinner />}
      {state.ok && <><div className="alert alert-success"><Icon name="check" size={18} /> {state.ok}</div><Link to="/login" className="btn btn-primary btn-block mt-16">Đăng nhập</Link></>}
      {state.err && <><div className="alert alert-danger"><Icon name="alert" size={18} /> {state.err}</div><Link to="/register" className="btn btn-outline btn-block mt-16">Đăng ký lại</Link></>}
    </AuthShell>
  );
}
