// =====================================================================
// HỆ THỐNG KIỂM TRA TRỰC TUYẾN NGỌC PHÚ
// FILE CẤU HÌNH KẾT NỐI SUPABASE & THƯ VIỆN VECTOR SVG + TIỆN ÍCH CHUNG
// =====================================================================

window.NP = window.NP || {};

window.NP.CONFIG = {
  APP_NAME: 'Kiểm Tra Trực Tuyến Ngọc Phú',
  SCHOOL_NAME: 'THPT Chu Văn An A',
  SUPABASE_URL: 'https://vjvrjcvqbgjpotonxmme.supabase.co',
  SUPABASE_KEY: 'sb_publishable_jkvq7p5aNlCCnulZcTVUag_n5XepalB',
  STORAGE_BUCKET: 'exam-images',
  SESSION_STORAGE_KEY: 'np_exam_session_v1'
};

// Khởi tạo kết nối Supabase
window.NP.sb = window.supabase.createClient(
  window.NP.CONFIG.SUPABASE_URL,
  window.NP.CONFIG.SUPABASE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

// Khu vực cắm các mô-đun ở Bước 2B, 2C, 2D
window.NP.Modules = window.NP.Modules || {};

// Gọi hàm bảo mật RPC trên Supabase
window.NP.rpc = async function (fnName, params = {}) {
  const { data, error } = await window.NP.sb.rpc(fnName, params);
  if (error) {
    throw new Error(error.message || 'Không thể kết nối máy chủ Supabase.');
  }
  return data;
};

// Quản lý phiên đăng nhập cục bộ
window.NP.getSession = function () {
  try {
    const raw = localStorage.getItem(window.NP.CONFIG.SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
};

window.NP.setSession = function (sessionObj) {
  if (!sessionObj) {
    localStorage.removeItem(window.NP.CONFIG.SESSION_STORAGE_KEY);
  } else {
    localStorage.setItem(window.NP.CONFIG.SESSION_STORAGE_KEY, JSON.stringify(sessionObj));
  }
};

// Chống lỗi XSS khi hiển thị chuỗi người dùng
window.NP.esc = function (str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

// Bỏ dấu tiếng Việt phục vụ tìm kiếm siêu nhanh
window.NP.removeAccents = function (str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
};

// Định dạng ngày giờ Việt Nam
window.NP.fmtDateTime = function (iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// Lấy 2 chữ cái đầu làm ảnh đại diện
window.NP.initials = function (fullName) {
  const parts = String(fullName || 'NP').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

// Kiểm tra chuẩn mật khẩu mạnh 8 - 12 ký tự (Hoa, thường, số, đặc biệt, không dấu)
window.NP.checkStrongPassword = function (pw) {
  const s = String(pw || '');
  return {
    lengthOk: s.length >= 8 && s.length <= 12,
    hasUpper: /[A-Z]/.test(s),
    hasLower: /[a-z]/.test(s),
    hasDigit: /[0-9]/.test(s),
    hasSpecial: /[^A-Za-z0-9]/.test(s),
    noSpaceOrAccent: s.length > 0 && /^[!-~]+$/.test(s),
    get valid() {
      return this.lengthOk && this.hasUpper && this.hasLower && this.hasDigit && this.hasSpecial && this.noSpaceOrAccent;
    }
  };
};

// Render công thức KaTeX trong phần tử HTML
window.NP.renderMath = function (el) {
  if (!el || typeof window.renderMathInElement !== 'function') return;
  try {
    window.renderMathInElement(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false },
        { left: '\\(', right: '\\)', display: false },
        { left: '\\[', right: '\\]', display: true }
      ],
      throwOnError: false
    });
  } catch (e) {
    console.warn('KaTeX render warning:', e);
  }
};

// Bộ biểu tượng Vector SVG chuẩn hiện đại (nét mảnh 1.9px, bo tròn)
window.NP.ICONS = {
  logo: `<svg viewBox="0 0 24 24"><path d="M12 3 2 8l10 5 10-5-10-5Z"/><path d="M6 10.5V16c0 1.8 2.7 3 6 3s6-1.2 6-3v-5.5"/><path d="M22 8v6"/></svg>`,
  user: `<svg viewBox="0 0 24 24"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  users: `<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  shield: `<svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></svg>`,
  lock: `<svg viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
  unlock: `<svg viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>`,
  key: `<svg viewBox="0 0 24 24"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>`,
  eye: `<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg viewBox="0 0 24 24"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`,
  fileText: `<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/></svg>`,
  chart: `<svg viewBox="0 0 24 24"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/></svg>`,
  plus: `<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  upload: `<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  download: `<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  search: `<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  edit: `<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  trash: `<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/></svg>`,
  logout: `<svg viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
  check: `<svg viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>`,
  x: `<svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  alert: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
  clock: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  menu: `<svg viewBox="0 0 24 24"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`,
  qr: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h1M20 14h1"/></svg>`,
  play: `<svg viewBox="0 0 24 24"><polygon points="6 3 20 12 6 21 6 3"/></svg>`,
  settings: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>`
};

window.NP.icon = function (name, cls = '') {
  return `<span class="ico ${cls}">${window.NP.ICONS[name] || ''}</span>`;
};

// Thông báo nổi Toast
window.NP.toast = function (message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  const icoName = type === 'success' ? 'check' : type === 'error' ? 'alert' : 'shield';
  el.className = `toast ${type}`;
  el.innerHTML = `${window.NP.icon(icoName)}<div style="flex:1">${window.NP.esc(message)}</div>`;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateX(14px)';
    el.style.transition = 'all 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 3800);
};

// Hộp thoại Modal dùng chung
window.NP.openModal = function ({ title, icon = 'shield', bodyHtml, footerHtml = '', size = '' }) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-backdrop" id="np-modal-backdrop">
      <div class="modal-box ${size === 'lg' ? 'modal-lg' : ''}" role="dialog" aria-modal="true">
        <div class="modal-header">
          <div class="modal-title">${window.NP.icon(icon)}<span>${window.NP.esc(title)}</span></div>
          <button class="btn-icon" id="np-modal-close" type="button" title="Đóng">${window.NP.icon('x', 'ico-sm')}</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
      </div>
    </div>
  `;
  const close = () => { root.innerHTML = ''; };
  document.getElementById('np-modal-close').onclick = close;
  document.getElementById('np-modal-backdrop').onclick = (e) => {
    if (e.target.id === 'np-modal-backdrop') close();
  };
};

window.NP.closeModal = function () {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
};

// Gắn sự kiện hiện/ẩn mật khẩu cho toàn bộ nút mắt
window.NP.bindPasswordEyes = function (scope = document) {
  scope.querySelectorAll('[data-eye-target]').forEach((btn) => {
    btn.onclick = () => {
      const inp = document.getElementById(btn.dataset.eyeTarget);
      if (!inp) return;
      const isHidden = inp.type === 'password';
      inp.type = isHidden ? 'text' : 'password';
      btn.innerHTML = window.NP.icon(isHidden ? 'eyeOff' : 'eye', 'ico-sm');
    };
  });
};
