// ============================================================
// BẢNG ENDPOINT GIẢ LẬP  (method, đường dẫn, hàm xử lý)
// ------------------------------------------------------------
// Đây chính là "danh sách API" mà backend cần làm. Mỗi dòng nhận:
//   params: biến trên URL (:id)   query: ?a=b   body: JSON gửi lên
// Khi có backend thật: đặt VITE_USE_MOCK=false trong .env → file này không chạy nữa.
// ============================================================
import * as auth from './handlers/auth.js';
import * as cart from './handlers/cart.js';
import * as product from './handlers/product.js';
import * as order from './handlers/order.js';
import * as staff from './handlers/staff.js';
import * as admin from './handlers/admin.js';
import * as stats from './handlers/statistics.js';
import * as ai from './handlers/ai.js';

export const routes = [
  // ---------- Xác thực + hồ sơ ----------
  ['POST', '/api/auth/login', ({ body }) => auth.login(body)],
  ['POST', '/api/auth/refresh', ({ body }) => auth.refresh(body)],
  ['POST', '/api/auth/logout', () => auth.logout()],
  ['POST', '/api/auth/register', ({ body }) => auth.register(body)],
  ['GET', '/api/auth/verify', ({ query }) => auth.verifyEmail(query.token)],
  ['POST', '/api/auth/forgot-password', ({ body }) => auth.forgotPassword(body.email)],
  ['POST', '/api/auth/reset-password', ({ body }) => auth.resetPassword(body)],
  ['POST', '/api/auth/change-password', ({ body }) => auth.changePassword(body)],
  ['GET', '/api/users/me', () => auth.getMe()],
  ['PUT', '/api/users/me', ({ body }) => auth.updateMe(body)],
  ['POST', '/api/users/me/email', ({ body }) => auth.requestEmailChange(body)],
  ['GET', '/api/dev/demo-accounts', () => auth.demoAccounts()], // chỉ có ở mock

  // ---------- Công khai ----------
  ['GET', '/api/public/products', ({ query }) => product.getProducts(query)],
  ['GET', '/api/public/products/:id', ({ params }) => product.getProduct(params.id)],
  ['GET', '/api/public/categories', () => product.getCategories()],
  ['GET', '/api/public/ship-costs', () => product.getShipCosts()],
  ['GET', '/api/public/filter-options', () => product.getFilterOptions()],
  ['POST', '/api/public/cart/preview', ({ body }) => cart.preview(body)],

  // ---------- Spring AI (TV2) ----------
  ['GET', '/api/public/ai/search', ({ query }) => ai.search(query)],
  ['GET', '/api/public/products/:id/similar', ({ params, query }) => ai.similar(params.id, query)],
  ['POST', '/api/admin/ai/reindex', () => ai.reindex()],

  // ---------- Giỏ hàng (Customer) ----------
  ['GET', '/api/customer/cart/items', () => cart.getCart()],
  ['POST', '/api/customer/cart/items', ({ body }) => cart.addItem(body)],
  ['PUT', '/api/customer/cart/items', ({ body }) => cart.updateItem(body)],
  ['DELETE', '/api/customer/cart/items', ({ body }) => cart.removeItems(body)],
  ['POST', '/api/customer/cart/merge', ({ body }) => cart.merge(body)],

  // ---------- Đơn hàng (Customer) ----------
  ['POST', '/api/customer/orders/preview', ({ body }) => order.previewOrder(body)],
  ['POST', '/api/customer/orders', ({ body }) => order.createOrder(body)],
  ['GET', '/api/customer/orders', () => order.getMyOrders()],
  ['GET', '/api/customer/orders/:id', ({ params }) => order.getMyOrder(params.id)],
  ['POST', '/api/customer/orders/:id/cancel', ({ params, body }) => order.cancelOrder(params.id, body.reason)],
  ['GET', '/api/customer/orders/:id/payment-qr', ({ params }) => order.getPaymentQr(params.id)],
  ['POST', '/api/customer/orders/:id/payment-notify', ({ params }) => order.notifyPayment(params.id)],
  ['POST', '/api/customer/orders/:id/return', ({ params, body }) => order.createReturn(params.id, {
    ...body,
    quantities: JSON.parse(body.quantities || '{}'),
    images: [].concat(body.images || []),
  })],
  ['GET', '/api/customer/promotions', () => order.getMyPromotions()],

  // ---------- Staff: đơn hàng ----------
  ['GET', '/api/staff/orders', ({ query }) => staff.listOrders(query)],
  ['GET', '/api/staff/orders/:id', ({ params }) => staff.getOrder(params.id)],
  ['PUT', '/api/staff/orders/:id/status', ({ params, body }) => staff.updateOrderStatus(params.id, body.status, body)],
  ['PUT', '/api/staff/orders/:id/payment', ({ params, body }) => staff.updatePayment(params.id, body.result)],
  ['POST', '/api/staff/orders/:id/cancel', ({ params, body }) => staff.cancelByStaff(params.id, body.reason)],

  // ---------- Staff: trả hàng ----------
  ['GET', '/api/staff/returns', ({ query }) => staff.listReturns(query)],
  ['POST', '/api/staff/returns/:orderId/approve', ({ params }) => staff.approveReturn(params.orderId)],
  ['POST', '/api/staff/returns/:orderId/reject', ({ params, body }) => staff.rejectReturn(params.orderId, body.rejectionReason)],
  ['POST', '/api/staff/returns/:orderId/in-transit', ({ params }) => staff.markInTransit(params.orderId)],
  ['POST', '/api/staff/returns/:orderId/receive', ({ params, body }) => staff.receiveReturn(params.orderId, body.items)],

  // ---------- Staff: sản phẩm, biến thể, kho ----------
  ['GET', '/api/staff/products', ({ query }) => staff.listProductsAdmin(query)],
  ['GET', '/api/staff/products/page', ({ query }) => staff.listProductAdminPage(query)],
  ['GET', '/api/staff/products/:id', ({ params }) => staff.getProductAdmin(params.id)],
  ['POST', '/api/staff/products', ({ body }) => staff.saveProduct({ ...body, productId: null })],
  ['POST', '/api/staff/products/drafts', ({ body }) => staff.createProductDraft(body)],
  ['POST', '/api/staff/products/:id/publish', ({ params }) => staff.publishProductDraft(params.id)],
  ['GET', '/api/staff/products/:id/images', ({ params }) => staff.getProductImages(params.id)],
  ['GET', '/api/staff/products/:id/variants', async ({ params }) => (await staff.getProductAdmin(params.id)).variants],
  ['POST', '/api/staff/products/:id/images', ({ params, body }) => staff.saveProductImage(params.id, body)],
  ['PUT', '/api/staff/products/:id/images/:imageId/cover', ({ params }) => staff.setProductCover(params.id, params.imageId)],
  ['DELETE', '/api/staff/products/:id/images/cover', ({ params }) => staff.clearProductCover(params.id)],
  ['PUT', '/api/staff/images/:imageId', ({ params, body }) => staff.replaceProductImage(params.imageId, body.imageUrl)],
  ['DELETE', '/api/staff/images/:imageId', ({ params }) => staff.deleteProductImage(params.imageId)],
  ['GET', '/api/staff/stocks', ({ query }) => staff.getProductStocks(query.productId)],
  ['POST', '/api/staff/products/:id/changes', ({ params, body }) => staff.patchProduct(params.id, body)],
  ['PUT', '/api/staff/products/:id', ({ params, body }) => staff.saveProduct({ ...body, productId: params.id })],
  ['PUT', '/api/staff/products/:id/status', ({ params, body }) => staff.setProductStatus(params.id, body.status, body.reason)],
  ['POST', '/api/staff/products/:id/variants', ({ params, body }) => staff.saveVariant(params.id, { ...body, variantId: null })],
  ['PUT', '/api/staff/variants/:id', ({ params, body }) => staff.saveVariant(null, { ...body, variantId: params.id })],
  ['PUT', '/api/staff/stocks', ({ body }) => staff.setStock(body.variantId, body.colorId, body.stock, body.imageUrl)],
  ['PUT', '/api/staff/stocks/:variantId/:colorId/image', ({ params, body }) => staff.updateStockImage(params.variantId, params.colorId, body.imageUrl)],
  ['GET', '/api/staff/colors', () => staff.listColors()],
  ['POST', '/api/staff/colors', ({ body }) => staff.createColor(body.colorId, body.name)],
  ['PUT', '/api/staff/colors/:id', ({ params, body }) => staff.renameColor(params.id, body.name)],

  // ---------- Staff: loại sản phẩm, phí ship ----------
  ['GET', '/api/staff/categories', () => staff.listCategoriesAdmin()],
  ['GET', '/api/staff/categories/:id/products', ({ params, query }) => staff.listCategoryProductPage(params.id, query)],
  ['POST', '/api/staff/categories/:id/products/status', ({ params, body }) => staff.updateCategoryProductStatuses(params.id, body)],
  ['POST', '/api/staff/categories', ({ body }) => staff.saveCategory({ ...body, categoryId: null })],
  ['PUT', '/api/staff/categories/:id', ({ params, body }) => staff.saveCategory({ ...body, categoryId: params.id })],
  ['GET', '/api/staff/ship-costs', () => staff.listShipCostsAdmin()],
  ['PUT', '/api/staff/ship-costs/:id', ({ params, body }) => staff.updateShipCost(params.id, body.priceShip)],

  // ---------- Staff: khuyến mãi ----------
  ['GET', '/api/staff/promotions', () => staff.listPromotions()],
  ['GET', '/api/staff/promotions/:id', ({ params }) => staff.getPromotion(params.id)],
  ['POST', '/api/staff/promotions', ({ body }) => staff.savePromotion({ ...body, promotionId: null })],
  ['PUT', '/api/staff/promotions/:id', ({ params, body }) => staff.savePromotion({ ...body, promotionId: params.id })],

  // ---------- Staff: khách hàng, dashboard, thống kê ----------
  ['GET', '/api/staff/customers', ({ query }) => staff.listCustomers(query)],
  ['GET', '/api/staff/customers/:id', ({ params }) => staff.getCustomer(params.id)],
  ['POST', '/api/staff/customers/:id/lock', ({ params, body }) => staff.lockUser(params.id, body.reason)],
  ['POST', '/api/staff/customers/:id/unlock', ({ params }) => staff.unlockUser(params.id)],
  ['GET', '/api/staff/dashboard', () => stats.getDashboard()],
  ['GET', '/api/staff/dashboard/sales', ({ query }) => stats.getDashboardSales(query)],
  ['GET', '/api/staff/statistics', ({ query }) => stats.getStatistics(query)],

  // ---------- Admin ----------
  ['GET', '/api/admin/staffs', ({ query }) => admin.listStaffs(query)],
  ['GET', '/api/admin/staffs/:id', ({ params }) => admin.getStaff(params.id)],
  ['POST', '/api/admin/staffs', ({ body }) => admin.saveStaff({ ...body, userId: null })],
  ['PUT', '/api/admin/staffs/:id', ({ params, body }) => admin.saveStaff({ ...body, userId: params.id })],
  ['POST', '/api/admin/staffs/:id/lock', ({ params, body }) => admin.setStaffStatus(params.id, false, body.reason)],
  ['POST', '/api/admin/staffs/:id/unlock', ({ params }) => admin.setStaffStatus(params.id, true)],
  ['GET', '/api/admin/compensation-template', () => admin.getCompensationTemplate()],
  ['PUT', '/api/admin/compensation-template', ({ body }) => admin.updateCompensationTemplate(body)],
  ['GET', '/api/admin/compensation-promotions', () => admin.listCompensationPromotions()],
  ['PUT', '/api/admin/compensation-promotions/:id', ({ params, body }) => admin.updateCompensationPromotion({ ...body, promotionId: params.id })],
];
