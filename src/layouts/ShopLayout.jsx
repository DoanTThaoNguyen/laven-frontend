import { useEffect, useRef, useState } from 'react';
import { Link, navigate, useLocation, buildQuery } from '../router.jsx';
import { Icon } from '../components/Icon.jsx';
import { useAuth, useCart, useToast } from '../store/hooks.js';
// Bong bóng chat (TV1): có file thì hiện, chưa có thì bỏ qua – khung chung không cần file tạm
const CHAT = import.meta.glob('../components/ChatWidget.jsx', { eager: true });
const ChatWidget = CHAT['../components/ChatWidget.jsx']?.default || (() => null);
import { ROLE, initials } from '../utils/format.js';
import { USE_MOCK } from '../api/http.js';

/** Chỉ có khi chạy dữ liệu mẫu – nạp động để bản build thật không kèm dữ liệu giả */
const resetMock = () => import('../mock/store.js').then((m) => m.resetMock());

export function Logo({ light }) {
  return <Link to="/" className="logo" style={light ? { color: '#fff' } : undefined}>LAVEN<span>.</span></Link>;
}

function UserMenu() {
  const { user, logout, isStaff } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  if (!user) {
    return (
      <button className="header-action" onClick={() => navigate('/login')}>
        <Icon name="user" /> <span>Đăng nhập</span>
      </button>
    );
  }
  const go = (to) => { setOpen(false); navigate(to); };
  return (
    <div className="dropdown" ref={ref}>
      <button className="header-action" onClick={() => setOpen(!open)}>
        <span className="avatar" style={{ width: 30, height: 30, fontSize: 12 }}>{initials(user.fullName)}</span>
        <span className="nowrap">{user.fullName.split(' ').slice(-1)[0]}</span>
        <Icon name="chevronDown" size={16} />
      </button>
      {open && (
        <div className="dropdown-menu">
          <div className="dropdown-head">
            <div className="bold">{user.fullName}</div>
            <div className="xs muted">{user.email} · {ROLE[user.role]}</div>
          </div>
          {isStaff ? (
            <button onClick={() => go('/admin')}><Icon name="grid" size={18} /> Trang quản lý</button>
          ) : (
            <>
              <button onClick={() => go('/account/orders')}><Icon name="receipt" size={18} /> Đơn hàng của tôi</button>
              <button onClick={() => go('/account/promotions')}><Icon name="gift" size={18} /> Mã khuyến mãi của tôi</button>
            </>
          )}
          <button onClick={() => go('/account/profile')}><Icon name="user" size={18} /> Thông tin tài khoản</button>
          <button onClick={() => go('/account/password')}><Icon name="lock" size={18} /> Đổi mật khẩu</button>
          <hr style={{ margin: '6px 0' }} />
          <button onClick={async () => { await logout(); setOpen(false); toast.info('Đã đăng xuất'); navigate('/'); }}><Icon name="logout" size={18} /> Đăng xuất</button>
        </div>
      )}
    </div>
  );
}

function Header() {
  const { count } = useCart();
  const { isStaff } = useAuth();
  const { path, query } = useLocation();
  const [kw, setKw] = useState(query.keyword || '');
  useEffect(() => { setKw(query.keyword || ''); }, [query.keyword]);
  const isCat = (id) => path === '/products' && query.category === id;
  return (
    <header className="header">
      <div className="container header-main">
        <Logo />
        <form className="search" onSubmit={(e) => { e.preventDefault(); navigate('/products' + buildQuery({ keyword: kw })); }}>
          <input placeholder="Tìm vali, túi xách, balo, thương hiệu…" value={kw} onChange={(e) => setKw(e.target.value)} />
          <button aria-label="Tìm kiếm"><Icon name="search" size={18} /></button>
        </form>
        <div className="header-actions">
          {!isStaff && (
            <button className="header-action" onClick={() => navigate('/cart')}>
              <Icon name="bag" />
              {count > 0 && <span className="cart-count">{count}</span>}
              <span>Giỏ hàng</span>
            </button>
          )}
          <UserMenu />
        </div>
      </div>
      <nav className="nav">
        <div className="container">
          <Link to="/" className={path === '/' ? 'active' : ''}>Trang chủ</Link>
          <Link to="/products?category=CAT001" className={isCat('CAT001') ? 'active' : ''}>Vali</Link>
          <Link to="/products?category=CAT002" className={isCat('CAT002') ? 'active' : ''}>Túi xách</Link>
          <Link to="/products?category=CAT003" className={isCat('CAT003') ? 'active' : ''}>Balo</Link>
          <Link to="/products" className={path === '/products' && !query.category && !query.onSale ? 'active' : ''}>Tất cả sản phẩm</Link>
          <Link to="/ai-search" className={`nav-right ${path === '/ai-search' ? 'active' : ''}`}>Tìm bằng AI</Link>
          <Link to="/products?onSale=1" className={query.onSale ? 'active' : ''} style={{ color: 'var(--accent-dark)', fontWeight: 600 }}>Đang khuyến mãi</Link>
        </div>
      </nav>
    </header>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Logo />
            <p>Vali, túi xách và balo chính hãng cho mọi hành trình – du lịch, công tác, học tập.</p>
            <div className="stack-sm small">
              <span className="row"><Icon name="map" size={16} /> 107 Điện Biên Phủ, TP. Hồ Chí Minh</span>
              <span className="row"><Icon name="phone" size={16} /> 1900 6868</span>
              <span className="row"><Icon name="mail" size={16} /> hotro.laven@gmail.com</span>
            </div>
          </div>
          <div>
            <h4>Sản phẩm</h4>
            <Link to="/products?category=CAT001">Vali kéo</Link>
            <Link to="/products?category=CAT002">Túi xách</Link>
            <Link to="/products?category=CAT003">Balo</Link>
            <Link to="/products?onSale=1">Khuyến mãi</Link>
          </div>
          <div>
            <h4>Hỗ trợ</h4>
            <Link to="/policy">Chính sách trả hàng 7 ngày</Link>
            <Link to="/policy">Phí vận chuyển</Link>
            <Link to="/policy">Thanh toán COD / VietQR</Link>
            <Link to="/account/orders">Tra cứu đơn hàng</Link>
          </div>
          <div>
            <h4>Tài khoản</h4>
            <Link to="/login">Đăng nhập</Link>
            <Link to="/register">Đăng ký</Link>
            <Link to="/forgot-password">Quên mật khẩu</Link>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 LAVEN. Đồ án môn Lập trình WWW (Java).</span>
          <span>Chính hãng · Giao toàn quốc · Trả hàng 7 ngày</span>
        </div>
      </div>
    </footer>
  );
}

export function MockRibbon() {
  if (!USE_MOCK) return null;
  return (
    <div className="mock-ribbon">
      <Icon name="info" size={14} /> Dữ liệu mẫu (chưa nối backend)
      <button onClick={() => window.confirm('Xóa mọi thay đổi và nạp lại dữ liệu mẫu?') && resetMock()}>Đặt lại dữ liệu mẫu</button>
    </div>
  );
}

export default function ShopLayout({ children }) {
  return (
    <>
      <div className="topbar">
        <div className="container">
          <span>Miễn phí đổi trả lỗi nhà sản xuất trong 7 ngày · Giao hàng toàn quốc</span>
          <span className="row" style={{ gap: 18 }}><MockRibbon /><Link to="/policy">Chính sách</Link><Link to="/account/orders">Tra cứu đơn</Link></span>
        </div>
      </div>
      <Header />
      <main>{children}</main>
      <Footer />
      <ChatWidget />
    </>
  );
}
