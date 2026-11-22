// [TV2] Spring AI – tìm kiếm ngữ nghĩa + sản phẩm tương tự (AiSearchController, AiAdminController)
//   GET  /api/public/ai/search?query=&categoryId=&minPrice=&maxPrice=&topK=   (SemanticSearchRequest)
//   GET  /api/public/products/{id}/similar?topK=
//   POST /api/admin/ai/reindex                                                (chỉ ADMIN)
// Kết quả: SemanticSearchResponse – mỗi Item có product (ProductResponse), finalPrice, stock, score
//
// ⚠ Tên tham số / trường lấy theo ghi chú "TV1_SpringAI_quyet-dinh-va-tien-do.md".
//   Nếu SemanticSearchRequest/Response trong code đặt tên khác thì CHỈ cần sửa file này.
import http from '../api/http.js';

const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null));

/** Đổi kết quả backend thành danh sách { product, finalPrice, stock, score } – chấp nhận cả mảng lẫn { items } */
export function toAiItems(res) {
  const list = Array.isArray(res) ? res : res?.items || res?.results || [];
  return list.map((it) => {
    const product = it.product || it;
    return {
      product,
      finalPrice: it.finalPrice ?? product.finalPrice ?? product.salePrice ?? 0,
      salePrice: product.salePrice ?? it.finalPrice ?? 0,
      stock: it.stock ?? null,
      score: typeof it.score === 'number' ? it.score : null, // 0..1, độ giống theo cosine
    };
  });
}

/** topK 1..20 (giới hạn ở backend) */
export const semanticSearch = async ({ query, categoryId, minPrice, maxPrice, topK = 12 }) =>
  toAiItems(await http.get('/api/public/ai/search', { params: clean({ query, categoryId, minPrice, maxPrice, topK }) }));

export const getSimilarProducts = async (productId, topK = 4) =>
  toAiItems(await http.get(`/api/public/products/${productId}/similar`, { params: { topK } }));

/** Admin: tạo lại toàn bộ chỉ mục vector (bảng product_vectors) */
export const reindexProducts = () => http.post('/api/admin/ai/reindex');
