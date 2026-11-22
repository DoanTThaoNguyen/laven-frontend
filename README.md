# LAVEN – Frontend (React + Vite)

Giao diện website bán vali, túi xách, balo LAVEN – bài tập lớn môn Lập trình WWW (Java).
Frontend có chế độ dữ liệu mẫu và chế độ gọi backend Spring Boot.
Công nghệ: React 18 + Vite, Redux Toolkit (state), axios (gọi API).

## Chạy thử

```powershell
git clone <link-repo>
cd laven-frontend
npm install
copy .env.example .env
npm run dev          # mở http://localhost:5173
```

Trang của TV nào chưa push sẽ hiện **"Trang chưa có giao diện"** – `App.jsx` tự tìm các trang đang có trong `src/pages`, khung chung không có file tạm.
Khi `VITE_USE_MOCK=true`, trang đăng nhập có tài khoản mẫu cho khách hàng, nhân viên và quản trị viên.

### Thử mã ưu đãi bằng dữ liệu mẫu

Đặt `VITE_USE_MOCK=true` trong `.env`, khởi động lại Vite và chọn tài khoản mẫu **Khách thử ưu đãi** trên trang đăng nhập. Mở **Giỏ hàng → Đặt hàng**. Tài khoản này có sẵn một vali và địa chỉ giao hàng tại Hà Nội để thử các tình huống sau.

| Mã | Cách thử |
|---|---|
| `DEMOORDER50` | Chọn trong mã giảm đơn hàng. |
| `DEMOSHIP20` | Chọn trong mã giảm phí vận chuyển và dùng cùng mã giảm đơn hàng. |
| `DEMOHAND30` | Nhập vào ô **Nhập mã ưu đãi**. Mã này thay mã giảm đơn hàng và giữ mã vận chuyển. |
| `DEMOHIGH50` | Không xuất hiện trong danh sách vì đơn chưa đạt tối thiểu. Nhập tay để xem thông báo từ chối. |

Dùng **Đặt lại dữ liệu mẫu** nếu muốn khôi phục giỏ và các mã đã dùng sau khi đặt thử. Thao tác này xóa các thay đổi trong dữ liệu mẫu của trình duyệt.

### Kết nối backend thật

1. Chạy backend LAVEN với cơ sở dữ liệu đã cấu hình. Kiểm tra `http://localhost:8080/api/public/categories` trả về JSON.
2. Trong `.env` của frontend, đặt `VITE_USE_MOCK=false` và `VITE_API_URL=http://localhost:8080`.
3. Khởi động lại `npm run dev`, mở `http://localhost:5173` và đăng nhập bằng tài khoản trong backend. Nếu frontend chạy ở origin khác, thêm đúng origin đó vào `APP_CORS_ORIGINS` của backend.

Luồng đã đối chiếu với API Spring Boot gồm danh mục, chi tiết sản phẩm, giỏ hàng, đặt hàng, đơn của khách và VietQR. API danh sách sản phẩm công khai hiện chỉ trả giá bán, nên frontend chỉ có thể hiện giá khuyến mãi chính xác ở các API có trả dữ liệu giảm giá, như giỏ hàng và xem trước đơn.

Trong chế độ backend thật, chat lấy phiên Firebase qua `GET /api/chat/session` và đọc, ghi ở `chats/{customerId}/messages` trong Realtime Database do backend cấu hình. Backend cần bật chat Firebase và cơ sở dữ liệu cần dùng rules của dự án backend. Tin nhắn của chế độ mẫu chỉ nằm trên trình duyệt.

## Phân công giao diện

### Dùng chung – KHÔNG tự sửa, muốn sửa phải báo cả nhóm

| Nhóm | File |
|---|---|
| Cấu hình | `package.json`, `vite.config.js`, `index.html`, `.gitignore`, `.env.example`, `README.md` |
| Khung app | `src/main.jsx`, `src/App.jsx` (bảng route), `src/router.jsx` |
| Giao diện chung | `src/styles/*`, `src/layouts/*`, `src/components/Icon.jsx`, `ui.jsx`, `ProductArt.jsx`, `Charts.jsx`, `Toaster.jsx`, `src/pages/account/AccountShell.jsx` |
| State (Redux) | `src/store/*` (authSlice, cartSlice, toastSlice, hooks.js) |
| Tiện ích | `src/utils/format.js`, `src/utils/pricing.js` |
| Gọi API | `src/api/http.js` (axios), `src/api/session.js`, `src/services/*` |
| Dữ liệu giả | `src/mock/*` (routes.js, handlers/, db.json) – bỏ khi có backend |

### TV1 – Loại sản phẩm, sản phẩm (biến thể, màu), Cloudinary, API ngân hàng, chat, phí vận chuyển, Dashboard

