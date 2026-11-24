import { useEffect, useState } from 'react';
import { Link, navigate, useLocation } from '../router.jsx';
import { Icon } from '../components/Icon.jsx';
import { useAuth, useToast } from '../store/hooks.js';
import { ROLE, initials } from '../utils/format.js';
import { MockRibbon } from './ShopLayout.jsx';
import { useChatConnection } from '../store/useChatConnection.js';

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

export default function AdminLayout({ title, actions, children, chatUnread }) {
  const { path } = useLocation();
  const { user, isAdmin, isStaff, logout } = useAuth();
  const toast = useToast();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const { client } = useChatConnection(isStaff && chatUnread === undefined ? user : null);
  const [sidebarUnread, setSidebarUnread] = useState(0);
  useEffect(() => {
    setSidebarUnread(0);
    if (client) return client.subscribeConversations((conversations) => {
      setSidebarUnread(conversations.reduce((sum, { unread }) => sum + unread, 0));
    }, () => setSidebarUnread(0), { includeCustomers: false });
  }, [client]);
  const unread = chatUnread ?? sidebarUnread;
  const active = (m) => (m.exact ? path === m.to : path === m.to || path.startsWith(m.to + '/'));
  return (
    <div className="admin laven-admin">
      <button className="admin-nav-toggle btn btn-primary" aria-controls="admin-navigation" aria-expanded={navigationOpen} onClick={() => setNavigationOpen(!navigationOpen)}>
        <Icon name="grid" size={18} /> Menu quản trị
      </button>
      <aside id="admin-navigation" className="admin-side" data-open={navigationOpen} aria-label="Điều hướng quản trị">
        <Link to="/admin" className="logo" onClick={() => setNavigationOpen(false)}>LAVEN<span>.</span><small>QUẢN TRỊ</small></Link>
        {MENU.filter((m) => !m.admin || isAdmin).map((m, i) =>
          m.grp ? <div key={i} className="grp">{m.grp}</div> : (
            <Link key={m.to} to={m.to} className={active(m) ? 'active' : ''} aria-current={active(m) ? 'page' : undefined} onClick={() => setNavigationOpen(false)}>
              <Icon name={m.icon} size={18} /> {m.label}
              {m.to === '/admin/chat' && unread > 0 && <span className="admin-chat-unread" aria-label={`${unread} tin chưa đọc`}>{unread > 99 ? '99+' : unread}</span>}
            </Link>
          ))}
        <div className="grp">Khác</div>
        <Link to="/"><Icon name="home" size={18} /> Xem cửa hàng</Link>
        <MockRibbon />
      </aside>
      <div className="admin-main">
        <div className="admin-top">
          <Link to="/account/profile" className="row admin-identity" style={{ gap: 10 }}>
            <span className="avatar">{initials(user?.fullName)}</span>
            <span className="stack-sm" style={{ gap: 0 }}>
              <b className="small">{user?.fullName}</b>
              <span className="xs muted">{ROLE[user?.role]}</span>
            </span>
          </Link>
          <button className="btn btn-ghost btn-icon" aria-label="Đăng xuất" title="Đăng xuất" onClick={async () => { await logout(); toast.info('Đã đăng xuất'); navigate('/login'); }}>
            <Icon name="logout" size={18} />
          </button>
        </div>
        <main className="admin-content">
          <header className="admin-page-heading"><h1>{title}</h1>{actions && <div className="admin-page-actions">{actions}</div>}</header>
          {children}
        </main>
      </div>
    </div>
  );
}
