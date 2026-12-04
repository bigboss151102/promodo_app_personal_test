/* Trạng thái đồng hồ Pomodoro, dùng chung cho timer.js, music.js, tasks.js */
import { store } from '../../core/storage.js';
import { settings } from '../../data/settings.repo.js';

export const pomo = {
  modeIdx: 0, // 0 = Tập trung · 1 = Nghỉ ngắn · 2 = Nghỉ dài
  total: 0,
  left: 0, // số giây của phiên · số giây còn lại
  timer: null, // setInterval đang chạy (null = đang dừng)
  done: 0, // tổng số phiên Tập trung đã xong
  cycle: 0, // số phiên Tập trung đã xong kể từ lần Nghỉ dài gần nhất
  warned: false, // đã báo trước khi hết giờ chưa
  cycleDone: false, // đang Nghỉ dài sau khi xong đủ chu kỳ
};
export const isRunning = () => !!pomo.timer;

export function initPomoState() {
  pomo.total = pomo.left = settings.minutes[0] * 60;
  pomo.done = store.get('pomoDone', 0);
  pomo.cycle = store.get('pomoCycle', 0);
}
