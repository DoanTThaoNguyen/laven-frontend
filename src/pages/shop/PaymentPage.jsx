import PurchaseHeader from "./PurchaseHeader.jsx";
// [TV1] UC10 – Thanh toán chuyển khoản VietQR.
// Tiền vào tài khoản → SePay gọi webhook backend → paymentStatus tự thành PAID (đơn vẫn PENDING chờ nhân viên xác nhận);
// trang đọc lại trạng thái mỗi 3 giây.
// Khách bấm "Tôi đã chuyển khoản" thì trang chờ ngân hàng tối đa WAIT_MS, quá thời gian mới báo nhân viên kiểm tra (WAITING).
import { useEffect, useState } from "react";
import { navigate, Link } from "../../router.jsx";
import { Icon } from "../../components/Icon.jsx";
import {
  useAsync,
  Spinner,
  ErrorBox,
  MockQR,
  Modal,
  PaymentBadge,
  copyText,
} from "../../components/ui.jsx";
import { PaymentWaitingNotice } from "../../components/OrderParts.jsx";
import {
  getMyOrder,
  getPaymentQr,
  notifyPayment,
} from "../../services/orderService.js";
import { useToast } from "../../store/hooks.js";
import { money } from "../../utils/format.js";
import { USE_MOCK } from "../../api/http.js";

const WAIT_MS = 60 * 1000;

