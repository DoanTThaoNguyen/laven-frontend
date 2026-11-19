import { Link, navigate, useLocation } from '../router.jsx';
import { Icon } from '../components/Icon.jsx';
import { useAuth, useToast } from '../store/hooks.js';
import { ROLE, initials } from '../utils/format.js';
import { MockRibbon } from './ShopLayout.jsx';

const MENU = [
  { grp: 'Tổng quan' },
  { to: '/admin', icon: 'dashboard', label: 'Dashboard', exact: true },
  { to: '/admin/statistics', icon: 'chart', label: 'Thống kê' },
  { grp: 'Bán hàng' },
  { to: '/admin/orders', icon: 'receipt', label: 'Đơn hàng' },
  { to: '/admin/returns', icon: 'undo', label: 'Trả hàng / Giao thất bại' },
  { to: '/admin/chat', icon: 'chat', label: 'Chat với khách' },
  { to: '/admin/customers', icon: 'users', label: 'Khách hàng' },
  { grp: 'Sản phẩm' },
  { to: '/admin/products', icon: 'box', label: 'Sản phẩm' },
  { to: '/admin/inventory', icon: 'layers', label: 'Biến thể & tồn kho' },
  { to: '/admin/categories', icon: 'grid', label: 'Loại sản phẩm' },
  { to: '/admin/ship-costs', icon: 'truck', label: 'Phí vận chuyển' },
  { to: '/admin/promotions', icon: 'tag', label: 'Khuyến mãi' },
  { grp: 'Quản trị', admin: true },
  { to: '/admin/staffs', icon: 'briefcase', label: 'Nhân viên', admin: true },
  { to: '/admin/compensation', icon: 'gift', label: 'KM bồi thường', admin: true },
];

export default function AdminLayout({ title, actions, children }) {
  const { path } = useLocation();
  const { user, isAdmin, logout } = useAuth();
  const toast = useToast();
  const active = (m) => (m.exact ? path === m.to : path === m.to || path.startsWith(m.to + '/'));
  return (
    <div className="admin">
      <aside className="admin-side">
        <Link to="/admin" className="logo">LAVEN<span style={{ color: 'var(--accent)' }}>.</span><small>ADMIN</small></Link>
        {MENU.filter((m) => !m.admin || isAdmin).map((m, i) =>
          m.grp ? <div key={i} className="grp">{m.grp}</div> : (
            <Link key={m.to} to={m.to} className={active(m) ? 'active' : ''}><Icon name={m.icon} size={18} /> {m.label}</Link>
          ))}
        <div className="grp">Khác</div>
        <Link to="/"><Icon name="home" size={18} /> Xem cửa hàng</Link>
        <MockRibbon />
      </aside>
      <div className="admin-main">
        <div className="admin-top">
          <h2 className="mb-0 flex-1" style={{ fontSize: 19 }}>{title}</h2>
          {actions}
          <div className="divider-v" />
          <Link to="/account/profile" className="row" style={{ gap: 10 }}>
            <span className="avatar">{initials(user?.fullName)}</span>
            <span className="stack-sm" style={{ gap: 0 }}>
              <b className="small">{user?.fullName}</b>
              <span className="xs muted">{ROLE[user?.role]}</span>
            </span>
          </Link>
          <button className="btn btn-ghost btn-icon" title="Đăng xuất" onClick={async () => { await logout(); toast.info('Đã đăng xuất'); navigate('/login'); }}>
            <Icon name="logout" size={18} />
          </button>
        </div>
        <div className="admin-content">{children}</div>
      </div>
    </div>
  );
}
