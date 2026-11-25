// [TV2 – Nguyên] Thống kê: UC31 (quy trình 17) – khớp StatisticsController
// Backend chỉ có MỘT API:  GET /api/staff/statistics?year=&month=&top=
//   - Không truyền year, month → tháng hiện tại; năm và tháng phải đi cùng nhau
//   - top = số sản phẩm bán chạy (1..50, mặc định 10)
// Trả StatisticsResponse: finalizedRevenue, finalizedOrderCount, finalizedRefundAmount,
//   provisionalRevenue, provisionalOrderCount, bestSellers[], lowStocks[], orderCountByStatus{}, returnCosts[]
import http from '../api/http.js';

export const getStatistics = ({ year, month, top } = {}) =>
  http.get('/api/staff/statistics', { params: { year, month, top } });

/** Lấy n tháng liên tiếp kết thúc ở (year, month) để vẽ biểu đồ doanh thu đã chốt theo tháng */
export function getMonthlyTrend(year, month, n = 6) {
  const months = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(year, month - 1 - i, 1);
    months.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }
  return Promise.all(months.map((m) => getStatistics({ ...m, top: 1 })));
}
