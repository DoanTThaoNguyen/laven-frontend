// Khối hiển thị đơn hàng dùng chung cho trang khách và trang nhân viên.
import { Link } from '../router.jsx';
import { Icon } from './Icon.jsx';
import { ProductImage, ReturnBadge } from './ui.jsx';
import { fmtDate, fmtDateTime, money, RETURN_REASON, RETURN_TYPE } from '../utils/format.js';

/** Danh sách món của đơn (details từ utils/order.js toDetails) */
export function OrderItemList({ items }) {
  if (!items?.length) return null;
  return (
    <ul className="order-detail-items">
      {items.map((item) => {
        const name = item.product?.displayName || 'Sản phẩm';
        const options = [item.variant?.size, item.color?.name].filter(Boolean).join(' · ');
        const preview = (
          <>
            <span className="thumb order-item-thumb" aria-hidden="true"><ProductImage product={item.product} color={item.colorId} /></span>
            <span className="order-item-copy">
              <strong>{name}</strong>
              <small className="muted">{options ? `${options} · ` : ''}SL: {item.quantity} × {money(item.unitPrice)}</small>
            </span>
          </>
        );
        return (
          <li className="order-detail-item" key={item.key}>
            {item.product?.productId
              ? <Link className="order-item-preview" to={`/products/${encodeURIComponent(item.product.productId)}`}>{preview}</Link>
              : <div className="order-item-preview">{preview}</div>}
            <strong className="order-item-price">{money(item.subtotal)}</strong>
          </li>
        );
      })}
    </ul>
  );
}

/** Tiền hàng, phí ship, giảm giá, tổng */
export function OrderTotals({ order }) {
  return (
    <>
      <div className="summary-row"><span>Tiền hàng</span><span>{money(order.productTotal)}</span></div>
      <div className="summary-row"><span>Phí vận chuyển</span><span>{money(order.shippingFee)}</span></div>
      {order.orderDiscount > 0 && <div className="summary-row"><span>Giảm đơn hàng</span><span className="neg">−{money(order.orderDiscount)}</span></div>}
      {order.shippingDiscount > 0 && <div className="summary-row"><span>Giảm phí vận chuyển</span><span className="neg">−{money(order.shippingDiscount)}</span></div>}
      <div className="summary-row total"><span>Tổng thanh toán</span><span className="v">{money(order.totalAmount)}</span></div>
    </>
  );
}

const STEPS = [
  ['createdAt', 'Đặt hàng', 'receipt'],
  ['confirmedAt', 'Xác nhận', 'check'],
  ['shippingAt', 'Vận chuyển', 'truck'],
  ['deliveredAt', 'Đã giao', 'box'],
  ['completedAt', 'Hoàn thành', 'award'],
];
const END_STATUS = { CANCELLED: 'Đã hủy', DELIVERY_FAILED: 'Giao thất bại', RETURNED: 'Trả hàng' };

/** Tiến trình đơn: các mốc thời gian; đơn hủy / giao thất bại / trả hàng có thêm bước cuối màu đỏ */
export function OrderTimeline({ order }) {
  const end = END_STATUS[order.orderStatus];
  const steps = end ? STEPS.filter(([field]) => order[field]) : STEPS;
  return (
    <div className="timeline">
      {steps.map(([field, label, icon]) => (
        <div key={field} className={`tl-step ${order[field] ? 'done' : ''}`}>
          <div className="tl-dot"><Icon name={icon} size={16} /></div>
          {label}
          <div className="xs">{order[field] ? fmtDateTime(order[field]) : ''}</div>
        </div>
      ))}
      {end && (
        <div className="tl-step fail">
          <div className="tl-dot"><Icon name="x" size={16} /></div>
          {end}
          <div className="xs">{order.cancellation ? fmtDateTime(order.cancellation.cancelledAt) : ''}</div>
        </div>
      )}
    </div>
  );
}

/** Lý do hủy và mã bồi thường (chỉ có khi nhân viên hủy) */
export function CancellationInfo({ cancellation }) {
  if (!cancellation) return null;
  return (
    <dl className="kv">
      <dt>Lý do hủy</dt><dd>{cancellation.reason}</dd>
      <dt>Thời điểm hủy</dt><dd>{fmtDateTime(cancellation.cancelledAt)}</dd>
      {cancellation.compensationPromotionCode && <><dt>Mã bồi thường</dt><dd><strong>{cancellation.compensationPromotionCode}</strong></dd></>}
    </dl>
  );
}