| File | Màn hình |
|---|---|
| `src/pages/shop/HomePage.jsx` | Trang chủ |
| `src/pages/shop/ProductListPage.jsx` | Danh sách + bộ lọc sản phẩm |
| `src/pages/shop/ProductDetailPage.jsx` | Chi tiết sản phẩm |
| `src/pages/shop/PaymentPage.jsx` | Thanh toán VietQR |
| `src/pages/admin/ProductsAdmin.jsx` | Quản lý sản phẩm + ảnh Cloudinary |
| `src/pages/admin/InventoryPage.jsx` | Biến thể & tồn kho |
| `src/pages/admin/CatalogSettings.jsx` | Loại sản phẩm, Phí vận chuyển |
| `src/pages/admin/ChatConsolePage.jsx` | Chat với khách (nhân viên) |
| `src/components/ProductCard.jsx`, `ChatWidget.jsx` | Thẻ sản phẩm, bong bóng chat |
| `src/pages/admin/DashboardPage.jsx` | Dashboard (tổng quan quản trị) |

### TV2 – Spring Security, tài khoản, xác thực Gmail, khuyến mãi, giỏ hàng, Thống kê (Nguyên)

| File | Màn hình |
|---|---|
| `src/pages/auth/LoginPage.jsx` | Đăng nhập |
| `src/pages/auth/RegisterPage.jsx` | Đăng ký |
| `src/pages/auth/PasswordPages.jsx` | Quên / đặt lại mật khẩu, xác thực email |
| `src/pages/account/AccountPages.jsx` | Hồ sơ, đổi mật khẩu, mã khuyến mãi của tôi |
| `src/pages/shop/CartPage.jsx` | Giỏ hàng |
| `src/pages/admin/PromotionsAdmin.jsx` | Quản lý khuyến mãi |
| `src/pages/admin/CustomersAdmin.jsx` | Quản lý khách hàng (khóa / mở khóa) |
| `src/pages/admin/AdminOnly.jsx` | Nhân viên, KM bồi thường |
| `src/pages/admin/StatisticsPage.jsx` | Thống kê: doanh thu, tồn kho, bán chạy, khuyến mãi |

### TV3 – Đặt hàng, hủy đơn, hoàn tiền (khách và nhân viên), trang chính sách, 404

| File | Màn hình |
|---|---|
| `src/pages/shop/CheckoutPage.jsx` | Đặt hàng |
| `src/pages/account/OrderPages.jsx` | Đơn hàng của tôi, chi tiết đơn, hủy đơn |
| `src/pages/account/ReturnRequestPage.jsx` | Yêu cầu trả hàng |
| `src/pages/admin/OrdersAdmin.jsx` | Quản lý đơn, xác nhận thanh toán / hoàn tiền |
| `src/pages/admin/ReturnsAdmin.jsx` | Trả hàng / giao thất bại |
| `src/pages/shop/PolicyPage.jsx`, `NotFoundPage.jsx` | Chính sách, 404 |
| `src/components/OrderParts.jsx`, `src/utils/order.js` | Khối hiển thị đơn, điều kiện trả hàng |

## Quy tắc khi push

1. **Chỉ thêm / sửa file của mình**, đặt **đúng đường dẫn, đúng tên file và tên export** như bảng trên (ví dụ `export function AdminOrdersPage()` trong `src/pages/admin/OrdersAdmin.jsx`). `App.jsx` tự nhận trang, không ai phải sửa `App.jsx`.
2. **File dùng chung** muốn sửa (thêm màu, thêm route, thêm hàm service…) → nhắn nhóm trước, làm trong 1 Pull Request riêng.
3. Mỗi người làm trên **nhánh riêng**, không push thẳng vào `main`.
4. Trước khi bắt đầu làm: `git pull origin main`. Trước khi tạo Pull Request: chạy `npm run build` không lỗi.
5. Không đưa lên Git: `node_modules/`, `dist/`, `.env`.

```powershell
git checkout -b tv1-giao-dien          # tv2-giao-dien / tv3-giao-dien
# ...chép / sửa file của mình...
git add .
git commit -m "TV1: giao diện sản phẩm, tồn kho, chat"
git push origin tv1-giao-dien          # rồi lên GitHub tạo Pull Request vào main
```

## Khi nối backend (giai đoạn sau)

Trang chỉ gọi hàm trong `src/services/*.js`; mỗi hàm là 1 request REST (axios). Danh sách đầy đủ endpoint backend
cần làm nằm ở `src/mock/routes.js`. Khi backend xong, sửa `.env`:

```
VITE_API_URL=http://localhost:8080
VITE_USE_MOCK=false
```

Nếu backend đặt URL khác thì người phụ trách sửa chuỗi URL trong service của mình:

| Service | Người phụ trách |
|---|---|
| `productService.js`, `productAdminService.js`, `chatService.js`, `dashboardService.js` | TV1 |
| `authService.js`, `cartService.js`, `promotionService.js`, `promotionAdminService.js`, `customerAdminService.js`, `adminService.js`, `statisticsService.js` | TV2 |
| `orderService.js`, `orderAdminService.js`, `returnAdminService.js` | TV3 |
