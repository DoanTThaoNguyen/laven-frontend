// [TV2] Giả lập Spring AI (AiSearchController, AiAdminController) – CHỈ để dựng giao diện.
// Backend thật dùng Gemini embedding + vector store MariaDB (cosine). Ở đây "độ giống" được giả lập
// bằng tỉ lệ từ trùng nhau giữa câu tìm và mô tả sản phẩm, nên kết quả chỉ mang tính minh họa.
import { db, byId, fail, productView, requireRole } from '../store.js';
import { currentUser } from '../session.js';

const MIN_SIMILARITY = 0.55; // giống app.ai.min-similarity của backend
const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
const words = (s) => new Set(norm(s).split(/[^a-z0-9]+/).filter((w) => w.length > 1));
const sellable = (p) => p.status && byId.category(p.categoryId)?.status;
const textOf = (p) => [p.productName, p.brand, byId.category(p.categoryId)?.categoryName, p.material, p.origin, p.description, p.waterResistance, p.wheel, p.zipper].join(' ');

/** Item giống SemanticSearchResponse.Item: product (ProductResponse), finalPrice, stock, score */
function toItem(p, score) {
  const v = productView(p);
  return {
    product: {
      productId: p.productId, productName: p.productName, categoryId: p.categoryId, categoryName: v.categoryName,
      brand: p.brand, origin: p.origin, material: p.material, salePrice: v.salePrice, description: p.description,
      waterResistance: p.waterResistance, wheel: p.wheel, zipper: p.zipper, warranty: p.warranty, maxQuantityPerOrder: p.maxQuantityPerOrder,
    },
    finalPrice: v.finalPrice,
    stock: v.totalStock,
    score: Math.round(score * 1000) / 1000,
  };
}

function rank(queryText, candidates) {
  const q = words(queryText);
  if (!q.size) return [];
  return candidates
    .map((p) => {
      const t = words(textOf(p));
      const hit = [...q].filter((w) => t.has(w)).length;
      return { p, score: hit ? 0.5 + 0.5 * (hit / q.size) : 0 };
    })
    .filter((x) => x.score >= MIN_SIMILARITY)
    .sort((a, b) => b.score - a.score);
}

/** GET /api/public/ai/search?query=&categoryId=&minPrice=&maxPrice=&topK= */
export async function search(q = {}) {
  const query = (q.query || '').trim();
  if (!query) fail(400, 'Vui lòng nhập nội dung cần tìm');
  const topK = Number(q.topK) || 10;
  if (topK < 1 || topK > 20) fail(400, 'topK phải từ 1 đến 20');
  const min = q.minPrice ? Number(q.minPrice) : null;
  const max = q.maxPrice ? Number(q.maxPrice) : null;
  if (min != null && max != null && min > max) fail(400, 'Giá từ phải nhỏ hơn hoặc bằng giá đến');
  const candidates = db.products.filter(sellable).filter((p) => !q.categoryId || p.categoryId === q.categoryId);
  const items = rank(query, candidates)
    .map(({ p, score }) => toItem(p, score))
    .filter((it) => (min == null || it.finalPrice >= min) && (max == null || it.finalPrice <= max))
    .slice(0, topK);
  return { query, items };
}

/** GET /api/public/products/{id}/similar?topK= */
export async function similar(productId, q = {}) {
  const p = byId.product(productId);
  if (!p) fail(404, 'Không tìm thấy sản phẩm');
  const topK = Number(q.topK) || 4;
  const items = rank(textOf(p), db.products.filter(sellable).filter((x) => x.productId !== productId))
    .slice(0, topK)
    .map(({ p: x, score }) => toItem(x, Math.min(score, 0.97)));
  return { query: p.productName, items };
}

/** POST /api/admin/ai/reindex */
export async function reindex() {
  requireRole(currentUser(), 'ADMIN');
  const count = db.products.filter(sellable).length;
  return { message: `Đã tạo lại chỉ mục AI cho ${count} sản phẩm đang bán (dữ liệu mẫu)` };
}
