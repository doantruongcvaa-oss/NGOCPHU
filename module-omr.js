// =====================================================================
// THẦY PHÚ VẬT LÝ — ĐỢT 6.2: module-omr.js (V3)
// Giao diện Chấm Phiếu Camera OMR Chuẩn QM 2025 - CV 1239 (6 Khu Vực)
// - Camera 4 khung ngắm xanh + Tự động bắt góc + Đèn Flash + Chấm từ ảnh chụp
// - Cắt ảnh tên viết tay + Gán tên HS 1 chạm + Sửa tay câu hỏi & cộng điểm Tự luận
// - Chia sẻ / Xuất: Ảnh lẻ, Gói .ZIP, PDF nhiều trang A4, Excel 100% STT vnEdu & Google Sheets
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

  const ensureSheet = () => loadScriptOnce('omr-sheet-cv1239.js', () => !!NP.CV1239);
  const ensureEngine = () => loadScriptOnce('omr-engine.js', () => !!NP.OMR);

  const OMR_UI = {
    view: 'list', // 'list' | 'hub' | 'keys' | 'camera' | 'results' | 'stats' | 'config'
    sessions: [],
    curSession: null,
    results: [],
    selectedIds: new Set(),
    activeKeyCode: '',
    filterMode: 'all',
    sortMode: 'newest',
    scanIntervalSec: 1.0,
    previewAfterScan: true,
    forcedExamCode: '',
    autoScanOn: true,
    torchOn: false,
    stream: null,
    scanLoopTimer: null,
    isProcessingFrame: false,
    lastScanAt: 0,
    container: null
  };

  function beepOk() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 1046;
      gain.gain.value = 0.12;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      setTimeout(() => { osc.stop(); ctx.close(); }, 120);
    } catch (e) {}
    try { if (navigator.vibrate) navigator.vibrate(70); } catch (e) {}
  }

  function stopCamera() {
    if (OMR_UI.scanLoopTimer) { clearInterval(OMR_UI.scanLoopTimer); OMR_UI.scanLoopTimer = null; }
    if (OMR_UI.stream) {
      OMR_UI.stream.getTracks().forEach((t) => { try { t.stop(); } catch (e) {} });
      OMR_UI.stream = null;
    }
    OMR_UI.torchOn = false;
    OMR_UI.isProcessingFrame = false;
  }

  function defaultStructure() {
    return {
      parts: ['I', 'II', 'III', 'IV'],
      p1_count: 12, p1_pts: 0.25,
      p2_count: 2, p2_scale: [0.1, 0.25, 0.5, 1.0],
      p3_count: 4, p3_pts: 0.5,
      p4_max: 3.0, scan_sbd: true
    };
  }

  function getStruct(sess) {
    return Object.assign(defaultStructure(), (sess && sess.structure_config) || {});
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function dataUrlToBase64(dataUrl) {
    return String(dataUrl || '').split(',')[1] || '';
  }

  async function loadSessions() {
    const res = await NP.rpc('rpc_omr_list_sessions', { p_token: NP.state.session.token });
    OMR_UI.sessions = res.sessions || [];
  }

  async function loadResults(sessionId) {
    const res = await NP.rpc('rpc_omr_get_results', {
      p_token: NP.state.session.token,
      p_session_id: sessionId
    });
    OMR_UI.results = res.results || [];
  }

  // ===================================================================
  // 1. ĐIỂM VÀO CHÍNH & DANH SÁCH KỲ CHẤM PHIẾU
  // ===================================================================
  async function render(container) {
    OMR_UI.container = container;
    stopCamera();
    NP.setGhostFooterActions('');
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 12px;"></div><p>Đang khởi động hệ thống Chấm phiếu Camera OMR...</p></div></div>`;

    try {
      await Promise.all([ensureSheet(), ensureEngine(), loadSessions()]);
      if (OMR_UI.curSession) {
        const fresh = OMR_UI.sessions.find((s) => s.id === OMR_UI.curSession.id);
        if (fresh) OMR_UI.curSession = fresh;
        else { OMR_UI.curSession = null; OMR_UI.view = 'list'; }
      }
      renderCurrentView();
    } catch (err) {
      NP.toast(err.message, 'error');
      container.innerHTML = `<div class="card"><div class="empty-state"><div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div><h3>Không thể khởi động OMR</h3><p>${NP.esc(err.message)}</p></div></div>`;
    }
  }

  function renderCurrentView() {
    stopCamera();
    const el = OMR_UI.container;
    if (!el) return;
    if (!OMR_UI.curSession || OMR_UI.view === 'list') return renderSessionList(el);
    if (OMR_UI.view === 'hub') return renderSessionHub(el);
    if (OMR_UI.view === 'keys') return renderKeysView(el);
    if (OMR_UI.view === 'camera') return renderCameraView(el);
    if (OMR_UI.view === 'results') return renderResultsView(el);
    if (OMR_UI.view === 'stats') return renderStatsView(el);
    if (OMR_UI.view === 'config') return renderConfigView(el);
  }

  function renderSessionList(container) {
    const totalSheets = OMR_UI.sessions.reduce((s, x) => s + Number(x.scanned_count || 0), 0);
    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Chấm Phiếu Camera OMR (Chuẩn CV 1239)</h1>
          <p class="page-sub">Quét chấm siêu tốc bằng Camera điện thoại hoặc ảnh chụp sẵn, tô màu Xanh/Đỏ/Vàng, xuất PDF &amp; Excel đúng 100% STT vnEdu.</p>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-soft btn-sm" id="btn-omr-print-blank">${NP.icon('printer', 'ico-sm')} In Phiếu CV 1239</button>
          <button class="btn btn-primary btn-sm" id="btn-omr-new-sess">${NP.icon('plus', 'ico-sm')} Tạo kỳ chấm mới</button>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card"><div class="stat-ico teal">${NP.icon('camera', 'ico-lg')}</div><div><div class="stat-num">${OMR_UI.sessions.length}</div><div class="stat-label">Kỳ chấm phiếu</div></div></div>
        <div class="stat-card"><div class="stat-ico success">${NP.icon('check', 'ico-lg')}</div><div><div class="stat-num">${totalSheets}</div><div class="stat-label">Tổng phiếu đã chấm</div></div></div>
        <div class="stat-card"><div class="stat-ico warm">${NP.icon('shield', 'ico-lg')}</div><div><div class="stat-num">CV 1239</div><div class="stat-label">Mẫu mã đề 4 số (0201–0204)</div></div></div>
      </div>

      ${!OMR_UI.sessions.length ? `
        <div class="card"><div class="empty-state">
          <div class="empty-ico">${NP.icon('camera', 'ico-lg')}</div>
          <h3>Chưa có kỳ chấm phiếu nào</h3>
          <p>Bấm <strong>Tạo kỳ chấm mới</strong> để cài cấu trúc đề &amp; nhập đáp án, hoặc dùng nút <strong>Đẩy sang Chấm Camera</strong> ngay trong mục Đảo đề trực tuyến!</p>
          <button class="btn btn-primary" id="btn-omr-empty-new">${NP.icon('plus', 'ico-sm')} Tạo kỳ chấm mới</button>
        </div></div>
      ` : `
        <div class="exam-card-grid">
          ${OMR_UI.sessions.map((s) => {
            const st = getStruct(s);
            const codeCount = Object.keys(s.answer_keys || {}).length;
            return `
              <div class="exam-card" style="cursor:pointer;" data-open-sess="${s.id}">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                  <span class="badge badge-teal">QM 2025 - CV 1239</span>
                  <span class="badge ${codeCount ? 'badge-success' : 'badge-warm'}">${codeCount} mã đề</span>
                </div>
                <div>
                  <h3 style="font-size:16px; font-weight:900; margin-bottom:4px;">${NP.esc(s.title)}</h3>
                  <div style="font-size:12.5px; color:var(--text-sub);">${NP.esc(s.subject)} • Khối ${s.grade} • ${NP.fmtDateTime(s.created_at)}</div>
                </div>
                <div style="font-size:12.5px; color:var(--text-sub); background:var(--bg-main); padding:8px 10px; border-radius:9px; border:1px solid var(--border);">
                  <div>Số câu (P1; P2; P3): <strong>${st.p1_count}; ${st.p2_count}; ${st.p3_count}</strong></div>
                  <div>Quét SBD: <strong>${st.scan_sbd ? 'Có' : 'Không'}</strong> • Đã chấm: <strong style="color:var(--primary-hover);">${s.scanned_count || 0} phiếu</strong></div>
                </div>
                <div style="display:flex; gap:6px; margin-top:auto; padding-top:4px;">
                  <button type="button" class="btn btn-primary btn-sm" data-fast-cam="${s.id}">${NP.icon('camera', 'ico-sm')} Chấm ngay</button>
                  <button type="button" class="btn btn-soft btn-sm" data-open-sess="${s.id}">Mở kỳ chấm</button>
                  <button type="button" class="btn-icon danger" style="margin-left:auto;" data-del-sess="${s.id}" title="Xóa kỳ chấm">${NP.icon('trash', 'ico-sm')}</button>
                </div>
              </div>`;
          }).join('')}
        </div>
      `}
    `;

    document.getElementById('btn-omr-print-blank').onclick = () => {
      NP.CV1239.printSheetPdf({ includeBack: true });
    };
    const openCreate = () => openCreateSessionModal();
    document.getElementById('btn-omr-new-sess').onclick = openCreate;
    const empNew = document.getElementById('btn-omr-empty-new');
    if (empNew) empNew.onclick = openCreate;

    container.querySelectorAll('[data-open-sess]').forEach((el) => {
      el.onclick = async (e) => {
        if (e.target.closest('[data-del-sess]') || e.target.closest('[data-fast-cam]')) return;
        const s = OMR_UI.sessions.find((x) => x.id === el.dataset.openSess);
        if (!s) return;
        OMR_UI.curSession = s;
        await loadResults(s.id);
        OMR_UI.view = 'hub';
        renderCurrentView();
      };
    });

    container.querySelectorAll('[data-fast-cam]').forEach((b) => {
      b.onclick = async (e) => {
        e.stopPropagation();
        const s = OMR_UI.sessions.find((x) => x.id === b.dataset.fastCam);
        if (!s) return;
        OMR_UI.curSession = s;
        await loadResults(s.id);
        OMR_UI.view = 'camera';
        renderCurrentView();
      };
    });

    container.querySelectorAll('[data-del-sess]').forEach((b) => {
      b.onclick = async (e) => {
        e.stopPropagation();
        if (!confirm('Xóa vĩnh viễn kỳ chấm phiếu này cùng toàn bộ điểm đã quét?')) return;
        try {
          await NP.rpc('rpc_teacher_cleanup_data', {
            p_token: NP.state.session.token,
            p_action: 'clean_omr_session',
            p_target_id: b.dataset.delSess
          });
          NP.toast('Đã xóa kỳ chấm phiếu.', 'success');
          await loadSessions();
          renderSessionList(container);
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });
  }

  function openCreateSessionModal() {
    const u = NP.state?.session?.user || {};
    NP.openModal({
      title: 'Tạo kỳ chấm phiếu mới (Chuẩn CV 1239)',
      icon: 'camera',
      size: 'lg',
      bodyHtml: `
        <div class="form-group"><label class="form-label">Tên kỳ chấm *</label><input id="ns-title" class="form-control" placeholder="VD: 5_CK1_12 hoặc Vật lí 12 — GK1" /></div>
        <div class="form-grid-3">
          <div class="form-group"><label class="form-label">Môn học</label><input id="ns-sub" class="form-control" list="ns-sub-l" value="${NP.esc(u.subject_specialty || 'Vật lí')}" /><datalist id="ns-sub-l">${NP.PRESETS.SUBJECTS.map((s) => `<option value="${NP.esc(s)}"></option>`).join('')}</datalist></div>
          <div class="form-group"><label class="form-label">Khối</label><select id="ns-grade" class="form-control"><option value="12">Khối 12</option><option value="11">Khối 11</option><option value="10">Khối 10</option></select></div>
          <div class="form-group"><label class="form-label">Mẫu nhanh</label>
            <select id="ns-preset" class="form-control">
              <option value="7991">CV 7991 (12; 2; 4 + Tự luận)</option>
              <option value="tn">TN THPT (18; 4; 6)</option>
              <option value="custom">Tùy chỉnh</option>
            </select>
          </div>
        </div>
        <div class="form-grid-4">
          <div class="form-group"><label class="form-label">P1: Số câu</label><input id="ns-p1c" class="form-control" type="number" min="0" max="40" value="12" /></div>
          <div class="form-group"><label class="form-label">P1: Điểm/câu</label><input id="ns-p1p" class="form-control" type="number" step="0.05" value="0.25" /></div>
          <div class="form-group"><label class="form-label">P2: Số câu Đ/S</label><input id="ns-p2c" class="form-control" type="number" min="0" max="8" value="2" /></div>
          <div class="form-group"><label class="form-label">P3: Số câu TLN</label><input id="ns-p3c" class="form-control" type="number" min="0" max="6" value="4" /></div>
        </div>
        <div class="form-grid-4">
          <div class="form-group"><label class="form-label">P2: Đúng 1 ý</label><input id="ns-tf1" class="form-control" type="number" step="0.05" value="0.1" /></div>
          <div class="form-group"><label class="form-label">P2: Đúng 2 ý</label><input id="ns-tf2" class="form-control" type="number" step="0.05" value="0.25" /></div>
          <div class="form-group"><label class="form-label">P2: Đúng 3 ý</label><input id="ns-tf3" class="form-control" type="number" step="0.05" value="0.5" /></div>
          <div class="form-group"><label class="form-label">P2: Đúng 4 ý</label><input id="ns-tf4" class="form-control" type="number" step="0.05" value="1.0" /></div>
        </div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">P3: Điểm/câu TLN</label><input id="ns-p3p" class="form-control" type="number" step="0.05" value="0.5" /></div>
          <div class="form-group"><label class="form-label">Mã đề ban đầu (4 số)</label><input id="ns-codes" class="form-control code-mono" value="0201, 0202, 0203, 0204" /></div>
        </div>
        <label class="switch-row"><span><strong>Quét Số báo danh (tự ghép tên học sinh vnEdu)</strong></span><input type="checkbox" id="ns-sbd" checked /></label>
      `,
      footerHtml: `<button class="btn btn-outline" onclick="window.NP.closeModal()">Hủy</button><button class="btn btn-primary" id="ns-save">${NP.icon('check', 'ico-sm')} Tạo kỳ chấm</button>`
    });

    document.getElementById('ns-preset').onchange = (e) => {
      if (e.target.value === '7991') {
        document.getElementById('ns-p1c').value = 12; document.getElementById('ns-p1p').value = 0.25;
        document.getElementById('ns-p2c').value = 2; document.getElementById('ns-p3c').value = 4; document.getElementById('ns-p3p').value = 0.5;
      } else if (e.target.value === 'tn') {
        document.getElementById('ns-p1c').value = 18; document.getElementById('ns-p1p').value = 0.25;
        document.getElementById('ns-p2c').value = 4; document.getElementById('ns-p3c').value = 6; document.getElementById('ns-p3p').value = 0.25;
      }
    };

    document.getElementById('ns-save').onclick = async () => {
      const title = document.getElementById('ns-title').value.trim();
      if (!title) return NP.toast('Vui lòng nhập tên kỳ chấm.', 'warn');
      const codes = document.getElementById('ns-codes').value.split(/[\s,;|]+/).map((x) => x.trim()).filter(Boolean);
      const answerKeys = {};
      codes.forEach((c) => { answerKeys[c] = { p1: {}, p2: {}, p3: {} }; });

      try {
        const res = await NP.rpc('rpc_omr_save_session', {
          p_token: NP.state.session.token,
          p_payload: {
            title,
            subject: document.getElementById('ns-sub').value.trim() || 'Vật lí',
            grade: Number(document.getElementById('ns-grade').value) || 12,
            sheet_template: 'QM2025_CV1239',
            target_class_ids: (NP.state.classes || []).map((c) => c.id),
            structure_config: {
              parts: ['I', 'II', 'III', 'IV'],
              p1_count: Number(document.getElementById('ns-p1c').value) || 0,
              p1_pts: Number(document.getElementById('ns-p1p').value) || 0.25,
              p2_count: Number(document.getElementById('ns-p2c').value) || 0,
              p2_scale: [
                Number(document.getElementById('ns-tf1').value) || 0.1,
                Number(document.getElementById('ns-tf2').value) || 0.25,
                Number(document.getElementById('ns-tf3').value) || 0.5,
                Number(document.getElementById('ns-tf4').value) || 1.0
              ],
              p3_count: Number(document.getElementById('ns-p3c').value) || 0,
              p3_pts: Number(document.getElementById('ns-p3p').value) || 0.5,
              p4_max: 3.0,
              scan_sbd: document.getElementById('ns-sbd').checked
            },
            answer_keys: answerKeys
          }
        });
        NP.closeModal();
        await loadSessions();
        OMR_UI.curSession = OMR_UI.sessions.find((x) => x.id === res.id) || OMR_UI.sessions[0];
        OMR_UI.results = [];
        OMR_UI.view = 'hub';
        NP.toast('Đã tạo kỳ chấm phiếu mới!', 'success');
        renderCurrentView();
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  // ===================================================================
  // 2. BẢNG ĐIỀU KHIỂN 6 KHU VỰC TRONG KỲ CHẤM (SESSION HUB)
  // ===================================================================
  function renderHubHeader(title, showBackToHub = true) {
    const s = OMR_UI.curSession;
    return `
      <div class="page-header">
        <div>
          <button class="btn btn-outline btn-sm" id="btn-omr-nav-back" style="margin-bottom:8px;">
            ${NP.icon('arrowLeft', 'ico-sm')} ${showBackToHub ? `Về bảng điều khiển (${NP.esc(s.title)})` : 'Danh sách kỳ chấm'}
          </button>
          <h1 class="page-title">${NP.esc(title)}</h1>
        </div>
      </div>`;
  }

  function renderSessionHub(container) {
    const s = OMR_UI.curSession;
    const st = getStruct(s);
    const codeCnt = Object.keys(s.answer_keys || {}).length;
    const menus = [
      { id: 'keys', ico: 'key', title: '1. Đáp án & Mã đề', desc: `${codeCnt} mã đề đã tạo • Nhập nhanh hoặc sửa trực tiếp từng câu`, tone: 'teal' },
      { id: 'camera', ico: 'camera', title: '2. Chấm bài (Camera & Ảnh chụp)', desc: 'Quét 4 khung ngắm xanh tốc độ cao + Đèn Flash + Chấm hàng loạt từ ảnh', tone: 'success' },
      { id: 'results', ico: 'fileText', title: `3. Bài đã chấm (${OMR_UI.results.length} phiếu)`, desc: 'Xem ảnh tên viết tay, tô Xanh/Đỏ/Vàng, sửa tay & Chia sẻ Ảnh / ZIP / PDF', tone: 'warm' },
      { id: 'export', ico: 'download', title: '4. Xuất kết quả (Excel vnEdu / Sheets / PDF)', desc: 'Xuất bảng điểm đúng 100% STT sổ điểm vnEdu, đẩy Google Sheets hoặc gói ZIP', tone: 'teal' },
      { id: 'stats', ico: 'chart', title: '5. Thống kê phổ điểm & Câu sai', desc: 'Phân bố Giỏi–Khá–Đạt–Chưa đạt và thống kê kết quả kỳ chấm', tone: 'success' },
      { id: 'config', ico: 'settings', title: '6. Cấu hình đề & Chọn lớp học', desc: `Phiếu CV 1239 • Số câu (${st.p1_count}; ${st.p2_count}; ${st.p3_count}) • Thang điểm & Drive`, tone: 'warm' }
    ];

    container.innerHTML = `
      ${renderHubHeader(s.title, false)}
      <div class="info-banner teal" style="margin-bottom:16px;">
        ${NP.icon('shield', 'ico-sm')}
        <div><strong>${NP.esc(s.subject)} – Khối ${s.grade}</strong> • Phiếu chuẩn <strong>QM 2025 - CV 1239</strong> • Cấu trúc: <strong>P1: ${st.p1_count}c (${st.p1_pts}đ) | P2: ${st.p2_count}c | P3: ${st.p3_count}c (${st.p3_pts}đ)</strong></div>
      </div>

      <div class="exam-card-grid">
        ${menus.map((m) => `
          <button type="button" class="exam-card" data-hub-go="${m.id}" style="text-align:left; cursor:pointer; flex-direction:row; align-items:center; gap:14px;">
            <div class="stat-ico ${m.tone}" style="width:52px; height:52px;">${NP.icon(m.ico, 'ico-lg')}</div>
            <div style="flex:1; min-width:0;">
              <div style="font-size:15.5px; font-weight:900; color:var(--text-main); margin-bottom:3px;">${m.title}</div>
              <div style="font-size:12.5px; color:var(--text-sub); line-height:1.45;">${m.desc}</div>
            </div>
            <span style="color:var(--text-muted);">${NP.icon('arrowRight', 'ico-sm')}</span>
          </button>
        `).join('')}
      </div>
    `;

    document.getElementById('btn-omr-nav-back').onclick = () => { OMR_UI.view = 'list'; renderCurrentView(); };
    container.querySelectorAll('[data-hub-go]').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.hubGo === 'export') return openExportHubModal();
        OMR_UI.view = b.dataset.hubGo;
        renderCurrentView();
      };
    });
  }

  // ===================================================================
  // 3. MỤC 1: QUẢN LÝ ĐÁP ÁN & MÃ ĐỀ 4 SỐ
  // ===================================================================
  function renderKeysView(container) {
    const s = OMR_UI.curSession;
    const st = getStruct(s);
    s.answer_keys = s.answer_keys || {};
    const codes = Object.keys(s.answer_keys).sort();
    if (!OMR_UI.activeKeyCode || !s.answer_keys[OMR_UI.activeKeyCode]) {
      OMR_UI.activeKeyCode = codes[0] || '';
    }
    const curCode = OMR_UI.activeKeyCode;
    const kObj = curCode ? (s.answer_keys[curCode] = Object.assign({ p1: {}, p2: {}, p3: {} }, s.answer_keys[curCode])) : null;

    container.innerHTML = `
      ${renderHubHeader(`Đáp án các mã đề — ${s.title}`, true)}
      <div class="toolbar">
        <div class="class-pills" style="margin-bottom:0;">
          ${codes.map((c) => `<button class="class-pill ${c === curCode ? 'active' : ''}" data-kcode="${NP.esc(c)}">Mã ${NP.esc(c)}</button>`).join('')}
          <button class="btn btn-soft btn-sm" id="btn-add-kcode">${NP.icon('plus', 'ico-sm')} Thêm mã đề</button>
        </div>
        <div class="toolbar-right">
          ${curCode ? `<button class="btn btn-danger-soft btn-sm" id="btn-del-kcode">Xóa mã ${NP.esc(curCode)}</button>` : ''}
          <button class="btn btn-primary btn-sm" id="btn-save-keys">${NP.icon('check', 'ico-sm')} Lưu toàn bộ đáp án</button>
        </div>
      </div>

      ${!curCode ? `<div class="card"><div class="empty-state"><h3>Chưa có mã đề nào</h3><p>Bấm <strong>Thêm mã đề</strong> (VD: 0201) để nhập đáp án.</p></div></div>` : `
        <div class="card" style="margin-bottom:14px;">
          <div class="card-header"><strong>Nhập nhanh đáp án cho Mã đề ${NP.esc(curCode)}</strong><button class="btn btn-soft btn-sm" id="btn-apply-omr-qk">${NP.icon('check', 'ico-sm')} Áp dụng vào lưới bên dưới</button></div>
          <div class="card-body">
            <div class="form-grid-3">
              <div><label class="form-label">Phần I (VD: 1B 2D 3A... hoặc BDAC...)</label><input id="omr-qk-1" class="form-control code-mono" placeholder="BDAC..." /></div>
              <div><label class="form-label">Phần II (VD: 1:ĐSĐĐ 2:ĐĐĐS)</label><input id="omr-qk-2" class="form-control code-mono" placeholder="1:ĐSĐĐ 2:ĐĐĐS" /></div>
              <div><label class="form-label">Phần III (VD: 48 | 2,2 | 105 | 3,75)</label><input id="omr-qk-3" class="form-control code-mono" placeholder="48 | 2,2 | 105 | 3,75" /></div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-body">
            ${st.p1_count > 0 ? `
              <h3 style="font-size:14.5px; font-weight:900; margin-bottom:10px; color:var(--primary-hover);">PHẦN I — Trắc nghiệm ABCD (${st.p1_count} câu)</h3>
              <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(175px, 1fr)); gap:8px; margin-bottom:18px;">
                ${Array.from({ length: st.p1_count }, (_, i) => {
                  const q = String(i + 1), cur = kObj.p1[q] || '';
                  return `<div style="display:flex; align-items:center; justify-content:space-between; padding:6px 9px; border:1px solid var(--border); border-radius:9px; background:var(--bg-main);">
                    <strong style="width:28px;">${q}.</strong>
                    <div style="display:flex; gap:4px;">${['A', 'B', 'C', 'D'].map((l) => `<button type="button" class="q-dot ${cur === l ? 'answered' : ''}" style="width:28px; height:28px; font-size:12px;" data-kp1="${q}" data-val="${l}">${l}</button>`).join('')}</div>
                  </div>`;
                }).join('')}
              </div>
            ` : ''}

            ${st.p2_count > 0 ? `
              <h3 style="font-size:14.5px; font-weight:900; margin-bottom:10px; color:var(--primary-hover);">PHẦN II — Đúng / Sai (${st.p2_count} câu)</h3>
              <div class="form-grid-2" style="margin-bottom:18px;">
                ${Array.from({ length: st.p2_count }, (_, i) => {
                  const q = String(i + 1), o = kObj.p2[q] || {};
                  return `<div style="padding:10px 12px; border:1px solid var(--border); border-radius:10px; background:var(--bg-main);">
                    <strong style="display:block; margin-bottom:6px;">Câu ${q}</strong>
                    <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:6px;">
                      ${['a', 'b', 'c', 'd'].map((sub) => {
                        const v = o[sub];
                        return `<button type="button" class="btn btn-sm ${v === true ? 'btn-primary' : v === false ? 'btn-warm' : 'btn-outline'}" data-kp2="${q}" data-sub="${sub}">${sub}) ${v === true ? 'Đ' : v === false ? 'S' : '?'}</button>`;
                      }).join('')}
                    </div>
                  </div>`;
                }).join('')}
              </div>
            ` : ''}

            ${st.p3_count > 0 ? `
              <h3 style="font-size:14.5px; font-weight:900; margin-bottom:10px; color:var(--primary-hover);">PHẦN III — Trả lời ngắn (${st.p3_count} câu, ≤4 ký tự)</h3>
              <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(150px, 1fr)); gap:10px;">
                ${Array.from({ length: st.p3_count }, (_, i) => {
                  const q = String(i + 1);
                  return `<div><label class="form-label">Câu ${q}</label><input class="form-control code-mono" data-kp3="${q}" value="${NP.esc(kObj.p3[q] || '')}" placeholder="VD: 43,3" /></div>`;
                }).join('')}
              </div>
            ` : ''}
          </div>
        </div>
      `}
    `;

    document.getElementById('btn-omr-nav-back').onclick = () => { OMR_UI.view = 'hub'; renderCurrentView(); };
    container.querySelectorAll('[data-kcode]').forEach((b) => { b.onclick = () => { OMR_UI.activeKeyCode = b.dataset.kcode; renderCurrentView(); }; });
    document.getElementById('btn-add-kcode').onclick = () => {
      const nc = prompt('Nhập mã đề 4 số mới (VD: 0201):', '0201');
      if (!nc || !nc.trim()) return;
      const clean = nc.trim();
      if (!s.answer_keys[clean]) s.answer_keys[clean] = { p1: {}, p2: {}, p3: {} };
      OMR_UI.activeKeyCode = clean;
      renderCurrentView();
    };
    const delBtn = document.getElementById('btn-del-kcode');
    if (delBtn) delBtn.onclick = () => {
      if (!confirm(`Xóa đáp án mã đề ${curCode}?`)) return;
      delete s.answer_keys[curCode];
      OMR_UI.activeKeyCode = '';
      renderCurrentView();
    };

    if (curCode) {
      document.getElementById('btn-apply-omr-qk').onclick = () => {
        const p1 = document.getElementById('omr-qk-1').value.trim();
        const p2 = document.getElementById('omr-qk-2').value.trim();
        const p3 = document.getElementById('omr-qk-3').value.trim();
        if (p1) {
          const pairs = [...p1.toUpperCase().matchAll(/(\d+)\s*[:.\-]?\s*([A-D])/g)];
          if (pairs.length) pairs.forEach((m) => { kObj.p1[String(parseInt(m[1], 10))] = m[2]; });
          else p1.toUpperCase().replace(/[^A-D]/g, '').split('').forEach((ch, idx) => { kObj.p1[String(idx + 1)] = ch; });
        }
        if (p2) {
          p2.toUpperCase().split(/[\s,;|]+/).filter(Boolean).forEach((g, gi) => {
            const m = g.match(/^(?:(\d+)\s*[:.\-]?\s*)?([ĐSDTF]{4})$/);
            if (!m) return;
            const q = String(m[1] ? parseInt(m[1], 10) : (gi + 1));
            kObj.p2[q] = {};
            ['a', 'b', 'c', 'd'].forEach((sub, i) => { kObj.p2[q][sub] = ['Đ', 'D', 'T'].includes(m[2][i]); });
          });
        }
        if (p3) {
          p3.split('|').map((x) => x.trim()).filter(Boolean).forEach((v, idx) => {
            const m = v.match(/^(\d+)\s*[:=]\s*(.+)$/);
            kObj.p3[String(m ? parseInt(m[1], 10) : (idx + 1))] = (m ? m[2] : v).trim();
          });
        }
        NP.toast(`Đã nạp đáp án nhanh cho mã đề ${curCode}! Bấm Lưu để ghi lên máy chủ.`, 'success');
        renderCurrentView();
      };

      container.querySelectorAll('[data-kp1]').forEach((b) => {
        b.onclick = () => { kObj.p1[b.dataset.kp1] = b.dataset.val; renderCurrentView(); };
      });
      container.querySelectorAll('[data-kp2]').forEach((b) => {
        b.onclick = () => {
          const q = b.dataset.kp2, sub = b.dataset.sub;
          kObj.p2[q] = kObj.p2[q] || {};
          kObj.p2[q][sub] = kObj.p2[q][sub] === true ? false : true;
          renderCurrentView();
        };
      });
      container.querySelectorAll('[data-kp3]').forEach((inp) => {
        inp.onchange = () => { kObj.p3[inp.dataset.kp3] = inp.value.trim(); };
      });
    }

    document.getElementById('btn-save-keys').onclick = async () => {
      try {
        await NP.rpc('rpc_omr_save_session', {
          p_token: NP.state.session.token,
          p_payload: { id: s.id, title: s.title, answer_keys: s.answer_keys }
        });
        NP.toast('Đã lưu toàn bộ bảng đáp án lên máy chủ!', 'success');
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  // ===================================================================
  // 4. MỤC 2: CAMERA CHẤM PHIẾU (4 KHUNG NGẮM XANH + FLASH + CHẤM TỪ ẢNH)
  // ===================================================================
  function renderCameraView(container) {
    const s = OMR_UI.curSession;
    const codes = Object.keys(s.answer_keys || {}).sort();

    container.innerHTML = `
      ${renderHubHeader(`Camera Chấm Phiếu — ${s.title}`, true)}
      <div class="form-grid-2" style="align-items:start;">
        <div class="card" style="overflow:hidden;">
          <div style="background:#18223A; color:#fff; padding:10px 14px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <strong id="cam-guide-msg" style="color:#FED8A7; font-size:13.5px;">Duỗi thật phẳng tờ phiếu! Canh 4 chấm góc vào 4 ô xanh</strong>
            <span id="cam-corner-badge" class="badge badge-warm">0/4 góc</span>
          </div>

          <div style="position:relative; width:100%; background:#000; aspect-ratio:3/4; max-height:68vh; overflow:hidden;" id="cam-stage">
            <video id="omr-video" playsinline autoplay muted style="width:100%; height:100%; object-fit:cover; display:block;"></video>
            <div id="box-tl" style="position:absolute; top:3%; left:3%; width:20%; height:16%; border:3px solid #22C55E; border-radius:6px; pointer-events:none; box-shadow:0 0 0 1px rgba(0,0,0,0.4);"></div>
            <div id="box-tr" style="position:absolute; top:3%; right:3%; width:20%; height:16%; border:3px solid #22C55E; border-radius:6px; pointer-events:none; box-shadow:0 0 0 1px rgba(0,0,0,0.4);"></div>
            <div id="box-bl" style="position:absolute; bottom:3%; left:3%; width:20%; height:16%; border:3px solid #22C55E; border-radius:6px; pointer-events:none; box-shadow:0 0 0 1px rgba(0,0,0,0.4);"></div>
            <div id="box-br" style="position:absolute; bottom:3%; right:3%; width:20%; height:16%; border:3px solid #22C55E; border-radius:6px; pointer-events:none; box-shadow:0 0 0 1px rgba(0,0,0,0.4);"></div>
            <div id="cam-flash-fx" style="position:absolute; inset:0; background:#fff; opacity:0; pointer-events:none; transition:opacity 0.25s;"></div>
          </div>

          <div style="padding:12px 14px; background:var(--bg-main); border-top:1px solid var(--border); display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:space-between;">
            <div style="display:flex; gap:7px; flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" id="btn-cam-capture">${NP.icon('camera', 'ico-sm')} Chụp &amp; Chấm ngay</button>
              <button class="btn btn-outline btn-sm" id="btn-cam-torch">Đèn Flash</button>
              <label class="btn btn-soft btn-sm" style="cursor:pointer;">
                ${NP.icon('upload', 'ico-sm')} Chấm từ ảnh chụp sẵn
                <input type="file" id="inp-omr-photos" accept="image/*" multiple style="display:none;" />
              </label>
            </div>
            <span style="font-size:12px; color:var(--text-muted);">Không nên bật đèn huỳnh quang chiếu bóng thẳng lên giấy</span>
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:14px;">
          <div class="card">
            <div class="card-header"><strong>Cài đặt chấm nhanh</strong><span class="badge badge-teal">Đã chấm: <span id="cam-total-cnt">${OMR_UI.results.length}</span></span></div>
            <div class="card-body">
              <div class="form-group">
                <label class="form-label">Mã đề chấm (Tự quét trên phiếu hoặc ép cố định 1 mã)</label>
                <select id="cam-force-code" class="form-control">
                  <option value="">Tự động đọc Mã đề 4 số trên phiếu</option>
                  ${codes.map((c) => `<option value="${NP.esc(c)}" ${OMR_UI.forcedExamCode === c ? 'selected' : ''}>Cố định Mã đề ${NP.esc(c)}</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Tốc độ tự chụp (giây): <strong id="cam-spd-lbl">${OMR_UI.scanIntervalSec}s</strong></label>
                <input id="cam-speed" type="range" min="0.5" max="2.5" step="0.5" value="${OMR_UI.scanIntervalSec}" style="width:100%; accent-color:var(--primary);" />
              </div>
              <div style="display:flex; flex-direction:column; gap:8px;">
                <label class="switch-row"><span><strong>Tự động chấm khi bắt đủ 4 góc</strong></span><input type="checkbox" id="cam-auto-chk" ${OMR_UI.autoScanOn ? 'checked' : ''} /></label>
                <label class="switch-row"><span><strong>Vừa chấm vừa xem kết quả ảnh tô màu</strong></span><input type="checkbox" id="cam-prev-chk" ${OMR_UI.previewAfterScan ? 'checked' : ''} /></label>
              </div>
            </div>
          </div>

          <div class="card" id="cam-last-result-card">
            <div class="card-header"><strong>Kết quả tờ vừa chấm</strong><button class="btn btn-soft btn-sm" id="btn-cam-goto-list">Xem DS bài (${OMR_UI.results.length})</button></div>
            <div class="card-body" id="cam-last-result-body">
              <div style="text-align:center; padding:18px; color:var(--text-muted); font-size:13px;">Đưa tờ phiếu CV 1239 vào khung ngắm hoặc bấm <strong>Chấm từ ảnh chụp sẵn</strong> để xem kết quả ngay tại đây.</div>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-omr-nav-back').onclick = () => { stopCamera(); OMR_UI.view = 'hub'; renderCurrentView(); };
    document.getElementById('btn-cam-goto-list').onclick = () => { stopCamera(); OMR_UI.view = 'results'; renderCurrentView(); };
    document.getElementById('cam-force-code').onchange = (e) => { OMR_UI.forcedExamCode = e.target.value; };
    document.getElementById('cam-speed').oninput = (e) => {
      OMR_UI.scanIntervalSec = Number(e.target.value);
      document.getElementById('cam-spd-lbl').textContent = `${OMR_UI.scanIntervalSec}s`;
    };
    document.getElementById('cam-auto-chk').onchange = (e) => { OMR_UI.autoScanOn = e.target.checked; };
    document.getElementById('cam-prev-chk').onchange = (e) => { OMR_UI.previewAfterScan = e.target.checked; };

    document.getElementById('btn-cam-capture').onclick = () => captureAndGradeVideoFrame(true);
    document.getElementById('btn-cam-torch').onclick = toggleCameraTorch;
    document.getElementById('inp-omr-photos').onchange = (e) => handleBatchPhotoFiles(e.target.files);

    startCameraStream();
  }

  async function startCameraStream() {
    const video = document.getElementById('omr-video');
    if (!video || !navigator.mediaDevices?.getUserMedia) {
      const msg = document.getElementById('cam-guide-msg');
      if (msg) msg.textContent = 'Thiết bị không mở được Camera trực tiếp — hãy dùng nút "Chấm từ ảnh chụp sẵn"!';
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1700 } },
        audio: false
      });
      OMR_UI.stream = stream;
      video.srcObject = stream;
      await video.play();
      OMR_UI.scanLoopTimer = setInterval(() => {
        if (OMR_UI.autoScanOn && !OMR_UI.isProcessingFrame) captureAndGradeVideoFrame(false);
      }, 450);
    } catch (err) {
      const msg = document.getElementById('cam-guide-msg');
      if (msg) msg.textContent = 'Chưa cấp quyền Camera — thầy có thể bấm "Chấm từ ảnh chụp sẵn" ở bên dưới!';
    }
  }

  async function toggleCameraTorch() {
    if (!OMR_UI.stream) return NP.toast('Camera chưa mở.', 'warn');
    const track = OMR_UI.stream.getVideoTracks()[0];
    if (!track || !track.applyConstraints) return NP.toast('Thiết bị không hỗ trợ đèn Flash trên web.', 'warn');
    try {
      OMR_UI.torchOn = !OMR_UI.torchOn;
      await track.applyConstraints({ advanced: [{ torch: OMR_UI.torchOn }] });
      NP.toast(OMR_UI.torchOn ? 'Đã bật đèn Flash' : 'Đã tắt đèn Flash', 'info');
    } catch (e) {
      OMR_UI.torchOn = false;
      NP.toast('Trình duyệt điện thoại này chưa cho bật đèn Flash trực tiếp.', 'warn');
    }
  }

  async function captureAndGradeVideoFrame(manualTrigger) {
    const video = document.getElementById('omr-video');
    if (!video || !video.videoWidth || OMR_UI.isProcessingFrame) return;
    const now = Date.now();
    if (!manualTrigger && now - OMR_UI.lastScanAt < Math.max(800, OMR_UI.scanIntervalSec * 1000)) return;

    OMR_UI.isProcessingFrame = true;
    try {
      const w = Math.min(1200, video.videoWidth);
      const h = Math.round((w / video.videoWidth) * video.videoHeight);
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(video, 0, 0, w, h);

      const s = OMR_UI.curSession;
      const out = NP.OMR.processCanvas(canvas, {
        structure: getStruct(s),
        answerKeys: s.answer_keys || {},
        forcedExamCode: OMR_UI.forcedExamCode
      });

      const badge = document.getElementById('cam-corner-badge');
      if (badge) {
        badge.textContent = `${out.ok ? 4 : (out.foundCount || 0)}/4 góc`;
        badge.className = `badge ${out.ok ? 'badge-success' : 'badge-warm'}`;
      }

      if (!out.ok) {
        if (manualTrigger) NP.toast(`Mới thấy ${out.foundCount || 0}/4 mốc góc. Hãy duỗi phẳng giấy và canh 4 chấm góc vào 4 ô xanh!`, 'warn');
        return;
      }

      OMR_UI.lastScanAt = Date.now();
      const fx = document.getElementById('cam-flash-fx');
      if (fx) { fx.style.opacity = '0.7'; setTimeout(() => { fx.style.opacity = '0'; }, 180); }
      beepOk();

      await saveOmrOutcomeAndShow(out);
    } finally {
      OMR_UI.isProcessingFrame = false;
    }
  }

  async function handleBatchPhotoFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const s = OMR_UI.curSession;
    let okCnt = 0, failCnt = 0;

    NP.toast(`Đang chấm ${files.length} ảnh phiếu trắc nghiệm...`, 'info');
    for (const file of files) {
      try {
        const img = await new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = URL.createObjectURL(file);
        });
        const maxW = 1400;
        const scale = img.width > maxW ? (maxW / img.width) : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(img.src);

        const out = NP.OMR.processCanvas(canvas, {
          structure: getStruct(s),
          answerKeys: s.answer_keys || {},
          forcedExamCode: OMR_UI.forcedExamCode
        });

        if (out.ok) {
          await saveOmrOutcomeAndShow(out);
          okCnt++;
        } else {
          failCnt++;
          if (files.length === 1) {
            NP.toast(`Không tự nhận đủ 4 mốc góc (${out.foundCount}/4). Đang mở chế độ chạm 4 góc thủ công!`, 'warn');
            openManualCornerPickerModal(canvas);
          }
        }
      } catch (e) { failCnt++; }
    }
    if (files.length > 1 || okCnt > 0) {
      beepOk();
      NP.toast(`Hoàn tất: Chấm thành công ${okCnt} phiếu${failCnt ? `, ${failCnt} ảnh chưa đủ 4 mốc góc` : ''}!`, okCnt ? 'success' : 'warn');
    }
  }

  function openManualCornerPickerModal(srcCanvas) {
    const picks = [];
    const labels = ['Trên-Trái', 'Trên-Phải', 'Dưới-Trái', 'Dưới-Phải'];
    NP.openModal({
      title: 'Chạm lần lượt 4 chấm tròn góc của phiếu (Trên-Trái → Trên-Phải → Dưới-Trái → Dưới-Phải)',
      icon: 'camera', size: 'lg',
      bodyHtml: `
        <div class="info-banner teal" id="mc-step-txt">Bước 1/4: Chạm vào chấm tròn góc <strong>Trên-Trái</strong></div>
        <div style="text-align:center; overflow:auto; max-height:66vh;">
          <canvas id="mc-canvas" style="max-width:100%; cursor:crosshair; border:1px solid var(--border); border-radius:8px;"></canvas>
        </div>`,
      footerHtml: `<button class="btn btn-outline" id="mc-reset">Chọn lại</button><button class="btn btn-primary" id="mc-go" disabled>Chấm phiếu ngay</button>`
    });

    const mc = document.getElementById('mc-canvas');
    mc.width = srcCanvas.width; mc.height = srcCanvas.height;
    const redraw = () => {
      const ctx = mc.getContext('2d');
      ctx.drawImage(srcCanvas, 0, 0);
      picks.forEach((pt, idx) => {
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 16, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(7,164,181,0.45)'; ctx.fill();
        ctx.lineWidth = 4; ctx.strokeStyle = '#07A4B5'; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 18px Arial'; ctx.fillText(String(idx + 1), pt.x - 5, pt.y + 6);
      });
      const stepEl = document.getElementById('mc-step-txt');
      stepEl.innerHTML = picks.length < 4
        ? `Bước ${picks.length + 1}/4: Chạm vào chấm tròn góc <strong>${labels[picks.length]}</strong>`
        : `Đã chọn đủ 4 góc! Bấm <strong>Chấm phiếu ngay</strong>.`;
      document.getElementById('mc-go').disabled = picks.length < 4;
    };
    redraw();

    mc.onclick = (e) => {
      if (picks.length >= 4) return;
      const r = mc.getBoundingClientRect();
      picks.push({ x: (e.clientX - r.left) * (mc.width / r.width), y: (e.clientY - r.top) * (mc.height / r.height) });
      redraw();
    };
    document.getElementById('mc-reset').onclick = () => { picks.length = 0; redraw(); };
    document.getElementById('mc-go').onclick = async () => {
      NP.closeModal();
      const s = OMR_UI.curSession;
      const out = NP.OMR.processCanvas(srcCanvas, {
        structure: getStruct(s),
        answerKeys: s.answer_keys || {},
        forcedExamCode: OMR_UI.forcedExamCode,
        manualCorners: { tl: picks[0], tr: picks[1], bl: picks[2], br: picks[3] }
      });
      if (out.ok) { beepOk(); await saveOmrOutcomeAndShow(out); }
    };
  }

  async function saveOmrOutcomeAndShow(out) {
    const s = OMR_UI.curSession;
    const g = out.graded;
    const res = await NP.rpc('rpc_omr_save_result', {
      p_token: NP.state.session.token,
      p_payload: {
        session_id: s.id,
        sbd_scanned: out.scanned.sbd,
        exam_code_scanned: g.examCodeUsed,
        answers_json: { p1: out.scanned.p1, p2: out.scanned.p2, p3: out.scanned.p3 },
        score_p1: g.score_p1,
        score_p2: g.score_p2,
        score_p3: g.score_p3,
        score_p4: 0,
        total_score: g.total_score
      }
    });

    await NP.OMR.ImageVault.put(res.id, out.sheetDataUrl, out.nameCropDataUrl);
    await loadResults(s.id);
    const cntEl = document.getElementById('cam-total-cnt');
    if (cntEl) cntEl.textContent = OMR_UI.results.length;
    const goListBtn = document.getElementById('btn-cam-goto-list');
    if (goListBtn) goListBtn.textContent = `Xem DS bài (${OMR_UI.results.length})`;

    const box = document.getElementById('cam-last-result-body');
    if (box) {
      const matched = OMR_UI.results.find((r) => r.id === res.id);
      box.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
          <div>
            <div style="font-weight:900; font-size:20px; color:var(--danger);">${g.total_score.toFixed(2)} điểm</div>
            <div style="font-size:12.5px; color:var(--text-sub);">Mã đề: <strong>${NP.esc(g.examCodeUsed)}</strong> • SBD: <strong>${NP.esc(out.scanned.sbd || 'Trống')}</strong></div>
            ${matched?.student_full_name ? `<span class="badge badge-success" style="margin-top:4px;">Đã khớp: ${NP.esc(matched.student_full_name)} (${NP.esc(matched.class_code)})</span>` : `<span class="badge badge-warm" style="margin-top:4px;">Chưa khớp SBD — gán tên ở mục Bài đã chấm</span>`}
          </div>
          <img src="${out.nameCropDataUrl}" style="height:50px; border-radius:6px; border:1px solid var(--border);" alt="Tên viết tay" />
        </div>
        ${!g.keyFound ? `<div class="info-banner danger" style="margin-bottom:8px;">Chưa có đáp án cho Mã đề ${NP.esc(g.examCodeUsed)}!</div>` : ''}
        ${OMR_UI.previewAfterScan ? `<img src="${out.sheetDataUrl}" style="width:100%; border-radius:10px; border:1px solid var(--border);" alt="Phiếu đã chấm" />` : ''}
      `;
    }
  }

  // ===================================================================
  // 5. MỤC 3: DANH SÁCH BÀI ĐÃ CHẤM (ẢNH TÊN VIẾT TAY + SỬA TAY + CHIA SẺ)
  // ===================================================================
  async function renderResultsView(container) {
    const s = OMR_UI.curSession;
    await loadResults(s.id);

    let list = [...OMR_UI.results];
    if (OMR_UI.filterMode === 'unmatched') list = list.filter((r) => !r.student_id);
    else if (OMR_UI.filterMode === 'matched') list = list.filter((r) => !!r.student_id);

    if (OMR_UI.sortMode === 'score_desc') list.sort((a, b) => Number(b.total_score) - Number(a.total_score));
    else if (OMR_UI.sortMode === 'score_asc') list.sort((a, b) => Number(a.total_score) - Number(b.total_score));
    else if (OMR_UI.sortMode === 'order') list.sort((a, b) => (a.order_index || 999) - (b.order_index || 999));

    const imgMap = {};
    await Promise.all(list.map(async (r) => { imgMap[r.id] = await NP.OMR.ImageVault.get(r.id); }));

    container.innerHTML = `
      ${renderHubHeader(`Bài đã chấm (${OMR_UI.results.length} phiếu) — ${s.title}`, true)}
      <div class="toolbar">
        <div class="toolbar-left">
          <select id="res-filter" class="form-control" style="width:auto;">
            <option value="all" ${OMR_UI.filterMode === 'all' ? 'selected' : ''}>Tất cả (${OMR_UI.results.length})</option>
            <option value="matched" ${OMR_UI.filterMode === 'matched' ? 'selected' : ''}>Đã gắn tên HS</option>
            <option value="unmatched" ${OMR_UI.filterMode === 'unmatched' ? 'selected' : ''}>Chưa gắn tên HS</option>
          </select>
          <select id="res-sort" class="form-control" style="width:auto;">
            <option value="newest" ${OMR_UI.sortMode === 'newest' ? 'selected' : ''}>Mới chấm trước</option>
            <option value="score_desc" ${OMR_UI.sortMode === 'score_desc' ? 'selected' : ''}>Điểm cao → thấp</option>
            <option value="score_asc" ${OMR_UI.sortMode === 'score_asc' ? 'selected' : ''}>Điểm thấp → cao</option>
            <option value="order" ${OMR_UI.sortMode === 'order' ? 'selected' : ''}>STT lớp</option>
          </select>
          <button class="btn btn-outline btn-sm" id="btn-sel-all-res">Chọn tất cả</button>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-soft btn-sm" id="btn-share-selected" ${OMR_UI.selectedIds.size ? '' : 'disabled'}>${NP.icon('download', 'ico-sm')} Chia sẻ / Xuất (${OMR_UI.selectedIds.size})</button>
          <button class="btn btn-primary btn-sm" id="btn-res-to-cam">${NP.icon('camera', 'ico-sm')} Chấm thêm</button>
        </div>
      </div>

      ${!list.length ? `<div class="card"><div class="empty-state"><h3>Chưa có phiếu bài làm nào</h3><button class="btn btn-primary" id="btn-empty-cam">${NP.icon('camera', 'ico-sm')} Mở Camera chấm ngay</button></div></div>` : `
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${list.map((r) => {
            const imgs = imgMap[r.id];
            const checked = OMR_UI.selectedIds.has(r.id);
            const displayName = r.student_full_name
              ? `${r.order_index}. ${r.student_full_name} (${r.class_code})`
              : (r.student_name_manual || 'Chưa gắn tên học sinh');
            return `
              <div class="card" style="padding:11px 14px; border-color:${checked ? 'var(--primary)' : 'var(--border)'}; background:${checked ? 'var(--bg-soft-light)' : '#fff'};">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
                  <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:220px;">
                    <input type="checkbox" class="res-chk" value="${r.id}" ${checked ? 'checked' : ''} style="width:18px; height:18px; accent-color:var(--primary); flex-shrink:0;" />
                    ${imgs?.nameCropDataUrl ? `<img src="${imgs.nameCropDataUrl}" style="height:50px; max-width:210px; object-fit:contain; border:1px solid var(--border); border-radius:6px; background:#fff; cursor:pointer;" data-open-res="${r.id}" alt="Tên HS" />` : `<div style="width:90px; height:46px; background:var(--bg-main); border-radius:6px; display:flex; align-items:center; justify-content:center; font-size:11px; color:var(--text-muted); border:1px dashed var(--border);">Không ảnh</div>`}
                    <div style="min-width:0; cursor:pointer;" data-open-res="${r.id}">
                      <div style="font-weight:800; font-size:14.5px; color:${r.student_id ? 'var(--text-main)' : 'var(--accent-warm-text)'};">${NP.esc(displayName)}</div>
                      <div style="font-size:12px; color:var(--text-sub);">SBD: <strong class="code-mono">${NP.esc(r.sbd_scanned || '________')}</strong> • Mã đề: <strong class="code-mono">${NP.esc(r.exam_code_scanned)}</strong></div>
                    </div>
                  </div>
                  <div style="display:flex; align-items:center; gap:10px;">
                    <div style="text-align:right;">
                      <div style="font-size:18px; font-weight:900; color:var(--primary-hover);">${Number(r.total_score).toFixed(2).replace(/\.00$/, '')} đ</div>
                      <div style="font-size:11.5px; color:var(--text-muted);">P1:${r.score_p1} • P2:${r.score_p2} • P3:${r.score_p3}${Number(r.score_p4) > 0 ? ` • TL:${r.score_p4}` : ''}</div>
                    </div>
                    <button class="btn-icon" data-open-res="${r.id}" title="Xem phiếu tô màu &amp; Chỉnh sửa">${NP.icon('eye', 'ico-sm')}</button>
                    <button class="btn-icon danger" data-del-res="${r.id}" title="Xóa phiếu">${NP.icon('trash', 'ico-sm')}</button>
                  </div>
                </div>
              </div>`;
          }).join('')}
        </div>
      `}
    `;

    document.getElementById('btn-omr-nav-back').onclick = () => { OMR_UI.view = 'hub'; renderCurrentView(); };
    document.getElementById('btn-res-to-cam').onclick = () => { OMR_UI.view = 'camera'; renderCurrentView(); };
    const ec = document.getElementById('btn-empty-cam'); if (ec) ec.onclick = () => { OMR_UI.view = 'camera'; renderCurrentView(); };
    document.getElementById('res-filter').onchange = (e) => { OMR_UI.filterMode = e.target.value; renderCurrentView(); };
    document.getElementById('res-sort').onchange = (e) => { OMR_UI.sortMode = e.target.value; renderCurrentView(); };

    document.getElementById('btn-sel-all-res').onclick = () => {
      if (OMR_UI.selectedIds.size === list.length) OMR_UI.selectedIds.clear();
      else list.forEach((r) => OMR_UI.selectedIds.add(r.id));
      renderCurrentView();
    };
    container.querySelectorAll('.res-chk').forEach((chk) => {
      chk.onchange = () => {
        if (chk.checked) OMR_UI.selectedIds.add(chk.value);
        else OMR_UI.selectedIds.delete(chk.value);
        renderCurrentView();
      };
    });
    document.getElementById('btn-share-selected').onclick = () => openShareResultsModal([...OMR_UI.selectedIds]);

    container.querySelectorAll('[data-open-res]').forEach((el) => {
      el.onclick = () => {
        const rec = OMR_UI.results.find((x) => x.id === el.dataset.openRes);
        if (rec) openEditResultModal(rec, imgMap[rec.id]);
      };
    });

    container.querySelectorAll('[data-del-res]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Xóa kết quả tờ phiếu này?')) return;
        try {
          await NP.rpc('rpc_omr_delete_result', { p_token: NP.state.session.token, p_result_id: b.dataset.delRes });
          await NP.OMR.ImageVault.remove(b.dataset.delRes);
          OMR_UI.selectedIds.delete(b.dataset.delRes);
          NP.toast('Đã xóa phiếu.', 'success');
          renderCurrentView();
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });
  }

  function openEditResultModal(rec, imgs) {
    const s = OMR_UI.curSession;
    const st = getStruct(s);
    const codes = Object.keys(s.answer_keys || {}).sort();
    const students = (NP.state.students || []).filter((x) => !x.is_archived);
    const ans = JSON.parse(JSON.stringify(rec.answers_json || { p1: {}, p2: {}, p3: {} }));

    NP.openModal({
      title: `Phiếu bài làm • Điểm: ${rec.total_score} (Mã đề ${rec.exam_code_scanned})`,
      icon: 'eye', size: 'xl',
      bodyHtml: `
        <div class="form-grid-2" style="align-items:start;">
          <div>
            ${imgs?.sheetDataUrl
              ? `<img src="${imgs.sheetDataUrl}" style="width:100%; border-radius:10px; border:1px solid var(--border);" alt="Tờ bài đã chấm" />`
              : `<div class="info-banner warm">Ảnh tờ bài chỉ lưu cục bộ trên máy đã quét để tiết kiệm dung lượng máy chủ.</div>`}
          </div>
          <div>
            <div class="form-group">
              <label class="form-label">Ghép vào Học sinh trong danh sách lớp (vnEdu)</label>
              <select id="er-student" class="form-control">
                <option value="">-- Chưa ghép học sinh --</option>
                ${students.map((stu) => `<option value="${stu.id}" ${stu.id === rec.student_id ? 'selected' : ''}>[${NP.esc(stu.class_code)}] ${stu.order_index}. ${NP.esc(stu.full_name)} (${NP.esc(stu.vnedu_code)})</option>`).join('')}
              </select>
            </div>
            <div class="form-grid-3">
              <div class="form-group"><label class="form-label">Tên viết tay (nếu chưa ghép)</label><input id="er-name" class="form-control" value="${NP.esc(rec.student_name_manual || '')}" /></div>
              <div class="form-group"><label class="form-label">Mã đề chấm</label>
                <select id="er-code" class="form-control">
                  ${codes.map((c) => `<option value="${NP.esc(c)}" ${c === rec.exam_code_scanned ? 'selected' : ''}>${NP.esc(c)}</option>`).join('')}
                  ${!codes.includes(rec.exam_code_scanned) ? `<option value="${NP.esc(rec.exam_code_scanned)}" selected>${NP.esc(rec.exam_code_scanned)}</option>` : ''}
                </select>
              </div>
              <div class="form-group"><label class="form-label">Điểm Phần IV Tự luận</label><input id="er-p4" class="form-control" type="number" step="0.25" min="0" value="${Number(rec.score_p4 || 0)}" /></div>
            </div>

            <div style="max-height:320px; overflow-y:auto; padding:10px; background:var(--bg-main); border:1px solid var(--border); border-radius:10px;">
              <strong style="font-size:13px; display:block; margin-bottom:8px;">Hiệu chỉnh thủ công bài tô của học sinh (bấm để sửa nếu giấy mờ):</strong>
              ${st.p1_count > 0 ? `<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(115px, 1fr)); gap:6px; margin-bottom:10px;">
                ${Array.from({ length: st.p1_count }, (_, i) => {
                  const q = String(i + 1), v = (ans.p1 && ans.p1[q]) || '';
                  return `<div style="display:flex; align-items:center; gap:5px; font-size:12.5px;"><strong style="width:24px;">${q}.</strong><select class="form-control er-p1" data-q="${q}" style="padding:3px 6px; font-size:12.5px;">${['', 'A', 'B', 'C', 'D'].map((o) => `<option value="${o}" ${v === o ? 'selected' : ''}>${o || '-'}</option>`).join('')}</select></div>`;
                }).join('')}
              </div>` : ''}
              ${st.p3_count > 0 ? `<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(115px, 1fr)); gap:6px;">
                ${Array.from({ length: st.p3_count }, (_, i) => {
                  const q = String(i + 1);
                  return `<div><label style="font-size:11.5px; font-weight:700;">TLN Câu ${q}</label><input class="form-control code-mono er-p3" data-q="${q}" style="padding:4px 7px;" value="${NP.esc((ans.p3 && ans.p3[q]) || '')}" /></div>`;
                }).join('')}
              </div>` : ''}
            </div>
          </div>
        </div>`,
      footerHtml: `
        ${imgs?.sheetDataUrl ? `<button class="btn btn-soft" id="er-dl-img">${NP.icon('download', 'ico-sm')} Tải ảnh phiếu</button>` : ''}
        <button class="btn btn-outline" onclick="window.NP.closeModal()">Đóng</button>
        <button class="btn btn-primary" id="er-save">${NP.icon('check', 'ico-sm')} Tính lại &amp; Lưu</button>`
    });

    const dlBtn = document.getElementById('er-dl-img');
    if (dlBtn && imgs?.sheetDataUrl) {
      dlBtn.onclick = () => {
        const a = document.createElement('a');
        a.href = imgs.sheetDataUrl;
        a.download = `PhieuCham_${rec.student_full_name || rec.sbd_scanned || rec.id.slice(0, 6)}.jpg`;
        a.click();
      };
    }

    document.getElementById('er-save').onclick = async () => {
      document.querySelectorAll('.er-p1').forEach((sel) => { ans.p1 = ans.p1 || {}; ans.p1[sel.dataset.q] = sel.value; });
      document.querySelectorAll('.er-p3').forEach((inp) => { ans.p3 = ans.p3 || {}; ans.p3[inp.dataset.q] = inp.value.trim(); });
      const newCode = document.getElementById('er-code').value;
      const p4Score = Number(document.getElementById('er-p4').value) || 0;
      const graded = NP.OMR.gradeScannedSheet({ p1: ans.p1 || {}, p2: ans.p2 || {}, p3: ans.p3 || {}, examCode: newCode }, s.answer_keys || {}, st, newCode);
      const total = Math.round((graded.total_score + p4Score) * 100) / 100;

      try {
        await NP.rpc('rpc_omr_save_result', {
          p_token: NP.state.session.token,
          p_payload: {
            id: rec.id,
            session_id: s.id,
            student_id: document.getElementById('er-student').value || null,
            student_name_manual: document.getElementById('er-name').value.trim(),
            exam_code_scanned: newCode,
            answers_json: ans,
            score_p1: graded.score_p1,
            score_p2: graded.score_p2,
            score_p3: graded.score_p3,
            score_p4: p4Score,
            total_score: total
          }
        });
        NP.closeModal();
        NP.toast(`Đã cập nhật! Điểm mới: ${total}`, 'success');
        renderCurrentView();
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  function openShareResultsModal(ids) {
    NP.openModal({
      title: `Chia sẻ / Xuất ${ids.length} phiếu bài làm đã chấm`,
      icon: 'download',
      bodyHtml: `
        <div style="display:flex; flex-direction:column; gap:10px;">
          <button class="btn btn-soft btn-block" id="sh-img" style="justify-content:flex-start; padding:12px 16px;">${NP.icon('download', 'ico-sm')} Chia sẻ / Tải file ảnh (.JPG)</button>
          <button class="btn btn-soft btn-block" id="sh-zip" style="justify-content:flex-start; padding:12px 16px;">${NP.icon('download', 'ico-sm')} Chia sẻ / Tải file nén (.ZIP chứa tất cả ảnh)</button>
          <button class="btn btn-primary btn-block" id="sh-pdf" style="justify-content:flex-start; padding:12px 16px;">${NP.icon('printer', 'ico-sm')} Chia sẻ / Xuất file PDF (Mỗi phiếu 1 trang A4)</button>
        </div>`,
      footerHtml: `<button class="btn btn-outline" onclick="window.NP.closeModal()">Thoát</button>`
    });

    document.getElementById('sh-img').onclick = async () => {
      NP.closeModal();
      const first = await NP.OMR.ImageVault.get(ids[0]);
      if (!first?.sheetDataUrl) return NP.toast('Không tìm thấy ảnh cục bộ trên thiết bị này.', 'warn');
      const a = document.createElement('a'); a.href = first.sheetDataUrl; a.download = `PhieuCham_${ids[0].slice(0, 6)}.jpg`; a.click();
      NP.toast('Đã tải ảnh phiếu bài làm!', 'success');
    };

    document.getElementById('sh-zip').onclick = async () => {
      NP.closeModal();
      await exportOmrZip(ids);
    };

    document.getElementById('sh-pdf').onclick = async () => {
      NP.closeModal();
      await exportOmrPdf(ids);
    };
  }

  async function exportOmrZip(ids) {
    if (typeof window.JSZip === 'undefined') return NP.toast('JSZip đang tải.', 'warn');
    const zip = new window.JSZip();
    let cnt = 0;
    for (const id of ids) {
      const rec = OMR_UI.results.find((r) => r.id === id);
      const imgs = await NP.OMR.ImageVault.get(id);
      if (imgs?.sheetDataUrl) {
        const name = (rec?.student_full_name || rec?.student_name_manual || rec?.sbd_scanned || id.slice(0, 6)).replace(/[^\w\u00C0-\u1EF9]+/g, '_');
        zip.file(`${String(cnt + 1).padStart(2, '0')}_${name}_${rec?.total_score ?? 0}d.jpg`, dataUrlToBase64(imgs.sheetDataUrl), { base64: true });
        cnt++;
      }
    }
    if (!cnt) return NP.toast('Không có ảnh phiếu cục bộ nào trong máy này để nén.', 'warn');
    const blob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(blob, `PhieuCham_${OMR_UI.curSession.title.replace(/\s+/g, '_')}.zip`);
    NP.toast(`Đã tải gói ZIP gồm ${cnt} ảnh bài đã chấm!`, 'success');
  }

  async function exportOmrPdf(ids) {
    const printRoot = document.getElementById('print-root');
    if (!printRoot) return;
    const pages = [];
    for (const id of ids) {
      const imgs = await NP.OMR.ImageVault.get(id);
      if (imgs?.sheetDataUrl) {
        pages.push(`<div class="pdf-student-page" style="padding:0; margin:0; text-align:center;"><img src="${imgs.sheetDataUrl}" style="width:100%; height:auto; display:block;" /></div>`);
      }
    }
    if (!pages.length) return NP.toast('Không tìm thấy ảnh bài đã chấm trên máy này.', 'warn');
    const stId = 'np-cv1239-print-style';
    let stEl = document.getElementById(stId);
    if (!stEl) { stEl = document.createElement('style'); stEl.id = stId; document.head.appendChild(stEl); }
    stEl.textContent = `@media print { @page { size: A4 portrait; margin: 0mm; } }`;
    printRoot.innerHTML = pages.join('');
    setTimeout(() => window.print(), 250);
    window.addEventListener('afterprint', () => { printRoot.innerHTML = ''; stEl.textContent = ''; }, { once: true });
  }

  // ===================================================================
  // 6. MỤC 4: XUẤT EXCEL CHUẨN 100% STT VNEDU & ĐẨY GOOGLE SHEETS
  // ===================================================================
  function openExportHubModal() {
    const s = OMR_UI.curSession;
    const allIds = OMR_UI.results.map((r) => r.id);
    NP.openModal({
      title: `Xuất kết quả kỳ chấm: ${s.title}`,
      icon: 'download',
      bodyHtml: `
        <div class="info-banner teal">${NP.icon('sheet', 'ico-sm')}<div>Xuất Excel sẽ giữ chính xác <strong>100% thứ tự STT sổ điểm vnEdu</strong> theo từng lớp (có thêm 1 sheet riêng cho các phiếu học sinh quên tô SBD chưa gắn tên).</div></div>
        <div style="display:flex; flex-direction:column; gap:10px;">
          <button class="btn btn-primary btn-block" id="exp-omr-xls">${NP.icon('download', 'ico-sm')} Xuất Bảng điểm Excel chuẩn 100% STT vnEdu</button>
          <button class="btn btn-soft btn-block" id="exp-omr-gsheet">${NP.icon('sheet', 'ico-sm')} Đẩy bảng điểm sang Google Sheets</button>
          <button class="btn btn-outline btn-block" id="exp-omr-pdf" ${allIds.length ? '' : 'disabled'}>${NP.icon('printer', 'ico-sm')} Xuất PDF tất cả ${allIds.length} tờ phiếu đã chấm</button>
          <button class="btn btn-outline btn-block" id="exp-omr-zip" ${allIds.length ? '' : 'disabled'}>${NP.icon('download', 'ico-sm')} Tải gói .ZIP tất cả ảnh đã chấm</button>
        </div>`,
      footerHtml: `<button class="btn btn-outline" onclick="window.NP.closeModal()">Đóng</button>`
    });

    document.getElementById('exp-omr-xls').onclick = () => { NP.closeModal(); exportOmrExcelVnEdu(); };
    document.getElementById('exp-omr-gsheet').onclick = () => { NP.closeModal(); pushOmrGoogleSheet(); };
    document.getElementById('exp-omr-pdf').onclick = () => { NP.closeModal(); exportOmrPdf(allIds); };
    document.getElementById('exp-omr-zip').onclick = () => { NP.closeModal(); exportOmrZip(allIds); };
  }

  function exportOmrExcelVnEdu() {
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
    const s = OMR_UI.curSession;
    const wb = window.XLSX.utils.book_new();
    const resByStuId = {};
    OMR_UI.results.forEach((r) => { if (r.student_id) resByStuId[r.student_id] = r; });

    const targetIds = new Set(s.target_class_ids || []);
    const classes = (NP.state.classes || []).filter((c) => !targetIds.size || targetIds.has(c.id));
    const allStudents = (NP.state.students || []).filter((st) => !st.is_archived);

    classes.forEach((cls) => {
      const clsStu = allStudents.filter((st) => st.class_id === cls.id).sort((a, b) => a.order_index - b.order_index);
      const rows = clsStu.map((st) => {
        const r = resByStuId[st.id];
        return {
          'STT': st.order_index,
          'Mã học sinh (vnEdu)': st.vnedu_code,
          'Họ và tên đệm': st.last_name,
          'Tên': st.first_name,
          'Lớp': cls.code,
          'Mã đề': r ? r.exam_code_scanned : '',
          'Điểm tổng': r ? Number(r.total_score) : '',
          'Phần I': r ? Number(r.score_p1) : '',
          'Phần II': r ? Number(r.score_p2) : '',
          'Phần III': r ? Number(r.score_p3) : '',
          'Tự luận (P.IV)': r ? Number(r.score_p4 || 0) : ''
        };
      });
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(rows), cls.code.slice(0, 31));
    });

    const unmatched = OMR_UI.results.filter((r) => !r.student_id);
    if (unmatched.length) {
      const uRows = unmatched.map((r, i) => ({
        'STT': i + 1, 'SBD quét được': r.sbd_scanned, 'Tên ghi tay': r.student_name_manual,
        'Mã đề': r.exam_code_scanned, 'Điểm tổng': Number(r.total_score),
        'P1': Number(r.score_p1), 'P2': Number(r.score_p2), 'P3': Number(r.score_p3), 'P4': Number(r.score_p4 || 0)
      }));
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(uRows), 'ChuaGanTen');
    }

    window.XLSX.writeFile(wb, `BangDiem_OMR_vnEdu_${s.title.replace(/\s+/g, '_')}.xlsx`);
    NP.toast('Đã xuất bảng điểm OMR Excel chuẩn 100% STT vnEdu!', 'success');
  }

  async function pushOmrGoogleSheet() {
    const hook = NP.state?.session?.user?.google_sheet_webhook;
    if (!hook) return NP.toast('Thầy gắn link Web App Google Sheets ở mục "Tài khoản & Drive" trước nhé!', 'warn');
    const headers = ['STT', 'Lớp', 'Mã vnEdu', 'Họ và tên', 'SBD', 'Mã đề', 'Điểm tổng', 'P1', 'P2', 'P3', 'Tự luận'];
    const rows = OMR_UI.results.map((r, i) => [
      r.order_index || (i + 1), r.class_code || '', r.vnedu_code || '',
      r.student_full_name || r.student_name_manual || '', r.sbd_scanned, r.exam_code_scanned,
      Number(r.total_score), Number(r.score_p1), Number(r.score_p2), Number(r.score_p3), Number(r.score_p4 || 0)
    ]);
    try {
      await NP.pushToGoogleSheet(hook, `OMR_${OMR_UI.curSession.title}`, headers, rows);
      NP.toast('Đã đẩy toàn bộ điểm chấm phiếu sang Google Sheets!', 'success');
    } catch (err) { NP.toast(err.message, 'error'); }
  }

  // ===================================================================
  // 7. MỤC 5 & 6: THỐNG KÊ PHỔ ĐIỂM & CẤU HÌNH KỲ CHẤM
  // ===================================================================
  function renderStatsView(container) {
    const scores = OMR_UI.results.map((r) => Number(r.total_score)).filter((n) => !isNaN(n));
    const avg = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : '—';
    const max = scores.length ? Math.max(...scores).toFixed(2) : '—';
    const min = scores.length ? Math.min(...scores).toFixed(2) : '—';
    const g = scores.filter((x) => x >= 8).length, k = scores.filter((x) => x >= 6.5 && x < 8).length;
    const d = scores.filter((x) => x >= 5 && x < 6.5).length, y = scores.filter((x) => x < 5).length;
    const p = (n) => (scores.length ? Math.round((n / scores.length) * 100) : 0);

    container.innerHTML = `
      ${renderHubHeader(`Thống kê phổ điểm — ${OMR_UI.curSession.title}`, true)}
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-ico teal">${NP.icon('fileText', 'ico-lg')}</div><div><div class="stat-num">${scores.length}</div><div class="stat-label">Phiếu đã chấm</div></div></div>
        <div class="stat-card"><div class="stat-ico warm">${NP.icon('chart', 'ico-lg')}</div><div><div class="stat-num">${avg}</div><div class="stat-label">Điểm trung bình</div></div></div>
        <div class="stat-card"><div class="stat-ico success">${NP.icon('check', 'ico-lg')}</div><div><div class="stat-num">${max}</div><div class="stat-label">Điểm cao nhất</div></div></div>
        <div class="stat-card"><div class="stat-ico danger">${NP.icon('alert', 'ico-lg')}</div><div><div class="stat-num">${min}</div><div class="stat-label">Điểm thấp nhất</div></div></div>
      </div>
      <div class="card"><div class="card-body">
        <strong style="display:block; margin-bottom:10px;">Phân loại học lực</strong>
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
          <span class="badge badge-success">Giỏi (≥8): ${g} (${p(g)}%)</span>
          <span class="badge badge-teal">Khá (6.5–7.9): ${k} (${p(k)}%)</span>
          <span class="badge badge-warm">Đạt (5.0–6.4): ${d} (${p(d)}%)</span>
          <span class="badge badge-danger">Chưa đạt (&lt;5): ${y} (${p(y)}%)</span>
        </div>
        <div style="height:14px; border-radius:999px; overflow:hidden; display:flex; background:#EEF5F8;">
          <div style="width:${p(g)}%; background:var(--success);"></div>
          <div style="width:${p(k)}%; background:var(--primary);"></div>
          <div style="width:${p(d)}%; background:#F59E0B;"></div>
          <div style="width:${p(y)}%; background:var(--danger);"></div>
        </div>
      </div></div>
    `;
    document.getElementById('btn-omr-nav-back').onclick = () => { OMR_UI.view = 'hub'; renderCurrentView(); };
  }

  function renderConfigView(container) {
    const s = OMR_UI.curSession;
    const st = getStruct(s);
    const selCls = new Set(s.target_class_ids || []);

    container.innerHTML = `
      ${renderHubHeader(`Cấu hình kỳ chấm & Lớp học`, true)}
      <div class="card"><div class="card-body">
        <div class="form-grid-3">
          <div class="form-group"><label class="form-label">Tên kỳ chấm</label><input id="oc-title" class="form-control" value="${NP.esc(s.title)}" /></div>
          <div class="form-group"><label class="form-label">Môn học</label><input id="oc-sub" class="form-control" value="${NP.esc(s.subject)}" /></div>
          <div class="form-group"><label class="form-label">Khối</label><input id="oc-grade" class="form-control" type="number" value="${s.grade}" /></div>
        </div>
        <div class="form-grid-4">
          <div class="form-group"><label class="form-label">P1: Tổng số câu</label><input id="oc-p1c" class="form-control" type="number" value="${st.p1_count}" /></div>
          <div class="form-group"><label class="form-label">P1: Điểm/câu</label><input id="oc-p1p" class="form-control" type="number" step="0.05" value="${st.p1_pts}" /></div>
          <div class="form-group"><label class="form-label">P2: Số câu Đ/S</label><input id="oc-p2c" class="form-control" type="number" value="${st.p2_count}" /></div>
          <div class="form-group"><label class="form-label">P3: Số câu TLN</label><input id="oc-p3c" class="form-control" type="number" value="${st.p3_count}" /></div>
        </div>
        <div class="form-grid-4">
          <div class="form-group"><label class="form-label">P2: Đúng 1 ý</label><input id="oc-tf1" class="form-control" type="number" step="0.05" value="${st.p2_scale[0]}" /></div>
          <div class="form-group"><label class="form-label">P2: Đúng 2 ý</label><input id="oc-tf2" class="form-control" type="number" step="0.05" value="${st.p2_scale[1]}" /></div>
          <div class="form-group"><label class="form-label">P2: Đúng 3 ý</label><input id="oc-tf3" class="form-control" type="number" step="0.05" value="${st.p2_scale[2]}" /></div>
          <div class="form-group"><label class="form-label">P2: Đúng 4 ý</label><input id="oc-tf4" class="form-control" type="number" step="0.05" value="${st.p2_scale[3]}" /></div>
        </div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">P3: Điểm/câu TLN</label><input id="oc-p3p" class="form-control" type="number" step="0.05" value="${st.p3_pts}" /></div>
          <div class="form-group"><label class="form-label">Link Google Drive đáp án Tự luận</label><input id="oc-drive" class="form-control" type="url" value="${NP.esc(s.essay_key_drive_url || '')}" /></div>
        </div>
        <div class="form-group">
          <label class="form-label">Chọn lớp học để xuất sổ điểm vnEdu:</label>
          <div class="class-pills" style="margin-bottom:0;">
            ${(NP.state.classes || []).map((c) => `
              <label class="class-pill ${selCls.has(c.id) ? 'active' : ''}" style="cursor:pointer;">
                <input type="checkbox" class="oc-cls-chk" value="${c.id}" ${selCls.has(c.id) ? 'checked' : ''} style="display:none;" />
                Lớp ${NP.esc(c.code)}
              </label>`).join('')}
          </div>
        </div>
        <label class="switch-row" style="margin-bottom:14px;"><span><strong>Quét Số báo danh</strong></span><input type="checkbox" id="oc-sbd" ${st.scan_sbd ? 'checked' : ''} /></label>
        <button class="btn btn-primary" id="oc-save">${NP.icon('check', 'ico-sm')} Lưu cấu hình kỳ chấm</button>
      </div></div>
    `;

    document.getElementById('btn-omr-nav-back').onclick = () => { OMR_UI.view = 'hub'; renderCurrentView(); };
    container.querySelectorAll('.oc-cls-chk').forEach((c) => { c.onchange = () => c.closest('label').classList.toggle('active', c.checked); });
    document.getElementById('oc-save').onclick = async () => {
      const payload = {
        id: s.id,
        title: document.getElementById('oc-title').value.trim() || s.title,
        subject: document.getElementById('oc-sub').value.trim() || s.subject,
        grade: Number(document.getElementById('oc-grade').value) || 12,
        target_class_ids: [...document.querySelectorAll('.oc-cls-chk:checked')].map((c) => c.value),
        essay_key_drive_url: document.getElementById('oc-drive').value.trim(),
        structure_config: {
          parts: ['I', 'II', 'III', 'IV'],
          p1_count: Number(document.getElementById('oc-p1c').value) || 0,
          p1_pts: Number(document.getElementById('oc-p1p').value) || 0.25,
          p2_count: Number(document.getElementById('oc-p2c').value) || 0,
          p2_scale: [
            Number(document.getElementById('oc-tf1').value) || 0.1,
            Number(document.getElementById('oc-tf2').value) || 0.25,
            Number(document.getElementById('oc-tf3').value) || 0.5,
            Number(document.getElementById('oc-tf4').value) || 1.0
          ],
          p3_count: Number(document.getElementById('oc-p3c').value) || 0,
          p3_pts: Number(document.getElementById('oc-p3p').value) || 0.5,
          p4_max: 3.0,
          scan_sbd: document.getElementById('oc-sbd').checked
        }
      };
      try {
        await NP.rpc('rpc_omr_save_session', { p_token: NP.state.session.token, p_payload: payload });
        Object.assign(s, payload);
        NP.toast('Đã lưu cấu hình kỳ chấm phiếu!', 'success');
        OMR_UI.view = 'hub';
        renderCurrentView();
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  NP.Modules.omr = { render };
})();
