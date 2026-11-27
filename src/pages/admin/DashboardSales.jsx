import { ErrorBox, ProductImage, Spinner, useAsync } from '../../components/ui.jsx';
import { Link } from '../../router.jsx';
import { getFeaturedProducts } from '../../services/productService.js';
import { money } from '../../utils/format.js';

const periods = [['DAYS_7', '7 ngày'], ['DAYS_30', '30 ngày'], ['MONTH', 'Tháng này']];
const palette = ['#244b78', '#007c78', '#935b25', '#7756a1', '#a63a57', '#536b32'];
const integer = new Intl.NumberFormat('vi-VN');
const percent = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 });
const shortDate = (date) => date.split('-').reverse().join('/');
const formatCount = (value) => value == null ? '—' : integer.format(value);

function CategoryRevenue({ categories }) {
  if (!categories.length) return <p className="muted">Chưa có doanh thu tiền hàng trong kỳ.</p>;
  const total = categories.reduce((sum, category) => sum + category.netRevenue, 0);
  let end = 0;
  const slices = categories.map((category, index) => {
    const share = category.netRevenue / total;
    const color = palette[index % palette.length];
    const start = end;
    end += share * 100;
    return { ...category, share, color, stop: `${color} ${start}% ${end}%` };
  });
  return (
    <div className="dashboard-category-chart">
      <div className="dashboard-category-pie" aria-hidden="true"
        style={{ background: `conic-gradient(${slices.map(({ stop }) => stop).join(', ')})` }} />
      <ul className="dashboard-category-legend">
        {slices.map(({ categoryId, categoryName, netRevenue, share, color }) => (
          <li key={categoryId}>
            <span className="dashboard-category-swatch" style={{ background: color }} aria-hidden="true" />
            <span>{categoryName}<small>{money(netRevenue)}</small></span>
            <strong>{percent.format(share)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CategoryRevenueCard({ data, loading, error, reload }) {
  return (
    <article className="card">
      <div className="card-header"><h3>Doanh thu thuần tiền hàng theo danh mục</h3></div>
      <div className="card-body">
        <p className="muted small">Sau giảm giá và hoàn tiền phần hàng. Phí vận chuyển được tính riêng.</p>
        {loading ? <div role="status" aria-label="Đang tải doanh thu theo danh mục"><Spinner /></div> : error ? (
          <div className="stack-sm"><ErrorBox error={error} /><button type="button" className="btn btn-outline btn-sm" onClick={reload}>Tải lại phân tích</button></div>
        ) : data && <CategoryRevenue categories={data.categories} />}
      </div>
    </article>
  );
}

export default function DashboardSales({ period, onPeriodChange, sales, refreshKey }) {
  const { data, loading, error, reload } = sales;
  const trending = useAsync(getFeaturedProducts, [refreshKey]);
  const trendingProducts = trending.data?.slice(0, 5) ?? [];

  return (
    <section className="stack-sm dashboard-sales" aria-labelledby="dashboard-sales-heading">
      <div className="dashboard-sales-heading">
        <div>
          <h2 id="dashboard-sales-heading" className="dashboard-section-title">Phân tích bán hàng</h2>
          <p className="muted small">Theo ngày chốt sổ{!loading && data && ` · ${shortDate(data.from)} – ${shortDate(data.to)}`}</p>
        </div>
        <div className="dashboard-periods" role="group" aria-label="Khoảng thời gian phân tích">
          {periods.map(([value, label]) => <button key={value} type="button"
            className={`btn btn-sm ${period === value ? 'btn-primary' : 'btn-outline'}`}
            aria-pressed={period === value} onClick={() => onPeriodChange(value)}>{label}</button>)}
        </div>
      </div>
      {loading ? <div role="status" aria-label="Đang tải phân tích bán hàng"><Spinner /></div> : error ? (
        <div className="stack-sm"><ErrorBox error={error} /><button type="button" className="btn btn-outline btn-sm" onClick={reload}>Tải lại phân tích</button></div>
      ) : data && (
        <>
          <article className="card stat-card dashboard-aov">
            <div className="k">Giá trị trung bình đơn hàng (AOV)</div>
            <div className="v">{data.averageOrderValue == null ? 'Chưa có dữ liệu' : money(data.averageOrderValue)}</div>
            <div className="d">{integer.format(data.orderCount)} đơn đã chốt · {money(data.netRevenue)} doanh thu thuần</div>
          </article>
          <div className="dashboard-sales-grid">
            <article className="card">
              <div className="card-header"><h3>Top 5 sản phẩm bán chạy</h3></div>
              <div className="card-body">
                {data.bestSellers.length ? <ol className="dashboard-best-sellers">
                  {data.bestSellers.map((product, index) => (
                    <li key={product.productId}>
                      <Link to={`/admin/products/${encodeURIComponent(product.productId)}`}>
                        <span className="dashboard-rank">{index + 1}</span>
                        <span className="dashboard-best-image"><ProductImage product={product} /></span>
                        <strong>{product.productName}</strong>
                        <span className="dashboard-net-quantity">{integer.format(product.netQuantity)} đã bán ròng</span>
                      </Link>
                    </li>
                  ))}
                </ol> : <p className="muted">Chưa có sản phẩm bán ròng trong kỳ.</p>}
              </div>
            </article>
            <article className="card">
              <div className="card-header"><h3 id="dashboard-trending-title">Top 5 sản phẩm thịnh hành</h3></div>
              <div className="card-body">
                <p className="muted small" id="dashboard-trending-formula">
                  Điểm 7 ngày = lượt xem × 1 + lượt thêm giỏ × 2 + số đơn mua thành công × 5.
                  Mỗi đơn đã hoàn tất được tính một lần cho từng sản phẩm.
                </p>
                {trending.loading ? <div role="status" aria-label="Đang tải sản phẩm thịnh hành"><Spinner /></div> : trending.error ? (
                  <div className="stack-sm"><ErrorBox error={trending.error} /><button type="button" className="btn btn-outline btn-sm" onClick={trending.reload}>Tải lại thịnh hành</button></div>
                ) : trendingProducts.length ? (
                  <table className="table dashboard-trending-table" aria-labelledby="dashboard-trending-title" aria-describedby="dashboard-trending-formula">
                    <thead>
                      <tr>
                        <th scope="col">Sản phẩm</th>
                        <th scope="col" className="num">Thực bán</th>
                        <th scope="col" className="num">Xem</th>
                        <th scope="col" className="num">Thêm giỏ hàng</th>
                        <th scope="col" className="num">Tổng điểm</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trendingProducts.map((product, index) => (
                        <tr key={product.productId}>
                          <td>
                            <Link className="dashboard-trending-product" to={`/admin/products/${encodeURIComponent(product.productId)}`}>
                              <span className="dashboard-rank">{index + 1}</span>
                              <span className="dashboard-best-image" aria-hidden="true"><ProductImage product={product} /></span>
                              <strong>{product.productName || product.displayName}</strong>
                            </Link>
                          </td>
                          <td className="num">{formatCount(product.purchaseCount)}</td>
                          <td className="num">{formatCount(product.viewCount)}</td>
                          <td className="num">{formatCount(product.addToCartCount)}</td>
                          <td className="num"><strong>{formatCount(product.score)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : <p className="muted">Hiện chưa có sản phẩm thịnh hành.</p>}
              </div>
            </article>
          </div>
        </>
      )}
    </section>
  );
}
