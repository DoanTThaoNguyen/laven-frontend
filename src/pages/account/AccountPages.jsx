// [TV2] UC15 – Cập nhật thông tin cá nhân; UC16 – Đổi mật khẩu; UC14 – Mã khuyến mãi của tôi.
import { useEffect, useState } from 'react';
import { navigate } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Field, Empty, copyText } from '../../components/ui.jsx';
import AccountShell from './AccountShell.jsx';
import { getMe, updateMe, changePassword } from '../../services/authService.js';
import { getShipCosts } from '../../services/productService.js';
import { getMyPromotions } from '../../services/promotionService.js';
import { useAuth, useToast } from '../../store/hooks.js';
import { fmtDate, money, ROLE, APPLY_TYPE } from '../../utils/format.js';

export function ProfilePage({ inAdmin }) {
  const me = useAsync(() => getMe(), []);
  const ships = useAsync(() => getShipCosts(), []);
  const { setUser } = useAuth();
  const toast = useToast();
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (me.data) setF({ ...me.data }); }, [me.data]);
  if (!f) return <AccountShell inAdmin={inAdmin}><Spinner /></AccountShell>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      // UpdateProfileRequest: chỉ gửi các trường được sửa (không gửi email, role, status)
      const { phone, fullName, addressLine, ward, city, dateOfBirth, gender } = f;
      const u = await updateMe({ phone, fullName, addressLine, ward, city, dateOfBirth: dateOfBirth || null, gender: gender || null });
      setUser(u); // cập nhật Redux + phiên đã lưu
      toast.success('Đã cập nhật thông tin');
    } catch (x) { toast.error(x.message); } finally { setBusy(false); }
  }

  return (
    <AccountShell inAdmin={inAdmin}>
      {!inAdmin && <><h1 className="page-title">Thông tin tài khoản</h1><p className="page-sub">Địa chỉ ở đây sẽ được điền sẵn khi bạn đặt hàng.</p></>}
      <form className="card" onSubmit={save}>
        <div className="card-body form-grid">
          <Field label="Email" hint="Email dùng để đăng nhập, không thể thay đổi"><input className="input" value={f.email} disabled /></Field>
          <Field label="Vai trò"><input className="input" value={ROLE[f.role]} disabled /></Field>
          <Field label="Họ tên" required><input className="input" value={f.fullName || ''} onChange={set('fullName')} /></Field>
          <Field label="Số điện thoại"><input className="input" value={f.phone || ''} onChange={set('phone')} /></Field>
          <Field label="Ngày sinh"><input className="input" type="date" value={f.dateOfBirth || ''} onChange={set('dateOfBirth')} /></Field>
          <Field label="Giới tính">
            <select className="select" value={f.gender || ''} onChange={set('gender')}><option value="">—</option><option>Nam</option><option>Nữ</option><option>Khác</option></select>
          </Field>
          <Field label="Số nhà, tên đường" className="full"><input className="input" value={f.addressLine || ''} onChange={set('addressLine')} /></Field>
          <Field label="Phường/Xã"><input className="input" value={f.ward || ''} onChange={set('ward')} /></Field>
          <Field label="Tỉnh/Thành phố">
            <select className="select" value={f.city || ''} onChange={set('city')}>
              <option value="">—</option>{ships.data?.map((s) => <option key={s.shipCostId}>{s.city}</option>)}
            </select>
          </Field>
          {f.hireDate && <Field label="Ngày vào làm"><input className="input" value={fmtDate(f.hireDate)} disabled /></Field>}
        </div>
        <div className="card-footer row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
        </div>
      </form>
    </AccountShell>
  );
}

export function ChangePasswordPage({ inAdmin }) {
  const { setUser } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [err, setErr] = useState('');
  async function submit(e) {
    e.preventDefault(); setErr('');
    if (f.newPassword !== f.confirm) { setErr('Mật khẩu nhập lại không khớp'); return; }
    try {
      const r = await changePassword({ currentPassword: f.currentPassword, newPassword: f.newPassword }); // ChangePasswordRequest
      toast.success(r.message);
      setUser(null);
      navigate('/login');
    } catch (x) { setErr(x.message); }
  }
  return (
    <AccountShell inAdmin={inAdmin}>
      {!inAdmin && <><h1 className="page-title">Đổi mật khẩu</h1><p className="page-sub">Sau khi đổi, mọi phiên đăng nhập cũ sẽ bị đăng xuất.</p></>}
      <form className="card" style={{ maxWidth: 520 }} onSubmit={submit}>
        <div className="card-body stack" style={{ gap: 16 }}>
          <Field label="Mật khẩu hiện tại" required><input className="input" type="password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} /></Field>
          <Field label="Mật khẩu mới" required hint="Tối thiểu 8 ký tự, khác mật khẩu hiện tại"><input className="input" type="password" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} /></Field>
          <Field label="Nhập lại mật khẩu mới" required><input className="input" type="password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></Field>
          {err && <div className="alert alert-danger"><Icon name="alert" size={18} /> {err}</div>}
        </div>
        <div className="card-footer row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-primary">Đổi mật khẩu</button></div>
      </form>
    </AccountShell>
  );
}

export function MyPromotionsPage() {
  const { data, loading } = useAsync(() => getMyPromotions(), []);
  const toast = useToast();
  return (
    <AccountShell>
      <h1 className="page-title">Mã khuyến mãi của tôi</h1>
      <p className="page-sub">Các mã bạn đang dùng được: mã công khai còn hạn và mã bồi thường dành riêng cho bạn. Mỗi mã chỉ dùng 1 lần; mã đã dùng sẽ không hiện ở đây.</p>
      {loading ? <Spinner /> : !data.length ? <div className="card"><Empty icon="gift" title="Chưa có mã khuyến mãi" /></div> : (
        <div className="grid-2">
          {[...data].sort((a, b) => Number(!!b.customerId) - Number(!!a.customerId) || String(a.endDate).localeCompare(String(b.endDate))).map((p) => {
            const isPrivate = !!p.customerId; // PromotionResponse.customerId khác null = mã riêng (bồi thường)
            return (
              <div key={p.promotionId} className="promo-card">
                <div className={`left ${isPrivate ? 'private' : ''}`}>
                  <b>{p.discountType === 'PERCENT' ? `${p.discountValue}%` : `${Math.round(p.discountValue / 1000)}K`}</b>
                  <span className="xs" style={{ opacity: .85 }}>{APPLY_TYPE[p.applyType]}</span>
                </div>
                <div className="right stack-sm">
                  <div className="row-between">
                    <span className="mono bold" style={{ fontSize: 15, letterSpacing: '.05em' }}>{p.code}</span>
                    {isPrivate && <span className="badge badge-accent plain">Dành riêng cho bạn</span>}
                  </div>
                  <div className="small">{p.name}</div>
                  <div className="xs muted">
                    {p.minOrderValue > 0 ? `Đơn từ ${money(p.minOrderValue)} · ` : ''}
                    {p.discountType === 'PERCENT' && p.maxDiscountValue > 0 ? `Tối đa ${money(p.maxDiscountValue)} · ` : ''}
                    HSD {fmtDate(p.endDate)}
                  </div>
                  <div className="row-between mt-8">
                    <span className="xs" style={{ color: 'var(--success)' }}>Có thể dùng</span>
                    <button className="btn btn-outline btn-sm" onClick={() => copyText(p.code, toast)}><Icon name="copy" size={14} /> Sao chép</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AccountShell>
  );
}