export default function PaymentPage({ params }) {
  const toast = useToast();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [checkingSince, setCheckingSince] = useState(null);
  const [handedToStaff, setHandedToStaff] = useState(false);
  const currentOrder = order?.orderId === params.orderId ? order : null;
  const ps = currentOrder?.paymentStatus;
  const canPay =
    currentOrder?.orderStatus === "PENDING" &&
    currentOrder.paymentMethod === "BANK_TRANSFER" &&
    ["PENDING", "FAILED"].includes(ps);
  const qr = useAsync(
    () => (canPay ? getPaymentQr(params.orderId) : Promise.resolve(null)),
    [params.orderId, canPay],
  );

  useEffect(() => {
    let stop = false;
    setError(null);
    const tick = () =>
      getMyOrder(params.orderId)
        .then((o) => {
          if (!stop) {
            setOrder(o);
            setError(null);
          }
        })
        .catch((failure) => {
          if (!stop) setError(failure);
        });
    tick();
    const t = setInterval(tick, 3000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [params.orderId]);

  // Ngân hàng chưa báo về sau WAIT_MS (webhook lỗi / chậm) → chuyển cho nhân viên đối soát
  async function notifyStaff() {
    setCheckingSince(null);
    setBusy(true);
    try {
      const result = await notifyPayment(params.orderId);
      setOrder((previous) =>
        previous?.orderId === result.orderId
          ? { ...previous, paymentStatus: result.paymentStatus }
          : previous,
      );
      setHandedToStaff(true);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  // Webhook xác nhận xong thì canPay thành false; còn chờ thì hẹn giờ chuyển cho nhân viên
  useEffect(() => {
    if (!checkingSince) return undefined;
    if (!canPay) {
      setCheckingSince(null);
      if (ps === "PAID") toast.success("Ngân hàng đã xác nhận thanh toán.");
      return undefined;
    }
    const t = setTimeout(
      notifyStaff,
      Math.max(0, checkingSince + WAIT_MS - Date.now()),
    );
    return () => clearTimeout(t);
  }, [checkingSince, canPay]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!currentOrder && error)
    return (
      <div className="container page">
        <ErrorBox error={error} />
      </div>
    );
  if (!currentOrder) return <Spinner />;

  return (
    <div className="container page purchase-page payment-page">
      <PurchaseHeader step={2} title="Thanh toán VietQR" />
      <div className="card">
        <div className="card-header">
          <div>
            <h3>Thanh toán đơn {order.orderId}</h3>
            <div className="small muted">
              Quét mã bằng ứng dụng ngân hàng bất kỳ
            </div>
          </div>
          <PaymentBadge s={ps} />
        </div>
        {canPay && qr.loading && <Spinner />}
        {canPay && qr.error && (
          <div className="card-body">
            <ErrorBox error={qr.error} />
            <button className="btn btn-outline mt-16" onClick={qr.reload}>
              Thử tải lại
            </button>
          </div>
        )}
        {canPay && !qr.loading && qr.data && (
          <div
            className="card-body grid-2 payment-details"
            style={{ gap: 32, alignItems: "center" }}
          >
            <div className="center">
              {qr.data.qrCodeUrl ? (
                <div className="qr-box">
                  <img
                    src={qr.data.qrCodeUrl}
                    alt="Mã VietQR của đơn hàng"
                    width="232"
                    height="232"
                  />
                </div>
              ) : USE_MOCK ? (
                <>
                  <div className="qr-box">
                    <MockQR
                      text={currentOrder.orderId + currentOrder.totalAmount}
                    />
                  </div>
                  <div className="xs muted mt-8">QR minh họa</div>
                </>
              ) : (
                <p className="muted">
                  Mã QR chưa khả dụng. Bạn có thể dùng thông tin chuyển khoản
                  bên cạnh.
                </p>
              )}
            </div>
            <div className="stack">
              {[
                ["Ngân hàng", qr.data.bankId],
                ["Số tài khoản", qr.data.bankAccount],
                ["Chủ tài khoản", qr.data.accountName],
                ["Số tiền", money(qr.data.amount), String(qr.data.amount)],
                ["Nội dung", qr.data.transferContent, qr.data.transferContent],
              ].map(([k, v, c]) => (
                <div
                  key={k}
                  className="row-between"
                  style={{
                    padding: "10px 14px",
                    background: "#faf8f5",
                    borderRadius: 8,
                    border: "1px solid var(--border)",
                  }}
                >
                  <span className="muted small">{k}</span>
                  <span className="row" style={{ gap: 8 }}>
                    <b className={k === "Số tiền" ? "price-sale" : ""}>{v}</b>
                    {c && (
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => copyText(c, toast)}
                      >
                        <Icon name="copy" size={14} />
                      </button>
                    )}
                  </span>
                </div>
              ))}
              <div className="alert alert-warning">
                <Icon name="alert" size={18} />{" "}
                <span>
                  Chuyển <b>đúng số tiền</b> và ghi <b>đúng nội dung</b> là mã
                  đơn để cửa hàng đối soát nhanh.
                </span>
              </div>

              {(ps === "PENDING" || ps === "FAILED") && (
                <>
                  {ps === "FAILED" && (
                    <div className="alert alert-danger">
                      <Icon name="alert" size={18} /> Nhân viên chưa thấy tiền
                      về. Vui lòng kiểm tra và chuyển lại, sau đó bấm nút bên
                      dưới.
                    </div>
                  )}
                  {checkingSince || busy ? (
                    <div className="alert alert-info">
                      <Icon name="clock" size={18} />{" "}
                      <span>
                        Đang chờ ngân hàng xác nhận giao dịch. Trang sẽ tự cập
                        nhật, bạn không cần tải lại. Quá 1 phút chưa có kết quả,
                        đơn sẽ được chuyển cho nhân viên kiểm tra.
                      </span>
                    </div>
                  ) : (
                    <button
                      className="btn btn-success btn-lg"
                      onClick={() => setCheckingSince(Date.now())}
                    >
                      <Icon name="check" size={18} /> Tôi đã chuyển khoản
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}
        {!canPay && (
          <div className="card-body">
            {ps === "WAITING" ? (
              <PaymentWaitingNotice />
            ) : ps === "PAID" ? (
              <div className="alert alert-success">
                <Icon name="check" size={18} /> Đơn hàng đã thanh toán.
              </div>
            ) : (
              <p className="muted mb-0">
                Bạn có thể xem trạng thái mới nhất ở trang chi tiết đơn.
              </p>
            )}
          </div>
        )}
        <div className="card-footer row-between wrap">
          <span className="small muted">
            Bạn có thể thanh toán sau trong mục “Đơn hàng của tôi”.
          </span>
          <Link
            to={`/account/orders/${order.orderId}`}
            className="btn btn-outline btn-sm"
          >
            Xem chi tiết đơn
          </Link>
        </div>
      </div>
      <div className="center mt-16">
        <button className="btn btn-ghost" onClick={() => navigate("/products")}>
          Tiếp tục mua sắm
        </button>
      </div>
      {handedToStaff && ps === "WAITING" && (
        <Modal
          title="Chưa nhận được xác nhận từ ngân hàng"
          onClose={() => setHandedToStaff(false)}
          footer={
            <button
              className="btn btn-primary"
              onClick={() => setHandedToStaff(false)}
            >
              Đã hiểu
            </button>
          }
        >
          <p className="mt-0">
            Đơn <b>{params.orderId}</b> đã được chuyển cho nhân viên kiểm tra.
            Khi tiền về, đơn sẽ tự cập nhật trên trang này và trong “Đơn hàng
            của tôi”.
          </p>
          <PaymentWaitingNotice />
        </Modal>
      )}
    </div>
  );
}
