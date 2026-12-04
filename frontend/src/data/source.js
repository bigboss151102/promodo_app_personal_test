/* Chọn nơi lưu dữ liệu. Component không gọi thẳng nơi lưu mà đi qua các file *.repo.js,
   nên khi có backend chỉ cần đổi VITE_DATA_SOURCE, không phải sửa component. */
import { localAdapter } from './adapters/local.js';
import { httpAdapter } from './adapters/http.js';

export const source = import.meta.env.VITE_DATA_SOURCE === 'http' ? httpAdapter : localAdapter;

// Ghi dữ liệu nền: giao diện cập nhật ngay, lỗi lưu (mạng…) chỉ ghi ra console
export const persist = (key, value) => source.write(key, value).catch(err => console.error(`Không lưu được "${key}"`, err));
