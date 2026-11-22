// [TV2] UC32 – Quản lý tài khoản nhân viên; UC33 – Khuyến mãi bồi thường và mã mẫu KM00000000 (chỉ Admin).
import { useEffect, useState } from 'react';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Field, Modal, Badge, ReasonModal, usePaged, Pager } from '../../components/ui.jsx';
import { listStaffs, saveStaff, setStaffStatus, getCompensationTemplate, updateCompensationTemplate, listCompensationPromotions, updateCompensationPromotion } from '../../services/adminService.js';
import { useToast, useAuth } from '../../store/hooks.js';
import { fmtDate, ROLE, initials, money, discountText, todayStr } from '../../utils/format.js';

function StaffModal({ s, onClose, onSave }) {
  const [f, setF] = useState(s || { fullName: '', email: '', phone: '', password: '', dateOfBirth: '', gender: '', hireDate: todayStr(), addressLine: '', ward: '', city: '' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal size="lg" title={s ? 'Sửa thông tin nhân viên' : 'Tạo tài khoản nhân viên'} onClose={onClose} footer={<>
      <button className="btn btn-outline" onClick={onClose}>Hủy</button>
      <button className="btn btn-primary" onClick={async () => { try { await onSave(f); onClose(); } catch (e) { setErr(e.message); } }}>Lưu</button>
    </>}>
      <div className="form-grid">
        <Field label="Họ tên" required><input className="input" value={f.fullName} onChange={set('fullName')} /></Field>
        <Field label="Email" required hint={s ? 'Không đổi được email' : '@gmail.com, không cần xác thực'}><input className="input" value={f.email} onChange={set('email')} disabled={!!s} /></Field>
        <Field label="Số điện thoại"><input className="input" value={f.phone || ''} onChange={set('phone')} /></Field>
        <Field label="Ngày vào làm" required><input className="input" type="date" value={f.hireDate || ''} onChange={set('hireDate')} /></Field>
        <Field label="Ngày sinh"><input className="input" type="date" value={f.dateOfBirth || ''} onChange={set('dateOfBirth')} /></Field>
        <Field label="Giới tính"><select className="select" value={f.gender || ''} onChange={set('gender')}><option value="">—</option><option>Nam</option><option>Nữ</option><option>Khác</option></select></Field>
        {!s && <Field label="Mật khẩu ban đầu" required hint="Tối thiểu 8 ký tự" className="full"><input className="input" type="password" value={f.password} onChange={set('password')} /></Field>}
        <Field label="Số nhà, tên đường" className="full"><input className="input" value={f.addressLine || ''} onChange={set('addressLine')} /></Field>
        <Field label="Phường/Xã"><input className="input" value={f.ward || ''} onChange={set('ward')} /></Field>
        <Field label="Tỉnh/Thành phố"><input className="input" value={f.city || ''} onChange={set('city')} /></Field>
      </div>
      {err && <div className="alert alert-danger mt-16">{err}</div>}
    </Modal>
  );
}

export function StaffsPage() {
  const { data, loading, reload } = useAsync(() => listStaffs(), []);
  const { user } = useAuth();
  const toast = useToast();
  const [modal, setModal] = useState(null);
  return (
    <AdminLayout title="Nhân viên" actions={<button className="btn btn-primary btn-sm" onClick={() => setModal({ type: 'edit' })}><Icon name="plus" size={16} /> Thêm nhân viên</button>}>
      <div className="card">
        {loading ? <Spinner /> : (
          <table className="table">
            <thead><tr><th>Nhân viên</th><th>Vai trò</th><th>Điện thoại</th><th>Ngày vào làm</th><th>Trạng thái</th><th /></tr></thead>
            <tbody>
              {data.map((s) => (
                <tr key={s.userId}>
                  <td><div className="row"><span className="avatar">{initials(s.fullName)}</span><div><div className="bold small">{s.fullName}{s.userId === user.userId && ' (bạn)'}</div><div className="xs muted">{s.email}</div></div></div></td>
                  <td><Badge tone={s.role === 'ADMIN' ? 'accent' : 'info'} plain>{ROLE[s.role]}</Badge></td>
                  <td className="small">{s.phone || '—'}</td>
                  <td className="small">{fmtDate(s.hireDate)}</td>
                  <td>{s.status ? <Badge tone="success">Hoạt động</Badge> : <Badge tone="danger">Đã khóa</Badge>}{!s.status && <div className="xs muted">{s.lockedReason}</div>}</td>
                  <td className="right nowrap">
                    <button className="btn btn-ghost btn-sm" onClick={() => setModal({ type: 'edit', s })}><Icon name="edit" size={16} /></button>
                    {s.userId !== user.userId && (s.status
                      ? <button className="btn btn-ghost btn-sm" title="Khóa" onClick={() => setModal({ type: 'lock', s })}><Icon name="lock" size={16} /></button>
                      : <button className="btn btn-ghost btn-sm" title="Mở khóa" onClick={async () => { await setStaffStatus(s.userId, true); toast.success('Đã mở khóa'); reload(); }}><Icon name="unlock" size={16} /></button>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {modal?.type === 'edit' && <StaffModal s={modal.s} onClose={() => setModal(null)} onSave={async (f) => { await saveStaff({ ...f, userId: modal.s?.userId }); toast.success('Đã lưu nhân viên'); reload(); }} />}
      {modal?.type === 'lock' && <ReasonModal title={`Khóa tài khoản ${modal.s.fullName}`} label="Lý do khóa" danger confirmText="Khóa" suggestions={['Nghỉ việc']}
        onClose={() => setModal(null)} onSubmit={async (r) => { await setStaffStatus(modal.s.userId, false, r); toast.success('Đã khóa tài khoản'); reload(); }} />}
    </AdminLayout>
  );
}

export function CompensationPage() {
  const tpl = useAsync(() => getCompensationTemplate(), []);
  const list = useAsync(() => listCompensationPromotions(), []);
  const toast = useToast();
  const [t, setT] = useState(null);
  const [edit, setEdit] = useState(null);
  const paged = usePaged(list.data, 10);
  useEffect(() => { if (tpl.data) setT(tpl.data); }, [tpl.data]);
  const example = 2000000;
  const ex = t && (t.discountType === 'PERCENT'
    ? `Giảm ${t.discountValue}% đơn mới, tối đa ${money(Math.ceil((example * t.maxDiscountValue) / 100 / 1000) * 1000)}`
    : `Giảm ${money(Math.ceil((example * t.discountValue) / 100 / 1000) * 1000)}`);

  return (
    <AdminLayout title="Khuyến mãi bồi thường">
      <div className="grid-2" style={{ gridTemplateColumns: '400px 1fr', alignItems: 'start' }}>
        <div className="card">
          <div className="card-header"><h3>Mã mẫu <span className="mono">KM00000000</span></h3><Badge tone="neutral" plain>Luôn tắt</Badge></div>
          {!t ? <Spinner /> : (
            <div className="card-body stack" style={{ gap: 14 }}>
              <div className="alert alert-info small"><Icon name="info" size={16} /> Khi nhân viên hủy đơn, hệ thống tạo mã ORDER riêng cho khách theo mẫu này: hiệu lực 1 tháng, dùng 1 lần. Giá trị tính bằng % tổng tiền đơn bị hủy.</div>
              <Field label="Kiểu giảm">
                <select className="select" value={t.discountType} onChange={(e) => setT({ ...t, discountType: e.target.value })}>
                  <option value="FIXED_AMOUNT">Số tiền = % giá trị đơn bị hủy</option><option value="PERCENT">Phần trăm trên đơn mới</option>
                </select>
              </Field>
              <Field label={t.discountType === 'PERCENT' ? 'Phần trăm giảm trên đơn mới (%)' : 'Giá trị = % tổng tiền đơn bị hủy'}><input className="input" type="number" value={t.discountValue} onChange={(e) => setT({ ...t, discountValue: e.target.value })} /></Field>
              <Field label="Giảm tối đa = % tổng tiền đơn bị hủy"><input className="input" type="number" value={t.maxDiscountValue} onChange={(e) => setT({ ...t, maxDiscountValue: e.target.value })} /></Field>
              <div className="small" style={{ padding: 12, background: 'var(--accent-soft)', borderRadius: 8 }}>Ví dụ đơn bị hủy {money(example)} → khách nhận: <b>{ex}</b></div>
            </div>
          )}
          <div className="card-footer row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn btn-primary" onClick={async () => { try { await updateCompensationTemplate(t); toast.success('Đã cập nhật mã mẫu. Mã đã cấp giữ nguyên giá trị.'); } catch (e) { toast.error(e.message); } }}>Lưu mã mẫu</button>
          </div>
        </div>
        <div className="card">
          <div className="card-header"><h3>Mã bồi thường đã cấp</h3><span className="muted small">{list.data?.length ?? 0} mã</span></div>
          {list.loading ? <Spinner /> : (
            <>
              <table className="table">
                <thead><tr><th>Mã</th><th>Mã khách hàng</th><th>Mức giảm</th><th>Hạn dùng</th><th>Trạng thái</th><th /></tr></thead>
                <tbody>
                  {paged.items.map((p) => (
                    <tr key={p.promotionId}>
                      <td className="mono bold">{p.code}</td>
                      <td className="mono small">{p.customerId}</td>
                      <td className="small">{discountText(p)}</td>
                      <td className="small nowrap">{fmtDate(p.endDate)}</td>
                      <td>{!p.status ? <Badge tone="neutral">Tắt / đã dùng hết lượt</Badge> : p.endDate < todayStr() ? <Badge tone="neutral">Hết hạn</Badge> : <Badge tone="success">Còn hiệu lực</Badge>}</td>
                      <td><button className="btn btn-ghost btn-sm" onClick={() => setEdit({ ...p })}><Icon name="edit" size={16} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pager p={paged} />
            </>
          )}
        </div>
      </div>
      {edit && (
        <Modal title={`Sửa mã ${edit.code}`} onClose={() => setEdit(null)} footer={<>
          <button className="btn btn-outline" onClick={() => setEdit(null)}>Hủy</button>
          <button className="btn btn-primary" onClick={async () => { try { await updateCompensationPromotion(edit); toast.success('Đã lưu'); setEdit(null); list.reload(); } catch (e) { toast.error(e.message); } }}>Lưu</button>
        </>}>
          <div className="form-grid">
            <Field label={edit.discountType === 'PERCENT' ? 'Phần trăm' : 'Số tiền giảm'}><input className="input" type="number" value={edit.discountValue} onChange={(e) => setEdit({ ...edit, discountValue: e.target.value })} /></Field>
            <Field label="Giảm tối đa"><input className="input" type="number" value={edit.maxDiscountValue} onChange={(e) => setEdit({ ...edit, maxDiscountValue: e.target.value })} /></Field>
            <Field label="Bắt đầu"><input className="input" type="date" value={edit.startDate} onChange={(e) => setEdit({ ...edit, startDate: e.target.value })} /></Field>
            <Field label="Kết thúc"><input className="input" type="date" value={edit.endDate} onChange={(e) => setEdit({ ...edit, endDate: e.target.value })} /></Field>
            <label className="checkbox full"><input type="checkbox" checked={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.checked })} /> Còn hiệu lực</label>
          </div>
        </Modal>
      )}
    </AdminLayout>
  );
}
