// [TV2] UC30 – Quản lý khách hàng: xem, khóa (ghi lý do), mở khóa. Dữ liệu = UserResponse của backend.
import { useState } from 'react';
import { Link, navigate, buildQuery } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Empty, ErrorBox, Badge, usePaged, Pager, ReasonModal, ConfirmModal } from '../../components/ui.jsx';
import { listCustomers, getCustomer, lockUser, unlockUser } from '../../services/customerAdminService.js';
import { useToast } from '../../store/hooks.js';
import { fmtDate, initials } from '../../utils/format.js';

const CUSTOMER_REFRESH_MS = 15_000;

export const StatusOf = ({ u }) => (!u.status ? <Badge tone="danger">Đã khóa</Badge> : u.pendingLock ? <Badge tone="warning">Chờ khóa</Badge> : <Badge tone="success">Hoạt động</Badge>);

function normalizeSearch(value = '') {
  return value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim();
}

export function CustomersPage({ query }) {
  const [keyword, setKeyword] = useState(query.keyword || '');
  const { data: customers, loading, error, reload } = useAsync(listCustomers, [], CUSTOMER_REFRESH_MS);
  const term = normalizeSearch(keyword);
  const digits = /^[\d\s()+.-]+$/.test(term) ? term.replace(/\D/g, '') : '';
  const status = query.status;
  const data = (customers ?? []).filter((u) => {
    const statusMatches = status === 'active' ? u.status && !u.pendingLock
      : status === 'pending' ? u.status && u.pendingLock
        : status === 'locked' ? !u.status : true;
    return statusMatches && (!term
      || [u.fullName, u.email, u.phone].some((value) => normalizeSearch(value ?? '').includes(term))
      || (digits && (u.phone ?? '').replace(/\D/g, '').includes(digits)));
  });
  const paged = usePaged(data, 12, `${term}:${status ?? ''}`);
  return (
    <AdminLayout title="Khách hàng">
      <div className="card">
        <div className="toolbar">
          <input type="search" className="input" style={{ width: 'min(280px, 100%)' }} aria-label="Tìm khách hàng"
            placeholder="Tên, email hoặc số điện thoại" value={keyword} onChange={(event) => setKeyword(event.target.value)} />
          <select className="select" aria-label="Trạng thái khách hàng" value={status || ''}
            onChange={(event) => navigate('/admin/customers' + buildQuery({ keyword: keyword.trim(), status: event.target.value }))}>
            <option value="">Mọi trạng thái</option><option value="active">Hoạt động</option><option value="pending">Chờ khóa</option><option value="locked">Đã khóa</option>
          </select>
          <span className="muted small" style={{ marginLeft: 'auto' }} role="status">{loading ? 'Đang tải khách hàng…' : `${data.length} khách hàng`}</span>
        </div>
        {loading ? <Spinner /> : error ? <div className="card-body"><ErrorBox error={error} />
          <button type="button" className="btn btn-outline btn-sm" onClick={reload}>Thử lại</button>
        </div> : !data.length ? <Empty icon="users" title={term ? 'Không tìm thấy khách hàng phù hợp' : 'Không có khách hàng'} /> : (
          <>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Khách hàng</th><th>Liên hệ</th><th>Địa chỉ</th><th>Trạng thái</th></tr></thead>
              <tbody>
                {paged.items.map((u) => (
                  <tr key={u.userId} className="clickable" onClick={() => navigate(`/admin/customers/${u.userId}`)}>
                    <td><div className="row"><span className="avatar accent">{initials(u.fullName)}</span>
                      <Link to={`/admin/customers/${encodeURIComponent(u.userId)}`} className="bold small" onClick={(event) => event.stopPropagation()}>{u.fullName}</Link>
                    </div></td>
                    <td className="small">{u.email}<div className="xs muted">{u.phone}</div></td>
                    <td className="small">{[u.ward, u.city].filter(Boolean).join(', ') || '—'}</td>
                    <td><StatusOf u={u} /></td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            <Pager p={paged} />
          </>
        )}
      </div>
    </AdminLayout>
  );
}

export function CustomerDetailPage({ params }) {
  const { data: u, loading, error, reload } = useAsync(() => getCustomer(params.id), [params.id], CUSTOMER_REFRESH_MS);
  const toast = useToast();
  const [modal, setModal] = useState(null);
  if (loading) return <AdminLayout title="Khách hàng"><Spinner /></AdminLayout>;
  if (error || !u) return <AdminLayout title="Khách hàng"><Empty icon="users" title={error?.message || 'Không tìm thấy khách hàng'} /></AdminLayout>;
  return (
    <AdminLayout title={u.fullName} actions={<Link to="/admin/customers" className="btn btn-outline btn-sm"><Icon name="chevronLeft" size={16} /> Danh sách</Link>}>
      <div style={{ maxWidth: 680 }}>
        <div className="card">
          <div className="card-body center stack" style={{ alignItems: 'center' }}>
            <span className="avatar accent" style={{ width: 72, height: 72, fontSize: 24 }}>{initials(u.fullName)}</span>
            <div><h3 className="mb-0">{u.fullName}</h3><div className="small muted">{u.email}</div></div>
            <StatusOf u={u} />
          </div>
          <div className="card-body" style={{ borderTop: '1px solid var(--border)' }}>
            <dl className="kv" style={{ gridTemplateColumns: '110px 1fr' }}>
              <dt>Họ và tên</dt><dd>{u.fullName || '—'}</dd>
              <dt>Email</dt><dd>{u.email || '—'}</dd>
              <dt>Điện thoại</dt><dd>{u.phone || '—'}</dd>
              <dt>Ngày sinh</dt><dd>{fmtDate(u.dateOfBirth)}</dd>
              <dt>Giới tính</dt><dd>{u.gender || '—'}</dd>
              <dt>Số nhà, đường</dt><dd>{u.addressLine || '—'}</dd>
              <dt>Phường / xã</dt><dd>{u.ward || '—'}</dd>
              <dt>Tỉnh / thành</dt><dd>{u.city || '—'}</dd>
              <dt>Vai trò</dt><dd>Khách hàng</dd>
              {!u.status && <><dt>Ngày khóa</dt><dd>{fmtDate(u.lockedDate)}</dd><dt>Lý do khóa</dt><dd>{u.lockedReason || '—'}</dd></>}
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
