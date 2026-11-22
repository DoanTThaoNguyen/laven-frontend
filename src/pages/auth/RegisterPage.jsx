// [TV2] UC04 – Đăng ký tài khoản khách hàng (email @gmail.com, xác thực qua link email hạn 30 phút).
import { useState } from 'react';
import { Link } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import { Field } from '../../components/ui.jsx';
import { AuthShell } from './LoginPage.jsx';
import { register } from '../../services/authService.js';

export default function RegisterPage() {
  const [f, setF] = useState({ fullName: '', email: '', phone: '', password: '', confirm: '', dateOfBirth: '', gender: '' });
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState('');
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setErrors({ ...errors, [k]: '' }); };

  function validate() {
    const e = {};
    if (!f.fullName.trim()) e.fullName = 'Vui lòng nhập họ tên';
    if (!/^[A-Za-z0-9._%+-]+@gmail\.com$/.test(f.email)) e.email = 'Email phải có đuôi @gmail.com';
    if (!/^0\d{9}$/.test(f.phone)) e.phone = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0';
    if (f.password.length < 8) e.password = 'Mật khẩu tối thiểu 8 ký tự';
    if (f.confirm !== f.password) e.confirm = 'Mật khẩu nhập lại không khớp';
    setErrors(e);
    return !Object.keys(e).length;
  }

  async function submit(ev) {
    ev.preventDefault();
    if (!validate()) return;
    setBusy(true); setServerError('');
    // RegisterRequest: email, phone, password, fullName, dateOfBirth ("yyyy-MM-dd" hoặc null), gender
    const body = { email: f.email.trim(), phone: f.phone || null, password: f.password, fullName: f.fullName, dateOfBirth: f.dateOfBirth || null, gender: f.gender || null };
    try { const r = await register(body); setDone(r.message); } catch (e) { setServerError(e.message); } finally { setBusy(false); }
  }

  if (done) {
    return (
      <AuthShell title="Kiểm tra email" subtitle="Còn một bước nữa thôi">
        <div className="alert alert-success mb-16"><Icon name="mail" size={18} /> {done}</div>
        <p className="muted">Chúng tôi đã gửi link xác thực đến <b>{f.email}</b>. Link có hiệu lực trong 30 phút. Không thấy email? Hãy kiểm tra mục Spam.</p>
        <Link to="/login" className="btn btn-primary btn-block mt-16">Đến trang đăng nhập</Link>
        <p className="xs muted mt-16">Giai đoạn giao diện: tài khoản được tạo luôn để bạn thử đăng nhập.</p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Tạo tài khoản" subtitle="Lưu giỏ hàng, theo dõi đơn và nhận ưu đãi riêng">
      <form className="form-grid" onSubmit={submit}>
        <Field label="Họ tên" required error={errors.fullName} className="full"><input className="input" value={f.fullName} onChange={set('fullName')} /></Field>
        <Field label="Email" required error={errors.email} className="full"><input className="input" placeholder="ten@gmail.com" value={f.email} onChange={set('email')} /></Field>
        <Field label="Số điện thoại" required error={errors.phone}><input className="input" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Ngày sinh"><input className="input" type="date" value={f.dateOfBirth} onChange={set('dateOfBirth')} /></Field>
        <Field label="Mật khẩu" required error={errors.password}><input className="input" type="password" value={f.password} onChange={set('password')} /></Field>
        <Field label="Nhập lại mật khẩu" required error={errors.confirm}><input className="input" type="password" value={f.confirm} onChange={set('confirm')} /></Field>
        <Field label="Giới tính" className="full">
          <div className="row">{['Nam', 'Nữ', 'Khác'].map((g) => <label key={g} className="checkbox"><input type="radio" checked={f.gender === g} onChange={() => setF({ ...f, gender: g })} /> {g}</label>)}</div>
        </Field>
        {serverError && <div className="alert alert-danger full"><Icon name="alert" size={18} /> {serverError}</div>}
        <button className="btn btn-primary btn-lg full" disabled={busy}>{busy ? 'Đang gửi…' : 'Đăng ký'}</button>
        <div className="center small muted full">Đã có tài khoản? <Link to="/login" className="link">Đăng nhập</Link></div>
      </form>
    </AuthShell>
  );
}
