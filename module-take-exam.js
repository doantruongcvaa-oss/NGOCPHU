// =====================================================================
// NGỌC PHÚ PHYSICS — v4.0: module-take-exam.js (BƯỚC 5.5 — Hoàn tất v4.0)
// - Lá chắn chống báo gian lận oan trên Android/iPhone khi bật bàn phím ảo
//   (không phạt exit_fullscreen / window_blur ảo lúc gõ Phần III & Phần IV)
// - Thêm cụm phím bấm nhanh [-], [,], [⌫] cho Phần III (khắc phục bàn phím
//   số iOS không có dấu âm) + cỡ chữ 16px chống tự phóng to màn hình
// - Đồng hồ ảo góc trên phải (hỗ trợ ẩn số giây giảm áp lực, tự hiện khi <5p)
// - 2 chế độ thi: Toàn đề (Gắn cờ & Lọc câu) | 1 câu/màn hình khóa tiến 1 chiều
// - Bảng Hằng số Vật lí + Xem lại bài làm, Lưu PDF sạch & Xuất Word (.docx)
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const isTouchDevice = () =>
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    'ontouchstart' in window ||
    (navigator.maxTouchPoints || 0) > 0;

  const ROOM = {
    serverOffsetMs: 0,
    lobbyTimer: null,
    examTimer: null,
    syncTimer: null,
    debounceTimer: null,
    attempt: null,
    exam: null,
    shortCode: '',
    examMode: 'full_paper',
    maxViolations: 0,
    questions: [],
    answers: {},
    flaggedQids: new Set(),
    lockedIdx: 0,
    paletteFilter: 'all',
    dirtyQids: new Set(),
    isSubmitting: false,
    hiddenAt: null,
    lastBlurAt: 0,
    hideTimerDigits: false,
    proctorCounts: { fs: 0, tab: 0, blur: 0, ai: 0 },
    kbShield: {
      typingActive: false,
      lastInputAt: 0,
      lastViewportAt: 0,
      baseHeight: window.visualViewport ? window.visualViewport.height : window.innerHeight,
      kbOpen: false
    },
    cleanupFns: []
  };

  function serverNowMs() {
    return Date.now() + ROOM.serverOffsetMs;
  }

  function syncServerClock(serverIso) {
    if (!serverIso) return;
    const t = new Date(serverIso).getTime();
    if (!isNaN(t)) ROOM.serverOffsetMs = t - Date.now();
  }

  function fmtCountdown(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function isInputEl(el) {
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
  }

  function isMobileKeyboardGraceActive() {
    if (!isTouchDevice()) return false;
    const now = Date.now();
    return (
      ROOM.kbShield.typingActive ||
      ROOM.kbShield.kbOpen ||
      isInputEl(document.activeElement) ||
      (now - ROOM.kbShield.lastInputAt) < 2800 ||
      (now - ROOM.kbShield.lastViewportAt) < 2800
    );
  }

  function injectTakeExamStyles() {
    if (document.getElementById('np-take-exam-v4-css')) return;
    const st = document.createElement('style');
    st.id = 'np-take-exam-v4-css';
    st.textContent = `
      .short-quick-keys { display:inline-flex; align-items:center; gap:5px; margin-top:7px; flex-wrap:wrap; }
      .short-qkey {
        min-width:36px; height:32px; padding:0 10px; border-radius:8px;
        border:1.5px solid var(--border-strong, #CBD5E1); background:var(--surface, #fff);
        color:var(--text-main, #18223A); font-weight:800; font-size:14px;
        cursor:pointer; display:inline-flex; align-items:center; justify-content:center;
        user-select:none; -webkit-user-select:none;
      }
      .short-qkey:active { transform:scale(0.94); background:var(--bg-soft-light); border-color:var(--primary); }
      .short-answer-input { font-size:16px !important; }
      .ft-eye-btn {
        border:none; background:transparent; color:inherit; padding:0 2px;
        display:inline-flex; align-items:center; cursor:pointer; opacity:0.75;
      }
      .ft-eye-btn:hover { opacity:1; }
    `;
    document.head.appendChild(st);
  }

  function renderHtml(md) {
    if (NP.renderContentHtml) return NP.renderContentHtml(md);
    let s = String(md || '').trim();
    if (!s) return '';
    const tokens = [];
    s = s.replace(/<(img\s+[^>]+|table[\s\S]*?<\/table|br\s*\/?)>/gi, (m) => {
      const idx = tokens.length;
      tokens.push(m);
      return `@@HTMLTOK_${idx}@@`;
    });
    s = NP.esc(s);
    s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" />');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\n/g, '<br/>');
    return s.replace(/@@HTMLTOK_(\d+)@@/g, (_, i) => tokens[Number(i)] || '');
  }

  function mcqCols(opts) {
    if (NP.detectMcqCols) return NP.detectMcqCols(opts);
    const texts = (opts || []).map((o) => String(o.text || ''));
    if (texts.some((t) => t.includes('<img') || t.length > 75)) return 'cols-1';
    if (texts.some((t) => t.length > 26)) return 'cols-2';
    return 'cols-4';
  }

  function orderedOptions(q) {
    const raw = Array.isArray(q.options) ? q.options : [];
    const order = Array.isArray(q.option_order) ? q.option_order : [];
    if (!order.length) return raw;
    const byId = {};
    raw.forEach((o) => { byId[String(o.id)] = o; });
    const res = [];
    order.forEach((id) => { if (byId[String(id)]) res.push(byId[String(id)]); });
    raw.forEach((o) => { if (!res.includes(o)) res.push(o); });
    return res;
  }

  function findCachedExamMeta(examId, shortCode) {
    const list = NP.state?.studentExams || [];
    return list.find((e) => (examId && e.id === examId) || (shortCode && String(e.short_code).toLowerCase() === String(shortCode).toLowerCase())) || null;
  }

  function clearRoomLifecycle() {
    if (ROOM.lobbyTimer) { clearInterval(ROOM.lobbyTimer); ROOM.lobbyTimer = null; }
    if (ROOM.examTimer) { clearInterval(ROOM.examTimer); ROOM.examTimer = null; }
    if (ROOM.syncTimer) { clearInterval(ROOM.syncTimer); ROOM.syncTimer = null; }
    if (ROOM.debounceTimer) { clearTimeout(ROOM.debounceTimer); ROOM.debounceTimer = null; }
    ROOM.cleanupFns.forEach((fn) => { try { fn(); } catch (e) {} });
    ROOM.cleanupFns = [];
    const pill = document.getElementById('floating-exam-timer');
    if (pill) pill.remove();
  }

  function exitFullscreenSafe() {
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (e) {}
  }

  function requestFullscreenSafe() {
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => {});
    } catch (e) {}
  }

  function draftKey(attemptId) { return `np_draft_${attemptId}`; }
  function stepKey(attemptId) { return `np_step_${attemptId}`; }

  function saveLocalDraft() {
    if (!ROOM.attempt) return;
    try { localStorage.setItem(draftKey(ROOM.attempt.id), JSON.stringify(ROOM.answers)); } catch (e) {}
  }

  function loadLocalDraft(attemptId) {
    try { const raw = localStorage.getItem(draftKey(attemptId)); return raw ? JSON.parse(raw) : {}; }
    catch (e) { return {}; }
  }

  function saveLockedStep(attemptId, idx) {
    try { localStorage.setItem(stepKey(attemptId), String(idx)); } catch (e) {}
  }

  function loadLockedStep(attemptId) {
    try { const v = parseInt(localStorage.getItem(stepKey(attemptId)) || '0', 10); return isNaN(v) ? 0 : Math.max(0, v); }
    catch (e) { return 0; }
  }

  function clearLocalDraft(attemptId) {
    try {
      localStorage.removeItem(draftKey(attemptId));
      localStorage.removeItem(stepKey(attemptId));
    } catch (e) {}
  }

  function getAnswerState(q) {
    const a = ROOM.answers[q.question_id];
    if (!a) return 'none';
    if (q.q_type === 'mcq') return a.selected ? 'full' : 'none';
    if (q.q_type === 'multi_select') return (Array.isArray(a.selected_list) && a.selected_list.length > 0) ? 'full' : 'none';
    if (q.q_type === 'true_false') {
      const choices = a.choices || {};
      const total = (q.options || []).length || 4;
      const done = Object.keys(choices).filter((k) => choices[k] === true || choices[k] === false).length;
      if (done === 0) return 'none';
      return done >= total ? 'full' : 'partial';
    }
    if (q.q_type === 'short_answer' || q.q_type === 'essay') {
      return String(a.text || '').trim().length > 0 ? 'full' : 'none';
    }
    return 'none';
  }

  function getTotalViolations() {
    return ROOM.proctorCounts.fs + ROOM.proctorCounts.tab + ROOM.proctorCounts.blur + ROOM.proctorCounts.ai;
  }

  async function backToStudentHome() {
    clearRoomLifecycle();
    exitFullscreenSafe();
    if (window.location.hash && window.location.hash.startsWith('#/thi/')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    await NP.reloadStudentExams();
    NP.renderStudentShell();
  }

  function openPhysicsConstantsModal() {
    const list = NP.PRESETS?.PHYSICS_CONSTANTS || [];
    NP.openModal({
      title: 'Bảng Hằng số Vật lí tra nhanh',
      icon: 'logo',
      bodyHtml: `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Đại lượng / Quy đổi</th><th>Giá trị chuẩn</th></tr></thead>
            <tbody>
              ${list.map((c) => `<tr><td><strong>${NP.esc(c.name)}</strong></td><td><span class="code-mono" style="color:var(--primary-deep);">${NP.esc(c.val)}</span></td></tr>`).join('')}
            </tbody>
          </table>
        </div>`,
      footerHtml: `<button class="btn btn-primary btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });
  }

  // ===================================================================
  // 1. PHÒNG CHỜ ĐỀ THI (TỐI ƯU ĐIỆN THOẠI DỌC / NGANG)
  // ===================================================================
  async function openLobby(code) {
    injectTakeExamStyles();
    clearRoomLifecycle();
    const app = document.getElementById('app');
    app.innerHTML = `<div class="initial-loader"><div class="spinner-ring"></div><p>Đang kết nối phòng thi mã <strong>${NP.esc(code)}</strong>...</p></div>`;

    try {
      const data = await NP.rpc('rpc_student_get_exam_lobby', {
        p_token: NP.state.session.token,
        p_code: String(code || '').trim()
      });
      syncServerClock(data.server_now);
      renderLobbyScreen(data, code);
    } catch (err) {
      NP.toast(err.message, 'error');
      await backToStudentHome();
    }
  }

  function renderLobbyScreen(data, code) {
    const app = document.getElementById('app');
    const u = NP.state.session.user;
    const ex = data.exam;
    const cached = findCachedExamMeta(ex.id, code);
    const examMode = ex.exam_mode || cached?.exam_mode || 'full_paper';
    const maxViol = Number(ex.max_violations_auto_submit ?? cached?.max_violations_auto_submit ?? 0);

    const att = data.latest_attempt;
    const ac = ex.anti_cheat_config || {};
    const dc = ex.display_config || {};
    const isInProgress = att && att.status === 'in_progress';
    const hasLeftAttempts = ex.max_attempts === 0 || (data.attempt_count < ex.max_attempts);
    const canStart = isInProgress || (data.time_state === 'open' && hasLeftAttempts);

    const statusBadge = data.time_state === 'upcoming'
      ? `<span class="badge badge-warm">${NP.icon('clock', 'ico-sm')} Chưa tới giờ mở</span>`
      : data.time_state === 'closed'
        ? `<span class="badge badge-gray">${NP.icon('lock', 'ico-sm')} Đã khóa đề</span>`
        : `<span class="badge badge-success">${NP.icon('check', 'ico-sm')} Đang mở thi</span>`;

    app.innerHTML = `
      <div class="app-layout">
        <header class="topbar no-print">
          <div class="topbar-left">
            <div class="topbar-logo">${NP.icon('logo')}</div>
            <div class="topbar-brand-text">
              <div class="topbar-title brand-wordmark">${NP.CONFIG.APP_NAME}</div>
              <div class="topbar-subtitle">Phòng chờ thi · ${NP.esc(ex.subject)} · Mã ${NP.esc(ex.short_code)}</div>
            </div>
          </div>
          <div class="topbar-right">
            <div class="user-pill">
              <div class="user-avatar">${NP.initials(u.full_name)}</div>
              <div class="user-meta"><strong>${NP.esc(u.full_name)}</strong><span>${NP.esc(u.class_code)}</span></div>
            </div>
          </div>
        </header>

        <main class="main-content" style="max-width:860px;">
          <div class="card" style="overflow:hidden;">
            <div class="card-header" style="background:var(--bg-soft-light); flex-direction:column; align-items:stretch; gap:10px;">
              <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; flex:1; min-width:180px;">
                  ${statusBadge}
                <span class="badge badge-teal">${NP.esc(ex.purpose || 'Kiểm tra')}</span>
                ${examMode === 'one_by_one_locked' ? `<span class="badge badge-warm">Chế độ 1 câu / màn hình (1 chiều)</span>` : ''}
                </div>
                <button class="btn btn-outline btn-sm" id="btn-lobby-back" style="flex-shrink:0; white-space:nowrap;">${NP.icon('arrowLeft', 'ico-sm')} Quay lại</button>
              </div>
              <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:flex-end; gap:10px;">
                <h1 style="font-size:20px; font-weight:900; line-height:1.3; min-width:0; flex:1;">${NP.esc(ex.title)}</h1>
                <div style="text-align:right; flex-shrink:0;">
                  <div style="font-size:11.5px; color:var(--text-sub);">Thời gian</div>
                  <div style="font-size:20px; font-weight:900; color:var(--primary-hover);">${ex.duration_minutes > 0 ? ex.duration_minutes + ' phút' : 'Tự do'}</div>
                </div>
              </div>
            </div>

            <div class="card-body">
              <div class="stats-grid v4-stats-3" style="margin-bottom:14px;">
                <div class="stat-card" style="padding:12px;"><div class="stat-ico teal">${NP.icon('fileText')}</div><div><div class="stat-num" style="font-size:18px;">${ex.question_count} câu</div><div class="stat-label">Tổng câu hỏi</div></div></div>
                <div class="stat-card" style="padding:12px;"><div class="stat-ico warm">${NP.icon('clock')}</div><div><div class="stat-num" style="font-size:14.5px;">${NP.fmtDateTime(ex.starts_at)}</div><div class="stat-label">Giờ mở đề</div></div></div>
                <div class="stat-card" style="padding:12px;"><div class="stat-ico danger">${NP.icon('lock')}</div><div><div class="stat-num" style="font-size:14.5px;">${NP.fmtDateTime(ex.ends_at)}</div><div class="stat-label">Giờ khóa đề</div></div></div>
              </div>

              ${dc.header_note ? `<div class="info-banner teal">${NP.icon('alert', 'ico-sm')}<div><strong>Ghi chú:</strong> ${NP.esc(dc.header_note)}</div></div>` : ''}

              ${examMode === 'one_by_one_locked' ? `
                <div class="info-banner warm">${NP.icon('lock', 'ico-sm')}<div><strong>Chế độ Từng câu 1 chiều:</strong> Mỗi màn hình chỉ hiện <strong>1 câu duy nhất</strong>. Em phải chọn đáp án và bấm <strong>Xác nhận &amp; Câu tiếp theo</strong> để lưu — sau khi qua câu mới sẽ <strong>không thể quay lại câu cũ</strong>.</div></div>
              ` : ''}

              ${ac.monitor_enabled ? `
                <div class="info-banner ${maxViol > 0 ? 'danger' : 'warm'}">
                  ${NP.icon('shield', 'ico-sm')}
                  <div>
                    <strong>Quy chế phòng thi:</strong> Ghi nhận thoát toàn màn hình, chuyển tab/ứng dụng hoặc mở DevTools.
                    ${maxViol > 0 ? ` <strong>Lưu ý đặc biệt: Vi phạm ${maxViol} lần hệ thống sẽ tự động chốt nộp bài và khóa lượt thi!</strong>` : ' Chỉ đăng nhập trên 1 thiết bị duy nhất.'}
                  </div>
                </div>
              ` : ''}

              ${data.time_state === 'upcoming' && ex.starts_at ? `
                <div class="timer-box" style="margin:16px 0;">
                  <div style="font-size:13px; font-weight:700; color:var(--text-sub); margin-bottom:4px;">Phòng thi sẽ tự động mở sau:</div>
                  <div class="timer-digits" id="lobby-countdown">--:--</div>
                </div>
              ` : ''}

              ${att && att.status !== 'in_progress' ? `
                <div class="card" style="background:var(--bg-main); margin-bottom:16px; box-shadow:none;">
                  <div class="card-body" style="padding:14px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px;">
                    <div>
                      <div style="font-size:12px; color:var(--text-sub);">Lần ${att.attempt_number} • Nộp lúc ${NP.fmtDateTime(att.submitted_at)}</div>
                      <div style="font-size:17px; font-weight:900; margin-top:2px;">
                        ${att.can_view_score && att.total_score !== null ? `Điểm: <span style="color:var(--primary-hover);">${att.total_score} / 10</span>` : 'Đã nộp bài — chờ công bố điểm.'}
                      </div>
                    </div>
                    ${att.can_view_answers ? `<button class="btn btn-soft btn-sm" id="btn-lobby-review">${NP.icon('eye', 'ico-sm')} Xem bài làm &amp; Lời giải</button>` : ''}
                  </div>
                </div>
              ` : ''}

              <div id="lobby-err" class="info-banner danger" style="display:none;"></div>

              ${canStart ? `
                ${ex.requires_password && !isInProgress ? `
                  <div class="form-group" style="max-width:340px;">
                    <label class="form-label" for="lobby-exam-pw">Mật khẩu đề thi *</label>
                    <input id="lobby-exam-pw" class="form-control" type="password" placeholder="Nhập mật khẩu đề thi" />
                  </div>
                ` : ''}
                <div style="display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin-top:8px;">
                  <button class="btn btn-primary" id="btn-start-exam" style="padding:12px 22px; font-size:15px;">
                    ${NP.icon('play', 'ico-sm')} ${isInProgress ? 'Làm tiếp bài đang dở' : 'Bắt đầu làm bài'}
                  </button>
                  <span style="font-size:12.5px; color:var(--text-muted);">Lượt thi: <strong>${data.attempt_count}/${ex.max_attempts || '∞'}</strong></span>
                </div>
              ` : `
                <div style="font-size:13.5px; color:var(--text-sub); font-weight:700;">
                  ${data.time_state === 'upcoming' ? 'Giữ nguyên màn hình này, đồng hồ về 00:00 nút Bắt đầu sẽ tự mở.' : !hasLeftAttempts ? `Em đã dùng hết ${ex.max_attempts} lượt thi cho đề này.` : 'Phòng thi đã đóng.'}
                </div>
              `}
            </div>
          </div>
        </main>
      </div>
    `;

    document.getElementById('btn-lobby-back').onclick = backToStudentHome;
    const revBtn = document.getElementById('btn-lobby-review');
    if (revBtn && att) revBtn.onclick = () => openAttemptReview(att.id, code);

    if (data.time_state === 'upcoming' && ex.starts_at) {
      const targetMs = new Date(ex.starts_at).getTime();
      const tick = () => {
        const left = targetMs - serverNowMs();
        const el = document.getElementById('lobby-countdown');
        if (el) el.textContent = fmtCountdown(left);
        if (left <= 0) { clearInterval(ROOM.lobbyTimer); ROOM.lobbyTimer = null; openLobby(code); }
      };
      tick();
      ROOM.lobbyTimer = setInterval(tick, 1000);
    }

    const startBtn = document.getElementById('btn-start-exam');
    if (startBtn) {
      startBtn.onclick = async () => {
        const errEl = document.getElementById('lobby-err');
        const pwInp = document.getElementById('lobby-exam-pw');
        errEl.style.display = 'none';
        startBtn.disabled = true;
        startBtn.innerHTML = `<span class="spinner-sm"></span> Đang phát đề...`;
        if (ac.require_fullscreen) requestFullscreenSafe();

        try {
          const res = await NP.rpc('rpc_student_start_exam', {
            p_token: NP.state.session.token,
            p_exam_id: ex.id,
            p_exam_password: pwInp ? pwInp.value.trim() : ''
          });
          enterExamRoom(res, code, examMode, maxViol);
        } catch (err) {
          exitFullscreenSafe();
          errEl.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>${NP.esc(err.message)}</div>`;
          errEl.style.display = 'flex';
          startBtn.disabled = false;
          startBtn.innerHTML = `${NP.icon('play', 'ico-sm')} ${isInProgress ? 'Làm tiếp bài đang dở' : 'Bắt đầu làm bài'}`;
        }
      };
    }
  }

  // ===================================================================
  // 2. PHÒNG THI THẾ HỆ MỚI (ĐỒNG HỒ ẢO + PHÍM NHANH [-][,] + 2 CHẾ ĐỘ)
  // ===================================================================
  function enterExamRoom(startData, shortCode, examMode, maxViol) {
    injectTakeExamStyles();
    clearRoomLifecycle();
    syncServerClock(startData.server_now);

    const cached = findCachedExamMeta(startData.exam.id, shortCode);
    ROOM.attempt = startData.attempt;
    ROOM.exam = startData.exam;
    ROOM.shortCode = shortCode;
    ROOM.examMode = startData.exam.exam_mode || examMode || cached?.exam_mode || 'full_paper';
    ROOM.maxViolations = Number(startData.exam.max_violations_auto_submit ?? maxViol ?? cached?.max_violations_auto_submit ?? 0);
    ROOM.questions = startData.questions || [];
    ROOM.isSubmitting = false;
    ROOM.hideTimerDigits = false;
    ROOM.dirtyQids = new Set();
    ROOM.flaggedQids = new Set();
    ROOM.paletteFilter = 'all';
    ROOM.kbShield = {
      typingActive: false,
      lastInputAt: 0,
      lastViewportAt: 0,
      baseHeight: window.visualViewport ? window.visualViewport.height : window.innerHeight,
      kbOpen: false
    };
    ROOM.proctorCounts = {
      fs: Number(startData.attempt.exit_fullscreen_count || 0),
      tab: Number(startData.attempt.tab_switch_count || 0),
      blur: Number(startData.attempt.blur_focus_count || 0),
      ai: Number(startData.attempt.devtools_ai_count || 0)
    };

    const serverAns = startData.saved_answers || {};
    const localAns = loadLocalDraft(ROOM.attempt.id);
    ROOM.answers = Object.assign({}, serverAns);
    Object.keys(localAns).forEach((qid) => {
      if (!ROOM.answers[qid] || JSON.stringify(ROOM.answers[qid]) === '{}') {
        ROOM.answers[qid] = localAns[qid];
        ROOM.dirtyQids.add(qid);
      }
    });

    if (ROOM.examMode === 'one_by_one_locked') {
      const savedStep = loadLockedStep(ROOM.attempt.id);
      let firstUnanswered = ROOM.questions.findIndex((q) => getAnswerState(q) !== 'full');
      if (firstUnanswered === -1) firstUnanswered = Math.max(0, ROOM.questions.length - 1);
      ROOM.lockedIdx = Math.min(ROOM.questions.length - 1, Math.max(savedStep, firstUnanswered));
    } else {
      ROOM.lockedIdx = 0;
    }

    mountFloatingTimerPill();
    renderExamRoomUI();
    bindExamTimers();
    bindProctoringEvents();
    if (ROOM.dirtyQids.size > 0) flushDirtyAnswers(false);
  }

  function mountFloatingTimerPill() {
    let pill = document.getElementById('floating-exam-timer');
    if (pill) pill.remove();
    pill = document.createElement('div');
    pill.id = 'floating-exam-timer';
    pill.className = 'floating-timer-pill no-print';
    pill.innerHTML = `
      <span id="ft-jump" style="display:inline-flex; align-items:center; gap:5px; cursor:pointer;" title="Bấm để xem bảng câu hỏi">
        ${NP.icon('clock', 'ico-sm')}<span id="ft-digits">--:--</span>
      </span>
      <button type="button" id="ft-eye" class="ft-eye-btn" title="Ẩn / Hiện số giây (tự bật lại khi còn dưới 5 phút)">${NP.icon('eyeOff', 'ico-sm')}</button>
      <span class="ft-sep">|</span>
      <span class="ft-prog" id="ft-prog">0/${ROOM.questions.length}</span>
    `;
    pill.querySelector('#ft-jump').onclick = () => {
      const nav = document.getElementById('exam-nav-aside');
      if (nav) nav.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    pill.querySelector('#ft-eye').onclick = (e) => {
      e.stopPropagation();
      ROOM.hideTimerDigits = !ROOM.hideTimerDigits;
      e.currentTarget.innerHTML = NP.icon(ROOM.hideTimerDigits ? 'eye' : 'eyeOff', 'ico-sm');
      const d = document.getElementById('ft-digits');
      if (d && ROOM.hideTimerDigits) d.textContent = 'Đang tính';
    };
    document.body.appendChild(pill);
  }

  function renderSingleQuestionBlock(q, idx, numShow, showFlagBtn) {
    const curAns = ROOM.answers[q.question_id] || {};
    const opts = orderedOptions(q);
    let bodyCtrl = '';

    if (q.q_type === 'mcq' || q.q_type === 'multi_select') {
      const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
      const selList = q.q_type === 'mcq'
        ? (curAns.selected ? [curAns.selected] : [])
        : (Array.isArray(curAns.selected_list) ? curAns.selected_list : []);
      bodyCtrl = `
        ${q.q_type === 'multi_select' ? `<div style="font-size:12px; color:var(--primary-hover); font-weight:700; margin-top:6px;">(Chọn nhiều đáp án đúng)</div>` : ''}
        <div class="mcq-grid ${mcqCols(opts)}">
          ${opts.map((o, oi) => `
            <button type="button" class="mcq-opt ${selList.includes(o.id) ? 'selected' : ''}" data-qidx="${idx}" data-qid="${q.question_id}" data-oid="${NP.esc(o.id)}" data-qtype="${q.q_type}">
              <span class="mcq-opt-label">${letters[oi] || o.id}.</span>
              <div class="q-content" style="flex:1;">${renderHtml(o.text)}</div>
            </button>`).join('')}
        </div>`;
    } else if (q.q_type === 'true_false') {
      const subLetters = ['a', 'b', 'c', 'd', 'e', 'f'];
      const choices = curAns.choices || {};
      bodyCtrl = `<div class="tf-list">${opts.map((o, oi) => {
        const key = String(o.id).toLowerCase();
        const val = choices[key];
        return `<div class="tf-row">
          <div class="tf-text-wrap"><span class="tf-opt-label">${subLetters[oi] || key})</span><div class="q-content" style="flex:1;">${renderHtml(o.text)}</div></div>
          <div class="tf-btn-group">
            <button type="button" class="tf-btn ${val === true ? 'active-true' : ''}" data-tf-qid="${q.question_id}" data-tf-oid="${NP.esc(key)}" data-tf-val="true">Đúng</button>
            <button type="button" class="tf-btn ${val === false ? 'active-false' : ''}" data-tf-qid="${q.question_id}" data-tf-oid="${NP.esc(key)}" data-tf-val="false">Sai</button>
          </div>
        </div>`;
      }).join('')}</div>`;
    } else if (q.q_type === 'short_answer') {
      const curText = String(curAns.text || '').slice(0, 4);
      const chars = curText.split('');
      bodyCtrl = `<div class="short-answer-wrap">
        <div>
          <label style="font-size:12px; font-weight:700; color:var(--text-sub); display:block; margin-bottom:5px;">Nhập đáp số (≤4 ký tự, nhận dấu <code>-</code> và <code>,</code> hoặc <code>.</code>):</label>
          <input type="text" maxlength="4" inputmode="text" class="short-answer-input" data-short-qid="${q.question_id}" value="${NP.esc(curText)}" placeholder="____" autocomplete="off" autocorrect="off" spellcheck="false" />
          <div class="short-quick-keys">
            <button type="button" class="short-qkey" data-sq-qid="${q.question_id}" data-sq-ch="-" title="Chèn dấu âm (-)">−</button>
            <button type="button" class="short-qkey" data-sq-qid="${q.question_id}" data-sq-ch="," title="Chèn dấu phẩy thập phân (,)">,</button>
            <button type="button" class="short-qkey" data-sq-qid="${q.question_id}" data-sq-ch="BS" title="Xóa 1 ký tự">⌫</button>
          </div>
        </div>
        <div class="short-answer-boxes" id="short-boxes-${q.question_id}">
          ${[0, 1, 2, 3].map((ci) => `<div class="short-char-box ${chars[ci] ? 'filled' : ''}">${NP.esc(chars[ci] || '')}</div>`).join('')}
        </div>
      </div>`;
    } else {
      bodyCtrl = `<div style="margin-top:10px;"><textarea class="form-control" rows="4" data-essay-qid="${q.question_id}" placeholder="Nhập câu trả lời tự luận của em tại đây...">${NP.esc(curAns.text || '')}</textarea></div>`;
    }

    const isFlagged = ROOM.flaggedQids.has(q.question_id);
    return `
      <div class="q-block" id="qcard-${q.question_id}">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:6px;">
          <span class="q-num-label" style="font-size:15.5px;">Câu ${numShow}.</span>
          ${showFlagBtn ? `
            <button type="button" class="btn-icon ${isFlagged ? 'danger' : ''}" style="width:30px; height:30px;" data-flag-qid="${q.question_id}" title="Đánh dấu câu cần xem lại">
              ${NP.icon('flag', 'ico-sm')}
            </button>
          ` : ''}
        </div>
        <div class="q-stem q-content">${renderHtml(q.content_md)}</div>
        ${bodyCtrl}
      </div>`;
  }

  function renderExamRoomUI() {
    const app = document.getElementById('app');
    const u = NP.state.session.user;
    const ex = ROOM.exam;
    const ac = ex.anti_cheat_config || {};
    const dc = ex.display_config || {};
    const isOneByOne = ROOM.examMode === 'one_by_one_locked';

    const secSeq = { 1: 0, 2: 0, 3: 0, 4: 0 };
    const metaList = ROOM.questions.map((q, idx) => {
      secSeq[q.section_number] = (secSeq[q.section_number] || 0) + 1;
      const numShow = dc.reset_numbering_per_section !== false ? secSeq[q.section_number] : (idx + 1);
      return { q, idx, numShow };
    });

    let mainPaperHtml = '';
    if (isOneByOne) {
      const cur = metaList[ROOM.lockedIdx] || metaList[0];
      const isLast = ROOM.lockedIdx >= ROOM.questions.length - 1;
      const pct = Math.round(((ROOM.lockedIdx + 1) / Math.max(1, ROOM.questions.length)) * 100);
      mainPaperHtml = `
        <div class="exam-paper" id="exam-room-paper" style="max-width:860px; margin:0 auto;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
            <span class="badge badge-teal">${NP.esc(cur.q.section_title || `PHẦN ${cur.q.section_number}`)}</span>
            <span class="badge badge-warm">Câu ${ROOM.lockedIdx + 1} / ${ROOM.questions.length} • Chế độ khóa tiến 1 chiều</span>
          </div>
          <div style="height:8px; border-radius:999px; background:#EEF5F8; overflow:hidden; margin-bottom:16px;">
            <div style="height:100%; width:${pct}%; background:linear-gradient(90deg, #07A4B5, #058391); transition:width 0.25s;"></div>
          </div>
          ${renderSingleQuestionBlock(cur.q, cur.idx, cur.numShow, false)}
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-top:16px; flex-wrap:wrap;">
            <span style="font-size:12.5px; color:var(--text-sub);">Chọn xong bấm xác nhận để lưu — không thể quay lại câu trước.</span>
            <button type="button" class="btn btn-primary" id="btn-next-locked-q" style="padding:11px 22px;">
              ${isLast ? `${NP.icon('check', 'ico-sm')} Xác nhận &amp; Nộp bài` : `Xác nhận &amp; Câu tiếp theo ${NP.icon('arrowRight', 'ico-sm')}`}
            </button>
          </div>
        </div>`;
    } else {
      let lastSec = null;
      const allBlocks = metaList.map((m) => {
        let secBanner = '';
        if (m.q.section_number !== lastSec) {
          lastSec = m.q.section_number;
          secBanner = `<div class="exam-section-title">${NP.esc(m.q.section_title || `PHẦN ${m.q.section_number}`)}</div>`;
        }
        return secBanner + renderSingleQuestionBlock(m.q, m.idx, m.numShow, true);
      }).join('');

      mainPaperHtml = `
        <div class="exam-room-grid">
          <div class="exam-paper" id="exam-room-paper">
            <div class="exam-header-box">
              <div>
                <div style="font-size:12px; font-weight:800; color:var(--primary-hover);">${NP.CONFIG.APP_NAME}</div>
                <div style="font-size:12px; color:var(--text-sub);">${NP.CONFIG.SCHOOL_NAME}</div>
              </div>
              <div style="text-align:right;">
                <div style="font-size:15px; font-weight:900; text-transform:uppercase;">${NP.esc(ex.title)}</div>
                <div style="font-size:12px; color:var(--text-sub);">${NP.esc(ex.subject)} • Khối ${ex.grade} • ${ex.duration_minutes > 0 ? ex.duration_minutes + ' phút' : 'Tự do'}</div>
              </div>
            </div>
            ${dc.header_note ? `<div class="info-banner teal" style="margin-bottom:14px;">${NP.icon('alert', 'ico-sm')}<div>${NP.esc(dc.header_note)}</div></div>` : ''}
            ${allBlocks}
          </div>

          <aside class="exam-nav-panel" id="exam-nav-aside">
            <div class="timer-box" id="exam-timer-box">
              <div style="font-size:12px; font-weight:700; color:var(--text-sub); margin-bottom:2px;">${ROOM.attempt.expires_at ? 'Thời gian còn lại' : 'Thời gian đã làm'}</div>
              <div class="timer-digits" id="exam-timer-digits">--:--</div>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; font-size:13px; margin-bottom:8px;">
              <strong>Bảng câu hỏi</strong>
              <span id="exam-progress-txt" style="font-weight:800; color:var(--primary-hover);">0/${ROOM.questions.length}</span>
            </div>
            <div style="display:flex; gap:4px; margin-bottom:8px; flex-wrap:wrap;">
              <button type="button" class="btn btn-sm ${ROOM.paletteFilter === 'all' ? 'btn-soft' : 'btn-outline'}" data-pfilt="all" style="padding:4px 8px; font-size:11.5px;">Tất cả</button>
              <button type="button" class="btn btn-sm ${ROOM.paletteFilter === 'unanswered' ? 'btn-soft' : 'btn-outline'}" data-pfilt="unanswered" style="padding:4px 8px; font-size:11.5px;">Chưa làm</button>
              <button type="button" class="btn btn-sm ${ROOM.paletteFilter === 'flagged' ? 'btn-soft' : 'btn-outline'}" data-pfilt="flagged" style="padding:4px 8px; font-size:11.5px;">Gắn cờ</button>
            </div>
            <div class="q-palette" id="exam-q-palette">
              ${metaList.map((m, i) => `<button type="button" class="q-dot" data-jump-qid="${m.q.question_id}" title="Phần ${m.q.section_number} - Câu ${m.numShow}">${i + 1}</button>`).join('')}
            </div>
            <div style="display:flex; gap:9px; font-size:11.5px; color:var(--text-muted); margin-top:10px; flex-wrap:wrap;">
              <span><strong style="color:var(--primary);">■</strong> Đã làm</span>
              <span><strong style="color:#D97706;">■</strong> Dở Đ/S</span>
              <span><strong style="color:var(--danger);">●</strong> Gắn cờ</span>
            </div>
            ${ac.monitor_enabled ? `<div id="proctor-mini-box" style="margin-top:12px; padding:9px 11px; border-radius:10px; background:var(--bg-main); border:1px solid var(--border); font-size:12px; color:var(--text-sub);"></div>` : ''}
            <button type="button" class="btn btn-primary btn-block" id="btn-side-submit" style="margin-top:14px; padding:11px;">${NP.icon('check', 'ico-sm')} Nộp bài thi</button>
          </aside>
        </div>`;
    }

    const wmText = `${u.full_name} • ${u.class_code} • ${u.vnedu_code}`;
    const watermarkHtml = ac.watermark !== false
      ? `<div class="watermark-overlay no-print" aria-hidden="true">${Array(12).fill(`<span>${NP.esc(wmText)}</span>`).join('')}</div>`
      : '';

    app.innerHTML = `
      ${watermarkHtml}
      <div class="app-layout" id="exam-room-root">
        <header class="topbar no-print">
          <div class="topbar-left">
            <div class="topbar-logo">${NP.icon('logo')}</div>
            <div class="topbar-brand-text">
              <div class="topbar-title">${NP.esc(ex.title)}</div>
              <div class="topbar-subtitle">${NP.esc(u.full_name)} • ${NP.esc(u.class_code)}</div>
            </div>
          </div>
          <div class="topbar-right">
            <span id="save-sync-pill" class="badge badge-success" title="Trạng thái lưu bài lên máy chủ">${NP.icon('cloudCheck', 'ico-sm')}<span class="hide-on-mobile">Đã lưu</span></span>
            ${dc.show_physics_constants !== false ? `<button type="button" class="btn-icon" id="btn-phys-const" title="Bảng Hằng số Vật lí tra nhanh">${NP.icon('logo', 'ico-sm')}</button>` : ''}
            ${ac.require_fullscreen ? `<button type="button" class="btn btn-soft btn-sm" id="btn-re-fullscreen" style="display:none;">Toàn MH</button>` : ''}
            <button type="button" class="btn btn-primary btn-sm" id="btn-top-submit">${NP.icon('check', 'ico-sm')} Nộp bài</button>
          </div>
        </header>
        <main class="main-content" style="padding-top:26px;">${mainPaperHtml}</main>
      </div>`;

    NP.renderMath(document.getElementById('exam-room-paper'));
    refreshPaletteAndProctorUI();
    bindExamAnswerControls();
  }

  function refreshPaletteAndProctorUI() {
    let fullCount = 0;
    ROOM.questions.forEach((q) => {
      const st = getAnswerState(q);
      if (st === 'full') fullCount++;
      const dot = document.querySelector(`[data-jump-qid="${q.question_id}"]`);
      if (dot) {
        dot.classList.remove('answered', 'partial', 'flagged');
        if (st === 'full') dot.classList.add('answered');
        else if (st === 'partial') dot.classList.add('partial');
        const isFlg = ROOM.flaggedQids.has(q.question_id);
        if (isFlg) dot.classList.add('flagged');
        let show = true;
        if (ROOM.paletteFilter === 'unanswered' && st === 'full') show = false;
        if (ROOM.paletteFilter === 'flagged' && !isFlg) show = false;
        dot.style.display = show ? 'flex' : 'none';
      }
    });

    const prog = document.getElementById('exam-progress-txt');
    if (prog) prog.textContent = `${fullCount}/${ROOM.questions.length} câu`;
    const ftProg = document.getElementById('ft-prog');
    if (ftProg) ftProg.textContent = `${fullCount}/${ROOM.questions.length}`;

    const pBox = document.getElementById('proctor-mini-box');
    if (pBox) {
      const totalWarn = getTotalViolations();
      const lim = ROOM.maxViolations > 0 ? ` / Tối đa ${ROOM.maxViolations}` : '';
      pBox.innerHTML = totalWarn === 0
        ? `<div style="color:var(--success); font-weight:700;">Giám sát: Tốt (0 cảnh báo${lim})</div>`
        : `<div style="color:var(--danger); font-weight:800;">Cảnh báo: ${totalWarn}${lim}</div><div style="margin-top:2px; font-size:11.5px;">FS: ${ROOM.proctorCounts.fs} • Tab: ${ROOM.proctorCounts.tab} • Focus: ${ROOM.proctorCounts.blur}</div>`;
    }
  }

  function setSyncBadge(mode) {
    const el = document.getElementById('save-sync-pill');
    if (!el) return;
    if (mode === 'saved') {
      el.className = 'badge badge-success';
      el.innerHTML = `${NP.icon('cloudCheck', 'ico-sm')}<span class="hide-on-mobile">Đã lưu</span>`;
    } else if (mode === 'pending') {
      el.className = 'badge badge-warm';
      el.innerHTML = `${NP.icon('clock', 'ico-sm')}<span class="hide-on-mobile">Đang lưu</span>`;
    } else {
      el.className = 'badge badge-danger';
      el.innerHTML = `${NP.icon('alert', 'ico-sm')}<span class="hide-on-mobile">Tạm lưu</span>`;
    }
  }

  function markAnswerChanged(qid) {
    ROOM.dirtyQids.add(qid);
    saveLocalDraft();
    refreshPaletteAndProctorUI();
    setSyncBadge('pending');
    if (ROOM.debounceTimer) clearTimeout(ROOM.debounceTimer);
    ROOM.debounceTimer = setTimeout(() => flushDirtyAnswers(false), 1800);
  }

  async function flushDirtyAnswers(forceAll) {
    if (!ROOM.attempt || ROOM.isSubmitting) return;
    const qids = forceAll ? Object.keys(ROOM.answers) : [...ROOM.dirtyQids];
    if (!qids.length) return;
    try {
      const res = await NP.rpc('rpc_student_save_answers', {
        p_token: NP.state.session.token,
        p_attempt_id: ROOM.attempt.id,
        p_session_token: ROOM.attempt.session_token,
        p_answers: qids.map((qid) => ({ question_id: qid, student_answer: ROOM.answers[qid] || {} }))
      });
      syncServerClock(res.server_now);
      if (res.expires_at) ROOM.attempt.expires_at = res.expires_at;
      qids.forEach((id) => ROOM.dirtyQids.delete(id));
      setSyncBadge('saved');
    } catch (err) {
      const msg = String(err.message || '');
      if (msg.includes('SESSION_CONFLICT')) handleSessionConflict();
      else if (msg.includes('TIME_EXPIRED')) submitExamNow(true, 'time');
      else setSyncBadge('offline');
    }
  }

  function handleSessionConflict() {
    clearRoomLifecycle();
    exitFullscreenSafe();
    NP.openModal({
      title: 'Phát hiện đăng nhập trên thiết bị khác', icon: 'alert',
      bodyHtml: `<div class="info-banner danger">${NP.icon('lock')}<div>Tài khoản vừa được mở trên một thiết bị khác. Phiên làm bài tại đây đã tạm khóa.</div></div>`,
      footerHtml: `<button class="btn btn-primary" id="btn-conflict-exit">Về trang chủ</button>`
    });
    const btn = document.getElementById('btn-conflict-exit');
    if (btn) btn.onclick = () => { NP.closeModal(); backToStudentHome(); };
  }

  function syncShortInputValue(inp, rawVal) {
    const clean = String(rawVal || '').replace(/[^0-9,.\-]/g, '').slice(0, 4);
    if (inp.value !== clean) inp.value = clean;
    const qid = inp.dataset.shortQid;
    ROOM.answers[qid] = { text: clean };
    const bw = document.getElementById(`short-boxes-${qid}`);
    if (bw) {
      const chars = clean.split('');
      bw.innerHTML = [0, 1, 2, 3].map((ci) => `<div class="short-char-box ${chars[ci] ? 'filled' : ''}">${NP.esc(chars[ci] || '')}</div>`).join('');
    }
    markAnswerChanged(qid);
  }

  function bindExamAnswerControls() {
    const paper = document.getElementById('exam-room-paper');
    if (!paper) return;

    paper.querySelectorAll('.mcq-opt').forEach((btn) => {
      btn.onclick = () => {
        const qid = btn.dataset.qid, oid = btn.dataset.oid, qtype = btn.dataset.qtype;
        if (qtype === 'mcq') {
          ROOM.answers[qid] = { selected: oid };
          paper.querySelectorAll(`.mcq-opt[data-qid="${qid}"]`).forEach((b) => b.classList.toggle('selected', b.dataset.oid === oid));
        } else {
          const cur = new Set((ROOM.answers[qid]?.selected_list) || []);
          if (cur.has(oid)) cur.delete(oid); else cur.add(oid);
          ROOM.answers[qid] = { selected_list: [...cur] };
          btn.classList.toggle('selected', cur.has(oid));
        }
        markAnswerChanged(qid);
      };
    });

    paper.querySelectorAll('[data-tf-qid]').forEach((btn) => {
      btn.onclick = () => {
        const qid = btn.dataset.tfQid, oid = btn.dataset.tfOid, val = btn.dataset.tfVal === 'true';
        const prev = Object.assign({}, ROOM.answers[qid]?.choices || {});
        prev[oid] = val;
        ROOM.answers[qid] = { choices: prev };
        const grp = btn.closest('.tf-btn-group');
        grp.querySelectorAll('.tf-btn').forEach((b) => b.classList.remove('active-true', 'active-false'));
        btn.classList.add(val ? 'active-true' : 'active-false');
        markAnswerChanged(qid);
      };
    });

    paper.querySelectorAll('[data-short-qid]').forEach((inp) => {
      inp.oninput = () => syncShortInputValue(inp, inp.value);
    });

    // Cụm phím bấm nhanh [-], [,], [⌫] cho Phần III (tiện tuyệt đối trên iPhone/iPad)
    paper.querySelectorAll('[data-sq-qid]').forEach((btn) => {
      btn.onclick = (e) => {
        e.preventDefault();
        const qid = btn.dataset.sqQid, ch = btn.dataset.sqCh;
        const inp = paper.querySelector(`[data-short-qid="${qid}"]`);
        if (!inp) return;
        ROOM.kbShield.lastInputAt = Date.now();
        let val = String(inp.value || '');
        if (ch === 'BS') val = val.slice(0, -1);
        else if (ch === '-') val = val.startsWith('-') ? val.slice(1) : ('-' + val).slice(0, 4);
        else if (ch === ',') { if (!val.includes(',') && !val.includes('.') && val.length < 4) val += ','; }
        syncShortInputValue(inp, val);
        inp.focus();
      };
    });

    paper.querySelectorAll('[data-essay-qid]').forEach((ta) => {
      ta.oninput = () => { ROOM.answers[ta.dataset.essayQid] = { text: ta.value }; markAnswerChanged(ta.dataset.essayQid); };
    });

    paper.querySelectorAll('[data-flag-qid]').forEach((btn) => {
      btn.onclick = () => {
        const qid = btn.dataset.flagQid;
        if (ROOM.flaggedQids.has(qid)) ROOM.flaggedQids.delete(qid); else ROOM.flaggedQids.add(qid);
        btn.classList.toggle('danger', ROOM.flaggedQids.has(qid));
        refreshPaletteAndProctorUI();
      };
    });

    const nextLockedBtn = document.getElementById('btn-next-locked-q');
    if (nextLockedBtn) {
      nextLockedBtn.onclick = async () => {
        const curQ = ROOM.questions[ROOM.lockedIdx];
        if (!curQ) return;
        const st = getAnswerState(curQ);
        if (st !== 'full') {
          return NP.toast(curQ.q_type === 'true_false' ? 'Em cần chọn đủ cả 4 ý Đúng/Sai trước khi chuyển câu!' : 'Em cần chọn/nhập đáp án cho câu này trước khi chuyển sang câu tiếp theo!', 'warn');
        }
        nextLockedBtn.disabled = true;
        await flushDirtyAnswers(false);
        if (ROOM.lockedIdx >= ROOM.questions.length - 1) {
          openConfirmSubmitModal();
          nextLockedBtn.disabled = false;
        } else {
          ROOM.lockedIdx++;
          saveLockedStep(ROOM.attempt.id, ROOM.lockedIdx);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          renderExamRoomUI();
        }
      };
    }

    document.querySelectorAll('[data-pfilt]').forEach((b) => {
      b.onclick = () => {
        ROOM.paletteFilter = b.dataset.pfilt;
        document.querySelectorAll('[data-pfilt]').forEach((x) => {
          x.classList.toggle('btn-soft', x.dataset.pfilt === ROOM.paletteFilter);
          x.classList.toggle('btn-outline', x.dataset.pfilt !== ROOM.paletteFilter);
        });
        refreshPaletteAndProctorUI();
      };
    });

    document.querySelectorAll('[data-jump-qid]').forEach((btn) => {
      btn.onclick = () => {
        const target = document.getElementById(`qcard-${btn.dataset.jumpQid}`);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
    });

    const constBtn = document.getElementById('btn-phys-const');
    if (constBtn) constBtn.onclick = openPhysicsConstantsModal;

    const reFsBtn = document.getElementById('btn-re-fullscreen');
    if (reFsBtn) reFsBtn.onclick = requestFullscreenSafe;

    const topSub = document.getElementById('btn-top-submit');
    if (topSub) topSub.onclick = openConfirmSubmitModal;
    const sideSub = document.getElementById('btn-side-submit');
    if (sideSub) sideSub.onclick = openConfirmSubmitModal;
  }

  function bindExamTimers() {
    const startedMs = new Date(ROOM.attempt.started_at).getTime();
    const tick = () => {
      const digits = document.getElementById('exam-timer-digits');
      const box = document.getElementById('exam-timer-box');
      const ftDigits = document.getElementById('ft-digits');
      const ftPill = document.getElementById('floating-exam-timer');

      if (ROOM.attempt.expires_at) {
        const left = new Date(ROOM.attempt.expires_at).getTime() - serverNowMs();
        const txt = fmtCountdown(left);
        // Tự động hiện lại số giây khi còn dưới 5 phút cuối
        if (left <= 5 * 60 * 1000 && ROOM.hideTimerDigits) {
          ROOM.hideTimerDigits = false;
          const eye = document.getElementById('ft-eye');
          if (eye) eye.innerHTML = NP.icon('eyeOff', 'ico-sm');
        }
        if (digits) digits.textContent = txt;
        if (ftDigits) ftDigits.textContent = ROOM.hideTimerDigits ? 'Đang tính' : txt;
        if (box) box.classList.toggle('urgent', left <= 5 * 60 * 1000);
        if (ftPill) {
          ftPill.classList.remove('warn', 'urgent');
          if (left <= 60 * 1000) ftPill.classList.add('urgent');
          else if (left <= 5 * 60 * 1000) ftPill.classList.add('warn');
        }
        if (left <= 0 && !ROOM.isSubmitting) {
          NP.toast('Đã hết giờ làm bài! Hệ thống đang tự động thu bài...', 'warn');
          submitExamNow(true, 'time');
        }
      } else {
        const txt = fmtCountdown(serverNowMs() - startedMs);
        if (digits) digits.textContent = txt;
        if (ftDigits) ftDigits.textContent = ROOM.hideTimerDigits ? 'Đang tính' : txt;
      }
    };
    tick();
    ROOM.examTimer = setInterval(tick, 1000);
    ROOM.syncTimer = setInterval(() => { if (ROOM.dirtyQids.size > 0) flushDirtyAnswers(false); }, 20000);
  }

  // ===================================================================
  // 3. GIÁM SÁT 4 CHỈ SỐ + LÁ CHẮN CHỐNG BÁO OAN BÀN PHÍM ẢO MOBILE
  // ===================================================================
  function logProctorEvent(eventType, durationMs = 0, meta = {}) {
    if (!ROOM.attempt || ROOM.isSubmitting) return;
    if (eventType === 'exit_fullscreen') ROOM.proctorCounts.fs++;
    else if (eventType === 'tab_hidden') ROOM.proctorCounts.tab++;
    else if (eventType === 'window_blur') ROOM.proctorCounts.blur++;
    else if (eventType === 'devtools_ai') ROOM.proctorCounts.ai++;
    refreshPaletteAndProctorUI();

    NP.rpc('rpc_student_log_proctoring', {
      p_token: NP.state.session.token,
      p_attempt_id: ROOM.attempt.id,
      p_session_token: ROOM.attempt.session_token,
      p_event_type: eventType,
      p_duration_ms: Math.round(durationMs),
      p_question_index: ROOM.examMode === 'one_by_one_locked' ? (ROOM.lockedIdx + 1) : null,
      p_metadata: meta
    }).catch(() => {});

    if (ROOM.maxViolations > 0 && getTotalViolations() >= ROOM.maxViolations) {
      NP.toast(`Đã chạm ngưỡng vi phạm (${ROOM.maxViolations} lần)! Hệ thống tự động thu bài ngay lập tức.`, 'error');
      submitExamNow(true, 'violation');
    }
  }

  function bindProctoringEvents() {
    const ac = ROOM.exam.anti_cheat_config || {};
    if (!ac.monitor_enabled) return;

    const onFocusIn = (e) => {
      if (isInputEl(e.target)) {
        ROOM.kbShield.typingActive = true;
        ROOM.kbShield.lastInputAt = Date.now();
      }
    };
    const onFocusOut = (e) => {
      if (isInputEl(e.target)) {
        ROOM.kbShield.lastInputAt = Date.now();
        setTimeout(() => { if (!isInputEl(document.activeElement)) ROOM.kbShield.typingActive = false; }, 900);
      }
    };
    const onVpResize = () => {
      if (!window.visualViewport) return;
      const curH = window.visualViewport.height;
      if (curH > ROOM.kbShield.baseHeight) ROOM.kbShield.baseHeight = curH;
      ROOM.kbShield.kbOpen = (ROOM.kbShield.baseHeight - curH) > 100;
      ROOM.kbShield.lastViewportAt = Date.now();
    };

    const onFsChange = () => {
      const reFsBtn = document.getElementById('btn-re-fullscreen');
      if (!document.fullscreenElement) {
        if (reFsBtn) reFsBtn.style.display = 'inline-flex';
        if (ac.require_fullscreen) {
          // Bỏ qua nếu Android/iOS tự thoát toàn màn hình do bàn phím ảo bật lên khi gõ đáp án!
          if (isMobileKeyboardGraceActive() && !document.hidden) return;
          NP.toast('Cảnh báo: Em vừa thoát chế độ toàn màn hình!', 'warn');
          logProctorEvent('exit_fullscreen', 0, {});
        }
      } else if (reFsBtn) {
        reFsBtn.style.display = 'none';
      }
    };

    const onVisChange = () => {
      if (document.hidden) {
        ROOM.hiddenAt = Date.now();
        if (ROOM.maxViolations === 1) logProctorEvent('tab_hidden', 1000, { instant: true });
      } else if (ROOM.hiddenAt) {
        const dur = Date.now() - ROOM.hiddenAt;
        ROOM.hiddenAt = null;
        if (ROOM.maxViolations !== 1) {
          NP.toast(`Cảnh báo: Em vừa rời trang thi trong ${Math.max(1, Math.round(dur / 1000))} giây!`, 'error');
          logProctorEvent('tab_hidden', dur, {});
        }
      }
    };

    const onBlur = () => {
      setTimeout(() => {
        if (document.hidden) return;
        if (isMobileKeyboardGraceActive()) return;
        const now = Date.now();
        if (now - ROOM.lastBlurAt < 2500) return;
        ROOM.lastBlurAt = now;
        logProctorEvent('window_blur', 0, {});
      }, 160);
    };

    const onKeyDown = (e) => {
      const k = (e.key || '').toUpperCase();
      const bad = k === 'F12' || k === 'PRINTSCREEN' || ((e.ctrlKey || e.metaKey) && e.shiftKey && ['I', 'J', 'C'].includes(k)) || ((e.ctrlKey || e.metaKey) && k === 'U');
      if (bad) {
        e.preventDefault();
        NP.toast('Cảnh báo: Không được mở công cụ trình duyệt khi đang thi!', 'error');
        logProctorEvent('devtools_ai', 0, { key: k });
      }
    };

    const onContext = (e) => { if (!isInputEl(e.target)) e.preventDefault(); };
    const onCopy = (e) => { if (!isInputEl(e.target)) { e.preventDefault(); NP.toast('Không được sao chép đề thi.', 'warn'); } };
    const onOnline = () => { NP.toast('Đã có mạng lại — đang đồng bộ bài...', 'success'); flushDirtyAnswers(true); };

    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onVpResize);
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('blur', onBlur);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('contextmenu', onContext);
    document.addEventListener('copy', onCopy);
    window.addEventListener('online', onOnline);

    ROOM.cleanupFns.push(() => {
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      if (window.visualViewport) window.visualViewport.removeEventListener('resize', onVpResize);
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('contextmenu', onContext);
      document.removeEventListener('copy', onCopy);
      window.removeEventListener('online', onOnline);
    });
  }

  // ===================================================================
  // 4. NỘP BÀI, XEM LẠI ĐÁP ÁN CHI TIẾT & XUẤT PDF SẠCH / WORD
  // ===================================================================
  function openConfirmSubmitModal() {
    let full = 0, partial = 0;
    ROOM.questions.forEach((q) => {
      const st = getAnswerState(q);
      if (st === 'full') full++;
      else if (st === 'partial') partial++;
    });
    const unans = ROOM.questions.length - full;

    NP.openModal({
      title: 'Xác nhận nộp bài kiểm tra', icon: 'check',
      bodyHtml: `
        <div class="info-banner ${unans > 0 ? 'warm' : 'success'}">
          ${NP.icon(unans > 0 ? 'alert' : 'check', 'ico-sm')}
          <div>Em đã hoàn thành <strong>${full}/${ROOM.questions.length} câu</strong>${partial > 0 ? ` (${partial} câu Đúng/Sai mới làm một phần)` : ''}.${unans > 0 ? ` Còn <strong>${unans} câu</strong> chưa hoàn tất.` : ' Đã hoàn thành tất cả các câu!'}</div>
        </div>
        <p style="font-size:13.5px; color:var(--text-sub);">Bấm <strong>Xác nhận nộp bài</strong> để chốt đáp án và chấm điểm trên máy chủ.</p>`,
      footerHtml: `<button class="btn btn-outline" onclick="window.NP.closeModal()">Làm tiếp</button><button class="btn btn-primary" id="btn-confirm-submit-go">${NP.icon('check', 'ico-sm')} Xác nhận nộp bài</button>`
    });
    document.getElementById('btn-confirm-submit-go').onclick = () => { NP.closeModal(); submitExamNow(false, 'manual'); };
  }

  async function submitExamNow(isAuto, reason = 'manual') {
    if (ROOM.isSubmitting || !ROOM.attempt) return;
    ROOM.isSubmitting = true;
    const attemptId = ROOM.attempt.id, sessionTok = ROOM.attempt.session_token, shortCode = ROOM.shortCode;
    const finalPayload = Object.keys(ROOM.answers).map((qid) => ({ question_id: qid, student_answer: ROOM.answers[qid] || {} }));

    clearRoomLifecycle();
    exitFullscreenSafe();

    const app = document.getElementById('app');
    const msg = reason === 'violation'
      ? 'Đã chạm ngưỡng vi phạm quy chế — Hệ thống đang chốt nộp bài...'
      : isAuto ? 'Hết thời gian — Đang tự động thu bài và chấm điểm...' : 'Đang nộp bài và chấm điểm trên máy chủ...';
    app.innerHTML = `<div class="initial-loader"><div class="spinner-ring"></div><p>${msg}</p></div>`;

    try {
      const res = await NP.rpc('rpc_student_submit_exam', {
        p_token: NP.state.session.token,
        p_attempt_id: attemptId,
        p_session_token: sessionTok,
        p_final_answers: finalPayload
      });
      clearLocalDraft(attemptId);
      renderSubmittedResult(res, shortCode, reason);
    } catch (err) {
      ROOM.isSubmitting = false;
      NP.toast(`Lỗi nộp bài: ${err.message}. Bản nháp vẫn lưu an toàn trên máy!`, 'error');
      openLobby(shortCode);
    }
  }

  function renderSubmittedResult(res, shortCode, reason) {
    const app = document.getElementById('app'), u = NP.state.session.user;
    const secScores = res.section_scores || {};
    const secEntries = Object.keys(secScores).sort().map((k) => {
      const roman = k === '1' ? 'Phần I' : k === '2' ? 'Phần II' : k === '3' ? 'Phần III' : `Phần ${k}`;
      return `<span class="badge badge-teal">${roman}: <strong>${secScores[k]} đ</strong></span>`;
    }).join(' ');

    app.innerHTML = `
      <div class="login-page">
        <div class="card" style="max-width:560px; width:100%; overflow:hidden;">
          <div style="background:linear-gradient(135deg, #07A4B5, #18223A); color:#fff; padding:26px 22px; text-align:center;">
            <div style="font-size:12px; font-weight:800; opacity:0.85; letter-spacing:0.06em; margin-bottom:6px;">${NP.CONFIG.APP_NAME}</div>
            <h1 style="font-size:22px; font-weight:900; margin-bottom:4px;">${reason === 'violation' ? 'Bài thi đã bị tự động thu!' : 'Đã nộp bài thành công!'}</h1>
            <p style="font-size:13px; opacity:0.9;">${NP.esc(u.full_name)} • Lớp ${NP.esc(u.class_code)} • ${NP.fmtDateTime(res.submitted_at)}</p>
          </div>
          <div class="card-body" style="text-align:center; padding:24px 20px;">
            ${res.can_view_score && res.total_score !== null ? `
              <div style="font-size:13px; color:var(--text-sub);">Tổng điểm bài kiểm tra</div>
              <div style="font-size:44px; font-weight:900; color:var(--primary-hover); line-height:1.1; margin:4px 0 12px;">${res.total_score} <span style="font-size:20px; color:var(--text-muted);">/ 10</span></div>
              <div style="display:flex; justify-content:center; flex-wrap:wrap; gap:7px; margin-bottom:18px;">${secEntries}</div>
            ` : `<div class="info-banner warm" style="text-align:left;">${NP.icon('lock', 'ico-sm')}<div>Điểm số và đáp án chi tiết sẽ mở sau khi hết giờ khóa đề hoặc khi giáo viên công bố.</div></div>`}

            ${res.auto_logout ? `<div class="info-banner teal" style="text-align:left;">${NP.icon('shield', 'ico-sm')}<div><strong>Chế độ phòng máy:</strong> Tự đăng xuất sau <strong id="lab-logout-sec">10</strong> giây.</div></div>` : ''}

            <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:10px; margin-top:14px;">
              ${res.can_view_answers ? `<button class="btn btn-primary" id="btn-res-review">${NP.icon('eye', 'ico-sm')} Xem bài làm &amp; Lời giải</button>` : ''}
              <button class="btn btn-outline" id="btn-res-home">${res.auto_logout ? 'Đăng xuất ngay' : 'Về danh sách bài thi'}</button>
            </div>
          </div>
        </div>
      </div>`;

    let labTimer = null;
    if (res.auto_logout) {
      let left = 10;
      labTimer = setInterval(() => {
        left--;
        const el = document.getElementById('lab-logout-sec');
        if (el) el.textContent = left;
        if (left <= 0) { clearInterval(labTimer); NP.logout(); }
      }, 1000);
    }

    const revBtn = document.getElementById('btn-res-review');
    if (revBtn) revBtn.onclick = () => { if (labTimer) clearInterval(labTimer); openAttemptReview(res.attempt_id, shortCode); };
    document.getElementById('btn-res-home').onclick = () => { if (labTimer) clearInterval(labTimer); if (res.auto_logout) NP.logout(); else backToStudentHome(); };
  }

  async function openAttemptReview(attemptId, shortCode) {
    clearRoomLifecycle();
    const app = document.getElementById('app');
    app.innerHTML = `<div class="initial-loader"><div class="spinner-ring"></div><p>Đang tải chi tiết bài làm &amp; lời giải...</p></div>`;
    try {
      const data = await NP.rpc('rpc_student_get_attempt_review', {
        p_token: NP.state.session.token,
        p_attempt_id: attemptId
      });
      renderReviewScreen(data, shortCode);
    } catch (err) {
      NP.toast(err.message, 'error');
      backToStudentHome();
    }
  }

  function printStudentReviewPdf(data) {
    const printRoot = document.getElementById('print-root');
    const paper = document.getElementById('review-paper');
    const u = NP.state.session.user;
    if (!printRoot || !paper) return window.print();

    printRoot.innerHTML = `
      <div class="pdf-student-page">
        <div class="pdf-page-header">
          <div>
            <div style="font-weight:900; font-size:15pt; color:#058391;">${NP.CONFIG.APP_NAME}</div>
            <div style="font-size:10pt; color:#475871;">${NP.CONFIG.SCHOOL_NAME} • ${NP.esc(data.exam_title)}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-weight:800; font-size:12pt;">${NP.esc(u.full_name)} — Lớp ${NP.esc(u.class_code)}</div>
            <div style="font-size:10pt;">Mã vnEdu: ${NP.esc(u.vnedu_code)}${u.exam_sbd ? ` • SBD: ${NP.esc(u.exam_sbd)}` : ''} • Điểm: <strong>${data.total_score ?? '—'}/10</strong></div>
          </div>
        </div>
        ${paper.innerHTML}
      </div>`;
    NP.renderMath(printRoot);
    setTimeout(() => { window.print(); }, 250);
  }

  function renderReviewScreen(data, shortCode) {
    const app = document.getElementById('app');
    const items = data.items || [];
    let lastSec = null;
    const secSeq = { 1: 0, 2: 0, 3: 0, 4: 0 };

    const itemsHtml = !data.can_view_answers
      ? `<div class="empty-state"><h3>Chưa mở quyền xem đáp án</h3><p>Đáp án và lời giải chi tiết sẽ hiển thị khi hết giờ khóa đề hoặc khi giáo viên công bố.</p></div>`
      : items.map((it) => {
          let secBanner = '';
          if (it.section_number !== lastSec) { lastSec = it.section_number; secBanner = `<div class="exam-section-title">${NP.esc(it.section_title || `PHẦN ${it.section_number}`)}</div>`; }
          secSeq[it.section_number] = (secSeq[it.section_number] || 0) + 1;
          const opts = orderedOptions(it), stu = it.student_answer || {}, key = it.correct_answer, keyHidden = (key === null || key === undefined);

          const statusTag = it.is_correct
            ? `<span class="badge badge-success">Đúng (+${it.earned_points} đ)</span>`
            : it.is_partial ? `<span class="badge badge-warm">Đúng một phần (+${it.earned_points}/${it.points} đ)</span>`
            : `<span class="badge badge-danger">Sai (0/${it.points} đ)</span>`;

          let detailHtml = '';
          if (it.q_type === 'mcq' || it.q_type === 'multi_select') {
            const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
            const stuSel = it.q_type === 'mcq' ? (stu.selected ? [stu.selected] : []) : (stu.selected_list || []);
            const keySel = keyHidden ? [] : (it.q_type === 'mcq' ? [key.correct] : (key.correct || []));
            detailHtml = `<div class="mcq-grid ${mcqCols(opts)}">${opts.map((o, oi) => {
              const p = stuSel.includes(o.id), k = keySel.includes(o.id);
              const cls = (p && k) ? 'is-correct' : (p && !k) ? 'is-wrong' : (!p && k) ? 'is-key-hint' : '';
              return `<div class="mcq-opt ${cls}" style="cursor:default;"><span class="mcq-opt-label">${letters[oi] || o.id}.</span><div class="q-content" style="flex:1;">${renderHtml(o.text)}</div></div>`;
            }).join('')}</div>`;
          } else if (it.q_type === 'true_false') {
            const subL = ['a', 'b', 'c', 'd'], sc = stu.choices || {};
            detailHtml = `<div class="tf-list">${opts.map((o, oi) => {
              const k = String(o.id).toLowerCase(), sv = sc[k], kv = keyHidden ? undefined : key[k], ok = (sv !== undefined && kv !== undefined && sv === kv);
              return `<div class="tf-row"><div class="tf-text-wrap"><span class="tf-opt-label">${subL[oi] || k})</span><div class="q-content" style="flex:1;">${renderHtml(o.text)}</div></div>
                <div style="display:flex; gap:5px; flex-wrap:wrap;">
                  <span class="badge ${sv === undefined ? 'badge-gray' : ok ? 'badge-success' : 'badge-danger'}">Chọn: ${sv === true ? 'Đúng' : sv === false ? 'Sai' : 'Trống'}</span>
                  ${!keyHidden && kv !== undefined ? `<span class="badge badge-teal">Đáp án: ${kv ? 'Đúng' : 'Sai'}</span>` : ''}
                </div></div>`;
            }).join('')}</div>`;
          } else if (it.q_type === 'short_answer') {
            detailHtml = `<div style="margin-top:10px; display:flex; flex-wrap:wrap; gap:8px;">
              <span class="badge ${it.is_correct ? 'badge-success' : 'badge-danger'}">Em điền: <strong class="code-mono">${NP.esc(stu.text || 'Trống')}</strong></span>
              ${!keyHidden && key.accepted ? `<span class="badge badge-teal">Đáp án: <strong class="code-mono">${NP.esc(key.accepted.join(' | '))}</strong></span>` : ''}
            </div>`;
          } else {
            detailHtml = `<div style="margin-top:8px; padding:10px; background:var(--bg-main); border-radius:8px; font-size:13.5px;"><strong>Bài làm của em:</strong><br/>${NP.esc(stu.text || '(Chưa nhập)')}</div>`;
          }

          return `${secBanner}
            <div class="q-block pdf-q-item">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
                <span class="q-num-label">Câu ${secSeq[it.section_number]}.</span>
                ${statusTag}
              </div>
              <div class="q-stem q-content">${renderHtml(it.content_md)}</div>
              ${detailHtml}
              ${it.explanation_md ? `<div style="margin-top:10px; padding:10px 13px; border-radius:10px; background:var(--bg-soft-light); border:1px solid var(--bg-soft); font-size:13.5px;"><strong style="color:var(--primary-hover);">Hướng dẫn giải chi tiết:</strong><div class="q-content" style="margin-top:4px;">${renderHtml(it.explanation_md)}</div></div>` : ''}
            </div>`;
        }).join('');

    const _ru = NP.state.session?.user || {};
    app.innerHTML = `
      <div class="app-layout">
        <header class="topbar no-print">
          <div class="topbar-left">
            <div class="topbar-logo">${NP.icon('logo')}</div>
            <div class="topbar-brand-text">
              <div class="topbar-title brand-wordmark">${NP.CONFIG.APP_NAME}</div>
              <div class="topbar-subtitle">Xem lại bài làm · Lớp ${NP.esc(_ru.class_code || '')}</div>
            </div>
          </div>
          <div class="topbar-right">
            <div class="user-pill">
              <div class="user-avatar">${NP.initials(_ru.full_name || 'HS')}</div>
              <div class="user-meta"><strong>${NP.esc(_ru.full_name || 'Học sinh')}</strong><span>${NP.esc(_ru.class_code || '')}</span></div>
            </div>
          </div>
        </header>
        <main class="main-content" style="max-width:940px;">
          <div class="v67-sw-head" style="margin-bottom:10px;">
            <div style="min-width:0; flex:1;">
              <div class="v67-sw-title" style="font-size:15px;">${NP.esc(data.exam_title)}</div>
              <div class="v67-sw-sub">Nộp lúc ${NP.fmtDateTime(data.submitted_at)}${data.can_view_score && data.total_score !== null ? ` · Điểm: <strong style="color:var(--primary-hover);">${data.total_score}/10</strong>` : ''}</div>
            </div>
            <div style="display:flex; gap:6px; align-items:center; flex-shrink:0;">
              ${data.can_view_answers ? `<button class="btn btn-soft btn-sm" id="btn-rev-pdf">${NP.icon('printer', 'ico-sm')} Lưu PDF</button>` : ''}
              <button class="btn btn-outline btn-sm" id="btn-rev-back">${NP.icon('arrowLeft', 'ico-sm')} Quay lại</button>
            </div>
          </div>
          ${data.teacher_comment ? `<div class="info-banner teal">${NP.icon('edit', 'ico-sm')}<div><strong>Nhận xét của giáo viên:</strong> ${NP.esc(data.teacher_comment)}</div></div>` : ''}
          <div class="exam-paper" id="review-paper">${itemsHtml}</div>
        </main>
      </div>`;

    NP.renderMath(document.getElementById('review-paper'));
    document.getElementById('btn-rev-back').onclick = () => { if (shortCode) openLobby(shortCode); else backToStudentHome(); };
    const pdfBtn = document.getElementById('btn-rev-pdf');
    if (pdfBtn) pdfBtn.onclick = () => printStudentReviewPdf(data);
  }

  NP.Modules.takeExam = { openLobby, openAttemptReview };
})();
