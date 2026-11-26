// Admin nhập hãng bay và quy định hành lý cho chatbot tư vấn (AirlineController).
// Chưa có dữ liệu hãng bay thì chatbot trả lời "chưa có dữ liệu".
import http from '../api/http.js';

const clean = (params) => Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value != null));

/** Lọc: airlineName, status (true | false), verifiedFrom, verifiedTo (YYYY-MM-DD) */
export const listAirlines = (filter = {}) => http.get('/api/admin/airlines', { params: clean(filter) });
export const getAirline = (airlineId) => http.get(`/api/admin/airlines/${encodeURIComponent(airlineId)}`);

/** body: { airlineName, baggagePolicyUrl, verifiedAt, status }. Sửa phải gửi kèm status, thiếu sẽ thành ngừng dùng */
export const saveAirline = ({ airlineId, ...body }) => (airlineId
  ? http.put(`/api/admin/airlines/${encodeURIComponent(airlineId)}`, body)
  : http.post('/api/admin/airlines', body));

/** Ngừng dùng hãng (không xóa thật) */
export const deactivateAirline = (airlineId) => http.delete(`/api/admin/airlines/${encodeURIComponent(airlineId)}`);

/** Quy định hành lý; lọc theo airlineId, baggageType… */
export const listBaggageRules = (filter = {}) => http.get('/api/admin/baggage-rules', { params: clean(filter) });

/** body: { baggageType, fareClass, pieceCount, maxWeight, maxLength, maxWidth, maxHeight, maxTotalDimension, note } */
export const saveBaggageRule = (airlineId, { baggageRuleId, ...body }) => (baggageRuleId
  ? http.put(`/api/admin/baggage-rules/${encodeURIComponent(baggageRuleId)}`, body)
  : http.post(`/api/admin/airlines/${encodeURIComponent(airlineId)}/baggage-rules`, body));

export const deleteBaggageRule = (baggageRuleId) => http.delete(`/api/admin/baggage-rules/${encodeURIComponent(baggageRuleId)}`);
