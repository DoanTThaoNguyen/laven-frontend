export const checkoutDemoUserId = 'USRDEMO_CHECKOUT';

export function seedCheckoutDemo(db) {
  if (db.checkoutDemoSeeded) return db;

  db.users.push({
    userId: checkoutDemoUserId, email: 'laven.checkout.demo@gmail.com', fullName: 'Khách thử ưu đãi',
    phone: '0900000000', city: 'Hà Nội', ward: 'Phường Hoàn Kiếm', addressLine: '1 Đường Mẫu',
    role: 'CUSTOMER', status: true, pendingLock: false,
  });
  db.carts ??= {};
  db.carts[checkoutDemoUserId] = [{ variantId: 'VAR2025110815525585', colorId: '#87CEEB', quantity: 1 }];

  const codes = [
    { code: 'DEMOORDER50', name: 'Giảm 50.000đ cho đơn hàng mẫu', applyType: 'ORDER', discountValue: 50000, minOrderValue: 100000 },
    { code: 'DEMOSHIP20', name: 'Giảm 20.000đ phí vận chuyển mẫu', applyType: 'SHIPPING', discountValue: 20000, minOrderValue: 0 },
    { code: 'DEMOHIGH50', name: 'Mã mẫu chưa đủ giá trị đơn', applyType: 'ORDER', discountValue: 50000, minOrderValue: 100000000 },
    { code: 'DEMOHAND30', name: 'Mã mẫu nhập tay', applyType: 'ORDER', discountValue: 30000, minOrderValue: 0, manualEntryOnly: true },
  ];
  db.promotions.push(...codes.map((code) => ({
    promotionId: `PRM_${code.code}`, customerId: checkoutDemoUserId, status: true,
    startDate: '2020-01-01', endDate: '2099-12-31', discountType: 'FIXED_AMOUNT',
    ...code,
  })));
  db.checkoutDemoSeeded = true;
  return db;
}
