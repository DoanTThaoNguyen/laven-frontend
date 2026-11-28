// [TV2] Spring AI – Tìm kiếm ngữ nghĩa (#/ai-search?query=...)
// Khách gõ câu tự nhiên ("vali nhẹ đi công tác 3 ngày"), backend đổi câu thành vector (Gemini embedding)
// rồi tìm sản phẩm gần nghĩa nhất trong bảng product_vectors (cosine). Có lọc loại sản phẩm và khoảng giá.
import { useState } from 'react';
import { navigate, buildQuery } from '../../router.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, ErrorBox, Empty } from '../../components/ui.jsx';
import { AiProductCard } from '../../components/SimilarProducts.jsx';
import { semanticSearch, reindexProducts } from '../../services/aiService.js';
import { getCategories } from '../../services/productService.js';
import { useAuth, useToast } from '../../store/hooks.js';

const EXAMPLES = [
  'Vali nhẹ, bền để đi công tác vài ngày',
  'Balo đựng laptop đi học chống nước',
  'Túi xách nữ thanh lịch đi làm',
  'Vali size lớn cho gia đình đi du lịch dài ngày',
];

export default function AiSearchPage({ query }) {
  const f = { query: query.query || '', categoryId: query.categoryId || '', minPrice: query.minPrice || '', maxPrice: query.maxPrice || '' };
  const [form, setForm] = useState(f);
  const cats = useAsync(() => getCategories(), []);
  const res = useAsync(() => (f.query.trim() ? semanticSearch({ ...f, topK: 12 }) : Promise.resolve(null)), [JSON.stringify(f)]);
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const go = (patch) => navigate('/ai-search' + buildQuery({ ...form, ...patch }));
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function reindex() {
    setBusy(true);
    try { const r = await reindexProducts(); toast.success(r?.message || 'Đã tạo lại chỉ mục AI cho sản phẩm'); res.reload(); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="container page">
      <div className="row-between mb-16" style={{ alignItems: 'flex-end' }}>
        <div>
          <h1 className="page-title mb-0">Tìm kiếm thông minh</h1>
          <p className="page-sub mb-0">Mô tả nhu cầu bằng lời của bạn, LAVEN tìm sản phẩm có ý nghĩa gần nhất – không cần đúng từ khóa.</p>
        </div>
        {isAdmin && (
          <button className="btn btn-outline btn-sm" disabled={busy} onClick={reindex} title="POST /api/admin/ai/reindex">
            <Icon name="refresh" size={16} /> {busy ? 'Đang tạo chỉ mục…' : 'Tạo lại chỉ mục AI'}
          </button>
        )}
      </div>

      <form className="card mb-16" onSubmit={(e) => { e.preventDefault(); go({}); }}>
        <div className="card-body stack" style={{ gap: 12 }}>
          <div className="row" style={{ gap: 8 }}>
            <input className="input flex-1" style={{ height: 46, fontSize: 15 }} placeholder="Ví dụ: vali nhẹ, bền để đi công tác vài ngày" value={form.query} onChange={set('query')} />
            <button className="btn btn-primary" style={{ height: 46 }} disabled={!form.query.trim()}><Icon name="search" size={18} /> Tìm</button>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <select className="select" style={{ width: 200 }} value={form.categoryId} onChange={set('categoryId')}>
              <option value="">Mọi loại sản phẩm</option>
              {cats.data?.map((c) => <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>)}
            </select>
            <input className="input" type="number" min="0" step="50000" style={{ width: 150 }} placeholder="Giá từ (đ)" value={form.minPrice} onChange={set('minPrice')} />
            <span className="muted">→</span>
            <input className="input" type="number" min="0" step="50000" style={{ width: 150 }} placeholder="Giá đến (đ)" value={form.maxPrice} onChange={set('maxPrice')} />
            <span className="xs muted" style={{ marginLeft: 'auto' }}>Giá lọc theo giá sau khuyến mãi</span>
          </div>
        </div>
      </form>

      {!f.query.trim() ? (
        <div className="card"><div className="card-body">
          <div className="small muted mb-8">Thử một trong các câu sau:</div>
          <div className="chips">{EXAMPLES.map((x) => <button key={x} type="button" className="chip" onClick={() => { setForm({ ...form, query: x }); go({ query: x }); }}>{x}</button>)}</div>
        </div></div>
      ) : res.loading ? <Spinner /> : res.error ? <ErrorBox error={res.error} /> : !res.data?.length ? (
        <div className="card"><Empty icon="search" title="Không tìm thấy sản phẩm đủ giống">
          <p>Hãy mô tả khác đi hoặc bỏ bớt bộ lọc giá / loại sản phẩm.</p>
        </Empty></div>
      ) : (
        <>
          <div className="small muted mb-16">{res.data.length} sản phẩm phù hợp với “{f.query}”, xếp theo độ giống giảm dần.</div>
          <div className="grid-4">{res.data.map((it) => <AiProductCard key={it.product.productId} item={it} />)}</div>
        </>
      )}
    </div>
  );
}