/** Thông tin phiếu trả hàng / giao thất bại */
export function ReturnSummary({ record }) {
  if (!record) return null;
  return (
    <dl className="kv">
      <dt>Loại phiếu</dt><dd>{RETURN_TYPE[record.returnType]}</dd>
      <dt>Trạng thái</dt><dd><ReturnBadge s={record.status} /></dd>
      {record.returnReason && <><dt>Lý do</dt><dd>{RETURN_REASON[record.returnReason]}</dd></>}
      {record.note && <><dt>Ghi chú</dt><dd>{record.note}</dd></>}
      {record.rejectionReason && <><dt>Lý do từ chối</dt><dd>{record.rejectionReason}</dd></>}
      <dt>Ngày tạo</dt><dd>{fmtDateTime(record.createdAt)}</dd>
      {record.approvedAt && <><dt>Ngày duyệt</dt><dd>{fmtDateTime(record.approvedAt)}</dd></>}
      {record.sendBackDeadline && <><dt>Hạn gửi hàng</dt><dd>{fmtDate(record.sendBackDeadline)}</dd></>}
      {record.receivedAt && <><dt>Ngày nhận hàng</dt><dd>{fmtDateTime(record.receivedAt)}{record.receivedByName ? ` · ${record.receivedByName}` : ''}</dd></>}
      <dt>Số tiền hoàn</dt><dd>{money(record.refundAmount)}</dd>
      {record.refundAccountNumber && <><dt>Tài khoản nhận hoàn</dt>
        <dd>{[record.refundBankName, record.refundAccountNumber, record.refundAccountName].filter(Boolean).join(' · ')}</dd></>}
    </dl>
  );
}

function PageArrow({ to, label, icon }) {
  return to
    ? <Link className="btn btn-outline btn-sm" to={to} aria-label={label}><Icon name={icon} size={16} /></Link>
    : <button type="button" className="btn btn-outline btn-sm" disabled aria-label={label}><Icon name={icon} size={16} /></button>;
}

/** Phân trang theo Page của backend, cùng kiểu Pager của project: "1–12 / 19  <  1/2  >".
 *  data: Page { number, size, numberOfElements, totalElements, totalPages }; link(page) → đường dẫn trang đó */
export function PageLinks({ data, link }) {
  if (!data?.totalElements) return null;
  const page = data.number ?? 0;
  const from = page * data.size + 1;
  return (
    <nav className="pager" aria-label="Phân trang">
      <span className="muted">{from}–{from + data.numberOfElements - 1} / {data.totalElements}</span>
      <PageArrow to={page > 0 ? link(page - 1) : null} label="Trang trước" icon="chevronLeft" />
      <span className="bold">{page + 1}/{Math.max(1, data.totalPages)}</span>
      <PageArrow to={page + 1 < data.totalPages ? link(page + 1) : null} label="Trang sau" icon="chevronRight" />
    </nav>
  );
}

/** Đơn chuyển khoản WAITING: ngân hàng chưa báo về (webhook lỗi / chậm), nhân viên đối soát thủ công */
export function PaymentWaitingNotice() {
  return <div className="alert alert-warning">
    <Icon name="clock" size={18} />
    <div>
      <b>Đang chờ nhân viên xác nhận thanh toán</b>
      <div>Hệ thống chưa nhận được giao dịch từ ngân hàng, nhân viên sẽ đối soát sao kê và cập nhật đơn trong giờ làm việc.</div>
      <ul className="mb-0" style={{ paddingLeft: 18, marginTop: 6 }}>
        <li>Không chuyển khoản lại để tránh trừ tiền hai lần.</li>
        <li>Giữ ảnh chụp hoặc biên lai giao dịch để đối chiếu khi cần.</li>
        <li>Cần hỗ trợ gấp: gọi <a className="link" href="tel:19006868">1900 6868</a> và cung cấp mã đơn.</li>
      </ul>
    </div>
  </div>;
}
