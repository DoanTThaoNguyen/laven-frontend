import { Link, useLocation } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAuth } from '../../store/hooks.js';
import { initials, ROLE } from '../../utils/format.js';

const MENU = [
  ['/account/orders', 'receipt', 'Đơn hàng của tôi'],
  ['/account/promotions', 'gift', 'Mã khuyến mãi'],
  ['/account/profile', 'user', 'Thông tin tài khoản'],
  ['/account/password', 'lock', 'Đổi mật khẩu'],
];

export default function AccountShell({ children, inAdmin }) {
  const { path } = useLocation();
  const { user } = useAuth();
  if (inAdmin) return <div style={{ maxWidth: 820 }}>{children}</div>;
  return (
    <div className="container page retail-account">
      <div className="breadcrumb"><Link to="/">Trang chủ</Link><Icon name="chevronRight" size={14} /><span>Tài khoản</span></div>
      <div className="account-layout">
        <aside className="card account-rail">
          <div className="card-body row account-profile">
            <span className="avatar accent" style={{ width: 46, height: 46 }}>{initials(user.fullName)}</span>
            <div className="flex-1"><div className="bold">{user.fullName}</div><div className="xs muted">{ROLE[user.role]}</div></div>
          </div>
          <nav className="side-menu" aria-label="Tài khoản">
            {MENU.map(([to, icon, label]) => {
              const active = path === to || (to === '/account/orders' && path.startsWith(to + '/'));
              return <Link key={to} to={to} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined}><Icon name={icon} size={18} /> {label}</Link>;
            })}
          </nav>
        </aside>
        <div className="account-workspace">{children}</div>
      </div>
    </div>
  );
}
