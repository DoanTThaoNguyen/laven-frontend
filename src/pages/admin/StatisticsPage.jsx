// [TV2] UC31 – THỐNG KÊ (quy trình 17) theo tháng – khớp GET /api/staff/statistics?year=&month=&top=
// Tab: Doanh thu · Sắp hết hàng · Sản phẩm bán chạy. Tháng + tab lưu trên URL (#/admin/statistics?tab=revenue&ym=2026-11&top=10)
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
  { id: 'stock', label: 'Sắp hết hàng', icon: 'layers' },
  { id: 'best', label: 'Sản phẩm bán chạy', icon: 'award' },
];
const LOW_STOCK_THRESHOLD = 5; // cố định ở backend (StatisticsService)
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
          <div className="period-bar small muted"><Icon name="info" size={16} /> Tồn kho tính tại thời điểm hiện tại: các biến thể – màu còn ≤ {LOW_STOCK_THRESHOLD} sản phẩm, chỉ tính sản phẩm đang bán.</div>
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
          {tab === 'stock' && <LowStockTab list={q.data.lowStocks || []} />}
          {tab === 'best' && <BestSellerTab list={q.data.bestSellers || []} ym={ym} top={top} />}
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
        <Kpi icon="clock" tone="warning" label="Doanh thu tạm tính" value={money(s.provisionalRevenue)} sub={`${num(s.provisionalOrderCount)} đơn hoàn thành chưa chốt sổ`} />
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
          <div className="card-header"><h3>Đơn hàng theo trạng thái</h3><span className="muted small">toàn hệ thống · {num(totalOrders)} đơn</span></div>
          <div className="card-body">
            <HBarList items={statuses.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v], i) => ({
              key: k, label: ORDER_STATUS[k]?.label || k, value: v, color: PALETTE[i % PALETTE.length],
            }))} />
          </div>
        </div>
        <div className="card">
          <div className="card-header"><h3>Chi phí ship chiều về</h3><span className="muted small">{monthLabel(ym)}</span></div>
          <table className="table">
            <thead><tr><th>Loại phiếu</th><th className="right">Số phiếu</th><th className="right">Chi phí</th></tr></thead>
            <tbody>
              {returnCosts.map((r) => (
                <tr key={r.returnType}>
                  <td>{RETURN_TYPE[r.returnType] || r.returnType}</td>
                  <td className="right">{num(r.recordCount)}</td>
                  <td className="right bold">{money(r.totalReturnShippingCost)}</td>
                </tr>
              ))}
              <tr><td className="bold">Tổng</td><td className="right">{num(returnCosts.reduce((a, r) => a + r.recordCount, 0))}</td><td className="right bold">{money(returnCosts.reduce((a, r) => a + r.totalReturnShippingCost, 0))}</td></tr>
            </tbody>
          </table>
          <div className="stat-note">Tính mọi phiếu giao thất bại và phiếu khách trả đã gửi hàng về (đang vận chuyển / đã nhận) tạo trong tháng.</div>
        </div>
      </div>
    </div>
  );
}

// ======================= SẮP HẾT HÀNG =======================
function LowStockTab({ list }) {
  const out = list.filter((x) => x.stock <= 0).length;
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="grid-3">
        <Kpi icon="layers" label={`Biến thể – màu còn ≤ ${LOW_STOCK_THRESHOLD}`} value={num(list.length)} sub="nên nhập thêm hàng" />
        <Kpi icon="alert" tone="danger" label="Đã hết hàng" value={num(out)} sub="tồn kho = 0" />
        <Kpi icon="box" tone="warning" label="Sản phẩm bị ảnh hưởng" value={num(new Set(list.map((x) => x.productId)).size)} sub="có ít nhất 1 biến thể sắp hết" />
      </div>
      <div className="card">
        {!list.length ? <Empty icon="layers" title="Không có biến thể nào sắp hết hàng" /> : (
          <table className="table">
            <thead><tr><th>Sản phẩm</th><th>Kích thước</th><th>Màu</th><th className="right">Tồn kho</th><th>Mức</th></tr></thead>
            <tbody>
              {list.map((x) => (
                <tr key={`${x.variantId}|${x.colorId}`}>
                  <td><Link to={`/admin/products/${x.productId}`} className="bold small">{x.productName}</Link><div className="xs muted mono">{x.variantId}</div></td>
                  <td className="small">{x.size}</td>
                  <td className="small"><span className="row" style={{ gap: 6 }}><span className="swatch sm" style={{ background: x.colorId }} />{x.colorName}</span></td>
                  <td className="right bold">{num(x.stock)}</td>
                  <td>{x.stock <= 0 ? <Badge tone="danger">Hết hàng</Badge> : x.stock <= 2 ? <Badge tone="warning">Rất ít</Badge> : <Badge tone="neutral">Sắp hết</Badge>}</td>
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
            <div className="card-body">
              <HBarList total={list[0].netQuantity} items={list.map((b, i) => ({ key: b.productId, label: `${i + 1}. ${b.productName}`, value: b.netQuantity, text: `${num(b.netQuantity)} sp`, color: PALETTE[i % PALETTE.length] }))} />
            </div>
            <table className="table">
              <thead><tr><th>#</th><th>Sản phẩm</th><th className="right">Đã mua</th><th className="right">Khách trả</th><th className="right">Thực bán</th></tr></thead>
              <tbody>
                {list.map((b, i) => (
                  <tr key={b.productId}>
                    <td className="bold">{i + 1}</td>
                    <td><Link to={`/admin/products/${b.productId}`} className="small bold">{b.productName}</Link><div className="xs muted mono">{b.productId}</div></td>
                    <td className="right">{num(b.soldQuantity)}</td>
                    <td className="right">{b.returnedQuantity ? <span style={{ color: 'var(--danger)' }}>−{num(b.returnedQuantity)}</span> : 0}</td>
                    <td className="right bold">{num(b.netQuantity)}</td>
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
