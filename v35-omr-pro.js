// =====================================================================
// THẦY PHÚ VẬT LÝ — v35-omr-pro.js (GIAI ĐOẠN 5.1)
// Giao diện Chấm bài Camera Pro (Chuẩn CV 1239 & Mobile App UX):
// 1. Tách riêng tab "Cấu hình Camera" ngang hàng các danh mục kỳ chấm
// 2. Trang "Chấm bài Camera": 3 hàng thẻ tác vụ Vector SVG (Quét toàn màn
//    hình liên tục / Chụp bằng Camera gốc / Chấm hàng loạt từ thư viện)
// 3. Quét toàn màn hình 100dvh: canh 4 góc A4 CV 1239, quét liên tục,
//    bíp/rung, thanh trạng thái nổi, tự quét đè cập nhật phiếu trùng
// 4. Thanh Bottom Pill Bar đối xứng với nút Quét tròn nổi chính giữa
// 5. Hộp thoại Cấu hình kỳ chấm phân cấp đúng thứ tự Phần I -> II -> III
//    thụt lề gọn gàng + tự tính tổng điểm 10,00 đ
// 6. Tự nhận diện học sinh từ 8 số cuối mã vnEdu & Xuất PDF gộp cả lớp
// =====================================================================

(function () {
  if (window.NP_V35_OMR_PRO && window.NP_V35_OMR_PRO.__loaded) return;

  const CFG_STORAGE_KEY = 'np_v35_omr_cam_cfg_v1';
  const LOCAL_SCANS_PREFIX = 'np_v35_omr_scans_';

  const DEFAULT_CAM_CFG = {
    beep: true,
    vibrate: true,
    autoContinuous: true,
    delayMs: 1500,
    duplicateMode: 'overwrite', // 'overwrite' | 'ask'
    sensitivity: 'normal',      // 'light' | 'normal' | 'strict'
    autoMatchSbd8: true,
    autoFlashLowLight: false
  };

  function loadCamCfg() {
    try {
      const raw = localStorage.getItem(CFG_STORAGE_KEY);
      return Object.assign({}, DEFAULT_CAM_CFG, raw ? JSON.parse(raw) : {});
    } catch (e) {
      return Object.assign({}, DEFAULT_CAM_CFG);
    }
  }

  function saveCamCfg(cfg) {
    try { localStorage.setItem(CFG_STORAGE_KEY, JSON.stringify(cfg)); } catch (e) {}
  }

  // Bộ biểu tượng Vector SVG đồng nhất nét (stroke-width: 1.9)
  const ICO = {
    scan: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/><path d="M7 12h1"/><path d="M16 12h1"/></svg>`,
    camera: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
    gallery: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>`,
    home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
    list: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    exportIco: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    flash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    arrowRight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`,
    volume: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
    pdf: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/></svg>`
  };

  // Trạng thái đồng bộ thụ động từ module-omr.js & Supabase RPC
  const STATE = {
    camCfg: loadCamCfg(),
    sessions: [],
    currentSession: null,
    scans: [],
    students: [],
    saveRpcName: null,
    saveRpcTemplateParams: null,
    listRpcName: null,
    showingCamCfgTab: false,
    batchBusy: false,
    fsOpen: false,
    fsStream: null,
    fsTimer: null,
    fsTorchOn: false,
    fsCooldownUntil: 0,
    fsProcessing: false,
    fsStabilizer: null,
    fsQuickCfgOpen: false,
    lastStatusText: '',
    lastStatusKind: 'ok'
  };

  // ===================================================================
  // 1. NẠP CSS CHUYÊN BIỆT CHO GIAO DIỆN OMR PRO & BOTTOM PILL BAR
  // ===================================================================
  function injectStyles() {
    if (document.getElementById('v35-omr-pro-css')) return;
    const st = document.createElement('style');
    st.id = 'v35-omr-pro-css';
    st.textContent = `
      /* ---------- A. HỘP THOẠI CẤU HÌNH KỲ CHẤM PHÂN CẤP PHẦN I -> II -> III ---------- */
      .v35-hier-wrap {
        display: flex;
        flex-direction: column;
        gap: 10px;
        margin-top: 8px;
      }
      .v35-hier-card {
        border: 1px solid var(--border, #d8eaf0);
        border-left: 4px solid var(--primary, #07A4B5);
        border-radius: 12px;
        background: var(--bg-main, #f7fbfd);
        padding: 10px 12px;
      }
      .v35-hier-card.p2 { border-left-color: #7c3aed; }
      .v35-hier-card.p3 { border-left-color: #d97706; }
      .v35-hier-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 8px;
      }
      .v35-hier-title {
        font-size: 13px;
        font-weight: 800;
        color: var(--text-main, #18223A);
      }
      .v35-hier-pts {
        font-size: 11.5px;
        font-weight: 800;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(7, 164, 181, 0.12);
        color: var(--primary-hover, #057a88);
        white-space: nowrap;
      }
      .v35-hier-children {
        padding-left: 14px;
        border-left: 2px dashed rgba(100, 116, 139, 0.25);
        margin-left: 4px;
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px 10px;
      }
      .v35-hier-children.cols-4 {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
      @media (max-width: 520px) {
        .v35-hier-children.cols-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      .v35-hier-field {
        display: flex;
        flex-direction: column;
        gap: 3px;
        margin: 0 !important;
      }
      .v35-hier-field label {
        font-size: 11.5px !important;
        font-weight: 700 !important;
        color: var(--text-sub, #475569) !important;
        margin: 0 !important;
      }
      .v35-hier-field input {
        height: 36px !important;
        padding: 6px 10px !important;
        font-size: 13.5px !important;
        font-weight: 700 !important;
      }
      .v35-hier-summary {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        padding: 9px 12px;
        border-radius: 10px;
        background: #eef8fa;
        border: 1px solid rgba(7, 164, 181, 0.28);
        font-size: 12.5px;
        font-weight: 700;
        color: #0f172a;
      }

      /* ---------- B. TRANG CHẤM BÀI CAMERA: 3 HÀNG THẺ TÁC VỤ SVG ---------- */
      .v35-omr-hub {
        display: flex;
        flex-direction: column;
        gap: 11px;
        margin-bottom: 84px;
      }
      .v35-omr-status-strip {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        padding: 10px 14px;
        border-radius: 14px;
        background: var(--surface, #ffffff);
        border: 1px solid var(--border, #dcebf0);
        font-size: 12.5px;
      }
      .v35-omr-action-card {
        display: flex;
        align-items: center;
        gap: 14px;
        width: 100%;
        padding: 15px 16px;
        border-radius: 18px;
        border: 1.5px solid var(--border, #d8eaf0);
        background: var(--surface, #ffffff);
        box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
        cursor: pointer;
        text-align: left;
        transition: transform 0.16s ease, border-color 0.18s ease, box-shadow 0.18s ease;
      }
      .v35-omr-action-card:hover {
        transform: translateY(-2px);
        border-color: var(--primary, #07A4B5);
        box-shadow: 0 10px 26px rgba(7, 164, 181, 0.14);
      }
      .v35-omr-action-card.is-hero {
        border-color: rgba(7, 164, 181, 0.55);
        background: linear-gradient(135deg, #ffffff 0%, #f0fafc 100%);
      }
      .v35-omr-card-ico {
        width: 50px;
        height: 50px;
        border-radius: 15px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        color: #ffffff;
        flex-shrink: 0;
        box-shadow: 0 6px 16px rgba(7, 164, 181, 0.25);
      }
      .v35-omr-card-ico.c1 { background: linear-gradient(135deg, #07A4B5, #0284c7); }
      .v35-omr-card-ico.c2 { background: linear-gradient(135deg, #7c3aed, #a855f7); box-shadow: 0 6px 16px rgba(124, 58, 237, 0.25); }
      .v35-omr-card-ico.c3 { background: linear-gradient(135deg, #059669, #10b981); box-shadow: 0 6px 16px rgba(5, 150, 105, 0.25); }
      .v35-omr-card-ico svg { width: 25px; height: 25px; }
      .v35-omr-card-body { flex: 1; min-width: 0; }
      .v35-omr-card-title {
        font-size: 15.5px;
        font-weight: 800;
        color: var(--text-main, #18223A);
        margin-bottom: 3px;
      }
      .v35-omr-card-sub {
        font-size: 12.5px;
        color: var(--text-sub, #5b6b80);
        line-height: 1.4;
      }
      .v35-omr-card-arr {
        width: 22px;
        height: 22px;
        color: var(--primary, #07A4B5);
        flex-shrink: 0;
      }

      /* Khung tiến trình chấm hàng loạt & kết quả vừa chấm */
      .v35-batch-box {
        padding: 14px 16px;
        border-radius: 16px;
        background: var(--surface, #ffffff);
        border: 1.5px solid var(--border, #dcebf0);
      }
      .v35-prog-track {
        height: 10px;
        border-radius: 999px;
        background: #e2e8f0;
        overflow: hidden;
        margin: 8px 0;
      }
      .v35-prog-fill {
        height: 100%;
        background: linear-gradient(90deg, #07A4B5, #0ea5e9);
        transition: width 0.2s ease;
      }
      .v35-recent-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 9px 12px;
        border-radius: 12px;
        border: 1px solid var(--border, #e2e8f0);
        background: var(--bg-main, #f8fafc);
        margin-top: 8px;
        font-size: 13px;
      }

      /* ---------- C. THANH ĐIỀU HƯỚNG CHÂN TRANG ĐỐI XỨNG (BOTTOM PILL BAR) ---------- */
      .v35-omr-bottom-bar {
        position: fixed;
        left: 50%;
        bottom: 12px;
        transform: translateX(-50%);
        width: min(560px, calc(100vw - 18px));
        height: 62px;
        border-radius: 999px;
        background: linear-gradient(135deg, #1b1747 0%, #261b5e 100%);
        box-shadow: 0 14px 36px rgba(23, 18, 66, 0.42);
        display: grid;
        grid-template-columns: 1fr 1fr 74px 1fr 1fr;
        align-items: center;
        padding: 0 10px;
        z-index: 940;
        box-sizing: border-box;
      }
      .v35-obb-btn {
        border: none;
        background: transparent;
        color: rgba(255, 255, 255, 0.78);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 3px;
        cursor: pointer;
        padding: 4px 2px;
        font-size: 10.8px;
        font-weight: 700;
        position: relative;
        transition: color 0.16s ease, transform 0.16s ease;
      }
      .v35-obb-btn:hover, .v35-obb-btn.is-active {
        color: #ffffff;
      }
      .v35-obb-btn svg { width: 20px; height: 20px; }
      .v35-obb-badge {
        position: absolute;
        top: 0;
        right: 12%;
        min-width: 17px;
        height: 17px;
        padding: 0 4px;
        border-radius: 999px;
        background: #ef4444;
        color: #ffffff;
        font-size: 10px;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .v35-obb-center-wrap {
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .v35-obb-scan-fab {
        width: 62px;
        height: 62px;
        border-radius: 50%;
        border: 4px solid #ffffff;
        background: linear-gradient(135deg, #07A4B5 0%, #6366f1 55%, #ec4899 100%);
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transform: translateY(-14px);
        box-shadow: 0 10px 26px rgba(99, 102, 241, 0.48);
        transition: transform 0.16s ease, box-shadow 0.16s ease;
      }
      .v35-obb-scan-fab:hover { transform: translateY(-16px) scale(1.04); }
      .v35-obb-scan-fab:active { transform: translateY(-13px) scale(0.96); }
      .v35-obb-scan-fab svg { width: 28px; height: 28px; }

      /* ---------- D. MÀN HÌNH QUÉT PHIẾU TOÀN MÀN HÌNH 100DVH ---------- */
      .v35-fs-overlay {
        position: fixed;
        inset: 0;
        z-index: 1200;
        background: #050814;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        user-select: none;
        -webkit-user-select: none;
      }
      .v35-fs-video {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
        background: #000;
      }
      .v35-fs-top-hud {
        position: relative;
        z-index: 10;
        padding: max(12px, env(safe-area-inset-top)) 14px 10px;
        background: linear-gradient(180deg, rgba(5, 8, 20, 0.88) 0%, rgba(5, 8, 20, 0) 100%);
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .v35-fs-top-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        color: #ffffff;
      }
      .v35-fs-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 11px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.78);
        border: 1px solid rgba(255, 255, 255, 0.22);
        color: #ffffff;
        font-size: 12px;
        font-weight: 800;
      }
      .v35-fs-pill.ready { background: rgba(22, 163, 74, 0.9); border-color: #86efac; }
      .v35-fs-toast {
        padding: 10px 14px;
        border-radius: 14px;
        background: rgba(16, 185, 129, 0.94);
        color: #ffffff;
        font-size: 13.5px;
        font-weight: 800;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
        display: none;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .v35-fs-toast.show { display: flex; }
      .v35-fs-toast.warn { background: rgba(217, 119, 6, 0.95); }
      .v35-fs-toast.update { background: rgba(37, 99, 235, 0.95); }

      /* Khung canh 4 góc tỷ lệ chuẩn A4 (1 : 1.414) */
      .v35-fs-stage {
        position: relative;
        z-index: 5;
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 6px 14px 86px;
        pointer-events: none;
      }
      .v35-fs-guide {
        position: relative;
        height: min(74vh, calc(92vw * 1.414));
        width: min(92vw, calc(74vh / 1.414));
        border: 1.5px dashed rgba(255, 255, 255, 0.45);
        border-radius: 10px;
        box-shadow: 0 0 0 2000px rgba(3, 7, 18, 0.42);
      }
      .v35-fs-corner {
        position: absolute;
        width: 24%;
        height: 17%;
        border: 3px solid rgba(248, 250, 252, 0.85);
        border-radius: 10px;
        transition: border-color 0.15s ease, background 0.15s ease;
      }
      .v35-fs-corner.tl { top: 2%; left: 2%; }
      .v35-fs-corner.tr { top: 2%; right: 2%; }
      .v35-fs-corner.bl { bottom: 2%; left: 2%; }
      .v35-fs-corner.br { bottom: 2%; right: 2%; }
      .v35-fs-corner.hit {
        border-color: #22c55e;
        background: rgba(34, 197, 94, 0.18);
        box-shadow: 0 0 14px rgba(34, 197, 94, 0.55);
      }
      .v35-fs-laser {
        position: absolute;
        left: 6%;
        right: 6%;
        height: 2px;
        background: linear-gradient(90deg, transparent, #22d3ee, transparent);
        box-shadow: 0 0 10px #22d3ee;
        animation: v35LaserScan 2.2s ease-in-out infinite;
      }
      @keyframes v35LaserScan {
        0%, 100% { top: 8%; opacity: 0.4; }
        50% { top: 90%; opacity: 0.95; }
      }

      /* Bảng Cài đặt nhanh nổi trên nền Camera */
      .v35-fs-quick-sheet {
        position: absolute;
        left: 50%;
        bottom: 88px;
        transform: translateX(-50%);
        width: min(440px, calc(100vw - 24px));
        background: rgba(15, 23, 42, 0.95);
        backdrop-filter: blur(14px);
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: 18px;
        padding: 14px 16px;
        color: #f8fafc;
        z-index: 30;
        display: none;
        flex-direction: column;
        gap: 10px;
      }
      .v35-fs-quick-sheet.open { display: flex; }
      .v35-fs-qrow {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        font-size: 13px;
        font-weight: 600;
      }
      .v35-fs-qrow select {
        background: #1e293b;
        color: #fff;
        border: 1px solid #475569;
        border-radius: 8px;
        padding: 5px 8px;
        font-size: 12.5px;
      }

      /* Trang Cấu hình Camera chuyên sâu */
      .v35-cam-cfg-card {
        background: var(--surface, #ffffff);
        border: 1px solid var(--border, #dcebf0);
        border-radius: 16px;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        margin-bottom: 84px;
      }
      .v35-cfg-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 12px;
        border-radius: 12px;
        background: var(--bg-main, #f8fafc);
        border: 1px solid var(--border, #e2e8f0);
      }
      .v35-cfg-row strong { display: block; font-size: 13.5px; color: var(--text-main, #18223A); }
      .v35-cfg-row small { display: block; font-size: 12px; color: var(--text-sub, #64748b); margin-top: 2px; }
    `;
    document.head.appendChild(st);
  }

  // ===================================================================
  // 2. BẮT THỤ ĐỘNG DỮ LIỆU KỲ CHẤM, ĐÁP ÁN, BÀI ĐÃ CHẤM & HỌC SINH TỪ NP.RPC
  // ===================================================================
  function localScansKey(sessionId) {
    return LOCAL_SCANS_PREFIX + String(sessionId || 'default');
  }

  function loadLocalScans(sessionId) {
    try {
      const raw = localStorage.getItem(localScansKey(sessionId));
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }

  function saveLocalScans(sessionId, list) {
    try {
      // Giữ bản tóm tắt nhẹ trong localStorage (ảnh đã lưu trong IndexedDB ImageVault)
      const light = (list || []).map((x) => {
        const copy = Object.assign({}, x);
        delete copy.sheetDataUrl;
        delete copy.nameCropDataUrl;
        return copy;
      });
      localStorage.setItem(localScansKey(sessionId), JSON.stringify(light));
    } catch (e) {}
  }

  function mergeScansList(remoteList, localList) {
    const map = new Map();
    const keyOf = (item) => {
      if (!item) return Math.random().toString(36);
      if (item.student_id) return 'stu_' + item.student_id;
      if (item.sbd && String(item.sbd).replace(/\D/g, '').length >= 4) return 'sbd_' + String(item.sbd).replace(/\D/g, '');
      return 'id_' + (item.id || item.local_id || Math.random().toString(36));
    };
    (remoteList || []).forEach((it) => map.set(keyOf(it), it));
    (localList || []).forEach((it) => {
      const k = keyOf(it);
      if (!map.has(k)) map.set(k, it);
    });
    return [...map.values()].sort((a, b) => (b.scanned_at_ts || 0) - (a.scanned_at_ts || 0));
  }

  function hookRpcForOmrState() {
    if (!window.NP || typeof window.NP.rpc !== 'function' || window.NP.rpc.__v35OmrHooked) return;
    const origRpc = window.NP.rpc;

    const wrapped = async function (fnName, params) {
      const res = await origRpc.apply(this, arguments);
      try {
        const low = String(fnName || '').toLowerCase();

        // Ghi nhận danh sách học sinh toàn trường để khớp SBD 8 số cuối mã vnEdu
        if (low.includes('list_classes_and_students') && res && Array.isArray(res.students)) {
          STATE.students = res.students;
        }

        // Bắt dữ liệu kỳ chấm OMR & bài đã chấm từ module-omr.js
        if (low.includes('omr')) {
          if (res && Array.isArray(res.sessions)) {
            STATE.sessions = res.sessions;
            STATE.listRpcName = fnName;
          }
          if (res && res.session) {
            STATE.currentSession = res.session;
          }
          if (res && Array.isArray(res.scans || res.results || res.items)) {
            const rList = res.scans || res.results || res.items;
            const sid = STATE.currentSession?.id || params?.p_session_id || 'default';
            STATE.scans = mergeScansList(rList, loadLocalScans(sid));
          }
          if (low.includes('save_scan') || low.includes('upsert_scan') || low.includes('save_result')) {
            STATE.saveRpcName = fnName;
            if (params) STATE.saveRpcTemplateParams = Object.keys(params);
          }
        }
      } catch (e) {}
      return res;
    };

    wrapped.__v35OmrHooked = true;
    window.NP.rpc = wrapped;
  }

  async function ensureStudentsLoaded() {
    if (STATE.students && STATE.students.length) return STATE.students;
    if (window.NP?.state?.students && window.NP.state.students.length) {
      STATE.students = window.NP.state.students;
      return STATE.students;
    }
    try {
      if (window.NP?.rpc && window.NP?.state?.session?.token) {
        const res = await window.NP.rpc('rpc_teacher_list_classes_and_students', {
          p_token: window.NP.state.session.token,
          p_class_id: null,
          p_include_archived: false
        });
        if (res && Array.isArray(res.students)) STATE.students = res.students;
      }
    } catch (e) {}
    return STATE.students || [];
  }

  function getActiveSessionInfo() {
    if (STATE.currentSession) return STATE.currentSession;
    // Dự phòng nếu chưa chọn hoặc module-omr giữ trong biến nội bộ
    return {
      id: 'active_session',
      title: document.querySelector('.page-title')?.textContent?.trim() || 'Kỳ chấm phiếu CV 1239',
      structure: { p1_count: 12, p1_pts: 0.25, p2_count: 2, p2_scale: [0.1, 0.25, 0.5, 1.0], p3_count: 4, p3_pts: 0.5 },
      answer_keys: {}
    };
  }

  // ===================================================================
  // 3. TÁI CẤU TRÚC HỘP THOẠI "TẠO KỲ CHẤM PHIẾU MỚI" (PHẦN I -> II -> III)
  // ===================================================================
  function findFormGroupByLabel(modalBody, regex) {
    const groups = [...modalBody.querySelectorAll('.form-group, div')];
    for (const g of groups) {
      if (g.closest('.v35-hier-wrap')) continue;
      const lb = g.querySelector(':scope > label');
      const inp = g.querySelector(':scope > input, :scope > select');
      if (lb && inp && regex.test((lb.textContent || '').trim())) {
        return { group: g, label: lb, input: inp };
      }
    }
    return null;
  }

  function restructureOmrSessionModal() {
    const modal = document.querySelector('#modal-root .modal, .modal');
    if (!modal || modal.dataset.v35OmrModalDone === '1') return;

    const titleTxt = (modal.querySelector('.modal-title, h2, h3')?.textContent || '').toLowerCase();
    if (!titleTxt.includes('kỳ chấm') && !titleTxt.includes('cv 1239') && !titleTxt.includes('omr')) return;

    const body = modal.querySelector('.modal-body');
    if (!body) return;

    const fP1Cnt = findFormGroupByLabel(body, /^P1\s*[:.\-]?\s*Số\s*câu/i);
    const fP1Pts = findFormGroupByLabel(body, /^P1\s*[:.\-]?\s*Điểm/i);
    const fP2Cnt = findFormGroupByLabel(body, /^P2\s*[:.\-]?\s*Số\s*câu/i);
    const fP2S1  = findFormGroupByLabel(body, /^P2\s*[:.\-]?\s*Đúng\s*1/i);
    const fP2S2  = findFormGroupByLabel(body, /^P2\s*[:.\-]?\s*Đúng\s*2/i);
    const fP2S3  = findFormGroupByLabel(body, /^P2\s*[:.\-]?\s*Đúng\s*3/i);
    const fP2S4  = findFormGroupByLabel(body, /^P2\s*[:.\-]?\s*Đúng\s*4/i);
    const fP3Cnt = findFormGroupByLabel(body, /^P3\s*[:.\-]?\s*Số\s*câu/i);
    const fP3Pts = findFormGroupByLabel(body, /^P3\s*[:.\-]?\s*Điểm/i);

    if (!fP1Cnt || !fP2Cnt) return;
    modal.dataset.v35OmrModalDone = '1';

    const wrap = document.createElement('div');
    wrap.className = 'v35-hier-wrap';
    wrap.innerHTML = `
      <div class="v35-hier-card p1">
        <div class="v35-hier-head">
          <span class="v35-hier-title">PHẦN I. Trắc nghiệm nhiều phương án lựa chọn</span>
          <span class="v35-hier-pts" id="v35-sum-p1">0,00 đ</span>
        </div>
        <div class="v35-hier-children" id="v35-slot-p1"></div>
      </div>

      <div class="v35-hier-card p2">
        <div class="v35-hier-head">
          <span class="v35-hier-title">PHẦN II. Trắc nghiệm Đúng – Sai</span>
          <span class="v35-hier-pts" id="v35-sum-p2">0,00 đ</span>
        </div>
        <div class="v35-hier-children" id="v35-slot-p2-top" style="margin-bottom:8px; grid-template-columns:1fr;"></div>
        <div class="v35-hier-children cols-4" id="v35-slot-p2-scale"></div>
      </div>

      <div class="v35-hier-card p3">
        <div class="v35-hier-head">
          <span class="v35-hier-title">PHẦN III. Trắc nghiệm Trả lời ngắn</span>
          <span class="v35-hier-pts" id="v35-sum-p3">0,00 đ</span>
        </div>
        <div class="v35-hier-children" id="v35-slot-p3"></div>
      </div>

      <div class="v35-hier-summary" id="v35-omr-score-total">
        <span>Tổng điểm Trắc nghiệm (I + II + III): <strong id="v35-tot-tn">0,00 đ</strong></span>
        <span id="v35-tot-note" style="color:var(--primary-hover,#057a88);"></span>
      </div>
    `;

    // Chèn khối phân cấp vào đúng vị trí của P1: Số câu
    fP1Cnt.group.parentNode.insertBefore(wrap, fP1Cnt.group);

    const moveField = (item, targetEl, shortLabel) => {
      if (!item || !targetEl) return;
      const oldParent = item.group.parentNode;
      const box = document.createElement('div');
      box.className = 'v35-hier-field';
      item.label.textContent = shortLabel;
      box.appendChild(item.label);
      box.appendChild(item.input);
      targetEl.appendChild(box);
      if (item.group && item.group.parentNode) item.group.remove();
      // Dọn wrapper lưới cũ nếu đã rỗng
      if (oldParent && oldParent !== body && oldParent.children.length === 0) oldParent.remove();
    };

    moveField(fP1Cnt, wrap.querySelector('#v35-slot-p1'), 'Số câu');
    moveField(fP1Pts, wrap.querySelector('#v35-slot-p1'), 'Điểm / câu');

    moveField(fP2Cnt, wrap.querySelector('#v35-slot-p2-top'), 'Số câu Đúng – Sai');
    moveField(fP2S1, wrap.querySelector('#v35-slot-p2-scale'), 'Đúng 1 ý');
    moveField(fP2S2, wrap.querySelector('#v35-slot-p2-scale'), 'Đúng 2 ý');
    moveField(fP2S3, wrap.querySelector('#v35-slot-p2-scale'), 'Đúng 3 ý');
    moveField(fP2S4, wrap.querySelector('#v35-slot-p2-scale'), 'Đúng 4 ý');

    moveField(fP3Cnt, wrap.querySelector('#v35-slot-p3'), 'Số câu TLN');
    moveField(fP3Pts, wrap.querySelector('#v35-slot-p3'), 'Điểm / câu');

    // Thu gọn khoảng cách các trường thông tin cơ bản ở phần trên modal (2 cột gọn gàng)
    body.querySelectorAll('.form-group').forEach((fg) => {
      if (!fg.closest('.v35-hier-wrap')) fg.style.marginBottom = '10px';
    });

    const numVal = (item, fb = 0) => {
      if (!item || !item.input) return fb;
      const n = parseFloat(String(item.input.value || '').replace(',', '.'));
      return isNaN(n) ? fb : n;
    };
    const fmt = (n) => n.toFixed(2).replace('.', ',') + ' đ';

    const recalc = () => {
      const p1 = numVal(fP1Cnt, 0) * numVal(fP1Pts, 0.25);
      const p2 = numVal(fP2Cnt, 0) * numVal(fP2S4, 1.0);
      const p3 = numVal(fP3Cnt, 0) * numVal(fP3Pts, 0.5);
      const tot = Math.round((p1 + p2 + p3) * 100) / 100;

      wrap.querySelector('#v35-sum-p1').textContent = fmt(p1);
      wrap.querySelector('#v35-sum-p2').textContent = fmt(p2);
      wrap.querySelector('#v35-sum-p3').textContent = fmt(p3);
      wrap.querySelector('#v35-tot-tn').textContent = fmt(tot);

      const noteEl = wrap.querySelector('#v35-tot-note');
      if (Math.abs(tot - 10) < 0.01) {
        noteEl.textContent = '✓ Tròn 10,00 điểm';
        noteEl.style.color = '#15803d';
      } else if (tot < 10) {
        noteEl.textContent = `Phần IV Tự luận: ${fmt(10 - tot)}`;
        noteEl.style.color = '#0369a1';
      } else {
        noteEl.textContent = `⚠ Vượt quá 10 điểm (+${fmt(tot - 10)})`;
        noteEl.style.color = '#dc2626';
      }
    };

    [fP1Cnt, fP1Pts, fP2Cnt, fP2S1, fP2S2, fP2S3, fP2S4, fP3Cnt, fP3Pts].forEach((it) => {
      if (it && it.input) {
        it.input.addEventListener('input', recalc);
        it.input.addEventListener('change', recalc);
      }
    });
    // Khi chọn Mẫu nhanh (CV 7991 / TN THPT...), tính lại ngay
    body.querySelectorAll('select').forEach((sel) => {
      sel.addEventListener('change', () => setTimeout(recalc, 60));
    });
    recalc();
  }

  // ===================================================================
  // 4. LƯU BÀI CHẤM (XỬ LÝ TRÙNG PHIẾU + ĐỒNG BỘ SUPABASE + INDEXEDDB)
  // ===================================================================
  async function persistGradedScan(result, sourceLabel = 'camera') {
    const sess = getActiveSessionInfo();
    const sid = sess.id || 'active_session';
    const stu = result.studentMatch?.matched || null;
    const sbd = result.scanned.sbd || '';
    const code = result.graded.examCodeUsed || result.scanned.examCode || '0000';
    const score = Number(result.graded.total_score || 0);

    // Kiểm tra xem học sinh / SBD này đã chấm trước đó trong kỳ chấm chưa
    const existingIdx = STATE.scans.findIndex((it) => {
      if (stu && it.student_id && String(it.student_id) === String(stu.id)) return true;
      if (sbd && sbd.length >= 6 && String(it.sbd || '') === sbd) return true;
      return false;
    });

    const isUpdate = existingIdx >= 0;
    const prevScore = isUpdate ? Number(STATE.scans[existingIdx].total_score || 0) : null;

    if (isUpdate && STATE.camCfg.duplicateMode === 'ask') {
      const nm = stu ? `${stu.full_name} (${stu.class_code})` : `SBD ${sbd}`;
      const ok = confirm(`Phiếu của ${nm} đã chấm trước đó (${prevScore.toFixed(2)} đ).\nĐiểm lần quét mới: ${score.toFixed(2)} đ.\nThầy có muốn CẬP NHẬT ghi đè kết quả mới không?`);
      if (!ok) return { saved: false, skipped: true };
    }

    const scanId = isUpdate
      ? (STATE.scans[existingIdx].id || STATE.scans[existingIdx].local_id || `omr_${Date.now()}`)
      : `omr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    // Lưu ảnh độ nét cao vào IndexedDB cục bộ
    if (window.NP?.OMR?.ImageVault) {
      await window.NP.OMR.ImageVault.put(scanId, result.sheetDataUrl, result.nameCropDataUrl);
    }

    const record = {
      id: scanId,
      local_id: scanId,
      session_id: sid,
      student_id: stu ? stu.id : null,
      student_name: stu ? stu.full_name : (sbd ? `SBD ${sbd}` : 'Chưa nhận diện SBD'),
      vnedu_code: stu ? stu.vnedu_code : '',
      class_id: stu ? stu.class_id : null,
      class_code: stu ? stu.class_code : '',
      order_index: stu ? stu.order_index : 9999,
      sbd,
      sbd_pattern: result.scanned.sbdPattern || '',
      exam_code: code,
      score_p1: result.graded.score_p1,
      score_p2: result.graded.score_p2,
      score_p3: result.graded.score_p3,
      total_score: score,
      p1_answers: result.scanned.p1,
      p2_answers: result.scanned.p2,
      p3_answers: result.scanned.p3,
      graded_detail: {
        p1: result.graded.p1Detail,
        p2: result.graded.p2Detail,
        p3: result.graded.p3Detail
      },
      match_confidence: result.studentMatch?.confidence || 'none',
      suggestions: (result.studentMatch?.suggestions || []).map((x) => ({
        id: x.id, full_name: x.full_name, class_code: x.class_code, vnedu_code: x.vnedu_code
      })),
      source: sourceLabel,
      scanned_at_ts: Date.now()
    };

    if (isUpdate) {
      STATE.scans[existingIdx] = Object.assign({}, STATE.scans[existingIdx], record);
    } else {
      STATE.scans.unshift(record);
    }
    saveLocalScans(sid, STATE.scans);

    // Đồng bộ lên Supabase nếu phát hiện RPC lưu bài chấm của hệ thống
    if (STATE.saveRpcName && window.NP?.rpc && window.NP?.state?.session?.token && sess.id && sess.id !== 'active_session') {
      try {
        await window.NP.rpc(STATE.saveRpcName, {
          p_token: window.NP.state.session.token,
          p_session_id: sess.id,
          p_scan: record
        });
      } catch (e) {
        // Không làm gián đoạn quá trình chấm liên tục (dữ liệu đã bảo toàn ở localStorage + IndexedDB)
      }
    }

    return { saved: true, isUpdate, prevScore, record };
  }

  function formatResultToastText(savedInfo) {
    const r = savedInfo.record;
    const who = r.class_code ? `${r.student_name} (${r.class_code})` : r.student_name;
    const sc = Number(r.total_score).toFixed(2).replace('.', ',');
    if (savedInfo.isUpdate) {
      const oldSc = Number(savedInfo.prevScore || 0).toFixed(2).replace('.', ',');
      return `↻ Cập nhật: ${who} • Mã ${r.exam_code} • ${oldSc} → ${sc} đ`;
    }
    return `✓ Đã chấm: ${who} • Mã ${r.exam_code} • ${sc} đ`;
  }

  // Chuyển File ảnh (Camera gốc hoặc Thư viện) sang Canvas đã chuẩn hóa kích thước
  function fileToCanvas(file, maxSide = 1920) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (Math.max(w, h) > maxSide) {
            const k = maxSide / Math.max(w, h);
            w = Math.round(w * k);
            h = Math.round(h * k);
          }
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          resolve(c);
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`Không đọc được ảnh ${file.name}`));
      };
      img.src = url;
    });
  }

  async function gradeImageCanvas(canvas, sourceLabel = 'camera', rois = null) {
    if (!window.NP?.OMR || !window.NP?.CV1239) {
      throw new Error('Đang nạp lõi chấm OMR (omr-engine.js & omr-sheet-cv1239.js)...');
    }
    const students = await ensureStudentsLoaded();
    const sess = getActiveSessionInfo();
    const res = window.NP.OMR.processCanvas(canvas, {
      structure: sess.structure || {},
      answerKeys: sess.answer_keys || {},
      students,
      sensitivity: STATE.camCfg.sensitivity || 'normal',
      rois
    });
    if (!res.ok) return { ok: false, res };

    const saved = await persistGradedScan(res, sourceLabel);
    if (saved.saved) {
      if (STATE.camCfg.beep) window.NP.OMR.playBeep(saved.isUpdate ? 'update' : 'success');
      if (STATE.camCfg.vibrate) window.NP.OMR.vibrateFeedback(saved.isUpdate ? 'update' : 'success');
    }
    return { ok: true, res, saved };
  }

  // ===================================================================
  // 5. CHẾ ĐỘ 1: QUÉT PHIẾU TOÀN MÀN HÌNH LIÊN TỤC (100DVH + BOTTOM PILL)
  // ===================================================================
  function updateFsBadges() {
    const cnt = STATE.scans.length;
    document.querySelectorAll('.v35-scan-count-val').forEach((el) => {
      el.textContent = String(cnt);
      el.style.display = cnt > 0 ? 'inline-flex' : 'none';
    });
  }

  function showFsToast(text, kind = 'ok') {
    STATE.lastStatusText = text;
    STATE.lastStatusKind = kind;
    const box = document.getElementById('v35-fs-toast');
    if (!box) return;
    box.className = `v35-fs-toast show ${kind === 'warn' ? 'warn' : (kind === 'update' ? 'update' : '')}`;
    box.innerHTML = `<span>${text}</span>`;
    clearTimeout(box._t);
    box._t = setTimeout(() => { box.classList.remove('show'); }, 3500);
  }

  function closeFullscreenScanner() {
    STATE.fsOpen = false;
    STATE.fsProcessing = false;
    STATE.fsTorchOn = false;
    STATE.fsQuickCfgOpen = false;
    if (STATE.fsTimer) { clearInterval(STATE.fsTimer); STATE.fsTimer = null; }
    const videoEl = document.getElementById('v35-fs-video');
    if (window.NP?.OMR) window.NP.OMR.stopCameraStream(STATE.fsStream, videoEl);
    STATE.fsStream = null;
    const ov = document.getElementById('v35-fs-overlay');
    if (ov) ov.remove();
    document.body.classList.remove('v35-omr-fullscreen');
    refreshHubRecentList();
    updateFsBadges();
  }

  // Tính tọa độ 4 ô góc tương ứng chính xác giữa khung ngắm A4 trên màn hình và khung video thật
  function computeVideoRoisFromGuide(videoEl, guideEl) {
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    if (!vw || !vh || !guideEl) return null;

    const vRect = videoEl.getBoundingClientRect();
    const gRect = guideEl.getBoundingClientRect();
    // video dùng object-fit: cover
    const scale = Math.max(vRect.width / vw, vRect.height / vh);
    const dispW = vw * scale;
    const dispH = vh * scale;
    const offX = (dispW - vRect.width) / 2;
    const offY = (dispH - vRect.height) / 2;

    const mapRect = (leftPx, topPx, widthPx, heightPx) => ({
      x: Math.max(0, ((leftPx - vRect.left) + offX) / scale),
      y: Math.max(0, ((topPx - vRect.top) + offY) / scale),
      w: Math.min(vw, widthPx / scale),
      h: Math.min(vh, heightPx / scale)
    });

    const gx = gRect.left, gy = gRect.top, gw = gRect.width, gh = gRect.height;
    const rw = gw * 0.28, rh = gh * 0.21;
    return {
      tl: mapRect(gx, gy, rw, rh),
      tr: mapRect(gx + gw - rw, gy, rw, rh),
      bl: mapRect(gx, gy + gh - rh, rw, rh),
      br: mapRect(gx + gw - rw, gy + gh - rh, rw, rh)
    };
  }

  async function openFullscreenScanner() {
    if (STATE.fsOpen) return;
    if (!window.NP?.OMR) {
      if (window.NP?.toast) window.NP.toast('Chưa tải xong omr-engine.js.', 'warn');
      return;
    }
    window.NP.OMR.unlockAudio();
    await ensureStudentsLoaded();

    STATE.fsOpen = true;
    STATE.fsCooldownUntil = 0;
    STATE.fsProcessing = false;
    STATE.fsStabilizer = window.NP.OMR.createCornerStabilizer(2, 22);
    document.body.classList.add('v35-omr-fullscreen');

    const ov = document.createElement('div');
    ov.id = 'v35-fs-overlay';
    ov.className = 'v35-fs-overlay';
    ov.innerHTML = `
      <video id="v35-fs-video" class="v35-fs-video" playsinline autoplay muted></video>

      <div class="v35-fs-top-hud">
        <div class="v35-fs-top-row">
          <span class="v35-fs-pill" id="v35-fs-corner-pill">Canh 4 góc phiếu CV 1239: 0/4</span>
          <span class="v35-fs-pill">Đã chấm: <strong class="v35-scan-count-val">${STATE.scans.length}</strong></span>
        </div>
        <div id="v35-fs-toast" class="v35-fs-toast"></div>
      </div>

      <div class="v35-fs-stage">
        <div class="v35-fs-guide" id="v35-fs-guide">
          <div class="v35-fs-corner tl" id="v35-c-tl"></div>
          <div class="v35-fs-corner tr" id="v35-c-tr"></div>
          <div class="v35-fs-corner bl" id="v35-c-bl"></div>
          <div class="v35-fs-corner br" id="v35-c-br"></div>
          <div class="v35-fs-laser"></div>
        </div>
      </div>

      <div class="v35-fs-quick-sheet" id="v35-fs-quick-sheet">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(255,255,255,0.12); padding-bottom:8px;">
          <strong style="font-size:14px;">Cài đặt nhanh Camera</strong>
          <button type="button" id="v35-fs-qclose" style="background:none;border:none;color:#cbd5e1;cursor:pointer;width:28px;height:28px;">${ICO.close}</button>
        </div>
        <label class="v35-fs-qrow"><span>Âm thanh bíp xác nhận</span><input type="checkbox" id="v35-q-beep" ${STATE.camCfg.beep ? 'checked' : ''} style="width:18px;height:18px;" /></label>
        <label class="v35-fs-qrow"><span>Rung phản hồi khi chấm xong</span><input type="checkbox" id="v35-q-vib" ${STATE.camCfg.vibrate ? 'checked' : ''} style="width:18px;height:18px;" /></label>
        <label class="v35-fs-qrow"><span>Tự động quét liên tục</span><input type="checkbox" id="v35-q-auto" ${STATE.camCfg.autoContinuous ? 'checked' : ''} style="width:18px;height:18px;" /></label>
        <div class="v35-fs-qrow">
          <span>Độ nhạy tô mờ</span>
          <select id="v35-q-sens">
            <option value="light" ${STATE.camCfg.sensitivity === 'light' ? 'selected' : ''}>Nhạy (bút chì mờ)</option>
            <option value="normal" ${STATE.camCfg.sensitivity === 'normal' ? 'selected' : ''}>Chuẩn (Khuyên dùng)</option>
            <option value="strict" ${STATE.camCfg.sensitivity === 'strict' ? 'selected' : ''}>Chặt (chống vết tẩy)</option>
          </select>
        </div>
        <div class="v35-fs-qrow">
          <span>Nghỉ giữa 2 phiếu</span>
          <select id="v35-q-delay">
            <option value="1000" ${STATE.camCfg.delayMs == 1000 ? 'selected' : ''}>1,0 giây (Siêu nhanh)</option>
            <option value="1500" ${STATE.camCfg.delayMs == 1500 ? 'selected' : ''}>1,5 giây (Chuẩn)</option>
            <option value="2000" ${STATE.camCfg.delayMs == 2000 ? 'selected' : ''}>2,0 giây</option>
            <option value="2500" ${STATE.camCfg.delayMs == 2500 ? 'selected' : ''}>2,5 giây</option>
          </select>
        </div>
      </div>

      <div class="v35-omr-bottom-bar">
        <button type="button" class="v35-obb-btn" id="v35-fs-exit">${ICO.close}<span>Thoát</span></button>
        <button type="button" class="v35-obb-btn" id="v35-fs-flash">${ICO.flash}<span>Đèn Flash</span></button>
        <div class="v35-obb-center-wrap">
          <button type="button" class="v35-obb-scan-fab" id="v35-fs-snap" title="Chụp & chấm ngay">${ICO.scan}</button>
        </div>
        <button type="button" class="v35-obb-btn" id="v35-fs-list">${ICO.list}<span>Đã chấm</span><span class="v35-obb-badge v35-scan-count-val" style="display:${STATE.scans.length ? 'inline-flex' : 'none'};">${STATE.scans.length}</span></button>
        <button type="button" class="v35-obb-btn" id="v35-fs-cfg">${ICO.settings}<span>Cài đặt</span></button>
      </div>
    `;
    document.body.appendChild(ov);

    const videoEl = ov.querySelector('#v35-fs-video');
    const guideEl = ov.querySelector('#v35-fs-guide');
    const cornerPill = ov.querySelector('#v35-fs-corner-pill');
    const quickSheet = ov.querySelector('#v35-fs-quick-sheet');

    // Khung canvas đệm cho luồng phân tích thời gian thực
    const workCanvas = document.createElement('canvas');
    const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });

    const captureAndGradeNow = async (manualTrigger = false) => {
      if (STATE.fsProcessing || !videoEl.videoWidth || !videoEl.videoHeight) return;
      if (!manualTrigger && Date.now() < STATE.fsCooldownUntil) return;

      workCanvas.width = videoEl.videoWidth;
      workCanvas.height = videoEl.videoHeight;
      workCtx.drawImage(videoEl, 0, 0, workCanvas.width, workCanvas.height);

      const rois = computeVideoRoisFromGuide(videoEl, guideEl);
      const det = window.NP.OMR.detectFourCorners(workCanvas, rois);

      // Cập nhật màu xanh từng ô góc trực quan
      ['tl', 'tr', 'bl', 'br'].forEach((k) => {
        const el = ov.querySelector(`#v35-c-${k}`);
        if (el) el.classList.toggle('hit', !!(det.corners && det.corners[k]));
      });
      cornerPill.textContent = det.foundAll
        ? '✓ Đã bắt đủ 4/4 góc — Đang chấm...'
        : `Canh 4 góc phiếu CV 1239: ${det.foundCount}/4`;
      cornerPill.classList.toggle('ready', det.foundAll);

      const stab = STATE.fsStabilizer.push(det);
      if (!manualTrigger && (!STATE.camCfg.autoContinuous || !stab.ready)) return;
      if (manualTrigger && !det.foundAll) {
        if (STATE.camCfg.beep) window.NP.OMR.playBeep('error');
        showFsToast(`Chưa bắt đủ 4 góc (${det.foundCount}/4). Duỗi phẳng phiếu vào 4 ô góc!`, 'warn');
        return;
      }

      STATE.fsProcessing = true;
      try {
        const out = await gradeImageCanvas(workCanvas, 'fullscreen_camera', rois);
        if (out.ok && out.saved.saved) {
          showFsToast(formatResultToastText(out.saved), out.saved.isUpdate ? 'update' : 'ok');
          updateFsBadges();
          STATE.fsStabilizer.reset();
          STATE.fsCooldownUntil = Date.now() + (Number(STATE.camCfg.delayMs) || 1500);
        } else if (!out.ok && manualTrigger) {
          if (STATE.camCfg.beep) window.NP.OMR.playBeep('error');
          showFsToast('Không nhận diện được phiếu CV 1239 rõ nét. Thử giữ chắc tay hơn!', 'warn');
        }
      } catch (err) {
        if (manualTrigger) showFsToast(err.message, 'warn');
      } finally {
        STATE.fsProcessing = false;
      }
    };

    // Gắn sự kiện thanh đáy & cài đặt nhanh
    ov.querySelector('#v35-fs-exit').onclick = closeFullscreenScanner;
    ov.querySelector('#v35-fs-snap').onclick = () => { window.NP.OMR.unlockAudio(); captureAndGradeNow(true); };
    ov.querySelector('#v35-fs-list').onclick = () => {
      closeFullscreenScanner();
      clickNativeOmrTab(['bài đã chấm', 'đã chấm']);
    };
    ov.querySelector('#v35-fs-flash').onclick = async (e) => {
      STATE.fsTorchOn = !STATE.fsTorchOn;
      const ok = await window.NP.OMR.toggleTorch(STATE.fsStream, STATE.fsTorchOn);
      if (!ok) {
        STATE.fsTorchOn = false;
        showFsToast('Thiết bị này không hỗ trợ bật đèn Flash trên trình duyệt.', 'warn');
      } else {
        e.currentTarget.classList.toggle('is-active', STATE.fsTorchOn);
      }
    };
    ov.querySelector('#v35-fs-cfg').onclick = () => {
      STATE.fsQuickCfgOpen = !STATE.fsQuickCfgOpen;
      quickSheet.classList.toggle('open', STATE.fsQuickCfgOpen);
    };
    ov.querySelector('#v35-fs-qclose').onclick = () => {
      STATE.fsQuickCfgOpen = false;
      quickSheet.classList.remove('open');
    };

    const syncQuickCfg = () => {
      STATE.camCfg.beep = !!ov.querySelector('#v35-q-beep').checked;
      STATE.camCfg.vibrate = !!ov.querySelector('#v35-q-vib').checked;
      STATE.camCfg.autoContinuous = !!ov.querySelector('#v35-q-auto').checked;
      STATE.camCfg.sensitivity = ov.querySelector('#v35-q-sens').value;
      STATE.camCfg.delayMs = Number(ov.querySelector('#v35-q-delay').value) || 1500;
      saveCamCfg(STATE.camCfg);
    };
    ['#v35-q-beep', '#v35-q-vib', '#v35-q-auto', '#v35-q-sens', '#v35-q-delay'].forEach((sel) => {
      ov.querySelector(sel).onchange = syncQuickCfg;
    });

    // Mở Camera sau 1x & chạy vòng lặp dò góc 4 lần/giây (tiết kiệm pin, không nóng máy)
    try {
      const cam = await window.NP.OMR.openRearCamera(videoEl, { width: 1920, height: 1080 });
      STATE.fsStream = cam.stream;
      STATE.fsTimer = setInterval(() => {
        if (!STATE.fsOpen || STATE.fsQuickCfgOpen) return;
        captureAndGradeNow(false);
      }, 250);
    } catch (err) {
      closeFullscreenScanner();
      if (window.NP?.toast) window.NP.toast(err.message, 'error');
    }
  }

  // ===================================================================
  // 6. CHẾ ĐỘ 2 (CAMERA GỐC) & CHẾ ĐỘ 3 (CHẤM HÀNG LOẠT TỪ ẢNH CÓ SẴN)
  // ===================================================================
  async function handleNativeCameraFiles(files) {
    if (!files || !files.length) return;
    window.NP?.OMR?.unlockAudio();
    const box = document.getElementById('v35-batch-box');
    const failed = [];
    let okCount = 0;

    STATE.batchBusy = true;
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (box) {
        box.style.display = 'block';
        const pct = Math.round(((i) / files.length) * 100);
        box.innerHTML = `
          <div style="display:flex; justify-content:space-between; font-size:13px; font-weight:700;">
            <span>Đang xử lý ảnh ${i + 1}/${files.length}: ${f.name}</span>
            <span>${pct}%</span>
          </div>
          <div class="v35-prog-track"><div class="v35-prog-fill" style="width:${pct}%"></div></div>
        `;
      }
      try {
        const canvas = await fileToCanvas(f, 1920);
        const out = await gradeImageCanvas(canvas, files.length > 1 ? 'batch_gallery' : 'native_camera', null);
        if (out.ok && out.saved.saved) {
          okCount++;
          const msg = formatResultToastText(out.saved);
          if (files.length === 1 && window.NP?.toast) {
            window.NP.toast(msg, 'success');
          }
        } else {
          failed.push({ name: f.name, reason: out.res?.reason === 'not_cv1239_sheet' ? 'Không khớp mốc CV 1239' : `Chỉ thấy ${out.res?.foundCount || 0}/4 góc` });
        }
      } catch (err) {
        failed.push({ name: f.name, reason: err.message });
      }
      // Nhường 1 nhịp cho giao diện cập nhật mượt không treo trình duyệt
      await new Promise((r) => setTimeout(r, 30));
    }
    STATE.batchBusy = false;

    if (box) {
      box.style.display = 'block';
      box.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <strong style="color:#0f766e; font-size:13.5px;">✓ Hoàn tất chấm ${okCount}/${files.length} phiếu!</strong>
          ${failed.length ? `<span class="badge badge-danger">${failed.length} ảnh cần chụp lại</span>` : `<span class="badge badge-success">Đạt 100%</span>`}
        </div>
        <div class="v35-prog-track"><div class="v35-prog-fill" style="width:100%"></div></div>
        ${failed.length ? `
          <div style="margin-top:8px; font-size:12.5px; color:#b91c1c;">
            <strong>Danh sách ảnh lỗi góc / mờ:</strong>
            <ul style="margin:4px 0 0 18px; padding:0;">
              ${failed.map((x) => `<li><strong>${x.name}</strong> — ${x.reason}</li>`).join('')}
            </ul>
          </div>` : ''}
      `;
    }

    refreshHubRecentList();
    updateFsBadges();
  }

  // Xuất file PDF gộp toàn bộ phiếu đã chấm Camera (sử dụng NP.CV1239.buildImagesPdfBlob ở Bước 4.2)
  async function exportAllGradedSheetsPdf() {
    if (!STATE.scans.length) {
      return window.NP?.toast && window.NP.toast('Chưa có bài chấm Camera nào trong kỳ chấm này.', 'warn');
    }
    if (!window.NP?.CV1239?.buildImagesPdfBlob || !window.NP?.OMR?.ImageVault) {
      return window.NP?.toast && window.NP.toast('Cần hoàn tất Bước 4.1 & 4.2 để xuất PDF gộp.', 'warn');
    }

    window.NP?.toast && window.NP.toast(`Đang gom ${STATE.scans.length} phiếu đã chấm vào 1 file PDF A4...`, 'info');
    const imgPages = [];
    for (const sc of STATE.scans) {
      const v = await window.NP.OMR.ImageVault.get(sc.id || sc.local_id);
      if (v && v.sheetDataUrl) imgPages.push(v.sheetDataUrl);
    }
    if (!imgPages.length) {
      return window.NP?.toast && window.NP.toast('Không tìm thấy ảnh phiếu lưu cục bộ trên máy này.', 'warn');
    }
    const blob = window.NP.CV1239.buildImagesPdfBlob(imgPages);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BaiDaCham_Camera_${imgPages.length}Phieu.pdf`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2000);
    window.NP?.toast && window.NP.toast(`Đã xuất file PDF gộp ${imgPages.length} bài chấm sắc nét!`, 'success');
  }

  // ===================================================================
  // 7. TIÊM GIAO DIỆN 3 HÀNG TÁC VỤ, TAB CẤU HÌNH CAMERA & BOTTOM PILL BAR
  // ===================================================================
  function isInsideOmrModule() {
    if (window.NP?.state?.teacherTab === 'omr') return true;
    const h = (document.querySelector('.page-title')?.textContent || '').toLowerCase();
    return h.includes('chấm phiếu') || h.includes('omr') || h.includes('cv 1239');
  }

  function findOmrTabsContainer() {
    const pills = [...document.querySelectorAll('.class-pills, .tabs, [role="tablist"]')];
    for (const p of pills) {
      const txt = (p.textContent || '').toLowerCase();
      if ((txt.includes('bài đã chấm') || txt.includes('đáp án')) && (txt.includes('camera') || txt.includes('quét') || txt.includes('xuất'))) {
        return p;
      }
    }
    return null;
  }

  function clickNativeOmrTab(keywords) {
    STATE.showingCamCfgTab = false;
    const bar = findOmrTabsContainer();
    if (!bar) return false;
    const btns = [...bar.querySelectorAll('button')];
    for (const b of btns) {
      if (b.id === 'v35-tab-cam-cfg') continue;
      const t = (b.textContent || '').toLowerCase();
      if (keywords.some((k) => t.includes(k))) {
        b.click();
        return true;
      }
    }
    return false;
  }

  function renderCamConfigPanel(host) {
    const c = STATE.camCfg;
    host.innerHTML = `
      <div class="v35-cam-cfg-card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <div>
            <h3 style="margin:0; font-size:16px; font-weight:800;">Cấu hình Camera &amp; Phản hồi Chấm phiếu</h3>
            <div style="font-size:12.5px; color:var(--text-sub,#64748b); margin-top:2px;">Lưu tự động trên thiết bị này cho mọi kỳ chấm phiếu CV 1239.</div>
          </div>
          <button type="button" class="btn btn-soft btn-sm" id="v35-cfg-test-beep">${ICO.volume} Nghe thử tiếng bíp</button>
        </div>

        <label class="v35-cfg-row" style="cursor:pointer;">
          <div><strong>Âm thanh tiếng bíp khi chấm xong</strong><small>Phát tiếng bíp đôi xác nhận bài chấm thành công (hỗ trợ cả Safari iPhone).</small></div>
          <input type="checkbox" id="v35-cfg-beep" ${c.beep ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--primary,#07A4B5);" />
        </label>

        <label class="v35-cfg-row" style="cursor:pointer;">
          <div><strong>Rung phản hồi trên điện thoại</strong><small>Rung ngắn 1 nhịp khi chấm mới, rung 2 nhịp khi cập nhật lại phiếu trùng.</small></div>
          <input type="checkbox" id="v35-cfg-vib" ${c.vibrate ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--primary,#07A4B5);" />
        </label>

        <label class="v35-cfg-row" style="cursor:pointer;">
          <div><strong>Tự động quét liên tục khi đủ 4 góc</strong><small>Đưa phiếu vào khung là tự chấm không cần chạm tay; tắt nếu muốn bấm chụp thủ công.</small></div>
          <input type="checkbox" id="v35-cfg-auto" ${c.autoContinuous ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--primary,#07A4B5);" />
        </label>

        <div class="v35-cfg-row">
          <div><strong>Thời gian nghỉ giữa 2 phiếu liên tục</strong><small>Đủ thời gian rút tờ vừa chấm và đặt tờ tiếp theo lên bàn.</small></div>
          <select id="v35-cfg-delay" class="form-control" style="width:auto; min-width:140px;">
            <option value="1000" ${c.delayMs == 1000 ? 'selected' : ''}>1,0 giây</option>
            <option value="1500" ${c.delayMs == 1500 ? 'selected' : ''}>1,5 giây (Chuẩn)</option>
            <option value="2000" ${c.delayMs == 2000 ? 'selected' : ''}>2,0 giây</option>
            <option value="2500" ${c.delayMs == 2500 ? 'selected' : ''}>2,5 giây</option>
          </select>
        </div>

        <div class="v35-cfg-row">
          <div><strong>Khi quét lại phiếu trùng học sinh / SBD</strong><small>Cho phép quét lại tờ phiếu để nhận diện chính xác hơn mà không tạo dòng trùng.</small></div>
          <select id="v35-cfg-dup" class="form-control" style="width:auto; min-width:170px;">
            <option value="overwrite" ${c.duplicateMode === 'overwrite' ? 'selected' : ''}>Tự động ghi đè mới nhất</option>
            <option value="ask" ${c.duplicateMode === 'ask' ? 'selected' : ''}>Hỏi xác nhận trước</option>
          </select>
        </div>

        <div class="v35-cfg-row">
          <div><strong>Độ nhạy nhận diện nét tô bút chì</strong><small>Chọn "Nhạy" nếu học sinh tô chì 2B hơi mờ; chọn "Chặt" nếu tẩy xóa nhiều.</small></div>
          <select id="v35-cfg-sens" class="form-control" style="width:auto; min-width:155px;">
            <option value="light" ${c.sensitivity === 'light' ? 'selected' : ''}>Nhạy (bút chì mờ)</option>
            <option value="normal" ${c.sensitivity === 'normal' ? 'selected' : ''}>Chuẩn (Khuyên dùng)</option>
            <option value="strict" ${c.sensitivity === 'strict' ? 'selected' : ''}>Chặt (chống vết tẩy)</option>
          </select>
        </div>

        <label class="v35-cfg-row" style="cursor:pointer;">
          <div><strong>Tự nhận diện học sinh từ 8 số cuối mã vnEdu</strong><small>Tự gán ngược Họ tên, Lớp, STT sổ điểm vnEdu ngay sau khi đọc SBD.</small></div>
          <input type="checkbox" id="v35-cfg-sbd8" ${c.autoMatchSbd8 ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--primary,#07A4B5);" />
        </label>
      </div>
    `;

    host.querySelector('#v35-cfg-test-beep').onclick = () => {
      if (window.NP?.OMR) {
        window.NP.OMR.unlockAudio();
        window.NP.OMR.playBeep('success');
        if (STATE.camCfg.vibrate) window.NP.OMR.vibrateFeedback('success');
      }
    };

    const bindSave = () => {
      STATE.camCfg.beep = !!host.querySelector('#v35-cfg-beep').checked;
      STATE.camCfg.vibrate = !!host.querySelector('#v35-cfg-vib').checked;
      STATE.camCfg.autoContinuous = !!host.querySelector('#v35-cfg-auto').checked;
      STATE.camCfg.delayMs = Number(host.querySelector('#v35-cfg-delay').value) || 1500;
      STATE.camCfg.duplicateMode = host.querySelector('#v35-cfg-dup').value;
      STATE.camCfg.sensitivity = host.querySelector('#v35-cfg-sens').value;
      STATE.camCfg.autoMatchSbd8 = !!host.querySelector('#v35-cfg-sbd8').checked;
      saveCamCfg(STATE.camCfg);
      if (window.NP?.toast) window.NP.toast('Đã lưu cấu hình Camera!', 'success');
    };
    ['#v35-cfg-beep', '#v35-cfg-vib', '#v35-cfg-auto', '#v35-cfg-delay', '#v35-cfg-dup', '#v35-cfg-sens', '#v35-cfg-sbd8']
      .forEach((s) => { host.querySelector(s).onchange = bindSave; });
  }

  function refreshHubRecentList() {
    const slot = document.getElementById('v35-hub-recent');
    if (!slot) return;
    if (!STATE.scans.length) {
      slot.innerHTML = `<div style="font-size:12.5px; color:var(--text-sub,#64748b); text-align:center; padding:8px 0;">Chưa có bài chấm trong phiên làm việc này.</div>`;
      return;
    }
    const top = STATE.scans.slice(0, 6);
    slot.innerHTML = top
      .map((r) => `
        <div class="v35-recent-item">
          <div>
            <strong>${r.student_name}</strong> ${r.class_code ? `<span class="badge badge-teal">${r.class_code}</span>` : ''}
            <div style="font-size:11.5px; color:var(--text-sub,#64748b);">SBD: ${r.sbd || '—'} • Mã đề: ${r.exam_code || '—'}</div>
          </div>
          <strong style="font-size:15.5px; color:#0f766e;">${Number(r.total_score || 0).toFixed(2).replace('.', ',')} đ</strong>
        </div>
      `)
      .join('');
  }

  function renderCameraThreeRowHub(host) {
    const c = STATE.camCfg;
    host.innerHTML = `
      <div class="v35-omr-hub">
        <div class="v35-omr-status-strip">
          <span>
            <strong>Chế độ nhanh:</strong>
            ${c.beep ? '🔊 Bíp Bật' : '🔇 Bíp Tắt'} •
            ${c.vibrate ? '📳 Rung Bật' : 'Rung Tắt'} •
            ${c.duplicateMode === 'overwrite' ? '↻ Tự quét đè trùng' : 'Hỏi khi trùng'} •
            <strong>SBD 8 số cuối vnEdu</strong>
          </span>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn btn-soft btn-sm" id="v35-hub-pdf-all">${ICO.pdf} Xuất PDF bài đã chấm (${STATE.scans.length})</button>
            <button type="button" class="btn btn-outline btn-sm" id="v35-hub-excel-pro">Excel Phân tích</button>
          </div>
        </div>

        <!-- HÀNG 1: QUÉT PHIẾU TỰ ĐỘNG TOÀN MÀN HÌNH -->
        <button type="button" class="v35-omr-action-card is-hero" id="v35-act-fullscreen">
          <div class="v35-omr-card-ico c1">${ICO.scan}</div>
          <div class="v35-omr-card-body">
            <div class="v35-omr-card-title">Quét phiếu tự động (Toàn màn hình)</div>
            <div class="v35-omr-card-sub">Canh 4 góc phiếu CV 1239 • Quét liên tục tốc độ cao • Tự nhận diện SBD 8 số vnEdu &amp; quét đè chính xác</div>
          </div>
          <span class="v35-omr-card-arr">${ICO.arrowRight}</span>
        </button>

        <!-- HÀNG 2: CHỤP ẢNH BẰNG CAMERA GỐC CỦA MÁY -->
        <button type="button" class="v35-omr-action-card" id="v35-act-native-cam">
          <div class="v35-omr-card-ico c2">${ICO.camera}</div>
          <div class="v35-omr-card-body">
            <div class="v35-omr-card-title">Chụp ảnh bằng Camera gốc của máy</div>
            <div class="v35-omr-card-sub">Tận dụng lấy nét pha &amp; HDR của điện thoại • Chụp xong tự bắt tọa độ, bíp xác nhận và lưu thẳng vào Bài đã chấm</div>
          </div>
          <span class="v35-omr-card-arr">${ICO.arrowRight}</span>
        </button>

        <!-- HÀNG 3: CHẤM HÀNG LOẠT TỪ ẢNH CHỤP SẴN -->
        <button type="button" class="v35-omr-action-card" id="v35-act-batch-img">
          <div class="v35-omr-card-ico c3">${ICO.gallery}</div>
          <div class="v35-omr-card-body">
            <div class="v35-omr-card-title">Chấm hàng loạt từ ảnh chụp sẵn</div>
            <div class="v35-omr-card-sub">Đưa đồng thời nhiều ảnh phiếu từ thư viện lên để chấm 1 lượt • Tách riêng ảnh mờ/lệch góc để xử lý lại</div>
          </div>
          <span class="v35-omr-card-arr">${ICO.arrowRight}</span>
        </button>

        <input type="file" id="v35-inp-native-cam" accept="image/*" capture="environment" style="display:none;" />
        <input type="file" id="v35-inp-batch-img" accept="image/*" multiple style="display:none;" />

        <div id="v35-batch-box" class="v35-batch-box" style="display:none;"></div>

        <div class="v35-batch-box">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:13.5px;">Bài vừa chấm gần đây</strong>
            <button type="button" class="btn btn-outline btn-sm" id="v35-hub-goto-list">Xem tất cả (${STATE.scans.length}) →</button>
          </div>
          <div id="v35-hub-recent"></div>
        </div>
      </div>
    `;

    refreshHubRecentList();

    host.querySelector('#v35-act-fullscreen').onclick = openFullscreenScanner;
    host.querySelector('#v35-act-native-cam').onclick = () => {
      window.NP?.OMR?.unlockAudio();
      host.querySelector('#v35-inp-native-cam').click();
    };
    host.querySelector('#v35-act-batch-img').onclick = () => {
      window.NP?.OMR?.unlockAudio();
      host.querySelector('#v35-inp-batch-img').click();
    };
    host.querySelector('#v35-inp-native-cam').onchange = (e) => {
      const files = [...(e.target.files || [])];
      e.target.value = '';
      handleNativeCameraFiles(files);
    };
    host.querySelector('#v35-inp-batch-img').onchange = (e) => {
      const files = [...(e.target.files || [])];
      e.target.value = '';
      handleNativeCameraFiles(files);
    };
    host.querySelector('#v35-hub-goto-list').onclick = () => clickNativeOmrTab(['bài đã chấm', 'đã chấm']);
    host.querySelector('#v35-hub-pdf-all').onclick = exportAllGradedSheetsPdf;
    host.querySelector('#v35-hub-excel-pro').onclick = () => {
      if (window.NP_V35_EXCEL && typeof window.NP_V35_EXCEL.exportOmrAnalyticsExcel === 'function') {
        window.NP_V35_EXCEL.exportOmrAnalyticsExcel();
      } else {
        clickNativeOmrTab(['xuất kết quả', 'xuất', 'thống kê']);
      }
    };
  }

  function renderPersistentOmrBottomBar(show) {
    let bar = document.getElementById('v35-omr-persistent-bar');
    if (!show || STATE.fsOpen) {
      if (bar) bar.style.display = 'none';
      return;
    }
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'v35-omr-persistent-bar';
      bar.className = 'v35-omr-bottom-bar no-print';
      bar.innerHTML = `
        <button type="button" class="v35-obb-btn" id="v35-pb-home">${ICO.home}<span>Trang chủ</span></button>
        <button type="button" class="v35-obb-btn" id="v35-pb-list">${ICO.list}<span>Đã chấm</span><span class="v35-obb-badge v35-scan-count-val" style="display:none;">0</span></button>
        <div class="v35-obb-center-wrap">
          <button type="button" class="v35-obb-scan-fab" id="v35-pb-scan" title="Quét phiếu toàn màn hình">${ICO.scan}</button>
        </div>
        <button type="button" class="v35-obb-btn" id="v35-pb-cfg">${ICO.settings}<span>Cài đặt</span></button>
        <button type="button" class="v35-obb-btn" id="v35-pb-exp">${ICO.exportIco}<span>Xuất KQ</span></button>
      `;
      document.body.appendChild(bar);

      bar.querySelector('#v35-pb-home').onclick = () => {
        STATE.showingCamCfgTab = false;
        const backBtn = [...document.querySelectorAll('button')].find((b) => /quay lại|danh sách kỳ/i.test(b.textContent || ''));
        if (backBtn) backBtn.click();
        else clickNativeOmrTab(['chấm bài', 'camera', 'quét']);
      };
      bar.querySelector('#v35-pb-list').onclick = () => clickNativeOmrTab(['bài đã chấm', 'đã chấm']);
      bar.querySelector('#v35-pb-scan').onclick = openFullscreenScanner;
      bar.querySelector('#v35-pb-cfg').onclick = () => {
        const cfgTab = document.getElementById('v35-tab-cam-cfg');
        if (cfgTab) cfgTab.click();
      };
      bar.querySelector('#v35-pb-exp').onclick = () => clickNativeOmrTab(['xuất kết quả', 'xuất', 'thống kê']);
    }
    bar.style.display = 'grid';
    updateFsBadges();
  }

  function enhanceOmrScreen() {
    restructureOmrSessionModal();

    if (!isInsideOmrModule()) {
      renderPersistentOmrBottomBar(false);
      return;
    }

    const tabsBar = findOmrTabsContainer();
    if (!tabsBar) {
      renderPersistentOmrBottomBar(false);
      return;
    }

    // 1. Gắn tab "Cấu hình Camera" ngang hàng các tab hiện có
    if (!tabsBar.querySelector('#v35-tab-cam-cfg')) {
      const cfgTab = document.createElement('button');
      cfgTab.type = 'button';
      cfgTab.id = 'v35-tab-cam-cfg';
      cfgTab.className = 'class-pill';
      cfgTab.innerHTML = `<span style="display:inline-flex;align-items:center;gap:5px;"><span style="width:15px;height:15px;display:inline-flex;">${ICO.settings}</span>Cấu hình Camera</span>`;
      tabsBar.appendChild(cfgTab);

      // Khi bấm tab khác của hệ thống -> tắt trạng thái tab Cấu hình Camera
      tabsBar.querySelectorAll('button:not(#v35-tab-cam-cfg)').forEach((b) => {
        b.addEventListener('click', () => {
          STATE.showingCamCfgTab = false;
          cfgTab.classList.remove('active');
        });
      });

      cfgTab.onclick = () => {
        STATE.showingCamCfgTab = true;
        tabsBar.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === cfgTab));
        const bodyHost = tabsBar.nextElementSibling;
        if (bodyHost) renderCamConfigPanel(bodyHost);
      };
    }

    // 2. Nếu đang ở tab "Chấm bài Camera" -> thay khung camera cũ bằng giao diện 3 hàng tác vụ Vector SVG
    const activeTab = tabsBar.querySelector('button.active');
    const activeTxt = (activeTab?.textContent || '').toLowerCase();
    const isCameraTab = !STATE.showingCamCfgTab && (activeTxt.includes('camera') || activeTxt.includes('quét') || activeTxt.includes('chấm bài'));

    if (isCameraTab) {
      const bodyHost = tabsBar.nextElementSibling;
      if (bodyHost && !bodyHost.querySelector('.v35-omr-hub')) {
        renderCameraThreeRowHub(bodyHost);
      }
    }

    renderPersistentOmrBottomBar(true);
  }

  // ===================================================================
  // 8. KHỞI CHẠY & ĐỒNG BỘ MƯỢT
  // ===================================================================
  let tDebounce = null;
  function scheduleEnhance() {
    clearTimeout(tDebounce);
    tDebounce = setTimeout(enhanceOmrScreen, 110);
  }

  function boot() {
    injectStyles();
    hookRpcForOmrState();
    scheduleEnhance();

    const obs = new MutationObserver((muts) => {
      for (const m of muts) {
        const t = m.target;
        if (t && t.closest && t.closest('#v35-fs-overlay, #v35-omr-persistent-bar, #v35-ghost-dock, .toast-container')) return;
      }
      hookRpcForOmrState();
      scheduleEnhance();
    });
    obs.observe(document.getElementById('app') || document.body, { childList: true, subtree: true });

    const modalRoot = document.getElementById('modal-root');
    if (modalRoot) {
      new MutationObserver(() => restructureOmrSessionModal()).observe(modalRoot, { childList: true, subtree: true });
    }
  }

  window.NP_V35_OMR_PRO = {
    __loaded: true,
    version: '3.5',
    openFullscreenScanner,
    closeFullscreenScanner,
    exportAllGradedSheetsPdf,
    getConfig: () => Object.assign({}, STATE.camCfg),
    getCurrentSession: () => getActiveSessionInfo(),
    getCurrentScans: () => STATE.scans.slice(),
    getAllStudents: async () => await ensureStudentsLoaded(),
    getSessions: () => STATE.sessions.slice()
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
