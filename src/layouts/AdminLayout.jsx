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
  { to: '/admin/categories', icon: 'grid', label: 'Loại sản phẩm' },
  { to: '/admin/ship-costs', icon: 'truck', label: 'Phí vận chuyển' },
  { to: '/admin/promotions', icon: 'tag', label: 'Khuyến mãi' },
  { grp: 'Quản trị', admin: true },
  { to: '/admin/staffs', icon: 'briefcase', label: 'Nhân viên', admin: true },
  { to: '/admin/compensation', icon: 'gift', label: 'KM bồi thường', admin: true },
  { to: '/admin/airlines', icon: 'bag', label: 'Hãng bay & hành lý', admin: true },
];

export default function AdminLayout({ title, headingDetail, compactHeading, fitViewport, actions, children, chatUnread, backTo, backLabel, breadcrumbs }) {
  const { path } = useLocation();
  const isChatPage = path === '/admin/chat';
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
  const menuPath = path === '/admin/inventory' ? '/admin/products' : path;
  const active = (m) => (m.exact ? menuPath === m.to : menuPath === m.to || menuPath.startsWith(m.to + '/'));
  return (
    <div className={`admin laven-admin${isChatPage ? ' admin-chat-layout' : ''}${fitViewport ? ' admin-fit-viewport' : ''}`}>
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
        <div className={`admin-top${path === '/admin' ? ' admin-top-dashboard' : ''}`}>
          {path === '/admin' && <span className="admin-welcome">LAVEN xin chào!</span>}
          <div className="admin-top-account">
          {path === '/admin' && (
            <Link to="/admin/chat" className="btn btn-ghost btn-icon admin-alert-bell"
              aria-label={`Mở tin nhắn, ${unread} tin chưa đọc`} title="Tin nhắn khách hàng">
              <Icon name="bell" size={20} />
              {unread > 0 && <span className="admin-alert-count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
            </Link>
          )}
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
        </div>
        <main className="admin-content">
          {(backTo || breadcrumbs?.length) && <nav className="admin-context-nav" aria-label="Điều hướng trang">
            {backTo && <Link to={backTo} className="btn btn-outline btn-sm"><Icon name="chevronLeft" size={16} />{backLabel || 'Quay lại'}</Link>}
            {breadcrumbs?.length > 0 && <ol className="admin-breadcrumbs">
              {breadcrumbs.map((item, index) => <li key={index}>
                {index > 0 && <span aria-hidden="true">›</span>}
                {item.to ? <Link to={item.to}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}
              </li>)}
            </ol>}
          </nav>}
          <header className={`admin-page-heading${compactHeading || isChatPage ? ' admin-page-heading-compact' : ''}`}>
            <div>
              <h1>{title}</h1>
              {headingDetail && <div className="admin-heading-detail">{headingDetail}</div>}
            </div>
            {actions && <div className="admin-page-actions">{actions}</div>}
          </header>
          {children}
        </main>
      </div>
    </div>
  );
}
