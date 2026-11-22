// [TV2] UC30 – Quản lý khách hàng: xem, khóa (ghi lý do), mở khóa; xem lịch sử đơn của khách.
import { useState } from 'react';
import { Link, navigate, buildQuery } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Empty, Badge, usePaged, Pager, ReasonModal, ConfirmModal, OrderStatusBadge, PaymentBadge } from '../../components/ui.jsx';
import { listCustomers, getCustomer, lockUser, unlockUser } from '../../services/customerAdminService.js';
import { useToast } from '../../store/hooks.js';
import { money, fmtDate, fmtDateTime, initials } from '../../utils/format.js';

export const StatusOf = ({ u }) => (!u.status ? <Badge tone="danger">Đã khóa</Badge> : u.pendingLock ? <Badge tone="warning">Chờ khóa</Badge> : <Badge tone="success">Hoạt động</Badge>);

export function CustomersPage({ query }) {
  const f = query;
  const set = (p) => navigate('/admin/customers' + buildQuery({ ...f, ...p }));
  const { data, loading } = useAsync(() => listCustomers(f), [JSON.stringify(f)]);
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
              <thead><tr><th>Khách hàng</th><th>Liên hệ</th><th className="right">Số đơn</th><th className="right">Giao thất bại</th><th className="right">Đã mua</th><th>Trạng thái</th></tr></thead>
              <tbody>
                {paged.items.map((u) => (
                  <tr key={u.userId} className="clickable" onClick={() => navigate(`/admin/customers/${u.userId}`)}>
                    <td><div className="row"><span className="avatar accent">{initials(u.fullName)}</span><div><div className="bold small">{u.fullName}</div><div className="xs muted mono">{u.userId}</div></div></div></td>
                    <td className="small">{u.email}<div className="xs muted">{u.phone}</div></td>
                    <td className="right">{u.orderCount}</td>
                    <td className="right"><span style={u.failedCount >= 3 ? { color: 'var(--danger)', fontWeight: 700 } : undefined}>{u.failedCount}/5</span></td>
                    <td className="right small">{money(u.spent)}</td>
                    <td><StatusOf u={u} /></td>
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
  const { data: u, loading, reload } = useAsync(() => getCustomer(params.id), [params.id]);
  const toast = useToast();
  const [modal, setModal] = useState(null);
  if (loading) return <AdminLayout title="Khách hàng"><Spinner /></AdminLayout>;
  return (
    <AdminLayout title={u.fullName} actions={<Link to="/admin/customers" className="btn btn-outline btn-sm"><Icon name="chevronLeft" size={16} /> Danh sách</Link>}>
      <div className="grid-2" style={{ gridTemplateColumns: '340px 1fr', alignItems: 'start' }}>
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
              <dt>Giao thất bại</dt><dd>{u.failedCount} / 5</dd>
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
        <div className="card">
          <div className="card-header"><h3>Lịch sử đơn hàng ({u.orders.length})</h3></div>
          {!u.orders.length ? <Empty icon="receipt" title="Chưa có đơn hàng" /> : (
            <table className="table">
              <thead><tr><th>Mã đơn</th><th>Ngày đặt</th><th className="right">Tổng</th><th>Thanh toán</th><th>Trạng thái</th></tr></thead>
              <tbody>
                {u.orders.map((o) => (
                  <tr key={o.orderId} className="clickable" onClick={() => navigate(`/admin/orders/${o.orderId}`)}>
                    <td className="mono small bold">{o.orderId}</td><td className="small">{fmtDateTime(o.createdAt)}</td>
                    <td className="right bold">{money(o.totalAmount)}</td><td><PaymentBadge s={o.paymentStatus} /></td><td><OrderStatusBadge s={o.orderStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      {modal === 'lock' && <ReasonModal title={`Khóa tài khoản ${u.fullName}`} label="Lý do khóa" danger confirmText="Khóa tài khoản"
        suggestions={['Nhiều lần đặt đơn không nhận hàng', 'Có hành vi gian lận khuyến mãi', 'Theo yêu cầu của khách']}
        onClose={() => setModal(null)} onSubmit={async (r) => { await lockUser(u.userId, r); toast.success('Đã khóa tài khoản'); reload(); }} />}
      {modal === 'unlock' && <ConfirmModal title="Mở khóa tài khoản" confirmText="Mở khóa" message={`Mở khóa cho ${u.fullName}? Lần giao thất bại tiếp theo sẽ lại kích hoạt kiểm tra tự động khóa.`}
        onClose={() => setModal(null)} onConfirm={async () => { await unlockUser(u.userId); toast.success('Đã mở khóa'); reload(); }} />}
    </AdminLayout>
  );
}
