# LAVEN – Frontend (React + Vite)

Đồ án môn học **Lập trình WWW (Java)** – Giao diện người dùng (SPA) cho hệ thống thương mại điện tử bán vali, túi xách, balo **LAVEN**, kết nối trực tiếp với **Backend Spring Boot** (`http://localhost:8080`).

---

## 1. Giới thiệu chung

- **Tên đề tài:** LAVEN – Website bán vali, túi xách, balo trực tuyến.
- **Môn học:** Lập trình WWW (Java).
- **Phạm vi Frontend:**
  - **Phân hệ Khách hàng:** Trang chủ, danh sách & bộ lọc sản phẩm, tìm kiếm ngữ nghĩa AI, chi tiết sản phẩm theo biến thể màu sắc/kích cỡ, giỏ hàng, áp dụng mã khuyến mãi, đặt hàng (COD & VietQR), theo dõi trạng thái đơn, yêu cầu trả hàng/hoàn tiền và chat trực tuyến với nhân viên.
  - **Phân hệ Nhân viên & Quản trị:** Dashboard tổng quan & phân tích bán hàng, quản lý loại sản phẩm, sản phẩm, biến thể & tồn kho (`delta`), tải ảnh trực tiếp lên Cloudinary, nhập nhanh sản phẩm Excel/CSV, cấu hình phí vận chuyển, quản lý đơn hàng/trả hàng, khuyến mãi, khách hàng, nhân viên và chat hỗ trợ khách hàng.

---

## 2. Công nghệ sử dụng

- **Core:** React `18.3.1`, Vite `5.4.11`.
- **Quản lý State & API:** Redux Toolkit (`@reduxjs/toolkit`), TanStack React Query `v5`, Axios (`1.21.1`).
- **Tích hợp trực tiếp:**
  - **Firebase Web SDK (`13.4.0`):** Kết nối Realtime Database bằng Firebase Custom Token lấy từ Backend (`GET /api/chat/session`).
  - **Cloudinary Direct Upload:** Tải ảnh sản phẩm trực tiếp từ trình duyệt lên Cloudinary qua chữ ký số do Backend cấp.

---

## 3. Cấu trúc thư mục chính

```text
laven-frontend/
├── src/
│   ├── api/                    # Cấu hình Axios (http.js) & quản lý phiên JWT (session.js)
│   ├── assets/                 # Tài nguyên hình ảnh giao diện
│   ├── components/             # Component dùng chung (ProductCard, ChatWidget, Charts, SimilarProducts...)
│   ├── layouts/                # Bố cục ShopLayout (Khách hàng) & AdminLayout (Quản trị)
│   ├── pages/
│   │   ├── account/            # Thông tin tài khoản, lịch sử đơn hàng, yêu cầu trả hàng
│   │   ├── admin/              # Dashboard, Thống kê, Sản phẩm, Loại sản phẩm, Tồn kho, Đơn hàng, Phí ship, Chat
│   │   ├── auth/               # Đăng nhập, Đăng ký, Quên/Đặt lại mật khẩu
│   │   └── shop/               # Trang chủ, Danh sách, Chi tiết sản phẩm, Giỏ hàng, Đặt hàng, Thanh toán VietQR, Tìm kiếm AI
│   ├── services/               # Tầng gọi API Backend (productService, cartService, orderService, firebaseChatService...)
│   ├── store/                  # Redux store (authSlice, cartSlice, toastSlice)
│   ├── styles/                 # CSS giao diện cửa hàng & quản trị
│   └── utils/                  # Hàm định dạng tiền tệ, ngày giờ, tính giá
├── tests/                      # Unit test Frontend (*.test.mjs)
├── .env.example                # Mẫu cấu hình biến môi trường
└── package.json
```

---

## 4. Hướng dẫn cài đặt và chạy Frontend (Kết nối dữ liệu thật từ Backend)

### Yêu cầu môi trường
- **Node.js 18+** và **npm** (`node -v`, `npm -v`).
- **Backend LAVEN** đã được khởi động và chạy tại `http://localhost:8080`.

### Bước 1: Clone repository và cài đặt thư viện
```powershell
git clone <link-repository-frontend>
cd laven-frontend
npm install
```

### Bước 2: Cấu hình tệp `.env`
Tạo tệp `.env` từ tệp mẫu `.env.example`:
```powershell
Copy-Item .env.example .env
```

Mở tệp `.env` và cấu hình trỏ về địa chỉ Backend thật của bạn *(ví dụ Backend chạy trên cổng `8080`)*:
```properties
# Địa chỉ Backend Spring Boot LAVEN
VITE_API_URL=http://localhost:8080

# Chạy với dữ liệu thật từ Backend
VITE_USE_MOCK=false
```

> **Lưu ý:** Nếu Frontend chạy ở cổng hoặc tên miền khác với `http://localhost:5173`, cần thêm đúng origin đó vào biến `APP_CORS_ORIGINS` trong tệp `.env` của Backend `LAVEN` để không bị chặn CORS.

### Bước 3: Khởi chạy ứng dụng
```powershell
npm run dev
```
Mở trình duyệt truy cập: **`http://localhost:5173`**.

*(Kiểm tra nhanh: Trang chủ hiển thị danh mục và sản phẩm lấy trực tiếp từ API `/api/public/categories` và `/api/public/products` của Backend).*

---

## 5. Chạy Test & Build Production

### 5.1. Chạy Unit Test Frontend
```powershell
npm test
```
Lệnh này thực thi `node --test tests/*.test.mjs`.
- **PASS:** Tất cả các test case đều hiển thị dấu tích xanh (`ok`), dòng tổng kết báo `fail 0`.
- **FAIL:** Có test case báo `not ok` (`fail > 0`) kèm chi tiết lỗi `Expected` vs `Actual`.

### 5.2. Build bản Production
```powershell
npm run build
```
Mã nguồn đóng gói sẽ được xuất ra thư mục `dist/`. Có thể xem trước bản build bằng lệnh:
```powershell
npm run preview
```

---

## 6. Lưu ý tích hợp chính với Backend

1. **Thanh toán VietQR (SePay):** Trang thanh toán đọc mã QR và trạng thái thanh toán (`paymentStatus`) từ Backend (`GET /api/customer/orders/{id}/payment-qr`). Trạng thái `PAID` được Backend tự động cập nhật khi nhận Webhook từ SePay.
2. **Tải ảnh sản phẩm Cloudinary:** Trang quản trị sản phẩm thực hiện quy trình 3 bước (xin chữ ký từ Backend → tải thẳng lên Cloudinary → gửi `secure_url` về Backend lưu DB).
3. **Chat trực tuyến Firebase:** Khi người dùng đăng nhập, Frontend gọi `GET /api/chat/session` để nhận Firebase Custom Token và đọc/ghi tin nhắn thời gian thực tại `chats/{customerId}/messages`.
