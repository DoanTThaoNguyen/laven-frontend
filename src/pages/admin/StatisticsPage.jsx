import { Link, buildQuery, navigate } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { BarChart, Kpi, num } from '../../components/Charts.jsx';
import { Empty, ErrorBox, Spinner, useAsync, usePaged, Pager } from '../../components/ui.jsx';
import { getBestSellerStats, getInventoryStats, getPromotionStats, getRevenueStats } from '../../services/statisticsService.js';
import { money } from '../../utils/format.js';

const reports = {
  revenue: ['Doanh thu', getRevenueStats],
  stock: ['Tồn kho', getInventoryStats],
  best: ['Bán chạy', getBestSellerStats],
  promotions: ['Khuyến mãi', getPromotionStats],
};

function ReportTable({ headings, rows }) {
  const paged = usePaged(rows);
  if (!rows.length) return <div className="card"><Empty title="Chưa có dữ liệu trong kỳ này" /></div>;
  return <div className="card">
    <div className="table-wrap"><table className="table">
      <thead><tr>{headings.map((name) => <th key={name}>{name}</th>)}</tr></thead>
      <tbody>{paged.items.map(([id, ...cells]) => <tr key={id}>{cells.map((value, index) => <td key={index}>{value}</td>)}</tr>)}</tbody>
    </table></div>
    <Pager p={paged} />
  </div>;
}

export default function StatisticsPage({ query }) {
  const tab = Object.hasOwn(reports, query.tab) ? query.tab : 'revenue';
  const result = useAsync(async () => ({ tab, report: await reports[tab][1]({ from: query.from, to: query.to }) }), [tab, query.from, query.to]);
  const data = result.data?.tab === tab ? result.data.report : null;

  return (
    <AdminLayout title="Thống kê cửa hàng">
      <nav className="admin-report-tabs" aria-label="Báo cáo">
        {Object.entries(reports).map(([id, [label]]) => (
          <Link className={`btn ${tab === id ? 'btn-primary' : 'btn-outline'}`} key={id}
            to={'/admin/statistics' + buildQuery({ ...query, tab: id })} aria-current={tab === id ? 'page' : undefined}>{label}</Link>
        ))}
      </nav>
      {tab !== 'stock' && <form className="card toolbar mb-16" key={JSON.stringify(query)} onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        navigate('/admin/statistics' + buildQuery({ tab, from: values.get('from'), to: values.get('to') }));
      }}>
        <label className="field"><span className="label">Từ ngày</span><input name="from" className="input" type="date" defaultValue={query.from} /></label>
        <label className="field"><span className="label">Đến ngày</span><input name="to" className="input" type="date" defaultValue={query.to} /></label>
        <button className="btn btn-primary">Xem báo cáo</button>
      </form>}
      {result.loading ? <Spinner /> : result.error ? <ErrorBox error={result.error} /> : data && (
        tab === 'revenue' ? <div className="stack">
          <div className="grid-3">
            <Kpi icon="trend" label="Doanh thu đã chốt" value={money(data.summary.revenue)} />
            <Kpi icon="receipt" label="Đơn đã chốt" value={num(data.summary.orders)} />
            <Kpi icon="refresh" label="Tiền hoàn" value={money(data.summary.refunded)} />
          </div>
          <section className="card"><div className="card-header"><h2>Doanh thu theo thời gian</h2></div>
            <div className="card-body table-wrap"><BarChart data={data.series.map((item) => ({ ...item, value: item.revenue }))} /></div>
          </section>
        </div> : tab === 'stock' ? <ReportTable headings={['Sản phẩm', 'Kích thước', 'Màu', 'Tồn kho']}
          rows={data.lowStock.map((item) => [item.variantId + item.colorId, item.product?.displayName, item.size, item.colorName, num(item.stock)])} />
        : tab === 'best' ? <ReportTable headings={['Sản phẩm', 'Đã bán', 'Doanh thu', 'Tồn kho']}
          rows={data.items.map((item) => [item.product.productId, item.product.displayName, num(item.qty), money(item.revenue), num(item.stock)])} />
        : <ReportTable headings={['Khuyến mãi', 'Mã', 'Lượt sử dụng', 'Đã giảm']}
          rows={data.items.map((item) => [item.promotionId, item.name, item.code || '—', num(item.uses), money(item.discountTotal)])} />
      )}
    </AdminLayout>
  );
}
