// =====================================================================
// HỆ THỐNG KIỂM TRA TRỰC TUYẾN NGỌC PHÚ — BƯỚC 2C (module-take-exam.js)
// Phòng chờ đếm ngược đồng hồ Server, Phòng thi chuẩn Bộ GD&ĐT 2018,
// Lưu nháp chống rớt mạng, Watermark, Giám sát 4 chỉ số & Xem lại bài
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const ROOM = {
    serverOffsetMs: 0,
    lobbyTimer: null,
    examTimer: null,
    syncTimer: null,
    debounceTimer: null,
    attempt: null,
    exam: null,
    shortCode: '',
    questions: [],
    answers: {},
    dirtyQids: new Set(),
    isSubmitting: false,
    hiddenAt: null,
    lastBlurAt: 0,
    proctorCounts: { fs: 0, tab: 0, blur: 0, ai: 0 },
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

  function clearRoomLifecycle() {
    if (ROOM.lobbyTimer) { clearInterval(ROOM.lobbyTimer); ROOM.lobbyTimer = null; }
    if (ROOM.examTimer) { clearInterval(ROOM.examTimer); ROOM.examTimer = null; }
    if (ROOM.syncTimer) { clearInterval(ROOM.syncTimer); ROOM.syncTimer = null; }
    if (ROOM.debounceTimer) { clearTimeout(ROOM.debounceTimer); ROOM.debounceTimer = null; }
    ROOM.cleanupFns.forEach((fn) => { try { fn(); } catch (e) {} });
    ROOM.cleanupFns = [];
  }

  function exitFullscreenSafe() {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch (e) {}
  }

  function requestFullscreenSafe() {
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) {
        el.requestFullscreen().catch(() => {});
      }
    } catch (e) {}
  }

  function draftKey(attemptId) {
    return `np_draft_${attemptId}`;
  }

  function saveLocalDraft() {
    if (!ROOM.attempt) return;
    try {
      localStorage.setItem(draftKey(ROOM.attempt.id), JSON.stringify(ROOM.answers));
    } catch (e) {}
  }

  function loadLocalDraft(attemptId) {
    try {
      const raw = localStorage.getItem(draftKey(attemptId));
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function clearLocalDraft(attemptId) {
    try { localStorage.removeItem(draftKey(attemptId)); } catch (e) {}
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

  async function backToStudentHome() {
    clearRoomLifecycle();
    exitFullscreenSafe();
    if (window.location.hash && window.location.hash.startsWith('#/thi/')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    await NP.reloadStudentExams();
    NP.renderStudentShell();
  }

  // ===================================================================
  // 1. PHÒNG CHỜ ĐỀ THI (LOBBY + ĐẾM NGƯỢC GIỜ MỞ ĐỀ)
  // ===================================================================
  async function openLobby(code) {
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
    const att = data.latest_attempt;
    const ac = ex.anti_cheat_config || {};
    const dc = ex.display_config || {};
    const isInProgress = att && att.status === 'in_progress';
    const hasLeftAttempts = ex.max_attempts === 0 || (data.attempt_count < ex.max_attempts);
    const canStart = isInProgress || (data.time_state === 'open' && hasLeftAttempts);

    const statusBadge = data.time_state === 'upcoming'
      ? `<span class="badge badge-warm">${NP.icon('clock', 'ico-sm')} Chưa tới giờ mở đề</span>`
      : data.time_state === 'closed'
        ? `<span class="badge badge-gray">${NP.icon('lock', 'ico-sm')} Đề thi đã khóa</span>`
        : `<span class="badge badge-success">${NP.icon('check', 'ico-sm')} Phòng thi đang mở</span>`;

    app.innerHTML = `
      <div class="app-layout">
        <header class="topbar">
          <div class="topbar-left">
            <button class="btn btn-outline btn-sm" id="btn-lobby-back">← Quay lại</button>
            <div>
              <div class="topbar-title">${NP.esc(ex.title)}</div>
              <div class="topbar-subtitle">${NP.esc(ex.subject)} • Khối ${ex.grade} • Mã đề: ${NP.esc(ex.short_code)}</div>
            </div>
          </div>
          <div class="topbar-right">
            <div class="user-pill">
              <div class="user-avatar">${NP.initials(u.full_name)}</div>
              <div class="user-meta">
                <strong>${NP.esc(u.full_name)}</strong>
                <span>${NP.esc(u.class_code)} • ${NP.esc(u.vnedu_code)}</span>
              </div>
            </div>
          </div>
        </header>

        <main class="main-content" style="max-width:860px;">
          <div class="card" style="overflow:hidden;">
            <div class="card-header" style="background:var(--bg-soft-light);">
              <div>
                <div style="margin-bottom:6px;">${statusBadge} <span class="badge badge-teal">${NP.esc(ex.purpose || 'Kiểm tra')}</span></div>
                <h1 style="font-size:21px; font-weight:800;">${NP.esc(ex.title)}</h1>
              </div>
              <div style="text-align:right;">
                <div style="font-size:12px; color:var(--text-sub);">Thời gian làm bài</div>
                <div style="font-size:22px; font-weight:800; color:var(--primary-hover);">
                  ${ex.duration_minutes > 0 ? ex.duration_minutes + ' phút' : 'Không giới hạn'}
                </div>
              </div>
            </div>

            <div class="card-body">
              <div class="stats-grid" style="margin-bottom:16px;">
                <div class="stat-card" style="padding:12px 14px;">
                  <div class="stat-ico teal">${NP.icon('fileText')}</div>
                  <div><div class="stat-num" style="font-size:18px;">${ex.question_count} câu</div><div class="stat-label">Tổng số câu hỏi</div></div>
                </div>
                <div class="stat-card" style="padding:12px 14px;">
                  <div class="stat-ico warm">${NP.icon('clock')}</div>
                  <div><div class="stat-num" style="font-size:15px;">${NP.fmtDateTime(ex.starts_at)}</div><div class="stat-label">Giờ mở đề</div></div>
                </div>
                <div class="stat-card" style="padding:12px 14px;">
                  <div class="stat-ico danger">${NP.icon('lock')}</div>
                  <div><div class="stat-num" style="font-size:15px;">${NP.fmtDateTime(ex.ends_at)}</div><div class="stat-label">Giờ khóa đề</div></div>
                </div>
              </div>

              ${dc.header_note ? `
                <div class="info-banner teal">
                  ${NP.icon('alert', 'ico-sm')}
                  <div><strong>Lưu ý từ giáo viên:</strong> ${NP.esc(dc.header_note)}</div>
                </div>
              ` : ''}

              ${ac.monitor_enabled ? `
                <div class="info-banner warm">
                  ${NP.icon('shield', 'ico-sm')}
                  <div>
                    <strong>Quy chế phòng thi trực tuyến:</strong> Hệ thống tự động ghi nhận nếu em <strong>thoát toàn màn hình, chuyển sang tab/ứng dụng khác hoặc mở công cụ trình duyệt</strong>. Bài làm được lưu nháp liên tục chống rớt mạng; chỉ được mở trên <strong>1 thiết bị duy nhất</strong>.
                  </div>
                </div>
              ` : ''}

              ${data.time_state === 'upcoming' && ex.starts_at ? `
                <div class="timer-box" style="margin:18px 0;">
                  <div style="font-size:13px; font-weight:600; color:var(--text-sub); margin-bottom:4px;">Phòng thi sẽ tự động mở sau:</div>
                  <div class="timer-digits" id="lobby-countdown">--:--</div>
                </div>
              ` : ''}

              ${att && att.status !== 'in_progress' ? `
                <div class="card" style="background:var(--bg-main); margin-bottom:18px; box-shadow:none;">
                  <div class="card-body" style="padding:16px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px;">
                    <div>
                      <div style="font-size:12.5px; color:var(--text-sub);">Lượt thi gần nhất (Lần ${att.attempt_number}) • Nộp lúc ${NP.fmtDateTime(att.submitted_at)}</div>
                      <div style="font-size:17px; font-weight:800; margin-top:3px;">
                        ${att.can_view_score && att.total_score !== null
                          ? `Điểm số: <span style="color:var(--primary-hover);">${att.total_score} / 10</span>`
                          : `Đã nộp bài thành công — chờ công bố điểm theo quy định.`}
                      </div>
                    </div>
                    ${att.can_view_answers ? `
                      <button class="btn btn-soft" id="btn-lobby-review">${NP.icon('eye', 'ico-sm')} Xem lại bài làm &amp; Lời giải</button>
                    ` : ''}
                  </div>
                </div>
              ` : ''}

              <div id="lobby-err" class="info-banner danger" style="display:none;"></div>

              ${canStart ? `
                ${ex.requires_password && !isInProgress ? `
                  <div class="form-group" style="max-width:360px;">
                    <label class="form-label" for="lobby-exam-pw">Mật khẩu đề thi *</label>
                    <input id="lobby-exam-pw" class="form-control" type="password" placeholder="Nhập mật khẩu do thầy Phú cung cấp" />
                  </div>
                ` : ''}
                <div style="display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin-top:10px;">
                  <button class="btn btn-primary" id="btn-start-exam" style="padding:12px 24px; font-size:15px;">
                    ${NP.icon('play', 'ico-sm')} ${isInProgress ? 'Tiếp tục làm bài đang dở' : 'Bắt đầu làm bài ngay'}
                  </button>
                  <span style="font-size:12.5px; color:var(--text-muted);">
                    Lượt làm: <strong>${data.attempt_count}/${ex.max_attempts || '∞'}</strong>
                  </span>
                </div>
              ` : `
                <div style="font-size:13.5px; color:var(--text-sub); font-weight:600;">
                  ${data.time_state === 'upcoming'
                    ? 'Em hãy giữ nguyên màn hình này, đồng hồ về 00:00 nút Bắt đầu sẽ tự hiện lên.'
                    : !hasLeftAttempts
                      ? `Em đã hoàn thành tối đa ${ex.max_attempts} lượt làm bài cho đề này.`
                      : 'Phòng thi đã đóng, không thể bắt đầu lượt làm bài mới.'}
                </div>
              `}
            </div>
          </div>
        </main>
      </div>
    `;

    document.getElementById('btn-lobby-back').onclick = backToStudentHome;

    const revBtn = document.getElementById('btn-lobby-review');
    if (revBtn && att) {
      revBtn.onclick = () => openAttemptReview(att.id, code);
    }

    if (data.time_state === 'upcoming' && ex.starts_at) {
      const targetMs = new Date(ex.starts_at).getTime();
      const tick = () => {
        const left = targetMs - serverNowMs();
        const el = document.getElementById('lobby-countdown');
        if (el) el.textContent = fmtCountdown(left);
        if (left <= 0) {
          clearInterval(ROOM.lobbyTimer);
          ROOM.lobbyTimer = null;
          openLobby(code);
        }
      };
      tick();
      ROOM.lobbyTimer = setInterval(tick, 1000);
    }

    const startBtn = document.getElementById('btn-start-exam');
    if (startBtn) {
      startBtn.onclick = async () => {
        const errEl = document.getElementById('lobby-err');
        const pwInp = document.getElementById('lobby-exam-pw');
        const pwVal = pwInp ? pwInp.value.trim() : '';
        errEl.style.display = 'none';
        startBtn.disabled = true;
        startBtn.innerHTML = `<span class="spinner-sm"></span> Đang phát đề thi...`;

        if (ac.require_fullscreen) requestFullscreenSafe();

        try {
          const res = await NP.rpc('rpc_student_start_exam', {
            p_token: NP.state.session.token,
            p_exam_id: ex.id,
            p_exam_password: pwVal
          });
          enterExamRoom(res, code);
        } catch (err) {
          exitFullscreenSafe();
          errEl.innerHTML = `${NP.icon('alert', 'ico-sm')}<div>${NP.esc(err.message)}</div>`;
          errEl.style.display = 'flex';
          startBtn.disabled = false;
          startBtn.innerHTML = `${NP.icon('play', 'ico-sm')} ${isInProgress ? 'Tiếp tục làm bài đang dở' : 'Bắt đầu làm bài ngay'}`;
        }
      };
    }
  }

  // ===================================================================
  // 2. PHÒNG THI TRỰC TUYẾN CHUẨN MẪU BỘ GD&ĐT 2018
  // ===================================================================
  function enterExamRoom(startData, shortCode) {
    clearRoomLifecycle();
    syncServerClock(startData.server_now);

    ROOM.attempt = startData.attempt;
    ROOM.exam = startData.exam;
    ROOM.questions = startData.questions || [];
    ROOM.shortCode = shortCode;
    ROOM.isSubmitting = false;
    ROOM.dirtyQids = new Set();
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

    renderExamRoomUI();
    bindExamTimers();
    bindProctoringEvents();
    if (ROOM.dirtyQids.size > 0) flushDirtyAnswers(false);
  }

  function renderExamRoomUI() {
    const app = document.getElementById('app');
    const u = NP.state.session.user;
    const ex = ROOM.exam;
    const ac = ex.anti_cheat_config || {};
    const dc = ex.display_config || {};

    let lastSec = null;
    const secSeq = { 1: 0, 2: 0, 3: 0, 4: 0 };
    const qDisplayLabels = [];

    const paperHtml = ROOM.questions.map((q, idx) => {
      let secBanner = '';
      if (q.section_number !== lastSec) {
        lastSec = q.section_number;
        secBanner = `<div class="exam-section-title">${NP.esc(q.section_title || `PHẦN ${q.section_number}`)}</div>`;
      }
      secSeq[q.section_number] = (secSeq[q.section_number] || 0) + 1;
      const numShow = dc.reset_numbering_per_section !== false ? secSeq[q.section_number] : (idx + 1);
      const secRoman = q.section_number === 1 ? 'I' : q.section_number === 2 ? 'II' : q.section_number === 3 ? 'III' : 'IV';
      qDisplayLabels.push({ qid: q.question_id, label: `${numShow}`, secRoman, q });

      const curAns = ROOM.answers[q.question_id] || {};
      const opts = orderedOptions(q);
      let bodyCtrl = '';

      if (q.q_type === 'mcq' || q.q_type === 'multi_select') {
        const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
        const selList = q.q_type === 'mcq'
          ? (curAns.selected ? [curAns.selected] : [])
          : (Array.isArray(curAns.selected_list) ? curAns.selected_list : []);
        bodyCtrl = `
          ${q.q_type === 'multi_select' ? `<div style="font-size:12px; color:var(--primary-hover); font-weight:600; margin-top:6px;">(Câu hỏi có thể chọn nhiều đáp án đúng)</div>` : ''}
          <div class="mcq-grid ${mcqCols(opts)}">
            ${opts.map((o, oi) => {
              const isSel = selList.includes(o.id);
              return `
                <button type="button" class="mcq-opt ${isSel ? 'selected' : ''}" data-qidx="${idx}" data-qid="${q.question_id}" data-oid="${NP.esc(o.id)}" data-qtype="${q.q_type}">
                  <span class="mcq-opt-label">${letters[oi] || o.id}.</span>
                  <div class="q-content" style="flex:1;">${renderHtml(o.text)}</div>
                </button>
              `;
            }).join('')}
          </div>
        `;
      } else if (q.q_type === 'true_false') {
        const subLetters = ['a', 'b', 'c', 'd', 'e', 'f'];
        const choices = curAns.choices || {};
        bodyCtrl = `
          <div class="tf-list">
            ${opts.map((o, oi) => {
              const key = String(o.id).toLowerCase();
              const val = choices[key];
              return `
                <div class="tf-row">
                  <div class="tf-text-wrap">
                    <span class="tf-opt-label">${subLetters[oi] || key})</span>
                    <div class="q-content" style="flex:1;">${renderHtml(o.text)}</div>
                  </div>
                  <div class="tf-btn-group">
                    <button type="button" class="tf-btn ${val === true ? 'active-true' : ''}" data-tf-qid="${q.question_id}" data-tf-oid="${NP.esc(key)}" data-tf-val="true">Đúng</button>
                    <button type="button" class="tf-btn ${val === false ? 'active-false' : ''}" data-tf-qid="${q.question_id}" data-tf-oid="${NP.esc(key)}" data-tf-val="false">Sai</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `;
      } else if (q.q_type === 'short_answer') {
        const curText = String(curAns.text || '').slice(0, 4);
        const chars = curText.split('');
        bodyCtrl = `
          <div class="short-answer-wrap">
            <div>
              <label style="font-size:12px; font-weight:700; color:var(--text-sub); display:block; margin-bottom:5px;">
                Nhập đáp số (tối đa 4 ký tự, nhận dấu âm <code>-</code> và dấu phẩy <code>,</code> hoặc chấm <code>.</code>):
              </label>
              <input type="text" maxlength="4" inputmode="decimal" class="short-answer-input" data-short-qid="${q.question_id}" value="${NP.esc(curText)}" placeholder="____" autocomplete="off" />
            </div>
            <div class="short-answer-boxes" id="short-boxes-${q.question_id}">
              ${[0, 1, 2, 3].map((ci) => `<div class="short-char-box ${chars[ci] ? 'filled' : ''}">${NP.esc(chars[ci] || '')}</div>`).join('')}
            </div>
          </div>
        `;
      } else {
        bodyCtrl = `
          <div style="margin-top:10px;">
            <textarea class="form-control" rows="4" data-essay-qid="${q.question_id}" placeholder="Nhập câu trả lời tự luận của em tại đây...">${NP.esc(curAns.text || '')}</textarea>
          </div>
        `;
      }

      return `
        ${secBanner}
        <div class="q-block" id="qcard-${q.question_id}">
          <div class="q-stem q-content">
            <span class="q-num-label">Câu ${numShow}.</span>${renderHtml(q.content_md)}
          </div>
          ${bodyCtrl}
        </div>
      `;
    }).join('');

    const wmText = `${u.full_name} • ${u.class_code} • ${u.vnedu_code}`;
    const watermarkHtml = ac.watermark !== false
      ? `<div class="watermark-overlay" aria-hidden="true">${Array(12).fill(`<span>${NP.esc(wmText)}</span>`).join('')}</div>`
      : '';

    app.innerHTML = `
      ${watermarkHtml}
      <div class="app-layout" id="exam-room-root">
        <header class="topbar">
          <div class="topbar-left">
            <div class="topbar-logo">${NP.icon('logo')}</div>
            <div>
              <div class="topbar-title">${NP.esc(ex.title)}</div>
              <div class="topbar-subtitle">${NP.esc(u.full_name)} • Lớp ${NP.esc(u.class_code)} • Mã vnEdu: ${NP.esc(u.vnedu_code)}</div>
            </div>
          </div>
          <div class="topbar-right">
            <span id="save-sync-pill" class="badge badge-success">${NP.icon('check', 'ico-sm')} Đã đồng bộ</span>
            ${ac.require_fullscreen ? `<button type="button" class="btn btn-soft btn-sm" id="btn-re-fullscreen" style="display:none;">Toàn màn hình</button>` : ''}
            <button type="button" class="btn btn-primary btn-sm" id="btn-top-submit">${NP.icon('check', 'ico-sm')} Nộp bài</button>
          </div>
        </header>

        <main class="main-content">
          <div class="exam-room-grid">
            <div class="exam-paper" id="exam-room-paper">
              <div class="exam-header-box">
                <div>
                  <div style="font-size:12.5px; font-weight:700; text-transform:uppercase; color:var(--text-sub);">TRƯỜNG ${NP.esc(NP.CONFIG.SCHOOL_NAME)}</div>
                  <div style="font-size:13px; color:var(--text-sub);">Hệ thống Kiểm tra Trực tuyến Ngọc Phú</div>
                </div>
                <div style="text-align:right;">
                  <div style="font-size:15px; font-weight:800; text-transform:uppercase;">${NP.esc(ex.title)}</div>
                  <div style="font-size:12.5px; color:var(--text-sub);">Môn: ${NP.esc(ex.subject)} • Khối ${ex.grade} • Thời gian: ${ex.duration_minutes > 0 ? ex.duration_minutes + ' phút' : 'Tự do'}</div>
                </div>
              </div>
              ${dc.header_note ? `<div class="info-banner teal" style="margin-bottom:16px;">${NP.icon('alert', 'ico-sm')}<div>${NP.esc(dc.header_note)}</div></div>` : ''}
              ${paperHtml}
            </div>

            <aside class="exam-nav-panel">
              <div class="timer-box" id="exam-timer-box">
                <div style="font-size:12px; font-weight:700; color:var(--text-sub); margin-bottom:2px;">
                  ${ROOM.attempt.expires_at ? 'Thời gian còn lại' : 'Thời gian đã làm'}
                </div>
                <div class="timer-digits" id="exam-timer-digits">--:--</div>
              </div>

              <div style="display:flex; justify-content:space-between; align-items:center; font-size:13px; margin-bottom:6px;">
                <strong>Bảng câu hỏi</strong>
                <span id="exam-progress-txt" style="font-weight:700; color:var(--primary-hover);">0/${ROOM.questions.length}</span>
              </div>

              <div class="q-palette" id="exam-q-palette">
                ${qDisplayLabels.map((item, idx) => `
                  <button type="button" class="q-dot" data-jump-qid="${item.qid}" title="Phần ${item.secRoman} - Câu ${item.label}">${idx + 1}</button>
                `).join('')}
              </div>

              <div style="display:flex; gap:10px; font-size:11.5px; color:var(--text-muted); margin-top:10px; flex-wrap:wrap;">
                <span><strong style="color:var(--primary);">■</strong> Đã làm</span>
                <span><strong style="color:#D97706;">■</strong> Đang dở (Đ/S)</span>
                <span><strong>□</strong> Chưa làm</span>
              </div>

              ${ac.monitor_enabled ? `
                <div id="proctor-mini-box" style="margin-top:14px; padding:10px 12px; border-radius:10px; background:var(--bg-main); border:1px solid var(--border); font-size:12px; color:var(--text-sub);"></div>
              ` : ''}

              <button type="button" class="btn btn-primary btn-block" id="btn-side-submit" style="margin-top:16px; padding:11px;">
                ${NP.icon('check', 'ico-sm')} Nộp bài thi
              </button>
            </aside>
          </div>
        </main>
      </div>
    `;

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
        dot.classList.remove('answered', 'partial');
        if (st === 'full') dot.classList.add('answered');
        else if (st === 'partial') dot.classList.add('partial');
      }
    });
    const prog = document.getElementById('exam-progress-txt');
    if (prog) prog.textContent = `${fullCount}/${ROOM.questions.length} câu`;

    const pBox = document.getElementById('proctor-mini-box');
    if (pBox) {
      const totalWarn = ROOM.proctorCounts.fs + ROOM.proctorCounts.tab + ROOM.proctorCounts.blur + ROOM.proctorCounts.ai;
      pBox.innerHTML = totalWarn === 0
        ? `<div style="color:var(--success); font-weight:700;">Giám sát: Bình thường (0 cảnh báo)</div>`
        : `<div style="color:var(--danger); font-weight:700;">Cảnh báo giám sát: ${totalWarn} lần</div>
           <div style="margin-top:3px;">Thoát màn hình: ${ROOM.proctorCounts.fs} • Đổi tab: ${ROOM.proctorCounts.tab} • Mất focus: ${ROOM.proctorCounts.blur}</div>`;
    }
  }

  function markAnswerChanged(qid) {
    ROOM.dirtyQids.add(qid);
    saveLocalDraft();
    refreshPaletteAndProctorUI();
    setSyncBadge('pending');

    if (ROOM.debounceTimer) clearTimeout(ROOM.debounceTimer);
    ROOM.debounceTimer = setTimeout(() => flushDirtyAnswers(false), 2000);
  }

  function setSyncBadge(mode) {
    const el = document.getElementById('save-sync-pill');
    if (!el) return;
    if (mode === 'saved') {
      el.className = 'badge badge-success';
      el.innerHTML = `${NP.icon('check', 'ico-sm')} Đã lưu máy chủ`;
    } else if (mode === 'pending') {
      el.className = 'badge badge-warm';
      el.innerHTML = `${NP.icon('clock', 'ico-sm')} Đang lưu nháp...`;
    } else {
      el.className = 'badge badge-danger';
      el.innerHTML = `${NP.icon('alert', 'ico-sm')} Mất mạng (đã lưu tạm)`;
    }
  }

  async function flushDirtyAnswers(forceAll) {
    if (!ROOM.attempt || ROOM.isSubmitting) return;
    const qids = forceAll ? Object.keys(ROOM.answers) : [...ROOM.dirtyQids];
    if (qids.length === 0) return;

    const payload = qids.map((qid) => ({
      question_id: qid,
      student_answer: ROOM.answers[qid] || {}
    }));

    try {
      const res = await NP.rpc('rpc_student_save_answers', {
        p_token: NP.state.session.token,
        p_attempt_id: ROOM.attempt.id,
        p_session_token: ROOM.attempt.session_token,
        p_answers: payload
      });
      syncServerClock(res.server_now);
      if (res.expires_at) ROOM.attempt.expires_at = res.expires_at;
      qids.forEach((id) => ROOM.dirtyQids.delete(id));
      setSyncBadge('saved');
    } catch (err) {
      const msg = String(err.message || '');
      if (msg.includes('SESSION_CONFLICT')) {
        handleSessionConflict();
      } else if (msg.includes('TIME_EXPIRED')) {
        submitExamNow(true);
      } else {
        setSyncBadge('offline');
      }
    }
  }

  function handleSessionConflict() {
    clearRoomLifecycle();
    exitFullscreenSafe();
    NP.openModal({
      title: 'Phát hiện đăng nhập trên thiết bị khác',
      icon: 'alert',
      bodyHtml: `<div class="info-banner danger">${NP.icon('lock')}<div>Tài khoản của em vừa được mở bài thi này trên một trình duyệt hoặc thiết bị khác. Phiên làm bài tại đây đã tạm khóa để bảo vệ bài thi.</div></div>`,
      footerHtml: `<button class="btn btn-primary" id="btn-conflict-exit">Quay về trang chủ</button>`
    });
    const btn = document.getElementById('btn-conflict-exit');
    if (btn) btn.onclick = () => { NP.closeModal(); backToStudentHome(); };
  }

  function bindExamAnswerControls() {
    const paper = document.getElementById('exam-room-paper');

    paper.querySelectorAll('.mcq-opt').forEach((btn) => {
      btn.onclick = () => {
        const qid = btn.dataset.qid;
        const oid = btn.dataset.oid;
        const qtype = btn.dataset.qtype;
        if (qtype === 'mcq') {
          ROOM.answers[qid] = { selected: oid };
          paper.querySelectorAll(`.mcq-opt[data-qid="${qid}"]`).forEach((b) => {
            b.classList.toggle('selected', b.dataset.oid === oid);
          });
        } else {
          const cur = new Set((ROOM.answers[qid] && ROOM.answers[qid].selected_list) || []);
          if (cur.has(oid)) cur.delete(oid); else cur.add(oid);
          ROOM.answers[qid] = { selected_list: [...cur] };
          btn.classList.toggle('selected', cur.has(oid));
        }
        markAnswerChanged(qid);
      };
    });

    paper.querySelectorAll('[data-tf-qid]').forEach((btn) => {
      btn.onclick = () => {
        const qid = btn.dataset.tfQid;
        const oid = btn.dataset.tfOid;
        const val = btn.dataset.tfVal === 'true';
        const prev = (ROOM.answers[qid] && ROOM.answers[qid].choices) ? Object.assign({}, ROOM.answers[qid].choices) : {};
        prev[oid] = val;
        ROOM.answers[qid] = { choices: prev };

        const group = btn.closest('.tf-btn-group');
        group.querySelectorAll('.tf-btn').forEach((b) => {
          b.classList.remove('active-true', 'active-false');
        });
        btn.classList.add(val ? 'active-true' : 'active-false');
        markAnswerChanged(qid);
      };
    });

    paper.querySelectorAll('[data-short-qid]').forEach((inp) => {
      inp.oninput = () => {
        const clean = inp.value.replace(/[^0-9,.\-]/g, '').slice(0, 4);
        if (inp.value !== clean) inp.value = clean;
        const qid = inp.dataset.shortQid;
        ROOM.answers[qid] = { text: clean };
        const boxWrap = document.getElementById(`short-boxes-${qid}`);
        if (boxWrap) {
          const chars = clean.split('');
          boxWrap.innerHTML = [0, 1, 2, 3].map((ci) => `<div class="short-char-box ${chars[ci] ? 'filled' : ''}">${NP.esc(chars[ci] || '')}</div>`).join('');
        }
        markAnswerChanged(qid);
      };
    });

    paper.querySelectorAll('[data-essay-qid]').forEach((ta) => {
      ta.oninput = () => {
        ROOM.answers[ta.dataset.essayQid] = { text: ta.value };
        markAnswerChanged(ta.dataset.essayQid);
      };
    });

    document.querySelectorAll('[data-jump-qid]').forEach((btn) => {
      btn.onclick = () => {
        const target = document.getElementById(`qcard-${btn.dataset.jumpQid}`);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
    });

    const reFsBtn = document.getElementById('btn-re-fullscreen');
    if (reFsBtn) reFsBtn.onclick = requestFullscreenSafe;

    document.getElementById('btn-top-submit').onclick = openConfirmSubmitModal;
    document.getElementById('btn-side-submit').onclick = openConfirmSubmitModal;
  }

  function bindExamTimers() {
    const startedMs = new Date(ROOM.attempt.started_at).getTime();

    const tick = () => {
      const digits = document.getElementById('exam-timer-digits');
      const box = document.getElementById('exam-timer-box');
      if (!digits) return;

      if (ROOM.attempt.expires_at) {
        const expMs = new Date(ROOM.attempt.expires_at).getTime();
        const left = expMs - serverNowMs();
        digits.textContent = fmtCountdown(left);
        if (box) box.classList.toggle('urgent', left <= 5 * 60 * 1000);
        if (left <= 0 && !ROOM.isSubmitting) {
          NP.toast('Đã hết thời gian làm bài! Hệ thống đang tự động thu bài...', 'warn');
          submitExamNow(true);
        }
      } else {
        digits.textContent = fmtCountdown(serverNowMs() - startedMs);
      }
    };
    tick();
    ROOM.examTimer = setInterval(tick, 1000);

    ROOM.syncTimer = setInterval(() => {
      if (ROOM.dirtyQids.size > 0) flushDirtyAnswers(false);
    }, 20000);
  }

  // ===================================================================
  // 3. GIÁM SÁT CHỐNG GIAN LẬN 4 CHỈ SỐ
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
      p_question_index: null,
      p_metadata: meta
    }).catch(() => {});
  }

  function bindProctoringEvents() {
    const ac = ROOM.exam.anti_cheat_config || {};
    if (!ac.monitor_enabled) return;

    const onFsChange = () => {
      const reFsBtn = document.getElementById('btn-re-fullscreen');
      if (!document.fullscreenElement) {
        if (reFsBtn) reFsBtn.style.display = 'inline-flex';
        if (ac.require_fullscreen) {
          logProctorEvent('exit_fullscreen', 0, {});
          NP.toast('Cảnh báo: Em vừa thoát chế độ toàn màn hình. Hệ thống đã ghi nhận!', 'warn');
        }
      } else if (reFsBtn) {
        reFsBtn.style.display = 'none';
      }
    };

    const onVisChange = () => {
      if (document.hidden) {
        ROOM.hiddenAt = Date.now();
      } else if (ROOM.hiddenAt) {
        const dur = Date.now() - ROOM.hiddenAt;
        ROOM.hiddenAt = null;
        logProctorEvent('tab_hidden', dur, {});
        NP.toast(`Cảnh báo: Em vừa rời trang thi trong ${Math.max(1, Math.round(dur / 1000))} giây!`, 'error');
      }
    };

    const onBlur = () => {
      setTimeout(() => {
        if (document.hidden) return;
        const now = Date.now();
        if (now - ROOM.lastBlurAt < 2500) return;
        ROOM.lastBlurAt = now;
        logProctorEvent('window_blur', 0, {});
      }, 150);
    };

    const onKeyDown = (e) => {
      const k = (e.key || '').toUpperCase();
      const isDevShortcut =
        k === 'F12' ||
        k === 'PRINTSCREEN' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['I', 'J', 'C'].includes(k)) ||
        ((e.ctrlKey || e.metaKey) && k === 'U');
      if (isDevShortcut) {
        e.preventDefault();
        logProctorEvent('devtools_ai', 0, { key: k });
        NP.toast('Cảnh báo: Không được mở công cụ trình duyệt hoặc chụp màn hình khi đang thi!', 'error');
      }
    };

    const onContextMenu = (e) => { e.preventDefault(); };
    const onCopy = (e) => { e.preventDefault(); NP.toast('Không được sao chép nội dung đề thi.', 'warn'); };
    const onOnline = () => { NP.toast('Đã có mạng trở lại — đang đồng bộ bài làm...', 'success'); flushDirtyAnswers(true); };

    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('blur', onBlur);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('copy', onCopy);
    window.addEventListener('online', onOnline);

    ROOM.cleanupFns.push(() => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('copy', onCopy);
      window.removeEventListener('online', onOnline);
    });
  }

  // ===================================================================
  // 4. NỘP BÀI & TRANG KẾT QUẢ / XEM LẠI BÀI LÀM
  // ===================================================================
  function openConfirmSubmitModal() {
    let full = 0, partial = 0;
    ROOM.questions.forEach((q) => {
      const st = getAnswerState(q);
      if (st === 'full') full++;
      else if (st === 'partial') partial++;
    });
    const unanswered = ROOM.questions.length - full;

    NP.openModal({
      title: 'Xác nhận nộp bài kiểm tra',
      icon: 'check',
      bodyHtml: `
        <div class="info-banner ${unanswered > 0 ? 'warm' : 'success'}">
          ${NP.icon(unanswered > 0 ? 'alert' : 'check', 'ico-sm')}
          <div>
            Em đã hoàn thành <strong>${full}/${ROOM.questions.length} câu hỏi</strong>${partial > 0 ? ` (có ${partial} câu Đúng/Sai mới chọn một phần ý)` : ''}.
            ${unanswered > 0 ? ` Vẫn còn <strong>${unanswered} câu</strong> chưa hoàn thiện.` : ' Tất cả các câu đều đã có đáp án!'}
          </div>
        </div>
        <p style="font-size:13.5px; color:var(--text-sub);">Sau khi bấm <strong>Xác nhận nộp bài</strong>, hệ thống sẽ chốt đáp án và chấm điểm ngay trên máy chủ.</p>
      `,
      footerHtml: `
        <button type="button" class="btn btn-outline" onclick="window.NP.closeModal()">Làm tiếp</button>
        <button type="button" class="btn btn-primary" id="btn-confirm-submit-go">${NP.icon('check', 'ico-sm')} Xác nhận nộp bài</button>
      `
    });

    document.getElementById('btn-confirm-submit-go').onclick = () => {
      NP.closeModal();
      submitExamNow(false);
    };
  }

  async function submitExamNow(isAuto) {
    if (ROOM.isSubmitting || !ROOM.attempt) return;
    ROOM.isSubmitting = true;
    const attemptId = ROOM.attempt.id;
    const sessionTok = ROOM.attempt.session_token;
    const shortCode = ROOM.shortCode;
    const finalPayload = Object.keys(ROOM.answers).map((qid) => ({
      question_id: qid,
      student_answer: ROOM.answers[qid] || {}
    }));

    clearRoomLifecycle();
    exitFullscreenSafe();

    const app = document.getElementById('app');
    app.innerHTML = `<div class="initial-loader"><div class="spinner-ring"></div><p>${isAuto ? 'Hết giờ! Đang tự động thu bài và chấm điểm...' : 'Đang nộp bài và chấm điểm trên máy chủ...'}</p></div>`;

    try {
      const res = await NP.rpc('rpc_student_submit_exam', {
        p_token: NP.state.session.token,
        p_attempt_id: attemptId,
        p_session_token: sessionTok,
        p_final_answers: finalPayload
      });
      clearLocalDraft(attemptId);
      renderSubmittedResult(res, shortCode);
    } catch (err) {
      ROOM.isSubmitting = false;
      NP.toast(`Lỗi nộp bài: ${err.message}. Bản nháp vẫn được giữ an toàn trong máy!`, 'error');
      openLobby(shortCode);
    }
  }

  function renderSubmittedResult(res, shortCode) {
    const app = document.getElementById('app');
    const u = NP.state.session.user;
    const secScores = res.section_scores || {};
    const secEntries = Object.keys(secScores).sort().map((k) => {
      const roman = k === '1' ? 'Phần I' : k === '2' ? 'Phần II' : k === '3' ? 'Phần III' : `Phần ${k}`;
      return `<span class="badge badge-teal">${roman}: <strong>${secScores[k]} đ</strong></span>`;
    }).join(' ');

    app.innerHTML = `
      <div class="login-page">
        <div class="card" style="max-width:560px; width:100%; overflow:hidden;">
          <div style="background:linear-gradient(135deg, #07A4B5, #057E8E); color:#fff; padding:28px 24px; text-align:center;">
            <div style="width:54px; height:54px; border-radius:50%; background:rgba(255,255,255,0.2); display:inline-flex; align-items:center; justify-content:center; margin-bottom:10px;">
              ${NP.icon('check', 'ico-lg')}
            </div>
            <h1 style="font-size:22px; font-weight:800; margin-bottom:4px;">Đã nộp bài thành công!</h1>
            <p style="font-size:13px; opacity:0.9;">${NP.esc(u.full_name)} • Lớp ${NP.esc(u.class_code)} • Nộp lúc ${NP.fmtDateTime(res.submitted_at)}</p>
          </div>
          <div class="card-body" style="text-align:center; padding:26px 24px;">
            ${res.can_view_score && res.total_score !== null ? `
              <div style="font-size:13px; color:var(--text-sub); margin-bottom:4px;">Tổng điểm bài kiểm tra</div>
              <div style="font-size:44px; font-weight:800; color:var(--primary-hover); line-height:1.1; margin-bottom:12px;">
                ${res.total_score} <span style="font-size:20px; color:var(--text-muted);">/ 10</span>
              </div>
              <div style="display:flex; justify-content:center; flex-wrap:wrap; gap:8px; margin-bottom:20px;">${secEntries}</div>
            ` : `
              <div class="info-banner warm" style="text-align:left;">
                ${NP.icon('lock', 'ico-sm')}
                <div>Điểm số và đáp án đang được tạm ẩn theo quy định của giáo viên. Em sẽ xem được ngay khi hết giờ khóa đề hoặc khi thầy Phú công bố.</div>
              </div>
            `}

            ${res.auto_logout ? `
              <div class="info-banner teal" style="text-align:left;">
                ${NP.icon('shield', 'ico-sm')}
                <div><strong>Chế độ phòng máy:</strong> Tài khoản sẽ tự động đăng xuất sau <strong id="lab-logout-sec">10</strong> giây để bảo mật cho lượt thi kế tiếp.</div>
              </div>
            ` : ''}

            <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:10px; margin-top:16px;">
              ${res.can_view_answers ? `
                <button class="btn btn-primary" id="btn-res-review">${NP.icon('eye', 'ico-sm')} Xem chi tiết &amp; Lời giải</button>
              ` : ''}
              <button class="btn btn-outline" id="btn-res-home">${res.auto_logout ? 'Đăng xuất ngay' : 'Về danh sách bài thi'}</button>
            </div>
          </div>
        </div>
      </div>
    `;

    let labTimer = null;
    if (res.auto_logout) {
      let left = 10;
      labTimer = setInterval(() => {
        left--;
        const el = document.getElementById('lab-logout-sec');
        if (el) el.textContent = left;
        if (left <= 0) {
          clearInterval(labTimer);
          NP.logout();
        }
      }, 1000);
    }

    const revBtn = document.getElementById('btn-res-review');
    if (revBtn) {
      revBtn.onclick = () => {
        if (labTimer) clearInterval(labTimer);
        openAttemptReview(res.attempt_id, shortCode);
      };
    }

    document.getElementById('btn-res-home').onclick = () => {
      if (labTimer) clearInterval(labTimer);
      if (res.auto_logout) NP.logout();
      else backToStudentHome();
    };
  }

  // ===================================================================
  // 5. XEM LẠI CHI TIẾT BÀI LÀM & LỜI GIẢI GỢI Ý
  // ===================================================================
  async function openAttemptReview(attemptId, shortCode) {
    clearRoomLifecycle();
    const app = document.getElementById('app');
    app.innerHTML = `<div class="initial-loader"><div class="spinner-ring"></div><p>Đang tải chi tiết bài làm...</p></div>`;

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

  function renderReviewScreen(data, shortCode) {
    const app = document.getElementById('app');
    const items = data.items || [];
    let lastSec = null;
    const secSeq = { 1: 0, 2: 0, 3: 0, 4: 0 };

    const itemsHtml = !data.can_view_answers
      ? `<div class="empty-state"><h3>Chưa mở quyền xem lại đáp án</h3><p>Đáp án chi tiết sẽ hiển thị khi hết giờ khóa đề hoặc khi giáo viên công bố.</p></div>`
      : items.map((it) => {
          let secBanner = '';
          if (it.section_number !== lastSec) {
            lastSec = it.section_number;
            secBanner = `<div class="exam-section-title">${NP.esc(it.section_title || `PHẦN ${it.section_number}`)}</div>`;
          }
          secSeq[it.section_number] = (secSeq[it.section_number] || 0) + 1;
          const opts = orderedOptions(it);
          const stu = it.student_answer || {};
          const key = it.correct_answer;
          const keyHidden = (key === null || key === undefined);

          const statusTag = it.is_correct
            ? `<span class="badge badge-success">Đúng (+${it.earned_points} đ)</span>`
            : it.is_partial
              ? `<span class="badge badge-warm">Đúng một phần (+${it.earned_points}/${it.points} đ)</span>`
              : `<span class="badge badge-danger">Sai (0/${it.points} đ)</span>`;

          let detailHtml = '';
          if (it.q_type === 'mcq' || it.q_type === 'multi_select') {
            const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
            const stuSel = it.q_type === 'mcq' ? (stu.selected ? [stu.selected] : []) : (stu.selected_list || []);
            const keySel = keyHidden ? [] : (it.q_type === 'mcq' ? [key.correct] : (key.correct || []));
            detailHtml = `
              <div class="mcq-grid ${mcqCols(opts)}">
                ${opts.map((o, oi) => {
                  const picked = stuSel.includes(o.id);
                  const isKey = keySel.includes(o.id);
                  let cls = '';
                  if (picked && isKey) cls = 'is-correct';
                  else if (picked && !isKey) cls = 'is-wrong';
                  else if (!picked && isKey) cls = 'is-key-hint';
                  return `
                    <div class="mcq-opt ${cls}" style="cursor:default;">
                      <span class="mcq-opt-label">${letters[oi] || o.id}.</span>
                      <div class="q-content" style="flex:1;">${renderHtml(o.text)}</div>
                    </div>
                  `;
                }).join('')}
              </div>
            `;
          } else if (it.q_type === 'true_false') {
            const subLetters = ['a', 'b', 'c', 'd'];
            const stuChoices = stu.choices || {};
            detailHtml = `
              <div class="tf-list">
                ${opts.map((o, oi) => {
                  const k = String(o.id).toLowerCase();
                  const sv = stuChoices[k];
                  const kv = keyHidden ? undefined : key[k];
                  const match = (sv !== undefined && kv !== undefined && sv === kv);
                  return `
                    <div class="tf-row">
                      <div class="tf-text-wrap">
                        <span class="tf-opt-label">${subLetters[oi] || k})</span>
                        <div class="q-content" style="flex:1;">${renderHtml(o.text)}</div>
                      </div>
                      <div style="display:flex; gap:6px; align-items:center; flex-shrink:0;">
                        <span class="badge ${sv === undefined ? 'badge-gray' : match ? 'badge-success' : 'badge-danger'}">
                          Chọn: ${sv === true ? 'Đúng' : sv === false ? 'Sai' : 'Bỏ trống'}
                        </span>
                        ${!keyHidden && kv !== undefined ? `<span class="badge badge-teal">Đáp án: ${kv ? 'Đúng' : 'Sai'}</span>` : ''}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            `;
          } else if (it.q_type === 'short_answer') {
            detailHtml = `
              <div style="margin-top:10px; display:flex; flex-wrap:wrap; gap:10px; align-items:center;">
                <span class="badge ${it.is_correct ? 'badge-success' : 'badge-danger'}" style="font-size:13px;">
                  Em điền: <strong class="code-mono">${NP.esc(stu.text || '(Bỏ trống)')}</strong>
                </span>
                ${!keyHidden && key.accepted ? `
                  <span class="badge badge-teal" style="font-size:13px;">
                    Đáp án đúng: <strong class="code-mono">${NP.esc(key.accepted.join(' hoặc '))}</strong>
                  </span>
                ` : ''}
              </div>
            `;
          }

          return `
            ${secBanner}
            <div class="q-block">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
                <span class="q-num-label">Câu ${secSeq[it.section_number]}.</span>
                ${statusTag}
              </div>
              <div class="q-stem q-content">${renderHtml(it.content_md)}</div>
              ${detailHtml}
              ${keyHidden && !it.is_correct ? `
                <div style="margin-top:8px; font-size:12.5px; color:var(--accent-warm-text);">Đáp án đúng của câu làm sai được ẩn theo cấu hình của giáo viên để em tự suy nghĩ lại.</div>
              ` : ''}
              ${it.explanation_md ? `
                <div style="margin-top:10px; padding:10px 14px; border-radius:10px; background:var(--bg-soft-light); border:1px solid var(--bg-soft); font-size:13.5px;">
                  <strong style="color:var(--primary-hover);">Lời giải gợi ý:</strong>
                  <div class="q-content" style="margin-top:4px;">${renderHtml(it.explanation_md)}</div>
                </div>
              ` : ''}
            </div>
          `;
        }).join('');

    app.innerHTML = `
      <div class="app-layout">
        <header class="topbar">
          <div class="topbar-left">
            <button class="btn btn-outline btn-sm" id="btn-rev-back">← Quay lại</button>
            <div>
              <div class="topbar-title">Xem lại bài làm: ${NP.esc(data.exam_title)}</div>
              <div class="topbar-subtitle">Nộp lúc ${NP.fmtDateTime(data.submitted_at)}</div>
            </div>
          </div>
          <div class="topbar-right">
            ${data.can_view_score && data.total_score !== null
              ? `<span class="badge badge-teal" style="font-size:14px; padding:6px 14px;">Điểm: <strong>${data.total_score} / 10</strong></span>`
              : ''}
          </div>
        </header>

        <main class="main-content" style="max-width:960px;">
          ${data.teacher_comment ? `
            <div class="info-banner teal">
              ${NP.icon('edit', 'ico-sm')}
              <div><strong>Nhận xét của thầy Phú:</strong> ${NP.esc(data.teacher_comment)}</div>
            </div>
          ` : ''}
          <div class="exam-paper" id="review-paper">${itemsHtml}</div>
        </main>
      </div>
    `;

    NP.renderMath(document.getElementById('review-paper'));
    document.getElementById('btn-rev-back').onclick = () => {
      if (shortCode) openLobby(shortCode);
      else backToStudentHome();
    };
  }

  NP.Modules.takeExam = {
    openLobby,
    openAttemptReview
  };
})();
