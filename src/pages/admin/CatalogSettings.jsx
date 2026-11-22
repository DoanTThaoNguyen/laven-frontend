// [TV1] UC17 – Quản lý loại sản phẩm; UC20 – Quản lý phí vận chuyển (34 tỉnh/thành).
import { useState } from 'react';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { useAsync, Spinner, Field, Modal, Badge } from '../../components/ui.jsx';
import { listCategoriesAdmin, saveCategory, listShipCostsAdmin, updateShipCost } from '../../services/productAdminService.js';
import { useToast } from '../../store/hooks.js';
import { money } from '../../utils/format.js';

function CategoryModal({ c, onClose, onSave }) {
  const [f, setF] = useState(c || { categoryName: '', description: '', packagingCost: '', status: true });
  const [err, setErr] = useState('');
  return (
    <Modal title={c ? 'Sửa loại sản phẩm' : 'Thêm loại sản phẩm'} onClose={onClose} footer={<>
      <button className="btn btn-outline" onClick={onClose}>Hủy</button>
      <button className="btn btn-primary" onClick={async () => { try { await onSave(f); onClose(); } catch (e) { setErr(e.message); } }}>Lưu</button>
    </>}>
      <div className="stack" style={{ gap: 14 }}>
        <Field label="Tên loại" required hint="Không được trùng"><input className="input" value={f.categoryName} onChange={(e) => setF({ ...f, categoryName: e.target.value })} /></Field>
        <Field label="Chi phí đóng gói (đồng/sản phẩm)" required hint="Dùng để tính giá bán: (giá nhập + đóng gói) / 70%"><input className="input" type="number" value={f.packagingCost} onChange={(e) => setF({ ...f, packagingCost: e.target.value })} /></Field>
        <Field label="Mô tả"><textarea className="textarea" value={f.description || ''} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        {c && <label className="checkbox"><input type="checkbox" checked={f.status} onChange={(e) => setF({ ...f, status: e.target.checked })} /> Đang kinh doanh (bỏ chọn = ngừng, không xóa)</label>}
        {err && <div className="alert alert-danger">{err}</div>}
      </div>
    </Modal>
  );
}

export function CategoriesPage() {
  const { data, loading, reload } = useAsync(() => listCategoriesAdmin(), []);
  const toast = useToast();
  const [modal, setModal] = useState(null);
  return (
    <AdminLayout title="Loại sản phẩm" actions={<button className="btn btn-primary btn-sm" onClick={() => setModal({})}><Icon name="plus" size={16} /> Thêm loại</button>}>
      <div className="card">
        {loading ? <Spinner /> : (
          <table className="table">
            <thead><tr><th>Mã</th><th>Tên loại</th><th>Mô tả</th><th className="right">Chi phí đóng gói</th><th>Trạng thái</th><th /></tr></thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.categoryId}>
                  <td className="mono">{c.categoryId}</td>
                  <td className="bold">{c.categoryName}</td>
                  <td className="small muted">{c.description}</td>
                  <td className="right">{money(c.packagingCost)}</td>
                  <td>{c.status ? <Badge tone="success">Đang kinh doanh</Badge> : <Badge tone="neutral">Ngừng kinh doanh</Badge>}</td>
                  <td className="right"><button className="btn btn-ghost btn-sm" onClick={() => setModal({ c })}><Icon name="edit" size={16} /> Sửa</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {modal && <CategoryModal c={modal.c} onClose={() => setModal(null)} onSave={async (f) => { await saveCategory({ ...f, categoryId: modal.c?.categoryId }); toast.success('Đã lưu loại sản phẩm'); reload(); }} />}
    </AdminLayout>
  );
}

export function ShipCostsPage() {
  const { data, loading, reload } = useAsync(() => listShipCostsAdmin(), []);
  const toast = useToast();
  const [edits, setEdits] = useState({});
  const [kw, setKw] = useState('');
  const list = (data || []).filter((s) => s.city.toLowerCase().includes(kw.toLowerCase()));
  return (
    <AdminLayout title="Phí vận chuyển">
      <div className="alert alert-info mb-16"><Icon name="info" size={18} /> Mã tỉnh/thành là PROVINCE_ID của Viettel Post. Tỉnh/thành không có trong bảng thì không giao. Phí ship chiều về khi giao thất bại hoặc trả hàng do LAVEN chịu.</div>
      <div className="card">
        <div className="toolbar"><input className="input" placeholder="Tìm tỉnh/thành…" value={kw} onChange={(e) => setKw(e.target.value)} /><span className="muted small" style={{ marginLeft: 'auto' }}>{data?.length ?? 0} tỉnh/thành</span></div>
        {loading ? <Spinner /> : (
          <table className="table">
            <thead><tr><th>Mã</th><th>Tỉnh/Thành phố</th><th className="right">Phí hiện tại</th><th style={{ width: 280 }}>Cập nhật</th></tr></thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.shipCostId}>
                  <td className="mono">{s.shipCostId}</td>
                  <td className="bold">{s.city}</td>
                  <td className="right">{money(s.priceShip)}</td>
                  <td>
                    <div className="row">
                      <input className="input input-sm" type="number" step={1000} style={{ width: 120 }} value={edits[s.shipCostId] ?? s.priceShip} onChange={(e) => setEdits({ ...edits, [s.shipCostId]: e.target.value })} />
                      <button className="btn btn-primary btn-sm" disabled={edits[s.shipCostId] === undefined || Number(edits[s.shipCostId]) === s.priceShip}
                        onClick={async () => { try { await updateShipCost(s.shipCostId, edits[s.shipCostId]); toast.success(`Đã cập nhật phí ${s.city}`); setEdits({ ...edits, [s.shipCostId]: undefined }); reload(); } catch (e) { toast.error(e.message); } }}>Lưu</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AdminLayout>
  );
}
