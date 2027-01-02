// =====================================================================
// NGỌC PHÚ PHYSICS — v35-ui.js (v5.0 Pro — Super-App Minimal-Tap Final)
// 1. Màn hình Chọn 6 Phong cách Giao diện Xem thử Trực tiếp (lần đầu)
// 2. Dải Trạng thái & 3 Nút tắt nhanh dưới Header:
//    [• Trực tuyến | Giỏ chờ (n) | 1045 HS] ↔ [In phiếu | Dọn rác | Duyệt GV (n)]
// 3. Thanh Bottom Dock 5 nút với nút CAMERA TRÒN GIỮA mở thẳng 1 chạm
//    kỳ chấm đang ghim (giảm 5 chạm -> 1 chạm)
// 4. Hộp Cài đặt & Tài khoản gọn 1 chạm (Âm + Rung, Vân tay, MK, Hướng dẫn)
// =====================================================================

(function () {
  if (window.NP_V35 && window.NP_V35.__loaded) return;

  const THEME_PICKED_KEY = 'np_theme_picked_v45';
  const CAM_CFG_KEY = 'np_omr_cam_cfg_v4';
  const LARGE_TEXT_KEY = 'np_large_text_v51';

  const THEMES = [
    { id: 'teal', name: '1. Ngọc Lam Khoa Học', tag: 'Chuẩn NP • Sắc nét', desc: 'Sắc xanh ngọc tiệp huy hiệu NP, rõ nét ngoài phòng kiểm tra.', orb: 'conic-gradient(from 140deg, #083A54, #07A4B5, #22D3EE, #F5C860, #083A54)' },
    { id: 'berry', name: '2. Berry Pop', tag: 'Năng động • Mềm mại', desc: 'Tông hồng dâu pha tím hiện đại, nút bo tròn mềm mại.', orb: 'conic-gradient(from 140deg, #EC4899, #C026D3, #7C3AED, #FB7185, #EC4899)' },
    { id: 'titanium', name: '3. Titanium Blaze', tag: 'Tối giản • Mạnh mẽ', desc: 'Thép đen tối giản, góc gọn sắc nét, điểm nhấn cam rực.', orb: 'conic-gradient(from 140deg, #0F172A, #334155, #EA580C, #F97316, #0F172A)' },
    { id: 'prism', name: '4. Prism Harmony', tag: 'Đa sắc • Sáng tạo', desc: 'Dải tím lam hài hòa giàu cảm hứng, dịu mắt khi soạn đề.', orb: 'conic-gradient(from 140deg, #EC4899, #7C3AED, #2563EB, #06B6D4, #EC4899)' },
    { id: 'sage', name: '5. Calm Sage', tag: 'Dịu mắt • Tập trung', desc: 'Xanh lá trà dịu nhẹ, thoải mái khi chấm và rà soát bài lâu.', orb: 'conic-gradient(from 140deg, #064E3B, #0D9488, #34D399, #A7F3D0, #064E3B)' },
    { id: 'cyber', name: '6. Cyber Arena Neon', tag: 'Nền tối • Ban đêm', desc: 'Nền đêm Cyber chống chói, phát sáng Neon Cyan nổi bật.', orb: 'conic-gradient(from 140deg, #090F1D, #06B6D4, #8B5CF6, #EC4899, #090F1D)' }
  ];
  const LEGACY_MAP = { indigo: 'prism', emerald: 'sage', dark: 'cyber', lab: 'teal', ivory: 'teal' };


  // V8.3 Pro: Bộ chuyển đổi 3 Mẫu Logo Thương hiệu NP (mặc định: Mẫu bỏ khiên N xanh + P vàng!)
  const LOGO_VAR_KEY = 'np_v83_logo_variant';
  const LOGO_VARIANTS = [
    { id: 'mau1', name: 'Mặc định · NP Không Khiên (N Xanh · P Vàng)', src: 'logo.png?v=8.3' },
    { id: 'mau2', name: 'Mẫu 2 · Khiên Học Thuật Sapphire', src: 'logo-mau2.png?v=8.3' },
    { id: 'mau3', name: 'Mẫu 3 · Lăng Kính Tri Thức Vàng', src: 'logo-mau3.png?v=8.3' }
  ];
  function getActiveLogoVariant() {
    try { const v = localStorage.getItem(LOGO_VAR_KEY); if (LOGO_VARIANTS.some((x) => x.id === v)) return v; } catch (e) {}
    return 'mau1';
  }
  function applyLogoVariant(id) {
    const picked = LOGO_VARIANTS.find((x) => x.id === id) || LOGO_VARIANTS[0];
    try { localStorage.setItem(LOGO_VAR_KEY, picked.id); } catch (e) {}
    document.querySelectorAll('.topbar-logo img, .brand-logo-box img, .v51-auth-crest img, img[src*="logo.png"], img[src*="logo.svg"], img[src*="logo-mau"]').forEach((img) => {
      if (img.dataset.npLogoApplied !== picked.src) {
        img.src = picked.src;
        img.dataset.npLogoApplied = picked.src;
      }
    });
  }

  const SVG = {
    calendar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    qr: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v3h-1M14 20h6v-1"/></svg>`,
    menu: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`,
    palette: `<svg viewBox="0 0 28 28" width="26" height="26" fill="none" aria-hidden="true"><path d="M14 2.5C7.6 2.5 2.5 7.4 2.5 13.7c0 6.2 5 11.3 11.2 11.3h1.6c1.5 0 2.6-1.2 2.6-2.6 0-.7-.3-1.3-.7-1.8-.4-.5-.6-1-.6-1.6 0-1.3 1.1-2.4 2.4-2.4h2.2c3 0 5.3-2.3 5.3-5.3C26.5 6.3 21 2.5 14 2.5z" fill="rgba(255,255,255,0.96)" stroke="rgba(15,23,42,0.18)" stroke-width="1.1"/><circle cx="8.2" cy="12.2" r="2.1" fill="#EF4444"/><circle cx="11.5" cy="7.8" r="2.1" fill="#F59E0B"/><circle cx="16.8" cy="7.6" r="2.1" fill="#10B981"/><circle cx="21.1" cy="11.2" r="2.1" fill="#3B82F6"/><circle cx="10.2" cy="17.6" r="2.1" fill="#A855F7"/></svg>`,
    guide: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/><path d="M12 7v14"/></svg>`,
    search: `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="7.2"/><line x1="20.5" y1="20.5" x2="16.1" y2="16.1"/></svg>`,
    check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    x: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    users: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
    fileText: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
    scanCam: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3.2"/><path d="M9.5 7.5h5"/></svg>`,
    chart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    volume: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
    bio: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M2 12a10 10 0 0 1 18-6"/><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/><path d="M9 6.8a6 6 0 0 1 9 5.2v2"/></svg>`,
    key: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
    book: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
    printer: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`,
    refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/></svg>`,
    info: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
    download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    sidebar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><line x1="9" y1="4" x2="9" y2="20"/></svg>`,
    back: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>`,
    home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9.5 9-7 9 7V20a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9.5Z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
    plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    upload: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
    download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    shuffle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>`,
    listCheck: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 9h8"/><path d="M8 13h5"/><path d="m14 15 1.5 1.5L18.5 13"/></svg>`,
    shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    save: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
    arrowUp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>`,
    logout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`
  };

  const NAV_HISTORY = [];
  let lastRecordedTab = null, dockHideTimer = null, dockHovering = false, applyDebounce = null, onboardingChecked = false;

  function normalizeThemeId(raw) {
    const id = LEGACY_MAP[raw] || raw;
    return THEMES.some((t) => t.id === id) ? id : 'teal';
  }
  function getActiveTheme() {
    try { return normalizeThemeId(document.documentElement.getAttribute('data-theme') || localStorage.getItem('np_theme_v3') || 'teal'); }
    catch (e) { return 'teal'; }
  }
  function applyTheme(id) {
    const t = normalizeThemeId(id);
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('np_theme_v3', t); } catch (e) {}
    document.querySelectorAll('.v45-to-card').forEach((c) => c.classList.toggle('active', c.dataset.themeId === t));
  }
  if (window.NP) window.NP.setTheme = applyTheme;

  function loadCamSoundCfg() {
    try { return Object.assign({ beep: true, vibrate: true, holdSec: 1.5, sensitivity: 'normal', requireSbdMatch: true, overwriteDuplicate: true }, JSON.parse(localStorage.getItem(CAM_CFG_KEY) || '{}')); }
    catch (e) { return { beep: true, vibrate: true }; }
  }
  function saveCamSoundMode(mode) {
    const c = loadCamSoundCfg();
    c.beep = mode === 'both'; c.vibrate = mode === 'both' || mode === 'vibrate';
    try { localStorage.setItem(CAM_CFG_KEY, JSON.stringify(c)); } catch (e) {}
    if (window.NP?.OMR_CAM?.saveCamCfg) window.NP.OMR_CAM.saveCamCfg(c);
    if (c.beep && window.NP?.OMR?.playBeep) window.NP.OMR.playBeep('success');
    if (c.vibrate && window.NP?.OMR?.vibrateFeedback) window.NP.OMR.vibrateFeedback('success');
  }
  function getSoundMode(c) { return (c.beep && c.vibrate) ? 'both' : (!c.beep && c.vibrate) ? 'vibrate' : 'off'; }


  // ===================================================================
  // 0. HỆ THỐNG TỰ PHÁT HIỆN & THÔNG BÁO CẬP NHẬT ỨNG DỤNG (v5.0 Pro)
  //    - Tự kiểm tra khi mở App, khi quay lại App từ nền & mỗi 15 phút
  //    - Kết hợp Badge số "1" đỏ/cam kiểu iOS trên Cài đặt + Thanh nổi 1 chạm
  //    - Tuyệt đối KHÔNG tự reload làm gián đoạn lúc đang thi hoặc chấm Camera
  // ===================================================================
  const UPD_STATE = {
    available: false,
    remoteVer: '',
    notes: '',
    bannerDismissed: false,
    lastCheckAt: 0,
    checking: false
  };

  function normVerNum(v) {
    const m = String(v || '').match(/(\d+)\.(\d+)(?:\.(\d+))?/);
    return m ? (parseInt(m[1], 10) * 10000 + parseInt(m[2], 10) * 100 + parseInt(m[3] || '0', 10)) : 0;
  }

  function isBusyExamOrCam() {
    return !!document.querySelector('#exam-room-paper, #omr-fs-overlay') || document.body.classList.contains('v35-omr-fullscreen');
  }

  async function applyAppUpdateNow() {
    showGlobalLoader('Đang cập nhật ứng dụng...', 'Đang tải phiên bản mới nhất, không mất dữ liệu', true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          await reg.update().catch(() => {});
        }
      }
      if ('caches' in window) {
        const ks = await caches.keys();
        await Promise.all(ks.map((k) => caches.delete(k)));
      }
    } catch (e) {}
    const cleanUrl = location.pathname + '?upd=' + Date.now() + (location.hash || '');
    setTimeout(() => { location.replace(cleanUrl); }, 300);
  }

  function renderUpdateIndicators() {
    const hasUpd = UPD_STATE.available;

    // 1. Gắn huy hiệu số "1" kiểu iOS lên bánh răng Cài đặt (Bottom Dock) & Avatar góc trên phải
    const targets = [
      document.getElementById('v45-dock-settings'),
      document.querySelector('.topbar .user-pill')
    ].filter(Boolean);

    targets.forEach((el) => {
      let b = el.querySelector('.v48-ios-badge');
      if (hasUpd) {
        if (!b) {
          b = document.createElement('span');
          b.className = 'v48-ios-badge';
          b.textContent = '1';
          el.appendChild(b);
        }
      } else if (b) {
        b.remove();
      }
    });

    // 2. Thanh thông báo nổi 1 chạm (ẩn tự động khi đang thi hoặc đang bật Camera OMR)
    let banner = document.getElementById('v48-upd-banner');
    if (!hasUpd || UPD_STATE.bannerDismissed || isBusyExamOrCam() || document.querySelector('.login-page')) {
      if (banner) banner.remove();
      return;
    }

    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'v48-upd-banner';
      banner.className = 'v48-upd-banner no-print';
      banner.innerHTML = `
        <span class="v48-upd-dot">${SVG.refresh}</span>
        <div class="v48-upd-txt">
          <strong>Đã có bản cập nhật mới (${window.NP ? window.NP.esc(UPD_STATE.remoteVer || 'Mới') : 'Mới'})</strong>
          <span>${window.NP ? window.NP.esc(UPD_STATE.notes || 'Bấm để nâng cấp nhanh trong 2 giây, không mất dữ liệu') : 'Bấm để nâng cấp nhanh trong 2 giây'}</span>
        </div>
        <button type="button" class="v48-upd-go" id="v48-upd-now">Cập nhật</button>
        <button type="button" class="v48-upd-x" id="v48-upd-later" title="Để sau (vẫn giữ số 1 ở Cài đặt)">×</button>
      `;
      document.body.appendChild(banner);
      banner.querySelector('#v48-upd-now').onclick = applyAppUpdateNow;
      banner.querySelector('#v48-upd-later').onclick = () => {
        UPD_STATE.bannerDismissed = true;
        banner.remove();
      };
    }
  }

  async function checkForAppUpdate(force = false) {
    if (UPD_STATE.checking) return UPD_STATE.available;
    if (navigator.onLine === false) return false;
    const now = Date.now();
    if (!force && (now - UPD_STATE.lastCheckAt) < 60000) return UPD_STATE.available;
    UPD_STATE.checking = true;
    UPD_STATE.lastCheckAt = now;

    try {
      const localVerStr = window.NP?.CONFIG?.APP_VERSION || 'V8.6.3';
      const localNum = normVerNum(localVerStr);

      // Cách 1: Kiểm tra tệp version.json trực tiếp từ máy chủ (không qua cache)
      const resp = await fetch('./version.json?t=' + now, { cache: 'no-store' });
      if (resp && resp.ok) {
        const info = await resp.json();
        const remoteVerStr = info.version || '';
        const remoteNum = normVerNum(remoteVerStr);
        if (remoteNum > localNum) {
          UPD_STATE.available = true;
          UPD_STATE.remoteVer = remoteVerStr;
          UPD_STATE.notes = info.notes || 'Đã có cải tiến giao diện & hiệu năng mới.';
        }
      }

      // Cách 2: Kiểm tra Service Worker mới đang chờ kích hoạt
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          reg.update().catch(() => {});
          if (reg.waiting && !UPD_STATE.available) {
            UPD_STATE.available = true;
            UPD_STATE.remoteVer = 'Mới';
            UPD_STATE.notes = 'Bản nâng cấp đã tải sẵn, chạm để áp dụng ngay.';
          }
        }
      }
    } catch (e) {} finally {
      UPD_STATE.checking = false;
      renderUpdateIndicators();
    }
    return UPD_STATE.available;
  }


  // ===================================================================
  // 0B. KHUNG CHỜ TRUNG TÂM TỰ ĐỘNG (v5.0 Pro — XOAY NGƯỢC CHIỀU KIM ĐỒNG HỒ)
  //     - Tự bật khi hệ thống đang tải / cập nhật / đồng bộ dữ liệu
  //     - Tự phân biệt thao tác người dùng vs chạy ngầm (không gây phiền lúc
  //       đang thi Online, đang bật Camera OMR hoặc tự làm mới 15s)
  //     - Phối màu, bo góc, kiểu chữ tự khớp hoàn hảo cả 6 phong cách giao diện
  // ===================================================================
  const SVG_CCW = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M 19.05 9.43 A 7.5 7.5 0 0 0 4.76 10.06"/><path d="M 3.61 7.07 L 4.76 10.06 L 7.25 8.05"/><path d="M 4.95 14.57 A 7.5 7.5 0 0 0 19.24 13.94"/><path d="M 20.39 16.93 L 19.24 13.94 L 16.75 15.95"/></svg>`;
  const LOADER = {
    activeMap: new Map(),
    manualCount: 0,
    delayTimer: null,
    hideTimer: null,
    shownAt: 0,
    visible: false,
    lastUserActionAt: Date.now(),
    title: 'Đang tải dữ liệu...',
    sub: 'Vui lòng chờ trong giây lát'
  };

  ['pointerdown', 'keydown', 'change'].forEach((ev) => {
    document.addEventListener(ev, () => { LOADER.lastUserActionAt = Date.now(); }, { passive: true, capture: true });
  });

  function describeRpcTask(fnName, params) {
    const f = String(fnName || '').toLowerCase();
    if (f === 'rpc_login') return ['Đang đăng nhập...', 'Đang xác thực tài khoản'];
    if (f === 'rpc_register_teacher') return ['Đang gửi đăng ký...', 'Đang tạo hồ sơ giáo viên'];
    if (f === 'rpc_logout') return ['Đang đăng xuất...', 'Đang đóng phiên an toàn'];
    if (f === 'rpc_change_password') return ['Đang cập nhật mật khẩu...', 'Đang mã hóa và lưu lên máy chủ'];
    if (f === 'rpc_school_roster_upsert_bulk' || f === 'rpc_teacher_bulk_import_students') return ['Đang nhập danh sách...', 'Đang cập nhật dữ liệu học sinh'];
    if (f === 'rpc_teacher_sync_classes_from_roster' || f === 'rpc_school_roster_download') return ['Đang đồng bộ dữ liệu...', 'Đang tải danh bạ toàn trường'];
    if (f === 'rpc_teacher_upsert_student' || f === 'rpc_teacher_manage_student_account') return ['Đang cập nhật học sinh...', 'Đang lưu thay đổi lên hệ thống'];
    if (f === 'rpc_teacher_save_exam') return ['Đang lưu đề kiểm tra...', 'Đang đồng bộ câu hỏi & cấu hình'];
    if (f === 'rpc_teacher_delete_exam' || f === 'rpc_omr_delete_result' || f === 'rpc_teacher_cleanup_data') return ['Đang dọn dẹp dữ liệu...', 'Đang cập nhật bộ nhớ máy chủ'];
    if (f === 'rpc_teacher_regrade_exam') return ['Đang chấm lại bài kiểm tra...', 'Đang tính lại điểm toàn bộ lớp'];
    if (f === 'rpc_teacher_publish_results') return ['Đang công bố kết quả...', 'Đang mở điểm & lời giải cho học sinh'];
    if (f === 'rpc_teacher_proctor_action') return ['Đang cập nhật phòng kiểm tra...', 'Đang gửi lệnh giám thị'];
    if (f === 'rpc_teacher_update_profile') return ['Đang cập nhật hồ sơ...', 'Đang lưu cấu hình giáo viên'];
    if (f === 'rpc_admin_manage_teacher') return ['Đang cập nhật giáo viên...', 'Đang lưu trạng thái & quyền quản trị'];
    if (f === 'rpc_omr_save_session') return ['Đang lưu kỳ chấm...', 'Đang đồng bộ cấu trúc & đáp án OMR'];
    if (f === 'rpc_omr_save_result') return ['Đang lưu kết quả chấm...', 'Đang cập nhật bảng điểm OMR'];
    if (f.startsWith('rpc_essay_')) return ['Đang đồng bộ chấm Ngữ văn...', 'Đang cập nhật dữ liệu Tự luận Ngữ văn'];
    if (f === 'rpc_student_start_exam') return ['Đang vào phòng kiểm tra...', 'Đang tải đề & khởi tạo đồng hồ'];
    if (f === 'rpc_student_submit_exam') return ['Đang nộp bài kiểm tra...', 'Đang chấm điểm và lưu hồ sơ bài làm'];
    if (f === 'rpc_teacher_get_bulk_attempts_pdf') return ['Đang tổng hợp bài làm...', 'Đang tải dữ liệu để xuất hồ sơ'];
    if (f.includes('list') || f.includes('get') || f.includes('meta') || f.includes('stats') || f.includes('analysis')) {
      return ['Đang tải dữ liệu...', 'Đang kết nối máy chủ Ngọc Phú Physics'];
    }
    return ['Đang cập nhật dữ liệu...', 'Vui lòng chờ trong giây lát'];
  }

  function shouldStaySilentRpc(fnName, params) {
    const f = String(fnName || '').toLowerCase();
    // 1. Luôn chạy ngầm: tự lưu đáp án HS, nhật ký giám sát, kiểm tra phiên lúc mới mở trang
    if (f === 'rpc_student_save_answers' || f === 'rpc_student_log_proctoring' || f === 'rpc_get_session') return true;
    // 2. Đang mở màn hình Camera toàn màn hình hoặc Chiếu TV phòng kiểm tra
    if (document.getElementById('omr-fs-overlay') || document.body.classList.contains('v35-omr-fullscreen')) return true;
    if (document.getElementById('v46-tv-projector') && f === 'rpc_teacher_list_exams') return true;
    // 3. Đồng bộ nền danh bạ khi đã có phiên bản cục bộ (p_client_version > 0)
    if (f === 'rpc_school_roster_download' && params && Number(params.p_client_version || 0) > 0) return true;
    // 4. Kiểm tra badge duyệt GV chạy ngầm lúc chưa mở tab Quản lý giáo viên
    if (f === 'rpc_admin_list_teachers' && window.NP?.state?.teacherTab !== 'admin') return true;
    // 5. Cập nhật link ảnh nền sau khi đã lưu bài OMR
    if (f === 'rpc_omr_save_result' && params?.p_payload?.image_url && !params?.p_payload?.answers_json) return true;
    // 6. Tự động làm mới Giám thị mỗi 15 giây (không do người dùng vừa bấm)
    if (f === 'rpc_teacher_get_exam_monitor_and_results' && document.getElementById('mon-table-body') && (Date.now() - LOADER.lastUserActionAt > 2500)) return true;
    // 7. Nếu màn hình khởi động ban đầu vẫn đang hiện thì không chồng thêm khung thứ 2
    if (document.querySelector('#app .initial-loader')) return true;
    return false;
  }

  function ensureLoaderEl() {
    let bd = document.getElementById('v50-global-loader');
    if (!bd) {
      bd = document.createElement('div');
      bd.id = 'v50-global-loader';
      bd.className = 'v50-loader-backdrop no-print';
      bd.setAttribute('role', 'status');
      bd.setAttribute('aria-live', 'polite');
      bd.innerHTML = `
        <div class="v50-loader-card">
          <div class="v50-loader-orb-wrap">
            <div class="v50-loader-ring"></div>
            <div class="v50-loader-orb">${SVG_CCW}</div>
          </div>
          <div class="v50-loader-title" id="v50-ld-title">Đang tải dữ liệu...</div>
          <div class="v50-loader-sub" id="v50-ld-sub">Vui lòng chờ trong giây lát</div>
          <div class="v50-loader-track"><div class="v50-loader-bar"></div></div>
        </div>`;
      document.body.appendChild(bd);
    }
    return bd;
  }

  function paintLoaderNow() {
    clearTimeout(LOADER.hideTimer);
    const bd = ensureLoaderEl();
    const tEl = bd.querySelector('#v50-ld-title');
    const sEl = bd.querySelector('#v50-ld-sub');
    if (tEl) tEl.textContent = LOADER.title || 'Đang tải dữ liệu...';
    if (sEl) sEl.textContent = LOADER.sub || 'Vui lòng chờ trong giây lát';
    if (!LOADER.visible) {
      LOADER.visible = true;
      LOADER.shownAt = Date.now();
      requestAnimationFrame(() => bd.classList.add('is-visible'));
    }
  }

  function scheduleLoaderHide() {
    if (LOADER.activeMap.size > 0 || LOADER.manualCount > 0) return;
    clearTimeout(LOADER.delayTimer);
    LOADER.delayTimer = null;
    if (!LOADER.visible) return;
    const elapsed = Date.now() - LOADER.shownAt;
    const wait = Math.max(0, 260 - elapsed);
    clearTimeout(LOADER.hideTimer);
    LOADER.hideTimer = setTimeout(() => {
      if (LOADER.activeMap.size > 0 || LOADER.manualCount > 0) return;
      LOADER.visible = false;
      const bd = document.getElementById('v50-global-loader');
      if (bd) bd.classList.remove('is-visible');
    }, wait);
  }

  function showGlobalLoader(title = 'Đang tải dữ liệu...', sub = 'Vui lòng chờ trong giây lát', immediate = true) {
    LOADER.manualCount++;
    LOADER.title = title;
    LOADER.sub = sub;
    clearTimeout(LOADER.hideTimer);
    if (immediate) {
      clearTimeout(LOADER.delayTimer);
      paintLoaderNow();
    } else if (!LOADER.visible && !LOADER.delayTimer) {
      LOADER.delayTimer = setTimeout(() => {
        LOADER.delayTimer = null;
        if (LOADER.manualCount > 0 || LOADER.activeMap.size > 0) paintLoaderNow();
      }, 150);
    }
  }

  function hideGlobalLoader(force = false) {
    if (force) { LOADER.manualCount = 0; LOADER.activeMap.clear(); }
    else LOADER.manualCount = Math.max(0, LOADER.manualCount - 1);
    scheduleLoaderHide();
  }

  async function withGlobalLoader(fn, title = 'Đang xử lý dữ liệu...', sub = 'Vui lòng chờ trong giây lát') {
    showGlobalLoader(title, sub, true);
    try { return await fn(); }
    finally { hideGlobalLoader(false); }
  }

  function attachRpcLoaderHooks() {
    if (!window.NP) return;
    window.NP._onRpcStart = function (reqId, fnName, params) {
      if (shouldStaySilentRpc(fnName, params)) return;
      const [t, s] = describeRpcTask(fnName, params);
      LOADER.activeMap.set(reqId, { t, s });
      if (LOADER.manualCount === 0) {
        LOADER.title = t;
        LOADER.sub = s;
      }
      clearTimeout(LOADER.hideTimer);
      if (LOADER.visible) {
        paintLoaderNow();
      } else if (!LOADER.delayTimer) {
        // Chống nhấp nháy với thao tác siêu nhanh (<140ms); lâu hơn là hiện khung tròn xoay mượt ngay
        LOADER.delayTimer = setTimeout(() => {
          LOADER.delayTimer = null;
          if (LOADER.activeMap.size > 0 || LOADER.manualCount > 0) paintLoaderNow();
        }, 140);
      }
    };
    window.NP._onRpcEnd = function (reqId) {
      if (!LOADER.activeMap.has(reqId)) return;
      LOADER.activeMap.delete(reqId);
      if (LOADER.activeMap.size > 0 && LOADER.manualCount === 0) {
        const last = [...LOADER.activeMap.values()].pop();
        if (last) { LOADER.title = last.t; LOADER.sub = last.s; if (LOADER.visible) paintLoaderNow(); }
      }
      scheduleLoaderHide();
    };
    window.NP.showLoader = showGlobalLoader;
    window.NP.hideLoader = hideGlobalLoader;
    window.NP.withLoader = withGlobalLoader;
  }
  attachRpcLoaderHooks();

  // ===================================================================
  // 1. DẢI TRẠNG THÁI & 3 NÚT TẮT NHANH DƯỚI HEADER (SUPER-APP RIBBON)
  // ===================================================================
  // V7.5 Pro: Thanh Phóng to / Thu nhỏ Cỡ chữ Chống Lão thị (90% · 100% · 115% · 130%)
  const ZOOM_KEY = 'np_v75_zoom_pct';
  const ZOOM_STEPS = [90, 100, 115, 130];
  function getZoomPct() {
    try { const v = Number(localStorage.getItem(ZOOM_KEY)); if (ZOOM_STEPS.includes(v)) return v; } catch (e) {}
    return document.documentElement.classList.contains('v51-large-text') ? 115 : 100;
  }
  function applyZoomPct(pctVal) {
    const v = ZOOM_STEPS.includes(pctVal) ? pctVal : 100;
    try { localStorage.setItem(ZOOM_KEY, String(v)); } catch (e) {}
    document.documentElement.style.fontSize = `${Math.round(16 * v / 100)}px`;
    document.documentElement.dataset.npZoom = String(v);
    document.documentElement.classList.toggle('v51-large-text', v >= 115);
    document.querySelectorAll('.v75-zoom-val').forEach((el) => { el.textContent = v + '%'; });
  }
  applyZoomPct(getZoomPct());


  // V8.0 Pro: Cảm ứng chạm / vuốt 2 cạnh TRÁI & PHẢI màn hình để mở nhanh Thanh Menu dọc ở mọi trang!
  function ensureDualEdgeMenuHandles() {
    const role = window.NP?.state?.session?.role || '';
    const inLogin = !!document.querySelector('.login-page');
    const inExam = !!document.getElementById('exam-room-paper');
    const show = (role === 'teacher' || role === 'student') && !inLogin && !inExam;
    let leftH = document.getElementById('v80-edge-left');
    let rightH = document.getElementById('v80-edge-right');
    if (!show) { if (leftH) leftH.remove(); if (rightH) rightH.remove(); return; }
    const openMenuFrom = (side) => {
      document.body.classList.toggle('v863-sb-right', side === 'right');
      if (window.NP?.toggleActiveSidebar) window.NP.toggleActiveSidebar();
    };
    if (!leftH) {
      leftH = document.createElement('button'); leftH.id = 'v80-edge-left'; leftH.type = 'button';
      leftH.className = 'v80-edge-handle is-left no-print'; leftH.title = 'Mở Menu dọc (trái)'; leftH.setAttribute('aria-label', 'Mở menu dọc bên trái');
      leftH.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';
      leftH.onclick = (e) => { e.stopPropagation(); openMenuFrom('left'); };
      document.body.appendChild(leftH);
    }
    if (!rightH) {
      rightH = document.createElement('button'); rightH.id = 'v80-edge-right'; rightH.type = 'button';
      rightH.className = 'v80-edge-handle is-right no-print'; rightH.title = 'Mở Menu dọc (phải — thuận tay phải)'; rightH.setAttribute('aria-label', 'Mở menu dọc bên phải');
      rightH.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>';
      rightH.onclick = (e) => { e.stopPropagation(); openMenuFrom('right'); };
      document.body.appendChild(rightH);
    }
    if (!window.__NP_V80_EDGE_SWIPE__) {
      window.__NP_V80_EDGE_SWIPE__ = true;
      let sx = 0, sy = 0, fromEdge = '';
      document.addEventListener('touchstart', (ev) => {
        if (!ev.touches || ev.touches.length !== 1) return;
        sx = ev.touches[0].clientX; sy = ev.touches[0].clientY;
        const vw = window.innerWidth || 390;
        if (sx <= 22) fromEdge = 'left'; else if (sx >= vw - 22) fromEdge = 'right'; else fromEdge = '';
      }, { passive: true });
      document.addEventListener('touchend', (ev) => {
        if (!fromEdge || !ev.changedTouches || !ev.changedTouches.length) return;
        const dx = ev.changedTouches[0].clientX - sx, dy = Math.abs(ev.changedTouches[0].clientY - sy);
        if (dy < 60 && ((fromEdge === 'left' && dx > 42) || (fromEdge === 'right' && dx < -42))) {
          if (!document.querySelector('.login-page') && !document.getElementById('exam-room-paper')) window.NP?.toggleActiveSidebar?.();
        }
        fromEdge = '';
      }, { passive: true });
    }
  }

  function ensureQuickStrip() {
    const role = window.NP?.state?.session?.role || '';
    const isTeacher = role === 'teacher';
    const isStudent = role === 'student';
    const isLogin = !!document.querySelector('.login-page');
    const inExamRoom = !!document.getElementById('exam-room-paper') || !!document.getElementById('btn-lobby-back') || !!document.getElementById('btn-rev-back');
    const topbar = document.querySelector('.app-layout > header.topbar');
    let strip = document.getElementById('v46-quick-strip');

    // Cập nhật chấm trạng thái mạng trên Logo
    updateLogoNetworkDot();
    ensureDualEdgeMenuHandles();

    if ((!isTeacher && !isStudent) || isLogin || !topbar || (isStudent && inExamRoom)) {
      if (strip) strip.remove();
      const fm = document.getElementById('v66-float-menu');
      if (fm) fm.remove();
      return;
    }

    const isOnline = navigator.onLine !== false && !window.NP?.state?.isOfflineMode;

    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'v46-quick-strip';
      strip.className = 'v46-quick-strip no-print';
      topbar.insertAdjacentElement('afterend', strip);
    }

    if (isTeacher) {
      const offCnt = window.NP?.OMR_CAM?.loadOfflineResults ? window.NP.OMR_CAM.loadOfflineResults(null).length : 0;
      const rosterCnt = window.NP?.Roster?.getSummary?.()?.total_students || (window.NP?.state?.students?.length || 0);
      const rosterStr = Number(rosterCnt || 0).toLocaleString('vi-VN');
      const isAdmin = window.NP?.state?.session?.user?.teacher_role === 'super_admin';
      const pendGv = Number(window.NP?.state?.pendingTeacherCount || 0);

      const qsSig = `v67t|${isOnline}|${offCnt}|${rosterCnt}|${isAdmin}|${pendGv}`;
      if (strip.dataset.qsSig !== qsSig) {
        strip.dataset.qsSig = qsSig;
        strip.innerHTML = `
          <div class="v46-qs-left">
            <button type="button" class="v46-qs-chip v66-qs-menu" id="v46-qs-menu" title="Mở / Thu gọn danh mục" aria-label="Mở danh mục">${SVG.menu}</button>
            <button type="button" class="v46-qs-chip v66-qs-net ${isOnline ? 'is-live' : 'is-off'}" id="v46-qs-net" title="${isOnline ? 'Đang trực tuyến (Có kết nối mạng)' : 'Đang ngoại tuyến (Offline — vẫn chấm OMR bình thường)'}">
              <span class="v66-net-led"></span><span>${isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}</span>
            </button>
            <button type="button" class="v46-qs-chip v70-qs-ref" id="v70-qs-tch-ref" title="Làm mới dữ liệu trang hiện tại">${SVG.refresh}<span class="v66-hide-xs">Làm mới</span></button>
            <span class="v75-zoom-pill" title="Phóng to / Thu nhỏ cỡ chữ (chống mỏi mắt &amp; lão thị)">
              <button type="button" class="v75-zb" data-zstep="-1" aria-label="Thu nhỏ chữ">A−</button>
              <span class="v75-zoom-val">${getZoomPct()}%</span>
              <button type="button" class="v75-zb" data-zstep="1" aria-label="Phóng to chữ">A+</button>
            </span>
            ${offCnt > 0 ? `<button type="button" class="v46-qs-chip is-warn" id="v46-qs-off" title="Đồng bộ bài chấm Offline lên máy chủ">Chờ (${offCnt})</button>` : ''}
          </div>
          <div class="v46-qs-right">
            <button type="button" class="v46-qs-chip" id="v46-qs-roster" title="Đồng bộ &amp; mở Danh bạ toàn trường (${rosterStr} HS)">${SVG.refresh}<span><span class="v66-hide-xs">Đồng bộ </span>${rosterStr} HS</span></button>
            ${isAdmin ? `<button type="button" class="v46-qs-chip ${pendGv > 0 ? 'is-warn' : ''}" id="v46-qs-gv" title="Phê duyệt giáo viên mới">Duyệt GV (${pendGv})</button>` : ''}
          </div>
        `;
        strip.querySelectorAll('.v75-zb').forEach((zb) => {
          zb.onclick = (ev) => {
            ev.stopPropagation();
            const cur = getZoomPct(), idx = ZOOM_STEPS.indexOf(cur);
            const nextIdx = Math.max(0, Math.min(ZOOM_STEPS.length - 1, (idx < 0 ? 1 : idx) + Number(zb.dataset.zstep || 0)));
            applyZoomPct(ZOOM_STEPS[nextIdx]);
            window.NP?.toast?.(`Đã chỉnh cỡ hiển thị: ${ZOOM_STEPS[nextIdx]}%`, 'info');
          };
        });
        const menuB = strip.querySelector('#v46-qs-menu');
        if (menuB) menuB.onclick = () => { if (window.NP?.toggleActiveSidebar) window.NP.toggleActiveSidebar(); };
        const netB = strip.querySelector('#v46-qs-net');
        if (netB) netB.onclick = () => {
          const on = navigator.onLine !== false && !window.NP?.state?.isOfflineMode;
          window.NP?.toast?.(on ? 'Trực tuyến — Kết nối máy chủ đám mây ổn định.' : 'Ngoại tuyến (Offline) — Vẫn quét chấm OMR bình thường, khi có mạng sẽ tự đồng bộ.', on ? 'success' : 'warn');
        };
        const tRefB = strip.querySelector('#v70-qs-tch-ref');
        if (tRefB) tRefB.onclick = async () => {
          if (tRefB.disabled) return;
          tRefB.disabled = true;
          tRefB.classList.add('is-spinning');
          try {
            if (window.NP?.refreshCurrentTeacherView) await window.NP.refreshCurrentTeacherView();
          } finally {
            tRefB.disabled = false;
            tRefB.classList.remove('is-spinning');
          }
        };
        const offB = strip.querySelector('#v46-qs-off');
        if (offB) offB.onclick = async () => {
          if (window.NP?.OMR_CAM?.syncOfflineResults) {
            const r = await window.NP.OMR_CAM.syncOfflineResults(null);
            window.NP?.toast?.(r.synced ? `Đã đồng bộ ${r.synced} bài Offline!` : 'Chưa thể đồng bộ, kiểm tra mạng.', r.synced ? 'success' : 'warn');
            ensureQuickStrip();
    applyLogoVariant(getActiveLogoVariant());
          }
        };
        const rB = strip.querySelector('#v46-qs-roster');
        if (rB) rB.onclick = () => {
          if (window.NP?.Roster?.openSchoolRosterModal) {
            window.NP.Roster.openSchoolRosterModal(async () => {
              if (window.NP.reloadStudents) await window.NP.reloadStudents();
              ensureQuickStrip();
              if (window.NP.state.teacherTab === 'students' || window.NP.state.teacherTab === 'home') window.NP.renderTeacherShell();
            });
          }
        };
        const gvB = strip.querySelector('#v46-qs-gv');
        if (gvB) gvB.onclick = () => { window.NP.state.teacherTab = 'admin'; window.NP.renderTeacherShell(); };
      }
    } else if (isStudent) {
      const u = window.NP?.state?.session?.user || {};
      const clsCode = u.class_code || '';
      const stt = u.order_index ? ` · STT ${u.order_index}` : '';
      const qsSig = `v67s|${isOnline}|${clsCode}|${stt}`;
      if (strip.dataset.qsSig !== qsSig) {
        strip.dataset.qsSig = qsSig;
        strip.innerHTML = `
          <div class="v46-qs-left">
            <button type="button" class="v46-qs-chip v66-qs-menu" id="v46-qs-menu" title="Mở danh mục môn học" aria-label="Mở danh mục">${SVG.menu}</button>
            <button type="button" class="v46-qs-chip v66-qs-net ${isOnline ? 'is-live' : 'is-off'}" id="v46-qs-net" title="${isOnline ? 'Đang trực tuyến' : 'Đang ngoại tuyến'}">
              <span class="v66-net-led"></span><span>${isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}</span>
            </button>
            <span class="v75-zoom-pill" title="Phóng to / Thu nhỏ cỡ chữ">
              <button type="button" class="v75-zb" data-zstep="-1" aria-label="Thu nhỏ chữ">A−</button>
              <span class="v75-zoom-val">${getZoomPct()}%</span>
              <button type="button" class="v75-zb" data-zstep="1" aria-label="Phóng to chữ">A+</button>
            </span>
          </div>
          <div class="v46-qs-right">
            <span class="v46-qs-chip" style="cursor:default;">Lớp ${window.NP ? window.NP.esc(clsCode) : clsCode}${stt}</span>
            <button type="button" class="v46-qs-chip" id="v46-qs-stu-ref" title="Tải lại bảng điểm &amp; đề kiểm tra mới nhất">${SVG.refresh}<span>Làm mới</span></button>
          </div>
        `;
        strip.querySelectorAll('.v75-zb').forEach((zb) => {
          zb.onclick = (ev) => {
            ev.stopPropagation();
            const cur = getZoomPct(), idx = ZOOM_STEPS.indexOf(cur);
            const nextIdx = Math.max(0, Math.min(ZOOM_STEPS.length - 1, (idx < 0 ? 1 : idx) + Number(zb.dataset.zstep || 0)));
            applyZoomPct(ZOOM_STEPS[nextIdx]);
            window.NP?.toast?.(`Đã chỉnh cỡ hiển thị: ${ZOOM_STEPS[nextIdx]}%`, 'info');
          };
        });
        const menuB = strip.querySelector('#v46-qs-menu');
        if (menuB) menuB.onclick = () => { if (window.NP?.toggleActiveSidebar) window.NP.toggleActiveSidebar(); };
        const netB = strip.querySelector('#v46-qs-net');
        if (netB) netB.onclick = () => {
          const on = navigator.onLine !== false && !window.NP?.state?.isOfflineMode;
          window.NP?.toast?.(on ? 'Trực tuyến — Sẵn sàng xem điểm và vào phòng kiểm tra.' : 'Ngoại tuyến — Hãy kiểm tra Wi-Fi hoặc 4G.', on ? 'success' : 'warn');
        };
        const refB = strip.querySelector('#v46-qs-stu-ref');
        if (refB) refB.onclick = async () => {
          refB.disabled = true;
          try {
            await Promise.all([
              window.NP?.reloadStudentExams ? window.NP.reloadStudentExams() : Promise.resolve(),
              window.NP?.Modules?.studentHub?.loadData ? window.NP.Modules.studentHub.loadData(true) : Promise.resolve()
            ]);
            window.NP?.renderStudentShell?.();
            window.NP?.toast?.('Đã cập nhật dữ liệu mới nhất!', 'success');
          } finally { refB.disabled = false; }
        };
      }
    }

    ensureFloatingVirtualMenu();
  }

  // Nút Menu 3 gạch ảo dưới Avatar bên phải (hiện ~2,4 giây khi vuốt nhẹ lên/xuống qua đầu trang — cho cả GV & HS)
  let floatMenuTimer = null, floatMenuHover = false;
  function ensureFloatingVirtualMenu() {
    let btn = document.getElementById('v66-float-menu');
    if (btn) return btn;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'v66-float-menu';
    btn.className = 'v66-float-menu no-print';
    btn.title = 'Mở danh mục nhanh';
    btn.setAttribute('aria-label', 'Mở danh mục nhanh');
    btn.innerHTML = SVG.menu;
    btn.onclick = () => {
      if (window.NP?.toggleActiveSidebar) window.NP.toggleActiveSidebar();
      else if (window.NP?.toggleTeacherSidebar) window.NP.toggleTeacherSidebar();
      btn.classList.remove('is-visible');
    };
    btn.addEventListener('mouseenter', () => { floatMenuHover = true; clearTimeout(floatMenuTimer); });
    btn.addEventListener('mouseleave', () => { floatMenuHover = false; scheduleHideFloatMenu(); });
    document.body.appendChild(btn);
    return btn;
  }

  function scheduleHideFloatMenu() {
    clearTimeout(floatMenuTimer);
    floatMenuTimer = setTimeout(() => {
      if (!floatMenuHover) {
        const b = document.getElementById('v66-float-menu');
        if (b) b.classList.remove('is-visible');
      }
    }, 2400);
  }

  function showFloatMenuOnSwipe() {
    const role = window.NP?.state?.session?.role || '';
    const b = document.getElementById('v66-float-menu');
    if (!b) return;
    if ((role !== 'teacher' && role !== 'student') || document.body.classList.contains('v4-modal-open') || document.body.classList.contains('v35-omr-fullscreen') || document.querySelector('#modal-root .modal-backdrop, .login-page, #exam-room-paper, #btn-lobby-back, #btn-rev-back')) {
      b.classList.remove('is-visible');
      return;
    }
    const curTop = getActiveScrollTop();
    if (curTop <= 72) {
      b.classList.remove('is-visible');
      return;
    }
    b.classList.add('is-visible');
    scheduleHideFloatMenu();
  }

  function updateLogoNetworkDot() {
    // V7.0 Pro: Bỏ hoàn toàn chấm báo trực tuyến trên Logo (đã có nút Trực tuyến/Ngoại tuyến rõ ràng trên thanh tiện ích)
    document.querySelectorAll('#v57-net-dot, .v57-net-dot').forEach((el) => el.remove());
  }

  // ===================================================================
  // 2. MÀN HÌNH CHỌN 6 PHONG CÁCH GIAO DIỆN XEM THỬ TRỰC TIẾP
  // ===================================================================
  function openThemePickerOverlay(isFirstTime = false) {
    const old = document.getElementById('v45-theme-overlay');
    if (old) old.remove();
    const userName = window.NP?.state?.session?.user?.full_name || 'Giáo viên';
    const cur = getActiveTheme();
    document.body.classList.add('v4-modal-open');

    const ov = document.createElement('div');
    ov.id = 'v45-theme-overlay';
    ov.className = 'v45-theme-overlay no-print';
    ov.innerHTML = `
      <div class="v45-to-inner">
        <div class="v45-to-head">
          <div class="v45-to-pill">${isFirstTime ? 'Chào mừng' : 'Đổi giao diện'} • ${window.NP ? window.NP.esc(userName) : userName}</div>
          <div class="v45-to-title">6 Phong Cách Giao Diện</div>
          <div class="v45-to-sub">Chạm từng mục để xem thử trực tiếp nền, nút bấm &amp; bo góc</div>
        </div>
        <div class="v45-live-sample">
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <span class="badge badge-teal">Xem thử trực tiếp</span>
            <button type="button" class="btn btn-primary btn-sm" style="pointer-events:none;">Nút chính</button>
            <button type="button" class="btn btn-outline btn-sm" style="pointer-events:none;">Nút phụ</button>
          </div>
          <span style="font-size:12px; font-weight:800; color:var(--primary-hover);">Aa 123</span>
        </div>
        ${THEMES.map((t) => `
          <button type="button" class="v45-to-card ${cur === t.id ? 'active' : ''}" data-theme-id="${t.id}">
            <div class="v45-to-orb" style="background:${t.orb};"></div>
            <div class="v45-to-info">
              <div class="v45-to-name">${t.name}</div>
              <div class="v45-to-tag">${t.tag}</div>
              <div class="v45-to-desc">${t.desc}</div>
            </div>
            <span class="v45-to-chk">${SVG.check}</span>
          </button>`).join('')}
      </div>
      <div class="v45-to-footer">
        <button type="button" class="v45-to-go" id="v45-to-done">${isFirstTime ? 'Vào Hệ thống ngay →' : 'Áp dụng & Quay lại →'}</button>
      </div>`;
    document.body.appendChild(ov);

    ov.querySelectorAll('.v45-to-card').forEach((btn) => { btn.onclick = () => applyTheme(btn.dataset.themeId); });
    ov.querySelector('#v45-to-done').onclick = () => {
      try { localStorage.setItem(THEME_PICKED_KEY, '1'); } catch (e) {}
      ov.remove(); document.body.classList.remove('v4-modal-open');
    };
  }

  function maybeShowFirstTimeThemePicker() {
    if (onboardingChecked || !window.NP?.state?.session) return;
    if (document.querySelector('.login-page, #exam-room-paper, #omr-fs-overlay')) return;
    onboardingChecked = true;
    try {
      if (localStorage.getItem(THEME_PICKED_KEY) !== '1') {
        setTimeout(() => { if (!document.querySelector('#exam-room-paper, #omr-fs-overlay')) openThemePickerOverlay(true); }, 260);
      }
    } catch (e) {}
  }

  // ===================================================================
  // 3. HỘP THOẠI "CÀI ĐẶT & TÀI KHOẢN" TẬP TRUNG GỌN SẠCH
  // ===================================================================
  function openQuickGuideModal() {
    if (!window.NP?.openModal) return;
    if (window.NP?.state?.session?.role === 'student') {
      window.NP.openModal({
        title: 'Hướng dẫn sử dụng Cổng Học sinh', icon: 'info',
        bodyHtml: `
          <div style="display:flex; flex-direction:column; gap:9px; font-size:13px; line-height:1.45;">
            <div style="padding:9px 11px; border-radius:10px; background:var(--bg-soft-light); border-left:3px solid var(--primary);">
              <strong>1. Xem Lưới Môn học &amp; Phiếu chấm OMR</strong><br/>Tại <strong>Trang chủ</strong>, chạm vào thẻ từng môn để xem toàn bộ đợt kiểm tra (Cuối kì, Giữa kì, Thường xuyên), mở ảnh phiếu chấm mực đỏ, tính điểm mục tiêu Thông tư 22 và gửi phản hồi cho GVBM nếu có thắc mắc.
            </div>
            <div style="padding:9px 11px; border-radius:10px; background:var(--bg-main); border-left:3px solid #6366F1;">
              <strong>2. Vào phòng kiểm tra trực tuyến 1 chạm</strong><br/>Bấm nút <strong>tròn giữa (QR / Mã đề)</strong> trên thanh dưới cùng và nhập mã đề 6 số thầy/cô chiếu trên màn hình để vào phòng kiểm tra ngay.
            </div>
            <div style="padding:9px 11px; border-radius:10px; background:var(--bg-main); border-left:3px solid #10B981;">
              <strong>3. Thời khóa biểu Offline &amp; Thi đua Chi đoàn</strong><br/>Mở mục <strong>Lịch học</strong> để xem Thời khóa biểu tuần (không cần mạng) và mở <strong>Thi đua &amp; Rèn luyện</strong> trong thanh menu để theo dõi điểm rèn luyện hoặc gửi khiếu nại trực tiếp sang Đoàn trường.
            </div>
          </div>`,
        footerHtml: `<button type="button" class="btn btn-primary btn-sm" onclick="window.NP.closeModal()">Đã hiểu</button>`
      });
      return;
    }
    window.NP.openModal({
      title: 'Hướng dẫn nhanh', icon: 'info',
      bodyHtml: `
        <div style="display:flex; flex-direction:column; gap:9px; font-size:13px; line-height:1.45;">
          <div style="padding:9px 11px; border-radius:10px; background:var(--bg-soft-light); border-left:3px solid var(--primary);">
            <strong>1. Chấm phiếu Camera 1 chạm</strong><br/>Bấm nút <strong>Camera tròn ở giữa</strong> thanh dưới để mở thẳng ống kính kỳ chấm gần nhất → canh 4 góc → giữ yên 1 giây tự chấm &amp; lưu (chấm được cả khi mất mạng).
          </div>
          <div style="padding:9px 11px; border-radius:10px; background:var(--bg-main); border-left:3px solid #6366F1;">
            <strong>2. Kiểm tra trực tuyến &amp; Chiếu TV lớp</strong><br/>Vào <strong>Kiểm tra TT</strong> → Tạo đề từ Word → Bấm <strong>Link &amp; QR</strong> → chọn <strong>Chiếu TV phòng kiểm tra</strong> để học sinh quét vào phòng kiểm tra ngay.
          </div>
          <div style="padding:9px 11px; border-radius:10px; background:var(--bg-main); border-left:3px solid #10B981;">
            <strong>3. Chia sẻ PDF Zalo &amp; Phân tích điểm</strong><br/>Nhấn giữ 1 phiếu đã chấm để chọn nhiều bài → gửi 1 file PDF lên Zalo. Trong Phổ điểm, chạm cột điểm bất kỳ để lọc nhanh danh sách học sinh.
          </div>
        </div>`,
      footerHtml: `<button type="button" class="btn btn-soft btn-sm" id="v45-guide-print">In phiếu tô</button><button type="button" class="btn btn-primary btn-sm" onclick="window.NP.closeModal()">Đã hiểu</button>`
    });
    const pb = document.getElementById('v45-guide-print');
    if (pb) pb.onclick = () => { window.NP.closeModal(); window.NP.CV1239?.printSheetPdf?.({ includeBack: true }); };
  }

  function openSettingsModal() {
    const old = document.getElementById('v45-set-backdrop');
    if (old) old.remove();
    const sess = window.NP?.state?.session || {}, u = sess.user || {};
    const isTch = sess.role === 'teacher', isAdmin = u.teacher_role === 'super_admin';
    const curThemeObj = THEMES.find((t) => t.id === getActiveTheme()) || THEMES[0];
    const sMode = getSoundMode(loadCamSoundCfg());
    const bioRole = isTch ? 'teacher' : 'student'; const bioSup = !!window.NP?.Biometric?.isSupported?.(), bioOn = !!window.NP?.Biometric?.isEnabled?.(bioRole);

    document.body.classList.add('v4-modal-open');
    const bd = document.createElement('div');
    bd.id = 'v45-set-backdrop';
    bd.className = 'v45-set-backdrop no-print';
    bd.innerHTML = `
      <div class="v45-set-sheet" role="dialog" aria-modal="true">
        <div class="v45-set-head"><strong>Cài đặt &amp; Tài khoản</strong><button type="button" class="v45-set-close" id="v45-set-x">${SVG.x}</button></div>
        <div class="v45-set-body">
          <div class="v45-set-user">
            <div style="font-size:14.5px; font-weight:900;">${window.NP ? window.NP.esc(u.full_name || 'Tài khoản') : ''}</div>
            <div style="font-size:11.8px; color:var(--text-sub); margin-top:2px;">${isTch ? (isAdmin ? 'ADMIN' : 'Giáo viên') + ' • ' + (u.subject_specialty || 'Vật lí') : 'Học sinh • Lớp ' + (u.class_code || '')}</div>
          </div>
          <button type="button" class="v45-set-row" id="v45-s-theme"><span class="v45-set-ico">${SVG.palette}</span><span class="v45-set-txt"><strong>6 Phong cách Giao diện</strong><span>Đang dùng: ${curThemeObj.name}</span></span><span class="v45-set-arr">›</span></button>
          <div class="v45-sound-block">
            <div style="display:flex; align-items:center; gap:11px; margin-bottom:6px;"><span class="v45-set-ico"><img src="${(LOGO_VARIANTS.find((x) => x.id === getActiveLogoVariant()) || LOGO_VARIANTS[0]).src}" style="width:24px; height:24px; object-fit:contain;" /></span><span class="v45-set-txt"><strong>Logo Thương hiệu NP (3 Mẫu)</strong><span>Chạm đổi tức thì giữa bản Không Khiên / Khiên / Lăng Kính</span></span></div>
            <div class="v45-sound-pills">
              ${LOGO_VARIANTS.map((lv) => `<button type="button" class="v45-sound-pill ${getActiveLogoVariant() === lv.id ? 'active' : ''}" data-logovar="${lv.id}">${lv.id === 'mau1' ? 'Không khiên' : (lv.id === 'mau2' ? 'Khiên' : 'Lăng kính')}</button>`).join('')}
            </div>
          </div>
          ${isTch ? `
            <div class="v45-sound-block">
              <div style="display:flex; align-items:center; gap:11px;"><span class="v45-set-ico">${SVG.volume}</span><span class="v45-set-txt"><strong>Thông báo khi quét bài</strong><span id="v45-s-mode-lbl">Hiện tại: ${sMode === 'both' ? 'Âm bíp + Rung' : sMode === 'vibrate' ? 'Chỉ rung' : 'Tắt'}</span></span></div>
              <div class="v45-sound-pills">
                <button type="button" class="v45-sound-pill ${sMode === 'both' ? 'active' : ''}" data-smode="both">Âm + Rung</button>
                <button type="button" class="v45-sound-pill ${sMode === 'vibrate' ? 'active' : ''}" data-smode="vibrate">Chỉ rung</button>
                <button type="button" class="v45-sound-pill ${sMode === 'off' ? 'active' : ''}" data-smode="off">Tắt</button>
              </div>
            </div>` : ''}
          ${bioSup ? `<button type="button" class="v45-set-row" id="v45-s-bio"><span class="v45-set-ico">${SVG.bio}</span><span class="v45-set-txt"><strong>${bioOn ? 'Quản lý Vân tay / Khuôn mặt' : 'Bật Vân tay / Khuôn mặt'}</strong><span>${bioOn ? 'Đang bật mở khóa nhanh 180 ngày' : (isTch ? 'Mở khóa 1 chạm, không lưu mật khẩu' : 'Chỉ bật trên điện thoại cá nhân (sau khi đổi MK)')}</span></span><span class="v45-set-arr">›</span></button>` : ''}
          <button type="button" class="v45-set-row" id="v45-s-largetxt"><span class="v45-set-ico"><strong style="font-size:13px;font-weight:900;">Aa+</strong></span><span class="v45-set-txt"><strong>Cỡ chữ Lớn (+12% cho người lão thị)</strong><span id="v51-lt-lbl">${document.documentElement.classList.contains('v51-large-text') ? 'Đang bật — Chữ to, dễ đọc' : 'Đang tắt — Cỡ chữ tiêu chuẩn'}</span></span><span class="v45-set-arr">›</span></button>
          <button type="button" class="v45-set-row" id="v45-s-pw"><span class="v45-set-ico">${SVG.key}</span><span class="v45-set-txt"><strong>${isTch ? 'Đổi Mật khẩu / Mã PIN' : 'Đổi mật khẩu tài khoản'}</strong><span>${isTch ? 'Linh hoạt 6–12 ký tự (mọi loại ký tự)' : 'Bảo mật 8–12 ký tự'}</span></span><span class="v45-set-arr">›</span></button>
          ${isTch ? `
            <button type="button" class="v45-set-row" id="v45-s-shuf"><span class="v45-set-ico">${SVG.fileText}</span><span class="v45-set-txt"><strong>Đảo đề Word trực tuyến</strong><span>Tạo 4–48 mã đề &amp; đồng bộ sang OMR</span></span><span class="v45-set-arr">›</span></button>
            ${isAdmin ? `<button type="button" class="v45-set-row" id="v45-s-admin"><span class="v45-set-ico">${SVG.users}</span><span class="v45-set-txt"><strong>Quản lý &amp; Phê duyệt Giáo viên</strong><span>Duyệt tài khoản GV mới đăng ký</span></span><span class="v45-set-arr">›</span></button>` : ''}
            <button type="button" class="v45-set-row" id="v45-s-prof"><span class="v45-set-ico">${SVG.settings}</span><span class="v45-set-txt"><strong>Hồ sơ, Google Drive &amp; Sheets</strong><span>Thông tin đầu đề &amp; đồng bộ điểm</span></span><span class="v45-set-arr">›</span></button>
            <button type="button" class="v45-set-row" id="v45-s-clean"><span class="v45-set-ico">${SVG.trash}</span><span class="v45-set-txt"><strong>Dọn dữ liệu &amp; Bộ nhớ tạm</strong><span>Giải phóng dung lượng máy</span></span><span class="v45-set-arr">›</span></button>` : ''}
          <button type="button" class="v45-set-row" id="v45-s-guide"><span class="v45-set-ico">${SVG.book}</span><span class="v45-set-txt"><strong>${isTch ? 'Hướng dẫn nhanh &amp; In phiếu' : 'Hướng dẫn Cổng Học sinh'}</strong><span>${isTch ? 'Tóm tắt 3 bước thao tác' : 'Xem phiếu chấm, TKB &amp; Thi đua'}</span></span><span class="v45-set-arr">›</span></button>
          <button type="button" class="v45-set-row" id="v45-s-update" style="${UPD_STATE.available ? 'background:rgba(249,115,22,0.10);' : ''}"><span class="v45-set-ico" style="${UPD_STATE.available ? 'background:#F97316;color:#fff;' : ''}">${SVG.refresh}</span><span class="v45-set-txt"><strong>${UPD_STATE.available ? `Cập nhật ngay (${window.NP ? window.NP.esc(UPD_STATE.remoteVer) : 'Mới'})` : 'Kiểm tra cập nhật &amp; Cài App (V8.6)'}</strong><span>${UPD_STATE.available ? (window.NP ? window.NP.esc(UPD_STATE.notes) : 'Chạm để nâng cấp ngay trong 2 giây') : 'Kiểm tra bản mới / Thêm ra màn hình chính'}</span></span>${UPD_STATE.available ? '<span class="v48-set-upd-pill">Mới</span>' : ''}<span class="v45-set-arr">›</span></button>
          <button type="button" class="v45-set-row" id="v45-s-info"><span class="v45-set-ico">${SVG.info}</span><span class="v45-set-txt"><strong>Thông tin Hệ thống &amp; Bản quyền</strong><span>Đặng Ngọc Phú • P. Chơn Thành, TP. Đồng Nai • 0979.545.416</span></span><span class="v45-set-arr">›</span></button>
          <button type="button" class="v45-set-logout" id="v45-s-out">${SVG.logout}<span>Đăng xuất khỏi thiết bị</span></button>
        </div>
      </div>`;
    document.body.appendChild(bd);

    const close = () => { bd.remove(); document.body.classList.remove('v4-modal-open'); };
    bd.querySelector('#v45-set-x').onclick = close;
    bd.onclick = (e) => { if (e.target === bd) close(); };
    bd.querySelector('#v45-s-theme').onclick = () => { close(); openThemePickerOverlay(false); };
    bd.querySelectorAll('[data-logovar]').forEach((b) => {
      b.onclick = () => {
        applyLogoVariant(b.dataset.logovar);
        bd.querySelectorAll('[data-logovar]').forEach((x) => x.classList.toggle('active', x === b));
        window.NP?.toast?.('Đã chuyển sang ' + (LOGO_VARIANTS.find((x) => x.id === b.dataset.logovar)?.name || 'Logo mới') + '!', 'success');
      };
    });
    bd.querySelectorAll('[data-smode]').forEach((b) => {
      b.onclick = () => {
        const m = b.dataset.smode; saveCamSoundMode(m);
        bd.querySelectorAll('[data-smode]').forEach((x) => x.classList.toggle('active', x.dataset.smode === m));
        const lbl = bd.querySelector('#v45-s-mode-lbl');
        if (lbl) lbl.textContent = 'Hiện tại: ' + (m === 'both' ? 'Âm bíp + Rung' : m === 'vibrate' ? 'Chỉ rung' : 'Tắt');
      };
    });
    const bioB = bd.querySelector('#v45-s-bio');
    if (bioB) bioB.onclick = async () => {
      try {
        if (bioOn) { if (confirm('Tắt đăng nhập Vân tay / Khuôn mặt?')) { window.NP.Biometric.disable(bioRole); window.NP.toast('Đã tắt sinh trắc học.', 'info'); openSettingsModal(); } }
        else { const br = await window.NP.Biometric.register(sess); window.NP.toast(br?.persistent ? 'Đã bật Vân tay / Khuôn mặt (bền vững 180 ngày, không mất khi bấm Thoát)!' : 'Đã bật Vân tay / Khuôn mặt!', 'success'); openSettingsModal(); }
      } catch (err) { window.NP?.toast?.(err.message, 'error'); }
    };
    const ltB = bd.querySelector('#v45-s-largetxt');
    if (ltB) ltB.onclick = () => {
      const on = document.documentElement.classList.toggle('v51-large-text');
      try { localStorage.setItem(LARGE_TEXT_KEY, on ? '1' : '0'); } catch (e) {}
      const lbl = bd.querySelector('#v51-lt-lbl');
      if (lbl) lbl.textContent = on ? 'Đang bật — Chữ to, dễ đọc' : 'Đang tắt — Cỡ chữ tiêu chuẩn';
      window.NP?.toast?.(on ? 'Đã bật Cỡ chữ Lớn (+12%)!' : 'Đã về cỡ chữ tiêu chuẩn.', 'info');
    };
    bd.querySelector('#v45-s-pw').onclick = () => { close(); window.NP?.openChangePasswordModal?.(false); };
    const shufB = bd.querySelector('#v45-s-shuf'); if (shufB) shufB.onclick = () => { close(); window.NP.state.teacherTab = 'shuffler'; window.NP.renderTeacherShell(); };
    const admB = bd.querySelector('#v45-s-admin'); if (admB) admB.onclick = () => { close(); window.NP.state.teacherTab = 'admin'; window.NP.renderTeacherShell(); };
    const profB = bd.querySelector('#v45-s-prof'); if (profB) profB.onclick = () => { close(); window.NP.state.teacherTab = 'profile'; window.NP.renderTeacherShell(); };
    const cleanB = bd.querySelector('#v45-s-clean'); if (cleanB) cleanB.onclick = () => { close(); window.NP.state.teacherTab = 'cleanup'; window.NP.renderTeacherShell(); };
    bd.querySelector('#v45-s-guide').onclick = () => { close(); openQuickGuideModal(); };
    bd.querySelector('#v45-s-update').onclick = async () => {
      close();
      if (UPD_STATE.available) return applyAppUpdateNow();
      if (window.__NP_INSTALL_PROMPT__ && window.NP?.promptInstallPwa) return window.NP.promptInstallPwa();
      window.NP?.toast?.('Đang kiểm tra bản cập nhật mới...', 'info');
      const found = await checkForAppUpdate(true);
      if (found) applyAppUpdateNow();
      else {
        window.NP?.toast?.('Bạn đang dùng phiên bản mới nhất (V8.6). Đang làm mới bộ đệm...', 'success');
        applyAppUpdateNow();
      }
    };
    bd.querySelector('#v45-s-info').onclick = () => { close(); window.NP?.openCopyrightModal?.(); };
    bd.querySelector('#v45-s-out').onclick = () => { close(); window.NP?.logout?.(); };
  }

  // ===================================================================
  // 4. THANH BOTTOM DOCK 5 NÚT — CAMERA GIỮA NHẢY THẲNG 1 CHẠM KỲ ĐANG GHIM
  // ===================================================================
  let lastDockMode = '';
  function getDockModeForTab(tab) {
    if (tab === 'omr') return 'omr';
    if (tab === 'essay') return 'essay';
    if (tab === 'exams') return 'exams';
    if (tab === 'shuffler') return 'shuffler';
    return 'default';
  }

  function buildDockConfig(mode) {
    if (mode === 'student') {
      return {
        b2: { ico: SVG.calendar, label: 'Lịch học', dtab: 'timetable', title: 'Thời khóa biểu tuần (Offline)', onClick: () => {
          window.NP.state.studentPortalTab = 'timetable';
          window.NP.state.mobileSidebarOpen = false;
          window.NP.renderStudentShell?.();
          scrollToTopAll();
        } },
        center: { ico: SVG.qr, title: 'Nhập mã đề vào phòng kiểm tra nhanh', onClick: () => {
          window.NP?.openStudentJoinCodeModal?.();
        } },
        b4: { ico: SVG.chart, label: 'Điểm số', dtab: 'progress', title: 'Bảng điểm & Biểu đồ tiến bộ', onClick: () => {
          window.NP.state.studentPortalTab = 'progress';
          window.NP.state.mobileSidebarOpen = false;
          window.NP.renderStudentShell?.();
          scrollToTopAll();
        } }
      };
    }
    if (mode === 'omr') {
      return {
        b2: { ico: SVG.listCheck, label: 'Bài chấm', title: 'Xem danh sách bài đã chấm', onClick: () => window.NP?.Modules?.omr?.switchSubView?.('results') },
        center: { ico: SVG.scanCam, title: 'Mở thẳng Camera quét phiếu ngay', onClick: () => {
          if (window.NP?.Modules?.omr?.quickLaunchCameraNow) window.NP.Modules.omr.quickLaunchCameraNow();
          else window.NP?.Modules?.omr?.openOmrCommandCenter?.('camera');
        } },
        b4: { ico: SVG.chart, label: 'Phổ điểm', title: 'Thống kê & Đồ thị Phổ điểm', onClick: () => window.NP?.Modules?.omr?.switchSubView?.('stats') }
      };
    }
    if (mode === 'essay') {
      return {
        b2: { ico: SVG.listCheck, label: 'Bài chấm', title: 'Danh sách bài Ngữ văn đã chấm', onClick: () => window.NP?.Modules?.essay?.switchSubView?.('results') },
        center: { ico: SVG.scanCam, title: 'Chụp & chấm bài Ngữ văn ngay', onClick: () => window.NP?.Modules?.essay?.openQuickCapture?.() },
        b4: { ico: SVG.fileText, label: 'Đề & ĐA', title: 'Đề kiểm tra & Dàn ý đáp án Ngữ văn', onClick: () => window.NP?.Modules?.essay?.switchSubView?.('rubric') }
      };
    }
    if (mode === 'exams') {
      return {
        b2: { ico: SVG.plus, label: 'Tạo đề', title: 'Tạo đề kiểm tra mới', onClick: () => {
          if (window.NP?.Modules?.exams?.startCreateNewExam) window.NP.Modules.exams.startCreateNewExam();
          else { const b = document.getElementById('btn-create-new-exam'); if (b) b.click(); }
        } },
        center: { ico: SVG.shield, title: 'Giám thị phòng kiểm tra trực tiếp', onClick: () => {
          window.NP.state.teacherTab = 'monitor';
          window.NP.state.mobileSidebarOpen = false;
          window.NP.renderTeacherShell();
        } },
        b4: { ico: SVG.chart, label: 'Bảng điểm', title: 'Xem bảng điểm & phân tích', onClick: () => {
          window.NP.state.teacherTab = 'monitor';
          window.NP.state.mobileSidebarOpen = false;
          window.NP.renderTeacherShell();
        } }
      };
    }
    if (mode === 'shuffler') {
      return {
        b2: { ico: SVG.upload, label: 'Nạp Word', title: 'Chọn file đề Word gốc để đảo', onClick: () => {
          const inp = document.querySelector('#shf-file-inp, input[type="file"][accept*=".docx"]');
          if (inp) inp.click();
          else window.NP?.toast?.('Chọn file đề gốc Word (.docx) trên khung Đảo đề.', 'info');
        } },
        center: { ico: SVG.shuffle, title: 'Trộn đề ngay', onClick: () => {
          const b = document.getElementById('btn-run-shuffle');
          if (b && !b.disabled) b.click();
          else window.NP?.toast?.('Nạp đề gốc Word trước khi bấm Trộn đề.', 'warn');
        } },
        b4: { ico: SVG.download, label: 'Tải gói', title: 'Tải trọn gói .ZIP mã đề & đáp án', onClick: () => {
          const b = document.querySelector('#btn-shf-zip, #btn-shf-dl-all, [data-shf-dl="zip"]');
          if (b && !b.disabled) b.click();
          else window.NP?.toast?.('Hãy bấm Trộn đề trước để tải gói .ZIP!', 'info');
        } }
      };
    }
    // Mặc định (Trang chủ / Lớp học / Giám thị / Dọn dữ liệu / Hồ sơ / Admin)
    return {
      b2: { ico: SVG.users, label: 'Lớp học', dtab: 'students', title: 'Quản lý lớp học & học sinh', onClick: () => {
        window.NP.state.teacherTab = 'students';
        window.NP.state.mobileSidebarOpen = false;
        window.NP.renderTeacherShell();
      } },
      center: { ico: SVG.scanCam, title: 'Quét phiếu trắc nghiệm Camera OMR', onClick: () => {
        if (window.NP?.Modules?.omr?.openOmrCommandCenter) window.NP.Modules.omr.openOmrCommandCenter('hub');
        else { window.NP.state.teacherTab = 'omr'; window.NP.state.mobileSidebarOpen = false; window.NP.renderTeacherShell(); }
      } },
      b4: { ico: SVG.fileText, label: 'Kiểm tra TT', dtab: 'exams', title: 'Kho đề & Kiểm tra trực tuyến', onClick: () => {
        window.NP.state.teacherTab = 'exams';
        window.NP.state.mobileSidebarOpen = false;
        window.NP.renderTeacherShell();
      } }
    };
  }

  function ensureBottomDock() {
    const role = window.NP?.state?.session?.role || '';
    const isTeacher = role === 'teacher';
    const isStudent = role === 'student';
    const isLogin = !!document.querySelector('.login-page');
    const inExamSub = !!document.getElementById('exam-room-paper') || !!document.getElementById('btn-lobby-back') || !!document.getElementById('btn-rev-back');
    const shouldShow = (isTeacher || (isStudent && !inExamSub)) && !isLogin;
    document.body.classList.toggle('v45-has-dock', shouldShow);

    let dock = document.getElementById('v45-bottom-dock');
    if (!shouldShow) { if (dock) dock.remove(); lastDockMode = ''; return; }

    const curTab = isTeacher ? (window.NP?.state?.teacherTab || 'home') : (window.NP?.state?.studentPortalTab || 'home');
    const mode = isTeacher ? getDockModeForTab(curTab) : 'student';

    if (!dock) {
      dock = document.createElement('nav');
      dock.id = 'v45-bottom-dock';
      dock.className = 'v45-bottom-dock no-print';
      dock.innerHTML = `
        <button type="button" class="v45-dock-btn" id="v45-dock-home" data-dtab="home" title="Về Trang chủ">${SVG.home}<span>Trang chủ</span></button>
        <button type="button" class="v45-dock-btn" id="v45-dock-b2"></button>
        <div class="v45-dock-cam-wrap">
          <button type="button" class="v45-dock-cam" id="v45-dock-scan"></button>
        </div>
        <button type="button" class="v45-dock-btn" id="v45-dock-b4"></button>
        <button type="button" class="v45-dock-btn" id="v45-dock-settings" title="Cài đặt hệ thống">${SVG.settings}<span>Cài đặt</span></button>`;
      document.body.appendChild(dock);

      dock.querySelector('#v45-dock-home').onclick = () => {
        const r = window.NP?.state?.session?.role;
        if (r === 'teacher' && window.NP?.renderTeacherShell) {
          window.NP.state.teacherTab = 'home';
          window.NP.state.mobileSidebarOpen = false;
          window.NP.renderTeacherShell();
          scrollToTopAll();
        } else if (r === 'student' && window.NP?.renderStudentShell) {
          window.NP.state.studentPortalTab = 'home';
          window.NP.state.studentActiveSubject = '';
          window.NP.state.mobileSidebarOpen = false;
          window.NP.renderStudentShell();
          scrollToTopAll();
        }
      };
      dock.querySelector('#v45-dock-settings').onclick = openSettingsModal;
      lastDockMode = '';
    }

    if (lastDockMode !== mode) {
      const cfg = buildDockConfig(mode);
      const b2 = dock.querySelector('#v45-dock-b2');
      const bc = dock.querySelector('#v45-dock-scan');
      const b4 = dock.querySelector('#v45-dock-b4');
      b2.innerHTML = `${cfg.b2.ico}<span>${cfg.b2.label}</span>`;
      b2.title = cfg.b2.title;
      b2.dataset.dtab = cfg.b2.dtab || '';
      b2.onclick = cfg.b2.onClick;

      bc.innerHTML = cfg.center.ico;
      bc.title = cfg.center.title;
      bc.onclick = cfg.center.onClick;

      b4.innerHTML = `${cfg.b4.ico}<span>${cfg.b4.label}</span>`;
      b4.title = cfg.b4.title;
      b4.dataset.dtab = cfg.b4.dtab || '';
      b4.onclick = cfg.b4.onClick;

      dock.dataset.mode = mode;
      lastDockMode = mode;
    }

    dock.querySelectorAll('.v45-dock-btn').forEach((b) => {
      const dt = b.dataset.dtab;
      const isAct = !!dt && (dt === curTab || (isStudent && dt === 'home' && curTab === 'subject'));
      b.classList.toggle('active', isAct);
    });

    const scanBtn = dock.querySelector('#v45-dock-scan');
    if (scanBtn) {
      const hasOpenStuExam = isStudent && (window.NP?.state?.studentExams || []).some((e) => e.time_state === 'open');
      const shouldPulse = (isTeacher && curTab === 'omr' && !document.body.classList.contains('v35-omr-fullscreen')) || hasOpenStuExam;
      scanBtn.classList.toggle('v66-cam-pulse', shouldPulse);
    }
  }

  window.addEventListener('np:tab-changed', () => { ensureBottomDock(); ensureQuickStrip(); });

  // ===================================================================
  // 5. RÚT GỌN CÂU TỪ THỪA, TOPBAR, SIDEBAR, QUAY VỀ CỨNG/ẢO & IN SẠCH
  // ===================================================================
  const SHORT_TITLES = [
    [/Kho đề\s*&\s*Soạn đề\s*chuẩn\s*CV\s*7991/i, 'Kho đề & Kiểm tra TT'],
    [/Đảo\s*Đề\s*Word\s*Giữ\s*Nguyên\s*Công\s*Thức\s*\(CV\s*7991\)/i, 'Đảo đề Word'],
    [/Giám thị Pro,\s*Phổ điểm\s*&\s*Xuất Báo cáo/i, 'Giám thị & Bảng điểm'],
    [/Quản trị\s*&\s*Phê duyệt Giáo viên/i, 'Quản lý giáo viên'],
    [/Chấm bài Camera\s*[—–-]\s*/i, 'Chấm Camera — ']
  ];

  function declutterPageTexts(main) {
    if (!main) return;
    const h1 = main.querySelector('.page-title');
    if (h1 && !h1.dataset.v45Clean) {
      let txt = h1.textContent.trim();
      for (const [re, rep] of SHORT_TITLES) txt = txt.replace(re, rep);
      h1.textContent = txt;
      h1.dataset.v45Clean = '1';
    }
    main.querySelectorAll('.page-sub').forEach((p) => {
      if ((p.textContent || '').trim().length > 62) p.classList.add('v45-verbose-sub');
    });
    main.querySelectorAll('button').forEach((b) => {
      if (b.dataset.v45BtnClean) return;
      if (/In Phiếu CV 1239/i.test(b.textContent || '')) {
        b.innerHTML = b.innerHTML.replace(/In Phiếu CV 1239/gi, 'In phiếu tô');
        b.dataset.v45BtnClean = '1';
      }
    });
  }

  function getCurrentRoute() {
    const sess = window.NP?.state?.session;
    if (!sess) return null;
    const scrollY = Math.round(window.scrollY || document.documentElement.scrollTop || 0);
    if (sess.role === 'teacher') {
      const tab = window.NP?.state?.teacherTab || 'home';
      let sub = '';
      if (tab === 'students') sub = window.NP?.state?.studentsSubTab || 'list';
      else if (tab === 'admin') sub = window.NP?.Ecosystem?.state?.adminSubTab || 'teachers';
      else if (tab === 'school_timetable') sub = window.NP?.TimetableSub?.state?.hubTab || 'classes';
      else if (tab === 'homework') sub = window.NP?.HomeworkProV81?.state?.subTab || 'grade';
      else if (tab === 'homeroom') sub = window.NP?.ConductAnalytics?.state?.activeTab || 'bxh';
      else if (tab === 'omr') sub = window.NP?.Modules?.omr?.getCurrentView?.() || 'list';
      else if (tab === 'essay') sub = window.NP?.Modules?.essay?.getCurrentView?.() || 'list';
      else if (tab === 'exams') sub = document.getElementById('btn-back-exam-list') ? 'editor' : 'list';
      return { role: 'teacher', tab, sub, scrollY, key: `teacher:${tab}:${sub}` };
    }
    if (sess.role === 'student') {
      const tab = window.NP?.state?.studentPortalTab || 'home';
      const subj = window.NP?.state?.studentActiveSubject || '';
      const inLobby = !!document.getElementById('btn-lobby-back');
      const inRev = !!document.getElementById('btn-rev-back');
      const sub = inRev ? 'review' : (inLobby ? 'lobby' : (subj ? `subj:${subj}` : 'main'));
      return { role: 'student', tab, sub, subj, scrollY, key: `student:${tab}:${sub}` };
    }
    return null;
  }

  let _suppressNavRecord = false;
  function recordCurrentTab() {
    const cur = getCurrentRoute();
    if (!cur) return;
    if (!lastRecordedTab) {
      lastRecordedTab = cur;
      return;
    }
    if (lastRecordedTab.key !== cur.key) {
      if (!_suppressNavRecord) {
        const top = NAV_HISTORY[NAV_HISTORY.length - 1];
        if (!top || top.key !== lastRecordedTab.key) {
          NAV_HISTORY.push(Object.assign({}, lastRecordedTab, { scrollY: Math.round(window.scrollY || 0) }));
          if (NAV_HISTORY.length > 30) NAV_HISTORY.shift();
          try { window.history.pushState({ npNavV86: true, key: cur.key }, ''); } catch (e) {}
        }
      }
      _suppressNavRecord = false;
      lastRecordedTab = cur;
      scrollToTopInstant();
    }
  }

  function findNativeBackButton() {
    return document.getElementById('btn-back-exam-list') || document.getElementById('btn-lobby-back') || document.getElementById('btn-rev-back') || document.getElementById('btn-omr-nav-back');
  }

  function applyRouteTarget(target) {
    if (!target) return false;
    _suppressNavRecord = true;
    lastRecordedTab = target;
    if (target.role === 'teacher' && window.NP?.state?.session?.role === 'teacher') {
      const curTab = window.NP.state.teacherTab;
      window.NP.state.teacherTab = target.tab;
      if (target.tab === 'students') {
        window.NP.state.studentsSubTab = target.sub || 'list';
        window.NP.renderTeacherShell();
      } else if (target.tab === 'admin') {
        if (window.NP.Ecosystem?.state) window.NP.Ecosystem.state.adminSubTab = target.sub || 'teachers';
        window.NP.renderTeacherShell();
      } else if (target.tab === 'school_timetable') {
        if (window.NP.TimetableSub?.state) window.NP.TimetableSub.state.hubTab = target.sub || 'classes';
        window.NP.renderTeacherShell();
      } else if (target.tab === 'homework') {
        if (window.NP.HomeworkProV81?.state) window.NP.HomeworkProV81.state.subTab = target.sub || 'grade';
        window.NP.renderTeacherShell();
      } else if (target.tab === 'homeroom') {
        if (window.NP.ConductAnalytics?.state && target.sub) window.NP.ConductAnalytics.state.activeTab = target.sub;
        window.NP.renderTeacherShell();
      } else if (target.tab === 'essay') {
        if (window.NP.Modules?.essay?.switchSubView) window.NP.Modules.essay.switchSubView(target.sub || 'list');
        else window.NP.renderTeacherShell();
      } else if (target.tab === 'omr') {
        if (curTab === 'omr' && window.NP.Modules?.omr?.switchSubView) {
          window.NP.Modules.omr.switchSubView(target.sub || 'hub');
        } else if (window.NP.Modules?.omr?.openOmrCommandCenter && target.sub) {
          window.NP.Modules.omr.openOmrCommandCenter(target.sub);
        } else {
          window.NP.renderTeacherShell();
        }
      } else {
        window.NP.renderTeacherShell();
      }
      scrollToTopInstant();
      return true;
    }
    if (target.role === 'student' && window.NP?.state?.session?.role === 'student') {
      window.NP.state.studentPortalTab = target.tab || 'home';
      window.NP.state.studentActiveSubject = target.subj || '';
      if (typeof window.NP.renderStudentShell === 'function') window.NP.renderStudentShell();
      if (target.scrollY > 40) setTimeout(() => { try { window.scrollTo({ top: target.scrollY, behavior: 'instant' }); } catch (e) {} }, 90);
      else scrollToTopInstant();
      return true;
    }
    return false;
  }

  function goBackSmart() {
    if (document.getElementById('v45-set-backdrop')) { document.getElementById('v45-set-backdrop').remove(); document.body.classList.remove('v4-modal-open'); return; }
    if (document.querySelector('#modal-root .modal-backdrop') && window.NP?.closeModal) { window.NP.closeModal(); return; }

    const cur = getCurrentRoute();
    // Nếu đang trong trình soạn đề hoặc phòng xem bài kiểm tra -> ưu tiên nút quay về gốc của màn đó
    if (cur && (cur.key.endsWith(':editor') || cur.key.endsWith(':lobby') || cur.key.endsWith(':review'))) {
      const nativeBtn = document.getElementById('btn-back-exam-list') || document.getElementById('btn-lobby-back') || document.getElementById('btn-rev-back');
      if (nativeBtn) { nativeBtn.click(); scrollToTopInstant(); return; }
    }

    // Pop chính xác trang thao tác ngay trước đó khỏi ngăn xếp lịch sử hợp nhất!
    let prev = null;
    while (NAV_HISTORY.length) {
      const cand = NAV_HISTORY.pop();
      if (cand && (!cur || cand.key !== cur.key)) { prev = cand; break; }
    }
    if (prev && applyRouteTarget(prev)) return;

    // Dự phòng nếu mở thẳng trang con (chưa có lịch sử trước)
    const nativeBtn = findNativeBackButton();
    if (nativeBtn) { nativeBtn.click(); scrollToTopInstant(); return; }

    if (window.NP?.state?.session?.role === 'teacher' && window.NP.state.teacherTab !== 'home') {
      applyRouteTarget({ role: 'teacher', tab: 'home', sub: '', key: 'teacher:home:' });
      return;
    }
    if (window.NP?.state?.session?.role === 'student' && window.NP.state.studentPortalTab !== 'home') {
      window.NP.state.studentActiveSubject = '';
      applyRouteTarget({ role: 'student', tab: 'home', sub: 'main', key: 'student:home:main' });
      return;
    }
    scrollToTopInstant();
  }

  function enhanceTopbar() {
    const topbar = document.querySelector('.topbar, header.topbar');
    if (!topbar) return;
    const right = topbar.querySelector('.topbar-right');
    if (!right) return;
    document.querySelectorAll('.theme-switcher-pill, #theme-switcher-pill, .v4-theme-pill, #v4-theme-pill').forEach((el) => el.remove());

    if (!right.querySelector('#v4-pwa-install-btn')) {
      const pwaBtn = document.createElement('button');
      pwaBtn.id = 'v4-pwa-install-btn'; pwaBtn.type = 'button'; pwaBtn.className = 'v4-pwa-btn'; pwaBtn.title = 'Cài ứng dụng';
      const isIosD = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
      pwaBtn.style.display = !(window.NP?.isStandalonePwa?.()) ? 'inline-flex' : 'none';
      pwaBtn.title = isIosD ? 'Thêm vào Màn hình chính (iOS)' : 'Cài đặt Ứng dụng';
      pwaBtn.innerHTML = `${SVG.download}<span>Cài App</span>`;
      pwaBtn.onclick = () => window.NP?.promptInstallPwa?.();
      right.insertBefore(pwaBtn, right.querySelector('.user-pill') || right.firstChild);
    }
    if (!right.querySelector('#v75-search-trigger')) {
      const sBtn = document.createElement('button');
      sBtn.id = 'v75-search-trigger'; sBtn.type = 'button'; sBtn.className = 'v75-search-trigger';
      sBtn.title = 'Tìm kiếm Toàn năng 360° (Ctrl+K)'; sBtn.setAttribute('aria-label', 'Tìm kiếm toàn năng');
      sBtn.innerHTML = SVG.search;
      sBtn.onclick = (e) => { e.stopPropagation(); window.NP?.SpotlightV75?.openSpotlightSearch?.(); };
      right.insertBefore(sBtn, right.querySelector('#v4-theme-trigger') || right.querySelector('.user-pill') || right.firstChild);
    }
    if (!right.querySelector('#v84-guide-trigger')) {
      const gBtn = document.createElement('button');
      gBtn.id = 'v84-guide-trigger'; gBtn.type = 'button'; gBtn.className = 'v75-search-trigger v84-guide-trigger';
      gBtn.title = 'Hướng dẫn sử dụng nhanh & Tải PDF'; gBtn.setAttribute('aria-label', 'Hướng dẫn sử dụng nhanh');
      gBtn.innerHTML = SVG.guide;
      gBtn.onclick = (e) => { e.stopPropagation(); window.NP?.jumpToQuickGuide?.(); };
      right.insertBefore(gBtn, right.querySelector('#v4-theme-trigger') || right.querySelector('.user-pill') || right.firstChild);
    }
    if (!right.querySelector('#v4-theme-trigger')) {
      const trig = document.createElement('button');
      trig.id = 'v4-theme-trigger'; trig.type = 'button'; trig.className = 'v4-theme-trigger v75-palette-noborder'; trig.title = '6 Phong cách Giao diện';
      trig.innerHTML = SVG.palette;
      trig.onclick = (e) => { e.stopPropagation(); openThemePickerOverlay(false); };
      right.insertBefore(trig, right.querySelector('.user-pill') || right.firstChild);
    }
    // V7.5 Pro: Nút Tìm kiếm nổi ảo (góc gần dưới-phải), tự hiện 3 giây khi cuộn/vuốt màn hình!
    if (!document.getElementById('v75-float-search')) {
      const fab = document.createElement('button');
      fab.id = 'v75-float-search'; fab.type = 'button'; fab.className = 'v75-float-search no-print';
      fab.title = 'Tìm kiếm nhanh 360°'; fab.setAttribute('aria-label', 'Tìm kiếm nhanh');
      fab.innerHTML = SVG.search;
      fab.onclick = (e) => { e.stopPropagation(); window.NP?.SpotlightV75?.openSpotlightSearch?.(); };
      document.body.appendChild(fab);
      let fabHideTmr = null;
      const showFab3s = () => {
        if (!window.NP?.state?.session?.token || document.querySelector('.login-page') || document.getElementById('exam-room-paper')) {
          fab.classList.remove('is-visible'); return;
        }
        fab.classList.add('is-visible');
        clearTimeout(fabHideTmr);
        fabHideTmr = setTimeout(() => fab.classList.remove('is-visible'), 3000);
      };
      window.addEventListener('scroll', showFab3s, { passive: true });
      window.addEventListener('touchmove', showFab3s, { passive: true });
    }

    if (topbar.dataset.v45TopbarReady === '1') return;
    topbar.dataset.v45TopbarReady = '1';
    const userTrigger = right.querySelector('.user-pill');
    [...right.querySelectorAll('button')].forEach((b) => {
      if ((userTrigger && userTrigger.contains(b)) || b.id === 'v4-theme-trigger' || b.id === 'v75-search-trigger' || b.id === 'v4-pwa-install-btn') return;
      const t = ((b.textContent || '') + ' ' + (b.title || '') + ' ' + (b.id || '')).toLowerCase();
      if (t.includes('thoát') || t.includes('logout') || t.includes('tài khoản') || t.includes('profile') || t.includes('đổi mật khẩu') || b.id === 'btn-stu-cpw') b.classList.add('v35-hide-mobile');
    });
    if (userTrigger) {
      userTrigger.title = 'Cài đặt & Tài khoản';
      userTrigger.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openSettingsModal(); });
    }
  }

  function enhanceSidebarToggle() {
    const sb = document.getElementById('teacher-sidebar') || document.querySelector('.sidebar');
    if (!sb || sb.querySelector('.v35-sb-toggle-btn')) return;
    const labels = [...sb.querySelectorAll('.nav-section-label')];
    const firstLbl = labels[0] || null;
    labels.slice(1).forEach((el) => el.classList.add('v35-sb-extra-cap'));
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'v35-sb-toggle-btn'; btn.title = 'Thu gọn thanh bên'; btn.innerHTML = SVG.sidebar;
    btn.onclick = () => {
      const bd = document.getElementById('sidebar-backdrop');
      if (window.innerWidth <= 860) { const isOpen = sb.classList.toggle('open'); if (bd) bd.classList.toggle('show', isOpen); return; }
      const collapsed = document.body.classList.toggle('v35-sb-collapsed');
      sb.classList.toggle('collapsed', collapsed);
      try { localStorage.setItem(window.NP?.CONFIG?.SIDEBAR_PREF_KEY || 'np_sidebar_collapsed_v3', collapsed ? '1' : '0'); } catch (e) {}
    };
    if (firstLbl) {
      const cap = firstLbl.textContent.trim();
      firstLbl.classList.add('v35-sb-inline-row');
      firstLbl.innerHTML = `<span class="v35-sb-cap-txt">${cap}</span>`;
      firstLbl.appendChild(btn);
    }
  }

  function enhancePageHeaderBackAndLayouts() {
    const main = document.querySelector('#teacher-main, #student-main, .main-content');
    if (!main) return;
    declutterPageTexts(main);
    main.querySelectorAll('.stats-grid').forEach((g) => g.classList.toggle('v4-stats-3', g.querySelectorAll(':scope > .stat-card').length === 3));
    main.querySelectorAll('.exam-card-grid').forEach((grid) => {
      const hubCards = grid.querySelectorAll(':scope > button[data-hub-go]');
      if (hubCards.length >= 4) {
        grid.classList.add('v4-hub-grid');
        hubCards.forEach((card) => {
          if (card.dataset.v4HubStyled === '1') return;
          card.dataset.v4HubStyled = '1';
          const divs = card.querySelectorAll(':scope > div');
          if (divs[1]) {
            const inner = divs[1].querySelectorAll(':scope > div');
            if (inner[0]) inner[0].classList.add('v4-hub-title');
            if (inner[1]) inner[1].classList.add('v4-hub-desc');
          }
          const arr = card.querySelector(':scope > span');
          if (arr) arr.classList.add('v4-hub-arrow');
        });
      }
    });
    const nativeTopBack = document.getElementById('btn-omr-nav-back') || document.getElementById('btn-back-exam-list');
    if (nativeTopBack) nativeTopBack.style.display = 'none';
    const isHomePage = (window.NP?.state?.session?.role === 'teacher' && window.NP?.state?.teacherTab === 'home') || (window.NP?.state?.session?.role === 'student' && (window.NP?.state?.studentPortalTab || 'home') === 'home');
    const hdr = main.querySelector('.page-header');
    if (hdr && !isHomePage && !hdr.querySelector('.v4-top-back-btn')) {
      let tr = hdr.querySelector('.toolbar-right');
      if (!tr) { tr = document.createElement('div'); tr.className = 'toolbar-right'; hdr.appendChild(tr); }
      const backBtn = document.createElement('button');
      backBtn.type = 'button'; backBtn.className = 'v4-top-back-btn'; backBtn.title = 'Quay về trang trước';
      backBtn.innerHTML = `${SVG.back}<span>Quay về</span>`; backBtn.onclick = goBackSmart;
      tr.appendChild(backBtn);
    }
  }

  function findActiveSaveButton() {
    for (const id of ['btn-save-keys', 'oc-save', 'btn-save-prof', 'btn-save-drive', 'btn-publish-exam', 'btn-save-draft', 'btn-run-shuffle']) {
      const el = document.getElementById(id);
      if (el && !el.disabled && el.offsetParent !== null) return el;
    }
    return null;
  }
  function getActiveScrollTop() {
    let maxTop = Math.max(
      window.scrollY || 0,
      window.pageYOffset || 0,
      document.documentElement ? document.documentElement.scrollTop : 0,
      document.body ? document.body.scrollTop : 0
    );
    document.querySelectorAll('#app, .app-root, .app-layout, .workspace, .main-content, #teacher-main, #student-main').forEach((el) => {
      if (el.scrollTop > maxTop) maxTop = el.scrollTop;
    });
    return maxTop;
  }

  function scrollToTopInstant() {
    try { window.scrollTo(0, 0); } catch (e) {}
    try { if (document.scrollingElement) document.scrollingElement.scrollTop = 0; } catch (e) {}
    try { if (document.documentElement) document.documentElement.scrollTop = 0; } catch (e) {}
    try { if (document.body) document.body.scrollTop = 0; } catch (e) {}
    document.querySelectorAll('#app, .app-root, .app-layout, .workspace, .main-content, #teacher-main, #student-main').forEach((el) => {
      try { if (el.scrollTop > 0) el.scrollTop = 0; } catch (e) {}
    });
  }

  function scrollToTopAll() {
    const startTop = getActiveScrollTop();
    const targets = new Set();
    if (document.scrollingElement) targets.add(document.scrollingElement);
    if (document.documentElement) targets.add(document.documentElement);
    if (document.body) targets.add(document.body);
    document.querySelectorAll('#app, .app-root, .app-layout, .workspace, .main-content, #teacher-main, #student-main').forEach((el) => {
      if (el.scrollTop > 0) targets.add(el);
    });
    // Quét bổ sung mọi container đang cuộn (trừ modal/sidebar)
    const allContainers = document.querySelectorAll('main, section, div');
    for (let i = 0; i < allContainers.length; i++) {
      const el = allContainers[i];
      if (el.scrollTop > 10 && !el.closest('.modal-box, .sidebar, #v45-set-bd')) {
        targets.add(el);
      }
    }

    try { window.scrollTo({ top: 0, left: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
    targets.forEach((el) => {
      try {
        if (typeof el.scrollTo === 'function') el.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
        else el.scrollTop = 0;
      } catch (e) {
        el.scrollTop = 0;
      }
    });

    // Hậu kiểm sau 130ms: nếu trình duyệt bỏ qua smooth scroll (VD: body có overflow-x:hidden), tự cuộn cứng lên 0 ngay
    if (startTop > 10) {
      setTimeout(() => {
        if (getActiveScrollTop() >= startTop - 2) {
          window.scrollTo(0, 0);
          targets.forEach((el) => { try { el.scrollTop = 0; } catch (e) {} });
        }
      }, 130);
    }
  }

  function goHomeSmart() {
    if (window.NP?.state?.session?.role === 'teacher' && typeof window.NP.renderTeacherShell === 'function') {
      window.NP.state.teacherTab = 'home';
      window.NP.state.mobileSidebarOpen = false;
      window.NP.renderTeacherShell();
    }
    scrollToTopAll();
  }

  function showFloatDockNow(forceShow = false) {
    const dock = document.getElementById('v51-float-dock'); if (!dock) return;
    if (document.body.classList.contains('v4-modal-open') || document.body.classList.contains('v35-omr-fullscreen') || document.querySelector('#modal-root .modal-backdrop, .login-page, #exam-room-paper')) {
      dock.classList.remove('is-visible'); return;
    }
    const saveBtn = findActiveSaveButton();
    const curTop = getActiveScrollTop();
    const isHome = (window.NP?.state?.session?.role === 'teacher' && window.NP?.state?.teacherTab === 'home') || (window.NP?.state?.session?.role === 'student' && (window.NP?.state?.studentPortalTab || 'home') === 'home');

    const showTop = curTop > 220;
    const showSave = !!saveBtn;
    const showBack = !isHome;

    if (!forceShow && !showTop && !showSave && curTop < 120) return;
    if (!showTop && !showSave && !showBack) {
      dock.classList.remove('is-visible');
      return;
    }

    const fTop = dock.querySelector('#v51-fd-top');
    const fSave = dock.querySelector('#v51-fd-save');
    const fBack = dock.querySelector('#v51-fd-back');
    if (fTop) fTop.style.display = showTop ? 'inline-flex' : 'none';
    if (fSave) fSave.style.display = showSave ? 'inline-flex' : 'none';
    if (fBack) fBack.style.display = showBack ? 'inline-flex' : 'none';

    dock.classList.add('is-visible');
    scheduleHideDock();
  }

  function ensureThumbDock() {
    let dock = document.getElementById('v51-float-dock'); if (dock) return dock;
    dock = document.createElement('div');
    dock.id = 'v51-float-dock';
    dock.className = 'v51-float-dock no-print';
    // V5.7 Pro: Bỏ nút ảo "Trang chủ" (đã có cố định trên Bottom Dock & Sidebar), chỉ giữ 3 nút thiết yếu không trùng lặp!
    dock.innerHTML = `
      <button type="button" class="v51-fd-btn" id="v51-fd-top" style="display:none;" title="Lên đầu trang" aria-label="Lên đầu trang">${SVG.arrowUp}</button>
      <button type="button" class="v51-fd-btn" id="v51-fd-back" style="display:none;" title="Quay lại trang trước" aria-label="Quay lại">${SVG.back}</button>
      <button type="button" class="v51-fd-btn is-save" id="v51-fd-save" style="display:none;" title="Lưu thay đổi" aria-label="Lưu">${SVG.save}</button>`;
    document.body.appendChild(dock);

    dock.querySelector('#v51-fd-top').addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      scrollToTopAll();
      scheduleHideDock();
    });
    dock.querySelector('#v51-fd-save').addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      const t = findActiveSaveButton();
      if (t) t.click();
      scheduleHideDock();
    });
    dock.querySelector('#v51-fd-back').addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      dock.classList.remove('is-visible');
      goBackSmart();
    });

    dock.addEventListener('mouseenter', () => { dockHovering = true; clearTimeout(dockHideTimer); });
    dock.addEventListener('mouseleave', () => { dockHovering = false; scheduleHideDock(); });
    dock.addEventListener('touchstart', () => { dockHovering = true; clearTimeout(dockHideTimer); }, { passive: true });
    dock.addEventListener('touchend', () => { dockHovering = false; scheduleHideDock(); }, { passive: true });

    let lastTrig = 0;
    const triggerDock = (e) => {
      const now = Date.now(); if (now - lastTrig < 120) return; lastTrig = now;
      if (e?.target?.closest?.('.modal-box, .sidebar, .v45-bottom-dock, #v51-float-dock')) return;
      showFloatDockNow(false);
      showFloatMenuOnSwipe();
    };
    document.addEventListener('scroll', triggerDock, { passive: true, capture: true });
    window.addEventListener('scroll', triggerDock, { passive: true });
    window.addEventListener('wheel', triggerDock, { passive: true });
    window.addEventListener('touchmove', triggerDock, { passive: true });
    window.addEventListener('np:dirty-changed', (ev) => { if (ev?.detail?.dirty) showFloatDockNow(true); });
    return dock;
  }

  function scheduleHideDock() {
    clearTimeout(dockHideTimer);
    dockHideTimer = setTimeout(() => {
      if (!dockHovering) {
        const d = document.getElementById('v51-float-dock');
        if (d) d.classList.remove('is-visible');
      }
    }, 3000);
  }

  function optimizeMobileLogin() {
    const btns = [...document.querySelectorAll('#app button')];
    const stu = btns.find((b) => (b.textContent || '').trim().includes('Học sinh'));
    const tch = btns.find((b) => (b.textContent || '').trim().includes('Giáo viên'));
    const reg = btns.find((b) => (b.textContent || '').trim().includes('Đăng ký GV'));
    if (stu && tch && reg && stu.parentElement === tch.parentElement) stu.parentElement.classList.add('v35-role-tabs-1row');
    document.querySelectorAll('#app h1, #app h2').forEach((h) => {
      if ((h.textContent || '').includes('Khảo thí Thông minh')) { h.classList.add('v35-hide-hero-title'); if (h.parentElement) h.parentElement.classList.add('v35-auth-banner'); }
    });
  }

  function printHtmlClean(bodyHtml, docTitle = 'Tài liệu in', extraCss = '') {
    const old = document.getElementById('v35-print-iframe');
    if (old) old.remove();
    const iframe = document.createElement('iframe');
    iframe.id = 'v35-print-iframe';
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    document.body.appendChild(iframe);
    const katexLinks = [...document.querySelectorAll('link[rel="stylesheet"]')].filter((l) => /katex/i.test(l.href || '')).map((l) => `<link rel="stylesheet" href="${l.href}" />`).join('\n');
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8" /><title>${docTitle}</title>${katexLinks}<style>@page{size:A4 portrait;margin:14mm 15mm;}*{box-sizing:border-box;}body{font-family:"Times New Roman",Times,serif;font-size:12.5pt;line-height:1.45;color:#000;background:#fff;margin:0;padding:0;}img{max-width:100%;height:auto;}table{border-collapse:collapse;width:100%;}${extraCss}</style></head><body>${bodyHtml}</body></html>`);
    doc.close();
    const cleanup = () => { try { iframe.remove(); } catch (e) {} };
    const doPrint = () => {
      try { if (window.renderMathInElement) window.renderMathInElement(doc.body, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }, { left: '\\(', right: '\\)', display: false }, { left: '\\[', right: '\\]', display: true }], throwOnError: false }); } catch (e) {}
      setTimeout(() => { try { iframe.contentWindow.addEventListener('afterprint', cleanup, { once: true }); iframe.contentWindow.focus(); iframe.contentWindow.print(); } catch (e) {} setTimeout(cleanup, 15000); }, 320);
    };
    if (doc.readyState === 'complete') doPrint(); else iframe.onload = doPrint;
  }

  function ensureInlineCopyright() {
    const main = document.querySelector('#teacher-main, #student-main');
    if (!main || document.querySelector('#exam-room-paper')) return;
    let ft = main.querySelector('#v47-inline-copyright');
    if (!ft) {
      ft = document.createElement('div');
      ft.id = 'v47-inline-copyright';
      ft.className = 'v47-inline-copyright v57-cp-footer no-print';
      const c = window.NP?.CONFIG?.COPYRIGHT || { owner: 'Đặng Ngọc Phú', year: '2026' };
      const ver = window.NP?.CONFIG?.APP_VERSION || 'V8.6.3';
      const ownerEsc = window.NP ? window.NP.esc(c.owner) : c.owner;
      const br = window.NP?.DataSaas?.state?.branding || null;
      const schoolLine = br?.school_name || window.NP?.Ecosystem?.state?.settings?.school_name || 'Trường THPT Chu Văn An A';
      const addrLine = br?.school_address || 'P. Chơn Thành, TP. Đồng Nai';
      ft.innerHTML = `
        <div class="v57-cp-l1">${window.NP ? window.NP.esc(br?.brand_title || 'Ngọc Phú Physics Pro') : 'Ngọc Phú Physics Pro'} ${window.NP ? window.NP.esc(ver) : ver} • <span class="v57-cp-nowrap">${window.NP ? window.NP.esc(schoolLine) : schoolLine}${addrLine ? `, ${window.NP ? window.NP.esc(addrLine) : addrLine}` : ''}</span></div>
        <div class="v57-cp-l2"><span class="v57-cp-owner">© 2026–2027 <strong>${ownerEsc}</strong></span><span class="v57-cp-sep">•</span><a href="tel:0979545416" style="color:inherit; text-decoration:none; font-weight:800;">ĐT/Zalo: 0979.545.416</a><span class="v57-cp-sep">•</span><span>Bảo lưu mọi quyền</span></div>`;
      ft.onclick = () => window.NP?.openCopyrightModal?.();
      main.appendChild(ft);
    }
  }

  function applyAll() {
    recordCurrentTab();
    enhanceSidebarToggle();
    enhanceTopbar();
    ensureQuickStrip();
    enhancePageHeaderBackAndLayouts();
    ensureBottomDock();
    renderUpdateIndicators();
    ensureInlineCopyright();
    optimizeMobileLogin();
    ensureThumbDock();
    maybeShowFirstTimeThemePicker();
  }

  let rafApplyId = 0;
  function scheduleApply() { if (rafApplyId) clearTimeout(rafApplyId); rafApplyId = setTimeout(() => { rafApplyId = 0; applyAll(); }, 75); }

  function boot() {
    applyTheme(getActiveTheme());
    try { const key = window.NP?.CONFIG?.SIDEBAR_PREF_KEY || 'np_sidebar_collapsed_v3'; if (window.innerWidth > 860 && localStorage.getItem(key) === '1') document.body.classList.add('v35-sb-collapsed'); } catch (e) {}
    if (window.NP) {
      window.NP.setTheme = applyTheme;
      window.NP.printCleanHtml = printHtmlClean;
      window.NP.goBackSmart = goBackSmart;
      window.NP.openSettingsModal = openSettingsModal;
      window.NP.openThemePicker = () => openThemePickerOverlay(false);
      window.NP.checkForAppUpdate = checkForAppUpdate;
      window.NP.applyAppUpdateNow = applyAppUpdateNow;
      attachRpcLoaderHooks();
    }
    applyAll();

    window.addEventListener('online', () => { ensureQuickStrip(); checkForAppUpdate(false); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForAppUpdate(false); });
    window.addEventListener('focus', () => checkForAppUpdate(false));
    setTimeout(() => checkForAppUpdate(true), 2500);
    setInterval(() => checkForAppUpdate(false), 15 * 60 * 1000);
    window.addEventListener('offline', ensureQuickStrip);
    window.addEventListener('np:omr-offline-changed', ensureQuickStrip);
    window.addEventListener('np:admin-pending-updated', ensureQuickStrip);

    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        const t = m.target;
        if (t?.closest?.('#v4-thumb-dock, #v51-float-dock, #v45-bottom-dock, #v46-quick-strip, #v47-inline-copyright, #v48-upd-banner, #v50-global-loader, #v45-set-backdrop, #v45-theme-overlay, #v35-print-iframe, #global-copyright-footer, .toast-container, #modal-root, #v75-spot-bd, .v80-ac-menu, .v80-ms-drop, #v80-ca-popover, #v83-exam-ai-studio')) return;
      }
      scheduleApply();
    });
    obs.observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
  }

  window.NP_V35 = { __loaded: true, version: 'V8.6.3', applyAll, scrollToTopInstant, goBackSmart, openSettingsModal, openThemePickerOverlay, printHtmlClean, syncThemeUi: applyTheme, syncCustomDockHtml() {} };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // =====================================================================
  // V8.6 PRO: NATIVE PHONE BACK + LANDSCAPE VIRTUAL DOCK (4s) + SMART SCROLL-HIDE + LEFT GRIP (2.5s)
  // =====================================================================
  if (!window.__NP_V86_SMART_NAV__) {
    window.__NP_V86_SMART_NAV__ = true;
    let landDockTimer = null, leftGripTimer = null, lastScrollY = 0;

    // 1. Nối nút Back vật lý / Vuốt mép quay lại của Android & iOS vào goBackSmart()
    window.addEventListener('popstate', () => {
      if (document.querySelector('#exam-room-paper')) return;
      goBackSmart();
    });

    const isLandscapeCompact = () => window.matchMedia && window.matchMedia('(orientation: landscape) and (max-height: 520px)').matches;

    function ensureLandscapeVirtualToggle() {
      let btn = document.getElementById('v86-land-dock-toggle');
      const bDock = document.getElementById('v45-bottom-dock');
      if (!bDock) { if (btn) btn.remove(); return; }
      if (!btn) {
        btn = document.createElement('button');
        btn.id = 'v86-land-dock-toggle';
        btn.type = 'button';
        btn.className = 'v86-land-dock-toggle no-print';
        btn.title = 'Mở thanh điều hướng nhanh (tự ẩn sau 4 giây)';
        btn.setAttribute('aria-label', 'Mở thanh điều hướng');
        btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="6" cy="12" r="1.5" fill="currentColor"/><circle cx="18" cy="12" r="1.5" fill="currentColor"/></svg>`;
        btn.onclick = (e) => {
          e.stopPropagation();
          const d = document.getElementById('v45-bottom-dock');
          if (!d) return;
          const willOpen = !d.classList.contains('v86-land-open');
          d.classList.toggle('v86-land-open', willOpen);
          btn.classList.toggle('is-open', willOpen);
          clearTimeout(landDockTimer);
          if (willOpen) {
            landDockTimer = setTimeout(() => {
              d.classList.remove('v86-land-open');
              btn.classList.remove('is-open');
            }, 4000);
          }
        };
        document.body.appendChild(btn);
      }
      // Reset 4s timer whenever user touches/clicks inside landscape bottom dock
      if (!bDock.__v86LandBound) {
        bDock.__v86LandBound = true;
        ['touchstart', 'click'].forEach((evName) => {
          bDock.addEventListener(evName, () => {
            if (!isLandscapeCompact()) return;
            clearTimeout(landDockTimer);
            landDockTimer = setTimeout(() => {
              bDock.classList.remove('v86-land-open');
              const t = document.getElementById('v86-land-dock-toggle');
              if (t) t.classList.remove('is-open');
            }, 4000);
          }, { passive: true });
        });
      }
    }

    // 2. Smart Scroll Listener: Portrait Scroll-Hide Dock + Left-Edge Grip 2.5s reveal
    const onSmartScroll = () => {
      ensureLandscapeVirtualToggle();
      const curY = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
      const dy = curY - lastScrollY;
      lastScrollY = curY;

      // Hiện đồng thời 2 vạch nắm mở Menu dọc (cạnh trái & cạnh phải) trong 2.8s khi vuốt nhẹ lên/xuống
      const leftH = document.getElementById('v80-edge-left');
      const rightH = document.getElementById('v80-edge-right');
      if (Math.abs(dy) >= 6 && !document.body.classList.contains('v4-modal-open') && !document.body.classList.contains('v35-omr-fullscreen')) {
        if (leftH) leftH.classList.add('is-revealed');
        if (rightH) rightH.classList.add('is-revealed');
        clearTimeout(leftGripTimer);
        leftGripTimer = setTimeout(() => {
          if (leftH) leftH.classList.remove('is-revealed');
          if (rightH) rightH.classList.remove('is-revealed');
        }, 2800);
      }

      // Portrait Smart Scroll-Hide cho Bottom Dock (cuộn xuống sâu -> ẩn mượt, nhích lên -> hiện lại ngay!)
      const bDock = document.getElementById('v45-bottom-dock');
      if (bDock && !isLandscapeCompact()) {
        if (curY < 90 || dy < -10) bDock.classList.remove('v86-scroll-hide');
        else if (dy > 14 && curY > 180) bDock.classList.add('v86-scroll-hide');
      }
    };

    window.addEventListener('scroll', onSmartScroll, { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(ensureLandscapeVirtualToggle, 150));
    window.addEventListener('resize', () => setTimeout(ensureLandscapeVirtualToggle, 150));
    setTimeout(ensureLandscapeVirtualToggle, 900);
  }

})();
