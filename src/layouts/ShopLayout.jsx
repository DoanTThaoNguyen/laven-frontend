import { useEffect, useRef, useState } from 'react';
import { Link, navigate, useLocation, buildQuery } from '../router.jsx';
import { Icon } from '../components/Icon.jsx';
import { useAuth, useCart, useToast } from '../store/hooks.js';
import ChatWidget from '../components/ChatWidget.jsx';
import AdvisorBot from '../components/AdvisorBot.jsx';
import { ROLE, initials } from '../utils/format.js';
import { USE_MOCK } from '../api/http.js';
import { resolveCatalogCategory } from '../utils/catalogCategories.js';
import { getProducts } from '../services/productService.js';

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
      <button className="header-action" aria-label="Đăng nhập" onClick={() => navigate('/login')}>
        <Icon name="user" /> <span>Đăng nhập</span>
      </button>
    );
  }
  const go = (to) => { setOpen(false); navigate(to); };
  return (
    <div className="dropdown" ref={ref}>
      <button className="header-action" aria-label="Tài khoản" aria-expanded={open} onClick={() => setOpen(!open)} onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}>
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
  const [brandMode, setBrandMode] = useState(null);
  const brandOpen = brandMode !== null;
  const [brands, setBrands] = useState(null);
  const [brandError, setBrandError] = useState(false);
  const brandTrigger = useRef(null);
  const brandPanel = useRef(null);
  const brandCloseTimer = useRef(null);
  const brandsRequest = useRef(null);
  useEffect(() => { setKw(query.keyword || ''); }, [query.keyword]);
  useEffect(() => { setBrandMode(null); }, [path, query.brand, query.category, query.onSale]);
  useEffect(() => () => clearTimeout(brandCloseTimer.current), []);
  useEffect(() => {
    if (!brandOpen) return;
    const closeOutside = (event) => {
      if (!brandTrigger.current?.contains(event.target) && !brandPanel.current?.contains(event.target)) setBrandMode(null);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setBrandMode(null);
        brandTrigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [brandOpen]);

  async function loadBrands() {
    if (brands || brandsRequest.current) return;
    setBrandError(false);
    const request = getProducts();
    brandsRequest.current = request;
    try {
      const entries = new Map();
      for (const { brand, categoryName } of await request) {
        if (!brand?.trim()) continue;
        if (!entries.has(brand)) entries.set(brand, new Set());
        if (categoryName) entries.get(brand).add(categoryName);
      }
      setBrands([...entries].sort(([a], [b]) => a.localeCompare(b, 'vi')));
    } catch {
      setBrandError(true);
    } finally {
      brandsRequest.current = null;
    }
  }

  function showBrandsOnHover(event) {
    if (event.pointerType !== 'mouse' || !window.matchMedia('(hover: hover)').matches) return;
    clearTimeout(brandCloseTimer.current);
    setBrandMode((mode) => mode ?? 'hover');
    loadBrands();
  }

  function leaveBrands(event) {
    if (event.pointerType !== 'mouse') return;
    clearTimeout(brandCloseTimer.current);
    brandCloseTimer.current = setTimeout(() => {
      if (!brandPanel.current?.contains(document.activeElement)) {
        setBrandMode((mode) => mode === 'hover' ? null : mode);
      }
    }, 150);
  }
  const categoryGroup = resolveCatalogCategory(query.category).group;
  const isCat = (group) => path === '/products' && !query.onSale && categoryGroup === group;
  const allProducts = path === '/products' && !query.category && !query.onSale && !query.brand;
  const promotions = path === '/products' && !!query.onSale;
  return (
    <header className="header">
      <div className="container header-main">
        <Logo />
        <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); navigate('/products' + buildQuery({ keyword: kw.trim() })); }}>
          <input aria-label="Tìm sản phẩm" type="search" placeholder="Tìm vali, túi xách, balo, thương hiệu…" value={kw} onChange={(e) => setKw(e.target.value)} />
          <button aria-label="Tìm kiếm"><Icon name="search" size={18} /></button>
        </form>
        <div className="header-actions" role="group" aria-label="Công cụ mua sắm">
          <Link to="/policy" className="header-action header-support" aria-label="Hỗ trợ mua hàng"><Icon name="phone" /><span>Hỗ trợ</span></Link>
          {!isStaff && (
            <button className="header-action" aria-label={`Giỏ hàng, ${count} sản phẩm`} onClick={() => navigate('/cart')}>
              <Icon name="bag" />
              {count > 0 && <span className="cart-count">{count}</span>}
              <span>Giỏ hàng</span>
            </button>
          )}
          <UserMenu />
        </div>
      </div>
      <nav className="nav" aria-label="Danh mục cửa hàng" onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setBrandMode(null);
      }}>
        <div className="container">
          <Link to="/products" aria-current={allProducts ? 'page' : undefined}><Icon name="grid" size={17} /> Tất cả sản phẩm</Link>
          <Link to="/ai-search" aria-current={path === '/ai-search' ? 'page' : undefined}>Tìm kiếm thông minh</Link>
          <Link to="/products?category=vali" aria-current={isCat('vali') ? 'page' : undefined}>Vali</Link>
          <Link to="/products?category=balo" aria-current={isCat('balo') ? 'page' : undefined}>Balo</Link>
          <Link to="/products?category=tui-xach" aria-current={isCat('tui-xach') ? 'page' : undefined}>Túi xách</Link>
          <button type="button" className="nav-brand-trigger" ref={brandTrigger}
            aria-expanded={brandOpen} aria-controls="nav-brands"
            data-active={path === '/products' && !!query.brand}
            onPointerEnter={showBrandsOnHover} onPointerLeave={leaveBrands}
            onClick={() => {
              clearTimeout(brandCloseTimer.current);
              setBrandMode((mode) => mode === 'pinned' ? null : 'pinned');
              loadBrands();
            }}>
            Thương hiệu <Icon name="chevronDown" size={16} />
          </button>
          <Link to="/products?onSale=1" className="nav-right" aria-current={promotions ? 'page' : undefined}><Icon name="flame" size={20} /> Ưu đãi đang diễn ra</Link>
        </div>
        <div id="nav-brands" className="nav-brand-panel" ref={brandPanel} hidden={!brandOpen}
          onPointerEnter={() => clearTimeout(brandCloseTimer.current)} onPointerLeave={leaveBrands}>
          <div className="nav-brand-content">
            <h2>Khám phá thương hiệu</h2>
            {brandError ? <button className="btn btn-outline btn-sm" onClick={loadBrands}>Thử tải lại thương hiệu</button>
              : brands === null ? <span role="status">Đang tải thương hiệu…</span>
                : brands.length === 0 ? <span>Chưa có thương hiệu.</span>
                  : <div className="nav-brand-grid">{brands.map(([brand, groups]) => (
                    <Link key={brand} to={'/products' + buildQuery({ brand })}
                      aria-current={query.brand === brand ? 'page' : undefined} onClick={() => setBrandMode(null)}>
                      <strong>{brand}</strong>
                      {groups.size > 0 && <span>{[...groups].sort((a, b) => a.localeCompare(b, 'vi')).join(' · ')}</span>}
                    </Link>
                  ))}</div>}
          </div>
        </div>
      </nav>
    </header>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-help">
          <div><strong>Cần chọn hành lý phù hợp?</strong><span>Đội ngũ Laven sẵn sàng hỗ trợ.</span></div>
          <a href="tel:19006868"><Icon name="phone" size={18} /> 1900 6868</a>
        </div>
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
            <Link to="/products?category=vali">Vali kéo</Link>
            <Link to="/products?category=tui-xach">Túi xách</Link>
            <Link to="/products?category=balo">Balo</Link>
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
          <span>© 2026 LAVEN</span>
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
    <div className="storefront">
      <a className="skip-link" href="#store-main" onClick={(event) => {
        event.preventDefault();
        document.getElementById('store-main')?.focus();
      }}>Đến nội dung chính</a>
      <div className="topbar">
        <div className="container">
          <span>Giao hàng toàn quốc · Hỗ trợ trả hàng trong 7 ngày theo chính sách</span>
          <span className="row topbar-links" style={{ gap: 18 }}><MockRibbon /><Link to="/policy">Chính sách</Link><Link to="/account/orders">Tra cứu đơn</Link></span>
        </div>
      </div>
      <Header />
      <main id="store-main" tabIndex={-1}>{children}</main>
      <Footer />
      <ChatWidget />
      <AdvisorBot />
    </div>
  );
}
