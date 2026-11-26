// Admin nhập hãng bay và quy định hành lý. Chatbot tư vấn dùng dữ liệu này để trả lời
// "vali này có xách tay lên máy bay được không"; chưa có hãng thì chatbot trả lời chưa có dữ liệu.
import { useState } from 'react';
import { Link, buildQuery, navigate } from '../../router.jsx';
import AdminLayout from '../../layouts/AdminLayout.jsx';
import { Icon } from '../../components/Icon.jsx';
import { Badge, ConfirmModal, Empty, ErrorBox, Field, Modal, Spinner, useAsync } from '../../components/ui.jsx';
import { useToast } from '../../store/hooks.js';
import { deactivateAirline, deleteBaggageRule, getAirline, listAirlines, listBaggageRules, saveAirline, saveBaggageRule } from '../../services/airlineService.js';
import { fmtDate, todayStr } from '../../utils/format.js';
import { FilterActions, RangeField, RecordLink } from './RecordsTable.jsx';

const BAGGAGE_TYPE = { CARRY_ON: 'Xách tay', CHECKED: 'Ký gửi' };
const AIRLINE_STATUS = { true: 'Đang dùng', false: 'Ngừng dùng' };

const StatusBadge = ({ active }) => (active ? <Badge tone="success">Đang dùng</Badge> : <Badge tone="danger">Ngừng dùng</Badge>);

/** Thêm / sửa hãng bay. Sửa thì gửi kèm status để không bị chuyển sang ngừng dùng */
function AirlineModal({ airline, onClose, onSaved }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await saveAirline({
        airlineId: airline?.airlineId,
        airlineName: String(form.get('airlineName')).trim(),
        baggagePolicyUrl: String(form.get('baggagePolicyUrl')).trim(),
        verifiedAt: form.get('verifiedAt'),
        status: airline ? form.get('status') === 'on' : true,
      });
      await onSaved();
      onClose();
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }
  return <Modal title={airline ? `Sửa hãng ${airline.airlineName}` : 'Thêm hãng bay'} onClose={onClose}>
    <form className="stack" onSubmit={submit}>
      <Field label="Tên hãng bay" required><input className="input" name="airlineName" required maxLength={100} defaultValue={airline?.airlineName} placeholder="Vietjet Air" /></Field>
      <Field label="Link chính sách hành lý" required hint="Trang quy định hành lý chính thức của hãng, bắt đầu bằng https://">
        <input className="input" name="baggagePolicyUrl" type="url" required maxLength={500} defaultValue={airline?.baggagePolicyUrl} placeholder="https://" />
      </Field>
      <Field label="Ngày kiểm tra lại quy định" required><input className="input" name="verifiedAt" type="date" required max={todayStr()} defaultValue={airline?.verifiedAt || todayStr()} /></Field>
      {airline && <label className="checkbox"><input type="checkbox" name="status" defaultChecked={airline.status} /> Đang dùng (chatbot chỉ dùng hãng đang dùng)</label>}
      <ErrorBox error={error} />
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-outline" onClick={onClose}>Đóng</button>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
      </div>
    </form>
  </Modal>;
}

