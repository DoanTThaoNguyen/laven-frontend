// [TV2] UC31 – THỐNG KÊ (quy trình 17) theo tháng – khớp GET /api/staff/statistics?year=&month=&top=
// Tab: Doanh thu · Tồn kho (tổng theo danh mục + sắp hết) · Sản phẩm bán chạy · Khuyến mãi. Tháng + tab lưu trên URL (#/admin/statistics?tab=revenue&ym=2026-11&top=10)
// Doanh thu chỉ tính đơn đã CHỐT SỔ trong tháng (finalizedAt): Σ(totalAmount − refundAmount).
import { Link, navigate, buildQuery } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, ErrorBox, Empty, Badge } from '../../components/ui.jsx';
import { BarChart, HBarList, Delta, Kpi, pct, num } from '../../components/Charts.jsx';
import { getStatistics, getMonthlyTrend } from '../../services/statisticsService.js';
import { money, todayStr, ORDER_STATUS, RETURN_TYPE } from '../../utils/format.js';

const TABS = [
  { id: 'revenue', label: 'Doanh thu', icon: 'trend' },
  { id: 'stock', label: 'Tồn kho', icon: 'layers' },
  { id: 'best', label: 'Sản phẩm bán chạy', icon: 'award' },
  { id: 'promo', label: 'Khuyến mãi', icon: 'tag' },
];
const APPLY_TYPE = { PRODUCT: 'Giảm sản phẩm', ORDER: 'Mã giảm đơn', SHIPPING: 'Mã giảm phí ship' };
const LOW_STOCK_THRESHOLD = 5; // cố định ở backend (StatisticsService)
// Bảng thống kê: viền giữa các ô và căn giữa cột số.
// Dùng style trực tiếp để thắng quy tắc chung .table th { text-align: left } (không sửa CSS dùng chung)
const cell = { border: '1px solid var(--border)' };
const mid = { textAlign: 'center' };
const boxed = { border: '1px solid var(--border)' };
const PALETTE = ['var(--navy-700)', 'var(--accent)', 'var(--success)', 'var(--info)', 'var(--warning)', 'var(--danger)', 'var(--navy-400)', 'var(--text-muted)'];

