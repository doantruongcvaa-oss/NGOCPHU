// =====================================================================
// HỆ THỐNG KHẢO THÍ HYBRID "THẦY PHÚ VẬT LÝ" — v3.2 (config.js)
// Kết nối Supabase (có chống treo timeout), Bộ Icon Vector SVG,
// Danh mục CV 7991, Sinh trắc học Vân tay/Face ID, Google Sheets & Bản quyền
// =====================================================================

window.NP = window.NP || {};

window.NP.CONFIG = {
  APP_NAME: 'THẦY PHÚ VẬT LÝ',
  APP_SYSTEM_TITLE: 'Hệ thống quản trị học tập trực tuyến',
  APP_VERSION: 'v3.2',
  APP_TAGLINE: 'Hệ sinh thái Khảo thí Online • Offline • OMR',
  SCHOOL_NAME: 'TRƯỜNG THPT CHU VĂN AN A',
  DEPARTMENT_NAME: 'SỞ GD&ĐT TP. ĐỒNG NAI',
  COPYRIGHT: {
    owner: 'Đặng Ngọc Phú',
    email: 'ngocphuvl89@gmail.com',
    phone: '0979545416',
    phoneDisplay: '0979 545 416',
    year: '2026',
    version: 'v3.2 Pro (CV 7991 & CV 1239)'
  },
  SUPABASE_URL: 'https://vjvrjcvqbgjpotonxmme.supabase.co',
  SUPABASE_KEY: 'sb_publishable_jkvq7p5aNlCCnulZcTVUag_n5XepalB',
  STORAGE_BUCKET: 'exam-images',
  SESSION_STORAGE_KEY: 'np_exam_session_v1',
  BIO_STORAGE_KEY: 'np_biometric_vault_v3',
  SIDEBAR_PREF_KEY: 'np_sidebar_collapsed_v3'
};

window.NP.PRESETS = {
  SUBJECTS: [
    'Vật lí', 'Toán học', 'Hóa học', 'Sinh học', 'Tin học', 'Công nghệ',
    'Ngữ văn', 'Tiếng Anh', 'Lịch sử', 'Địa lí', 'GDKT & PL'
  ],
  PURPOSES: [
    'Kiểm tra thường xuyên lần 1',
    'Kiểm tra thường xuyên lần 2',
    'Kiểm tra thường xuyên lần 3',
    'Kiểm tra, đánh giá giữa học kì I',
    'Kiểm tra, đánh giá cuối học kì I',
    'Kiểm tra, đánh giá giữa học kì II',
    'Kiểm tra, đánh giá cuối học kì II',
    'Ôn tập chương',
    'Thi thử tốt nghiệp THPT'
  ],
  DURATIONS: [15, 30, 45, 50, 60, 90, 0],
  PHYSICS_CONSTANTS: [
    { name: 'Đổi nhiệt độ Kelvin', val: 'T(K) = t(°C) + 273' },
    { name: 'Hằng số khí lí tưởng', val: 'R = 8,31 J/(mol·K)' },
    { name: 'Hằng số Boltzmann', val: 'k = 1,38·10⁻²³ J/K' },
    { name: 'Số Avogadro', val: 'N_A = 6,02·10²³ mol⁻¹' },
    { name: 'Áp suất chuẩn', val: '1 atm = 1,013·10⁵ Pa | 1 bar = 10⁵ Pa' },
    { name: 'Gia tốc trọng trường', val: 'g = 9,8 m/s² (hoặc 10 m/s²)' },
    { name: 'Tốc độ ánh sáng', val: 'c = 3·10⁸ m/s' },
    { name: 'Hằng số Planck', val: 'h = 6,626·10⁻³⁴ J·s' },
    { name: 'Điện tích nguyên tố', val: 'e = 1,6·10⁻¹⁹ C' },
    { name: '1 amu (u)', val: '1 u ≈ 931,5 MeV/c²' }
  ]
};

