// Bảng định tuyến: mỗi đường dẫn → 1 trang. Có kiểm tra quyền theo role (giống SecurityConfig).
import { lazy, Suspense, useEffect } from 'react';
import { Spinner } from './components/ui.jsx';
import { useDispatch } from 'react-redux';
import { useLocation, matchPath, navigate } from './router.jsx';
import { useAuth } from './store/hooks.js';
import { fetchCart } from './store/cartSlice.js';
import ShopLayout from './layouts/ShopLayout.jsx';
import AdminLayout from './layouts/AdminLayout.jsx';

// ------------------------------------------------------------------
// Tự tìm các trang đang có trong thư mục pages/ (import.meta.glob của Vite).
// Trang của TV nào chưa push thì App hiện thông báo "chưa có giao diện",
// nên khung chung KHÔNG cần file tạm. Mỗi TV push đúng tên file + tên export là trang tự hiện.
// ------------------------------------------------------------------
const PAGE_FILES = import.meta.glob('./pages/**/*.jsx');

function MissingPage({ file, admin }) {
  const box = (
    <div className="container page">
      <div className="card"><div className="empty">
        <h2>Trang chưa có giao diện</h2>
        <p>Thành viên phụ trách chưa push file <span className="mono">src/pages/{file}</span></p>
      </div></div>
    </div>
  );
  return admin ? <AdminLayout title="Chưa có giao diện">{box}</AdminLayout> : box;
}

/** Lấy component từ file trang; chưa có file thì trả trang thông báo */
function page(file, name = 'default') {
  const load = PAGE_FILES[`./pages/${file}`];
  if (load) return lazy(async () => {
    const module = await load();
    return { default: module[name] ?? (() => <MissingPage file={file} admin={file.startsWith('admin/')} />) };
  });
  const admin = file.startsWith('admin/');
  return function Missing() { return <MissingPage file={file} admin={admin} />; };
}

const HomePage = page('shop/HomePage.jsx');
const ProductListPage = page('shop/ProductListPage.jsx');
const ProductDetailPage = page('shop/ProductDetailPage.jsx');
const CartPage = page('shop/CartPage.jsx');
const CheckoutPage = page('shop/CheckoutPage.jsx');
const PaymentPage = page('shop/PaymentPage.jsx');
const PolicyPage = page('shop/PolicyPage.jsx');
const AiSearchPage = page('shop/AiSearchPage.jsx'); // [TV2] Spring AI
const NotFoundPage = page('shop/NotFoundPage.jsx');

const LoginPage = page('auth/LoginPage.jsx');
const RegisterPage = page('auth/RegisterPage.jsx');
const ForgotPasswordPage = page('auth/PasswordPages.jsx', 'ForgotPasswordPage');
const ResetPasswordPage = page('auth/PasswordPages.jsx', 'ResetPasswordPage');
const VerifyEmailPage = page('auth/PasswordPages.jsx', 'VerifyEmailPage');

const OrdersPage = page('account/OrderPages.jsx', 'OrdersPage');
const OrderDetailPage = page('account/OrderPages.jsx', 'OrderDetailPage');
const ReturnRequestPage = page('account/ReturnRequestPage.jsx');
const ProfilePage = page('account/AccountPages.jsx', 'ProfilePage');
const ChangePasswordPage = page('account/AccountPages.jsx', 'ChangePasswordPage');
const MyPromotionsPage = page('account/AccountPages.jsx', 'MyPromotionsPage');

const DashboardPage = page('admin/DashboardPage.jsx');
const StatisticsPage = page('admin/StatisticsPage.jsx');
const AdminOrdersPage = page('admin/OrdersAdmin.jsx', 'AdminOrdersPage');
const AdminOrderDetailPage = page('admin/OrdersAdmin.jsx', 'AdminOrderDetailPage');
const AdminReturnsPage = page('admin/ReturnsAdmin.jsx', 'AdminReturnsPage');
const AdminReturnDetailPage = page('admin/ReturnsAdmin.jsx', 'AdminReturnDetailPage');
const AdminProductsPage = page('admin/ProductsAdmin.jsx', 'AdminProductsPage');
const AdminProductFormPage = page('admin/ProductsAdmin.jsx', 'AdminProductFormPage');
const CategoriesPage = page('admin/CatalogSettings.jsx', 'CategoriesPage');
const ShipCostsPage = page('admin/CatalogSettings.jsx', 'ShipCostsPage');
const PromotionsAdminPage = page('admin/PromotionsAdmin.jsx');
const CustomersPage = page('admin/CustomersAdmin.jsx', 'CustomersPage');
const CustomerDetailPage = page('admin/CustomersAdmin.jsx', 'CustomerDetailPage');
const ChatConsolePage = page('admin/ChatConsolePage.jsx');
const StaffsPage = page('admin/AdminOnly.jsx', 'StaffsPage');
const CompensationPage = page('admin/AdminOnly.jsx', 'CompensationPage');
const AirlinesPage = page('admin/AirlinesAdmin.jsx', 'AirlinesPage');
const AirlineDetailPage = page('admin/AirlinesAdmin.jsx', 'AirlineDetailPage');

