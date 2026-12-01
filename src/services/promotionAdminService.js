// [TV2] Quản lý khuyến mãi công khai: UC29 – khớp PromotionController
//   GET  /api/staff/promotions          → PromotionResponse[] (không nhận bộ lọc, giao diện tự lọc)
//   GET  /api/staff/promotions/{id}
//   POST /api/staff/promotions          body: PromotionRequest
//   PUT  /api/staff/promotions/{id}     body: PromotionRequest (bật/tắt cũng gửi qua đây bằng trường status)
import http from '../api/http.js';

const num = (v) => (v === '' || v == null ? null : Number(v));

/** Form trên giao diện → PromotionRequest (đúng tên trường, số là số, ô trống là null) */
export function toPromotionRequest(f) {
  const isProduct = f.applyType === 'PRODUCT';
  return {
    name: f.name,
    description: f.description || null,
    applyType: f.applyType,
    code: isProduct ? null : (f.code || '').trim().toUpperCase() || null, // ORDER/SHIPPING: trống khi tạo thì backend tự sinh
    discountType: f.discountType,
    discountValue: num(f.discountValue),
    // PRODUCT không có ô "Giá trị đơn tối thiểu": không gửi giá trị cũ còn sót lại khi đổi loại khuyến mãi
    minOrderValue: isProduct ? null : num(f.minOrderValue),
    maxDiscountValue: num(f.maxDiscountValue),
    startDate: f.startDate || null,
    endDate: f.endDate || null,
    status: f.status ?? null,
    maxOrderUsage: isProduct ? null : num(f.maxOrderUsage),
    brands: isProduct ? f.brands || [] : [],
    categoryIds: isProduct ? f.categoryIds || [] : [],
    productIds: isProduct ? f.productIds || [] : [],
  };
}

export const listPromotions = () => http.get('/api/staff/promotions');
export const savePromotion = ({ promotionId, ...form }) => {
  const body = toPromotionRequest(form);
  return promotionId ? http.put(`/api/staff/promotions/${promotionId}`, body) : http.post('/api/staff/promotions', body);
};
/** Bật/tắt: backend không có API riêng → gửi lại toàn bộ khuyến mãi với status mới */
export const setPromotionStatus = (p, status) => savePromotion({ ...p, status });
