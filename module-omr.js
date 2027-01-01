// =====================================================================
// NGỌC PHÚ PHYSICS — v4.9 Pro: module-omr.js (4 Tab Ngang Hàng + Import 48 Mã Đề Excel/Word/PDF + Offline 100%)
// Giao diện Chấm Phiếu Camera OMR Chuẩn QM 2025 - CV 1239:
// 1. Tự nạp omr-sheet-cv1239.js, omr-engine.js & omr-cam-export.js (v4.0)
// 2. Tạo/Cấu hình kỳ chấm phân cấp 3 khối màu (Phần I -> II -> III),
//    đủ 17 môn GDPT 2018 & công tắc định danh (Tự động / SBD 8 số / vnEdu)
// 3. Hub 6 mục 2x3 vừa trọn 1 màn hình điện thoại; Camera 4 khóa + giữ 3s
// 4. Danh sách Bài đã chấm gọn 7-8 em/màn hình + Nhấn giữ chọn hàng loạt
//    -> Chia sẻ 1 file PDF gộp lên Zalo/Drive, ZIP hoặc Ảnh
// 5. Sửa tay đủ 4 phần (gồm Phần II Đúng/Sai) + Đồ thị Phổ điểm SVG
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  function loadScriptOnce(src, checkFn) {
    if (checkFn()) return Promise.resolve(true);
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => (checkFn() ? resolve(true) : reject(new Error(`Không khởi tạo được ${src}.`)));
      s.onerror = () => reject(new Error(`Chưa tìm thấy tệp ${src} trên GitHub.`));
      document.head.appendChild(s);
    });
  }

  const ensureSheet = () => loadScriptOnce('omr-sheet-cv1239.js?v=5.1', () => !!NP.CV1239);
  const ensureEngine = () => loadScriptOnce('omr-engine.js?v=6.4', () => !!NP.OMR);
  const ensureCamExp = () => loadScriptOnce('omr-cam-export.js?v=6.4', () => !!NP.OMR_CAM);

  const OMR_UI = {
    view: 'list', // 'list' | 'hub' | 'keys' | 'camera' | 'results' | 'stats' | 'config'
    sessions: [],
    curSession: null,
    results: [],
    selectedIds: new Set(),
    selectMode: false,
    activeKeyCode: '',
    filterMode: 'all',
    filterClass: 'all',
    sortMode: 'newest',
    forcedExamCode: '',
    camCfg: null,
    selectedBin: -1,
    keysDirty: false,
    statsScaleMode: 'auto',
    container: null
  };
  const PIN_SESS_KEY = 'np_pinned_omr_session_v46';
  function setPinnedSession(sess) {
    if (!sess || !sess.id) return;
    try { localStorage.setItem(PIN_SESS_KEY, JSON.stringify({ id: sess.id, title: sess.title || '' })); } catch (e) {}
  }
  function getPinnedSession() {
    try { return JSON.parse(localStorage.getItem(PIN_SESS_KEY) || 'null'); } catch (e) { return null; }
  }

  function injectOmrStyles() {
    if (document.getElementById('omr-v4-style')) return;
    const st = document.createElement('style');
    st.id = 'omr-v4-style';
    st.textContent = `
      /* Phân cấp 3 khối màu Tạo & Cấu hình kỳ chấm */
      .omr-hier-wrap { display:flex; flex-direction:column; gap:8px; margin:8px 0 10px; }
      .omr-hier-card { border:1px solid var(--border); border-left:4px solid var(--primary); border-radius:11px; background:var(--bg-soft-light); padding:9px 11px; }
      .omr-hier-card.p2 { border-left-color:#6366F1; background:rgba(99,102,241,0.06); }
      .omr-hier-card.p3 { border-left-color:#D97706; background:rgba(245,158,11,0.08); }
      .omr-hier-head { display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:7px; flex-wrap:wrap; }
      .omr-hier-title { font-size:12.5px; font-weight:800; color:var(--text-main); }
      .omr-hier-pts { font-size:11.5px; font-weight:800; padding:2px 8px; border-radius:999px; background:var(--surface); border:1px solid var(--border); color:var(--primary-hover); }
      .omr-hier-sub { padding-left:11px; border-left:2px dashed var(--border-strong); margin-left:3px; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px 8px; }
      .omr-hier-sub.cols-4 { grid-template-columns:repeat(4,minmax(0,1fr)); margin-top:7px; }
      .omr-hier-field label { display:block; font-size:11px; font-weight:700; color:var(--text-sub); margin-bottom:2px; }
      .omr-hier-field input { height:34px !important; padding:4px 8px !important; font-size:13px !important; font-weight:700; text-align:center; }
      .omr-hier-total { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; padding:8px 11px; border-radius:10px; background:var(--bg-main); border:1px solid var(--border-strong); font-size:12.5px; font-weight:700; }

      /* 3 Thẻ tác vụ Camera Vector SVG gọn */
      .omr-act-list { display:flex; flex-direction:column; gap:8px; margin-bottom:12px; }
      .omr-act-card { display:flex; align-items:center; gap:12px; width:100%; padding:12px 13px; border-radius:14px; border:1.5px solid var(--border); background:var(--surface); cursor:pointer; text-align:left; transition:transform .14s, border-color .14s; }
      .omr-act-card.hero { border-color:var(--primary); background:linear-gradient(135deg, var(--surface) 0%, var(--bg-soft-light) 100%); }
      .omr-act-card:active { transform:scale(0.99); }
      .omr-act-ico { width:44px; height:44px; border-radius:12px; display:inline-flex; align-items:center; justify-content:center; color:#fff; flex-shrink:0; }
      .omr-act-ico.c1 { background:linear-gradient(135deg, #07A4B5, #0284C7); }
      .omr-act-ico.c2 { background:linear-gradient(135deg, #6366F1, #8B5CF6); }
      .omr-act-ico.c3 { background:linear-gradient(135deg, #059669, #10B981); }

      /* Danh sách Bài đã chấm mật độ cao chuẩn App (7-8 em/màn hình) */
      .omr-sel-bar { position:sticky; top:52px; z-index:95; display:flex; align-items:center; justify-content:space-between; gap:6px; padding:8px 10px; border-radius:11px; background:#0F172A; color:#fff; margin-bottom:8px; box-shadow:0 6px 18px rgba(15,23,42,0.28); }
      .omr-sel-bar button { border:none; background:rgba(255,255,255,0.12); color:#fff; padding:6px 10px; border-radius:8px; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px; }
      .omr-sel-bar button.primary { background:var(--primary); }
      .omr-sel-bar button.danger { background:#DC2626; color:#fff; }
      .omr-res-toolbar { flex-wrap:wrap !important; }
      .omr-row-chk-wrap { display:flex; align-items:center; justify-content:center; padding:4px 6px 4px 2px; flex-shrink:0; }
      .omr-row-chk { width:19px; height:19px; accent-color:var(--primary); cursor:pointer; margin:0; }
      .v53-essay-tbl { width:100%; border-collapse:collapse; font-size:13px; }
      .v53-essay-tbl th, .v53-essay-tbl td { padding:7px 8px; border-bottom:1px solid var(--border); text-align:left; vertical-align:middle; }
      .v53-essay-tbl th { background:var(--bg-main); font-size:12px; color:var(--text-sub); position:sticky; top:0; z-index:2; }
      .v53-essay-inp { width:78px !important; padding:5px 7px !important; text-align:center; font-weight:800; font-size:13.5px !important; }
      .omr-res-toolbar { display:flex; align-items:center; gap:6px; margin-bottom:8px; flex-wrap:nowrap; }
      .omr-res-toolbar select { padding:6px 8px !important; font-size:12.5px !important; height:36px; flex:1; min-width:0; }
      .omr-res-list { border:1px solid var(--border); border-radius:12px; overflow:hidden; background:var(--surface); }
      .omr-res-row { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:7px 10px; border-bottom:1px solid var(--border); cursor:pointer; user-select:none; -webkit-user-select:none; -webkit-touch-callout:none; transition:background .14s; }
      .omr-res-row:last-child { border-bottom:none; }
      .omr-res-row.selected { background:rgba(7,164,181,0.22) !important; }
      .omr-res-left { display:flex; flex-direction:column; gap:2px; flex:1; min-width:0; }
      .omr-res-crop { height:42px; width:100%; max-width:210px; object-fit:cover; object-position:left center; border-radius:5px; border:1px solid var(--border); background:#f8fafc; pointer-events:none; display:block; }
      .omr-res-name { font-size:12.2px; font-weight:800; color:var(--text-main); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .omr-res-name.warn { color:var(--accent-warm-text); }
      .omr-res-right { text-align:right; flex-shrink:0; min-width:108px; line-height:1.25; }
      .omr-res-sbd { font-size:11.5px; color:var(--text-sub); font-family:ui-monospace,monospace; font-weight:700; }
      .omr-res-code { font-size:11.5px; color:var(--text-sub); }
      .omr-res-score { font-size:16px; font-weight:900; color:var(--primary-hover); }

      /* Camera toàn màn hình 100dvh & Thẻ giữ kết quả chép điểm */
      .omr-fs-ov { position:fixed; inset:0; z-index:420; background:#030712; display:flex; flex-direction:column; overflow:hidden; user-select:none; -webkit-user-select:none; }
      .omr-fs-vid { position:absolute; inset:0; width:100%; height:100%; object-fit:contain; background:#000; }
      .omr-fs-lens-row { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
      .omr-fs-lens { padding:3px 9px; border-radius:999px; border:1px solid rgba(255,255,255,0.34); background:rgba(15,23,42,0.75); color:#E2E8F0; font-size:11px; font-weight:800; cursor:pointer; }
      .omr-fs-lens.active { background:#FACC15; color:#0F172A; border-color:#FACC15; }
      .omr-fs-hud { position:relative; z-index:10; padding:max(10px, env(safe-area-inset-top)) 12px 8px; background:linear-gradient(180deg, rgba(3,7,18,0.88) 0%, rgba(3,7,18,0) 100%); display:flex; flex-direction:column; gap:6px; }
      .omr-fs-top { display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; }
      .omr-fs-pill { display:inline-flex; align-items:center; gap:5px; padding:4px 10px; border-radius:999px; background:rgba(15,23,42,0.82); border:1px solid rgba(255,255,255,0.22); color:#fff; font-size:11.8px; font-weight:800; }
      .omr-fs-pill.ok { background:rgba(22,163,74,0.92); border-color:#86EFAC; }
      .omr-fs-pill.warn { background:rgba(217,119,6,0.94); border-color:#FDE68A; }
      .omr-fs-stage { position:relative; z-index:5; flex:1; display:flex; align-items:center; justify-content:center; padding:4px 12px 78px; pointer-events:none; }
      .omr-fs-guide { position:relative; height:min(73vh, calc(92vw * 1.410)); width:min(92vw, calc(73vh / 1.410)); border:1.5px dashed rgba(255,255,255,0.5); border-radius:10px; box-shadow:0 0 0 2000px rgba(3,7,18,0.45); }
      .omr-fs-c { position:absolute; width:22%; height:16%; border:3px solid rgba(248,250,252,0.88); border-radius:9px; transition:border-color .14s, background .14s; }
      .omr-fs-c.tl { top:1.5%; left:1.5%; } .omr-fs-c.tr { top:1.5%; right:1.5%; }
      .omr-fs-c.bl { bottom:1.5%; left:1.5%; } .omr-fs-c.br { bottom:1.5%; right:1.5%; }
      .omr-fs-c::after { content:''; position:absolute; width:10px; height:10px; border-radius:2px; border:1.5px solid rgba(255,255,255,0.75); }
      .omr-fs-c.tl::after { top:26%; left:20%; } .omr-fs-c.tr::after { top:26%; right:20%; }
      .omr-fs-c.bl::after { bottom:26%; left:20%; } .omr-fs-c.br::after { bottom:26%; right:20%; }
      .omr-fs-c.hit { border-color:#22C55E; background:rgba(34,197,94,0.22); box-shadow:0 0 12px rgba(34,197,94,0.6); }
      .omr-fs-c.hit::after { border-color:#22C55E; background:#22C55E; }
      .omr-fs-c.inferred { border-color:#F59E0B; border-style:dashed; background:rgba(245,158,11,0.16); box-shadow:0 0 10px rgba(245,158,11,0.5); }
      .omr-fs-c.inferred::after { border-color:#F59E0B; background:rgba(245,158,11,0.7); }
      .omr-fs-ar { position:absolute; inset:0; width:100%; height:100%; z-index:4; pointer-events:none; }
      .omr-fs-focus-ring { position:fixed; z-index:7; width:64px; height:64px; margin:-32px 0 0 -32px; border:2px solid #FACC15; border-radius:12px; pointer-events:none; opacity:0; transform:scale(1.35); }
      .omr-fs-focus-ring.show { animation:npFocusPulse 0.65s ease-out forwards; }
      @keyframes npFocusPulse { 0% { opacity:0.95; transform:scale(1.35); } 45% { opacity:1; transform:scale(0.95); } 100% { opacity:0; transform:scale(1.0); } }
      .omr-fs-bar { position:absolute; left:50%; bottom:max(12px, env(safe-area-inset-bottom)); transform:translateX(-50%); width:min(480px, calc(100vw - 20px)); height:60px; border-radius:999px; background:rgba(15,23,42,0.94); border:1px solid rgba(255,255,255,0.18); display:grid; grid-template-columns:1fr 1fr 70px 1fr 1fr; align-items:center; padding:0 8px; z-index:20; }
      .omr-fs-btn { border:none; background:transparent; color:rgba(255,255,255,0.86); display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; font-size:10.5px; font-weight:700; cursor:pointer; }
      .omr-fs-btn.on { color:#FDE047; }
      .omr-fs-snap { width:58px; height:58px; border-radius:50%; border:3.5px solid #fff; background:linear-gradient(135deg, #07A4B5, #4F46E5); color:#fff; display:inline-flex; align-items:center; justify-content:center; cursor:pointer; transform:translateY(-10px); box-shadow:0 8px 22px rgba(7,164,181,0.5); margin:0 auto; }
      .omr-hold-card { position:absolute; inset:0; z-index:35; background:rgba(3,7,18,0.78); backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; padding:16px; }
      .omr-hold-box { width:100%; max-width:390px; background:#fff; color:#18223A; border-radius:20px; padding:18px 18px 14px; box-shadow:0 20px 50px rgba(0,0,0,0.5); text-align:center; }
      .omr-hold-score { font-size:46px; font-weight:900; line-height:1.05; color:#DC2626; margin:4px 0; }
      .omr-hold-name { font-size:18px; font-weight:900; color:#0F172A; margin-top:6px; }
      .omr-hold-prog { height:6px; border-radius:99px; background:#E2E8F0; overflow:hidden; margin:12px 0; }
      .omr-hold-fill { height:100%; background:linear-gradient(90deg, #07A4B5, #10B981); width:100%; transform-origin:left; }

      /* Khung 4 Tab ngang hàng trên 1 dòng chuẩn Super-App (giống app Thi đua Chi đoàn) */
      .omr-cmd-shell { background:var(--surface); border:1.5px solid var(--border-strong); border-radius:18px; padding:11px; margin-bottom:12px; box-shadow:var(--shadow-card); }
      .omr-cmd-head { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:9px; flex-wrap:wrap; }
      .omr-cmd-title { display:inline-flex; align-items:center; gap:6px; font-size:13.5px; font-weight:900; color:var(--text-main); text-transform:uppercase; letter-spacing:.02em; }
      .omr-cmd-tabs { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:7px; }
      .omr-cmd-tab { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:5px; padding:10px 4px; border-radius:13px; border:1.5px solid var(--border-strong); background:var(--surface); color:var(--text-main); font-size:12px; font-weight:800; cursor:pointer; text-align:center; position:relative; transition:all .15s ease; }
      .omr-cmd-tab:hover { border-color:var(--primary); background:var(--bg-soft-light); }
      .omr-cmd-tab.active { background:var(--grad-btn); border-color:transparent; color:#fff; box-shadow:0 6px 16px rgba(7,164,181,0.28); }
      .omr-cmd-tab svg { width:20px; height:20px; stroke:currentColor; fill:none; stroke-width:2; }
      .omr-cmd-badge { position:absolute; top:4px; right:5px; min-width:17px; height:17px; padding:0 4px; border-radius:999px; background:var(--primary); color:#fff; font-size:10px; font-weight:800; display:inline-flex; align-items:center; justify-content:center; }
      .omr-cmd-tab.active .omr-cmd-badge { background:rgba(255,255,255,0.26); color:#fff; }
      .omr-sess-strip { display:flex; align-items:center; justify-content:space-between; gap:7px; margin-top:9px; padding-top:9px; border-top:1px dashed var(--border-strong); flex-wrap:wrap; }
      .omr-sub-pills { display:flex; align-items:center; gap:5px; flex-wrap:wrap; }
      .omr-sub-pill { display:inline-flex; align-items:center; gap:4px; padding:5px 10px; border-radius:999px; border:1px solid var(--border-strong); background:var(--bg-main); color:var(--text-main); font-size:11.8px; font-weight:700; cursor:pointer; }
      .omr-sub-pill.active { background:var(--bg-soft); border-color:var(--primary); color:var(--primary-deep); font-weight:800; }
      .omr-sub-pill svg { width:13px; height:13px; }
      @media (max-width: 440px) { .omr-cmd-tab { padding:8px 2px; font-size:11px; gap:4px; } .omr-cmd-tab svg { width:18px; height:18px; } }
      .omr-cmd-tab.is-scan-hero:not(.active) { border-color:var(--primary); color:var(--primary-hover); background:var(--bg-soft-light); }
      .omr-p1-vert-grid { display:grid; grid-auto-flow:column; grid-template-rows:repeat(var(--p1-rows, 6), auto); grid-auto-columns:minmax(0, 1fr); gap:8px 10px; margin-bottom:16px; }
      @media (min-width: 980px) { .omr-p1-vert-grid.has-many { grid-template-rows:repeat(var(--p1-rows-lg, 6), auto); } }
      .omr-p1-row { display:flex; align-items:center; justify-content:space-between; gap:6px; padding:6px 8px; border:1.5px solid var(--border); border-radius:11px; background:var(--bg-main); }
      .omr-p1-num { min-width:26px; font-size:15px; font-weight:900; color:var(--text-main); text-align:right; flex-shrink:0; }
      .omr-p1-btns { display:grid; grid-template-columns:repeat(4, 1fr); gap:5px; flex:1; max-width:176px; }
      .omr-p1-btn { height:36px; min-width:34px; border-radius:9px; border:1.5px solid var(--border-strong); background:var(--surface); color:var(--text-main); font-size:15px; font-weight:900; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; transition:transform .1s ease, background .12s ease; }
      .omr-p1-btn:active { transform:scale(0.93); }
      .omr-p1-btn.answered { background:var(--grad-btn); color:#FFFFFF; border-color:transparent; box-shadow:0 3px 10px rgba(7,164,181,0.28); }
      @media (max-width: 440px) {
        .omr-p1-vert-grid { gap:6px 7px; } .omr-p1-row { padding:5px 6px; gap:4px; }
        .omr-p1-num { min-width:21px; font-size:13.8px; } .omr-p1-btns { gap:3.5px; }
        .omr-p1-btn { height:34px; min-width:28px; font-size:14.2px; }
      }
      .omr-p2-btn { height:38px; border-radius:9px; font-size:13.5px; font-weight:900; cursor:pointer; border:1.5px solid var(--border-strong); background:var(--surface); color:var(--text-main); }
      .omr-p2-btn.is-t { background:#16A34A; border-color:#15803D; color:#FFFFFF; }
      .omr-p2-btn.is-f { background:#EA580C; border-color:#C2410C; color:#FFFFFF; }
      .omr-p3-card { padding:8px 9px; border:1.5px solid var(--border); border-radius:11px; background:var(--bg-main); }
      .omr-p3-inp { height:40px !important; font-size:16.5px !important; font-weight:900 !important; text-align:center; letter-spacing:0.06em; }
      .omr-p3-qkeys { display:flex; gap:5px; margin-top:6px; justify-content:center; }
      .omr-p3-qk { flex:1; height:28px; border-radius:7px; border:1px solid var(--border-strong); background:var(--surface); color:var(--text-main); font-size:13.5px; font-weight:900; cursor:pointer; }
      .omr-p3-qk:active { background:var(--bg-soft); }
      .omr-code-dot { display:inline-block; width:7px; height:7px; border-radius:50%; margin-left:4px; vertical-align:middle; }
      .omr-code-dot.ok { background:#22C55E; } .omr-code-dot.miss { background:#F59E0B; }
      .omr-cloud-bar { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:10px 12px; margin-bottom:10px; border-radius:12px; border:1px solid var(--border-strong); background:var(--bg-soft-light); }
      .omr-cloud-bar.is-warn { border-color:#F59E0B; background:#FFFBEB; }
      .omr-cloud-info { display:flex; align-items:flex-start; gap:9px; flex:1; min-width:220px; }
      .omr-cloud-ico { width:34px; height:34px; border-radius:10px; display:flex; align-items:center; justify-content:center; flex-shrink:0; background:var(--surface); color:var(--primary-hover); border:1px solid var(--border); }
      .omr-cloud-bar.is-warn .omr-cloud-ico { color:#B45309; border-color:#FCD34D; }
      .omr-cloud-title { font-size:13px; font-weight:800; color:var(--text-main); line-height:1.3; display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
      .omr-cloud-sub { font-size:12px; color:var(--text-sub); line-height:1.4; margin-top:2px; }
      .omr-cloud-acts { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
      @media (max-width: 560px) { .omr-cloud-acts { width:100%; } .omr-cloud-acts .btn { flex:1; justify-content:center; } }
    `;
    document.head.appendChild(st);
  }

  function getSessionScaleInfo(sess, results = []) {
    const st = getStruct(sess);
    const mx = NP.OMR?.calcMaxScores ? NP.OMR.calcMaxScores(st) : {
      maxTN: Math.round(((st.p1_count || 0) * (st.p1_pts || 0.25) + (st.p2_count || 0) * ((st.p2_scale && st.p2_scale[3]) || 1) + (st.p3_count || 0) * (st.p3_pts || 0.5)) * 100) / 100,
      maxP4: Number(st.p4_max || 0), maxAll: 10
    };
    const hasEssay = mx.maxTN > 0 && mx.maxTN < 9.95 && mx.maxP4 > 0.05;
    const anyP4 = (results || []).some((r) => Number(r.score_p4 || 0) > 0);
    const gradingMode = st.grading_mode || 'tn_only'; // Mặc định: 'tn_only' (Chỉ tính phần Trắc nghiệm)
    let includeEssay = false;
    if (hasEssay) {
      if (gradingMode === 'with_essay') includeEssay = true;
      else if (gradingMode === 'tn_only') includeEssay = false;
      else includeEssay = anyP4;
    }
    const activeMax = hasEssay ? (includeEssay ? (mx.maxAll || 10) : mx.maxTN) : (mx.maxAll || mx.maxTN || 10);
    return { maxTN: mx.maxTN, maxP4: mx.maxP4, maxAll: mx.maxAll || 10, hasEssay, anyP4, gradingMode, includeEssay, activeMax };
  }
  function getEffectiveScore(rec, scaleInfo) {
    const p4 = Math.max(0, Number(rec?.score_p4 || 0));
    const tot = Number(rec?.total_score || 0);
    if (scaleInfo && scaleInfo.hasEssay && !scaleInfo.includeEssay && p4 > 0) {
      return Math.max(0, Math.round((tot - p4) * 100) / 100);
    }
    return Math.round(tot * 100) / 100;
  }
  function formatScoreWithDenom(score, recP4, scaleInfo) {
    const p4 = Math.max(0, Number(recP4 || 0));
    let sc = Number(score || 0);
    if (scaleInfo && scaleInfo.hasEssay && !scaleInfo.includeEssay && p4 > 0) {
      sc = Math.max(0, Math.round((sc - p4) * 100) / 100);
    }
    const denom = (scaleInfo && scaleInfo.hasEssay && !scaleInfo.includeEssay)
      ? scaleInfo.maxTN
      : ((scaleInfo && scaleInfo.hasEssay && p4 <= 0 && scaleInfo.gradingMode === 'auto') ? scaleInfo.maxTN : (scaleInfo?.maxAll || 10));
    return `${sc.toFixed(2).replace(/\.00$/, '')} / ${String(denom).replace(/\.00$/, '')}`;
  }
  function setKeysDirty(flag) {
    OMR_UI.keysDirty = !!flag;
    const saveBtn = document.getElementById('btn-save-keys');
    if (saveBtn) saveBtn.classList.toggle('v51-save-shimmer', OMR_UI.keysDirty);
    window.dispatchEvent(new CustomEvent('np:dirty-changed', { detail: { dirty: OMR_UI.keysDirty } }));
  }
  function isCodeKeyComplete(kObj, st) {
    if (!kObj) return false;
    const c1 = Object.keys(kObj.p1 || {}).filter((k) => !!kObj.p1[k]).length;
    const c2 = Object.keys(kObj.p2 || {}).filter((k) => ['a', 'b', 'c', 'd'].every((s) => kObj.p2[k]?.[s] === true || kObj.p2[k]?.[s] === false)).length;
    const c3 = Object.keys(kObj.p3 || {}).filter((k) => String(kObj.p3[k] || '').trim() !== '').length;
    return c1 >= (st.p1_count || 0) && c2 >= (st.p2_count || 0) && c3 >= (st.p3_count || 0);
  }
  function defaultStructure() {
    return {
      parts: ['I', 'II', 'III', 'IV'],
      p1_count: 12, p1_pts: 0.25,
      p2_count: 2, p2_scale: [0.25, 0.5, 0.75, 1.0],
      p3_count: 4, p3_pts: 0.5,
      p4_max: 3.0, scan_sbd: true, id_mode: 'auto', grading_mode: 'tn_only'
    };
  }

  function getStruct(sess) {
    const s = Object.assign(defaultStructure(), (sess && sess.structure_config) || {});
    if (sess && sess.id_mode) s.id_mode = sess.id_mode;
    return s;
  }

  function getIdModeLabel(mode) {
    if (mode === 'sbd') return 'SBD 8 số riêng (Giữa kỳ / Cuối kỳ)';
    if (mode === 'vnedu') return '8 số cuối mã vnEdu (Thường xuyên)';
    return 'Tự động (SBD 8 số & 8 số cuối vnEdu)';
  }

  function getSessionsCacheKey() {
    return 'np_omr_sessions_cache_v552_' + (NP.state?.session?.user?.id || 'default');
  }
  function getResultsCacheKey(sessionId) {
    return 'np_omr_results_cache_v552_' + String(sessionId || 'x');
  }
  function saveSessionsCache(list) {
    try {
      if (!Array.isArray(list)) return;
      localStorage.setItem(getSessionsCacheKey(), JSON.stringify({ ts: Date.now(), sessions: list }));
    } catch (e) {}
  }
  function loadSessionsCache() {
    try {
      const raw = JSON.parse(localStorage.getItem(getSessionsCacheKey()) || 'null');
      return Array.isArray(raw?.sessions) ? raw.sessions : [];
    } catch (e) { return []; }
  }
  function saveResultsCache(sessionId, list) {
    try {
      if (!sessionId || !Array.isArray(list)) return;
      const slim = list.map((r) => {
        const c = Object.assign({}, r);
        if (c.image_url && String(c.image_url).startsWith('data:')) c.image_url = '';
        if (c.name_crop_url && String(c.name_crop_url).startsWith('data:')) c.name_crop_url = '';
        return c;
      });
      localStorage.setItem(getResultsCacheKey(sessionId), JSON.stringify({ ts: Date.now(), results: slim }));
    } catch (e) {}
  }
  function loadResultsCache(sessionId) {
    try {
      const raw = JSON.parse(localStorage.getItem(getResultsCacheKey(sessionId)) || 'null');
      return Array.isArray(raw?.results) ? raw.results : [];
    } catch (e) { return []; }
  }

  async function loadSessions() {
    if (navigator.onLine !== false && NP.sb && !NP.state?.isOfflineMode) {
      try {
        const res = await NP.rpc('rpc_omr_list_sessions', { p_token: NP.state.session.token }, 10000);
        OMR_UI.sessions = res.sessions || [];
        saveSessionsCache(OMR_UI.sessions);
        return OMR_UI.sessions;
      } catch (e) {
        const cached = loadSessionsCache();
        if (cached.length) {
          OMR_UI.sessions = cached;
          return OMR_UI.sessions;
        }
        throw e;
      }
    }
    const cached = loadSessionsCache();
    OMR_UI.sessions = cached;
    return OMR_UI.sessions;
  }

  async function loadResults(sessionId) {
    let cloudList = [];
    if (navigator.onLine !== false && NP.sb && !NP.state?.isOfflineMode) {
      try {
        const res = await NP.rpc('rpc_omr_get_results', {
          p_token: NP.state.session.token,
          p_session_id: sessionId
        }, 9000);
        cloudList = res.results || [];
        saveResultsCache(sessionId, cloudList);
      } catch (e) {
        const curMem = (OMR_UI.results || []).filter((r) => !r._offline && r.session_id === sessionId);
        cloudList = curMem.length ? curMem : loadResultsCache(sessionId);
      }
    } else {
      const curMem = (OMR_UI.results || []).filter((r) => !r._offline && r.session_id === sessionId);
      cloudList = curMem.length ? curMem : loadResultsCache(sessionId);
    }
    const offList = NP.OMR_CAM?.loadOfflineResults ? NP.OMR_CAM.loadOfflineResults(sessionId) : [];
    const seen = new Set(cloudList.map((x) => x.id));
    OMR_UI.results = [...offList.filter((x) => !seen.has(x.id)), ...cloudList];
    if (navigator.onLine !== false && NP.OMR?.ImageVault?.pruneExpiredCloudImages && OMR_UI.results.length) {
      NP.OMR.ImageVault.pruneExpiredCloudImages(sessionId, OMR_UI.results, 7).catch(() => {});
    }
    return OMR_UI.results;
  }

  async function syncSessionOfflineNow(sessionId) {
    if (!NP.OMR_CAM?.syncOfflineResults) return 0;
    const pend = NP.OMR_CAM.loadOfflineResults(sessionId);
    if (!pend.length) return 0;
    NP.toast(`Đang đồng bộ ${pend.length} bài chấm Offline...`, 'info');
    const r = await NP.OMR_CAM.syncOfflineResults(sessionId);
    if (r.synced > 0) {
      NP.toast(`Đã đồng bộ xong ${r.synced} bài lên máy chủ!`, 'success');
      if (OMR_UI.curSession) await loadResults(OMR_UI.curSession.id);
      renderCurrentView();
    } else if (r.remaining > 0) {
      NP.toast('Mạng đang yếu — bài vẫn lưu an toàn trong máy.', 'warn');
    }
    return r.synced;
  }

  function buildOfflineBannerHtml(sessionId) {
    const cnt = NP.OMR_CAM?.loadOfflineResults ? NP.OMR_CAM.loadOfflineResults(sessionId).length : 0;
    if (!cnt) return '';
    return `<div class="info-banner warm" style="align-items:center; justify-content:space-between; flex-wrap:wrap; margin-bottom:10px;">
      <div><strong>${cnt} bài chấm Offline</strong> đang lưu an toàn trong máy, chờ đẩy lên đám mây.</div>
      <button type="button" class="btn btn-primary btn-sm" id="btn-omr-sync-off">${NP.icon('refresh', 'ico-sm')} Đồng bộ ngay</button>
    </div>`;
  }


  // ===================================================================
  // BỘ NHẬP HÀNG LOẠT 24–48 MÃ ĐỀ TỪ EXCEL (.XLSX/.XLS), WORD (.DOCX), PDF
  // ===================================================================
  function normCodeTok(raw) {
    const s = String(raw ?? '').normalize('NFC').trim();
    if (!s) return '';
    const m = s.match(/^(?:m[aã]\s*(?:đ[ềe]|de)?\s*[:.#\-]?\s*)?(\d{3,4})$/i);
    if (!m) return '';
    return m[1].padStart(4, '0');
  }

  function parseSingleTfToken(raw) {
    const s = String(raw ?? '').normalize('NFC').trim().toLowerCase()
      .replace(/^[\s:.)=\-\u2013\u2014]+|[\s,;.)=\-\u2013\u2014]+$/g, '');
    if (!s) return null;
    if (/^(?:đúng|dung|true|đ|d|t)$/.test(s)) return true;
    if (/^(?:sai|false|s|f)$/.test(s)) return false;
    return null;
  }

  function parseTfCell(raw) {
    const src = String(raw ?? '').normalize('NFC').trim();
    if (!src) return null;
    const low = src.toLowerCase();

    // 1. V6.5.3: Hỗ trợ dạng có nhãn a, b, c, d: "a-Đ b-S c-Đ d-Đ", "a) Đ, b) S, c) Đ, d) Đ", "a: Đúng; b: Sai...", "a-D b-S c-D d-D"
    //    (Không dùng \b sau chữ "đ" vì JS \b chỉ nhận ASCII; yêu cầu đủ cả 4 ý a, b, c, d để không nhầm với d-s-d-d!)
    const labeled = {};
    const reLbl = /(?:^|[\s,;/|.\-\u2013\u2014(])([a-d])(?:\s*[:.)=\-\u2013\u2014]\s*|\s+)(đúng|dung|sai|true|false|[đsdtf])(?=$|[\s,;/|.)\-\u2013\u2014])/g;
    let m;
    while ((m = reLbl.exec(low)) !== null) {
      const k = m[1], v = m[2];
      labeled[k] = (v === 'đúng' || v === 'dung' || v === 'true' || v === 'đ' || v === 'd' || v === 't');
    }
    if (Object.keys(labeled).length === 4) {
      return { a: labeled.a, b: labeled.b, c: labeled.c, d: labeled.d };
    }

    // 2. Dạng 4 từ đầy đủ không nhãn: "Đúng, Sai, Đúng, Đúng" / "True - False - True - True"
    const words = low.split(/[\s,;/|\-\u2013\u2014]+/).filter(Boolean);
    if (words.length === 4) {
      const vals = words.map((w) => parseSingleTfToken(w));
      if (vals.every((v) => v !== null)) {
        return { a: vals[0], b: vals[1], c: vals[2], d: vals[3] };
      }
    }

    // 3. Dạng 4 ký tự truyền thống: "ĐSĐĐ", "DDDS", "Đ Đ S Đ", "D S D D", "d-s-d-d", "TFTT"
    const compact = src.toUpperCase().replace(/[^ĐSDTF]/g, '');
    const nonSepLen = src.replace(/[\s,;/|\-\u2013\u2014.()]+/g, '').length;
    if (compact.length === 4 && nonSepLen === 4) {
      const obj = {};
      ['a', 'b', 'c', 'd'].forEach((sub, i) => { obj[sub] = ['Đ', 'D', 'T'].includes(compact[i]); });
      return obj;
    }
    return null;
  }

  // Phân loại ngữ nghĩa tiêu đề phần (V6.5): Ưu tiên TỰ LUẬN trước để "PHẦN II. PHẦN TỰ LUẬN" không bao giờ bị nhầm thành Đúng-Sai!
  function detectSemanticSection(text) {
    const t = String(text || '').normalize('NFC').trim();
    if (!t) return 0;
    if (/T[ỰU]\s*LU[ẬA]N|PH[ẦA]N\s*(IV|4)\b|B[ƯU][ỚO]C\s*GI[ẢA]I\s*CHI\s*TI[ẾE]T/i.test(t)) return 4;
    if (/TR[ẢA]\s*L[ỜO]I\s*NG[ẮA]N|[ĐD]I[ỀE]N\s*KHUY[ẾE]T|PH[ẦA]N\s*(III|3)\b|^III\.\s*PH[ẦA]N/i.test(t)) return 3;
    if (/[ĐD][ÚU]NG\s*[–\-/\s]+\s*SAI|PH[ẦA]N\s*(II|2)\b|^II\.\s*PH[ẦA]N/i.test(t)) return 2;
    if (/NHI[ỀE]U\s*PH[ƯU][ƠO]NG\s*[ÁA]N|L[ỰU]A\s*CH[ỌO]N|PH[ẦA]N\s*(I|1)\b|^I\.\s*PH[ẦA]N/i.test(t)) {
      if (!/PH[ẦA]N\s*(II|III|IV)/i.test(t)) return 1;
    }
    return 0;
  }

  function parseQHeaderCell(cell) {
    const s = String(cell || '').normalize('NFC').trim();
    if (!s) return null;
    const mSub = s.match(/^(?:c[âa]u\s*|c)?(\d{1,2})\s*[.\-_)]?\s*([a-d])\)?$/i);
    if (mSub) return { qNum: String(parseInt(mSub[1], 10)), sub: mSub[2].toLowerCase() };
    const mQ = s.match(/^(?:c[âa]u\s*|c)?(\d{1,2})(?:\s*\([^)]*\))?\.?$/i);
    if (mQ) {
      const n = parseInt(mQ[1], 10);
      if (n >= 1 && n <= 60) return { qNum: String(n), sub: '' };
    }
    return null;
  }

  // CHẶT: Chỉ nhận a..d chữ thường (hoặc A)/B)/C)/D) có dấu ngoặc/chấm) để KHÔNG BAO GIỜ nhầm dòng đáp án P1 (B D A C...) thành tiêu đề P2!
  function parseSubLetterHeader(cell) {
    const s = String(cell || '').normalize('NFC').trim();
    const m1 = s.match(/^([a-d])[\)\.]?$/);
    if (m1) return m1[1];
    const m2 = s.match(/^([A-D])[\)\.]$/);
    return m2 ? m2[1].toLowerCase() : '';
  }

  function isValidSubHeaderSequence(subs) {
    if (!Array.isArray(subs) || subs.length < 4 || subs[0] !== 'a') return false;
    const seq = 'abcd';
    for (let i = 0; i < subs.length; i++) {
      if (subs[i] !== seq[i % 4]) return false;
    }
    return true;
  }

  // Chuyển mảng 2D (từ Excel hoặc Word đã bung ô gộp) sang chuỗi hàng hình học thống nhất (xMid = ci * 100)
  function matrixRowsToGeoRows(rows) {
    const geo = [];
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [];
      const items = [];
      for (let ci = 0; ci < row.length; ci++) {
        const txt = String(row[ci] == null ? '' : row[ci]).normalize('NFC').trim();
        if (!txt) continue;
        items.push({ x: ci * 100, xEnd: ci * 100 + 80, xMid: ci * 100 + 40, col: ci, text: txt });
      }
      if (items.length) geo.push(items);
    }
    return geo;
  }

  // ===================================================================
  // TẦNG 2 — BỘ PHÂN TÍCH HÌNH HỌC & NGỮ NGHĨA ĐA BỐ CỤC (DỌC + NGANG + GỘP Ô)
  // ===================================================================
  function parseGeoRowsIntoKeys(geoRows, outKeys) {
    let curSec = 1;
    let mode = ''; // 'vert' | 'horiz'
    let vertCols = [];       // [{ xMid, code }]
    let horizCols = [];      // [{ xMid, qNum, sub }]
    let pendingGroupQs = []; // [{ xMid, qNum }] từ hàng tiêu đề gộp 2 tầng ("Câu 1 (1,0đ) | Câu 2 (1,0đ)")

    const ensureCode = (cd) => {
      if (!outKeys[cd]) outKeys[cd] = { p1: {}, p2: {}, p3: {} };
      return outKeys[cd];
    };

    const assignAnswerValue = (kObj, secUse, qNum, sub, rawVal) => {
      const val = String(rawVal || '').normalize('NFC').trim();
      if (!val || val === '—' || val === '-') return;
      if (sub) {
        const bVal = parseSingleTfToken(val);
        if (bVal !== null) {
          kObj.p2[qNum] = kObj.p2[qNum] || {};
          kObj.p2[qNum][sub] = bVal;
        }
        return;
      }
      const up = val.toUpperCase();
      const tfObj = parseTfCell(up);
      if (secUse === 2 || tfObj) {
        if (tfObj) kObj.p2[qNum] = tfObj;
      } else if (secUse === 1 && /^[A-D]$/.test(up)) {
        kObj.p1[qNum] = up;
      } else if (secUse === 3 || /^-?\d+([.,]\d+)?(\s*\|\s*-?\d+([.,]\d+)?)*$/.test(val.replace(/\s+/g, ''))) {
        kObj.p3[qNum] = val.replace(/\s+/g, '');
      } else if (/^[A-D]$/.test(up)) {
        kObj.p1[qNum] = up;
      }
    };

    for (let r = 0; r < geoRows.length; r++) {
      const row = geoRows[r];
      if (!row || !row.length) continue;
      const joined = row.map((t) => t.text).join(' ').trim();
      if (!joined) continue;

      // Bỏ qua các dòng tiêu đề chung, chân trang, quy tắc chấm
      if (/Trang\s*\d+\s*$|Năm\s*học\s*:|Môn\s*:|SỞ\s*GIÁO\s*DỤC|TRƯỜNG\s*THPT|Quy\s*tắc\s*chấm/i.test(joined)) {
        continue;
      }

      const secHit = detectSemanticSection(joined);
      const isSecRow = secHit > 0;
      if (isSecRow) {
        curSec = secHit;
        if (curSec === 4) {
          mode = ''; vertCols = []; horizCols = []; pendingGroupQs = [];
          continue;
        }
        horizCols = [];
        pendingGroupQs = [];
      }
      if (curSec === 4) continue;

      const c0 = row[0].text;
      const c0Code = normCodeTok(c0);
      const isNumberedQRow = !isSecRow && /^(?:(?:P|PH[ẦA]N)\s*[1-3I]{1,3}\s*[.\-:\s]*)?(?:c[âa]u\s*)?\d+(?:\s*[.\-_)]?\s*[a-d]\)?)?\.?$/i.test(c0);

      // V6.5.2 FIX: Nếu đã khóa bảng DỌC (mode === 'vert' && vertCols.length > 0) và dòng bắt đầu bằng số câu ("Câu 1", "Câu 2"...)
      // -> Chắc chắn là dòng dữ liệu dọc (P1/P2/P3), TUYỆT ĐỐI không cho rơi vào bộ nhận diện tiêu đề ngang!
      const isVertDataRow = (mode === 'vert' && vertCols.length > 0 && isNumberedQRow);

      if (!isVertDataRow) {
        // 1. Hàng chữ cái ý con Phần II: a) b) c) d) [a) b) c) d)...] (không bắt đầu bằng mã đề!)
        if (!c0Code) {
          const validSubs = [];
          for (let i = 0; i < row.length; i++) {
            const sb = parseSubLetterHeader(row[i].text);
            if (sb) validSubs.push({ t: row[i], sb });
          }
          if (isValidSubHeaderSequence(validSubs.map((x) => x.sb))) {
            curSec = 2;
            mode = 'horiz';
            horizCols = [];
            let qCounter = 0;
            validSubs.forEach(({ t, sb }) => {
              if (sb === 'a') qCounter++;
              const qNum = (pendingGroupQs.length >= qCounter) ? pendingGroupQs[qCounter - 1].qNum : String(qCounter);
              horizCols.push({ xMid: t.xMid, qNum, sub: sb });
            });
            pendingGroupQs = [];
            continue;
          }
        }

        // 2. Hàng tiêu đề gộp 2 tầng của Phần II: "Câu 1 (1,0 điểm) | Câu 2 (1,0 điểm)"
        //    V6.5.2 FIX: Chặn nhận nhầm dòng dữ liệu dọc "Câu 1 | ĐSĐĐ | ĐĐSĐ..." thành tiêu đề ngang!
        if (curSec === 2 && !c0Code && !isSecRow) {
          const hasTfAnsInRow = row.slice(1).some((t) => parseTfCell(t.text) !== null);
          if (!hasTfAnsInRow) {
            const grpQs = [];
            for (let i = 0; i < row.length; i++) {
              if (i === 0 && /^m[ãa]\s*[đd][ềe]/i.test(row[i].text)) continue;
              const qh = parseQHeaderCell(row[i].text);
              if (qh && !qh.sub && /c[âa]u|\(.*điểm/i.test(row[i].text)) {
                const prev = grpQs[grpQs.length - 1];
                if (prev && prev.qNum === qh.qNum) {
                  prev.xEnd = Math.max(prev.xEnd, row[i].xEnd);
                  prev.xMid = (prev.x + prev.xEnd) / 2;
                } else {
                  grpQs.push({ x: row[i].x, xEnd: row[i].xEnd, xMid: row[i].xMid, qNum: qh.qNum });
                }
              }
            }
            if ((grpQs.length >= 2 || (grpQs.length === 1 && /\(.*điểm/i.test(joined))) && grpQs.length <= 8) {
              pendingGroupQs = grpQs;
              horizCols = grpQs.map((g) => ({ xMid: g.xMid, qNum: g.qNum, sub: '' }));
              mode = 'horiz';
              continue;
            }
          }
        }

        // 3. Hàng tiêu đề câu hỏi NGANG: "Mã đề \ Câu | 1 | 2 ... 12" hoặc "Mã đề | Câu 1 | Câu 2 | Câu 3 | Câu 4"
        //    V6.5.2 FIX: Yêu cầu dãy số câu tăng đều liên tiếp (bước 0..2), KHÔNG nhận nhầm [Câu 1, 48] ở Phần III!
        if (!isSecRow && !c0Code) {
          const qCols = [];
          for (let i = 0; i < row.length; i++) {
            if (i === 0 && /m[ãa]\s*[đd][ềe]|c[âa]u\s*$|stt/i.test(row[i].text)) continue;
            const qh = parseQHeaderCell(row[i].text);
            if (qh) qCols.push({ xMid: row[i].xMid, qNum: qh.qNum, sub: qh.sub });
          }
          if (qCols.length >= 2) {
            const nums = qCols.map((x) => parseInt(x.qNum, 10));
            let isSeq = nums[0] <= 2 && (nums[nums.length - 1] > nums[0] || qCols.some((x) => !!x.sub));
            for (let k = 1; isSeq && k < nums.length; k++) {
              const diff = nums[k] - nums[k - 1];
              if (diff < 0 || diff > 2) isSeq = false;
            }
            if (isSeq) {
              mode = 'horiz';
              horizCols = qCols;
              continue;
            }
          }
        }

        // 4. Hàng tiêu đề mã đề DỌC: "PHẦN I | 0201 | 0202 | 0203 | 0204" hoặc "Câu | 0101 | 0102..."
        if (!isNumberedQRow) {
          const vCodes = [];
          for (let i = 0; i < row.length; i++) {
            if (i === 0 && /^(c[âa]u|stt|b[àa]i|m[ãa]|ph[ầa]n)/i.test(row[i].text)) continue;
            const cd = normCodeTok(row[i].text);
            if (cd) vCodes.push({ xMid: row[i].xMid, code: cd });
          }
          const isHdrLbl = /^(c[âa]u\s*$|stt\s*$|b[àa]i\s*$|m[ãa]\s*[đd][ềe]|ph[ầa]n\b)/i.test(c0);
          if (vCodes.length >= 2 || (vCodes.length === 1 && (isSecRow || isHdrLbl))) {
            mode = 'vert';
            vertCols = vCodes;
            continue;
          }
        }
      }

      if (isSecRow) continue;

      // 5. Dòng dữ liệu — BỐ CỤC NGANG (cột 0 = Mã đề 0201)
      if (c0Code && mode === 'horiz' && horizCols.length) {
        const kObj = ensureCode(c0Code);
        let minSp = 99999;
        for (let i = 0; i < horizCols.length - 1; i++) {
          const sp = Math.abs(horizCols[i + 1].xMid - horizCols[i].xMid);
          if (sp > 2 && sp < minSp) minSp = sp;
        }
        const maxTol = minSp < 99999 ? Math.max(30, minSp * 0.72) : 80;
        for (let i = 1; i < row.length; i++) {
          const t = row[i];
          let bestCol = horizCols[0], bestDist = Math.abs(t.xMid - horizCols[0].xMid);
          for (let ci = 1; ci < horizCols.length; ci++) {
            const d = Math.abs(t.xMid - horizCols[ci].xMid);
            if (d < bestDist) { bestDist = d; bestCol = horizCols[ci]; }
          }
          if (bestDist > maxTol) continue;
          assignAnswerValue(kObj, curSec, bestCol.qNum, bestCol.sub, t.text);
        }
        continue;
      }

      // 5B. Dự phòng bố cục NGANG không có dòng tiêu đề câu (VD: "0201 | B | D | A | C...")
      if (c0Code && !mode && row.length >= 5) {
        const kObj = ensureCode(c0Code);
        let p1i = 0, p2i = 0, p3i = 0;
        for (let i = 1; i < row.length; i++) {
          const v = row[i].text, up = v.toUpperCase();
          if (/^[A-D]$/.test(up)) { p1i++; kObj.p1[String(p1i)] = up; }
          else if (parseTfCell(up)) { p2i++; kObj.p2[String(p2i)] = parseTfCell(up); }
          else if (/^-?\d+([.,]\d+)?$/.test(v.replace(/\s+/g, ''))) { p3i++; kObj.p3[String(p3i)] = v.replace(/\s+/g, ''); }
        }
        continue;
      }

      // 6. Dòng dữ liệu — BỐ CỤC DỌC (cột 0 = "Câu 1", "1", "1a", "P2-1")
      if (mode === 'vert' && vertCols.length) {
        const subM = c0.match(/^(?:c[âa]u\s*)?(\d+)\s*[.\-_)]?\s*([a-d])\)?$/i);
        const qM = c0.match(/^(?:(?:P|PH[ẦA]N)\s*([1-3I]{1,3})\s*[.\-:\s]*)?(?:c[âa]u\s*)?(\d+)\.?$/i);
        if (subM || qM) {
          let secUse = curSec;
          if (!subM && qM[1]) {
            const rTok = qM[1].toUpperCase();
            secUse = (rTok === '1' || rTok === 'I') ? 1 : (rTok === '2' || rTok === 'II') ? 2 : 3;
          }
          let minSp = 99999;
          for (let i = 0; i < vertCols.length - 1; i++) {
            const sp = Math.abs(vertCols[i + 1].xMid - vertCols[i].xMid);
            if (sp > 2 && sp < minSp) minSp = sp;
          }
          const maxTol = minSp < 99999 ? Math.max(30, minSp * 0.72) : 80;
          for (let i = 1; i < row.length; i++) {
            const t = row[i];
            let bestCol = vertCols[0], bestDist = Math.abs(t.xMid - vertCols[0].xMid);
            for (let ci = 1; ci < vertCols.length; ci++) {
              const d = Math.abs(t.xMid - vertCols[ci].xMid);
              if (d < bestDist) { bestDist = d; bestCol = vertCols[ci]; }
            }
            if (bestDist > maxTol) continue;
            const kObj = ensureCode(bestCol.code);
            if (subM) assignAnswerValue(kObj, 2, String(parseInt(subM[1], 10)), subM[2].toLowerCase(), t.text);
            else assignAnswerValue(kObj, secUse, String(parseInt(qM[2], 10)), '', t.text);
          }
        }
      }
    }
  }

  function parseMatrixRowsIntoKeys(rows, outKeys) {
    parseGeoRowsIntoKeys(matrixRowsToGeoRows(rows), outKeys);
  }

  function parseBlockTextIntoKeys(fullText, outKeys) {
    const lines = String(fullText || '').normalize('NFC').split('\n').map((l) => l.trim()).filter(Boolean);
    let curCode = '', curSec = 1;
    const ensureCode = (cd) => {
      if (!outKeys[cd]) outKeys[cd] = { p1: {}, p2: {}, p3: {} };
      return outKeys[cd];
    };

    for (const line of lines) {
      const secHit = detectSemanticSection(line);
      if (secHit > 0) { curSec = secHit; continue; }
      if (curSec === 4) continue;
      const mCode = line.match(/M[ãa]\s*[đd][ềe]\s*(?:thi)?\s*[:.#\-]?\s*(\d{3,4})\b/i);
      if (mCode && line.length < 56) {
        curCode = mCode[1].padStart(4, '0');
        curSec = 1;
        ensureCode(curCode);
        continue;
      }
      if (!curCode) continue;

      const kObj = ensureCode(curCode);
      if (curSec === 1) {
        [...line.toUpperCase().matchAll(/(?:c[âa]u\s*)?(\d{1,2})\s*[:.\-]\s*([A-D])\b/gi)].forEach((m) => {
          kObj.p1[String(parseInt(m[1], 10))] = m[2].toUpperCase();
        });
      } else if (curSec === 2) {
        const wholeQ = line.match(/^(?:c[âa]u\s*)?(\d{1,2})\s*[:.)\-]\s*(.+)$/i);
        const wholeTf = wholeQ ? parseTfCell(wholeQ[2]) : null;
        if (wholeQ && wholeTf) {
          kObj.p2[String(parseInt(wholeQ[1], 10))] = wholeTf;
        } else {
          [...line.toUpperCase().matchAll(/(?:c[âa]u\s*)?(\d{1,2})\s*[:.\-]\s*([ĐSDTF\-\s]{4,12})/gi)].forEach((m) => {
            const tf = parseTfCell(m[2]);
            if (tf) kObj.p2[String(parseInt(m[1], 10))] = tf;
          });
        }
      } else if (curSec === 3) {
        [...line.matchAll(/(?:c[âa]u\s*)?(\d{1,2})\s*[:=.\-]\s*(-?\d+(?:[.,]\d+)?)/gi)].forEach((m) => {
          kObj.p3[String(parseInt(m[1], 10))] = m[2].trim();
        });
      }
    }
  }

  // TẦNG 1A — Đọc bảng Word (.docx) chuẩn hóa đầy đủ gộp ngang (w:gridSpan), gộp dọc (w:vMerge) & bảng trong TextBox!
  function extractDocxTableRowsWithMerges(tblNode) {
    const grid = [];
    const trList = Array.from(tblNode.childNodes || []).filter((n) => (n.localName || '').toLowerCase() === 'tr');
    for (let r = 0; r < trList.length; r++) {
      const tr = trList[r];
      const rowArr = [];
      let colIdx = 0;
      const tcList = Array.from(tr.childNodes || []).filter((n) => (n.localName || '').toLowerCase() === 'tc');
      for (let c = 0; c < tcList.length; c++) {
        const tc = tcList[c];
        let span = 1;
        let vMerge = null; // null | 'restart' | 'continue'
        const tcPr = Array.from(tc.childNodes || []).find((n) => (n.localName || '').toLowerCase() === 'tcpr');
        if (tcPr) {
          for (const pr of Array.from(tcPr.childNodes || [])) {
            const pn = (pr.localName || '').toLowerCase();
            if (pn === 'gridspan') {
              const v = parseInt(pr.getAttribute('w:val') || pr.getAttribute('val') || '1', 10);
              if (v > 1) span = v;
            } else if (pn === 'vmerge') {
              const v = (pr.getAttribute('w:val') || pr.getAttribute('val') || '').toLowerCase();
              vMerge = (v === 'restart') ? 'restart' : 'continue';
            }
          }
        }
        // Ghép text theo từng đoạn <w:p> trong ô (không bị dính chữ khi 2 dòng trong 1 ô)
        const pNodes = Array.from(tc.childNodes || []).filter((n) => (n.localName || '').toLowerCase() === 'p');
        let cellText = pNodes.length
          ? pNodes.map((pn) => (pn.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ')
          : (tc.textContent || '').replace(/\s+/g, ' ').trim();
        cellText = cellText.normalize('NFC').trim();

        for (let s = 0; s < span; s++) {
          let val = cellText;
          if (vMerge === 'continue' && !val && r > 0 && grid[r - 1] && grid[r - 1][colIdx]) {
            val = grid[r - 1][colIdx];
          }
          rowArr[colIdx] = val;
          colIdx++;
        }
      }
      if (rowArr.some(Boolean)) grid.push(rowArr);
    }
    return grid;
  }

  function ensurePdfJsForOmr() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      s.onload = () => {
        if (window.pdfjsLib) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
          res(window.pdfjsLib);
        } else rej(new Error('Không khởi tạo được bộ đọc PDF.'));
      };
      s.onerror = () => rej(new Error('Không tải được thư viện đọc PDF (kiểm tra kết nối mạng).'));
      document.head.appendChild(s);
    });
  }

  function sanitizeParsedKeysObj(rawKeys) {
    const clean = {};
    if (!rawKeys || typeof rawKeys !== 'object') return clean;
    Object.keys(rawKeys).forEach((rawCd) => {
      const cd = normCodeTok(rawCd);
      if (!cd) return;
      const src = rawKeys[rawCd] || {};
      const dst = { p1: {}, p2: {}, p3: {} };
      if (src.p1 && typeof src.p1 === 'object') {
        Object.keys(src.p1).forEach((q) => {
          const qn = String(parseInt(q, 10));
          const v = String(src.p1[q] || '').trim().toUpperCase();
          if (qn !== 'NaN' && /^[A-D]$/.test(v)) dst.p1[qn] = v;
        });
      }
      if (src.p2 && typeof src.p2 === 'object') {
        Object.keys(src.p2).forEach((q) => {
          const qn = String(parseInt(q, 10));
          if (qn === 'NaN') return;
          const v = src.p2[q];
          if (typeof v === 'string') {
            const tf = parseTfCell(v);
            if (tf) dst.p2[qn] = tf;
          } else if (v && typeof v === 'object') {
            const tf = {};
            ['a', 'b', 'c', 'd'].forEach((sub) => {
              if (typeof v[sub] === 'boolean') tf[sub] = v[sub];
              else if (v[sub] !== undefined) {
                const bv = parseSingleTfToken(v[sub]);
                if (bv !== null) tf[sub] = bv;
              }
            });
            if (Object.keys(tf).length) dst.p2[qn] = tf;
          }
        });
      }
      if (src.p3 && typeof src.p3 === 'object') {
        Object.keys(src.p3).forEach((q) => {
          const qn = String(parseInt(q, 10));
          const v = String(src.p3[q] ?? '').replace(/\s+/g, '').trim();
          if (qn !== 'NaN' && v) dst.p3[qn] = v;
        });
      }
      if (Object.keys(dst.p1).length || Object.keys(dst.p2).length || Object.keys(dst.p3).length) {
        clean[cd] = dst;
      }
    });
    return clean;
  }

  // Trả về { keys, source, rawText, isImage, isScannedPdf } để hỗ trợ mượt cả Tầng 1-2 Offline lẫn Tầng 3 AI Vision!
  async function parseBulkKeysFromFile(file) {
    const name = (file.name || '').toLowerCase();
    const outKeys = {};
    let extractedText = '';
    let isScannedPdf = false;

    if (/\.(jpg|jpeg|png|webp|bmp|heic)$/i.test(name) || (file.type && file.type.startsWith('image/'))) {
      return { keys: {}, source: 'image', rawText: '', isImage: true, isScannedPdf: false };
    }

    if (/\.xlsx?$|\.csv$/i.test(name)) {
      if (typeof window.XLSX === 'undefined') throw new Error('Thư viện đọc Excel đang tải, thử lại sau 2 giây.');
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const textParts = [];
      wb.SheetNames.forEach((sn) => {
        const ws = wb.Sheets[sn];
        if (!ws) return;
        const rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
        // TẦNG 1: Bung toàn bộ ô gộp (ws['!merges']) để bảng 2 tầng (Câu 1 gộp a/b/c/d) đọc chính xác 100%!
        const merges = Array.isArray(ws['!merges']) ? ws['!merges'] : [];
        merges.forEach((m) => {
          const val = (rows[m.s.r] && rows[m.s.r][m.s.c] != null) ? rows[m.s.r][m.s.c] : '';
          if (!String(val).trim()) return;
          for (let r = m.s.r; r <= m.e.r; r++) {
            if (!rows[r]) rows[r] = [];
            for (let c = m.s.c; c <= m.e.c; c++) {
              if (!String(rows[r][c] || '').trim()) rows[r][c] = val;
            }
          }
        });
        textParts.push(rows.map((r) => (r || []).filter(Boolean).join(' | ')).filter(Boolean).join('\n'));
        parseMatrixRowsIntoKeys(rows, outKeys);
      });
      extractedText = textParts.join('\n');
    } else if (/\.docx$/i.test(name)) {
      if (typeof window.JSZip === 'undefined') throw new Error('Thư viện đọc Word (JSZip) đang tải.');
      const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
      const docEntry = zip.file('word/document.xml');
      if (!docEntry) throw new Error('File Word (.docx) không hợp lệ.');
      const xmlDoc = new DOMParser().parseFromString(await docEntry.async('string'), 'application/xml');
      const body = xmlDoc.getElementsByTagNameNS('*', 'body')[0];
      const matrixRows = [];
      const plainLines = [];

      const walkDocxNode = (container) => {
        if (!container) return;
        for (const ch of Array.from(container.childNodes || [])) {
          const ln = (ch.localName || '').toLowerCase();
          if (ln === 'p') {
            // Đọc bảng nằm trong TextBox (w:txbxContent) bên trong đoạn nếu có
            const txbxs = ch.getElementsByTagNameNS ? Array.from(ch.getElementsByTagNameNS('*', 'txbxContent')) : [];
            if (txbxs.length) {
              txbxs.forEach((tbx) => walkDocxNode(tbx));
            } else {
              const t = (ch.textContent || '').replace(/\s+/g, ' ').trim();
              if (t) { matrixRows.push([t]); plainLines.push(t); }
            }
          } else if (ln === 'tbl') {
            const tblRows = extractDocxTableRowsWithMerges(ch);
            tblRows.forEach((rw) => {
              matrixRows.push(rw);
              plainLines.push(rw.filter(Boolean).join(' | '));
            });
          } else if (ln === 'sdt' || ln === 'sdtcontent') {
            walkDocxNode(ch);
          }
        }
      };
      walkDocxNode(body);
      extractedText = plainLines.join('\n');
      parseMatrixRowsIntoKeys(matrixRows, outKeys);
      if (!Object.keys(outKeys).length) parseBlockTextIntoKeys(extractedText, outKeys);
    } else if (/\.pdf$/i.test(name)) {
      const pdfjs = await ensurePdfJsForOmr();
      const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      const geoRows = [];
      const allLines = [];
      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        const buckets = [];
        for (const it of content.items || []) {
          const str = String(it.str || '').normalize('NFC').trim();
          if (!str) continue;
          const y = it.transform[5], x = it.transform[4];
          const w = Math.max(4, Number(it.width) || (str.length * 5.2));
          const fh = Math.max(8, Math.abs(it.transform[3] || it.transform[0] || 10));
          let b = buckets.find((k) => Math.abs(k.y - y) <= 4.5);
          if (!b) { b = { y, items: [] }; buckets.push(b); }
          b.items.push({ x, xEnd: x + w, fh, text: str });
        }
        buckets.sort((a, b) => b.y - a.y);
        for (const b of buckets) {
          b.items.sort((a, c) => a.x - c.x);
          // TẦNG 1: Gộp các mẩu chữ rời sát nhau cùng 1 ô (VD: "Câu" + "1" -> "Câu 1", "3," + "75" -> "3,75")!
          const merged = [];
          for (const it of b.items) {
            const prev = merged[merged.length - 1];
            const gap = prev ? (it.x - prev.xEnd) : 999;
            const maxGap = prev ? Math.max(7.2, Math.min(11, (prev.fh || 10) * 0.68)) : 0;
            if (prev && gap <= maxGap) {
              prev.text += (gap <= 1.8 ? '' : ' ') + it.text;
              prev.xEnd = Math.max(prev.xEnd, it.xEnd);
              prev.xMid = (prev.x + prev.xEnd) / 2;
            } else {
              merged.push({ x: it.x, xEnd: it.xEnd, xMid: (it.x + it.xEnd) / 2, fh: it.fh, text: it.text });
            }
          }
          if (merged.length) {
            geoRows.push(merged);
            allLines.push(merged.map((m) => m.text).join(' '));
          }
        }
      }
      extractedText = allLines.join('\n').trim();
      isScannedPdf = extractedText.length < 80;
      parseGeoRowsIntoKeys(geoRows, outKeys);
      if (!Object.keys(outKeys).length && extractedText) parseBlockTextIntoKeys(extractedText, outKeys);
    } else {
      throw new Error('Hỗ trợ Excel (.xlsx, .xls, .csv), Word (.docx), PDF (.pdf) và Ảnh chụp bảng đáp án (.jpg, .png).');
    }

    const clean = sanitizeParsedKeysObj(outKeys);
    return { keys: clean, source: 'offline', rawText: extractedText, isImage: false, isScannedPdf };
  }

  // TẦNG 3 — LƯỚI AN TOÀN AI VISION / TEXT (tận dụng cổng Gemini 0 đồng sẵn có cho PDF scan, ảnh Zalo, bảng dị biệt!)
  async function parseBulkKeysWithAI(file, st, rawTextHint = '') {
    if (navigator.onLine === false) throw new Error('Cần có mạng Internet để dùng AI đọc ảnh/PDF scan.');
    let cfg = null;
    try {
      cfg = await NP.rpc('rpc_essay_get_ai_config', { p_token: NP.state.session.token }, 10000);
    } catch (e) {
      throw new Error('Chưa kết nối Cổng AI (Google Apps Script V6.5). Hãy cài đặt khóa Gemini miễn phí trong mục Cài đặt AI.');
    }
    if (!cfg || !cfg.gateway_url) {
      throw new Error('Chưa kết nối Cổng Google Apps Script (Drive Vault). Hãy dán Link Web App trong mục Hồ sơ & Google Drive.');
    }

    const name = (file.name || '').toLowerCase();
    const images = [];
    let rawText = rawTextHint || '';

    const toJpegDataUrl = (imgFile) => new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const im = new Image();
        im.onload = () => {
          const sc = Math.min(1, 1500 / Math.max(im.width, im.height));
          const c = document.createElement('canvas');
          c.width = Math.max(120, Math.round(im.width * sc));
          c.height = Math.max(120, Math.round(im.height * sc));
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.84));
        };
        im.onerror = () => reject(new Error('Không đọc được ảnh bảng đáp án.'));
        im.src = fr.result;
      };
      fr.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
      fr.readAsDataURL(imgFile);
    });

    if (/\.(jpg|jpeg|png|webp|bmp)$/i.test(name) || (file.type && file.type.startsWith('image/'))) {
      images.push(await toJpegDataUrl(file));
    } else if (/\.pdf$/i.test(name)) {
      const pdfjs = await ensurePdfJsForOmr();
      const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      const maxP = Math.min(6, pdf.numPages || 0);
      for (let p = 1; p <= maxP; p++) {
        const page = await pdf.getPage(p);
        const vp0 = page.getViewport({ scale: 1 });
        const sc = Math.min(2.0, 1450 / Math.max(vp0.width, vp0.height));
        const vp = page.getViewport({ scale: sc });
        const c = document.createElement('canvas');
        c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        images.push(c.toDataURL('image/jpeg', 0.82));
      }
    }

    const structureHint = `Phần I: ${st.p1_count || 12} câu, Phần II: ${st.p2_count || 2} câu Đúng/Sai, Phần III: ${st.p3_count || 4} câu Trả lời ngắn.`;
    const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const tid = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, 65000) : null;
    try {
      const resp = await fetch(cfg.gateway_url, {
        method: 'POST',
        mode: 'cors',
        redirect: 'follow',
        signal: ctrl ? ctrl.signal : undefined,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'parse_omr_keys',
          secret: cfg.gateway_secret,
          geminiApiKey: cfg.effective_gemini_key || '',
          model: 'gemini-3.5-flash-lite',
          structureHint,
          rawText,
          images
        })
      });
      const txt = await resp.text();
      let json = null;
      try { json = JSON.parse(txt); } catch (e) {
        throw new Error('Cổng Google Apps Script chưa nâng cấp lên bản V6.5 (hãy dán đè tệp V65_GoogleAppsScript_Drive_Va_AI_NguVan.gs và Triển khai Phiên bản mới).');
      }
      if (!json || !json.ok) throw new Error(json?.error || 'AI không đọc được bảng đáp án.');
      return sanitizeParsedKeysObj(json.keys || {});
    } catch (err) {
      if (err?.name === 'AbortError') throw new Error('Quá thời gian chờ AI đọc đáp án (65s). Thử lại nhé!');
      throw err;
    } finally {
      if (tid) clearTimeout(tid);
    }
  }

  function downloadSampleBulkKeysExcel(st) {
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
    const p1c = Math.max(1, st.p1_count || 12), p2c = st.p2_count || 2, p3c = st.p3_count || 4;
    const codes = ['0101', '0102', '0103', '0104', '0105', '0106'];
    const rows = [
      ['PHẦN I', ...codes],
      ...Array.from({ length: p1c }, (_, i) => [`Câu ${i + 1}`, ...codes.map((_, ci) => ['A', 'B', 'C', 'D'][(i + ci) % 4])])
    ];
    if (p2c > 0) {
      rows.push(['PHẦN II', ...codes]);
      for (let i = 0; i < p2c; i++) rows.push([`Câu ${i + 1}`, ...codes.map(() => 'ĐĐSĐ')]);
    }
    if (p3c > 0) {
      rows.push(['PHẦN III', ...codes]);
      for (let i = 0; i < p3c; i++) rows.push([`Câu ${i + 1}`, ...codes.map((_, ci) => String(10 + i * 5 + ci))]);
    }
    const wb = window.XLSX.utils.book_new();
    const ws = window.XLSX.utils.aoa_to_sheet(rows);
    window.XLSX.utils.book_append_sheet(wb, ws, 'BangDapAn');
    window.XLSX.writeFile(wb, 'Mau_Import_DapAn_NhieuMaDe.xlsx');
    NP.toast('Đã tải file Excel mẫu (kéo thêm cột cho 24–48 mã đề tùy ý)!', 'success');
  }

  function openBulkImportKeysModal() {
    const s = OMR_UI.curSession, st = getStruct(s);
    let parsedKeys = null;
    let lastFile = null;
    let lastRawText = '';
    let parseSourceLabel = 'Offline <0,5s';
    let inspectCode = '';

    NP.openModal({
      title: `Nạp Đáp án Thông minh (Excel • Word • PDF • Ảnh)`, icon: 'upload', size: 'lg',
      bodyHtml: `
        <div class="v65-dz" id="omr-key-dropzone" tabindex="0" role="button" aria-label="Kéo thả hoặc chọn tệp đáp án">
          <input id="omr-bulk-key-file" type="file" accept=".xlsx,.xls,.docx,.pdf,.csv,image/*" style="display:none;" />
          <div class="v65-dz-ico">${NP.icon('upload', 'ico-lg')}</div>
          <div class="v65-dz-title" id="omr-dz-title">Kéo thả tệp đáp án vào đây hoặc bấm để chọn</div>
          <div class="v65-dz-sub" id="omr-dz-sub">Hỗ trợ mọi kiểu bảng (dọc, ngang, ô gộp, kèm Tự luận): <strong>Excel (.xlsx/.xls)</strong>, <strong>Word (.docx)</strong>, <strong>PDF</strong> &amp; <strong>Ảnh chụp Zalo</strong> • Dán nhanh ảnh bằng <strong>Ctrl+V / Cmd+V</strong></div>
          <div class="v65-dz-file" id="omr-dz-file" style="display:none;"></div>
        </div>

        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin:10px 0;">
          <div style="display:flex; gap:12px; flex-wrap:wrap;">
            <label style="display:inline-flex; align-items:center; gap:5px; font-size:12.5px; font-weight:700; cursor:pointer;"><input type="radio" name="bk-mode" value="merge" checked /> Gộp thêm vào các mã hiện có</label>
            <label style="display:inline-flex; align-items:center; gap:5px; font-size:12.5px; font-weight:700; cursor:pointer;"><input type="radio" name="bk-mode" value="replace" /> Thay thế toàn bộ mã đề cũ</label>
          </div>
          <button type="button" class="btn btn-soft btn-sm" id="btn-dl-key-sample">${NP.icon('download', 'ico-sm')} Tải Excel mẫu</button>
        </div>
        <div id="omr-bulk-key-preview"></div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button><button type="button" class="btn btn-primary btn-sm" id="btn-save-bulk-keys" disabled>${NP.icon('check', 'ico-sm')} Nạp &amp; Lưu lên máy chủ</button>`
    });

    document.getElementById('btn-dl-key-sample').onclick = () => downloadSampleBulkKeysExcel(st);
    const dz = document.getElementById('omr-key-dropzone');
    const fileInp = document.getElementById('omr-bulk-key-file');
    const dzFileEl = document.getElementById('omr-dz-file');
    const pv = document.getElementById('omr-bulk-key-preview');
    const saveBtn = document.getElementById('btn-save-bulk-keys');

    const formatTfShort = (tf) => ['a', 'b', 'c', 'd'].map((sub) => (tf && typeof tf[sub] === 'boolean' ? (tf[sub] ? 'Đ' : 'S') : '?')).join('');
    const fmtSize = (b) => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
    const fileBadge = (f) => {
      const n = (f.name || '').toLowerCase();
      if (/\.xlsx?$|\.csv$/i.test(n)) return 'EXCEL';
      if (/\.docx$/i.test(n)) return 'WORD';
      if (/\.pdf$/i.test(n)) return 'PDF';
      return 'ẢNH';
    };

    const runAiFallback = async () => {
      if (!lastFile) return;
      saveBtn.disabled = true;
      pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>AI (Gemini 3.5 Flash-Lite) đang đọc hình ảnh/bảng đáp án từ <strong>${NP.esc(lastFile.name)}</strong> (~4–8 giây)...</div></div>`;
      try {
        const aiKeys = await parseBulkKeysWithAI(lastFile, st, lastRawText);
        parsedKeys = aiKeys;
        parseSourceLabel = 'AI Vision (3.5 Flash-Lite)';
        inspectCode = Object.keys(aiKeys).sort()[0] || '';
        renderPreview();
      } catch (err) {
        pv.innerHTML = `<div class="info-banner danger"><div><strong>Lỗi đọc bằng AI:</strong> ${NP.esc(err.message)}</div></div>`;
      }
    };

    const renderPreview = () => {
      const codes = Object.keys(parsedKeys || {}).sort();
      if (!codes.length) {
        saveBtn.disabled = true;
        pv.innerHTML = `
          <div class="info-banner warm" style="align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
            <div>Không nhận diện được mã đề bằng bộ đọc Offline (có thể tệp là PDF scan ảnh hoặc bố cục đặc biệt).</div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-bk-ai-run">${NP.icon('play', 'ico-sm')} Đọc bảng đáp án bằng AI (Miễn phí)</button>
          </div>`;
        const bAi = document.getElementById('btn-bk-ai-run');
        if (bAi) bAi.onclick = runAiFallback;
        return;
      }

      if (!inspectCode || !parsedKeys[inspectCode]) inspectCode = codes[0];
      const exp1 = Number(st.p1_count || 0), exp2 = Number(st.p2_count || 0), exp3 = Number(st.p3_count || 0);
      const warns = [];
      codes.forEach((cd) => {
        const k = parsedKeys[cd];
        const c1 = Object.keys(k.p1).length, c2 = Object.keys(k.p2).length, c3 = Object.keys(k.p3).length;
        if (c1 < exp1 || c2 < exp2 || c3 < exp3) {
          warns.push(`Mã ${cd} (${c1}/${exp1} - ${c2}/${exp2} - ${c3}/${exp3})`);
        }
      });

      const cur = parsedKeys[inspectCode];
      const p1Nums = Object.keys(cur.p1).map(Number).sort((a, b) => a - b);
      const p2Nums = Object.keys(cur.p2).map(Number).sort((a, b) => a - b);
      const p3Nums = Object.keys(cur.p3).map(Number).sort((a, b) => a - b);

      pv.innerHTML = `
        <div class="info-banner ${warns.length ? 'warm' : 'success'}" style="margin-bottom:8px; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;">
          <div style="display:flex; align-items:center; gap:7px; flex:1; min-width:200px;">
            ${NP.icon(warns.length ? 'alert' : 'check', 'ico-sm')}
            <div>
              Đã đọc <strong>${codes.length} mã đề</strong> (${NP.esc(parseSourceLabel)}) • Cấu trúc kỳ chấm: <strong>P1=${exp1} • P2=${exp2} • P3=${exp3}</strong>.
              ${warns.length ? `<div style="font-size:11.5px; margin-top:2px;">⚠ Có ${warns.length} mã lệch số câu: ${NP.esc(warns.slice(0, 3).join(', '))}${warns.length > 3 ? '...' : ''}</div>` : ''}
            </div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="btn-bk-ai-reparse" style="font-size:11.5px; padding:4px 8px;" title="Dùng AI Gemini đọc lại nếu thấy sót câu">↻ Đọc lại bằng AI</button>
        </div>

        <div style="font-size:11.5px; font-weight:700; color:var(--text-sub); margin-bottom:4px;">Chạm vào mã đề bất kỳ để kiểm tra chi tiết P1 / P2 / P3 trước khi lưu:</div>
        <div style="display:flex; flex-wrap:wrap; gap:5px; max-height:110px; overflow-y:auto; padding:7px; border:1px solid var(--border); border-radius:9px; background:var(--bg-main); margin-bottom:8px;">
          ${codes.map((cd) => {
            const k = parsedKeys[cd];
            const ok = Object.keys(k.p1).length >= exp1 && Object.keys(k.p2).length >= exp2 && Object.keys(k.p3).length >= exp3;
            const act = cd === inspectCode;
            return `<button type="button" class="badge ${act ? 'badge-teal' : (ok ? 'badge-success' : 'badge-warm')} code-mono" data-bk-inspect="${NP.esc(cd)}" style="cursor:pointer; border:${act ? '2px solid #0F172A' : '1px solid transparent'}; padding:4px 8px;">${NP.esc(cd)} (${Object.keys(k.p1).length}-${Object.keys(k.p2).length}-${Object.keys(k.p3).length})</button>`;
          }).join('')}
        </div>

        <div style="padding:9px 11px; border-radius:10px; border:1px solid var(--border); background:var(--surface); font-size:12px; line-height:1.55;">
          <div style="font-weight:800; color:var(--primary-hover); margin-bottom:4px;">Soi nhanh Mã đề ${NP.esc(inspectCode)}:</div>
          <div><strong>Phần I (${p1Nums.length}):</strong> ${p1Nums.length ? p1Nums.map((n) => `<span class="code-mono">${n}:${NP.esc(cur.p1[String(n)])}</span>`).join(' • ') : '<em style="color:var(--text-muted);">Trống</em>'}</div>
          <div><strong>Phần II (${p2Nums.length}):</strong> ${p2Nums.length ? p2Nums.map((n) => `<span class="code-mono">C${n}:${NP.esc(formatTfShort(cur.p2[String(n)]))}</span>`).join(' • ') : '<em style="color:var(--text-muted);">Trống</em>'}</div>
          <div><strong>Phần III (${p3Nums.length}):</strong> ${p3Nums.length ? p3Nums.map((n) => `<span class="code-mono">C${n}=${NP.esc(cur.p3[String(n)])}</span>`).join(' • ') : '<em style="color:var(--text-muted);">Trống</em>'}</div>
        </div>`;

      saveBtn.disabled = false;
      pv.querySelectorAll('[data-bk-inspect]').forEach((b) => {
        b.onclick = () => { inspectCode = b.dataset.bkInspect; renderPreview(); };
      });
      const bReAi = document.getElementById('btn-bk-ai-reparse');
      if (bReAi) bReAi.onclick = runAiFallback;
    };

    const handlePickedFile = async (f) => {
      if (!f) return;
      lastFile = f;
      lastRawText = '';
      parsedKeys = null;
      inspectCode = '';
      dz.classList.add('has-file');
      dzFileEl.style.display = 'inline-flex';
      dzFileEl.innerHTML = `<span class="badge badge-teal">${fileBadge(f)}</span><strong>${NP.esc(f.name)}</strong><span style="color:var(--text-muted);">(${fmtSize(f.size || 0)})</span><span class="v65-dz-chg">Đổi tệp khác</span>`;
      pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>Đang đọc bảng đáp án từ <strong>${NP.esc(f.name)}</strong>...</div></div>`;
      saveBtn.disabled = true;
      try {
        const res = await parseBulkKeysFromFile(f);
        lastRawText = res.rawText || '';
        if (res.isImage) {
          await runAiFallback();
          return;
        }
        parsedKeys = res.keys || {};
        parseSourceLabel = 'Offline <0,5s';
        inspectCode = Object.keys(parsedKeys).sort()[0] || '';
        renderPreview();
      } catch (err) {
        pv.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`;
      }
    };

    // Bấm chọn tệp
    dz.onclick = () => fileInp.click();
    dz.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInp.click(); } };
    fileInp.onchange = (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) handlePickedFile(f);
    };

    // Kéo thả tệp (Drag & Drop chuẩn ứng dụng web lớn)
    let dragDepth = 0;
    ['dragenter', 'dragover'].forEach((evName) => {
      dz.addEventListener(evName, (e) => {
        e.preventDefault(); e.stopPropagation();
        if (evName === 'dragenter') dragDepth++;
        dz.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evName) => {
      dz.addEventListener(evName, (e) => {
        e.preventDefault(); e.stopPropagation();
        if (evName === 'dragleave') { dragDepth = Math.max(0, dragDepth - 1); if (dragDepth === 0) dz.classList.remove('is-dragover'); }
        else { dragDepth = 0; dz.classList.remove('is-dragover'); }
      });
    });
    dz.addEventListener('drop', (e) => {
      const f = e.dataTransfer?.files?.[0];
      if (f) handlePickedFile(f);
    });

    // Dán ảnh trực tiếp từ Clipboard (Ctrl+V / Cmd+V chụp màn hình hoặc copy từ Zalo!)
    const onModalPaste = (e) => {
      if (!document.getElementById('omr-key-dropzone')) {
        window.removeEventListener('paste', onModalPaste);
        return;
      }
      const items = e.clipboardData?.items || [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            const pastedFile = new File([blob], `Anh_DapAn_Dan_${Date.now()}.png`, { type: blob.type || 'image/png' });
            handlePickedFile(pastedFile);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onModalPaste);

    saveBtn.onclick = async () => {
      if (!parsedKeys) return;
      const mode = document.querySelector('input[name="bk-mode"]:checked')?.value || 'merge';
      saveBtn.disabled = true;
      saveBtn.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
      try {
        const nextKeys = mode === 'replace' ? {} : Object.assign({}, s.answer_keys || {});
        Object.keys(parsedKeys).forEach((cd) => { nextKeys[cd] = parsedKeys[cd]; });
        await NP.rpc('rpc_omr_save_session', {
          p_token: NP.state.session.token,
          p_payload: { id: s.id, title: s.title, answer_keys: nextKeys }
        });
        s.answer_keys = nextKeys;
        saveSessionsCache(OMR_UI.sessions);
        OMR_UI.activeKeyCode = Object.keys(nextKeys).sort()[0] || '';
        window.removeEventListener('paste', onModalPaste);
        NP.closeModal();
        NP.toast(`Đã nạp & lưu thành công ${Object.keys(parsedKeys).length} mã đề!`, 'success');
        renderCurrentView();
      } catch (err) {
        NP.toast(err.message, 'error');
        saveBtn.disabled = false;
        saveBtn.textContent = 'Nạp & Lưu lên máy chủ';
      }
    };
  }

  // ===================================================================
  // KHUNG 4 TAB NGANG HÀNG TRUNG TÂM CHẤM CAMERA (KIỂU APP THI ĐUA)
  // ===================================================================
  function renderCommandBar(activeMainTab) {
    const s = OMR_UI.curSession;
    const sessCnt = OMR_UI.sessions.length;
    const codeCnt = s ? Object.keys(s.answer_keys || {}).length : 0;

    return `
      <div class="omr-cmd-shell">
        <div class="omr-cmd-head">
          <div class="omr-cmd-title">${NP.icon('camera', 'ico-sm')}<span>Chấm phiếu Camera OMR</span></div>
          ${activeMainTab === 'list'
            ? `<button type="button" class="omr-sub-pill" data-sub-go="print" title="In phiếu tô chuẩn CV 1239">${NP.icon('printer')} In phiếu</button>`
            : (s ? `<span class="badge badge-teal" style="max-width:210px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${NP.esc(s.title)}</span>` : '<span class="badge badge-warm">Chưa chọn kỳ chấm</span>')}
        </div>

        <div class="omr-cmd-tabs">
          <button type="button" class="omr-cmd-tab ${activeMainTab === 'list' ? 'active' : ''}" data-cmd-tab="list">
            ${NP.icon('fileText')}<span>Kỳ chấm</span><span class="omr-cmd-badge">${sessCnt}</span>
          </button>
          <button type="button" class="omr-cmd-tab" data-cmd-tab="new">
            ${NP.icon('plus')}<span>Kỳ mới</span>
          </button>
          <button type="button" class="omr-cmd-tab ${activeMainTab === 'keys' ? 'active' : ''}" data-cmd-tab="keys">
            ${NP.icon('key')}<span>Đáp án</span>${codeCnt ? `<span class="omr-cmd-badge">${codeCnt}</span>` : ''}
          </button>
          <button type="button" class="omr-cmd-tab is-scan-hero ${activeMainTab === 'camera' ? 'active' : ''}" data-cmd-tab="camera">
            ${NP.icon('camera')}<span>Chấm bài</span>
          </button>
        </div>

        ${(s && activeMainTab !== 'list') ? `
          <div class="omr-sess-strip">
            <select id="omr-quick-sess-sel" class="form-control" style="width:auto; flex:1; min-width:155px; max-width:290px; height:32px; padding:3px 8px; font-size:12.2px; font-weight:700;">
              ${OMR_UI.sessions.map((x) => `<option value="${x.id}" ${x.id === s.id ? 'selected' : ''}>${NP.esc(x.title)} (${x.scanned_count || 0} bài)</option>`).join('')}
            </select>
            <div class="omr-sub-pills">
              <button type="button" class="omr-sub-pill v66-hide-on-dock ${OMR_UI.view === 'results' ? 'active' : ''}" data-sub-go="results">${NP.icon('fileText')} Bài đã chấm (${OMR_UI.results.length})</button>
              <button type="button" class="omr-sub-pill v66-hide-on-dock ${OMR_UI.view === 'stats' ? 'active' : ''}" data-sub-go="stats">${NP.icon('chart')} Phổ điểm</button>
              <button type="button" class="omr-sub-pill" data-sub-go="export">${NP.icon('download')} Xuất KQ</button>
              <button type="button" class="omr-sub-pill ${OMR_UI.view === 'config' ? 'active' : ''}" data-sub-go="config">${NP.icon('settings')} Cấu hình</button>
              <button type="button" class="omr-sub-pill" data-sub-go="print">${NP.icon('printer')} In phiếu</button>
            </div>
          </div>` : ''}
      </div>`;
  }

  function bindCommandBar(container) {
    container.querySelectorAll('[data-cmd-tab]').forEach((b) => {
      b.onclick = async () => {
        const t = b.dataset.cmdTab;
        if (t === 'new') return openCreateSessionModal();
        if (t === 'list') { OMR_UI.view = 'list'; renderCurrentView(); return; }
        if (!OMR_UI.curSession) {
          if (OMR_UI.sessions.length) {
            OMR_UI.curSession = OMR_UI.sessions[0];
            setPinnedSession(OMR_UI.curSession);
            await loadResults(OMR_UI.curSession.id);
          } else {
            NP.toast('Tạo 1 kỳ chấm mới trước khi tiếp tục!', 'info');
            return openCreateSessionModal();
          }
        }
        OMR_UI.view = t;
        renderCurrentView();
      };
    });

    const qSel = container.querySelector('#omr-quick-sess-sel');
    if (qSel) qSel.onchange = async (e) => {
      const pick = OMR_UI.sessions.find((x) => x.id === e.target.value);
      if (!pick) return;
      OMR_UI.curSession = pick;
      setPinnedSession(pick);
      OMR_UI.activeKeyCode = '';
      await loadResults(pick.id);
      renderCurrentView();
    };

    container.querySelectorAll('[data-sub-go]').forEach((b) => {
      b.onclick = () => {
        const g = b.dataset.subGo;
        if (g === 'export') return openExportHubModal();
        if (g === 'print') return NP.CV1239.printSheetPdf({ includeBack: true });
        OMR_UI.view = g;
        renderCurrentView();
      };
    });
  }

  // ===================================================================
  // 1. ĐIỂM VÀO CHÍNH & DANH SÁCH KỲ CHẤM PHIẾU
  // ===================================================================
  async function render(container) {
    injectOmrStyles();
    OMR_UI.container = container;
    if (NP.OMR_CAM) NP.OMR_CAM.closeFullscreenCamera();
    NP.setGhostFooterActions('');
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p>Đang khởi động Chấm phiếu Camera OMR v4.0...</p></div></div>`;

    try {
      await Promise.all([ensureSheet(), ensureEngine(), ensureCamExp()]);
      await loadSessions().catch((e) => { if (!OMR_UI.sessions.length && navigator.onLine !== false) throw e; });
      OMR_UI.camCfg = NP.OMR_CAM.loadCamCfg();
      if (NP.Roster?.syncFromCloud) NP.Roster.syncFromCloud(false).catch(() => {});
      if (OMR_UI.curSession) {
        const fresh = OMR_UI.sessions.find((s) => s.id === OMR_UI.curSession.id);
        if (fresh) OMR_UI.curSession = fresh;
        else { OMR_UI.curSession = null; OMR_UI.view = 'list'; }
      } else if (OMR_UI.sessions.length) {
        const pin = getPinnedSession();
        OMR_UI.curSession = (pin && OMR_UI.sessions.find((s) => s.id === pin.id)) || OMR_UI.sessions[0];
        if (OMR_UI.curSession) await loadResults(OMR_UI.curSession.id);
      }
      renderCurrentView();
    } catch (err) {
      NP.toast(err.message, 'error');
      container.innerHTML = `<div class="card"><div class="empty-state"><div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div><h3>Không thể khởi động OMR</h3><p>${NP.esc(err.message)}</p></div></div>`;
    }
  }

  function renderCurrentView() {
    if (NP.OMR_CAM) NP.OMR_CAM.closeFullscreenCamera();
    const el = OMR_UI.container;
    if (!el) return;
    const bindPost = () => {
      bindCommandBar(el);
      const sb = document.getElementById('btn-omr-sync-off');
      if (sb && OMR_UI.curSession) sb.onclick = () => syncSessionOfflineNow(OMR_UI.curSession.id);
      if (window.NP_V35?.scrollToTopInstant) window.NP_V35.scrollToTopInstant();
      else { try { window.scrollTo(0, 0); } catch (e) {} }
      if (window.NP_V35?.applyAll) window.NP_V35.applyAll();
    };
    if (!OMR_UI.curSession || OMR_UI.view === 'list') { renderSessionList(el); bindPost(); return; }
    if (OMR_UI.view === 'hub') { renderSessionHub(el); bindPost(); return; }
    if (OMR_UI.view === 'keys') { renderKeysView(el); bindPost(); return; }
    if (OMR_UI.view === 'camera') { renderCameraHubView(el); bindPost(); return; }
    if (OMR_UI.view === 'results') { renderResultsView(el).then(bindPost); return; }
    if (OMR_UI.view === 'stats') { renderStatsView(el); bindPost(); return; }
    if (OMR_UI.view === 'config') { renderConfigView(el); bindPost(); return; }
  }

  function renderSessionList(container) {
    const totalSheets = OMR_UI.sessions.reduce((s, x) => s + Number(x.scanned_count || 0), 0);
    container.innerHTML = `
      ${renderCommandBar('list')}

      <div class="v66-kpi-row">
        <div class="v66-kpi-card">
          <div class="v66-kpi-top">
            <span class="v66-kpi-ico teal">${NP.icon('camera', 'ico-sm')}</span>
            <strong class="v66-kpi-num">${OMR_UI.sessions.length.toLocaleString('vi-VN')}</strong>
          </div>
          <div class="v66-kpi-lbl">Kỳ chấm phiếu</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top">
            <span class="v66-kpi-ico success">${NP.icon('check', 'ico-sm')}</span>
            <strong class="v66-kpi-num">${totalSheets.toLocaleString('vi-VN')}</strong>
          </div>
          <div class="v66-kpi-lbl">Phiếu đã chấm</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top">
            <span class="v66-kpi-ico warm">${NP.icon('shield', 'ico-sm')}</span>
            <strong class="v66-kpi-num">100%</strong>
          </div>
          <div class="v66-kpi-lbl">Chấm ngoại tuyến</div>
        </div>
      </div>

      ${!OMR_UI.sessions.length ? `
        <div class="card"><div class="empty-state">
          <div class="empty-ico">${NP.icon('camera', 'ico-lg')}</div>
          <h3>Chưa có kỳ chấm phiếu nào</h3>
          <p>Bấm <strong>+ Kỳ mới</strong> để cấu hình Phần I–II–III và nhập đáp án, hoặc đẩy 1 chạm từ mục Đảo đề trực tuyến.</p>
          <button class="btn btn-primary btn-sm" id="btn-omr-empty-new">${NP.icon('plus', 'ico-sm')} Tạo kỳ chấm mới</button>
        </div></div>
      ` : `
        <div class="exam-card-grid">
          ${OMR_UI.sessions.map((s) => {
            const st = getStruct(s), codeCount = Object.keys(s.answer_keys || {}).length;
            return `
              <div class="exam-card v66-sess-card" style="cursor:pointer;" data-open-sess="${s.id}">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                  <span class="badge badge-teal">${NP.esc(s.subject)} · K${s.grade}</span>
                  <span class="badge ${codeCount ? 'badge-success' : 'badge-warm'}">${codeCount} mã đề · ${(s.scanned_count || 0).toLocaleString('vi-VN')} phiếu</span>
                </div>
                <div class="v66-sess-title">${NP.esc(s.title)}</div>
                <div class="v66-sess-meta">
                  Cấu trúc: <strong>P1:${st.p1_count} · P2:${st.p2_count} · P3:${st.p3_count}</strong> · Đọc tên: <strong>${st.id_mode === 'sbd' ? 'SBD 8 số' : st.id_mode === 'vnedu' ? 'vnEdu' : 'Tự động'}</strong>
                </div>
                <div style="display:flex; gap:6px; margin-top:auto;">
                  <button type="button" class="btn btn-primary btn-sm" data-fast-cam="${s.id}">${NP.icon('camera', 'ico-sm')} Chấm ngay</button>
                  <button type="button" class="btn btn-soft btn-sm" data-open-sess="${s.id}">Mở kỳ chấm</button>
                  <button type="button" class="btn-icon danger" style="margin-left:auto;" data-del-sess="${s.id}" title="Xóa kỳ chấm">${NP.icon('trash', 'ico-sm')}</button>
                </div>
              </div>`;
          }).join('')}
        </div>
      `}
    `;

    const empNew = document.getElementById('btn-omr-empty-new');
    if (empNew) empNew.onclick = openCreateSessionModal;

    container.querySelectorAll('[data-open-sess]').forEach((el) => {
      el.onclick = async (e) => {
        if (e.target.closest('[data-del-sess]') || e.target.closest('[data-fast-cam]')) return;
        const s = OMR_UI.sessions.find((x) => x.id === el.dataset.openSess);
        if (!s) return;
        OMR_UI.curSession = s; setPinnedSession(s); await loadResults(s.id); OMR_UI.view = 'hub'; renderCurrentView();
      };
    });
    container.querySelectorAll('[data-fast-cam]').forEach((b) => {
      b.onclick = async (e) => {
        e.stopPropagation();
        const s = OMR_UI.sessions.find((x) => x.id === b.dataset.fastCam);
        if (!s) return;
        OMR_UI.curSession = s; setPinnedSession(s); await loadResults(s.id); OMR_UI.view = 'camera'; renderCurrentView();
      };
    });
    container.querySelectorAll('[data-del-sess]').forEach((b) => {
      b.onclick = async (e) => {
        e.stopPropagation();
        if (!confirm('Xóa vĩnh viễn kỳ chấm phiếu này cùng toàn bộ điểm đã quét?')) return;
        try {
          if (NP.OMR?.ImageVault?.cleanSessionCloudImages) await NP.OMR.ImageVault.cleanSessionCloudImages(b.dataset.delSess, []).catch(() => {});
          await NP.rpc('rpc_teacher_cleanup_data', { p_token: NP.state.session.token, p_action: 'clean_omr_session', p_target_id: b.dataset.delSess });
          NP.toast('Đã xóa kỳ chấm phiếu.', 'success');
          await loadSessions(); renderSessionList(container);
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });
  }

  // ===================================================================
  // 2. BIỂU MẪU PHÂN CẤP 3 KHỐI MÀU (TẠO MỚI & CẤU HÌNH KỲ CHẤM)
  // ===================================================================
  function buildSubjectSelectHtml(id, currentVal) {
    const list = NP.PRESETS?.SUBJECTS || ['Vật lí', 'Toán học', 'Hóa học', 'Sinh học', 'Tiếng Anh'];
    const cur = currentVal || 'Vật lí', hasCur = list.includes(cur);
    return `<select id="${id}" class="form-control">
      ${list.map((s) => `<option value="${NP.esc(s)}" ${s === cur ? 'selected' : ''}>${NP.esc(s)}</option>`).join('')}
      ${!hasCur ? `<option value="${NP.esc(cur)}" selected>${NP.esc(cur)}</option>` : ''}
      <option value="__other__">Môn khác (tự gõ)...</option>
    </select>`;
  }

  function buildHierarchyFormHtml(pref, st) {
    return `
      <div class="omr-hier-wrap">
        <div class="omr-hier-card">
          <div class="omr-hier-head">
            <span class="omr-hier-title">PHẦN I. Trắc nghiệm nhiều phương án lựa chọn</span>
            <span class="omr-hier-pts" id="${pref}-sum-p1">0,00 đ</span>
          </div>
          <div class="omr-hier-sub">
            <div class="omr-hier-field"><label>Số câu (tối đa 40)</label><input id="${pref}-p1c" class="form-control" type="number" min="0" max="40" value="${st.p1_count}" /></div>
            <div class="omr-hier-field"><label>Điểm / câu</label><input id="${pref}-p1p" class="form-control" type="number" step="0.05" min="0" value="${st.p1_pts}" /></div>
          </div>
        </div>

        <div class="omr-hier-card p2">
          <div class="omr-hier-head">
            <span class="omr-hier-title">PHẦN II. Trắc nghiệm Đúng – Sai</span>
            <span class="omr-hier-pts" id="${pref}-sum-p2">0,00 đ</span>
          </div>
          <div class="omr-hier-sub">
            <div class="omr-hier-field"><label>Số câu Đ/S (tối đa 8)</label><input id="${pref}-p2c" class="form-control" type="number" min="0" max="8" value="${st.p2_count}" /></div>
            <div class="omr-hier-field">
              <label>Thang điểm nhanh</label>
              <div style="display:flex; gap:4px;">
                <button type="button" class="btn btn-soft btn-sm" id="${pref}-tf-eq" style="flex:1; padding:5px 4px; font-size:11px;">Chia đều (0,25)</button>
                <button type="button" class="btn btn-outline btn-sm" id="${pref}-tf-2018" style="flex:1; padding:5px 4px; font-size:11px;">Thi TN THPT</button>
              </div>
            </div>
          </div>
          <div class="omr-hier-sub cols-4">
            <div class="omr-hier-field"><label>Đúng 1 ý</label><input id="${pref}-tf1" class="form-control" type="number" step="0.05" min="0" value="${st.p2_scale[0]}" /></div>
            <div class="omr-hier-field"><label>Đúng 2 ý</label><input id="${pref}-tf2" class="form-control" type="number" step="0.05" min="0" value="${st.p2_scale[1]}" /></div>
            <div class="omr-hier-field"><label>Đúng 3 ý</label><input id="${pref}-tf3" class="form-control" type="number" step="0.05" min="0" value="${st.p2_scale[2]}" /></div>
            <div class="omr-hier-field"><label>Đúng 4 ý</label><input id="${pref}-tf4" class="form-control" type="number" step="0.05" min="0" value="${st.p2_scale[3]}" /></div>
          </div>
        </div>

        <div class="omr-hier-card p3">
          <div class="omr-hier-head">
            <span class="omr-hier-title">PHẦN III. Trắc nghiệm Trả lời ngắn</span>
            <span class="omr-hier-pts" id="${pref}-sum-p3">0,00 đ</span>
          </div>
          <div class="omr-hier-sub">
            <div class="omr-hier-field"><label>Số câu TLN (tối đa 6)</label><input id="${pref}-p3c" class="form-control" type="number" min="0" max="6" value="${st.p3_count}" /></div>
            <div class="omr-hier-field"><label>Điểm / câu</label><input id="${pref}-p3p" class="form-control" type="number" step="0.05" min="0" value="${st.p3_pts}" /></div>
          </div>
        </div>

        <div class="omr-hier-total">
          <span>Tổng Trắc nghiệm: <strong id="${pref}-tot-tn">0,00 đ</strong></span>
          <span id="${pref}-tot-note"></span>
        </div>
      </div>`;
  }

  function bindHierarchyLiveCalc(pref) {
    const val = (id) => { const n = parseFloat(String(document.getElementById(`${pref}-${id}`)?.value || '0').replace(',', '.')); return isNaN(n) ? 0 : n; };
    const fmt = (n) => n.toFixed(2).replace('.', ',') + ' đ';
    const recalc = () => {
      const p1 = val('p1c') * val('p1p'), p2 = val('p2c') * val('tf4'), p3 = val('p3c') * val('p3p');
      const tot = Math.round((p1 + p2 + p3) * 100) / 100;
      const e1 = document.getElementById(`${pref}-sum-p1`); if (e1) e1.textContent = fmt(p1);
      const e2 = document.getElementById(`${pref}-sum-p2`); if (e2) e2.textContent = fmt(p2);
      const e3 = document.getElementById(`${pref}-sum-p3`); if (e3) e3.textContent = fmt(p3);
      const et = document.getElementById(`${pref}-tot-tn`); if (et) et.textContent = fmt(tot);
      const en = document.getElementById(`${pref}-tot-note`);
      if (en) {
        if (Math.abs(tot - 10) < 0.01) { en.textContent = '✓ Tròn 10,00 đ'; en.style.color = '#15803D'; }
        else if (tot < 10) { en.textContent = `Phần IV Tự luận: ${fmt(10 - tot)}`; en.style.color = '#0369A1'; }
        else { en.textContent = `⚠ Vượt 10đ (+${fmt(tot - 10)})`; en.style.color = '#DC2626'; }
      }
    };
    ['p1c', 'p1p', 'p2c', 'tf1', 'tf2', 'tf3', 'tf4', 'p3c', 'p3p'].forEach((id) => {
      const el = document.getElementById(`${pref}-${id}`);
      if (el) { el.addEventListener('input', recalc); el.addEventListener('change', recalc); }
    });
    const b2018 = document.getElementById(`${pref}-tf-2018`);
    const bEq = document.getElementById(`${pref}-tf-eq`);
    const syncScaleBtns = () => {
      const t1 = val('tf1'), t2 = val('tf2'), t3 = val('tf3');
      const isEq = Math.abs(t1 - 0.25) < 0.01 && Math.abs(t2 - 0.5) < 0.01 && Math.abs(t3 - 0.75) < 0.01;
      const isTn = Math.abs(t1 - 0.1) < 0.01 && Math.abs(t2 - 0.25) < 0.01 && Math.abs(t3 - 0.5) < 0.01;
      if (bEq) { bEq.classList.toggle('btn-soft', isEq); bEq.classList.toggle('btn-outline', !isEq); }
      if (b2018) { b2018.classList.toggle('btn-soft', isTn); b2018.classList.toggle('btn-outline', !isTn); }
    };
    ['tf1', 'tf2', 'tf3', 'tf4'].forEach((id) => {
      const el = document.getElementById(`${pref}-${id}`);
      if (el) el.addEventListener('input', syncScaleBtns);
    });
    if (b2018) b2018.onclick = () => {
      document.getElementById(`${pref}-tf1`).value = 0.1; document.getElementById(`${pref}-tf2`).value = 0.25;
      document.getElementById(`${pref}-tf3`).value = 0.5; document.getElementById(`${pref}-tf4`).value = 1.0;
      recalc(); syncScaleBtns();
    };
    if (bEq) bEq.onclick = () => {
      document.getElementById(`${pref}-tf1`).value = 0.25; document.getElementById(`${pref}-tf2`).value = 0.5;
      document.getElementById(`${pref}-tf3`).value = 0.75; document.getElementById(`${pref}-tf4`).value = 1.0;
      recalc(); syncScaleBtns();
    };
    recalc(); syncScaleBtns();
    return recalc;
  }

  function bindSubjectOtherPrompt(selId) {
    const sel = document.getElementById(selId);
    if (!sel) return;
    sel.addEventListener('change', () => {
      if (sel.value === '__other__') {
        const custom = prompt('Nhập tên môn thi:', '');
        if (custom && custom.trim()) {
          const opt = document.createElement('option');
          opt.value = custom.trim(); opt.textContent = custom.trim();
          sel.insertBefore(opt, sel.lastElementChild); sel.value = custom.trim();
        } else sel.selectedIndex = 0;
      }
    });
  }

  // ===================================================================
  // V6.6 PRO — THƯ VIỆN GỢI Ý TÊN KỲ CHẤM THÔNG MINH & TẠO NHANH DẢI MÃ ĐỀ
  // ===================================================================
  function expandCodeRange(fromRaw, toRaw) {
    const fStr = String(fromRaw || '').replace(/\D/g, '');
    const tStr = String(toRaw || '').replace(/\D/g, '');
    if (!fStr || !tStr) return { ok: false, err: 'Nhập đủ ô Từ mã và Đến mã (VD: 0201 → 0204).' };
    const fNum = parseInt(fStr, 10), tNum = parseInt(tStr, 10);
    if (isNaN(fNum) || isNaN(tNum)) return { ok: false, err: 'Mã đề phải là chữ số.' };
    if (tNum < fNum) return { ok: false, err: 'Mã kết thúc phải lớn hơn hoặc bằng mã bắt đầu.' };
    const count = tNum - fNum + 1;
    if (count > 48) return { ok: false, err: `Dải quá lớn (${count} mã). Giới hạn an toàn tối đa 48 mã/lần.` };
    const padLen = Math.max(4, fStr.length, tStr.length);
    const codes = [];
    for (let n = fNum; n <= tNum; n++) codes.push(String(n).padStart(padLen, '0'));
    return { ok: true, codes };
  }

  function buildSmartExamTitleCatalog(preferredSubject) {
    const allSubs = (NP.PRESETS && Array.isArray(NP.PRESETS.SUBJECTS)) ? NP.PRESETS.SUBJECTS : ['Vật lí', 'Toán học', 'Hóa học', 'Sinh học', 'Tiếng Anh', 'Lịch sử', 'Địa lí', 'GDKT & PL', 'Tin học', 'Công nghệ (Công nghiệp)', 'Công nghệ (Nông nghiệp)', 'Giáo dục QP & AN', 'Ngữ văn'];
    const pref = preferredSubject || 'Vật lí';
    const orderedSubs = [pref, ...allSubs.filter((x) => x !== pref)];
    const exams = [
      'Cuối HKI', 'Giữa HKI', 'Cuối HKII', 'Giữa HKII',
      'KTĐG TX – Lần 1', 'KTĐG TX – Lần 2', 'KTĐG TX – Lần 3', 'KTĐG TX – Lần 4',
      'Thi thử TN THPT – Lần 1', 'Thi thử TN THPT – Lần 2', 'Thi thử TN THPT – Lần 3',
      'Khảo sát chất lượng đầu năm'
    ];
    const grades = ['12', '11', '10'];
    const out = [];
    orderedSubs.forEach((sub, sIdx) => {
      exams.forEach((ex) => {
        const gList = ex.startsWith('Thi thử') ? ['12'] : grades;
        gList.forEach((g) => {
          const label = `${ex} – ${sub} ${g}`;
          out.push({
            label,
            norm: NP.removeAccents(label).toLowerCase(),
            subject: sub,
            grade: g,
            priority: sIdx === 0 ? 0 : 1
          });
        });
      });
    });
    return out;
  }

  function bindSmartTitleAutocomplete(inputId, subSelectId, gradeSelectId) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const parent = inp.parentElement;
    if (!parent) return;
    parent.classList.add('v66-ac-wrap');
    let menu = parent.querySelector('.v66-ac-menu');
    if (!menu) {
      menu = document.createElement('div');
      menu.className = 'v66-ac-menu';
      menu.style.display = 'none';
      parent.appendChild(menu);
    }

    const uSub = (document.getElementById(subSelectId)?.value) || NP.state?.session?.user?.subject_specialty || 'Vật lí';
    const catalog = buildSmartExamTitleCatalog(uSub);

    const renderList = (query) => {
      const q = NP.removeAccents(String(query || '').trim()).toLowerCase();
      const curSub = document.getElementById(subSelectId)?.value || uSub;
      let hits;
      if (!q) {
        hits = catalog.filter((it) => it.subject === curSub).slice(0, 8);
      } else {
        const toks = q.split(/\s+/).filter(Boolean);
        hits = catalog
          .filter((it) => toks.every((tk) => it.norm.includes(tk)))
          .sort((a, b) => ((a.subject === curSub ? 0 : 1) - (b.subject === curSub ? 0 : 1)) || (a.priority - b.priority))
          .slice(0, 10);
      }
      if (!hits.length) { menu.style.display = 'none'; return; }
      menu.innerHTML = `
        <div class="v66-ac-hint">Gợi ý thông minh (chạm để chọn hoặc gõ tự do)</div>
        ${hits.map((it, i) => `
          <button type="button" class="v66-ac-item" data-ac-idx="${i}">
            <span>${NP.esc(it.label)}</span>
            <span class="v66-ac-tag">${NP.esc(it.subject)} · K${it.grade}</span>
          </button>`).join('')}`;
      menu.style.display = 'block';
      menu.querySelectorAll('[data-ac-idx]').forEach((b) => {
        b.onmousedown = (ev) => {
          ev.preventDefault();
          const picked = hits[Number(b.dataset.acIdx)];
          if (!picked) return;
          inp.value = picked.label;
          const sEl = document.getElementById(subSelectId);
          if (sEl && Array.from(sEl.options).some((o) => o.value === picked.subject)) sEl.value = picked.subject;
          const gEl = document.getElementById(gradeSelectId);
          if (gEl) gEl.value = picked.grade;
          menu.style.display = 'none';
        };
      });
    };

    inp.addEventListener('focus', () => renderList(inp.value));
    inp.addEventListener('input', () => renderList(inp.value));
    inp.addEventListener('blur', () => setTimeout(() => { menu.style.display = 'none'; }, 160));
  }

  function openCodeRangeModal(session) {
    const existing = Object.keys(session.answer_keys || {}).sort();
    const ecoRng = NP.Ecosystem?.getDefaultCodeRange ? NP.Ecosystem.getDefaultCodeRange(session.subject || 'Vật lí', 4) : { from: '0201', to: '0204' };
    const defFrom = existing.length ? existing[0] : ecoRng.from;
    const defTo = existing.length ? String(parseInt(existing[0], 10) + 3).padStart(4, '0') : ecoRng.to;
    NP.openModal({
      title: 'Tạo nhanh dải mã đề thi', icon: 'key',
      bodyHtml: `
        <div class="info-banner teal" style="margin-bottom:10px; font-size:12.5px;">
          ${NP.icon('key', 'ico-sm')}
          <div>Nhập khoảng mã đề 4 số theo quy ước môn (VD: Vật lí <strong>0201 → 0204</strong>, GDKT&amp;PL <strong>0501 → 0504</strong>). Các mã đã có đáp án sẽ được <strong>giữ nguyên</strong>.</div>
        </div>
        <div class="v66-range-grid">
          <div class="form-group" style="margin:0;"><label class="form-label">Từ mã đề</label><input id="rng-from" class="form-control code-mono" value="${NP.esc(defFrom)}" maxlength="4" inputmode="numeric" placeholder="0501" /></div>
          <div class="v66-range-arrow">→</div>
          <div class="form-group" style="margin:0;"><label class="form-label">Đến mã đề</label><input id="rng-to" class="form-control code-mono" value="${NP.esc(defTo)}" maxlength="4" inputmode="numeric" placeholder="0504" /></div>
        </div>
        <div id="rng-preview" class="v66-range-pv" style="margin-top:10px;"></div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button type="button" class="btn btn-primary btn-sm" id="btn-rng-apply">${NP.icon('check', 'ico-sm')} Tạo dải mã ngay</button>`
    });
    const fEl = document.getElementById('rng-from'), tEl = document.getElementById('rng-to');
    const pvEl = document.getElementById('rng-preview'), okBtn = document.getElementById('btn-rng-apply');
    const syncPv = () => {
      const r = expandCodeRange(fEl.value, tEl.value);
      if (!r.ok) {
        pvEl.innerHTML = `<span style="color:#DC2626; font-weight:700;">⚠ ${NP.esc(r.err)}</span>`;
        okBtn.disabled = true;
      } else {
        const previewStr = r.codes.length <= 8 ? r.codes.join(', ') : `${r.codes.slice(0, 6).join(', ')} ... ${r.codes[r.codes.length - 1]}`;
        pvEl.innerHTML = `<span style="color:#0F766E; font-weight:800;">✓ Sẽ tạo ${r.codes.length} mã:</span> <span class="code-mono">${NP.esc(previewStr)}</span>`;
        okBtn.disabled = false;
      }
    };
    fEl.oninput = syncPv; tEl.oninput = syncPv; syncPv();
    okBtn.onclick = () => {
      const r = expandCodeRange(fEl.value, tEl.value);
      if (!r.ok) return NP.toast(r.err, 'warn');
      session.answer_keys = session.answer_keys || {};
      let added = 0;
      r.codes.forEach((cd) => {
        if (!session.answer_keys[cd]) { session.answer_keys[cd] = { p1: {}, p2: {}, p3: {} }; added++; }
      });
      OMR_UI.activeKeyCode = r.codes[0];
      setKeysDirty(true);
      NP.closeModal();
      NP.toast(added ? `Đã tạo thêm ${added} mã đề (${r.codes[0]} → ${r.codes[r.codes.length - 1]}). Bấm Lưu đáp án sau khi nhập!` : 'Các mã đề trong dải đã tồn tại sẵn!', 'success');
      renderCurrentView();
    };
  }

  function openCreateSessionModal() {
    const u = NP.state?.session?.user || {}, st = defaultStructure();
    const defSubj = NP.Ecosystem?.getMyPrimarySubject ? NP.Ecosystem.getMyPrimarySubject() : (u.subject_specialty || 'Vật lí');
    const defRng = NP.Ecosystem?.getDefaultCodeRange ? NP.Ecosystem.getDefaultCodeRange(defSubj, 4) : { from: '0201', to: '0204', text: '0201, 0202, 0203, 0204' };
    NP.openModal({
      title: 'Tạo kỳ chấm mới', icon: 'camera', size: 'lg',
      bodyHtml: `
        <div class="form-group"><label class="form-label">Tên kỳ chấm *</label><input id="ns-title" class="form-control" autocomplete="off" placeholder="Gõ nhanh: cuối, giữa, tx, thi thử..." /></div>
        <div class="form-grid-3">
          <div class="form-group"><label class="form-label">Môn thi</label>${buildSubjectSelectHtml('ns-sub', defSubj)}</div>
          <div class="form-group"><label class="form-label">Khối</label><select id="ns-grade" class="form-control"><option value="12">Khối 12</option><option value="11">Khối 11</option><option value="10">Khối 10</option></select></div>
          <div class="form-group"><label class="form-label">Mẫu nhanh</label>
            <select id="ns-preset" class="form-control">
              <option value="7991">Chuẩn 3 phần (12; 2; 4 + TL)</option>
              <option value="tn">Thi THPT (18; 4; 6)</option>
              <option value="mcq40">40 câu ABCD (0,25đ)</option>
              <option value="custom">Tùy chỉnh thủ công (Mọi môn)</option>
            </select>
          </div>
        </div>
        ${buildHierarchyFormHtml('ns', st)}
        <div class="v66-range-box">
          <div style="font-size:12px; font-weight:800; color:var(--primary-hover); margin-bottom:6px;">Tạo nhanh dải mã đề theo môn (VD: 0201 → 0204 hoặc 0501 → 0504)</div>
          <div class="v66-range-grid">
            <input id="ns-code-from" class="form-control code-mono" value="${defRng.from}" maxlength="4" inputmode="numeric" placeholder="Từ mã (${defRng.from})" />
            <div class="v66-range-arrow">→</div>
            <input id="ns-code-to" class="form-control code-mono" value="${defRng.to}" maxlength="4" inputmode="numeric" placeholder="Đến mã (${defRng.to})" />
            <button type="button" class="btn btn-soft btn-sm" id="ns-code-gen" style="white-space:nowrap;">Tạo dải</button>
          </div>
          <div id="ns-range-pv" class="v66-range-pv" style="margin-top:5px;"></div>
        </div>
        <div class="form-grid-2" style="margin-top:8px;">
          <div class="form-group"><label class="form-label">Chế độ đọc tên học sinh</label>
            <select id="ns-idmode" class="form-control">
              <option value="auto" selected>Tự động (SBD 8 số &amp; vnEdu)</option>
              <option value="sbd">SBD 8 chữ số riêng (GK / CK)</option>
              <option value="vnedu">8 số cuối mã vnEdu (Thường xuyên)</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">Danh sách mã đề 4 số ban đầu</label><input id="ns-codes" class="form-control code-mono" value="${defRng.text}" /></div>
        </div>`,
      footerHtml: `<button class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button class="btn btn-primary btn-sm" id="ns-save">${NP.icon('check', 'ico-sm')} Tạo kỳ chấm</button>`
    });

    bindSubjectOtherPrompt('ns-sub');
    bindSmartTitleAutocomplete('ns-title', 'ns-sub', 'ns-grade');
    const recalc = bindHierarchyLiveCalc('ns');

    // Liên kết ô Từ mã -> Đến mã tự động cập nhật danh sách mã đề
    const cfEl = document.getElementById('ns-code-from'), ctEl = document.getElementById('ns-code-to');
    const cInp = document.getElementById('ns-codes'), cPv = document.getElementById('ns-range-pv');
    const applyRangeToNs = (showToast = false) => {
      const r = expandCodeRange(cfEl.value, ctEl.value);
      if (!r.ok) {
        cPv.innerHTML = `<span style="color:#DC2626;">${NP.esc(r.err)}</span>`;
        if (showToast) NP.toast(r.err, 'warn');
        return;
      }
      cInp.value = r.codes.join(', ');
      const shortStr = r.codes.length <= 6 ? r.codes.join(', ') : `${r.codes.slice(0, 4).join(', ')} ... ${r.codes[r.codes.length - 1]}`;
      cPv.innerHTML = `<span style="color:#0F766E; font-weight:700;">✓ ${r.codes.length} mã đề:</span> <span class="code-mono">${NP.esc(shortStr)}</span>`;
      if (showToast) NP.toast(`Đã sinh ${r.codes.length} mã đề (${r.codes[0]} → ${r.codes[r.codes.length - 1]})!`, 'success');
    };
    cfEl.addEventListener('input', () => applyRangeToNs(false));
    ctEl.addEventListener('input', () => applyRangeToNs(false));
    document.getElementById('ns-code-gen').onclick = () => applyRangeToNs(true);
    const nsSubEl = document.getElementById('ns-sub');
    if (nsSubEl) {
      nsSubEl.addEventListener('change', () => {
        if (!NP.Ecosystem?.getDefaultCodeRange || nsSubEl.value === '__other__') return;
        const r = NP.Ecosystem.getDefaultCodeRange(nsSubEl.value, 4);
        cfEl.value = r.from; ctEl.value = r.to;
        applyRangeToNs(false);
      });
    }
    applyRangeToNs(false);

    document.getElementById('ns-preset').onchange = (e) => {
      const v = e.target.value;
      if (v === '7991') {
        document.getElementById('ns-p1c').value = 12; document.getElementById('ns-p1p').value = 0.25;
        document.getElementById('ns-p2c').value = 2; document.getElementById('ns-p3c').value = 4; document.getElementById('ns-p3p').value = 0.5;
        document.getElementById('ns-tf-eq')?.click();
      } else if (v === 'tn') {
        document.getElementById('ns-p1c').value = 18; document.getElementById('ns-p1p').value = 0.25;
        document.getElementById('ns-p2c').value = 4; document.getElementById('ns-p3c').value = 6; document.getElementById('ns-p3p').value = 0.25;
        document.getElementById('ns-tf-2018')?.click();
      } else if (v === 'mcq40') {
        document.getElementById('ns-p1c').value = 40; document.getElementById('ns-p1p').value = 0.25;
        document.getElementById('ns-p2c').value = 0; document.getElementById('ns-p3c').value = 0;
      }
      recalc();
    };

    document.getElementById('ns-save').onclick = async () => {
      const title = document.getElementById('ns-title').value.trim();
      if (!title) return NP.toast('Vui lòng nhập tên kỳ chấm.', 'warn');
      const codes = document.getElementById('ns-codes').value.split(/[\s,;|]+/).map((x) => x.trim()).filter(Boolean);
      const answerKeys = {}; codes.forEach((c) => { answerKeys[c] = { p1: {}, p2: {}, p3: {} }; });
      const idMode = document.getElementById('ns-idmode').value;
      const p1c = Number(document.getElementById('ns-p1c').value) || 0, p1p = Number(document.getElementById('ns-p1p').value) || 0.25;
      const p2c = Number(document.getElementById('ns-p2c').value) || 0, p3c = Number(document.getElementById('ns-p3c').value) || 0;
      const p3p = Number(document.getElementById('ns-p3p').value) || 0.5, tf4 = Number(document.getElementById('ns-tf4').value) || 1.0;

      try {
        const res = await NP.rpc('rpc_omr_save_session', {
          p_token: NP.state.session.token,
          p_payload: {
            title, subject: document.getElementById('ns-sub').value || 'Vật lí',
            grade: Number(document.getElementById('ns-grade').value) || 12,
            sheet_template: 'QM2025_CV1239', id_mode: idMode,
            target_class_ids: (NP.state.classes || []).map((c) => c.id),
            structure_config: {
              p1_count: p1c, p1_pts: p1p, p2_count: p2c,
              p2_scale: [Number(document.getElementById('ns-tf1').value) || 0.25, Number(document.getElementById('ns-tf2').value) || 0.5, Number(document.getElementById('ns-tf3').value) || 0.75, tf4],
              p3_count: p3c, p3_pts: p3p, p3_strict_format: true, id_mode: idMode, grading_mode: 'tn_only'
            },
            answer_keys: answerKeys
          }
        });
        NP.closeModal();
        NP.toast('Đã tạo kỳ chấm mới! Nhập đáp án hoặc bấm Nạp file / Ảnh.', 'success');
        await loadSessions();
        OMR_UI.curSession = OMR_UI.sessions.find((x) => x.id === res.id) || OMR_UI.sessions[0];
        if (OMR_UI.curSession) setPinnedSession(OMR_UI.curSession);
        OMR_UI.results = []; OMR_UI.activeKeyCode = codes[0] || ''; OMR_UI.justConfigured = true; OMR_UI.view = 'keys';
        renderCurrentView();
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  function renderHubHeader(title, showBackToHub = true) {
    const s = OMR_UI.curSession;
    const activeTop = OMR_UI.view === 'camera' ? 'camera' : OMR_UI.view === 'keys' ? 'keys' : (OMR_UI.view === 'list' ? 'list' : '');
    return `${renderCommandBar(activeTop)}
    <div class="page-header"><div>
      <button class="btn btn-outline btn-sm" id="btn-omr-nav-back" style="margin-bottom:6px;">
        ${NP.icon('arrowLeft', 'ico-sm')} ${showBackToHub ? `Về bảng điều khiển (${NP.esc(s.title)})` : 'Danh sách kỳ chấm'}
      </button>
      <h1 class="page-title">${NP.esc(title)}</h1>
    </div></div>`;
  }

  function renderSessionHub(container) {
    const s = OMR_UI.curSession, st = getStruct(s), codeCnt = Object.keys(s.answer_keys || {}).length;
    const menus = [
      { id: 'keys', ico: 'key', title: '1. Đáp án & Mã đề', desc: `${codeCnt} mã đề • Nhập nhanh / sửa câu`, tone: 'teal' },
      { id: 'camera', ico: 'camera', title: '2. Chấm bài Camera', desc: 'Quét 4 khóa chống ảo + Ảnh chụp', tone: 'success' },
      { id: 'results', ico: 'fileText', title: `3. Bài đã chấm (${OMR_UI.results.length})`, desc: 'Nhấn giữ chọn & Chia sẻ PDF Zalo', tone: 'warm' },
      { id: 'export', ico: 'download', title: '4. Xuất & Chia sẻ', desc: 'Excel vnEdu, Google Sheets, PDF', tone: 'teal' },
      { id: 'stats', ico: 'chart', title: '5. Phổ điểm & Đồ thị', desc: 'Đồ thị cột 10 khoảng & xếp loại', tone: 'success' },
      { id: 'config', ico: 'settings', title: '6. Cấu hình kỳ chấm', desc: `P1:${st.p1_count} P2:${st.p2_count} P3:${st.p3_count} • ${st.id_mode === 'sbd' ? 'SBD 8 số' : st.id_mode === 'vnedu' ? 'vnEdu' : 'Tự động'}`, tone: 'warm' }
    ];

    container.innerHTML = `
      ${renderHubHeader(s.title, false)}
      ${buildOfflineBannerHtml(s.id)}
      <div class="info-banner teal">${NP.icon('shield', 'ico-sm')}
        <div><strong>${NP.esc(s.subject)} – Khối ${s.grade}</strong> • <strong>P1:${st.p1_count} | P2:${st.p2_count} | P3:${st.p3_count}</strong> • Định danh: <strong>${NP.esc(getIdModeLabel(st.id_mode))}</strong></div>
      </div>
      <div class="exam-card-grid v4-hub-grid">
        ${menus.map((m) => `
          <button type="button" class="exam-card" data-hub-go="${m.id}" style="text-align:left; cursor:pointer; flex-direction:row; align-items:center; gap:12px;">
            <div class="stat-ico ${m.tone}">${NP.icon(m.ico, 'ico-lg')}</div>
            <div style="flex:1; min-width:0;">
              <div class="v4-hub-title" style="font-size:14.5px; font-weight:900; color:var(--text-main); margin-bottom:2px;">${m.title}</div>
              <div class="v4-hub-desc" style="font-size:12px; color:var(--text-sub); line-height:1.35;">${m.desc}</div>
            </div>
            <span class="v4-hub-arrow" style="color:var(--text-muted);">${NP.icon('arrowRight', 'ico-sm')}</span>
          </button>`).join('')}
      </div>`;

    document.getElementById('btn-omr-nav-back').onclick = () => { OMR_UI.view = 'list'; renderCurrentView(); };
    container.querySelectorAll('[data-hub-go]').forEach((b) => {
      b.onclick = () => { if (b.dataset.hubGo === 'export') return openExportHubModal(); OMR_UI.view = b.dataset.hubGo; renderCurrentView(); };
    });
  }

  async function saveCurrentAnswerKeys(silent = false) {
    const s = OMR_UI.curSession;
    if (!s) return false;
    try {
      await NP.rpc('rpc_omr_save_session', { p_token: NP.state.session.token, p_payload: { id: s.id, title: s.title, answer_keys: s.answer_keys } });
      saveSessionsCache(OMR_UI.sessions);
      setKeysDirty(false);
      if (!silent) NP.toast('Đã lưu bảng đáp án lên máy chủ & bộ đệm Offline!', 'success');
      return true;
    } catch (err) { NP.toast(err.message, 'error'); return false; }
  }

  function renderKeysView(container) {
    const s = OMR_UI.curSession, st = getStruct(s);
    s.answer_keys = s.answer_keys || {};
    const codes = Object.keys(s.answer_keys).sort();
    if (!OMR_UI.activeKeyCode || !s.answer_keys[OMR_UI.activeKeyCode]) OMR_UI.activeKeyCode = codes[0] || '';
    const curCode = OMR_UI.activeKeyCode;
    const kObj = curCode ? (s.answer_keys[curCode] = Object.assign({ p1: {}, p2: {}, p3: {} }, s.answer_keys[curCode])) : null;
    const p1RowsMob = Math.max(1, Math.ceil((st.p1_count || 0) / 2));
    const p1ColsLg = (st.p1_count || 0) >= 24 ? 4 : ((st.p1_count || 0) >= 15 ? 3 : 2);
    const p1RowsLg = Math.max(1, Math.ceil((st.p1_count || 0) / p1ColsLg));

    container.innerHTML = `
      ${renderHubHeader(`Đáp án — ${s.title}`, true)}
      <div class="toolbar" style="margin-bottom:10px; gap:7px;">
        <div class="class-pills" style="margin-bottom:0; gap:6px;">
          ${codes.map((c) => {
            const ok = isCodeKeyComplete(s.answer_keys[c], st);
            return `<button class="class-pill ${c === curCode ? 'active' : ''}" data-kcode="${NP.esc(c)}">Mã ${NP.esc(c)}<span class="omr-code-dot ${ok ? 'ok' : 'miss'}" title="${ok ? 'Đủ đáp án' : 'Còn câu chưa điền'}"></span></button>`;
          }).join('')}
          <button class="btn btn-soft btn-sm" id="btn-add-kcode">${NP.icon('plus', 'ico-sm')} Thêm mã</button>
          <button class="btn btn-outline btn-sm" id="btn-add-krange">${NP.icon('key', 'ico-sm')} Dải mã</button>
          <button class="btn btn-warm btn-sm" id="btn-import-bulk-keys">${NP.icon('upload', 'ico-sm')} Nạp file / Ảnh</button>
        </div>
        <div class="toolbar-right" style="gap:6px;">
          ${curCode ? `<button class="btn btn-danger-soft btn-sm" id="btn-del-kcode">Xóa ${NP.esc(curCode)}</button>` : ''}
          <button class="btn btn-primary btn-sm ${OMR_UI.keysDirty ? 'v51-save-shimmer' : ''}" id="btn-save-keys">${NP.icon('save', 'ico-sm')} Lưu đáp án</button>
        </div>
      </div>

      ${!curCode ? `<div class="card"><div class="empty-state"><h3>Chưa có mã đề nào</h3><p>Bấm <strong>Thêm mã</strong> để nhập tay hoặc <strong>Nạp file / Ảnh</strong> từ Excel / Word / PDF.</p></div></div>` : `
        <div class="card"><div class="card-body">
          ${st.p1_count > 0 ? `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:6px;">
              <h3 style="font-size:15px; font-weight:900; color:var(--primary-hover); margin:0;">PHẦN I — Trắc nghiệm ABCD (${st.p1_count} câu • Xếp dọc)</h3>
              <span class="badge badge-teal">Mã ${NP.esc(curCode)}</span>
            </div>
            <div class="omr-p1-vert-grid ${p1ColsLg > 2 ? 'has-many' : ''}" style="--p1-rows:${p1RowsMob}; --p1-rows-lg:${p1RowsLg};">
              ${Array.from({ length: st.p1_count }, (_, i) => {
                const q = String(i + 1), cur = kObj.p1[q] || '';
                return `<div class="omr-p1-row">
                  <span class="omr-p1-num">${q}.</span>
                  <div class="omr-p1-btns">${['A', 'B', 'C', 'D'].map((l) => `<button type="button" class="omr-p1-btn ${cur === l ? 'answered' : ''}" data-kp1="${q}" data-val="${l}">${l}</button>`).join('')}</div>
                </div>`;
              }).join('')}
            </div>` : ''}

          ${st.p2_count > 0 ? `
            <h3 style="font-size:15px; font-weight:900; margin:6px 0 10px; color:var(--primary-hover);">PHẦN II — Đúng / Sai (${st.p2_count} câu)</h3>
            <div class="form-grid-2" style="margin-bottom:16px;">
              ${Array.from({ length: st.p2_count }, (_, i) => {
                const q = String(i + 1), o = kObj.p2[q] || {};
                return `<div style="padding:10px 11px; border:1.5px solid var(--border); border-radius:11px; background:var(--bg-main);">
                  <strong style="display:block; font-size:14px; margin-bottom:7px;">Câu ${q}</strong>
                  <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:6px;">
                    ${['a', 'b', 'c', 'd'].map((sub) => {
                      const v = o[sub];
                      return `<button type="button" class="omr-p2-btn ${v === true ? 'is-t' : v === false ? 'is-f' : ''}" data-kp2="${q}" data-sub="${sub}">${sub})${v === true ? 'Đ' : v === false ? 'S' : '?'}</button>`;
                    }).join('')}
                  </div>
                </div>`;
              }).join('')}
            </div>` : ''}

          ${st.p3_count > 0 ? `
            <h3 style="font-size:15px; font-weight:900; margin:6px 0 10px; color:var(--primary-hover);">PHẦN III — Trả lời ngắn (${st.p3_count} câu • ≤4 ký tự)</h3>
            <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(136px, 1fr)); gap:10px;">
              ${Array.from({ length: st.p3_count }, (_, i) => {
                const q = String(i + 1);
                return `<div class="omr-p3-card">
                  <label class="form-label" style="font-size:13.5px; font-weight:800; margin-bottom:5px;">Câu ${q}</label>
                  <input class="form-control code-mono omr-p3-inp" type="text" inputmode="decimal" maxlength="6" data-kp3="${q}" value="${NP.esc(kObj.p3[q] || '')}" placeholder="VD: 43,3" autocomplete="off" />
                  <div class="omr-p3-qkeys">
                    <button type="button" class="omr-p3-qk" data-p3k="${q}" data-ch="-" title="Dấu âm (−)">−</button>
                    <button type="button" class="omr-p3-qk" data-p3k="${q}" data-ch="," title="Dấu phẩy (,)">,</button>
                    <button type="button" class="omr-p3-qk" data-p3k="${q}" data-ch="BS" title="Xóa 1 ký tự">⌫</button>
                  </div>
                </div>`;
              }).join('')}
            </div>` : ''}
        </div></div>`}
    `;

    const guardBeforeSwitch = async (nextFn) => {
      if (OMR_UI.keysDirty) {
        if (confirm('Bạn có thay đổi đáp án chưa lưu. Lưu ngay trước khi chuyển?')) await saveCurrentAnswerKeys(false);
        else setKeysDirty(false);
      }
      nextFn();
    };

    document.getElementById('btn-omr-nav-back').onclick = () => guardBeforeSwitch(() => { OMR_UI.view = 'hub'; renderCurrentView(); });
    container.querySelectorAll('[data-kcode]').forEach((b) => {
      b.onclick = () => { if (b.dataset.kcode !== curCode) guardBeforeSwitch(() => { OMR_UI.activeKeyCode = b.dataset.kcode; renderCurrentView(); }); };
    });
    const bkBtn = document.getElementById('btn-import-bulk-keys');
    if (bkBtn) bkBtn.onclick = openBulkImportKeysModal;
    const rngBtn = document.getElementById('btn-add-krange');
    if (rngBtn) rngBtn.onclick = () => openCodeRangeModal(s);
    document.getElementById('btn-add-kcode').onclick = () => {
      const nc = prompt('Nhập mã đề 4 số mới (VD: 0201):', '0201');
      if (!nc || !nc.trim()) return;
      const clean = nc.trim();
      if (!s.answer_keys[clean]) s.answer_keys[clean] = { p1: {}, p2: {}, p3: {} };
      OMR_UI.activeKeyCode = clean; setKeysDirty(true); renderCurrentView();
    };
    const delBtn = document.getElementById('btn-del-kcode');
    if (delBtn) delBtn.onclick = () => { if (!confirm(`Xóa đáp án mã đề ${curCode}?`)) return; delete s.answer_keys[curCode]; OMR_UI.activeKeyCode = ''; setKeysDirty(true); renderCurrentView(); };

    if (curCode) {
      container.querySelectorAll('[data-kp1]').forEach((b) => {
        b.onclick = () => {
          const q = b.dataset.kp1, val = b.dataset.val;
          kObj.p1[q] = val;
          container.querySelectorAll(`[data-kp1="${q}"]`).forEach((x) => x.classList.toggle('answered', x.dataset.val === val));
          setKeysDirty(true);
        };
      });
      container.querySelectorAll('[data-kp2]').forEach((b) => {
        b.onclick = () => {
          const q = b.dataset.kp2, sub = b.dataset.sub;
          kObj.p2[q] = kObj.p2[q] || {};
          const nv = kObj.p2[q][sub] === true ? false : true;
          kObj.p2[q][sub] = nv;
          b.className = `omr-p2-btn ${nv ? 'is-t' : 'is-f'}`;
          b.textContent = `${sub})${nv ? 'Đ' : 'S'}`;
          setKeysDirty(true);
        };
      });
      container.querySelectorAll('[data-kp3]').forEach((inp) => {
        const onEd = () => { kObj.p3[inp.dataset.kp3] = inp.value.trim(); setKeysDirty(true); };
        inp.addEventListener('input', onEd);
        inp.addEventListener('change', onEd);
      });
      container.querySelectorAll('[data-p3k]').forEach((btn) => {
        btn.onclick = (e) => {
          e.preventDefault();
          const q = btn.dataset.p3k, ch = btn.dataset.ch;
          const inp = container.querySelector(`[data-kp3="${q}"]`);
          if (!inp) return;
          let v = String(inp.value || '');
          if (ch === 'BS') v = v.slice(0, -1);
          else if (ch === '-') v = v.startsWith('-') ? v.slice(1) : ('-' + v).slice(0, 4);
          else if (ch === ',') { if (!v.includes(',') && !v.includes('.') && v.length < 4) v += ','; }
          inp.value = v; kObj.p3[q] = v.trim(); setKeysDirty(true); inp.focus();
        };
      });
    }
    document.getElementById('btn-save-keys').onclick = () => saveCurrentAnswerKeys(false);
  }

  // ===================================================================
  // 4. MỤC 2: CHẤM BÀI CAMERA (3 THẺ TÁC VỤ + CẤU HÌNH NHANH)
  // ===================================================================
  function makeCamCtx() {
    const s = OMR_UI.curSession;
    return {
      session: s,
      struct: getStruct(s),
      camCfg: OMR_UI.camCfg,
      forcedExamCode: OMR_UI.forcedExamCode,
      getCount: () => OMR_UI.results.length,
      reloadResults: () => loadResults(s.id),
      onExit: () => renderCurrentView(),
      onGoResults: () => { OMR_UI.view = 'results'; renderCurrentView(); },
      onAfterBatch: () => {
        const b = document.getElementById('btn-cam-to-results');
        if (b) b.textContent = `Bài đã chấm (${OMR_UI.results.length})`;
      }
    };
  }

  function renderCameraHubView(container) {
    const s = OMR_UI.curSession, st = getStruct(s), c = OMR_UI.camCfg;
    const codes = Object.keys(s.answer_keys || {}).sort();

    const fmtHoldDesc = (sec) => `4 khóa chống điểm ảo · Giữ điểm ${sec ? String(sec).replace('.', ',') + ' giây' : 'tới khi chạm'} để chép lên giấy · Đèn Flash`;
    const boostShimmer = !!OMR_UI.justConfigured;
    OMR_UI.justConfigured = false;
    container.innerHTML = `
      ${renderCommandBar('camera')}
      ${buildOfflineBannerHtml(s.id)}
      ${!codes.length ? `<div class="info-banner danger">${NP.icon('alert', 'ico-sm')}<div>Chưa có bảng đáp án nào! Bấm tab <strong>Đáp án</strong> ở trên để nhập hoặc nạp file trước khi quét chấm.</div></div>` : ''}

      <div class="omr-act-list">
        <button type="button" class="omr-act-card hero v66-cam-hero-shimmer ${boostShimmer ? 'is-fresh' : ''}" id="btn-open-fs-cam">
          <div class="omr-act-ico c1">${NP.icon('camera', 'ico-lg')}</div>
          <div style="flex:1; min-width:0;">
            <div style="font-size:15px; font-weight:900; color:var(--text-main);">Quét phiếu tự động (Toàn màn hình)</div>
            <div id="omr-cam-hero-desc" style="font-size:12px; color:var(--text-sub);">${fmtHoldDesc(c.holdSec)}</div>
          </div>
          <span style="color:var(--primary);">${NP.icon('arrowRight', 'ico-sm')}</span>
        </button>

        <button type="button" class="omr-act-card" id="btn-native-cam">
          <div class="omr-act-ico c2">${NP.icon('qr', 'ico-lg')}</div>
          <div style="flex:1; min-width:0;">
            <div style="font-size:14.5px; font-weight:800; color:var(--text-main);">Chụp bằng Camera gốc điện thoại</div>
            <div style="font-size:12px; color:var(--text-sub);">Lấy nét pha + HDR sắc nét (tốt khi phòng thiếu sáng hoặc giấy nhăn)</div>
          </div>
          <span style="color:var(--text-muted);">${NP.icon('arrowRight', 'ico-sm')}</span>
        </button>

        <button type="button" class="omr-act-card" id="btn-batch-gallery">
          <div class="omr-act-ico c3">${NP.icon('upload', 'ico-lg')}</div>
          <div style="flex:1; min-width:0;">
            <div style="font-size:14.5px; font-weight:800; color:var(--text-main);">Chấm hàng loạt từ ảnh chụp sẵn</div>
            <div style="font-size:12px; color:var(--text-sub);">Chọn nhiều ảnh phiếu từ thư viện máy để chấm 1 lượt</div>
          </div>
          <span style="color:var(--text-muted);">${NP.icon('arrowRight', 'ico-sm')}</span>
        </button>
      </div>

      <input type="file" id="inp-omr-native" accept="image/*" capture="environment" style="display:none;" />
      <input type="file" id="inp-omr-batch" accept="image/*" multiple style="display:none;" />
      <div id="omr-batch-status" style="display:none; margin-bottom:10px;"></div>

      <div class="card">
        <div class="card-header">
          <strong>Cài đặt Camera &amp; Khóa chống chấm ảo</strong>
          <button type="button" class="btn btn-soft btn-sm" id="btn-cam-to-results">Bài đã chấm (${OMR_UI.results.length})</button>
        </div>
        <div class="card-body">
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Mã đề chấm</label>
              <select id="cc-code" class="form-control">
                <option value="">Tự đọc Mã đề 4 số trên phiếu</option>
                ${codes.map((cd) => `<option value="${NP.esc(cd)}" ${OMR_UI.forcedExamCode === cd ? 'selected' : ''}>Cố định Mã ${NP.esc(cd)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Giữ màn hình chép điểm lên giấy</label>
              <select id="cc-hold" class="form-control">
                <option value="1" ${Number(c.holdSec) === 1 ? 'selected' : ''}>1 giây (Siêu tốc)</option>
                <option value="1.5" ${Number(c.holdSec) === 1.5 ? 'selected' : ''}>1,5 giây (Mặc định • Nhanh &amp; Rõ)</option>
                <option value="2" ${Number(c.holdSec) === 2 ? 'selected' : ''}>2 giây (Nhịp vừa)</option>
                <option value="3" ${Number(c.holdSec) === 3 ? 'selected' : ''}>3 giây (Chậm rãi)</option>
                <option value="4" ${Number(c.holdSec) === 4 ? 'selected' : ''}>4 giây (Thong thả ghi điểm)</option>
                <option value="0" ${Number(c.holdSec) === 0 ? 'selected' : ''}>Dừng hẳn tới khi bấm Tiếp</option>
              </select>
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Độ nhạy nét tô bút chì</label>
              <select id="cc-sens" class="form-control">
                <option value="light" ${c.sensitivity === 'light' ? 'selected' : ''}>Nhạy (chì 2B mờ)</option>
                <option value="normal" ${c.sensitivity === 'normal' ? 'selected' : ''}>Chuẩn (Khuyên dùng)</option>
                <option value="strict" ${c.sensitivity === 'strict' ? 'selected' : ''}>Chặt (chống vết tẩy)</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Định danh đang dùng</label>
              <input class="form-control" value="${NP.esc(getIdModeLabel(st.id_mode))}" readonly style="background:var(--bg-main);" />
            </div>
          </div>
          <div class="form-grid-2">
            <label class="switch-row"><span><strong>Khớp danh sách lớp</strong> (Bật: thiếu SBD dừng hỏi tên • Tắt hoặc chưa nạp lớp: chấm tự do toàn quốc, vẫn lấy đủ điểm &amp; xuất PDF)</span><input type="checkbox" id="cc-req-sbd" ${c.requireSbdMatch ? 'checked' : ''} /></label>
            <label class="switch-row"><span><strong>Tự ghi đè</strong> khi quét lại cùng 1 học sinh</span><input type="checkbox" id="cc-over" ${c.overwriteDuplicate ? 'checked' : ''} /></label>
            <label class="switch-row"><span><strong>Tiếng bíp xác nhận</strong> (3 âm phân biệt)</span><input type="checkbox" id="cc-beep" ${c.beep ? 'checked' : ''} /></label>
            <label class="switch-row"><span><strong>Rung phản hồi</strong> trên điện thoại</span><input type="checkbox" id="cc-vib" ${c.vibrate ? 'checked' : ''} /></label>
            <label class="switch-row" style="grid-column:1 / -1;"><span><strong>Đồng bộ ảnh lên máy tính (đám mây)</strong> — Tự xóa mây sau 7 ngày; ảnh trên điện thoại chấm vẫn giữ nguyên</span><input type="checkbox" id="cc-cloud" ${c.syncCloudImages !== false ? 'checked' : ''} /></label>
          </div>
        </div>
      </div>`;

    const _bBack = document.getElementById('btn-omr-nav-back'); if (_bBack) _bBack.onclick = () => { OMR_UI.view = 'hub'; renderCurrentView(); };
    document.getElementById('btn-cam-to-results').onclick = () => { OMR_UI.view = 'results'; renderCurrentView(); };
    document.getElementById('btn-open-fs-cam').onclick = () => NP.OMR_CAM.openFullscreenScanner(makeCamCtx());
    document.getElementById('btn-native-cam').onclick = () => { NP.OMR.unlockAudio(); document.getElementById('inp-omr-native').click(); };
    document.getElementById('btn-batch-gallery').onclick = () => { NP.OMR.unlockAudio(); document.getElementById('inp-omr-batch').click(); };
    const statusBox = document.getElementById('omr-batch-status');
    document.getElementById('inp-omr-native').onchange = (e) => { NP.OMR_CAM.handlePhotoBatch(makeCamCtx(), e.target.files, statusBox); e.target.value = ''; };
    document.getElementById('inp-omr-batch').onchange = (e) => { NP.OMR_CAM.handlePhotoBatch(makeCamCtx(), e.target.files, statusBox); e.target.value = ''; };

    const syncCfg = () => {
      OMR_UI.forcedExamCode = document.getElementById('cc-code').value;
      OMR_UI.camCfg.holdSec = Number(document.getElementById('cc-hold').value);
      OMR_UI.camCfg.sensitivity = document.getElementById('cc-sens').value;
      OMR_UI.camCfg.requireSbdMatch = document.getElementById('cc-req-sbd').checked;
      OMR_UI.camCfg.overwriteDuplicate = document.getElementById('cc-over').checked;
      OMR_UI.camCfg.beep = document.getElementById('cc-beep').checked;
      OMR_UI.camCfg.vibrate = document.getElementById('cc-vib').checked;
      const ccEl = document.getElementById('cc-cloud'); if (ccEl) OMR_UI.camCfg.syncCloudImages = ccEl.checked;
      NP.OMR_CAM.saveCamCfg(OMR_UI.camCfg);
      const hdEl = document.getElementById('omr-cam-hero-desc');
      if (hdEl) hdEl.textContent = fmtHoldDesc(OMR_UI.camCfg.holdSec);
    };
    ['cc-code', 'cc-hold', 'cc-sens', 'cc-req-sbd', 'cc-over', 'cc-beep', 'cc-vib', 'cc-cloud'].forEach((id) => {
      const el = document.getElementById(id); if (el) el.onchange = syncCfg;
    });
  }

  // ===================================================================
  // 5. MỤC 3: BÀI ĐÃ CHẤM MẬT ĐỘ CAO + NHẤN GIỮ CHỌN & CHIA SẺ ZALO
  // ===================================================================
  function sortVnEduAlphaB(arr) {
    return [...arr].sort((a, b) => {
      const ca = String(a.class_code || 'ZZZ'), cb = String(b.class_code || 'ZZZ');
      if (ca !== cb) return ca.localeCompare(cb, 'vi');
      const oa = Number(a.order_index || 9999), ob = Number(b.order_index || 9999);
      if (oa !== ob) return oa - ob;
      const na = String(a.student_full_name || a.student_name_manual || ''), nb = String(b.student_full_name || b.student_name_manual || '');
      const fa = na.trim().split(/\s+/).pop() || '', fb = nb.trim().split(/\s+/).pop() || '';
      return fa.localeCompare(fb, 'vi') || na.localeCompare(nb, 'vi');
    });
  }

  async function bulkDeleteResults(ids) {
    if (!ids.length) return;
    if (!confirm(`Xóa vĩnh viễn ${ids.length} phiếu bài làm đã chọn?`)) return;
    for (const id of ids) {
      await NP.rpc('rpc_omr_delete_result', { p_token: NP.state.session.token, p_result_id: id }).catch(() => {});
      await NP.OMR.ImageVault.remove(id);
      await NP.OMR.ImageVault.removeCloudForResult(OMR_UI.curSession?.id, id).catch(() => {});
      OMR_UI.selectedIds.delete(id);
    }
    OMR_UI.selectMode = false;
    NP.toast(`Đã xóa ${ids.length} phiếu.`, 'success');
    renderCurrentView();
  }

  async function openBulkEssayModal() {
    const s = OMR_UI.curSession;
    if (!s) return;
    const scaleInfo = getSessionScaleInfo(s, OMR_UI.results);
    const maxP4 = scaleInfo.maxP4 || 3;
    const classCodes = [...new Set(OMR_UI.results.map((r) => r.class_code).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
    let activeCls = (OMR_UI.filterClass && OMR_UI.filterClass !== 'all' && classCodes.includes(OMR_UI.filterClass)) ? OMR_UI.filterClass : (classCodes[0] || 'all');

    const renderBody = () => {
      const targetList = sortVnEduAlphaB(
        activeCls === 'all' ? OMR_UI.results : OMR_UI.results.filter((r) => r.class_code === activeCls)
      );
      const maxTNStr = String(scaleInfo.maxTN).replace(/\.00$/, '');
      const maxP4Str = String(maxP4).replace(/\.00$/, '');
      const maxAllStr = String(scaleInfo.maxAll).replace(/\.00$/, '');

      NP.openModal({
        title: `Nhập điểm Tự luận (Tối đa ${maxP4Str}đ) — ${s.title}`,
        icon: 'edit',
        size: 'lg',
        bodyHtml: `
          <div class="info-banner teal" style="margin-bottom:10px; font-size:12.5px;">
            ${NP.icon('info', 'ico-sm')}
            <div>Gõ điểm Tự luận (0 – ${maxP4Str}đ) rồi nhấn <strong>Enter</strong> để nhảy nhanh sang em tiếp theo. Bỏ trống hoặc để 0 với em chưa chấm Tự luận.</div>
          </div>
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <label style="font-size:12.5px; font-weight:700;">Lọc lớp:</label>
              <select id="v53-es-cls" class="form-control" style="width:auto; min-width:140px; height:34px; padding:4px 8px; font-weight:700;">
                <option value="all" ${activeCls === 'all' ? 'selected' : ''}>Tất cả lớp (${OMR_UI.results.length})</option>
                ${classCodes.map((c) => `<option value="${NP.esc(c)}" ${activeCls === c ? 'selected' : ''}>Lớp ${NP.esc(c)} (${OMR_UI.results.filter((x) => x.class_code === c).length})</option>`).join('')}
              </select>
            </div>
            <span class="badge badge-teal">TN (/${maxTNStr}đ) + TL (/${maxP4Str}đ) = Tổng (/${maxAllStr}đ)</span>
          </div>
          <div style="max-height:52vh; overflow-y:auto; border:1px solid var(--border); border-radius:10px;">
            <table class="v53-essay-tbl">
              <thead><tr><th style="width:46px;">STT</th><th>Họ và tên</th><th style="width:76px; text-align:center;">Điểm TN</th><th style="width:94px; text-align:center;">Tự luận</th><th style="width:82px; text-align:center;">Tổng</th></tr></thead>
              <tbody>
                ${targetList.map((r, idx) => {
                  const tn = Math.round(((Number(r.score_p1 || 0) + Number(r.score_p2 || 0) + Number(r.score_p3 || 0))) * 100) / 100;
                  const p4 = Number(r.score_p4 || 0);
                  const tot = Math.round((tn + p4) * 100) / 100;
                  return `<tr>
                    <td style="text-align:center; font-weight:700; color:var(--text-sub);">${r.order_index || (idx + 1)}</td>
                    <td><strong>${NP.esc(r.student_full_name || r.student_name_manual || 'Chưa gắn tên')}</strong>${r.class_code ? ` <span style="font-size:11.5px; color:var(--text-sub);">(${NP.esc(r.class_code)})</span>` : ''}</td>
                    <td style="text-align:center; font-weight:700;">${tn.toFixed(2).replace(/\.00$/, '')}</td>
                    <td style="text-align:center;"><input type="number" class="form-control v53-essay-inp" data-erid="${r.id}" data-tn="${tn}" data-orig="${p4}" step="0.25" min="0" max="${maxP4}" value="${p4 > 0 ? p4 : ''}" placeholder="0" /></td>
                    <td style="text-align:center; font-weight:900; color:var(--primary-hover);" data-etot="${r.id}">${tot.toFixed(2).replace(/\.00$/, '')}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
          <label class="switch-row" style="margin-top:10px;">
            <span><strong>Chuyển thống kê &amp; Excel sang Thang tổng (${maxAllStr}đ)</strong> sau khi lưu</span>
            <input type="checkbox" id="v53-es-enable-mode" checked />
          </label>`,
        footerHtml: `
          <button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-v53-es-save">${NP.icon('save', 'ico-sm')} Lưu điểm Tự luận</button>`
      });

      const clsSel = document.getElementById('v53-es-cls');
      if (clsSel) clsSel.onchange = (e) => { activeCls = e.target.value; renderBody(); };

      const inps = [...document.querySelectorAll('.v53-essay-inp')];
      inps.forEach((inp, idx) => {
        inp.oninput = () => {
          const tn = Number(inp.dataset.tn || 0);
          let v = Math.max(0, Math.min(maxP4, Number(inp.value) || 0));
          const totEl = document.querySelector(`[data-etot="${inp.dataset.erid}"]`);
          if (totEl) totEl.textContent = (Math.round((tn + v) * 100) / 100).toFixed(2).replace(/\.00$/, '');
        };
        inp.onkeydown = (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (inps[idx + 1]) { inps[idx + 1].focus(); inps[idx + 1].select(); }
          }
        };
      });

      document.getElementById('btn-v53-es-save').onclick = async () => {
        const changed = [];
        for (const inp of inps) {
          const orig = Number(inp.dataset.orig || 0);
          const val = Math.max(0, Math.min(maxP4, Number(inp.value) || 0));
          if (Math.abs(val - orig) > 0.001) {
            const rec = OMR_UI.results.find((x) => x.id === inp.dataset.erid);
            if (rec) changed.push({ rec, val, tn: Number(inp.dataset.tn || 0) });
          }
        }
        const enableMode = !!document.getElementById('v53-es-enable-mode')?.checked;
        const btn = document.getElementById('btn-v53-es-save');
        btn.disabled = true;
        btn.innerHTML = `<span class="spinner-sm"></span> Đang lưu ${changed.length} bài...`;
        try {
          for (const item of changed) {
            const newTotal = Math.round((item.tn + item.val) * 100) / 100;
            await NP.rpc('rpc_omr_save_result', {
              p_token: NP.state.session.token,
              p_payload: {
                id: item.rec.id,
                session_id: s.id,
                score_p4: item.val,
                total_score: newTotal
              }
            }, 9000);
            item.rec.score_p4 = item.val;
            item.rec.total_score = newTotal;
          }
          if (enableMode && changed.some((x) => x.val > 0)) {
            const st = Object.assign({}, getStruct(s), { grading_mode: 'with_essay' });
            await NP.rpc('rpc_omr_save_session', {
              p_token: NP.state.session.token,
              p_payload: { id: s.id, title: s.title, subject: s.subject, grade: s.grade, structure_config: st }
            }).catch(() => {});
            s.structure_config = st;
            OMR_UI.statsScaleMode = 'auto';
          }
          NP.closeModal();
          NP.toast(changed.length ? `Đã lưu điểm Tự luận cho ${changed.length} học sinh!` : 'Không có điểm nào thay đổi.', 'success');
          renderCurrentView();
        } catch (err) {
          NP.toast('Lỗi lưu điểm Tự luận: ' + err.message, 'error');
          btn.disabled = false;
          btn.innerHTML = `${NP.icon('save', 'ico-sm')} Lưu điểm Tự luận`;
        }
      };
    };

    renderBody();
  }

  async function renderResultsView(container) {
    const s = OMR_UI.curSession;
    await loadResults(s.id);

    const classCounts = new Map();
    OMR_UI.results.forEach((r) => {
      if (r.class_code) classCounts.set(r.class_code, (classCounts.get(r.class_code) || 0) + 1);
    });
    const classCodes = [...classCounts.keys()].sort((a, b) => a.localeCompare(b, 'vi'));
    if (OMR_UI.filterClass !== 'all' && !classCounts.has(OMR_UI.filterClass)) OMR_UI.filterClass = 'all';

    let list = [...OMR_UI.results];
    if (OMR_UI.filterClass !== 'all') list = list.filter((r) => r.class_code === OMR_UI.filterClass);
    if (OMR_UI.filterMode === 'unmatched') list = list.filter((r) => !r.student_id && !r.roster_student_id);
    else if (OMR_UI.filterMode === 'matched') list = list.filter((r) => !!(r.student_id || r.roster_student_id));

    const scaleInfo = getSessionScaleInfo(s, OMR_UI.results);
    if (OMR_UI.sortMode === 'score_desc') list.sort((a, b) => getEffectiveScore(b, scaleInfo) - getEffectiveScore(a, scaleInfo));
    else if (OMR_UI.sortMode === 'score_asc') list.sort((a, b) => getEffectiveScore(a, scaleInfo) - getEffectiveScore(b, scaleInfo));
    else if (OMR_UI.sortMode === 'order' || OMR_UI.filterClass !== 'all') list = sortVnEduAlphaB(list);

    const imgMap = {};
    await Promise.all(list.map(async (r) => {
      const loc = await NP.OMR.ImageVault.get(r.id);
      imgMap[r.id] = { nameCropDataUrl: loc?.nameCropDataUrl || r.name_crop_url || '' };
    }));

    const selCnt = OMR_UI.selectedIds.size;
    const showSelBar = OMR_UI.selectMode || selCnt > 0;
    const cloudSt = NP.OMR?.ImageVault?.getCloudStatus ? NP.OMR.ImageVault.getCloudStatus(OMR_UI.results, 7) : { cloudCount: 0, minDaysLeft: 7, expiringSoon: false };
    const cloudBadge = cloudSt.cloudCount > 0
      ? `<span class="badge ${cloudSt.expiringSoon ? 'badge-warm' : 'badge-teal'}">${cloudSt.minDaysLeft <= 1 ? 'Sắp hết hạn' : `Còn ${cloudSt.minDaysLeft} ngày`} • ${cloudSt.cloudCount} ảnh</span>`
      : `<span class="badge badge-gray">Đám mây đang trống</span>`;
    const pdfBtnLabel = OMR_UI.filterClass !== 'all' ? `PDF lớp ${OMR_UI.filterClass} (${list.length})` : `Lưu PDF (${list.length})`;
    const cloudBarHtml = OMR_UI.results.length ? `
      <div class="omr-cloud-bar ${cloudSt.expiringSoon ? 'is-warn' : ''}">
        <div class="omr-cloud-info">
          <div class="omr-cloud-ico">${NP.icon(cloudSt.cloudCount ? 'clock' : 'cloudCheck', 'ico-sm')}</div>
          <div>
            <div class="omr-cloud-title"><span>Ảnh trên máy tính tự xóa sau 7 ngày</span>${cloudBadge}</div>
            <div class="omr-cloud-sub">Lưu PDF/ZIP về máy trước hạn. Bảng điểm &amp; ảnh gốc trên điện thoại chấm vẫn còn nguyên.</div>
          </div>
        </div>
        <div class="omr-cloud-acts">
          <button type="button" class="btn btn-soft btn-sm" id="btn-cloud-save-pdf" title="Tải PDF theo đúng lớp đang lọc (xếp Alpha B vnEdu)">${NP.icon('download', 'ico-sm')} ${NP.esc(pdfBtnLabel)}</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-cloud-clean-open" title="Dọn ảnh trên đám mây cho nhẹ dữ liệu">${NP.icon('cloudOff', 'ico-sm')} Dọn ảnh mây</button>
        </div>
      </div>` : '';

    container.innerHTML = `
      ${renderHubHeader(`Bài đã chấm (${OMR_UI.results.length}) — ${s.title}`, true)}
      ${buildOfflineBannerHtml(s.id)}
      ${cloudBarHtml}
      ${showSelBar ? `
        <div class="omr-sel-bar">
          <div style="display:flex; align-items:center; gap:8px;">
            <button type="button" id="btn-sel-exit" title="Bỏ chọn">${NP.icon('x', 'ico-sm')}</button>
            <strong style="font-size:14px;">Đã chọn ${selCnt}</strong>
          </div>
          <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
            <button type="button" id="btn-sel-all">${selCnt === list.length && list.length > 0 ? 'BỎ HẾT' : 'TẤT CẢ'}</button>
            <button type="button" class="primary" id="btn-sel-share" ${selCnt ? '' : 'disabled'}>${NP.icon('share', 'ico-sm')} PDF / CHIA SẺ</button>
            <button type="button" class="danger" id="btn-sel-del-direct" ${selCnt ? '' : 'disabled'} title="Xóa các bài đã chọn">${NP.icon('trash', 'ico-sm')} XÓA</button>
            <button type="button" id="btn-sel-more" title="Lưu ảnh lẻ">${NP.icon('moreV', 'ico-sm')}</button>
          </div>
        </div>
      ` : ''}
      <div class="omr-res-toolbar">
        <select id="res-class" class="form-control" style="font-weight:700; min-width:116px;">
          <option value="all" ${OMR_UI.filterClass === 'all' ? 'selected' : ''}>Tất cả lớp (${OMR_UI.results.length})</option>
          ${classCodes.map((c) => `<option value="${NP.esc(c)}" ${OMR_UI.filterClass === c ? 'selected' : ''}>Lớp ${NP.esc(c)} (${classCounts.get(c)})</option>`).join('')}
        </select>
        <select id="res-filter" class="form-control" style="min-width:105px;">
          <option value="all" ${OMR_UI.filterMode === 'all' ? 'selected' : ''}>Mọi bài (${list.length})</option>
          <option value="matched" ${OMR_UI.filterMode === 'matched' ? 'selected' : ''}>Đã gắn tên</option>
          <option value="unmatched" ${OMR_UI.filterMode === 'unmatched' ? 'selected' : ''}>Chưa gắn tên</option>
        </select>
        <select id="res-sort" class="form-control" style="min-width:112px;">
          <option value="order" ${(OMR_UI.sortMode === 'order' || OMR_UI.filterClass !== 'all') ? 'selected' : ''}>STT Alpha B</option>
          <option value="newest" ${(OMR_UI.sortMode === 'newest' && OMR_UI.filterClass === 'all') ? 'selected' : ''}>Mới nhất</option>
          <option value="score_desc" ${OMR_UI.sortMode === 'score_desc' ? 'selected' : ''}>Điểm cao → thấp</option>
          <option value="score_asc" ${OMR_UI.sortMode === 'score_asc' ? 'selected' : ''}>Điểm thấp → cao</option>
        </select>
        ${scaleInfo.hasEssay ? `<button type="button" class="btn btn-soft btn-sm" id="btn-res-essay" style="height:36px; white-space:nowrap;" title="Nhập điểm Tự luận nhanh theo lớp">${NP.icon('edit', 'ico-sm')} Tự luận</button>` : ''}
        <button type="button" class="btn btn-primary btn-sm" id="btn-res-to-cam" style="height:36px;" title="Mở Camera chấm tiếp">${NP.icon('camera', 'ico-sm')}</button>
      </div>

      ${!list.length ? `<div class="card"><div class="empty-state"><h3>Chưa có phiếu bài làm nào</h3><button class="btn btn-primary btn-sm" id="btn-empty-cam">${NP.icon('camera', 'ico-sm')} Mở Camera chấm ngay</button></div></div>` : `
        <div class="omr-res-list">
          ${list.map((r) => {
            const imgs = imgMap[r.id] || {}, isSel = OMR_UI.selectedIds.has(r.id);
            const hasStu = !!(r.student_id || r.roster_student_id);
            const nameTxt = hasStu
              ? `${r.order_index ? r.order_index + '. ' : ''}${r.student_full_name}${r.class_code ? ' (' + r.class_code + ')' : ''}`
              : (r.student_name_manual || 'Chưa gắn tên (chạm để chọn)');
            const sbdTxt = r.exam_sbd || r.sbd_scanned || '________';
            return `<div class="omr-res-row ${isSel ? 'selected' : ''}" data-rid="${r.id}">
              <div class="omr-row-chk-wrap">
                <input type="checkbox" class="omr-row-chk" data-chk-rid="${r.id}" ${isSel ? 'checked' : ''} aria-label="Chọn bài ${NP.esc(nameTxt)}" />
              </div>
              <div class="omr-res-left">
                ${imgs.nameCropDataUrl ? `<img class="omr-res-crop" src="${imgs.nameCropDataUrl}" alt="Tên HS" />` : ''}
                <div class="omr-res-name ${hasStu ? '' : 'warn'}">${NP.esc(nameTxt)}</div>
              </div>
              <div class="omr-res-right">
                <div class="omr-res-sbd">SBD: ${NP.esc(sbdTxt)}</div>
                <div class="omr-res-code">Mã đề: <strong>${NP.esc(r.exam_code_scanned)}</strong>${r._offline ? ' <span class="badge badge-warm" style="padding:1px 5px;font-size:10px;">Offline</span>' : ''}${r.drive_file_id ? ' <span class="badge badge-success" style="padding:1px 5px;font-size:10px;">Drive</span>' : ''}</div>
                <div class="omr-res-score">${formatScoreWithDenom(r.total_score, r.score_p4, scaleInfo)}</div>
              </div>
            </div>`;
          }).join('')}
        </div>
        <div style="font-size:11.5px; color:var(--text-muted); text-align:center; margin-top:6px;">
          Mẹo: Tích ô bên trái (hoặc nhấn giữ) để chọn nhiều bài → bấm <strong>PDF / Chia sẻ</strong> hoặc nút <strong>Xóa</strong> ngay phía trên.
        </div>`}
    `;

    document.getElementById('btn-omr-nav-back').onclick = () => { OMR_UI.selectMode = false; OMR_UI.selectedIds.clear(); OMR_UI.view = 'hub'; renderCurrentView(); };
    const ec = document.getElementById('btn-empty-cam'); if (ec) ec.onclick = () => { OMR_UI.view = 'camera'; renderCurrentView(); };
    const bSavePdf = document.getElementById('btn-cloud-save-pdf');
    if (bSavePdf) bSavePdf.onclick = () => {
      const exportList = sortVnEduAlphaB(list);
      const sessTag = OMR_UI.filterClass !== 'all' ? Object.assign({}, s, { title: `${s.title}_Lop_${OMR_UI.filterClass}` }) : s;
      NP.OMR_CAM.exportOrSharePdf(sessTag, OMR_UI.results, exportList.map((x) => x.id));
    };
    const bCloudClean = document.getElementById('btn-cloud-clean-open');
    if (bCloudClean) bCloudClean.onclick = () => openCloudImagesModal(container);

    if (showSelBar) {
      document.getElementById('btn-sel-exit').onclick = () => { OMR_UI.selectMode = false; OMR_UI.selectedIds.clear(); renderCurrentView(); };
      document.getElementById('btn-sel-all').onclick = () => {
        if (OMR_UI.selectedIds.size === list.length && list.length > 0) {
          OMR_UI.selectedIds.clear();
          OMR_UI.selectMode = false;
        } else {
          list.forEach((r) => OMR_UI.selectedIds.add(r.id));
          OMR_UI.selectMode = true;
        }
        renderCurrentView();
      };
      document.getElementById('btn-sel-share').onclick = () => {
        const pickedOrdered = sortVnEduAlphaB(list.filter((r) => OMR_UI.selectedIds.has(r.id))).map((r) => r.id);
        openShareResultsModal(pickedOrdered.length ? pickedOrdered : [...OMR_UI.selectedIds]);
      };
      document.getElementById('btn-sel-del-direct').onclick = () => bulkDeleteResults([...OMR_UI.selectedIds]);
      document.getElementById('btn-sel-more').onclick = () => openSelectionMoreModal([...OMR_UI.selectedIds]);
    }

    document.getElementById('res-class').onchange = (e) => {
      OMR_UI.filterClass = e.target.value;
      if (OMR_UI.filterClass !== 'all') OMR_UI.sortMode = 'order';
      OMR_UI.selectedIds.clear();
      OMR_UI.selectMode = false;
      renderCurrentView();
    };
    document.getElementById('res-filter').onchange = (e) => { OMR_UI.filterMode = e.target.value; renderCurrentView(); };
    document.getElementById('res-sort').onchange = (e) => { OMR_UI.sortMode = e.target.value; renderCurrentView(); };
    const bEss = document.getElementById('btn-res-essay');
    if (bEss) bEss.onclick = openBulkEssayModal;
    document.getElementById('btn-res-to-cam').onclick = () => { OMR_UI.view = 'camera'; renderCurrentView(); };

    container.querySelectorAll('.omr-row-chk').forEach((chk) => {
      chk.onclick = (e) => { e.stopPropagation(); };
      chk.onchange = (e) => {
        e.stopPropagation();
        const rid = chk.dataset.chkRid;
        if (chk.checked) OMR_UI.selectedIds.add(rid); else OMR_UI.selectedIds.delete(rid);
        OMR_UI.selectMode = OMR_UI.selectedIds.size > 0;
        renderCurrentView();
      };
    });

    container.querySelectorAll('.omr-res-row').forEach((row) => {
      const rid = row.dataset.rid;
      let timer = null, didLong = false;
      const start = (e) => {
        if (e.target.closest('.omr-row-chk-wrap')) return;
        didLong = false;
        timer = setTimeout(() => {
          didLong = true; OMR_UI.selectMode = true; OMR_UI.selectedIds.add(rid);
          if (OMR_UI.camCfg.vibrate) NP.OMR.vibrateFeedback('success');
          renderCurrentView();
        }, 380);
      };
      const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };
      row.addEventListener('pointerdown', start);
      row.addEventListener('pointerup', cancel);
      row.addEventListener('pointerleave', cancel);
      row.addEventListener('pointermove', cancel);
      row.addEventListener('contextmenu', (e) => e.preventDefault());
      row.onclick = (e) => {
        if (e.target.closest('.omr-row-chk-wrap')) return;
        if (didLong) return;
        if (OMR_UI.selectMode) {
          if (OMR_UI.selectedIds.has(rid)) OMR_UI.selectedIds.delete(rid); else OMR_UI.selectedIds.add(rid);
          if (!OMR_UI.selectedIds.size) OMR_UI.selectMode = false;
          renderCurrentView();
        } else {
          const rec = OMR_UI.results.find((x) => x.id === rid);
          if (rec) openEditResultModal(rec);
        }
      };
    });
  }

  function openSelectionMoreModal(ids) {
    NP.openModal({
      title: `Thao tác với ${ids.length} phiếu đã chọn`, icon: 'moreV',
      bodyHtml: `<div style="display:flex; flex-direction:column; gap:8px;">
        <button class="btn btn-soft btn-block" id="sm-save-imgs">${NP.icon('download', 'ico-sm')} Lưu ảnh về máy (${ids.length} phiếu)</button>
        <button class="btn btn-danger-soft btn-block" id="sm-del-bulk">${NP.icon('trash', 'ico-sm')} Xóa ${ids.length} phiếu đã chọn</button>
      </div>`,
      footerHtml: `<button class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });
    document.getElementById('sm-save-imgs').onclick = async () => { NP.closeModal(); await NP.OMR_CAM.exportOrShareImages(OMR_UI.curSession, OMR_UI.results, ids, false); };
    document.getElementById('sm-del-bulk').onclick = async () => {
      if (!confirm(`Xóa vĩnh viễn ${ids.length} phiếu bài làm đã chọn?`)) return;
      NP.closeModal();
      for (const id of ids) {
        await NP.rpc('rpc_omr_delete_result', { p_token: NP.state.session.token, p_result_id: id }).catch(() => {});
        await NP.OMR.ImageVault.remove(id);
        await NP.OMR.ImageVault.removeCloudForResult(OMR_UI.curSession?.id, id).catch(() => {});
        OMR_UI.selectedIds.delete(id);
      }
      OMR_UI.selectMode = false; NP.toast(`Đã xóa ${ids.length} phiếu.`, 'success'); renderCurrentView();
    };
  }

  function openShareResultsModal(ids) {
    if (!ids.length) return NP.toast('Chưa chọn phiếu nào.', 'warn');
    NP.openModal({
      title: `Chia sẻ / Xuất ${ids.length} bài làm`, icon: 'share',
      bodyHtml: `<div style="display:flex; flex-direction:column; gap:9px;">
        <button class="btn btn-outline btn-block" id="sh-img" style="justify-content:flex-start; padding:12px 14px; font-size:14px;">${NP.icon('camera', 'ico-sm')} Chia sẻ file ảnh (.JPG)</button>
        <button class="btn btn-outline btn-block" id="sh-zip" style="justify-content:flex-start; padding:12px 14px; font-size:14px;">${NP.icon('download', 'ico-sm')} Chia sẻ file nén (.ZIP)</button>
        <button class="btn btn-primary btn-block" id="sh-pdf" style="justify-content:flex-start; padding:12px 14px; font-size:14px;">${NP.icon('printer', 'ico-sm')} Chia sẻ file PDF (Gộp ${ids.length} bài → Zalo / Drive)</button>
      </div>`,
      footerHtml: `<button class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">THOÁT</button>`
    });
    document.getElementById('sh-img').onclick = async () => { NP.closeModal(); await NP.OMR_CAM.exportOrShareImages(OMR_UI.curSession, OMR_UI.results, ids, true); };
    document.getElementById('sh-zip').onclick = async () => { NP.closeModal(); await NP.OMR_CAM.exportOrShareZip(OMR_UI.curSession, OMR_UI.results, ids); };
    document.getElementById('sh-pdf').onclick = async () => { NP.closeModal(); await NP.OMR_CAM.exportOrSharePdf(OMR_UI.curSession, OMR_UI.results, ids); };
  }

  // ===================================================================
  // 6. SỬA TAY ĐỦ 4 PHẦN (GỒM PHẦN II ĐÚNG/SAI) + XUẤT / THỐNG KÊ / CẤU HÌNH
  // ===================================================================
  async function openEditResultModal(rec) {
    const s = OMR_UI.curSession, st = getStruct(s), codes = Object.keys(s.answer_keys || {}).sort();
    const pool = NP.Roster ? NP.Roster.getCombinedStudentsForOmr() : (NP.state.students || []).filter((x) => !x.is_archived);
    const ans = JSON.parse(JSON.stringify(rec.answers_json || { p1: {}, p2: {}, p3: {} }));
    let bestImgs = await NP.OMR.ImageVault.getBest(rec.id, rec.image_url || '', rec.name_crop_url || '');
    if ((!bestImgs || !bestImgs.sheetDataUrl) && rec.drive_file_id && NP.DriveVault?.loadProtectedImage) {
      const dvImg = await NP.DriveVault.loadProtectedImage(rec.id).catch(() => null);
      if (dvImg && dvImg.ok && dvImg.dataUrl) bestImgs = { sheetDataUrl: dvImg.dataUrl, fromDrive: true };
    }
    const previewImg = bestImgs?.sheetDataUrl || NP.OMR.buildFallbackSummarySheetDataUrl(rec, s);

    NP.openModal({
      title: `${rec.student_full_name || rec.student_name_manual || 'Phiếu chấm'} • ${rec.total_score}đ`,
      icon: 'eye', size: 'xl',
      bodyHtml: `<div class="form-grid-2" style="align-items:start;">
        <div>
          <img src="${previewImg}" style="width:100%; border-radius:10px; border:1px solid var(--border); display:block;" alt="Tờ bài đã chấm" />
          ${!bestImgs?.sheetDataUrl ? `<div style="margin-top:7px; padding:7px 10px; border-radius:9px; background:var(--bg-soft-light); border:1px solid var(--border); font-size:12px; color:var(--text-sub); display:flex; align-items:flex-start; gap:6px;">${NP.icon('info', 'ico-sm')}<span>Ảnh chụp gốc đã tự xóa khỏi đám mây (quá 7 ngày hoặc đã dọn) để nhẹ dữ liệu. Ảnh gốc vẫn còn trên điện thoại đã chấm.</span></div>` : ''}
        </div>
        <div>
          <div class="form-group">
            <label class="form-label">Gắn tên Học sinh (Danh bạ Trường + SBD 8 số)</label>
            <select id="er-student" class="form-control">
              <option value="">-- Chưa ghép học sinh --</option>
              ${pool.map((stu) => {
                const kv = stu.id ? `s:${stu.id}` : `r:${stu.roster_id}`;
                const ok = (stu.id && stu.id === rec.student_id) || (stu.roster_id && stu.roster_id === rec.roster_student_id);
                return `<option value="${NP.esc(kv)}" ${ok ? 'selected' : ''}>[${NP.esc(stu.class_code)}] ${stu.order_index}. ${NP.esc(stu.full_name)} (${NP.esc(stu.exam_sbd || stu.vnedu_last8 || '')})</option>`;
              }).join('')}
            </select>
          </div>
          <div class="form-grid-3">
            <div class="form-group"><label class="form-label">Tên ghi tay</label><input id="er-name" class="form-control" value="${NP.esc(rec.student_name_manual || '')}" /></div>
            <div class="form-group"><label class="form-label">Mã đề</label>
              <select id="er-code" class="form-control">
                ${codes.map((c) => `<option value="${NP.esc(c)}" ${c === rec.exam_code_scanned ? 'selected' : ''}>${NP.esc(c)}</option>`).join('')}
                ${!codes.includes(rec.exam_code_scanned) ? `<option value="${NP.esc(rec.exam_code_scanned)}" selected>${NP.esc(rec.exam_code_scanned)}</option>` : ''}
              </select>
            </div>
            <div class="form-group"><label class="form-label">Điểm P.IV Tự luận</label><input id="er-p4" class="form-control" type="number" step="0.25" min="0" value="${Number(rec.score_p4 || 0)}" /></div>
          </div>

          <div style="max-height:310px; overflow-y:auto; padding:9px; background:var(--bg-main); border:1px solid var(--border); border-radius:10px;">
            <strong style="font-size:12.5px; display:block; margin-bottom:7px;">Sửa tay bài tô học sinh (Phần I, II, III):</strong>
            ${st.p1_count > 0 ? `<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(98px, 1fr)); gap:5px; margin-bottom:10px;">
              ${Array.from({ length: st.p1_count }, (_, i) => {
                const q = String(i + 1), v = ans.p1?.[q] || '';
                return `<div style="display:flex; align-items:center; gap:4px; font-size:12px;"><strong style="width:22px;">${q}.</strong><select class="form-control er-p1" data-q="${q}" style="padding:3px 4px; font-size:12px;">${['', 'A', 'B', 'C', 'D', 'MULTI'].map((o) => `<option value="${o}" ${v === o ? 'selected' : ''}>${o === 'MULTI' ? 'Đúp' : (o || '-')}</option>`).join('')}</select></div>`;
              }).join('')}
            </div>` : ''}
            ${st.p2_count > 0 ? `<div style="margin-bottom:10px;">
              <div style="font-size:12px; font-weight:800; margin-bottom:5px; color:var(--primary-hover);">Phần II — Đúng / Sai:</div>
              <div style="display:flex; flex-direction:column; gap:5px;">
                ${Array.from({ length: st.p2_count }, (_, i) => {
                  const q = String(i + 1), o = ans.p2?.[q] || {};
                  return `<div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap; font-size:12px;"><strong style="width:42px;">C.${q}:</strong>
                    ${['a', 'b', 'c', 'd'].map((sub) => {
                      const sv = o[sub], cur = sv === true ? 'T' : sv === false ? 'F' : sv === 'MULTI' ? 'M' : '';
                      return `<select class="form-control er-p2" data-q="${q}" data-sub="${sub}" style="width:auto; padding:3px 5px; font-size:11.5px;">
                        <option value="" ${cur === '' ? 'selected' : ''}>${sub}:-</option>
                        <option value="T" ${cur === 'T' ? 'selected' : ''}>${sub}:Đ</option>
                        <option value="F" ${cur === 'F' ? 'selected' : ''}>${sub}:S</option>
                        <option value="M" ${cur === 'M' ? 'selected' : ''}>${sub}:Đúp</option>
                      </select>`;
                    }).join('')}</div>`;
                }).join('')}
              </div>
            </div>` : ''}
            ${st.p3_count > 0 ? `<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(105px, 1fr)); gap:6px;">
              ${Array.from({ length: st.p3_count }, (_, i) => {
                const q = String(i + 1);
                return `<div><label style="font-size:11px; font-weight:700;">TLN Câu ${q}</label><input class="form-control code-mono er-p3" data-q="${q}" style="padding:4px 6px;" value="${NP.esc(ans.p3?.[q] || '')}" /></div>`;
              }).join('')}
            </div>` : ''}
          </div>
        </div>
      </div>`,
      footerHtml: `
        <button class="btn btn-soft btn-sm" id="er-share">${NP.icon('share', 'ico-sm')} Chia sẻ</button>
        <button class="btn btn-danger-soft btn-sm" id="er-del">${NP.icon('trash', 'ico-sm')} Xóa</button>
        <button class="btn btn-primary btn-sm" id="er-save">${NP.icon('check', 'ico-sm')} Tính lại &amp; Lưu</button>`
    });

    document.getElementById('er-share').onclick = () => { NP.closeModal(); openShareResultsModal([rec.id]); };
    document.getElementById('er-del').onclick = async () => {
      if (!confirm('Xóa kết quả tờ phiếu này?')) return;
      await NP.rpc('rpc_omr_delete_result', { p_token: NP.state.session.token, p_result_id: rec.id });
      await NP.OMR.ImageVault.remove(rec.id);
      await NP.OMR.ImageVault.removeCloudForResult(s.id, rec.id).catch(() => {});
      NP.closeModal(); NP.toast('Đã xóa phiếu.', 'success'); renderCurrentView();
    };
    document.getElementById('er-save').onclick = async () => {
      ans.p1 = ans.p1 || {}; ans.p2 = ans.p2 || {}; ans.p3 = ans.p3 || {};
      document.querySelectorAll('.er-p1').forEach((sel) => { ans.p1[sel.dataset.q] = sel.value; });
      document.querySelectorAll('.er-p2').forEach((sel) => {
        const q = sel.dataset.q, sub = sel.dataset.sub, v = sel.value;
        ans.p2[q] = ans.p2[q] || {};
        ans.p2[q][sub] = v === 'T' ? true : v === 'F' ? false : v === 'M' ? 'MULTI' : null;
      });
      document.querySelectorAll('.er-p3').forEach((inp) => { ans.p3[inp.dataset.q] = inp.value.trim(); });

      const newCode = document.getElementById('er-code').value;
      const p4Score = Number(document.getElementById('er-p4').value) || 0;
      const graded = NP.OMR.gradeScannedSheet({ p1: ans.p1, p2: ans.p2, p3: ans.p3, examCode: newCode }, s.answer_keys || {}, st, newCode);
      const total = Math.round((graded.total_score + p4Score) * 100) / 100;
      const pv = document.getElementById('er-student').value;

      try {
        await NP.rpc('rpc_omr_save_result', {
          p_token: NP.state.session.token,
          p_payload: {
            id: rec.id, session_id: s.id,
            student_id: pv.startsWith('s:') ? pv.slice(2) : null,
            roster_student_id: pv.startsWith('r:') ? pv.slice(2) : null,
            student_name_manual: document.getElementById('er-name').value.trim(),
            exam_code_scanned: newCode, answers_json: ans,
            score_p1: graded.score_p1, score_p2: graded.score_p2, score_p3: graded.score_p3, score_p4: p4Score,
            total_score: total
          }
        });
        NP.closeModal(); NP.toast(`Đã cập nhật! Điểm mới: ${total}`, 'success'); renderCurrentView();
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  async function openCloudImagesModal(containerRef) {
    const s = OMR_UI.curSession;
    if (!s) return;
    const stCloud = NP.OMR?.ImageVault?.getCloudStatus ? NP.OMR.ImageVault.getCloudStatus(OMR_UI.results, 7) : { cloudCount: 0, minDaysLeft: 7 };
    const localMissing = NP.OMR?.ImageVault?.countLocalMissingCloud ? await NP.OMR.ImageVault.countLocalMissingCloud(OMR_UI.results, 7) : 0;

    NP.openModal({
      title: `Dọn ảnh đám mây — ${s.title}`,
      icon: 'cloudOff',
      bodyHtml: `
        <div class="info-banner teal" style="margin-bottom:10px;">
          ${NP.icon('info', 'ico-sm')}
          <div>
            <strong>Dọn cho nhẹ dữ liệu:</strong> Chỉ xóa ảnh phiếu trên đám mây (tự xóa sau 7 ngày).
            <strong>Bảng điểm, phổ điểm &amp; ảnh gốc trên điện thoại chấm vẫn giữ nguyên 100%.</strong>
          </div>
        </div>
        <div style="display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:8px; margin-bottom:12px;">
          <div style="padding:10px 12px; border-radius:10px; border:1px solid var(--border); background:var(--bg-main);">
            <div style="font-size:11.5px; color:var(--text-sub); font-weight:700;">Ảnh đang trên đám mây</div>
            <div style="font-size:20px; font-weight:900; color:var(--primary-hover); margin-top:2px;">${stCloud.cloudCount} <span style="font-size:12px; font-weight:700; color:var(--text-sub);">phiếu</span></div>
          </div>
          <div style="padding:10px 12px; border-radius:10px; border:1px solid var(--border); background:var(--bg-main);">
            <div style="font-size:11.5px; color:var(--text-sub); font-weight:700;">Hạn tự xóa đám mây</div>
            <div style="font-size:20px; font-weight:900; color:${stCloud.expiringSoon ? '#D97706' : 'var(--text-main)'}; margin-top:2px;">${stCloud.cloudCount ? `${stCloud.minDaysLeft} ngày` : 'Đã sạch'}</div>
          </div>
        </div>
        <div id="omr-cloud-prog" style="display:none; margin-bottom:10px;"></div>
        <div style="display:flex; flex-direction:column; gap:8px;">
          <button type="button" class="btn btn-primary btn-block" id="btn-cm-drive-arc" ${OMR_UI.results.length ? '' : 'disabled'}>${NP.icon('drive', 'ico-sm')} Lưu vĩnh viễn lên Google Drive cá nhân (Private • 0đ)</button>
          <button type="button" class="btn btn-soft btn-block" id="btn-cm-pdf" ${OMR_UI.results.length ? '' : 'disabled'}>${NP.icon('download', 'ico-sm')} Xuất PDF lưu máy trước khi dọn</button>
          <button type="button" class="btn btn-danger-soft btn-block" id="btn-cm-clean" ${stCloud.cloudCount ? '' : 'disabled'}>${NP.icon('cloudOff', 'ico-sm')} Dọn sạch ${stCloud.cloudCount} ảnh trên đám mây ngay</button>
          ${localMissing > 0 ? `<button type="button" class="btn btn-outline btn-block" id="btn-cm-push">${NP.icon('cloudUp', 'ico-sm')} Đẩy ${localMissing} ảnh từ máy này lên mây (xem trên máy tính 7 ngày)</button>` : ''}
        </div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });

    const progEl = document.getElementById('omr-cloud-prog');
    const bDvArc = document.getElementById('btn-cm-drive-arc');
    if (bDvArc) bDvArc.onclick = () => {
      NP.closeModal();
      if (NP.DriveVault?.openArchiveSessionModal) {
        NP.DriveVault.openArchiveSessionModal(s, OMR_UI.results, () => { if (containerRef) renderCurrentView(); });
      } else {
        NP.toast('Mô-đun Google Drive Vault đang tải, vui lòng tải lại trang.', 'warn');
      }
    };
    document.getElementById('btn-cm-pdf').onclick = () => {
      NP.closeModal();
      NP.OMR_CAM.exportOrSharePdf(s, OMR_UI.results, OMR_UI.results.map((x) => x.id));
    };
    const bClean = document.getElementById('btn-cm-clean');
    if (bClean) {
      bClean.onclick = async () => {
        if (!confirm(`Dọn sạch ${stCloud.cloudCount} ảnh đám mây của kỳ "${s.title}" cho nhẹ dữ liệu?\n(Bảng điểm & ảnh trên điện thoại chấm vẫn giữ nguyên).`)) return;
        bClean.disabled = true;
        bClean.innerHTML = `<span class="spinner-sm"></span> Đang dọn ảnh đám mây...`;
        progEl.style.display = 'block';
        progEl.innerHTML = `<div class="info-banner teal">Đang giải phóng ảnh trên đám mây...</div>`;
        try {
          const res = await NP.OMR.ImageVault.cleanSessionCloudImages(s.id, OMR_UI.results, {
            expiredOnly: false,
            onProgress: (d, t) => { progEl.innerHTML = `<div class="info-banner teal">Đang dọn ảnh đám mây: <strong>${d}/${t}</strong>...</div>`; }
          });
          NP.closeModal();
          NP.toast(`Đã dọn sạch ảnh đám mây (${Math.max(res.clearedRows, Math.round(res.removedFiles / 2))} phiếu). Bảng điểm giữ nguyên!`, 'success');
          if (containerRef) renderCurrentView();
        } catch (err) {
          NP.toast('Lỗi dọn ảnh: ' + err.message, 'error');
          bClean.disabled = false;
          bClean.innerHTML = `${NP.icon('cloudOff', 'ico-sm')} Dọn sạch ảnh trên đám mây ngay`;
        }
      };
    }
    const bPush = document.getElementById('btn-cm-push');
    if (bPush) {
      bPush.onclick = async () => {
        bPush.disabled = true;
        bPush.innerHTML = `<span class="spinner-sm"></span> Đang đẩy ảnh lên mây...`;
        progEl.style.display = 'block';
        progEl.innerHTML = `<div class="info-banner teal">Đang đồng bộ ảnh từ máy này lên đám mây...</div>`;
        try {
          const res = await NP.OMR.ImageVault.syncLocalImagesToCloud(s.id, OMR_UI.results, (d, t) => {
            progEl.innerHTML = `<div class="info-banner teal">Đang đẩy ảnh lên máy tính: <strong>${d}/${t}</strong>...</div>`;
          });
          NP.closeModal();
          NP.toast(`Đã đẩy ${res.uploaded}/${res.total} ảnh lên đám mây (lưu 7 ngày để xem trên máy tính)!`, 'success');
          if (containerRef) renderCurrentView();
        } catch (err) {
          NP.toast('Lỗi đẩy ảnh: ' + err.message, 'error');
          bPush.disabled = false;
        }
      };
    }
  }

  function openExportHubModal() {
    const s = OMR_UI.curSession, allIds = OMR_UI.results.map((r) => r.id);
    NP.openModal({
      title: `Xuất & Chia sẻ kết quả: ${s.title}`, icon: 'download',
      bodyHtml: `
        <div class="info-banner warm" style="margin-bottom:8px;">${NP.icon('clock', 'ico-sm')}<div><strong>Lưu ý 7 ngày:</strong> Ảnh bài làm trên máy tính (đám mây) tự xóa sau 7 ngày. Hãy lưu PDF/ZIP về máy; điểm số &amp; ảnh trên điện thoại chấm vẫn giữ nguyên.</div></div>
        <div class="info-banner teal">${NP.icon('sheet', 'ico-sm')}<div>Tự ánh xạ đúng <strong>100% STT sổ điểm vnEdu</strong> theo từng lớp kèm biểu đồ phổ điểm.</div></div>
        <div style="display:flex; flex-direction:column; gap:8px;">
          <button class="btn btn-primary btn-block" id="exp-omr-xls-pro">${NP.icon('chart', 'ico-sm')} Xuất Báo cáo Excel Chuyên nghiệp (Thống kê + Biểu đồ từng lớp + AutoFilter)</button>
          <button class="btn btn-soft btn-block" id="exp-omr-pdf" ${allIds.length ? '' : 'disabled'}>${NP.icon('share', 'ico-sm')} Chia sẻ / Tải PDF gộp tất cả ${allIds.length} bài (→ Zalo)</button>
          <button class="btn btn-outline btn-block" id="exp-omr-zip" ${allIds.length ? '' : 'disabled'}>${NP.icon('download', 'ico-sm')} Tải gói .ZIP tất cả ảnh bài chấm</button>
          <button class="btn btn-soft btn-block" id="exp-omr-drive-arc" ${allIds.length ? '' : 'disabled'}>${NP.icon('drive', 'ico-sm')} Lưu vĩnh viễn ${allIds.length} bài lên Google Drive (Private)</button>
          <button class="btn btn-outline btn-block" id="exp-omr-gsheet">${NP.icon('sheet', 'ico-sm')} Đẩy bảng điểm sang Google Sheets</button>
          <button class="btn btn-danger-soft btn-block" id="exp-omr-clean-cloud">${NP.icon('cloudOff', 'ico-sm')} Dọn ảnh đám mây cho nhẹ dữ liệu (Giữ nguyên điểm)</button>
        </div>`,
      footerHtml: `<button class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });
    document.getElementById('exp-omr-xls-pro').onclick = () => { NP.closeModal(); if (window.NP_V35_EXCEL?.exportOmrAnalyticsExcel) window.NP_V35_EXCEL.exportOmrAnalyticsExcel(s, OMR_UI.results); else NP.OMR_CAM.exportOmrExcelVnEdu(s, OMR_UI.results); };
    document.getElementById('exp-omr-pdf').onclick = () => { NP.closeModal(); NP.OMR_CAM.exportOrSharePdf(s, OMR_UI.results, allIds); };
    document.getElementById('exp-omr-zip').onclick = () => { NP.closeModal(); NP.OMR_CAM.exportOrShareZip(s, OMR_UI.results, allIds); };
    const bExDv = document.getElementById('exp-omr-drive-arc');
    if (bExDv) bExDv.onclick = () => { NP.closeModal(); if (NP.DriveVault?.openArchiveSessionModal) NP.DriveVault.openArchiveSessionModal(s, OMR_UI.results, () => renderCurrentView()); };
    document.getElementById('exp-omr-gsheet').onclick = () => { NP.closeModal(); NP.OMR_CAM.pushOmrGoogleSheet(s, OMR_UI.results); };
    const bCl = document.getElementById('exp-omr-clean-cloud');
    if (bCl) bCl.onclick = () => { NP.closeModal(); openCloudImagesModal(OMR_UI.container); };
  }

  function renderStatsView(container) {
    const s = OMR_UI.curSession;
    const scaleInfo = getSessionScaleInfo(s, OMR_UI.results);
    const useMax = (OMR_UI.statsScaleMode === '10') ? scaleInfo.maxAll : (OMR_UI.statsScaleMode === 'tn' ? scaleInfo.maxTN : scaleInfo.activeMax);
    const effScale = Object.assign({}, scaleInfo, { includeEssay: useMax > scaleInfo.maxTN + 0.05 });
    const maxStr = String(useMax).replace(/\.00$/, '');
    const scores = OMR_UI.results.map((r) => getEffectiveScore(r, effScale)).filter((n) => !isNaN(n));
    const avgNum = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length) : NaN;
    const avg = !isNaN(avgNum) ? `${avgNum.toFixed(2)} / ${maxStr}` : '—';
    const max = scores.length ? `${Math.max(...scores).toFixed(2)} / ${maxStr}` : '—';
    const min = scores.length ? `${Math.min(...scores).toFixed(2)} / ${maxStr}` : '—';

    const r2 = (n) => Math.round(n * 100) / 100;
    const tTot = r2(useMax * 0.80), tKha = r2(useMax * 0.65), tDat = r2(useMax * 0.50);
    const g = scores.filter((x) => x >= tTot).length, k = scores.filter((x) => x >= tKha && x < tTot).length;
    const d = scores.filter((x) => x >= tDat && x < tKha).length, y = scores.filter((x) => x < tDat).length;
    const p = (n) => (scores.length ? Math.round((n / scores.length) * 100) : 0);

    container.innerHTML = `
      ${renderHubHeader(`Thống kê & Đồ thị Phổ điểm — ${s.title}`, true)}
      ${scaleInfo.hasEssay ? `
        <div class="info-banner teal" style="align-items:center; justify-content:space-between; flex-wrap:wrap; margin-bottom:10px;">
          <div>Đề có <strong>Trắc nghiệm (${String(scaleInfo.maxTN).replace(/\.00$/, '')}đ)</strong> + <strong>Tự luận (${String(scaleInfo.maxP4).replace(/\.00$/, '')}đ)</strong>. Đang thống kê theo <strong>Thang ${maxStr} điểm</strong>.</div>
          <div style="display:flex; gap:5px;">
            <button type="button" class="btn btn-sm ${!effScale.includeEssay ? 'btn-primary' : 'btn-outline'}" id="btn-st-scale-tn">Chỉ TN (/${String(scaleInfo.maxTN).replace(/\.00$/, '')}đ)</button>
            <button type="button" class="btn btn-sm ${effScale.includeEssay ? 'btn-primary' : 'btn-outline'}" id="btn-st-scale-10">Tổng TN+TL (/${String(scaleInfo.maxAll).replace(/\.00$/, '')}đ)</button>
            <button type="button" class="btn btn-sm btn-soft" id="btn-st-essay-bulk">${NP.icon('edit', 'ico-sm')} Nhập Tự luận</button>
          </div>
        </div>` : ''}
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-ico teal">${NP.icon('fileText', 'ico-lg')}</div><div><div class="stat-num">${scores.length}</div><div class="stat-label">Phiếu đã chấm</div></div></div>
        <div class="stat-card"><div class="stat-ico warm">${NP.icon('chart', 'ico-lg')}</div><div><div class="stat-num">${avg}</div><div class="stat-label">Điểm trung bình</div></div></div>
        <div class="stat-card"><div class="stat-ico success">${NP.icon('check', 'ico-lg')}</div><div><div class="stat-num">${max}</div><div class="stat-label">Điểm cao nhất</div></div></div>
        <div class="stat-card"><div class="stat-ico danger">${NP.icon('alert', 'ico-lg')}</div><div><div class="stat-num">${min}</div><div class="stat-label">Điểm thấp nhất</div></div></div>
      </div>
      <div class="card" style="margin-bottom:10px;"><div class="card-body">
        <strong style="display:block; margin-bottom:8px; font-size:13.5px;">Phân loại học lực theo Thang ${maxStr} điểm (Thông tư 22)</strong>
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;">
          <span class="badge badge-success">Tốt (≥${tTot}): ${g} (${p(g)}%)</span>
          <span class="badge badge-teal">Khá (${tKha}–${r2(tTot - 0.01)}): ${k} (${p(k)}%)</span>
          <span class="badge badge-warm">Đạt (${tDat}–${r2(tKha - 0.01)}): ${d} (${p(d)}%)</span>
          <span class="badge badge-danger">Chưa đạt (&lt;${tDat}): ${y} (${p(y)}%)</span>
        </div>
        <div style="height:12px; border-radius:999px; overflow:hidden; display:flex; background:#EEF5F8;">
          <div style="width:${p(g)}%; background:var(--success);"></div>
          <div style="width:${p(k)}%; background:var(--primary);"></div>
          <div style="width:${p(d)}%; background:#F59E0B;"></div>
          <div style="width:${p(y)}%; background:var(--danger);"></div>
        </div>
      </div></div>
      <div class="card">
        <div class="card-header"><strong>Đồ thị Phổ điểm (Chạm cột để lọc học sinh)</strong><span class="badge badge-teal">N = ${scores.length} • Thang ${maxStr}đ</span></div>
        <div class="card-body">
          ${scores.length ? NP.OMR_CAM.buildScoreHistogramSvg(scores, avgNum, useMax) : '<div style="text-align:center; padding:18px; color:var(--text-muted); font-size:13px;">Chấm ít nhất 1 phiếu để hiển thị đồ thị phổ điểm.</div>'}
          <div id="omr-bin-filter-list" style="margin-top:10px;"></div>
        </div>
      </div>`;

    const _bBack = document.getElementById('btn-omr-nav-back'); if (_bBack) _bBack.onclick = () => { OMR_UI.view = 'hub'; renderCurrentView(); };
    const saveScaleMode = async (mode) => {
      OMR_UI.statsScaleMode = mode === 'tn_only' ? 'tn' : '10';
      const st = Object.assign({}, getStruct(s), { grading_mode: mode });
      s.structure_config = st;
      NP.rpc('rpc_omr_save_session', { p_token: NP.state.session.token, p_payload: { id: s.id, title: s.title, subject: s.subject, grade: s.grade, structure_config: st } }).catch(() => {});
      renderStatsView(container);
    };
    const bTn = document.getElementById('btn-st-scale-tn'); if (bTn) bTn.onclick = () => saveScaleMode('tn_only');
    const b10 = document.getElementById('btn-st-scale-10'); if (b10) b10.onclick = () => saveScaleMode('with_essay');
    const bEs = document.getElementById('btn-st-essay-bulk'); if (bEs) bEs.onclick = openBulkEssayModal;

    const topBin = Math.max(1, Math.ceil(useMax));
    container.querySelectorAll('.omr-hist-bar').forEach((gEl) => {
      gEl.onclick = () => {
        const bi = Number(gEl.dataset.bin), slot = document.getElementById('omr-bin-filter-list');
        if (!slot) return;
        const hits = OMR_UI.results.filter((r) => {
          const v = Number(r.total_score); if (isNaN(v)) return false;
          return (v >= topBin ? (topBin - 1) : Math.max(0, Math.min(topBin - 1, Math.floor(v)))) === bi;
        }).sort((a, b) => Number(b.total_score) - Number(a.total_score));
        slot.innerHTML = `<div style="padding:10px 12px; border-radius:11px; background:var(--bg-main); border:1px solid var(--border-strong);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <strong style="font-size:13px;">Nhóm điểm ${bi},0 – ${bi + 1},0 (${hits.length} HS)</strong>
            <button type="button" class="btn btn-outline btn-sm" id="btn-close-bin">Đóng</button>
          </div>
          ${!hits.length ? '<div style="font-size:12.5px; color:var(--text-muted);">Không có học sinh nào ở mức điểm này.</div>' : `
            <div style="display:flex; flex-direction:column; gap:4px; max-height:200px; overflow-y:auto;">
              ${hits.map((r) => `<div style="display:flex; justify-content:space-between; font-size:12.8px; padding:4px 6px; border-bottom:1px solid var(--border);">
                <span><strong>${NP.esc(r.student_full_name || r.student_name_manual || 'Chưa gắn tên')}</strong> ${r.class_code ? `(${NP.esc(r.class_code)})` : ''}</span>
                <strong style="color:var(--primary-hover);">${formatScoreWithDenom(r.total_score, r.score_p4, scaleInfo)}</strong>
              </div>`).join('')}
            </div>`}
        </div>`;
        const cb = document.getElementById('btn-close-bin'); if (cb) cb.onclick = () => { slot.innerHTML = ''; };
      };
    });
  }

  function renderConfigView(container) {
    const s = OMR_UI.curSession, st = getStruct(s), selCls = new Set(s.target_class_ids || []);
    container.innerHTML = `
      ${renderHubHeader(`Cấu hình kỳ chấm & Định danh`, true)}
      <div class="card"><div class="card-body">
        <div class="form-group"><label class="form-label">Tên kỳ chấm</label><input id="oc-title" class="form-control" value="${NP.esc(s.title)}" /></div>
        <div class="form-grid-3">
          <div class="form-group"><label class="form-label">Môn thi</label>${buildSubjectSelectHtml('oc-sub', s.subject)}</div>
          <div class="form-group"><label class="form-label">Khối</label><select id="oc-grade" class="form-control"><option value="12" ${s.grade == 12 ? 'selected' : ''}>Khối 12</option><option value="11" ${s.grade == 11 ? 'selected' : ''}>Khối 11</option><option value="10" ${s.grade == 10 ? 'selected' : ''}>Khối 10</option></select></div>
          <div class="form-group"><label class="form-label">Đọc tên học sinh</label>
            <select id="oc-idmode" class="form-control">
              <option value="auto" ${st.id_mode === 'auto' ? 'selected' : ''}>Tự động (SBD &amp; vnEdu)</option>
              <option value="sbd" ${st.id_mode === 'sbd' ? 'selected' : ''}>SBD 8 số riêng (GK/CK)</option>
              <option value="vnedu" ${st.id_mode === 'vnedu' ? 'selected' : ''}>8 số cuối vnEdu</option>
            </select>
          </div>
        </div>
        ${buildHierarchyFormHtml('oc', st)}
        <div class="form-group">
          <label class="form-label">Chế độ thang điểm Thống kê &amp; Xuất Excel</label>
          <select id="oc-gmode" class="form-control">
            <option value="tn_only" ${(st.grading_mode || 'tn_only') === 'tn_only' ? 'selected' : ''}>Chỉ tính phần Trắc nghiệm (Mặc định — Thống kê &amp; Excel theo thang tối đa TN, VD: /7đ)</option>
            <option value="with_essay" ${st.grading_mode === 'with_essay' ? 'selected' : ''}>Tính tổng Trắc nghiệm + Tự luận (Thống kê &amp; Excel theo thang Tổng, VD: /10đ)</option>
            <option value="auto" ${st.grading_mode === 'auto' ? 'selected' : ''}>Tự động (Chưa nhập Tự luận → thang TN; Có nhập Tự luận → thang Tổng)</option>
          </select>
        </div>
        <div class="v66-range-box" style="margin-bottom:12px;">
          <div style="font-size:12px; font-weight:800; color:var(--primary-hover); margin-bottom:6px;">Bổ sung nhanh dải mã đề cho kỳ chấm (giữ nguyên các mã đã có đáp án)</div>
          <div class="v66-range-grid">
            <input id="oc-code-from" class="form-control code-mono" maxlength="4" inputmode="numeric" placeholder="Từ mã (VD: 0501)" />
            <div class="v66-range-arrow">→</div>
            <input id="oc-code-to" class="form-control code-mono" maxlength="4" inputmode="numeric" placeholder="Đến mã (VD: 0504)" />
            <button type="button" class="btn btn-soft btn-sm" id="oc-code-gen" style="white-space:nowrap;">Thêm dải mã</button>
          </div>
          <div id="oc-range-pv" class="v66-range-pv" style="margin-top:5px;"></div>
        </div>
        <div class="form-group"><label class="form-label">Link Google Drive đáp án Tự luận</label><input id="oc-drive" class="form-control" type="url" value="${NP.esc(s.essay_key_drive_url || '')}" placeholder="https://drive.google.com/..." /></div>
        <div class="form-group">
          <label class="form-label">Chọn lớp xuất sổ điểm vnEdu:</label>
          <div class="class-pills" style="margin-bottom:0;">
            ${(NP.state.classes || []).map((c) => `<label class="class-pill ${selCls.has(c.id) ? 'active' : ''}" style="cursor:pointer;"><input type="checkbox" class="oc-cls-chk" value="${c.id}" ${selCls.has(c.id) ? 'checked' : ''} style="display:none;" />Lớp ${NP.esc(c.code)}</label>`).join('')}
          </div>
        </div>
        <button class="btn btn-primary btn-sm" id="oc-save" style="margin-top:8px;">${NP.icon('save', 'ico-sm')} Lưu cấu hình kỳ chấm</button>
      </div></div>
      <div class="card" style="margin-top:12px;">
        <div class="card-header"><strong>Lưu trữ ảnh đám mây (Tự xóa sau 7 ngày)</strong><span class="badge badge-teal">Nhẹ dữ liệu</span></div>
        <div class="card-body">
          <div style="font-size:12.5px; color:var(--text-sub); margin-bottom:10px; line-height:1.45;">
            Ảnh bài làm đồng bộ lên máy tính tự động xóa sau <strong>7 ngày</strong>. Hãy lưu PDF/ZIP về máy trước hạn — điểm số &amp; ảnh gốc trên điện thoại chấm vẫn giữ nguyên.
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-danger-soft btn-sm" id="oc-clean-cloud">${NP.icon('cloudOff', 'ico-sm')} Dọn ảnh đám mây kỳ này</button>
          </div>
        </div>
      </div>`;

    const _bBack = document.getElementById('btn-omr-nav-back'); if (_bBack) _bBack.onclick = () => { OMR_UI.view = 'hub'; renderCurrentView(); };
    bindSubjectOtherPrompt('oc-sub');
    bindSmartTitleAutocomplete('oc-title', 'oc-sub', 'oc-grade');
    bindHierarchyLiveCalc('oc');
    const ocF = document.getElementById('oc-code-from'), ocT = document.getElementById('oc-code-to');
    const ocPv = document.getElementById('oc-range-pv'), ocGen = document.getElementById('oc-code-gen');
    if (ocGen && ocF && ocT) {
      const previewOcRng = () => {
        if (!ocF.value.trim() && !ocT.value.trim()) { ocPv.innerHTML = ''; return; }
        const r = expandCodeRange(ocF.value, ocT.value);
        ocPv.innerHTML = r.ok ? `<span style="color:#0F766E; font-weight:700;">✓ Sẽ bổ sung ${r.codes.length} mã (${r.codes[0]} → ${r.codes[r.codes.length - 1]})</span>` : `<span style="color:#DC2626;">${NP.esc(r.err)}</span>`;
      };
      ocF.oninput = previewOcRng; ocT.oninput = previewOcRng;
      ocGen.onclick = async () => {
        const r = expandCodeRange(ocF.value, ocT.value);
        if (!r.ok) return NP.toast(r.err, 'warn');
        const nextKeys = Object.assign({}, s.answer_keys || {});
        let added = 0;
        r.codes.forEach((cd) => { if (!nextKeys[cd]) { nextKeys[cd] = { p1: {}, p2: {}, p3: {} }; added++; } });
        try {
          await NP.rpc('rpc_omr_save_session', { p_token: NP.state.session.token, p_payload: { id: s.id, title: s.title, answer_keys: nextKeys } });
          s.answer_keys = nextKeys;
          saveSessionsCache(OMR_UI.sessions);
          NP.toast(added ? `Đã thêm & lưu ${added} mã đề (${r.codes[0]} → ${r.codes[r.codes.length - 1]})!` : 'Tất cả mã trong dải đều đã có sẵn.', 'success');
          ocF.value = ''; ocT.value = ''; ocPv.innerHTML = '';
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    }
    const bOcCl = document.getElementById('oc-clean-cloud'); if (bOcCl) bOcCl.onclick = () => openCloudImagesModal(container);
    container.querySelectorAll('.oc-cls-chk').forEach((c) => { c.onchange = () => c.closest('label').classList.toggle('active', c.checked); });
    document.getElementById('oc-save').onclick = async () => {
      const idMode = document.getElementById('oc-idmode').value;
      const p1c = Number(document.getElementById('oc-p1c').value) || 0, p1p = Number(document.getElementById('oc-p1p').value) || 0.25;
      const p2c = Number(document.getElementById('oc-p2c').value) || 0, p3c = Number(document.getElementById('oc-p3c').value) || 0;
      const p3p = Number(document.getElementById('oc-p3p').value) || 0.5, tf4 = Number(document.getElementById('oc-tf4').value) || 1.0;
      const payload = {
        id: s.id, title: document.getElementById('oc-title').value.trim() || s.title,
        subject: document.getElementById('oc-sub').value || s.subject,
        grade: Number(document.getElementById('oc-grade').value) || 12,
        id_mode: idMode,
        target_class_ids: [...document.querySelectorAll('.oc-cls-chk:checked')].map((c) => c.value),
        essay_key_drive_url: document.getElementById('oc-drive').value.trim(),
        structure_config: {
          parts: ['I', 'II', 'III', 'IV'], p1_count: p1c, p1_pts: p1p, p2_count: p2c,
          p2_scale: [Number(document.getElementById('oc-tf1').value) || 0.25, Number(document.getElementById('oc-tf2').value) || 0.5, Number(document.getElementById('oc-tf3').value) || 0.75, tf4],
          p3_count: p3c, p3_pts: p3p, p4_max: Math.max(0, Math.round((10 - (p1c * p1p + p2c * tf4 + p3c * p3p)) * 100) / 100),
          scan_sbd: true, id_mode: idMode, grading_mode: document.getElementById('oc-gmode')?.value || 'tn_only'
        }
      };
      try {
        await NP.rpc('rpc_omr_save_session', { p_token: NP.state.session.token, p_payload: payload });
        Object.assign(s, payload); saveSessionsCache(OMR_UI.sessions); NP.toast('Đã lưu cấu hình kỳ chấm phiếu!', 'success'); OMR_UI.view = 'hub'; renderCurrentView();
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  // Cầu nối chuẩn hóa dữ liệu cho v35-excel-analytics.js (Excel Phân tích + Phân tích câu hỏi)
  window.NP_V35_OMR_PRO = {
    __loaded: true,
    version: '4.0',
    getCurrentSession: () => OMR_UI.curSession || { id: 'omr', title: 'Kỳ chấm CV 1239', subject: 'Vật lí' },
    getCurrentResults: () => OMR_UI.results || [],
    getScaleInfo: () => getSessionScaleInfo(OMR_UI.curSession, OMR_UI.results),
    getCurrentScans: () => {
      const s = OMR_UI.curSession, st = getStruct(s);
      return (OMR_UI.results || []).map((r) => {
        const ans = r.answers_json || { p1: {}, p2: {}, p3: {} };
        const graded = (NP.OMR && s) ? NP.OMR.gradeScannedSheet({ p1: ans.p1 || {}, p2: ans.p2 || {}, p3: ans.p3 || {}, examCode: r.exam_code_scanned }, s.answer_keys || {}, st, r.exam_code_scanned) : null;
        return {
          id: r.id, student_id: r.student_id, roster_student_id: r.roster_student_id,
          student_name: r.student_full_name || r.student_name_manual || '',
          vnedu_code: r.vnedu_code || '', sbd: r.exam_sbd || r.sbd_scanned || '',
          class_code: r.class_code || '', order_index: r.order_index || 9999,
          exam_code: r.exam_code_scanned || '',
          score_p1: Number(r.score_p1 || 0), score_p2: Number(r.score_p2 || 0),
          score_p3: Number(r.score_p3 || 0), score_p4: Number(r.score_p4 || 0),
          total_score: Number(r.total_score || 0),
          graded_detail: graded ? { p1: graded.p1Detail, p2: graded.p2Detail, p3: graded.p3Detail } : null
        };
      });
    },
    getAllStudents: async () => (NP.Roster ? NP.Roster.getCombinedStudentsForOmr() : (NP.state?.students || []))
  };

  async function openOmrCommandCenter(preferredView = 'camera') {
    try {
      await Promise.all([ensureSheet(), ensureEngine(), ensureCamExp()]);
      OMR_UI.camCfg = NP.OMR_CAM.loadCamCfg();
      if (!OMR_UI.sessions.length) await loadSessions().catch(() => {});
      const pin = getPinnedSession();
      const target = (pin && OMR_UI.sessions.find((x) => x.id === pin.id)) || OMR_UI.curSession || OMR_UI.sessions[0] || null;
      if (!target) {
        OMR_UI.curSession = null;
        OMR_UI.view = 'list';
      } else {
        OMR_UI.curSession = target;
        setPinnedSession(target);
        await loadResults(target.id);
        OMR_UI.view = preferredView;
      }
      if (NP.state.teacherTab !== 'omr') {
        NP.state.teacherTab = 'omr';
        NP.renderTeacherShell();
      } else {
        renderCurrentView();
      }
    } catch (err) {
      NP.state.teacherTab = 'omr';
      NP.renderTeacherShell();
    }
  }
  const launchPinnedScanner = () => openOmrCommandCenter('camera');

  window.addEventListener('online', () => {
    if (NP.OMR_CAM?.loadOfflineResults && NP.OMR_CAM.loadOfflineResults(null).length > 0 && NP.state?.session?.role === 'teacher') {
      NP.OMR_CAM.syncOfflineResults(null).then((r) => {
        if (r.synced > 0) {
          NP.toast(`Đã tự đồng bộ ${r.synced} bài chấm Offline lên đám mây!`, 'success');
          if (OMR_UI.curSession) loadResults(OMR_UI.curSession.id).then(() => renderCurrentView());
        }
      }).catch(() => {});
    }
  });

    async function quickLaunchCameraNow() {
    try {
      await Promise.all([ensureSheet(), ensureEngine(), ensureCamExp()]);
      OMR_UI.camCfg = NP.OMR_CAM.loadCamCfg();
      if (!OMR_UI.sessions.length) await loadSessions().catch(() => {});
      const pin = getPinnedSession();
      const target = OMR_UI.curSession || (pin && OMR_UI.sessions.find((x) => x.id === pin.id)) || OMR_UI.sessions[0] || null;
      if (!target) {
        OMR_UI.view = 'list';
        if (NP.state.teacherTab !== 'omr') { NP.state.teacherTab = 'omr'; NP.renderTeacherShell(); }
        else renderCurrentView();
        NP.toast('Hãy tạo kỳ chấm & nhập đáp án trước khi quét nhé!', 'info');
        openCreateSessionModal();
        return;
      }
      OMR_UI.curSession = target;
      setPinnedSession(target);
      const hasKeys = Object.keys(target.answer_keys || {}).length > 0;
      if (!hasKeys) {
        OMR_UI.view = 'keys';
        if (NP.state.teacherTab !== 'omr') { NP.state.teacherTab = 'omr'; NP.renderTeacherShell(); }
        else renderCurrentView();
        NP.toast(`Kỳ "${target.title}" chưa có đáp án — nhập đáp án trước để mở Camera!`, 'warn');
        return;
      }
      if (!OMR_UI.results.length || OMR_UI.results[0]?.session_id !== target.id) {
        await loadResults(target.id).catch(() => {});
      }
      NP.OMR.unlockAudio();
      NP.OMR_CAM.openFullscreenScanner(makeCamCtx());
    } catch (err) {
      openOmrCommandCenter('camera');
    }
  }

  function switchSubView(viewName) {
    if (!OMR_UI.curSession) {
      openOmrCommandCenter(viewName);
      return;
    }
    OMR_UI.view = viewName;
    if (NP.state.teacherTab !== 'omr') { NP.state.teacherTab = 'omr'; NP.renderTeacherShell(); }
    else renderCurrentView();
  }

  NP.Modules.omr = {
    render, openOmrCommandCenter, launchPinnedScanner, quickLaunchCameraNow, switchSubView,
    syncSessionOfflineNow, getPinnedSession,
    getCurrentView: () => OMR_UI.view || 'list',
    getCurrentSession: () => OMR_UI.curSession || null,
    getCurrentResults: () => OMR_UI.results || [],
    getScaleInfo: () => getSessionScaleInfo(OMR_UI.curSession, OMR_UI.results)
  };
})();
