/* Legal modal: bilingual Privacy Policy & Terms of Service (Decree 13/2023/ND-CP & GDPR compliant) */
import html from './legal-modal.html?raw';
import { $, $$, esc, mount } from '../../core/dom.js';
import { on } from '../../core/bus.js';
import { settings } from '../../data/settings.repo.js';
import { closableModal } from '../../ui/modal.js';

let activeTab = 'privacy';

const LEGAL_DOCS = {
  privacy: {
    vi: {
      updated: 'Cập nhật lần cuối: 31/12/2026',
      lead: 'Timer Traker tôn trọng quyền riêng tư của bạn và tuân thủ Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân cũng như nguyên tắc GDPR.',
      sections: [
        {
          title: '1. Dữ liệu chúng tôi thu thập',
          items: [
            'Chế độ Khách (Guest): Mọi công việc, deadline, cài đặt và lịch sử Pomodoro chỉ lưu cục bộ trên trình duyệt (localStorage), không gửi lên máy chủ.',
            'Khi đăng nhập Google SSO: Chúng tôi chỉ nhận email đã xác minh, tên hiển thị, ảnh đại diện và mã định danh Google (sub) từ Google ID Token.',
            'Dữ liệu đồng bộ đám mây: Cài đặt ứng dụng, danh sách công việc, sự kiện/deadline và lịch sử phiên tập trung để đồng bộ đa thiết bị. Ảnh hình nền tải lên từ máy chỉ lưu tại trình duyệt, không tải lên máy chủ.',
          ],
        },
        {
          title: '2. Cookie & Bảo mật phiên đăng nhập',
          items: [
            'Access Token (JWT ngắn hạn) chỉ lưu trong bộ nhớ tạm (RAM) của trang, không lưu vào localStorage.',
            'Refresh Token được bảo vệ trong Cookie HttpOnly có xoay vòng (rotation) và phát hiện tái sử dụng trái phép, chỉ dùng để duy trì phiên đăng nhập — không dùng cho quảng cáo hay theo dõi bên thứ ba.',
          ],
        },
        {
          title: '3. Quyền riêng tư trên Bảng xếp hạng (Opt-in)',
          items: [
            'Bảng xếp hạng mặc định TẮT. Bạn chỉ xuất hiện khi chủ động bật tuỳ chọn tham gia.',
            'Chỉ biệt danh công khai (Public Nickname) và thời lượng tập trung được hiển thị; email, tên thật và ảnh đại diện Google của bạn không bao giờ bị hiển thị công khai.',
          ],
        },
        {
          title: '4. Quyền của bạn (Truy cập, Xuất & Xóa vĩnh viễn)',
          items: [
            'Bạn có thể xuất toàn bộ dữ liệu bất cứ lúc nào (JSON trong Cài đặt → Chung, hoặc CSV trong Báo cáo).',
            'Bạn có quyền xóa vĩnh viễn tài khoản và toàn bộ dữ liệu liên quan ngay lập tức qua mục Tài khoản → Xóa tài khoản & dữ liệu (DELETE /api/auth/me).',
          ],
        },
        {
          title: '5. Chia sẻ & xử lý dữ liệu',
          items: [
            'Chúng tôi không bán dữ liệu của bạn và không chia sẻ cho bên thứ ba vì mục đích quảng cáo.',
            'Dữ liệu của bạn không được dùng để huấn luyện mô hình AI và không được gửi đến bất kỳ dịch vụ AI nào của bên thứ ba.',
            'Google chỉ được dùng để xác thực đăng nhập; nhà cung cấp hạ tầng lưu trữ chỉ xử lý dữ liệu theo yêu cầu của chúng tôi để vận hành dịch vụ.',
          ],
        },
      ],
    },
    en: {
      updated: 'Last updated: December 31, 2026',
      lead: 'Timer Traker respects your privacy and follows GDPR principles as well as Vietnam Decree 13/2023/ND-CP on personal data protection.',
      sections: [
        {
          title: '1. Data We Collect',
          items: [
            'Guest Mode: Tasks, deadlines, settings, and Pomodoro history stay exclusively in your browser (localStorage) and are never sent to our servers.',
            'Google SSO Sign-In: We receive only your verified email address, display name, profile avatar, and Google subject ID (sub) from the verified Google ID token.',
            'Cloud Sync Data: Your settings, tasks, deadlines, and completed focus sessions are stored to sync across devices. Uploaded local wallpapers remain on your device and are never uploaded.',
          ],
        },
        {
          title: '2. Cookies & Session Security',
          items: [
            'Short-lived JWT access tokens live strictly in memory and are never written to localStorage.',
            'Refresh tokens are stored in an HttpOnly cookie with token rotation and reuse detection solely to maintain your session — never for ads or cross-site tracking.',
          ],
        },
        {
          title: '3. Opt-in Ranking Privacy',
          items: [
            'Public leaderboard participation is OFF by default and strictly opt-in.',
            'Only your chosen public nickname and focus totals appear on the leaderboard; your email address, real name, and Google profile photo are never shown publicly.',
          ],
        },
        {
          title: '4. Your Rights (Access, Export & Erasure)',
          items: [
            'You may export all your data at any time (JSON backup in Settings → General, or CSV in Reports).',
            'You can permanently delete your account and cascade-erase all stored data immediately via Account → Delete Account & Data (DELETE /api/auth/me).',
          ],
        },
        {
          title: '5. Data Sharing & Processing',
          items: [
            'We never sell your data and never share it with third parties for advertising.',
            'Your data is not used to train AI models and is not sent to any third-party AI service.',
            'Google is used solely to authenticate sign-in; our infrastructure providers process data only on our behalf to operate the service.',
          ],
        },
      ],
    },
  },
  terms: {
    vi: {
      updated: 'Cập nhật lần cuối: 26/12/2026',
      lead: 'Khi sử dụng Timer Traker (bao gồm chế độ Khách và tài khoản Google SSO), bạn đồng ý với các điều khoản sử dụng dưới đây.',
      sections: [
        {
          title: '1. Phạm vi dịch vụ',
          items: [
            'Timer Traker cung cấp công cụ đồng hồ Pomodoro, quản lý công việc, đếm ngược deadline, lịch Âm-Dương, báo cáo tập trung và bảng xếp hạng tự nguyện.',
            'Bạn có thể sử dụng đầy đủ tính năng cơ bản miễn phí ở chế độ Khách mà không cần đăng nhập.',
          ],
        },
        {
          title: '2. Sử dụng hợp lệ & Chống gian lận Bảng xếp hạng',
          items: [
            'Không sử dụng công cụ tự động, gửi phiên tập trung giả mạo thời gian hoặc vượt quá giới hạn hợp lý (tối đa 24 giờ/ngày, không chồng chéo thời gian).',
            'Không sử dụng biệt danh công khai chứa nội dung xúc phạm, mạo danh hoặc vi phạm pháp luật.',
          ],
        },
        {
          title: '3. Quyền sở hữu dữ liệu & Chấm dứt sử dụng',
          items: [
            'Dữ liệu công việc và phiên tập trung thuộc quyền sở hữu của bạn. Chúng tôi không bán dữ liệu người dùng cho bên thứ ba.',
            'Bạn có thể ngừng sử dụng hoặc xóa vĩnh viễn tài khoản bất cứ lúc nào trong phần Tài khoản.',
          ],
        },
      ],
    },
    en: {
      updated: 'Last updated: December 26, 2026',
      lead: 'By using Timer Traker (either in Guest mode or with a Google SSO account), you agree to the following terms of service.',
      sections: [
        {
          title: '1. Scope of Service',
          items: [
            'Timer Traker provides a Pomodoro timer, task manager, deadline countdown, lunar calendar, focus analytics, and an optional opt-in leaderboard.',
            'Core timer and planning features remain usable offline in Guest mode without creating an account.',
          ],
        },
        {
          title: '2. Fair Use & Anti-Cheat Policy',
          items: [
            'Do not automate, spoof, or submit fabricated focus sessions (the server validates elapsed duration, overlapping timestamps, and daily 24-hour caps).',
            'Public leaderboard nicknames must remain respectful and must not impersonate others or contain offensive content.',
          ],
        },
        {
          title: '3. Data Ownership & Termination',
          items: [
            'You retain ownership of your tasks, deadlines, and session records. We never sell user data to third parties.',
            'You may stop using the service or permanently delete your account and all cloud records at any time.',
          ],
        },
      ],
    },
  },
};

