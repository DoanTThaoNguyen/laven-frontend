import { Link, buildQuery } from '../../router.jsx';
import { Empty, ErrorBox, Spinner } from '../../components/ui.jsx';
import { PageLinks } from '../../components/OrderParts.jsx';

/** Bảng dữ liệu dạng Page của backend: { content, number, size, totalPages, totalElements }. Trang hiện tại nằm ở query.page */
export function RecordsTable({ result, headings, render, basePath, query, empty = 'Không tìm thấy bản ghi phù hợp' }) {
  if (result.loading) return <Spinner />;
  if (result.error) return <ErrorBox error={result.error} />;
  const rows = result.data?.content ?? [];
  return <div className="card">
    {rows.length ? <>
      <div className="table-wrap"><table className="table">
        <thead><tr>{headings.map((heading, index) => <th key={index} scope="col">{heading}</th>)}</tr></thead>
        <tbody>{rows.map(render)}</tbody>
      </table></div>
      <PageLinks data={result.data} link={(next) => basePath + buildQuery({ ...query, page: next || undefined })} />
    </> : <Empty title={empty} />}
  </div>;
}

export function RecordLink({ to, children }) {
  return <Link className="link bold" to={to}>{children}</Link>;
}

/** Một ô lọc gồm 2 input "từ – đến" (khoảng ngày hoặc khoảng tiền), giá trị đọc từ query */
export function RangeField({ label, query, fromName, toName, type = 'number' }) {
  const props = type === 'date'
    ? { type: 'date' }
    : { type: 'number', min: 0, step: 1000, inputMode: 'numeric' };
  return <div className="field">
    <span className="label">{label}</span>
    <div className="filter-range">
      <input className="input" name={fromName} aria-label={`${label} từ`} defaultValue={query[fromName]} placeholder="Từ" {...props} />
      <span aria-hidden="true">–</span>
      <input className="input" name={toName} aria-label={`${label} đến`} defaultValue={query[toName]} placeholder="Đến" {...props} />
    </div>
  </div>;
}

/** Nút Lọc và Xóa lọc: luôn nằm ở ô cuối của lưới bộ lọc */
export function FilterActions({ resetTo }) {
  return <div className="filter-actions">
    <button className="btn btn-primary">Lọc</button>
    <Link className="btn btn-outline" to={resetTo}>Xóa lọc</Link>
  </div>;
}

export function StatusSelect({ label, name, value, values }) {
  return <label className="field"><span className="label">{label}</span>
    <select className="select" name={name} defaultValue={value || ''}>
      <option value="">Tất cả</option>
      {Object.entries(values).map(([key, option]) => <option key={key} value={key}>{option.label || option}</option>)}
    </select>
  </label>;
}
