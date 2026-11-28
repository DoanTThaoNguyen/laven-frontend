import { useEffect, useRef, useState } from 'react';
import { ErrorBox } from '../../components/ui.jsx';
import { useToast } from '../../store/hooks.js';
import ProductSaleStatus from './ProductSaleStatus.jsx';
import { Link, buildQuery } from '../../router.jsx';
import { USE_MOCK } from '../../api/http.js';
import { getProductImportTemplate, previewProductImport, saveProduct, validateProductImport } from '../../services/productAdminService.js';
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
  const [rows, setRows] = useState([]);
  const [previewProblems, setPreviewProblems] = useState([]);
  const [validationProblems, setValidationProblems] = useState([]);
  const [unknownResult, setUnknownResult] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(null);
  const activeCategories = categories.filter(({ status }) => status);
  const createdCount = rows.filter(({ productId }) => productId).length;
  const problems = previewProblems.length ? previewProblems : validationProblems;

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
    setPreviewProblems([]);
    setValidationProblems([]);
    setUnknownResult(false);
    try {
      const data = await previewProductImport(file);
      setRows(data.rows.map((row) => ({ data: row, photos: [], coverKey: null, coverId: null })));
      setPreviewProblems(data.errors);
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

  async function save() {
    if (busy || previewProblems.length || unknownResult || !rows.length) return;
    setError(null);
    setValidationProblems([]);
    setBusy('Đang kiểm tra tất cả dòng…');
    let createdNow = 0;

    try {
      const pending = rows.filter(({ productId }) => !productId).map(({ data }) => data);
      if (pending.length) {
        const errors = await validateProductImport(pending);
        if (errors.length) {
          setValidationProblems(errors);
          return;
        }
      }

      for (const row of rows) {
        const { line, ...fields } = row.data;
        let productId = row.productId;
        if (!productId) {
          setBusy(`Đang tạo sản phẩm dòng ${line}…`);
          try {
            const saved = await saveProduct({
              ...fields,
              categoryId: fields.categoryId.trim().toUpperCase(),
              maxQuantityPerOrder: fields.maxQuantityPerOrder ?? 5,
              stopSellingReason: fields.status === false ? fields.stopSellingReason?.trim() : null,
            });
            if (!saved?.productId) throw new Error('Phản hồi thiếu mã sản phẩm.');
            productId = saved.productId;
            updateRow(line, { productId });
            createdNow += 1;
          } catch (failure) {
            if (!failure.status || failure.status >= 500) {
              setUnknownResult(true);
              throw new Error(`Dòng ${line} · Chưa xác định đã lưu. Kiểm tra danh sách sản phẩm trước khi nhập lại.`);
            }
            throw new Error(`Dòng ${line} · Tạo sản phẩm · ${failure.message}`);
          }
        }

        if (photosHaveChanges(row.photos, row.coverKey, row.coverId)) {
          setBusy(`Đang lưu ảnh dòng ${line}…`);
          const photoError = await persistProductPhotos(productId, row.photos, row.coverKey, row.coverId,
            (photos) => updateRow(line, { photos }), (coverId) => updateRow(line, { coverId }));
          updateRow(line, { photoError });
          if (photoError) throw new Error(`Dòng ${line} · Lưu ảnh · ${photoError}`);
        }
      }

      onClose();
      toast.success('Thêm sản phẩm thành công');
    } catch (failure) {
      setError(failure);
    } finally {
      if (createdNow) onImported();
      setBusy('');
    }
  }

  return <dialog ref={dialog} className={`product-import-dialog${rows.length ? ' product-import-dialog-preview' : ''}`}
    aria-labelledby="product-import-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="card-header">
      <h2 id="product-import-title">Nhập nhanh sản phẩm</h2>
    </div>
    <div className="card-body stack product-import-body">
      {USE_MOCK ? <p>Chức năng nhập Excel và CSV cần kết nối backend LAVEN.</p> : <>
        {!createdCount && !unknownResult && <div className="stack product-import-tools">
          <div className="row wrap">
            <button type="button" className="btn btn-outline btn-sm" disabled={!!busy} onClick={() => download('xlsx')}>Tải mẫu Excel</button>
            <button type="button" className="btn btn-outline btn-sm" disabled={!!busy} onClick={() => download('csv')}>Tải mẫu CSV</button>
          </div>
          <div className="product-import-file">
            <label className="label" htmlFor="product-import-file">Chọn file Excel hoặc CSV</label>
            <input id="product-import-file" type="file" accept=".xlsx,.csv" aria-describedby="product-import-file-help"
              disabled={!!busy} onChange={chooseFile} />
          </div>
            <p id="product-import-file-help" className="small muted mb-0 product-import-help">
              Một dòng cho mỗi sản phẩm. Tối đa 50 dòng, 2 MB. Điền mã loại vào cột categoryId.
            </p>
          {activeCategories.length > 0 &&
            <p className="small muted mb-0 product-import-category-note">{activeCategories.map((c) => c.categoryId + ' – ' + c.categoryName).join(' · ')}</p>}
        </div>}
        <ErrorBox error={error} />
        {(error || problems.length > 0) && createdCount > 0 && (
          <p className="small muted">Nếu tải lại file, bỏ những dòng đã có mã sản phẩm để tránh tạo trùng.</p>
        )}
        {problems.length > 0 && <div className="alert alert-danger product-import-problems" role="alert">
          <div><strong>Sửa file rồi tải lại</strong>
            <ul>{problems.map((problem, index) => <li key={index}>
              Dòng {problem.line} · {problem.column} · {problem.message}
            </li>)}</ul>
          </div>
        </div>}
        {rows.length > 0 && <>
          <p className="mb-0">{createdCount ? `Đã nhập ${createdCount}/${rows.length} sản phẩm` : rows.length + ' sản phẩm trong file'}</p>
          <div className="product-import-table">
            <table className="table" role="table" aria-label="Bảng xem trước sản phẩm">
              <thead role="rowgroup"><tr role="row"><th scope="col">Dòng</th>
                {columns.map(([key, title]) => <th key={key} scope="col" className={`product-import-${key}`}>{title}</th>)}
                <th scope="col" className="product-import-photos">Ảnh dùng chung</th>
                <th scope="col" className="product-import-status">Trạng thái</th>
                {createdCount > 0 && <th scope="col" className="product-import-result">Kết quả</th>}
              </tr></thead>
              <tbody role="rowgroup">{rows.map((row) => {
                const { data, photos, coverKey, photoError, productId } = row;
                return <tr key={data.line} role="row">
                  <td role="cell"><span className="product-import-cell-label" aria-hidden="true">Dòng</span>{data.line}</td>
                  {columns.map(([key, title]) => <td key={key} role="cell" className={`product-import-${key}`}>
                    <span className="product-import-cell-label" aria-hidden="true">{title}</span>
                    {key === 'categoryId'
                      ? (categories.find((c) => c.categoryId === data.categoryId?.toUpperCase())?.categoryName ?? data.categoryId ?? '—')
                      : (data[key] ?? '—')}
                  </td>)}
                  <td role="cell" className="product-import-photos">
                    <span className="product-import-cell-label" aria-hidden="true">Ảnh dùng chung</span>
                    <ProductPhotoFields photos={photos} coverKey={coverKey}
                      label={'Chọn ảnh cho dòng ' + data.line}
                      onChange={(value) => updateRow(data.line, { photos: value })}
                      onCover={(value) => updateRow(data.line, { coverKey: value })}
                      onError={(message) => updateRow(data.line, { photoError: message })} disabled={!!busy} />
                    {photoError && <p className="small" role="alert">{photoError}</p>}
                  </td>
                  <td role="cell" className="product-import-status">
                    <span className="product-import-cell-label" aria-hidden="true">Trạng thái</span>
                    <ProductSaleStatus name={'product-sale-status-' + data.line} status={data.status}
                      disabled={!!busy || !!productId || unknownResult} onChange={(status) => updateRow(data.line, {
                        data: { ...data, status },
                      })} />
                    {!data.status && <input className="input" maxLength={500} placeholder="Nhập lý do ngừng bán"
                      aria-label={'Lý do ngừng bán dòng ' + data.line} value={data.stopSellingReason ?? ''}
                      disabled={!!busy || !!productId || unknownResult} onChange={(event) => updateRow(data.line, {
                        data: { ...data, stopSellingReason: event.target.value },
                      })} />}
                  </td>
                  {createdCount > 0 && <td role="cell" className="product-import-result">
                    <span className="product-import-cell-label" aria-hidden="true">Kết quả</span>
                    {productId ? <>
                    <strong>{productId}</strong><br />
                    {!busy && <Link to={'/admin/products' + buildQuery({
                      product: productId, category: data.categoryId?.trim().toUpperCase(), status: data.status ? 'coming-soon' : 'off',
                    })} onClick={onClose}>Quản lý biến thể & tồn kho</Link>}
                  </> : 'Chưa tạo'}</td>}
                </tr>;
              })}</tbody>
            </table>
          </div>
        </>}
      </>}
    </div>
    <div className="card-footer row-between wrap">
      <span role="status" className="small muted">{busy}</span>
      <div className="row product-import-actions">
        <button type="button" className="btn btn-outline" disabled={!!busy} onClick={onClose}>Đóng</button>
        {rows.length > 0 &&
          <button type="button" className="btn btn-primary" disabled={!!busy || previewProblems.length > 0 || unknownResult} onClick={save}>
            {createdCount > 0 ? 'Tiếp tục nhập' : 'Xác nhận nhập'}
          </button>}
      </div>
    </div>
  </dialog>;
}
