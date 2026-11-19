// Thông báo nổi (toast) góc màn hình
import { createSlice, nanoid } from '@reduxjs/toolkit';

const toastSlice = createSlice({
  name: 'toast',
  initialState: { items: [] },
  reducers: {
    toastAdded: (state, { payload }) => { state.items.push(payload); },
    toastRemoved: (state, { payload: id }) => { state.items = state.items.filter((t) => t.id !== id); },
  },
});

export const { toastAdded, toastRemoved } = toastSlice.actions;

/** dispatch(showToast('Đã lưu', 'success' | 'error' | 'info')) – tự ẩn sau 3,5 giây */
export const showToast = (message, type = 'success') => (dispatch) => {
  const id = nanoid();
  dispatch(toastAdded({ id, message, type }));
  setTimeout(() => dispatch(toastRemoved(id)), 3500);
};

export default toastSlice.reducer;