const thisMonth = () => todayStr().slice(0, 7); // 'yyyy-MM'
const split = (ym) => ({ year: Number(ym.slice(0, 4)), month: Number(ym.slice(5, 7)) });
const shiftMonth = (ym, k) => {
  const { year, month } = split(ym);
  const d = new Date(year, month - 1 + k, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const monthLabel = (ym) => `tháng ${Number(ym.slice(5, 7))}/${ym.slice(0, 4)}`;

export default function StatisticsPage({ query }) {
  const tab = TABS.some((t) => t.id === query.tab) ? query.tab : 'revenue';
  const ym = /^\d{4}-\d{2}$/.test(query.ym || '') ? query.ym : thisMonth();
  const top = Math.min(50, Math.max(1, Number(query.top) || 10));
  const go = (patch) => navigate('/admin/statistics' + buildQuery({ tab, ym, top, ...patch }));

  // Một lần gọi API trả đủ dữ liệu cho cả 3 tab của tháng đang chọn
  const q = useAsync(() => getStatistics({ ...split(ym), top }), [ym, top]);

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
        {tab === 'stock' ? (
          <div className="period-bar small muted"><Icon name="info" size={16} /> Tồn kho tính tại thời điểm hiện tại, chỉ tính sản phẩm và danh mục đang bán. Sắp hết: biến thể – màu còn ≤ {LOW_STOCK_THRESHOLD} sản phẩm.</div>
        ) : (
          <div className="period-bar">
            <Icon name="clock" size={16} />
            <button className="btn btn-ghost btn-sm" onClick={() => go({ ym: shiftMonth(ym, -1) })}><Icon name="chevronLeft" size={16} /></button>
            <input type="month" className="input" value={ym} max={thisMonth()} onChange={(e) => e.target.value && go({ ym: e.target.value })} />
            <button className="btn btn-ghost btn-sm" disabled={ym >= thisMonth()} onClick={() => go({ ym: shiftMonth(ym, 1) })}><Icon name="chevronRight" size={16} /></button>
            {ym !== thisMonth() && <button className="chip" onClick={() => go({ ym: thisMonth() })}>Tháng này</button>}
            {tab === 'best' && (
              <label className="row small" style={{ gap: 6, marginLeft: 'auto' }}>Hiển thị top
                <select className="select" style={{ width: 80 }} value={top} onChange={(e) => go({ top: e.target.value })}>
                  {[5, 10, 20, 50].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            )}
          </div>
        )}
      </div>

      {q.loading ? <Spinner /> : q.error ? <ErrorBox error={q.error} /> : (
        <>
          {tab === 'revenue' && <RevenueTab s={q.data} ym={ym} />}
          {tab === 'stock' && <StockTab byCategory={q.data.stockByCategory || []} list={q.data.lowStocks || []} />}
          {tab === 'best' && <BestSellerTab list={q.data.bestSellers || []} ym={ym} top={top} />}
          {tab === 'promo' && <PromotionTab p={q.data.promotionSummary} ym={ym} />}
        </>
      )}
    </AdminLayout>
  );
}

// ======================= DOANH THU =======================
function RevenueTab({ s, ym }) {
  // Gọi thêm 6 tháng gần nhất (cùng API) để vẽ xu hướng và so với tháng trước
  const trend = useAsync(() => getMonthlyTrend(s.year, s.month, 6), [s.year, s.month]);
  const prev = trend.data?.[trend.data.length - 2];
  const gross = s.finalizedRevenue + s.finalizedRefundAmount;
  const avg = s.finalizedOrderCount ? Math.round(s.finalizedRevenue / s.finalizedOrderCount) : 0;
  const statuses = Object.entries(s.orderCountByStatus || {});
  const totalOrders = statuses.reduce((a, [, v]) => a + v, 0);
  const returnCosts = s.returnCosts || [];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="grid-4">
        <Kpi icon="trend" label={`Doanh thu đã chốt ${monthLabel(ym)}`} value={money(s.finalizedRevenue)} sub="so với tháng trước">
          {prev && <Delta cur={s.finalizedRevenue} prev={prev.finalizedRevenue} />}
        </Kpi>
        <Kpi icon="receipt" label="Đơn đã chốt sổ" value={num(s.finalizedOrderCount)} sub={`TB ${money(avg)} / đơn`}>
          {prev && <Delta cur={s.finalizedOrderCount} prev={prev.finalizedOrderCount} />}
        </Kpi>
        <Kpi icon="refresh" tone="danger" label="Tiền hoàn đã trừ" value={money(s.finalizedRefundAmount)} sub={`${pct(s.finalizedRefundAmount, gross)} tổng tiền đơn`} />
        <Kpi icon="clock" tone="warning" label="Doanh thu tạm tính" value={money(s.provisionalRevenue)} sub={`${num(s.provisionalOrderCount)} đơn hoàn thành chưa chốt sổ (tính đến hôm nay, không theo tháng)`} />
      </div>

      <div className="card">
        <div className="card-header"><h3>Doanh thu đã chốt 6 tháng gần nhất</h3></div>
        <div className="card-body">
          {trend.loading ? <Spinner /> : trend.error ? <ErrorBox error={trend.error} /> : (
            <BarChart data={trend.data.map((m) => ({
              key: `${m.year}-${m.month}`, label: `T${m.month}/${String(m.year).slice(2)}`, value: m.finalizedRevenue,
              title: `Tháng ${m.month}/${m.year}: ${money(m.finalizedRevenue)} · ${m.finalizedOrderCount} đơn`,
            }))} />
          )}
        </div>
        <div className="stat-note">Đơn được chốt sổ khi hết 7 ngày đổi trả mà không có phiếu trả hàng, hoặc khi phiếu trả hàng kết thúc. "Tạm tính" chỉ để tham khảo, chưa phải doanh thu.</div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header"><h3>Đơn hàng theo trạng thái</h3><span className="muted small">đơn đặt trong {monthLabel(ym)} · {num(totalOrders)} đơn</span></div>
          <div className="card-body">
            <HBarList items={statuses.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v], i) => ({
              key: k, label: ORDER_STATUS[k]?.label || k, value: v, color: PALETTE[i % PALETTE.length],
            }))} empty={`Không có đơn đặt trong ${monthLabel(ym)}`} />
          </div>
        </div>
        <div className="card">
          <div className="card-header"><h3>Chi phí ship chiều về</h3><span className="muted small">{monthLabel(ym)}</span></div>
          <table className="table" style={boxed}>
            <thead><tr><th style={cell}>Loại phiếu</th><th style={{ ...cell, ...mid }}>Số phiếu</th><th style={{ ...cell, ...mid }}>Chi phí</th></tr></thead>
            <tbody>
              {returnCosts.map((r) => (
                <tr key={r.returnType}>
                  <td style={cell}>{RETURN_TYPE[r.returnType] || r.returnType}</td>
                  <td style={{ ...cell, ...mid }}>{num(r.recordCount)}</td>
                  <td className="bold" style={{ ...cell, ...mid }}>{money(r.totalReturnShippingCost)}</td>
                </tr>
              ))}
              <tr><td className="bold" style={cell}>Tổng</td><td style={{ ...cell, ...mid }}>{num(returnCosts.reduce((a, r) => a + r.recordCount, 0))}</td><td className="bold" style={{ ...cell, ...mid }}>{money(returnCosts.reduce((a, r) => a + r.totalReturnShippingCost, 0))}</td></tr>
            </tbody>
          </table>
          <div className="stat-note">Tính mọi phiếu giao thất bại và phiếu khách trả đã gửi hàng về (đang vận chuyển / đã nhận) tạo trong tháng.</div>
        </div>
      </div>
    </div>
  );
}

