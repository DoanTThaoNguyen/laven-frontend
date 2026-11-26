import { useEffect, useRef, useState } from 'react';
import { ErrorBox } from '../../components/ui.jsx';
import { useToast } from '../../store/hooks.js';
import ProductSaleStatus from './ProductSaleStatus.jsx';
import { Link, buildQuery } from '../../router.jsx';
import { USE_MOCK } from '../../api/http.js';
import { confirmProductImport, getProductImportTemplate, previewProductImport } from '../../services/productAdminService.js';
import ProductPhotoFields, { persistProductPhotos, photosHaveChanges } from './ProductPhotoFields.jsx';

const columns = [
  ['productName', 'Tên sản phẩm'], ['categoryId', 'Loại sản phẩm'],
  ['brand', 'Thương hiệu'], ['origin', 'Xuất xứ'], ['material', 'Chất liệu'],
  ['description', 'Mô tả'], ['waterResistance', 'Chống nước'], ['wheel', 'Bánh xe'],
  ['zipper', 'Khóa kéo'], ['warranty', 'Bảo hành'], ['maxQuantityPerOrder', 'Giới hạn mua'],
];

export default function ProductImportDialog({ onClose, onImported, categories }) {
  const dialog = useRef(null);
  const toast = useToast();
  const [batchId, setBatchId] = useState(null);
  const [rows, setRows] = useState([]);
  const [problems, setProblems] = useState([]);
  const [created, setCreated] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(null);
  const activeCategories = categories.filter(({ status }) => status);

  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  function updateRow(line, change) {
    setRows((list) => list.map((row) => row.data.line === line ? { ...row, ...change } : row));
  }

  async function chooseFile(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setBusy('Đang kiểm tra file…');
    setError(null);
    setRows([]);
    setProblems([]);
    try {
      const data = await previewProductImport(file);
      setBatchId(crypto.randomUUID());
      setRows(data.rows.map((row) => ({ data: row, photos: [], coverKey: null, coverId: null })));
      setProblems(data.errors);
    } catch (error) {
      setError(error);
    } finally {
      setBusy('');
    }
  }

  async function download(format) {
    setBusy('Đang tải mẫu…');
    setError(null);
    try {
      const blob = await getProductImportTemplate(format);
      const href = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = href;
      link.download = 'laven-nhap-san-pham.' + format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (error) {
      setError(error);
    } finally {
      setBusy('');
    }
  }

  async function saveImages(products) {
    let allImagesSaved = true;
    for (const row of rows) {
      const { line } = row.data;
      if (!photosHaveChanges(row.photos, row.coverKey, row.coverId)) continue;
      const product = products.find((item) => item.line === line);
      if (!product) continue;
      setBusy('Đang lưu ảnh cho ' + row.data.productName + '…');
      const photoError = await persistProductPhotos(product.productId, row.photos, row.coverKey, row.coverId,
        (photos) => updateRow(line, { photos }), (coverId) => updateRow(line, { coverId }));
      updateRow(line, { photoError });
      if (photoError) allImagesSaved = false;
    }
    return allImagesSaved;
  }

  async function save() {
    if (busy) return;
    setError(null);
    setBusy('Đang lưu sản phẩm…');
    let products = created;
    try {
      if (!products) {
        const request = confirming ?? { batchId, rows: rows.map(({ data }) => data) };
        setConfirming(request);
        const response = await confirmProductImport(request);
        products = response.products;
        setCreated(products);
      }
      const allImagesSaved = await saveImages(products);
      onImported();
      if (allImagesSaved) {
        onClose();
        toast.success('Thêm sản phẩm thành công');
      }
    } catch (error) {
      if (error.status === 400 && !products) setConfirming(null);
      setError(error);
    } finally {
      setBusy('');
    }
  }

  const missingReason = rows.some(({ data }) => !data.status && !data.stopSellingReason?.trim());
  const hasUnsavedPhotos = created && rows.some((row) => photosHaveChanges(row.photos, row.coverKey, row.coverId));

  return <dialog ref={dialog} className={`product-import-dialog${rows.length ? ' product-import-dialog-preview' : ''}`}
    aria-labelledby="product-import-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="card-header row-between">
      <h2 id="product-import-title">Nhập nhanh sản phẩm</h2>
      <button className="btn btn-outline btn-sm" type="button" disabled={!!busy} onClick={onClose}>Đóng</button>
    </div>
    <div className="card-body stack">
      {USE_MOCK ? <p>Chức năng nhập Excel và CSV cần kết nối backend LAVEN.</p> : <>
        {!created && <div className="stack">
          <div className="row wrap">
            <button type="button" className="btn btn-outline btn-sm" disabled={!!busy} onClick={() => download('xlsx')}>Tải mẫu Excel</button>
            <button type="button" className="btn btn-outline btn-sm" disabled={!!busy} onClick={() => download('csv')}>Tải mẫu CSV</button>
          </div>
          <div className="product-import-file stack-sm">
            <label className="label" htmlFor="product-import-file">Chọn file Excel hoặc CSV</label>
            <input id="product-import-file" type="file" accept=".xlsx,.csv" aria-describedby="product-import-file-help"
              disabled={!!busy || !!confirming} onChange={chooseFile} />
            <p id="product-import-file-help" className="small muted mb-0">
              Một dòng cho mỗi sản phẩm. Tối đa 50 dòng, 2 MB. Điền mã loại vào cột categoryId.
            </p>
          </div>
          {activeCategories.length > 0 &&
            <p className="small muted mb-0">{activeCategories.map((c) => c.categoryId + ' – ' + c.categoryName).join(' · ')}</p>}
        </div>}
        <ErrorBox error={error} />
        {problems.length > 0 && <div className="alert alert-danger" role="alert">
          <div><strong>Sửa file rồi tải lại</strong>
            <ul>{problems.map((problem, index) => <li key={index}>
              Dòng {problem.line} · {problem.column} · {problem.message}
            </li>)}</ul>
          </div>
        </div>}
        {rows.length > 0 && <>
          <p className="mb-0">{created ? 'Đã nhập ' + created.length + ' sản phẩm' : rows.length + ' sản phẩm trong file'}</p>
          <div className="table-wrap product-import-table" tabIndex={0} aria-label="Bảng xem trước sản phẩm">
            <table className="table">
              <thead><tr><th scope="col">Dòng</th>
                {columns.map(([key, title]) => <th key={key} scope="col">{title}</th>)}
                <th scope="col">Ảnh dùng chung</th><th scope="col">Trạng thái</th>
                {created && <th scope="col">Kết quả</th>}
              </tr></thead>
              <tbody>{rows.map((row) => {
                const { data, photos, coverKey, photoError } = row;
                const saved = created?.find((item) => item.line === data.line);
                return <tr key={data.line}>
                  <td>{data.line}</td>
                  {columns.map(([key]) => <td key={key} className={key === 'description' ? 'product-import-description' : ''}>
                    {key === 'categoryId'
                      ? (categories.find((c) => c.categoryId === data.categoryId?.toUpperCase())?.categoryName ?? data.categoryId ?? '—')
                      : (data[key] ?? '—')}
                  </td>)}
                  <td className="product-import-photos">
                    <ProductPhotoFields photos={photos} coverKey={coverKey}
                      label={'Chọn ảnh cho dòng ' + data.line}
                      onChange={(value) => updateRow(data.line, { photos: value })}
                      onCover={(value) => updateRow(data.line, { coverKey: value })}
                      onError={(message) => updateRow(data.line, { photoError: message })} disabled={!!busy} />
                    {photoError && <p className="small" role="alert">{photoError}</p>}
                  </td>
                  <td className="product-import-status">
                    <ProductSaleStatus name={'product-sale-status-' + data.line} status={data.status}
                      disabled={!!busy || !!confirming} onChange={(status) => updateRow(data.line, {
                        data: { ...data, status },
                      })} />
                    {!data.status && <input className="input" maxLength={500} placeholder="Nhập lý do ngừng bán"
                      aria-label={'Lý do ngừng bán dòng ' + data.line} value={data.stopSellingReason ?? ''}
                      disabled={!!busy || !!confirming} onChange={(event) => updateRow(data.line, {
                        data: { ...data, stopSellingReason: event.target.value },
                      })} />}
                  </td>
                  {saved && <td><strong>{saved.productId}</strong><br />
                    <Link to={'/admin/products' + buildQuery({ product: saved.productId })} onClick={onClose}>Quản lý biến thể & tồn kho</Link>
                  </td>}
                </tr>;
              })}</tbody>
            </table>
          </div>
        </>}
        <div className="row-between wrap">
          <span role="status" className="small muted">{busy || (!created && missingReason ? 'Nhập lý do cho sản phẩm ngừng bán.' : '')}</span>
          {rows.length > 0 &&
            <button type="button" className="btn btn-primary" disabled={!!busy || problems.length > 0 || missingReason} onClick={save}>
              {created ? (hasUnsavedPhotos ? 'Lưu phần ảnh' : 'Hoàn tất') : confirming ? 'Thử xác nhận lại' : 'Xác nhận nhập'}
            </button>}
        </div>
      </>}
    </div>
  </dialog>;
}
