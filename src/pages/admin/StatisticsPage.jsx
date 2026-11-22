// [TV2] UC31 – THỐNG KÊ (quy trình 17): Doanh thu · Tồn kho & sắp hết hàng · Sản phẩm bán chạy · Khuyến mãi
// Lọc theo khoảng thời gian; tab + khoảng thời gian lưu trên URL (#/admin/statistics?tab=revenue&from=&to=)
import { useMemo, useState } from 'react';
import { Link, navigate, buildQuery } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, ErrorBox, Empty, ProductImage, Badge, usePaged, Pager } from '../../components/ui.jsx';
import { BarChart, HBarList, Delta, Kpi, short, pct, num } from '../../components/Charts.jsx';
import { getRevenueStats, getInventoryStats, getBestSellerStats, getPromotionStats } from '../../services/statisticsService.js';
import { getCategories } from '../../services/productService.js';
import { money, fmtDate, todayStr, APPLY_TYPE, discountText } from '../../utils/format.js';

const TABS = [
  { id: 'revenue', label: 'Doanh thu', icon: 'trend' },
  { id: 'inventory', label: 'Tồn kho & sắp hết hàng', icon: 'layers' },
  { id: 'best', label: 'Sản phẩm bán chạy', icon: 'award' },
  { id: 'promotions', label: 'Khuyến mãi', icon: 'tag' },
];

// ---------- Khoảng thời gian ----------
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function presets() {
  const n = new Date();
  const y = n.getFullYear(), m = n.getMonth();
  const daysAgo = (k) => ymd(new Date(y, m, n.getDate() - k));
  return [
    { id: '7d', label: '7 ngày', from: daysAgo(6), to: ymd(n) },
    { id: '30d', label: '30 ngày', from: daysAgo(29), to: ymd(n) },
    { id: 'tm', label: 'Tháng này', from: ymd(new Date(y, m, 1)), to: ymd(n) },
    { id: 'lm', label: 'Tháng trước', from: ymd(new Date(y, m - 1, 1)), to: ymd(new Date(y, m, 0)) },
    { id: '3m', label: '3 tháng', from: ymd(new Date(y, m - 2, 1)), to: ymd(n) },
    { id: '6m', label: '6 tháng', from: ymd(new Date(y, m - 5, 1)), to: ymd(n) },
    { id: 'ty', label: 'Năm nay', from: `${y}-01-01`, to: ymd(n) },
    { id: '12m', label: '12 tháng', from: ymd(new Date(y, m - 11, 1)), to: ymd(n) },
  ];
}

function PeriodBar({ from, to, onChange }) {
  const list = presets();
  const cur = list.find((p) => p.from === from && p.to === to);
  return (
    <div className="period-bar">
      <Icon name="clock" size={16} />
      <div className="chips">
        {list.map((p) => <button key={p.id} className={`chip ${cur?.id === p.id ? 'active' : ''}`} onClick={() => onChange(p.from, p.to)}>{p.label}</button>)}
      </div>
      <div className="row" style={{ gap: 6, marginLeft: 'auto' }}>
        <input type="date" className="input" value={from} max={to} onChange={(e) => e.target.value && onChange(e.target.value, to)} />
        <span className="muted">→</span>
        <input type="date" className="input" value={to} min={from} max={todayStr()} onChange={(e) => e.target.value && onChange(from, e.target.value)} />
      </div>
    </div>
  );
}

export default function StatisticsPage({ query }) {
  const def = presets().find((p) => p.id === '6m');
  const tab = TABS.some((t) => t.id === query.tab) ? query.tab : 'revenue';
  const from = query.from || def.from;
  const to = query.to || def.to;
  const go = (patch) => navigate('/admin/statistics' + buildQuery({ tab, from, to, ...patch }));
  const cats = useAsync(() => getCategories(), []);
  const timed = tab !== 'inventory';

  return (
    <AdminLayout title="Thống kê">
      <div className="card mb-16">
        <div className="tabs" style={{ padding: '0 12px' }}>
          {TABS.map((t) => (
            <button key={t.id} className={`tab ${tab === t.id ? 'active' : ''}`} onClick={() => go({ tab: t.id })}>
              <span className="row" style={{ gap: 8 }}><Icon name={t.icon} size={16} />{t.label}</span>
            </button>
          ))}
        </div>
        {timed
          ? <PeriodBar from={from} to={to} onChange={(f, t) => go({ from: f, to: t })} />
          : <div className="period-bar small muted"><Icon name="info" size={16} /> Tồn kho tính tại thời điểm hiện tại (không phụ thuộc khoảng thời gian).</div>}
      </div>

      {tab === 'revenue' && <RevenueTab from={from} to={to} />}
      {tab === 'inventory' && <InventoryTab cats={cats.data || []} />}
      {tab === 'best' && <BestSellerTab from={from} to={to} cats={cats.data || []} />}
      {tab === 'promotions' && <PromotionTab from={from} to={to} />}
    </AdminLayout>
  );
}