// roles: không ghi = ai cũng vào được; admin: true = trang tự bọc AdminLayout
const STAFF = ['STAFF', 'ADMIN'];
const ROUTES = [
  { path: '/', page: HomePage },
  { path: '/products', page: ProductListPage },
  { path: '/products/:id', page: ProductDetailPage },
  { path: '/cart', page: CartPage, block: STAFF },
  { path: '/checkout', page: CheckoutPage, roles: ['CUSTOMER'] },
  { path: '/payment/:orderId', page: PaymentPage, roles: ['CUSTOMER'] },
  { path: '/policy', page: PolicyPage },
  { path: '/ai-search', page: AiSearchPage }, // [TV2] tìm kiếm ngữ nghĩa
  { path: '/login', page: LoginPage },
  { path: '/register', page: RegisterPage },
  { path: '/forgot-password', page: ForgotPasswordPage },
  { path: '/reset-password', page: ResetPasswordPage },
  { path: '/verify', page: VerifyEmailPage },
  { path: '/account/orders', page: OrdersPage, roles: ['CUSTOMER'] },
  { path: '/account/orders/:id', page: OrderDetailPage, roles: ['CUSTOMER'] },
  { path: '/account/orders/:id/return', page: ReturnRequestPage, roles: ['CUSTOMER'] },
  { path: '/account/promotions', page: MyPromotionsPage, roles: ['CUSTOMER'] },
  { path: '/account/profile', page: ProfilePage, roles: ['CUSTOMER', ...STAFF], staffAdmin: true },
  { path: '/account/password', page: ChangePasswordPage, roles: ['CUSTOMER', ...STAFF], staffAdmin: true },

  { path: '/admin', page: DashboardPage, roles: STAFF, admin: true },
  { path: '/admin/statistics', page: StatisticsPage, roles: STAFF, admin: true },
  { path: '/admin/orders', page: AdminOrdersPage, roles: STAFF, admin: true },
  { path: '/admin/orders/:id', page: AdminOrderDetailPage, roles: STAFF, admin: true },
  { path: '/admin/returns', page: AdminReturnsPage, roles: STAFF, admin: true },
  { path: '/admin/returns/:orderId', page: AdminReturnDetailPage, roles: STAFF, admin: true },
  { path: '/admin/products', page: AdminProductsPage, roles: STAFF, admin: true },
  { path: '/admin/products/new', page: AdminProductFormPage, roles: STAFF, admin: true },
  { path: '/admin/products/:id', page: AdminProductFormPage, roles: STAFF, admin: true },
  { path: '/admin/inventory', page: AdminProductsPage, roles: STAFF, admin: true },
  { path: '/admin/categories', page: CategoriesPage, roles: STAFF, admin: true },
  { path: '/admin/ship-costs', page: ShipCostsPage, roles: STAFF, admin: true },
  { path: '/admin/promotions', page: PromotionsAdminPage, roles: STAFF, admin: true },
  { path: '/admin/customers', page: CustomersPage, roles: STAFF, admin: true },
  { path: '/admin/customers/:id', page: CustomerDetailPage, roles: STAFF, admin: true },
  { path: '/admin/chat', page: ChatConsolePage, roles: STAFF, admin: true },
  { path: '/admin/staffs', page: StaffsPage, roles: ['ADMIN'], admin: true },
  { path: '/admin/compensation', page: CompensationPage, roles: ['ADMIN'], admin: true },
  { path: '/admin/airlines', page: AirlinesPage, roles: ['ADMIN'], admin: true },
  { path: '/admin/airlines/:id', page: AirlineDetailPage, roles: ['ADMIN'], admin: true },
];

function resolve(path) {
  for (const r of ROUTES) {
    const params = matchPath(r.path, path);
    if (params) return { route: r, params };
  }
  return { route: { page: NotFoundPage }, params: {} };
}

export default function App() {
  return <Suspense fallback={<Spinner />}><RoutedApp /></Suspense>;
}

function RoutedApp() {
  const { path, query } = useLocation();
  const { user, isStaff } = useAuth();
  const dispatch = useDispatch();
  const { route, params } = resolve(path);

  // Nạp giỏ hàng khi mở app và mỗi lần đổi người dùng (đăng nhập / đăng xuất)
  useEffect(() => { dispatch(fetchCart()); }, [user?.userId, dispatch]);

  const needLogin = route.roles && !user;
  const forbidden = (route.roles && user && !route.roles.includes(user.role)) || (route.block && user && route.block.includes(user.role));

  useEffect(() => {
    if (needLogin) navigate('/login?redirect=' + encodeURIComponent(path));
  }, [needLogin, path]);

  if (needLogin) return null;
  if (forbidden) return <ShopLayout><NotFoundPage forbidden /></ShopLayout>;
  const Page = route.page;
  const props = { params, query };

  if (route.admin) return <Page {...props} />;
  if (route.staffAdmin && isStaff) {
    return <AdminLayout title={route.path.endsWith('password') ? 'Đổi mật khẩu' : 'Thông tin tài khoản'}><Page {...props} inAdmin /></AdminLayout>;
  }
  return <ShopLayout><Page {...props} /></ShopLayout>;
}