function renderLegal() {
  const k = settings.lang === 'en' ? 'en' : 'vi';
  const doc = LEGAL_DOCS[activeTab]?.[k] || LEGAL_DOCS.privacy.vi;
  $$('#legalTabs [data-ltab]').forEach(b => {
    const on = b.dataset.ltab === activeTab;
    b.setAttribute('aria-selected', String(on));
    b.setAttribute('aria-pressed', String(on));
  });
  const body = $('#legalBody');
  if (!body) return;
  body.innerHTML = `
    <div class="legal-meta">${esc(doc.updated)}</div>
    <p class="legal-lead">${esc(doc.lead)}</p>
    ${doc.sections
      .map(
        s => `
      <section class="legal-sec">
        <h3>${esc(s.title)}</h3>
        <ul>${s.items.map(it => `<li>${esc(it)}</li>`).join('')}</ul>
      </section>`,
      )
      .join('')}`;
  body.scrollTop = 0;
}

export function openLegal(tab = 'privacy') {
  activeTab = tab === 'terms' ? 'terms' : 'privacy';
  renderLegal();
  const modal = $('#legalModal');
  if (modal) modal.hidden = false;
}

export const mountLegal = () => mount('legal-modal', html);

export function initLegal() {
  const modal = $('#legalModal');
  if (!modal) return;
  closableModal(modal);
  $('#legalOk').onclick = () => (modal.hidden = true);
  $('#legalTabs').onclick = e => {
    const b = e.target.closest('[data-ltab]');
    if (!b) return;
    activeTab = b.dataset.ltab;
    renderLegal();
  };
  on('lang:changed', () => {
    if (!modal.hidden) renderLegal();
  });
}
