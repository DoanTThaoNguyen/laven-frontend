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
    <div className="container page">
      <div className="account-layout">
        <aside className="card">
          <div className="card-body row" style={{ borderBottom: '1px solid var(--border)' }}>
            <span className="avatar accent" style={{ width: 46, height: 46 }}>{initials(user.fullName)}</span>
            <div className="flex-1"><div className="bold">{user.fullName}</div><div className="xs muted">{ROLE[user.role]}</div></div>
          </div>
          <nav className="side-menu">
            {MENU.map(([to, icon, label]) => (
              <Link key={to} to={to} className={path === to || (to === '/account/orders' && path.startsWith(to)) ? 'active' : ''}><Icon name={icon} size={18} /> {label}</Link>
            ))}
          </nav>
        </aside>
        <div>{children}</div>
      </div>
    </div>
  );
}