export function AirlinesPage({ query }) {
  const key = JSON.stringify(query);
  const airlines = useAsync(() => listAirlines({
    airlineName: query.airlineName, status: query.status, verifiedFrom: query.from, verifiedTo: query.to,
  }), [key]);
  const rules = useAsync(() => listBaggageRules(), []);
  const toast = useToast();
  const [modal, setModal] = useState(null);
  const ruleCount = (airlineId) => rules.data?.filter((rule) => rule.airline?.airlineId === airlineId).length ?? '…';
  const reload = () => Promise.all([airlines.reload(), rules.reload()]);

  async function setActive(airline, active) {
    try {
      if (active) await saveAirline({ ...airline, status: true });
      else await deactivateAirline(airline.airlineId);
      toast.success(active ? `Đã dùng lại ${airline.airlineName}` : `Đã ngừng dùng ${airline.airlineName}`);
      await reload();
    } catch (failure) {
      toast.error(failure.message);
    }
  }

  return <AdminLayout title="Hãng bay và hành lý" actions={<button className="btn btn-primary btn-sm" onClick={() => setModal({})}><Icon name="plus" size={16} /> Thêm hãng bay</button>}>
    <div className="alert alert-info mb-16"><Icon name="info" size={18} /> Chatbot tư vấn dùng các hãng <strong>đang dùng</strong> và quy định hành lý bên dưới để trả lời khách. Chưa có hãng nào thì chatbot trả lời là chưa có dữ liệu.</div>
    <form key={key} className="card toolbar mb-16 admin-record-filters" style={{ '--filter-cols': 4 }} onSubmit={(event) => {
      event.preventDefault();
      navigate('/admin/airlines' + buildQuery(Object.fromEntries(new FormData(event.currentTarget))));
    }}>
      <label className="field"><span className="label">Tên hãng</span><input className="input" name="airlineName" defaultValue={query.airlineName} placeholder="Vietjet…" /></label>
      <label className="field"><span className="label">Trạng thái</span>
        <select className="select" name="status" defaultValue={query.status || ''}>
          <option value="">Tất cả</option>
          {Object.entries(AIRLINE_STATUS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <RangeField label="Ngày kiểm tra" type="date" query={query} fromName="from" toName="to" />
      <FilterActions resetTo="/admin/airlines" />
    </form>
    <div className="card">
      {airlines.loading ? <Spinner /> : airlines.error ? <ErrorBox error={airlines.error} /> : airlines.data.length ? (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Hãng bay</th><th>Chính sách hành lý</th><th>Ngày kiểm tra</th><th>Số quy định</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>{airlines.data.map((airline) => <tr key={airline.airlineId}>
            <td><RecordLink to={`/admin/airlines/${airline.airlineId}`}>{airline.airlineName}</RecordLink><div className="xs muted">{airline.airlineId}</div></td>
            <td><a className="link small" href={airline.baggagePolicyUrl} target="_blank" rel="noreferrer">Mở trang của hãng <Icon name="external" size={14} /></a></td>
            <td className="small">{fmtDate(airline.verifiedAt)}</td>
            <td>{ruleCount(airline.airlineId)}</td>
            <td><StatusBadge active={airline.status} /></td>
            <td className="right nowrap">
              <Link className="btn btn-outline btn-sm" to={`/admin/airlines/${airline.airlineId}`}>Quy định</Link>
              <button className="btn btn-ghost btn-sm" title="Sửa" aria-label={`Sửa ${airline.airlineName}`} onClick={() => setModal({ airline })}><Icon name="edit" size={16} /></button>
              {airline.status
                ? <button className="btn btn-ghost btn-sm" title="Ngừng dùng" aria-label={`Ngừng dùng ${airline.airlineName}`} onClick={() => setModal({ stop: airline })}><Icon name="lock" size={16} /></button>
                : <button className="btn btn-ghost btn-sm" title="Dùng lại" aria-label={`Dùng lại ${airline.airlineName}`} onClick={() => setActive(airline, true)}><Icon name="unlock" size={16} /></button>}
            </td>
          </tr>)}</tbody>
        </table></div>
      ) : <Empty icon="map" title="Chưa có hãng bay nào">Thêm hãng bay để chatbot tư vấn được quy định hành lý.</Empty>}
    </div>
    {modal && !modal.stop && <AirlineModal airline={modal.airline} onClose={() => setModal(null)} onSaved={reload} />}
    {modal?.stop && <ConfirmModal title="Ngừng dùng hãng bay" danger confirmText="Ngừng dùng" onClose={() => setModal(null)}
      message={`Chatbot sẽ không dùng quy định của ${modal.stop.airlineName} nữa. Quy định vẫn được giữ lại để dùng lại sau.`}
      onConfirm={() => setActive(modal.stop, false)} />}
  </AdminLayout>;
}

const numberOrNull = (value) => (value === '' || value == null ? null : Number(value));

/** Thêm / sửa quy định hành lý. Kích thước: nhập đủ dài, rộng, cao hoặc tổng 3 chiều */
function RuleModal({ airlineId, rule, onClose, onSaved }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const sizes = ['maxLength', 'maxWidth', 'maxHeight'].filter((name) => form[name] !== '').length;
    if (sizes !== 0 && sizes !== 3) return setError('Nhập đủ dài, rộng, cao hoặc bỏ trống cả 3.');
    if (sizes === 0 && form.maxTotalDimension === '') return setError('Cần nhập kích thước 3 chiều hoặc tổng 3 chiều tối đa.');
    setBusy(true);
    setError(null);
    try {
      await saveBaggageRule(airlineId, {
        baggageRuleId: rule?.baggageRuleId,
        baggageType: form.baggageType,
        fareClass: form.fareClass.trim(),
        pieceCount: Number(form.pieceCount),
        maxWeight: Number(form.maxWeight),
        maxLength: numberOrNull(form.maxLength),
        maxWidth: numberOrNull(form.maxWidth),
        maxHeight: numberOrNull(form.maxHeight),
        maxTotalDimension: numberOrNull(form.maxTotalDimension),
        note: form.note.trim() || null,
      });
      await onSaved();
      onClose();
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }
  const size = (name, label) => <Field label={label}><input className="input" name={name} type="number" min="0.1" step="0.1" defaultValue={rule?.[name] ?? ''} /></Field>;
  return <Modal size="lg" title={rule ? 'Sửa quy định hành lý' : 'Thêm quy định hành lý'} onClose={onClose}>
    <form className="stack" onSubmit={submit}>
      <div className="form-grid">
        <Field label="Loại hành lý" required>
          <select className="select" name="baggageType" defaultValue={rule?.baggageType || 'CARRY_ON'}>
            {Object.entries(BAGGAGE_TYPE).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        <Field label="Hạng vé" required hint="Ghi đúng tên hạng vé của hãng, VD: Eco, Deluxe, Phổ thông">
          <input className="input" name="fareClass" required maxLength={100} defaultValue={rule?.fareClass} />
        </Field>
        <Field label="Số kiện" required hint="0 = hạng vé này không có loại hành lý đó"><input className="input" name="pieceCount" type="number" min="0" step="1" required defaultValue={rule?.pieceCount ?? 1} /></Field>
        <Field label="Cân nặng tối đa mỗi kiện (kg)" required><input className="input" name="maxWeight" type="number" min="0.1" step="0.1" required defaultValue={rule?.maxWeight} /></Field>
      </div>
      <p className="muted small mb-0">Kích thước tối đa (cm): nhập đủ dài, rộng, cao, hoặc chỉ nhập tổng 3 chiều (thường dùng cho ký gửi).</p>
      <div className="grid-4">
        {size('maxLength', 'Dài')}{size('maxWidth', 'Rộng')}{size('maxHeight', 'Cao')}{size('maxTotalDimension', 'Tổng 3 chiều')}
      </div>
      <Field label="Ghi chú"><textarea className="textarea" name="note" maxLength={500} defaultValue={rule?.note || ''} placeholder="VD: Gồm 1 kiện chính và 1 túi phụ kiện nhỏ" /></Field>
      <ErrorBox error={error} />
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-outline" onClick={onClose}>Đóng</button>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu quy định'}</button>
      </div>
    </form>
  </Modal>;
}

const sizeText = (rule) => [
  rule.maxLength != null ? `${rule.maxLength} × ${rule.maxWidth} × ${rule.maxHeight} cm` : '',
  rule.maxTotalDimension != null ? `tổng 3 chiều ≤ ${rule.maxTotalDimension} cm` : '',
].filter(Boolean).join(' · ');

export function AirlineDetailPage({ params }) {
  const airline = useAsync(() => getAirline(params.id), [params.id]);
  const rules = useAsync(() => listBaggageRules({ airlineId: params.id }), [params.id]);
  const toast = useToast();
  const [modal, setModal] = useState(null);
  const data = airline.data;
  return <AdminLayout title={data ? data.airlineName : 'Hãng bay'} actions={<Link to="/admin/airlines" className="btn btn-outline">Về danh sách</Link>}>
    {airline.loading ? <Spinner /> : airline.error ? <ErrorBox error={airline.error} /> : <div className="stack">
      <section className="card card-body row-between wrap">
        <div className="stack-sm">
          <div className="row wrap"><h2 className="mb-0">{data.airlineName}</h2><StatusBadge active={data.status} /></div>
          <span className="small muted">Kiểm tra lại ngày {fmtDate(data.verifiedAt)} · <a className="link" href={data.baggagePolicyUrl} target="_blank" rel="noreferrer">Chính sách hành lý của hãng <Icon name="external" size={14} /></a></span>
        </div>
        <button className="btn btn-outline" onClick={() => setModal({ airline: true })}><Icon name="edit" size={16} /> Sửa hãng</button>
      </section>
      <section className="card">
        <div className="card-header row-between">
          <h2>Quy định hành lý</h2>
          <button className="btn btn-primary btn-sm" disabled={!data.status} title={data.status ? undefined : 'Hãng đã ngừng dùng'} onClick={() => setModal({ rule: null })}><Icon name="plus" size={16} /> Thêm quy định</button>
        </div>
        {!data.status && <div className="alert alert-warning" style={{ margin: 16 }}>Hãng đang ngừng dùng nên không thêm được quy định mới. Bật lại ở nút Sửa hãng.</div>}
        {rules.loading ? <Spinner /> : rules.error ? <ErrorBox error={rules.error} /> : rules.data.length ? (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Loại</th><th>Hạng vé</th><th>Số kiện</th><th>Cân nặng tối đa</th><th>Kích thước tối đa</th><th>Ghi chú</th><th /></tr></thead>
            <tbody>{rules.data.map((rule) => <tr key={rule.baggageRuleId}>
              <td><Badge tone={rule.baggageType === 'CARRY_ON' ? 'info' : 'accent'} plain>{BAGGAGE_TYPE[rule.baggageType]}</Badge></td>
              <td className="bold">{rule.fareClass}</td>
              <td>{rule.pieceCount === 0 ? 'Không có' : rule.pieceCount}</td>
              <td>{rule.maxWeight} kg</td>
              <td className="small">{sizeText(rule)}</td>
              <td className="small muted">{rule.note || '—'}</td>
              <td className="right nowrap">
                <button className="btn btn-ghost btn-sm" title="Sửa" aria-label={`Sửa quy định ${rule.fareClass}`} onClick={() => setModal({ rule })}><Icon name="edit" size={16} /></button>
                <button className="btn btn-ghost btn-sm" title="Xóa" aria-label={`Xóa quy định ${rule.fareClass}`} onClick={() => setModal({ remove: rule })}><Icon name="trash" size={16} /></button>
              </td>
            </tr>)}</tbody>
          </table></div>
        ) : <Empty icon="bag" title="Chưa có quy định hành lý">Thêm quy định xách tay và ký gửi theo từng hạng vé.</Empty>}
      </section>
    </div>}
    {modal?.airline && <AirlineModal airline={data} onClose={() => setModal(null)} onSaved={airline.reload} />}
    {modal && 'rule' in modal && <RuleModal airlineId={params.id} rule={modal.rule} onClose={() => setModal(null)} onSaved={rules.reload} />}
    {modal?.remove && <ConfirmModal title="Xóa quy định hành lý" danger confirmText="Xóa" onClose={() => setModal(null)}
      message={`Xóa quy định ${BAGGAGE_TYPE[modal.remove.baggageType].toLowerCase()} hạng ${modal.remove.fareClass}?`}
      onConfirm={async () => { await deleteBaggageRule(modal.remove.baggageRuleId); toast.success('Đã xóa quy định'); await rules.reload(); }} />}
  </AdminLayout>;
}
