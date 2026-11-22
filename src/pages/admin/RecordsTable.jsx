import { Link } from '../../router.jsx';
import { Empty, ErrorBox, Pager, Spinner, usePaged } from '../../components/ui.jsx';

export function RecordsTable({ result, headings, render, pageKey, empty = 'Không tìm thấy bản ghi phù hợp' }) {
  const paged = usePaged(result.data, 12, pageKey);
  if (result.loading) return <Spinner />;
  if (result.error) return <ErrorBox error={result.error} />;
  return <div className="card">
    {result.data?.length ? <>
      <div className="table-wrap"><table className="table">
        <thead><tr>{headings.map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
        <tbody>{paged.items.map(render)}</tbody>
      </table></div>
      <Pager p={paged} />
    </> : <Empty title={empty} />}
  </div>;
}

export function RecordLink({ to, children }) {
  return <Link className="link bold" to={to}>{children}</Link>;
}

export function StatusSelect({ label, name, value, values }) {
  return <label className="field"><span className="label">{label}</span>
    <select className="select" name={name} defaultValue={value || ''}>
      <option value="">Tất cả</option>
      {Object.entries(values).map(([key, option]) => <option key={key} value={key}>{option.label || option}</option>)}
    </select>
  </label>;
}
