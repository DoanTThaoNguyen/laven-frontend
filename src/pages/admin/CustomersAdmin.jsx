// [TV2] UC30 – Quản lý khách hàng: xem, khóa (ghi lý do), mở khóa. Dữ liệu = UserResponse của backend.
// Cột "Chat": mở trang Chat với khách (/admin/chat?customer=) đúng khách đó; khách đã khóa thì nút bị vô hiệu.
import { useState } from 'react';
import { Link, navigate, buildQuery, useLocation } from '../../router.jsx';
import { adminReturnTo, adminReturnLabel } from '../../utils/adminNavigation.js';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Empty, Badge, usePaged, Pager, ReasonModal, ConfirmModal } from '../../components/ui.jsx';
import { listCustomers, getCustomer, lockUser, unlockUser } from '../../services/customerAdminService.js';
import { useToast } from '../../store/hooks.js';
import { fmtDate, initials } from '../../utils/format.js';

export const StatusOf = ({ u }) => (!u.status ? <Badge tone="danger">Đã khóa</Badge> : u.pendingLock ? <Badge tone="warning">Chờ khóa</Badge> : <Badge tone="success">Hoạt động</Badge>);

export function CustomersPage({ query }) {
  const f = query;
  const set = (p) => navigate('/admin/customers' + buildQuery({ ...f, ...p }));
  // Backend chỉ nhận ?keyword= ; lọc trạng thái làm trên giao diện
  const res = useAsync(() => listCustomers(f.keyword), [f.keyword]);
  const { loading } = res;
  const data = (res.data || []).filter((u) => (f.status === 'active' ? u.status && !u.pendingLock
    : f.status === 'pending' ? u.status && u.pendingLock
      : f.status === 'locked' ? !u.status : true));
  const paged = usePaged(data, 12);
  const [kw, setKw] = useState(f.keyword || '');
  return (
    <AdminLayout title="Khách hàng">
      <div className="card">
        <div className="toolbar">
          <form className="row" onSubmit={(e) => { e.preventDefault(); set({ keyword: kw }); }}><input className="input" style={{ width: 280 }} placeholder="Tên, email hoặc số điện thoại" value={kw} onChange={(e) => setKw(e.target.value)} /><button className="btn btn-outline btn-sm"><Icon name="search" size={16} /></button></form>
          <select className="select" value={f.status || ''} onChange={(e) => set({ status: e.target.value })}>
            <option value="">Mọi trạng thái</option><option value="active">Hoạt động</option><option value="pending">Chờ khóa</option><option value="locked">Đã khóa</option>
          </select>
          <span className="muted small" style={{ marginLeft: 'auto' }}>{data?.length ?? 0} khách hàng</span>
        </div>
        {loading ? <Spinner /> : !data.length ? <Empty icon="users" title="Không có khách hàng" /> : (
          <>
            <table className="table">
              <thead><tr><th>Khách hàng</th><th>Liên hệ</th><th>Địa chỉ</th><th>Trạng thái</th><th>Chat</th></tr></thead>
              <tbody>
                {paged.items.map((u) => (
                  <tr key={u.userId} className="clickable" onClick={() => navigate('/admin/customers/' + encodeURIComponent(u.userId) + buildQuery({ returnTo: '/admin/customers' + buildQuery(f) }))}>
                    <td><div className="row"><span className="avatar accent">{initials(u.fullName)}</span><div><div className="bold small">{u.fullName}</div><div className="xs muted mono">{u.userId}</div></div></div></td>
                    <td className="small">{u.email}<div className="xs muted">{u.phone}</div></td>
                    <td className="small">{[u.ward, u.city].filter(Boolean).join(', ') || '—'}</td>
                    <td><StatusOf u={u} /></td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {/* chặn ở ô: bấm nút (kể cả nút bị vô hiệu) không mở trang hồ sơ khách như khi bấm vào dòng */}
                      <button type="button" className="btn btn-outline btn-sm" disabled={!u.status}
                        title={u.status ? 'Mở hộp thoại chat với khách này' : 'Tài khoản đã khóa, không thể nhắn tin'}
                        onClick={() => { navigate('/admin/chat' + buildQuery({ customer: u.userId })); }}>
                        <Icon name="chat" size={16} /> Nhắn tin
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager p={paged} />
          </>
        )}
      </div>
    </AdminLayout>
  );
}

export function CustomerDetailPage({ params }) {
  const { query } = useLocation();
  const backTo = adminReturnTo(query.returnTo, '/admin/customers');
  const navigation = { backTo, backLabel: 'Quay lại ' + adminReturnLabel(backTo),
    breadcrumbs: [{ label: adminReturnLabel(backTo), to: backTo }, { label: 'Hồ sơ khách hàng' }] };
  const { data: u, loading, error, reload } = useAsync(() => getCustomer(params.id), [params.id]);
  const toast = useToast();
  const [modal, setModal] = useState(null);
  if (loading) return <AdminLayout title="Khách hàng" {...navigation}><Spinner /></AdminLayout>;
  if (error || !u) return <AdminLayout title="Khách hàng" {...navigation}><Empty icon="users" title={error?.message || 'Không tìm thấy khách hàng'} /></AdminLayout>;
  return (
    <AdminLayout title={u.fullName} {...navigation}>
      <div style={{ maxWidth: 420 }}>
        <div className="card">
          <div className="card-body center stack" style={{ alignItems: 'center' }}>
            <span className="avatar accent" style={{ width: 72, height: 72, fontSize: 24 }}>{initials(u.fullName)}</span>
            <div><h3 className="mb-0">{u.fullName}</h3><div className="small muted">{u.email}</div></div>
            <StatusOf u={u} />
          </div>
          <div className="card-body" style={{ borderTop: '1px solid var(--border)' }}>
            <dl className="kv" style={{ gridTemplateColumns: '110px 1fr' }}>
              <dt>Mã</dt><dd className="mono small">{u.userId}</dd>
              <dt>Điện thoại</dt><dd>{u.phone || '—'}</dd>
              <dt>Ngày sinh</dt><dd>{fmtDate(u.dateOfBirth)}</dd>
              <dt>Giới tính</dt><dd>{u.gender || '—'}</dd>
              <dt>Địa chỉ</dt><dd>{[u.addressLine, u.ward, u.city].filter(Boolean).join(', ') || '—'}</dd>
              {!u.status && <><dt>Ngày khóa</dt><dd>{fmtDate(u.lockedDate)}</dd><dt>Lý do</dt><dd>{u.lockedReason}</dd></>}
            </dl>
            {u.pendingLock && <div className="alert alert-warning small mt-16">Đã đạt 5 đơn giao thất bại nhưng còn đơn đang hoạt động. Khách không thể đặt đơn mới; hệ thống sẽ khóa khi các đơn kết thúc.</div>}
          </div>
          <div className="card-footer">
            {u.status
              ? <button className="btn btn-outline btn-block" style={{ color: 'var(--danger)' }} onClick={() => setModal('lock')}><Icon name="lock" size={16} /> Khóa tài khoản</button>
              : <button className="btn btn-success btn-block" onClick={() => setModal('unlock')}><Icon name="unlock" size={16} /> Mở khóa</button>}
          </div>
        </div>
      </div>
      {modal === 'lock' && <ReasonModal title={`Khóa tài khoản ${u.fullName}`} label="Lý do khóa" danger confirmText="Khóa tài khoản"
        suggestions={['Nhiều lần đặt đơn không nhận hàng', 'Có hành vi gian lận khuyến mãi', 'Theo yêu cầu của khách']}
        onClose={() => setModal(null)} onSubmit={async (r) => { await lockUser(u.userId, r); toast.success('Đã khóa tài khoản'); reload(); }} />}
      {modal === 'unlock' && <ConfirmModal title="Mở khóa tài khoản" confirmText="Mở khóa" message={`Mở khóa cho ${u.fullName}?`}
        onClose={() => setModal(null)} onConfirm={async () => { await unlockUser(u.userId); toast.success('Đã mở khóa'); reload(); }} />}
    </AdminLayout>
  );
}
