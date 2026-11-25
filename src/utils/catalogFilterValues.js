// Giữ tương thích với liên kết cũ chỉ chứa một giá trị.
export function filterValues(value) {
  if (!value) return [];
  if (value.startsWith('[')) {
    try {
      const values = JSON.parse(value);
      if (Array.isArray(values)) return [...new Set(values.filter((item) => typeof item === 'string' && item))];
    } catch { /* Tên thuộc tính có thể bắt đầu bằng dấu ngoặc. */ }
  }
  return [value];
}

export function encodeFilterValues(values) {
  return values.length > 1 || values[0]?.startsWith('[') ? JSON.stringify(values) : values[0] ?? '';
}