// Khởi tạo an toàn Supabase Client (không treo nếu CDN chậm)
if (window.supabase && typeof window.supabase.createClient === 'function') {
  window.NP.sb = window.supabase.createClient(
    window.NP.CONFIG.SUPABASE_URL,
    window.NP.CONFIG.SUPABASE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
} else {
  window.NP.sb = null;
  window.__NP_BOOT_ERR__ = 'Không tải được thư viện Supabase từ máy chủ CDN. Vui lòng kiểm tra kết nối mạng và tải lại trang.';
}

window.NP.Modules = window.NP.Modules || {};

// Gọi RPC có bảo vệ chống treo (Timeout 15 giây)
window.NP.rpc = async function (fnName, params = {}, timeoutMs = 15000) {
  if (!window.NP.sb) {
    throw new Error('Chưa kết nối được thư viện máy chủ Supabase. Hãy kiểm tra mạng và tải lại trang.');
  }
  const timer = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Máy chủ phản hồi quá lâu (có thể dự án Supabase đang tạm ngủ hoặc mạng yếu).')), timeoutMs)
  );
  const { data, error } = await Promise.race([
    window.NP.sb.rpc(fnName, params),
    timer
  ]);
  if (error) {
    throw new Error(error.message || 'Không thể kết nối máy chủ Supabase.');
  }
  return data;
};

window.NP.getSession = function () {
  try {
    const raw = localStorage.getItem(window.NP.CONFIG.SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
};

window.NP.setSession = function (sessionObj) {
  try {
    if (!sessionObj) localStorage.removeItem(window.NP.CONFIG.SESSION_STORAGE_KEY);
    else localStorage.setItem(window.NP.CONFIG.SESSION_STORAGE_KEY, JSON.stringify(sessionObj));
  } catch (e) {}
};

window.NP.esc = function (str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

window.NP.removeAccents = function (str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
};

window.NP.fmtDateTime = function (iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

window.NP.initials = function (fullName) {
  const parts = String(fullName || 'TP').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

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
  } catch (e) {}
};

// =====================================================================
// SINH TRẮC HỌC VÂN TAY / FACE ID (WebAuthn Biometric Unlock)
// =====================================================================
window.NP.Biometric = {
  isSupported() {
    return !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
  },
  getVault() {
    try {
      const raw = localStorage.getItem(window.NP.CONFIG.BIO_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  },
  isEnabled() {
    const v = this.getVault();
    return !!(v && v.credId && v.token);
  },
  disable() {
    try { localStorage.removeItem(window.NP.CONFIG.BIO_STORAGE_KEY); } catch (e) {}
  },
  async register(session) {
    if (!this.isSupported()) {
      throw new Error('Thiết bị hoặc trình duyệt hiện tại chưa hỗ trợ Vân tay / Face ID (cần HTTPS).');
    }
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const uid = new TextEncoder().encode(String(session.user.id || 'teacher').slice(0, 32));
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: window.NP.CONFIG.APP_NAME },
        user: {
          id: uid,
          name: session.user.email || session.user.username || 'teacher',
          displayName: session.user.full_name || 'Giáo viên'
        },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
        timeout: 60000
      }
    });
    const rawId = btoa(String.fromCharCode(...new Uint8Array(cred.rawId)));
    localStorage.setItem(window.NP.CONFIG.BIO_STORAGE_KEY, JSON.stringify({
      credId: rawId,
      token: session.token,
      label: session.user.full_name,
      role: session.role,
      savedAt: new Date().toISOString()
    }));
    return true;
  },
  async unlock() {
    const vault = this.getVault();
    if (!vault || !vault.credId || !vault.token) {
      throw new Error('Chưa kích hoạt đăng nhập nhanh bằng Vân tay / Face ID trên thiết bị này.');
    }
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const bin = atob(vault.credId);
    const idBytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) idBytes[i] = bin.charCodeAt(i);
    await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [{ type: 'public-key', id: idBytes }],
        userVerification: 'required',
        timeout: 60000
      }
    });
    return vault.token;
  }
};