const Loading = ({ q, children }) => (q.loading ? <Spinner /> : q.error ? <ErrorBox error={q.error} /> : children(q.data));
const PALETTE = ['var(--navy-700)', 'var(--accent)', 'var(--success)', 'var(--info)', 'var(--warning)', 'var(--danger)'];

// ======================= DOANH THU =======================
function RevenueTab({ from, to }) {
  const q = useAsync(() => getRevenueStats({ from, to }), [from, to]);
  return (
    <Loading q={q}>{(r) => {
      const s = r.summary;
      return (
        <div className="stack" style={{ gap: 20 }}>
          <div className="grid-4">
            <Kpi icon="trend" label="Doanh thu thuần" value={money(s.revenue)} sub="so với kỳ trước"><Delta cur={s.revenue} prev={s.prevRevenue} /></Kpi>
            <Kpi icon="receipt" label="Đơn đã chốt sổ" value={num(s.orders)} sub="so với kỳ trước"><Delta cur={s.orders} prev={s.prevOrders} /></Kpi>
            <Kpi icon="bag" label="Giá trị trung bình / đơn" value={money(s.avgOrderValue)} sub="doanh thu thuần ÷ số đơn" />
            <Kpi icon="refresh" tone="danger" label="Đã hoàn tiền" value={money(s.refunded)} sub={`${pct(s.refunded, s.gross)} tổng tiền đơn`} />
          </div>

          <div className="card">
            <div className="card-header">
              <div><h3>Doanh thu theo {r.unit === 'day' ? 'ngày' : 'tháng'}</h3><div className="xs muted">{fmtDate(r.from)} – {fmtDate(r.to)} · chỉ tính đơn đã chốt sổ (hết hạn trả hàng)</div></div>
              <span className="badge badge-info plain">Kỳ trước: {fmtDate(s.prevFrom)} – {fmtDate(s.prevTo)} · {short(s.prevRevenue)}</span>
            </div>
            <div className="card-body">
              {s.orders === 0 ? <Empty icon="chart" title="Chưa có đơn chốt sổ trong khoảng thời gian này" />
                : <BarChart data={r.series.map((x) => ({ key: x.key, label: x.label, value: x.revenue, title: `${x.label}: ${money(x.revenue)} · ${x.orders} đơn${x.refunded ? ` · hoàn ${money(x.refunded)}` : ''}` }))} />}
            </div>
          </div>

          <div className="grid-3">
            <div className="card">
              <div className="card-header"><h3>Cơ cấu doanh thu</h3></div>
              <div className="card-body waterfall">
                <div className="row-between"><span>Tiền hàng</span><span>{money(s.productTotal)}</span></div>
                <div className="row-between"><span>+ Phí vận chuyển</span><span>{money(s.shippingFee)}</span></div>
                <div className="row-between"><span>− Giảm giá (mã đơn, mã ship)</span><span className="text-danger">−{money(s.discount)}</span></div>
                <div className="row-between"><span>− Tiền đã hoàn</span><span className="text-danger">−{money(s.refunded)}</span></div>
                <div className="row-between"><span>Doanh thu thuần</span><span>{money(s.revenue)}</span></div>
              </div>
            </div>
            <div className="card">
              <div className="card-header"><h3>Theo loại sản phẩm</h3><span className="xs muted">tiền hàng sau trả</span></div>
              <div className="card-body">
                <HBarList items={r.byCategory.map((c, i) => ({ key: c.categoryId, label: `${c.categoryName} · ${num(c.qty)} sp`, value: c.revenue, text: short(c.revenue), color: PALETTE[i % PALETTE.length] }))} />
              </div>
            </div>
            <div className="card">
              <div className="card-header"><h3>Theo phương thức thanh toán</h3></div>
              <div className="card-body stack" style={{ gap: 18 }}>
                <HBarList items={r.byPaymentMethod.map((p, i) => ({ key: p.method, label: `${p.method === 'COD' ? 'COD' : 'Chuyển khoản'} · ${p.orders} đơn`, value: p.revenue, text: short(p.revenue), color: PALETTE[i] }))} />
                <div className="alert alert-info small" style={{ margin: 0 }}>
                  <Icon name="clock" size={16} /> <span>Doanh thu <b>tạm tính</b>: {money(s.provisional)} – đơn đã hoàn thành nhưng còn trong 7 ngày trả hàng, chưa cộng vào doanh thu.</span>
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header"><h3>Chi tiết theo {r.unit === 'day' ? 'ngày' : 'tháng'}</h3></div>
            <div className="table-wrap" style={{ maxHeight: 420, overflow: 'auto' }}>
              <table className="table">
                <thead><tr><th>{r.unit === 'day' ? 'Ngày' : 'Tháng'}</th><th className="num">Số đơn</th><th className="num">Đã hoàn</th><th className="num">Doanh thu thuần</th><th className="num">Tỉ trọng</th></tr></thead>
                <tbody>
                  {[...r.series].reverse().map((x) => (
                    <tr key={x.key}>
                      <td className="bold">{r.unit === 'day' ? fmtDate(x.key) : x.label.replace('T', 'Tháng ').replace('/', '/20')}</td>
                      <td className="num">{x.orders}</td>
                      <td className="num muted">{x.refunded ? money(x.refunded) : '—'}</td>
                      <td className="num bold">{money(x.revenue)}</td>
                      <td className="num muted">{pct(x.revenue, s.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }}</Loading>
  );
}

// ======================= TỒN KHO =======================
function InventoryTab({ cats }) {
  const [threshold, setThreshold] = useState(5);
  const [category, setCategory] = useState('');
  const [onlyOut, setOnlyOut] = useState(false);
  const q = useAsync(() => getInventoryStats({ threshold, category }), [threshold, category]);
  const list = useMemo(() => (q.data ? q.data.lowStock.filter((l) => !onlyOut || l.stock === 0) : null), [q.data, onlyOut]);
  const paged = usePaged(list, 12);

  return (
    <Loading q={q}>{(r) => {
      const s = r.summary;
      return (
        <div className="stack" style={{ gap: 20 }}>
          <div className="grid-4">
            <Kpi icon="layers" label="Tổng tồn kho" value={num(s.units)} sub={`${num(s.skus)} biến thể – màu · ${s.products} sản phẩm đang bán`} />
            <Kpi icon="bank" label="Giá trị tồn (giá bán)" value={short(s.stockValue)} sub={`Theo giá nhập: ${short(s.costValue)}`} />
            <Kpi icon="alert" tone="danger" label="Hết hàng" value={num(s.outOfStock)} sub="biến thể – màu có tồn = 0" />
            <Kpi icon="clock" tone="warning" label={`Sắp hết (1–${r.threshold})`} value={num(s.lowStock)} sub="nên nhập thêm hàng" />
          </div>

          <div className="card">
            <div className="card-header"><h3>Tồn kho theo loại sản phẩm</h3></div>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Loại</th><th className="num">Biến thể – màu</th><th className="num">Số lượng tồn</th><th className="num">Giá trị (giá bán)</th><th className="num">Sắp hết / hết</th><th style={{ width: '28%' }}>Tỉ trọng giá trị</th></tr></thead>
                <tbody>
                  {r.byCategory.map((c, i) => (
                    <tr key={c.categoryId}>
                      <td className="bold">{c.categoryName}</td>
                      <td className="num">{num(c.skus)}</td>
                      <td className="num">{num(c.units)}</td>
                      <td className="num bold">{money(c.value)}</td>
                      <td className="num">{c.low ? <Badge tone="warning" plain>{c.low}</Badge> : '—'}</td>
                      <td><div className="row" style={{ gap: 8 }}><div className="hbar flex-1"><div style={{ width: `${s.stockValue ? (c.value / s.stockValue) * 100 : 0}%`, background: PALETTE[i % PALETTE.length] }} /></div><span className="xs muted" style={{ width: 44 }}>{pct(c.value, s.stockValue)}</span></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div><h3>Sắp hết hàng</h3><div className="xs muted">Sắp xếp theo tồn kho tăng dần · "Còn bán được" ước tính theo tốc độ bán 30 ngày qua</div></div>
            </div>
            <div className="toolbar">
              <label className="small muted">Ngưỡng</label>
              <select className="select" value={threshold} onChange={(e) => setThreshold(Number(e.target.value))}>
                {[0, 3, 5, 10, 20].map((n) => <option key={n} value={n}>{n === 0 ? 'Chỉ hết hàng (= 0)' : `Tồn ≤ ${n}`}</option>)}
              </select>
              <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Mọi loại sản phẩm</option>
                {cats.map((c) => <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>)}
              </select>
              <label className="checkbox small"><input type="checkbox" checked={onlyOut} onChange={(e) => setOnlyOut(e.target.checked)} /> Chỉ hiện hết hàng</label>
              <span className="muted small" style={{ marginLeft: 'auto' }}>{list.length} biến thể – màu</span>
            </div>
            {!list.length ? <Empty icon="layers" title="Không có biến thể nào dưới ngưỡng" /> : (
              <>
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>Sản phẩm</th><th>Phân loại</th><th className="num">Tồn kho</th><th className="num">Bán 30 ngày</th><th className="num">Còn bán được</th><th /></tr></thead>
                    <tbody>
                      {paged.items.map((l) => (
                        <tr key={l.variantId + l.colorId}>
                          <td><div className="prod-cell"><div className="thumb"><ProductImage product={l.product} color={l.colorId} /></div><div><div className="bold small">{l.product.brand} {l.product.productName}</div><div className="xs muted">{l.product.categoryName}</div></div></div></td>
                          <td className="small"><span className="row" style={{ gap: 6 }}><span className="swatch sm" style={{ background: l.colorId }} />{l.size} · {l.colorName}</span></td>
                          <td className="num"><Badge tone={l.stock === 0 ? 'danger' : 'warning'} plain>{l.stock === 0 ? 'Hết hàng' : l.stock}</Badge></td>
                          <td className="num">{l.sold30 || '—'}</td>
                          <td className="num small">{l.stock === 0 ? <span className="text-danger bold">Đã hết</span> : l.daysLeft == null ? <span className="muted">Chưa có lượt bán</span> : <span className={l.daysLeft <= 7 ? 'text-danger bold' : ''}>~{l.daysLeft} ngày</span>}</td>
                          <td className="num"><Link to={`/admin/inventory?product=${l.product.productId}`} className="btn btn-outline btn-sm">Nhập kho</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager p={paged} />
              </>
            )}
          </div>
        </div>
      );
    }}</Loading>
  );
}

// ======================= BÁN CHẠY =======================
function BestSellerTab({ from, to, cats }) {
  const [category, setCategory] = useState('');
  const [limit, setLimit] = useState(20);
  const [by, setBy] = useState('qty');
  const q = useAsync(() => getBestSellerStats({ from, to, category, limit: 100 }), [from, to, category]);

  return (
    <Loading q={q}>{(r) => {
      const items = [...r.items].sort((a, b) => b[by] - a[by]).slice(0, limit);
      const max = Math.max(1, ...items.map((x) => x[by]));
      const top = items[0];
      return (
        <div className="stack" style={{ gap: 20 }}>
          <div className="grid-4">
            <Kpi icon="bag" label="Sản phẩm đã bán" value={num(r.totalQty)} sub="đã trừ hàng khách trả" />
            <Kpi icon="trend" label="Doanh thu tiền hàng" value={short(r.totalRevenue)} sub={money(r.totalRevenue)} />
            <Kpi icon="box" label="Số mẫu có lượt bán" value={num(r.productCount)} sub="sản phẩm khác nhau" />
            <Kpi icon="award" tone="accent" label="Bán chạy nhất" value={top ? num(top.qty) : '—'} sub={top ? `${top.product.brand} ${top.product.productName} · ${pct(top.qty, r.totalQty)} tổng` : 'Chưa có'} />
          </div>

          <div className="card">
            <div className="toolbar">
              <div className="chips">
                <button className={`chip ${by === 'qty' ? 'active' : ''}`} onClick={() => setBy('qty')}>Theo số lượng</button>
                <button className={`chip ${by === 'revenue' ? 'active' : ''}`} onClick={() => setBy('revenue')}>Theo doanh thu</button>
              </div>
              <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Mọi loại sản phẩm</option>
                {cats.map((c) => <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>)}
              </select>
              <select className="select" value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                {[10, 20, 50].map((n) => <option key={n} value={n}>Top {n}</option>)}
              </select>
              <span className="muted small" style={{ marginLeft: 'auto' }}>Đơn chốt sổ {fmtDate(r.from)} – {fmtDate(r.to)}</span>
            </div>
            {!items.length ? <Empty icon="award" title="Chưa có sản phẩm bán ra trong khoảng thời gian này" /> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th style={{ width: 50 }}>#</th><th>Sản phẩm</th><th style={{ width: '22%' }}>{by === 'qty' ? 'Đã bán' : 'Doanh thu'}</th><th className="num">{by === 'qty' ? 'Doanh thu' : 'Đã bán'}</th><th className="num">Số đơn</th><th className="num">Tồn hiện tại</th><th className="num">Tỉ trọng</th></tr></thead>
                  <tbody>
                    {items.map((x, i) => (
                      <tr key={x.product.productId}>
                        <td><span className={`rank ${i < 3 ? 'r' + (i + 1) : ''}`}>{i + 1}</span></td>
                        <td><Link to={`/admin/products/${x.product.productId}`} className="prod-cell"><div className="thumb"><ProductImage product={x.product} /></div><div><div className="bold small">{x.product.brand} {x.product.productName}</div><div className="xs muted">{x.product.categoryName}{!x.product.status && ' · ngừng bán'}</div></div></Link></td>
                        <td><div className="row" style={{ gap: 8 }}><div className="hbar flex-1"><div style={{ width: `${(x[by] / max) * 100}%` }} /></div><b className="small nowrap">{by === 'qty' ? num(x.qty) : short(x.revenue)}</b></div></td>
                        <td className="num">{by === 'qty' ? money(x.revenue) : num(x.qty)}</td>
                        <td className="num">{x.orders}</td>
                        <td className="num">{x.stock <= 5 ? <Badge tone={x.stock ? 'warning' : 'danger'} plain>{x.stock}</Badge> : num(x.stock)}</td>
                        <td className="num muted">{by === 'qty' ? pct(x.qty, r.totalQty) : pct(x.revenue, r.totalRevenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      );
    }}</Loading>
  );
}

// ======================= KHUYẾN MÃI =======================
function promoState(p) {
  const t = todayStr();
  if (!p.status) return { label: 'Đang tắt', tone: 'neutral' };
  if (p.startDate > t) return { label: 'Sắp diễn ra', tone: 'info' };
  if (p.endDate < t) return { label: 'Đã kết thúc', tone: 'neutral' };
  return { label: 'Đang chạy', tone: 'success' };
}

function PromotionTab({ from, to }) {
  const q = useAsync(() => getPromotionStats({ from, to }), [from, to]);
  const [type, setType] = useState('');
  const [showComp, setShowComp] = useState(false);

  return (
    <Loading q={q}>{(r) => {
      const s = r.summary;
      const items = r.items.filter((p) => (!type || p.applyType === type) && (showComp || !p.isCompensation));
      return (
        <div className="stack" style={{ gap: 20 }}>
          <div className="grid-4">
            <Kpi icon="tag" tone="accent" label="Tổng tiền đã giảm" value={money(s.totalDiscount)} sub={`${fmtDate(r.from)} – ${fmtDate(r.to)}`} />
            <Kpi icon="receipt" label="Đơn có dùng khuyến mãi" value={`${num(s.ordersWithPromo)} / ${num(s.orders)}`} sub={`${pct(s.ordersWithPromo, s.orders)} số đơn (không tính đơn hủy)`} />
            <Kpi icon="star" tone="success" label="Chương trình đang chạy" value={num(s.activeNow)} sub="tính đến hôm nay" />
            <Kpi icon="gift" tone="warning" label="Mã bồi thường" value={`${s.compensationUsed} / ${s.compensationIssued}`} sub="đã dùng / đã cấp trong kỳ" />
          </div>

          <div className="split-2">
            <div className="card">
              <div className="card-header">
                <h3>Hiệu quả từng chương trình</h3>
                <label className="checkbox small"><input type="checkbox" checked={showComp} onChange={(e) => setShowComp(e.target.checked)} /> Gồm mã bồi thường</label>
              </div>
              <div className="toolbar">
                <div className="chips">
                  <button className={`chip ${!type ? 'active' : ''}`} onClick={() => setType('')}>Tất cả</button>
                  {Object.entries(APPLY_TYPE).map(([k, v]) => <button key={k} className={`chip ${type === k ? 'active' : ''}`} onClick={() => setType(k)}>{v}</button>)}
                </div>
                <span className="muted small" style={{ marginLeft: 'auto' }}>{items.length} chương trình</span>
              </div>
              {!items.length ? <Empty icon="tag" title="Không có chương trình khuyến mãi trong khoảng thời gian này" /> : (
                <div className="table-wrap" style={{ maxHeight: 560, overflow: 'auto' }}>
                  <table className="table">
                    <thead><tr><th>Chương trình</th><th>Mức giảm</th><th className="num">Lượt dùng</th><th className="num">Tiền đã giảm</th><th className="num">Doanh thu đơn</th><th>Trạng thái</th></tr></thead>
                    <tbody>
                      {items.map((p) => {
                        const st = promoState(p);
                        return (
                          <tr key={p.promotionId}>
                            <td>
                              <div className="bold small">{p.name}</div>
                              <div className="xs muted">{p.code ? <span className="mono">{p.code}</span> : APPLY_TYPE[p.applyType]} · {fmtDate(p.startDate)} – {fmtDate(p.endDate)}</div>
                            </td>
                            <td className="small">{discountText(p)}</td>
                            <td className="num">{p.uses || <span className="muted">0</span>}</td>
                            <td className="num bold">{p.discountTotal ? money(p.discountTotal) : '—'}</td>
                            <td className="num">{p.revenue ? short(p.revenue) : '—'}</td>
                            <td><Badge tone={st.tone}>{st.label}</Badge></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="stat-note">"Doanh thu đơn" = tổng tiền các đơn (hoặc dòng sản phẩm) có áp dụng chương trình, tính theo ngày đặt đơn.</div>
            </div>

            <div className="stack" style={{ gap: 16 }}>
              <div className="card">
                <div className="card-header"><h3>Tiền giảm theo loại</h3></div>
                <div className="card-body">
                  <HBarList items={[
                    { key: 'PRODUCT', label: 'Giảm giá sản phẩm', value: s.byType.PRODUCT, text: money(s.byType.PRODUCT), color: 'var(--accent)' },
                    { key: 'ORDER', label: 'Mã giảm đơn hàng', value: s.byType.ORDER, text: money(s.byType.ORDER), color: 'var(--navy-700)' },
                    { key: 'SHIPPING', label: 'Mã giảm phí ship', value: s.byType.SHIPPING, text: money(s.byType.SHIPPING), color: 'var(--info)' },
                  ]} />
                </div>
              </div>
              <div className="card">
                <div className="card-header"><h3>Top 5 giảm nhiều nhất</h3></div>
                <div className="card-body">
                  <HBarList total={s.totalDiscount} items={r.items.filter((p) => p.discountTotal > 0).slice(0, 5).map((p, i) => ({ key: p.promotionId, label: p.name, value: p.discountTotal, text: short(p.discountTotal), color: PALETTE[i] }))} />
                </div>
              </div>
              <Link to="/admin/promotions" className="btn btn-outline">Quản lý khuyến mãi <Icon name="chevronRight" size={16} /></Link>
            </div>
          </div>
        </div>
      );
    }}</Loading>
  );
}