// ======================= TỒN KHO =======================
function StockTab({ byCategory, list }) {
  const out = list.filter((x) => x.stock <= 0).length;
  const total = byCategory.reduce((a, c) => a + c.totalStock, 0);
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="card">
        <div className="card-header"><h3>Tồn kho theo danh mục</h3><span className="muted small">tổng {num(total)} sản phẩm trong kho</span></div>
        {!byCategory.length ? <div className="card-body"><Empty icon="box" title="Chưa có dữ liệu tồn kho" /></div> : (
          <>
            {/* Chỉ dùng bảng (bỏ biểu đồ thanh trùng dữ liệu); thêm cột tỉ lệ thay cho phần trăm của biểu đồ */}
            <table className="table" style={boxed}>
              <thead><tr><th style={cell}>Danh mục</th><th style={{ ...cell, ...mid }}>Tổng tồn kho</th><th style={{ ...cell, ...mid }}>Tỉ lệ</th><th style={{ ...cell, ...mid }}>Số biến thể – màu</th><th style={{ ...cell, ...mid }}>Sắp hết</th><th style={{ ...cell, ...mid }}>Đã hết</th></tr></thead>
              <tbody>
                {byCategory.map((c) => (
                  <tr key={c.categoryId}>
                    <td className="bold" style={cell}>{c.categoryName}</td>
                    <td className="bold" style={{ ...cell, ...mid }}>{num(c.totalStock)}</td>
                    <td style={{ ...cell, ...mid }}>{pct(c.totalStock, total)}</td>
                    <td style={{ ...cell, ...mid }}>{num(c.variantColorCount)}</td>
                    <td style={{ ...cell, ...mid }}>{c.lowStockCount ? <Badge tone="warning">{num(c.lowStockCount)}</Badge> : 0}</td>
                    <td style={{ ...cell, ...mid }}>{c.outOfStockCount ? <Badge tone="danger">{num(c.outOfStockCount)}</Badge> : 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      <h3 className="mb-0">Sắp hết hàng</h3>
      <div className="grid-3">
        <Kpi icon="layers" label={`Biến thể – màu còn ≤ ${LOW_STOCK_THRESHOLD}`} value={num(list.length)} sub="nên nhập thêm hàng" />
        <Kpi icon="alert" tone="danger" label="Đã hết hàng" value={num(out)} sub="tồn kho = 0" />
        <Kpi icon="box" tone="warning" label="Sản phẩm bị ảnh hưởng" value={num(new Set(list.map((x) => x.productId)).size)} sub="có ít nhất 1 biến thể sắp hết" />
      </div>
      <div className="card">
        {!list.length ? <Empty icon="layers" title="Không có biến thể nào sắp hết hàng" /> : (
          <table className="table" style={boxed}>
            <thead><tr><th style={cell}>Sản phẩm</th><th style={{ ...cell, ...mid }}>Kích thước</th><th style={cell}>Màu</th><th style={{ ...cell, ...mid }}>Tồn kho</th><th style={{ ...cell, ...mid }}>Mức</th></tr></thead>
            <tbody>
              {list.map((x) => (
                <tr key={`${x.variantId}|${x.colorId}`}>
                  <td style={cell}><Link to={`/admin/products/${x.productId}`} className="bold small">{x.productName}</Link><div className="xs muted mono">{x.variantId}</div></td>
                  <td className="small" style={{ ...cell, ...mid }}>{x.size}</td>
                  <td className="small" style={cell}><span className="row" style={{ gap: 6 }}><span className="swatch sm" style={{ background: x.colorId }} />{x.colorName}</span></td>
                  <td className="bold" style={{ ...cell, ...mid }}>{num(x.stock)}</td>
                  <td style={{ ...cell, ...mid }}>{x.stock <= 0 ? <Badge tone="danger">Hết hàng</Badge> : x.stock <= 2 ? <Badge tone="warning">Rất ít</Badge> : <Badge tone="neutral">Sắp hết</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ======================= BÁN CHẠY =======================

function BestSellerTab({ list, ym, top }) {
  const totalNet = list.reduce((a, b) => a + b.netQuantity, 0);
  const totalReturned = list.reduce((a, b) => a + b.returnedQuantity, 0);
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="grid-3">
        <Kpi icon="award" label={`Top ${top} – ${monthLabel(ym)}`} value={list[0]?.productName || '—'} sub={list[0] ? `${num(list[0].netQuantity)} sản phẩm thực bán` : 'chưa có đơn chốt sổ'} />
        <Kpi icon="bag" label="Tổng số lượng thực bán (top)" value={num(totalNet)} sub="= số mua − số khách trả" />
        <Kpi icon="refresh" tone="danger" label="Số lượng khách trả (top)" value={num(totalReturned)} sub="phiếu trả đã nhận hàng" />
      </div>
      <div className="card">
        {!list.length ? <Empty icon="award" title={`Chưa có đơn chốt sổ trong ${monthLabel(ym)}`} /> : (
          <>
            {/* Chỉ dùng bảng (bỏ biểu đồ thanh trùng dữ liệu). Cột số căn giữa, có viền giữa các ô */}
            <table className="table" style={boxed}>
              <thead>
                <tr>
                  <th style={{ ...cell, ...mid, width: 56 }}>#</th>
                  <th style={cell}>Sản phẩm</th>
                  <th style={{ ...cell, ...mid, width: 120 }}>Đã mua</th>
                  <th style={{ ...cell, ...mid, width: 120 }}>Khách trả</th>
                  <th style={{ ...cell, ...mid, width: 120 }}>Thực bán</th>
                </tr>
              </thead>
              <tbody>
                {list.map((b, i) => (
                  <tr key={b.productId}>
                    <td className="bold" style={{ ...cell, ...mid }}>{i + 1}</td>
                    <td style={cell}><Link to={`/admin/products/${b.productId}`} className="small bold">{b.productName}</Link><div className="xs muted mono">{b.productId}</div></td>
                    <td style={{ ...cell, ...mid }}>{num(b.soldQuantity)}</td>
                    <td style={{ ...cell, ...mid }}>{b.returnedQuantity ? <span style={{ color: 'var(--danger)' }}>{num(b.returnedQuantity)}</span> : 0}</td>
                    <td className="bold" style={{ ...cell, ...mid }}>{num(b.netQuantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="stat-note">Tính trên các đơn chốt sổ trong {monthLabel(ym)}; chỉ trừ hàng của phiếu khách trả đã nhận (hoặc "không nhận được hàng" đã duyệt).</div>
          </>
        )}
      </div>
    </div>
  );
}

// ======================= KHUYẾN MÃI =======================
function PromotionTab({ p, ym }) {
  if (!p) return <div className="card"><Empty icon="tag" title="Backend chưa trả dữ liệu khuyến mãi" /></div>;
  const codes = p.topCodes || [];
  const activeTotal = p.activeProductPromotionCount + p.activeOrderCodeCount + p.activeShippingCodeCount;
  const moneyTotal = p.orderDiscountTotal + p.shippingDiscountTotal;
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="grid-4">
        <Kpi icon="tag" label="Chương trình / mã đang hiệu lực" value={num(activeTotal)}
          sub={`${num(p.activeProductPromotionCount)} giảm SP · ${num(p.activeOrderCodeCount)} mã đơn · ${num(p.activeShippingCodeCount)} mã ship`} />
        <Kpi icon="receipt" tone="accent" label={`Giảm bằng mã đơn ${monthLabel(ym)}`} value={money(p.orderDiscountTotal)} sub={`${pct(p.orderDiscountTotal, moneyTotal)} tổng tiền mã`} />
        <Kpi icon="truck" tone="info" label={`Giảm phí ship ${monthLabel(ym)}`} value={money(p.shippingDiscountTotal)} sub={`${pct(p.shippingDiscountTotal, moneyTotal)} tổng tiền mã`} />
        <Kpi icon="gift" tone="success" label="Sản phẩm được giảm giá" value={`${num(p.productDiscountedQuantity)} sp`} sub={`trong ${num(p.productDiscountedOrderCount)} đơn`} />
      </div>

      <div className="card">
        <div className="card-header"><h3>Mã được dùng nhiều nhất</h3><span className="muted small">{monthLabel(ym)}</span></div>
        {!codes.length ? <div className="card-body"><Empty icon="tag" title={`Chưa có đơn dùng mã trong ${monthLabel(ym)}`} /></div> : (
          <table className="table" style={boxed}>
            <thead><tr><th style={{ ...cell, ...mid, width: 56 }}>#</th><th style={cell}>Mã</th><th style={cell}>Loại</th><th style={{ ...cell, ...mid }}>Lượt dùng</th><th style={{ ...cell, ...mid }}>Tổng tiền giảm</th></tr></thead>
            <tbody>
              {codes.map((c, i) => (
                <tr key={c.promotionId}>
                  <td className="bold" style={{ ...cell, ...mid }}>{i + 1}</td>
                  <td style={cell}><span className="bold mono small">{c.code || '—'}</span><div className="xs muted">{c.name}</div></td>
                  <td className="small" style={cell}>{APPLY_TYPE[c.applyType] || c.applyType}</td>
                  <td style={{ ...cell, ...mid }}>{num(c.usageCount)}</td>
                  <td className="bold" style={{ ...cell, ...mid }}>{money(c.discountTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="stat-note">Tính các đơn đặt trong {monthLabel(ym)}, không tính đơn đã hủy. Số tiền lấy theo giá trị lưu trong đơn lúc đặt. Giảm theo sản phẩm chỉ đếm số lượng vì đơn hàng chỉ lưu giá sau giảm.</div>
      </div>
    </div>
  );
}