window.NP.pushToGoogleSheet = async function (webhookUrl, sheetTitle, headers, rows) {
  const url = String(webhookUrl || '').trim();
  if (!url || !/^https:\/\/script\.google\.com\//i.test(url)) {
    throw new Error('Vui lòng cấu hình đúng đường dẫn Web App Google Apps Script trong mục Tài khoản & Google Drive.');
  }
  await fetch(url, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ sheetTitle, headers, rows, exportedAt: new Date().toISOString() })
  });
  return true;
};

// =====================================================================
// BỘ BIỂU TƯỢNG VECTOR SVG HIỆN ĐẠI (Bổ sung Bản quyền, Email, Điện thoại, Thông tin)
// =====================================================================
window.NP.ICONS = {
  logo: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(30 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(-30 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(90 12 12)"/></svg>`,
  copyright: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M14.8 9.2a4 4 0 1 0 0 5.6"/></svg>`,
  mail: `<svg viewBox="0 0 24 24"><rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="m3.5 6.5 8.5 6 8.5-6"/></svg>`,
  phone: `<svg viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
  info: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
  copy: `<svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  sidebar: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><line x1="9" y1="3" x2="9" y2="21"/></svg>`,
  user: `<svg viewBox="0 0 24 24"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  userPlus: `<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="17" y1="11" x2="23" y2="11"/></svg>`,
  users: `<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  crown: `<svg viewBox="0 0 24 24"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7Z"/><path d="M5 20h14"/></svg>`,
  shield: `<svg viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></svg>`,
  fingerprint: `<svg viewBox="0 0 24 24"><path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/><path d="M2 12a10 10 0 0 1 18-6"/><path d="M2 16h.01"/><path d="M21.8 16c.2-2 .131-5.354 0-6"/><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/><path d="M8.65 22c.21-.66.45-1.32.57-2"/><path d="M9 6.8a6 6 0 0 1 9 5.2v2"/></svg>`,
  shuffle: `<svg viewBox="0 0 24 24"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>`,
  camera: `<svg viewBox="0 0 24 24"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z"/><circle cx="12" cy="13" r="3.2"/></svg>`,
  cleanup: `<svg viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="m5 6 1 14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-14"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`,
  drive: `<svg viewBox="0 0 24 24"><path d="M12 3 4 17l3.5 4h9L20 17 12 3Z"/><line x1="4" y1="17" x2="20" y2="17"/><line x1="8.5" y1="9" x2="16.5" y2="21"/></svg>`,
  sheet: `<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="9" x2="9" y2="21"/></svg>`,
  printer: `<svg viewBox="0 0 24 24"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`,
  flag: `<svg viewBox="0 0 24 24"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>`,
  cloudCheck: `<svg viewBox="0 0 24 24"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/><path d="m9.5 14 2 2 4-4"/></svg>`,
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
  arrowUp: `<svg viewBox="0 0 24 24"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>`,
  arrowRight: `<svg viewBox="0 0 24 24"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`,
  arrowLeft: `<svg viewBox="0 0 24 24"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`,
  settings: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>`
};

window.NP.icon = function (name, cls = '') {
  return `<span class="ico ${cls}">${window.NP.ICONS[name] || ''}</span>`;
};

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

window.NP.openModal = function ({ title, icon = 'shield', bodyHtml, footerHtml = '', size = '' }) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-backdrop" id="np-modal-backdrop">
      <div class="modal-box ${size === 'lg' ? 'modal-lg' : size === 'xl' ? 'modal-xl' : ''}" role="dialog" aria-modal="true">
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

window.NP.setGhostFooterActions = function (buttonsHtml) {
  const dock = document.getElementById('ghost-bottom-dock');
  if (!dock) return;
  if (!buttonsHtml) {
    dock.innerHTML = '';
    dock.dataset.hasContent = '0';
    dock.classList.remove('visible');
  } else {
    dock.innerHTML = buttonsHtml;
    dock.dataset.hasContent = '1';
  }
};

// =====================================================================
// CHÂN TRANG BẢN QUYỀN TOÀN HỆ THỐNG (XUẤT HIỆN MỌI NƠI, MỌI NGƯỜI DÙNG)
// =====================================================================
window.NP.openCopyrightModal = function () {
  const c = window.NP.CONFIG.COPYRIGHT;
  const cfg = window.NP.CONFIG;
  window.NP.openModal({
    title: 'Thông tin Bản quyền & Phiên bản Hệ thống',
    icon: 'copyright',
    bodyHtml: `
      <div style="text-align:center; padding:16px 14px; background:linear-gradient(135deg, #07A4B5 0%, #18223A 100%); border-radius:14px; color:#fff; margin-bottom:16px;">
        <div style="width:48px; height:48px; margin:0 auto 8px; border-radius:14px; background:rgba(255,255,255,0.18); border:1.5px solid rgba(255,255,255,0.34); display:flex; align-items:center; justify-content:center;">
          ${window.NP.icon('logo', 'ico-lg')}
        </div>
        <div style="font-size:18px; font-weight:900; letter-spacing:0.02em;">${window.NP.esc(cfg.APP_NAME)}</div>
        <div style="font-size:13px; opacity:0.92; margin-top:2px;">${window.NP.esc(cfg.APP_SYSTEM_TITLE)}</div>
        <div style="margin-top:8px;">
          <span style="display:inline-block; padding:3px 12px; border-radius:999px; background:rgba(254,216,167,0.22); border:1px solid #FED8A7; color:#FED8A7; font-size:12px; font-weight:800;">
            Phiên bản ${window.NP.esc(c.version)}
          </span>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:14px;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 13px; background:var(--bg-main); border:1px solid var(--border); border-radius:11px;">
          <div style="display:flex; align-items:center; gap:10px;">
            <span class="cf-ico-circle teal">${window.NP.icon('copyright', 'ico-sm')}</span>
            <div>
              <div style="font-size:11.5px; color:var(--text-muted);">Chủ sở hữu bản quyền</div>
              <strong style="font-size:14px;">${window.NP.esc(c.owner)}</strong>
              <div style="font-size:12px; color:var(--text-sub);">${window.NP.esc(cfg.SCHOOL_NAME)} • ${window.NP.esc(cfg.DEPARTMENT_NAME)}</div>
            </div>
          </div>
          <span class="badge badge-teal">© ${c.year}</span>
        </div>

        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 13px; background:var(--bg-main); border:1px solid var(--border); border-radius:11px; flex-wrap:wrap;">
          <div style="display:flex; align-items:center; gap:10px;">
            <span class="cf-ico-circle teal">${window.NP.icon('mail', 'ico-sm')}</span>
            <div>
              <div style="font-size:11.5px; color:var(--text-muted);">Email liên hệ &amp; cấp phép</div>
              <a href="mailto:${c.email}" class="code-mono" style="color:var(--primary-hover); text-decoration:none;">${c.email}</a>
            </div>
          </div>
          <div style="display:flex; gap:6px;">
            <a href="mailto:${c.email}" class="btn btn-soft btn-sm">${window.NP.icon('mail', 'ico-sm')} Gửi mail</a>
            <button type="button" class="btn-icon" id="btn-cp-email" title="Sao chép email">${window.NP.icon('copy', 'ico-sm')}</button>
          </div>
        </div>

        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 13px; background:var(--bg-main); border:1px solid var(--border); border-radius:11px; flex-wrap:wrap;">
          <div style="display:flex; align-items:center; gap:10px;">
            <span class="cf-ico-circle warm">${window.NP.icon('phone', 'ico-sm')}</span>
            <div>
              <div style="font-size:11.5px; color:var(--text-muted);">Điện thoại / Zalo hỗ trợ</div>
              <a href="tel:${c.phone}" class="code-mono" style="color:var(--text-main); text-decoration:none; font-size:14px;">${c.phoneDisplay}</a>
            </div>
          </div>
          <div style="display:flex; gap:6px;">
            <a href="tel:${c.phone}" class="btn btn-warm btn-sm">${window.NP.icon('phone', 'ico-sm')} Gọi ngay</a>
            <button type="button" class="btn-icon" id="btn-cp-phone" title="Sao chép số điện thoại">${window.NP.icon('copy', 'ico-sm')}</button>
          </div>
        </div>
      </div>

      <div class="info-banner teal" style="margin-bottom:0; font-size:12.3px;">
        ${window.NP.icon('shield', 'ico-sm')}
        <div>
          <strong>Tuyên bố bản quyền:</strong> Toàn bộ thiết kế, giao diện, thuật toán đảo đề chuẩn CV 7991 và lõi chấm phiếu OMR CV 1239 thuộc quyền sở hữu của tác giả <strong>${window.NP.esc(c.owner)}</strong>. Các giáo viên được cấp quyền sử dụng phục vụ giảng dạy; nghiêm cấm sao chép thương mại hoặc xóa bỏ dấu bản quyền khi chưa có sự đồng ý của tác giả.
        </div>
      </div>
    `,
    footerHtml: `<button type="button" class="btn btn-primary" onclick="window.NP.closeModal()">Đã hiểu</button>`
  });

  const cpText = async (val, msg) => {
    try { await navigator.clipboard.writeText(val); window.NP.toast(msg, 'success'); }
    catch (e) { window.NP.toast(val, 'info'); }
  };
  const emBtn = document.getElementById('btn-cp-email');
  if (emBtn) emBtn.onclick = () => cpText(c.email, 'Đã sao chép email: ' + c.email);
  const phBtn = document.getElementById('btn-cp-phone');
  if (phBtn) phBtn.onclick = () => cpText(c.phone, 'Đã sao chép số điện thoại: ' + c.phone);
};

window.NP.renderGlobalCopyrightFooter = function () {
  const el = document.getElementById('global-copyright-footer');
  if (!el) return;
  const c = window.NP.CONFIG.COPYRIGHT;
  const cfg = window.NP.CONFIG;
  el.innerHTML = `
    <div class="gf-inner">
      <div class="gf-brand">
        <span class="gf-ver-pill">${window.NP.esc(cfg.APP_VERSION)}</span>
        <span class="gf-title">${window.NP.esc(cfg.APP_SYSTEM_TITLE)}</span>
      </div>
      <div class="gf-actions">
        <button type="button" class="gf-chip gf-chip-owner" id="gf-btn-owner" title="Bản quyền ${window.NP.esc(c.owner)}">
          ${window.NP.icon('copyright', 'ico-sm')}
          <span>Bản quyền: <strong>${window.NP.esc(c.owner)}</strong></span>
        </button>
        <a href="mailto:${c.email}" class="gf-chip" title="Gửi email: ${c.email}">
          ${window.NP.icon('mail', 'ico-sm')}
          <span>${c.email}</span>
        </a>
        <a href="tel:${c.phone}" class="gf-chip" title="Gọi / Zalo: ${c.phone}">
          ${window.NP.icon('phone', 'ico-sm')}
          <span>${c.phone}</span>
        </a>
        <button type="button" class="gf-chip gf-chip-info" id="gf-btn-info" title="Xem chi tiết bản quyền &amp; phiên bản">
          ${window.NP.icon('info', 'ico-sm')}
          <span>Thông tin bản quyền</span>
        </button>
      </div>
    </div>
  `;
  const b1 = document.getElementById('gf-btn-owner');
  const b2 = document.getElementById('gf-btn-info');
  if (b1) b1.onclick = window.NP.openCopyrightModal;
  if (b2) b2.onclick = window.NP.openCopyrightModal;
};

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => window.NP.renderGlobalCopyrightFooter());
} else {
  window.NP.renderGlobalCopyrightFooter();
}
