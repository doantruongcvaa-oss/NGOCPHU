// =====================================================================
// HỆ THỐNG KIỂM TRA TRỰC TUYẾN NGỌC PHÚ — BƯỚC 2D (module-monitor.js)
// Giám thị trực tiếp, Can thiệp phòng thi, Xem bài chi tiết (Đề gốc/Đảo),
// Thống kê phổ điểm & Xuất bảng điểm Excel chuẩn 100% thứ tự STT vnEdu
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const MON = {
    exams: [],
    selectedExamId: null,
    selectedClassId: 'all',
    statusFilter: 'all', // 'all' | 'in_progress' | 'submitted' | 'not_started' | 'flagged'
    search: '',
    autoRefresh: false,
    refreshTimer: null,
    data: null,
    container: null
  };

  function stopAutoRefresh() {
    if (MON.refreshTimer) {
      clearInterval(MON.refreshTimer);
      MON.refreshTimer = null;
    }
  }

  function fmtDuration(sec) {
    if (sec === null || sec === undefined) return '—';
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m > 0 ? `${m}p ${String(r).padStart(2, '0')}s` : `${r}s`;
  }

  function totalWarnings(r) {
    return (Number(r.exit_fullscreen_count) || 0)
      + (Number(r.tab_switch_count) || 0)
      + (Number(r.blur_focus_count) || 0)
      + (Number(r.devtools_ai_count) || 0);
  }

  function renderHtml(md) {
    if (NP.renderContentHtml) return NP.renderContentHtml(md);
    return NP.esc(md || '').replace(/\n/g, '<br/>');
  }

  async function render(container) {
    MON.container = container;
    stopAutoRefresh();

    if (NP.state.selectedMonitorExamId) {
      MON.selectedExamId = NP.state.selectedMonitorExamId;
      NP.state.selectedMonitorExamId = null;
    }

    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 12px;"></div><p>Đang tải dữ liệu giám thị và bảng điểm...</p></div></div>`;

    try {
      const res = await NP.rpc('rpc_teacher_list_exams', { p_token: NP.state.session.token });
      MON.exams = res.exams || [];
      if (MON.exams.length === 0) {
        container.innerHTML = `
          <div class="card"><div class="empty-state">
            <div class="empty-ico">${NP.icon('chart', 'ico-lg')}</div>
            <h3>Chưa có đề thi nào để giám sát</h3>
            <p>Thầy hãy tạo và xuất bản đề thi ở mục <strong>Kho đề &amp; Soạn đề</strong> trước, sau đó quay lại đây để theo dõi phòng thi và xuất bảng điểm.</p>
          </div></div>
        `;
        return;
      }

      if (!MON.selectedExamId || !MON.exams.some((e) => e.id === MON.selectedExamId)) {
        MON.selectedExamId = MON.exams[0].id;
      }

      await loadMonitorData();
      renderMonitorUI(container);
      if (MON.autoRefresh) startAutoRefresh();
    } catch (err) {
      NP.toast(err.message, 'error');
    }
  }

  async function loadMonitorData() {
    if (!MON.selectedExamId) return;
    MON.data = await NP.rpc('rpc_teacher_get_exam_monitor_and_results', {
      p_token: NP.state.session.token,
      p_exam_id: MON.selectedExamId,
      p_class_id: MON.selectedClassId === 'all' ? null : MON.selectedClassId
    });
  }

  function startAutoRefresh() {
    stopAutoRefresh();
    MON.refreshTimer = setInterval(async () => {
      if (NP.state.teacherTab !== 'monitor' || !document.getElementById('mon-table-body')) {
        stopAutoRefresh();
        return;
      }
      try {
        await loadMonitorData();
        renderMonitorUI(MON.container);
      } catch (e) {}
    }, 15000);
  }

  function getFilteredRows() {
    const rows = (MON.data && MON.data.rows) || [];
    const q = NP.removeAccents(MON.search.trim());
    return rows.filter((r) => {
      if (MON.statusFilter === 'in_progress' && r.attempt_status !== 'in_progress') return false;
      if (MON.statusFilter === 'submitted' && !['submitted', 'graded', 'force_submitted'].includes(r.attempt_status)) return false;
      if (MON.statusFilter === 'not_started' && r.attempt_status !== 'not_started') return false;
      if (MON.statusFilter === 'flagged' && totalWarnings(r) === 0 && !r.speed_anomaly_flag) return false;
      if (q) {
        const hay = NP.removeAccents(`${r.full_name} ${r.vnedu_code} ${r.class_code}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderMonitorUI(container) {
    const ex = (MON.data && MON.data.exam) || {};
    const allRows = (MON.data && MON.data.rows) || [];
    const filtered = getFilteredRows();

    const inProg = allRows.filter((r) => r.attempt_status === 'in_progress').length;
    const doneRows = allRows.filter((r) => ['submitted', 'graded', 'force_submitted'].includes(r.attempt_status));
    const notStarted = allRows.filter((r) => r.attempt_status === 'not_started').length;
    const flagged = allRows.filter((r) => totalWarnings(r) > 0 || r.speed_anomaly_flag).length;

    const scores = doneRows.map((r) => Number(r.total_score)).filter((n) => !isNaN(n));
    const avgScore = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : '—';
    const maxScore = scores.length ? Math.max(...scores).toFixed(2) : '—';

    // Phổ điểm 4 mức
    const cntGioi = scores.filter((s) => s >= 8.0).length;
    const cntKha = scores.filter((s) => s >= 6.5 && s < 8.0).length;
    const cntDat = scores.filter((s) => s >= 5.0 && s < 6.5).length;
    const cntYeu = scores.filter((s) => s < 5.0).length;
    const pct = (n) => (scores.length ? Math.round((n / scores.length) * 100) : 0);

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Giám thị trực tiếp &amp; Bảng điểm vnEdu</h1>
          <p class="page-sub">Theo dõi phòng thi theo thời gian thực, xử lý sự cố, xem chi tiết bài làm và xuất bảng điểm đúng thứ tự STT gốc.</p>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-soft btn-sm" id="btn-mon-regrade">${NP.icon('refresh', 'ico-sm')} Chấm lại hàng loạt</button>
          <button class="btn ${ex.results_published_manually ? 'btn-warm' : 'btn-outline'} btn-sm" id="btn-mon-publish">
            ${NP.icon(ex.results_published_manually ? 'unlock' : 'lock', 'ico-sm')}
            ${ex.results_published_manually ? 'Đang mở công bố điểm' : 'Công bố điểm ngay'}
          </button>
          <button class="btn btn-primary btn-sm" id="btn-mon-export-excel">${NP.icon('download', 'ico-sm')} Xuất Excel chuẩn vnEdu</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px;">
        <div class="card-body" style="padding:14px 18px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px;">
          <div style="display:flex; flex-wrap:wrap; align-items:center; gap:10px; flex:1;">
            <label style="font-weight:700; font-size:13px; white-space:nowrap;">Chọn đề thi:</label>
            <select id="mon-exam-select" class="form-control" style="max-width:420px;">
              ${MON.exams.map((e) => `
                <option value="${e.id}" ${e.id === MON.selectedExamId ? 'selected' : ''}>
                  ${NP.esc(e.title)} (${NP.esc(e.short_code)}) — ${e.submitted_count} bài nộp
                </option>
              `).join('')}
            </select>
          </div>
          <div style="display:flex; align-items:center; gap:10px;">
            <label style="display:inline-flex; align-items:center; gap:6px; font-size:13px; font-weight:600; cursor:pointer; color:var(--primary-hover);">
              <input type="checkbox" id="chk-mon-auto" ${MON.autoRefresh ? 'checked' : ''} style="accent-color:var(--primary); width:16px; height:16px;" />
              Tự cập nhật mỗi 15 giây
            </label>
            <button class="btn btn-outline btn-sm" id="btn-mon-refresh">${NP.icon('refresh', 'ico-sm')} Làm mới</button>
          </div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-ico teal">${NP.icon('play', 'ico-lg')}</div>
          <div><div class="stat-num">${inProg}</div><div class="stat-label">Đang làm bài</div></div>
        </div>
        <div class="stat-card">
          <div class="stat-ico success">${NP.icon('check', 'ico-lg')}</div>
          <div><div class="stat-num">${doneRows.length} / ${allRows.length}</div><div class="stat-label">Đã nộp bài (Chưa vào: ${notStarted})</div></div>
        </div>
        <div class="stat-card">
          <div class="stat-ico warm">${NP.icon('chart', 'ico-lg')}</div>
          <div><div class="stat-num">${avgScore}</div><div class="stat-label">Điểm TB (Cao nhất: ${maxScore})</div></div>
        </div>
        <div class="stat-card">
          <div class="stat-ico danger">${NP.icon('alert', 'ico-lg')}</div>
          <div><div class="stat-num">${flagged}</div><div class="stat-label">Bài có cảnh báo giám sát</div></div>
        </div>
      </div>

      ${scores.length > 0 ? `
        <div class="card" style="margin-bottom:16px;">
          <div class="card-body" style="padding:14px 18px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
              <strong style="font-size:13.5px;">Phổ điểm nhanh (${scores.length} bài đã chấm)</strong>
              <div style="display:flex; gap:10px; font-size:12.5px; flex-wrap:wrap;">
                <span class="badge badge-success">Giỏi (≥8): ${cntGioi} (${pct(cntGioi)}%)</span>
                <span class="badge badge-teal">Khá (6.5–7.9): ${cntKha} (${pct(cntKha)}%)</span>
                <span class="badge badge-warm">Đạt (5.0–6.4): ${cntDat} (${pct(cntDat)}%)</span>
                <span class="badge badge-danger">Chưa đạt (&lt;5): ${cntYeu} (${pct(cntYeu)}%)</span>
              </div>
            </div>
            <div style="height:12px; border-radius:999px; overflow:hidden; display:flex; background:#EEF5F8;">
              <div style="width:${pct(cntGioi)}%; background:var(--success);" title="Giỏi: ${cntGioi}"></div>
              <div style="width:${pct(cntKha)}%; background:var(--primary);" title="Khá: ${cntKha}"></div>
              <div style="width:${pct(cntDat)}%; background:#F59E0B;" title="Đạt: ${cntDat}"></div>
              <div style="width:${pct(cntYeu)}%; background:var(--danger);" title="Chưa đạt: ${cntYeu}"></div>
            </div>
          </div>
        </div>
      ` : ''}

      <div class="class-pills">
        <button class="class-pill ${MON.selectedClassId === 'all' ? 'active' : ''}" data-mon-cid="all">
          Tất cả các lớp
        </button>
        ${(NP.state.classes || []).map((c) => `
          <button class="class-pill ${MON.selectedClassId === c.id ? 'active' : ''}" data-mon-cid="${c.id}">
            Lớp ${NP.esc(c.code)} <span class="pill-count">${c.active_count}</span>
          </button>
        `).join('')}
      </div>

      <div class="card">
        <div class="card-header">
          <div class="toolbar-left">
            <div class="input-with-icon search-box">
              <span class="left-ico">${NP.icon('search', 'ico-sm')}</span>
              <input id="mon-search" class="form-control has-left" type="text" value="${NP.esc(MON.search)}" placeholder="Tìm họ tên hoặc mã vnEdu..." />
            </div>
            <select id="mon-status-filter" class="form-control" style="width:auto;">
              <option value="all" ${MON.statusFilter === 'all' ? 'selected' : ''}>Tất cả trạng thái</option>
              <option value="in_progress" ${MON.statusFilter === 'in_progress' ? 'selected' : ''}>Đang làm bài</option>
              <option value="submitted" ${MON.statusFilter === 'submitted' ? 'selected' : ''}>Đã nộp bài</option>
              <option value="not_started" ${MON.statusFilter === 'not_started' ? 'selected' : ''}>Chưa vào thi</option>
              <option value="flagged" ${MON.statusFilter === 'flagged' ? 'selected' : ''}>Có cảnh báo giám sát</option>
            </select>
          </div>
          <div style="font-size:13px; color:var(--text-sub);">
            Hiển thị <strong>${filtered.length}</strong> học sinh (đúng thứ tự STT sổ điểm)
          </div>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:58px;">STT</th>
                <th>Lớp</th>
                <th>Mã vnEdu</th>
                <th>Họ và tên</th>
                <th>Trạng thái</th>
                <th>Tiến độ / Thời gian</th>
                <th>Điểm</th>
                <th>Giám sát (4 chỉ số)</th>
                <th style="text-align:right;">Can thiệp &amp; Xem bài</th>
              </tr>
            </thead>
            <tbody id="mon-table-body">
              ${filtered.length === 0 ? `
                <tr><td colspan="9" style="text-align:center; padding:34px; color:var(--text-muted);">Không có học sinh phù hợp bộ lọc.</td></tr>
              ` : filtered.map((r) => {
                const warns = totalWarnings(r);
                const isDone = ['submitted', 'graded', 'force_submitted'].includes(r.attempt_status);
                const isDoing = r.attempt_status === 'in_progress';
                const stBadge = isDoing
                  ? `<span class="badge badge-teal">Đang thi</span>`
                  : r.attempt_status === 'force_submitted'
                    ? `<span class="badge badge-warm">Đã thu bài</span>`
                    : isDone
                      ? `<span class="badge badge-success">Đã nộp</span>`
                      : `<span class="badge badge-gray">Chưa vào</span>`;

                const warnHtml = !r.attempt_id
                  ? `<span style="color:var(--text-muted);">—</span>`
                  : (warns === 0 && !r.speed_anomaly_flag)
                    ? `<span class="badge badge-success">Sạch (0)</span>`
                    : `<span class="badge badge-danger" title="Thoát FS: ${r.exit_fullscreen_count} | Đổi tab: ${r.tab_switch_count} | Mất focus: ${r.blur_focus_count} | AI/Dev: ${r.devtools_ai_count}">
                         ${warns} cảnh báo${r.speed_anomaly_flag ? ' • Rất nhanh' : ''}
                       </span>`;

                return `
                  <tr class="${warns >= 3 ? 'row-locked' : ''}">
                    <td><strong>${r.order_index}</strong></td>
                    <td><span class="badge badge-teal">${NP.esc(r.class_code)}</span></td>
                    <td><span class="code-mono">${NP.esc(r.vnedu_code)}</span></td>
                    <td><strong>${NP.esc(r.full_name)}</strong></td>
                    <td>${stBadge}</td>
                    <td style="font-size:12.5px; color:var(--text-sub);">
                      ${r.attempt_id
                        ? `<strong>${r.answered_count || 0}/${ex.question_count || 0}</strong> câu • ${fmtDuration(r.duration_seconds)}${r.extra_minutes > 0 ? ` <span class="badge badge-warm">+${r.extra_minutes}p</span>` : ''}`
                        : '—'}
                    </td>
                    <td>
                      ${isDone && r.total_score !== null
                        ? `<strong style="font-size:15px; color:var(--primary-hover);">${Number(r.total_score).toFixed(2).replace(/\.00$/, '')}</strong>`
                        : `<span style="color:var(--text-muted);">—</span>`}
                    </td>
                    <td>${warnHtml}</td>
                    <td style="text-align:right;">
                      ${r.attempt_id ? `
                        <div class="action-row">
                          <button class="btn-icon" data-mon-view="${r.attempt_id}" title="Xem chi tiết bài làm &amp; Nhật ký giám sát">${NP.icon('eye', 'ico-sm')}</button>
                          ${isDoing ? `<button class="btn-icon warn" data-mon-act="add_minutes" data-aid="${r.attempt_id}" data-name="${NP.esc(r.full_name)}" title="Cộng thêm thời gian làm bài">${NP.icon('clock', 'ico-sm')}</button>` : ''}
                          ${isDoing ? `<button class="btn-icon danger" data-mon-act="force_submit" data-aid="${r.attempt_id}" data-name="${NP.esc(r.full_name)}" title="Thu bài &amp; chấm điểm ngay">${NP.icon('lock', 'ico-sm')}</button>` : ''}
                          <button class="btn-icon danger" data-mon-act="reset_attempt" data-aid="${r.attempt_id}" data-name="${NP.esc(r.full_name)}" title="Hủy lượt thi để cho học sinh làm lại">${NP.icon('refresh', 'ico-sm')}</button>
                        </div>
                      ` : `<span style="font-size:12px; color:var(--text-muted);">Chưa có bài</span>`}
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    // Gắn sự kiện điều khiển
    document.getElementById('mon-exam-select').onchange = async (e) => {
      MON.selectedExamId = e.target.value;
      await loadMonitorData();
      renderMonitorUI(container);
    };

    document.getElementById('chk-mon-auto').onchange = (e) => {
      MON.autoRefresh = e.target.checked;
      if (MON.autoRefresh) startAutoRefresh();
      else stopAutoRefresh();
    };

    document.getElementById('btn-mon-refresh').onclick = async () => {
      await loadMonitorData();
      renderMonitorUI(container);
      NP.toast('Đã cập nhật dữ liệu mới nhất.', 'info');
    };

    document.getElementById('btn-mon-regrade').onclick = async () => {
      if (!confirm('Chấm lại toàn bộ bài đã nộp của đề này?')) return;
      try {
        const res = await NP.rpc('rpc_teacher_regrade_exam', {
          p_token: NP.state.session.token,
          p_exam_id: MON.selectedExamId
        });
        NP.toast(`Đã chấm lại thành công ${res.regraded_count} bài!`, 'success');
        await loadMonitorData();
        renderMonitorUI(container);
      } catch (err) {
        NP.toast(err.message, 'error');
      }
    };

    document.getElementById('btn-mon-publish').onclick = async () => {
      const nextPub = !ex.results_published_manually;
      try {
        await NP.rpc('rpc_teacher_publish_results', {
          p_token: NP.state.session.token,
          p_exam_id: MON.selectedExamId,
          p_publish: nextPub
        });
        NP.toast(nextPub ? 'Đã công bố điểm & đáp án cho học sinh!' : 'Đã tắt công bố thủ công.', 'success');
        await loadMonitorData();
        renderMonitorUI(container);
      } catch (err) {
        NP.toast(err.message, 'error');
      }
    };

    document.getElementById('btn-mon-export-excel').onclick = () => exportResultsExcel(ex, allRows);

    container.querySelectorAll('[data-mon-cid]').forEach((btn) => {
      btn.onclick = async () => {
        MON.selectedClassId = btn.dataset.monCid;
        await loadMonitorData();
        renderMonitorUI(container);
      };
    });

    document.getElementById('mon-search').oninput = (e) => {
      MON.search = e.target.value;
      renderMonitorUI(container);
      const inp = document.getElementById('mon-search');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };

    document.getElementById('mon-status-filter').onchange = (e) => {
      MON.statusFilter = e.target.value;
      renderMonitorUI(container);
    };

    container.querySelectorAll('[data-mon-view]').forEach((btn) => {
      btn.onclick = () => openAttemptDetailModal(btn.dataset.monView);
    });

    container.querySelectorAll('[data-mon-act]').forEach((btn) => {
      btn.onclick = () => handleProctorAction(btn.dataset.aid, btn.dataset.monAct, btn.dataset.name);
    });
  }

  // ===================================================================
  // 2. CAN THIỆP KHẨN CẤP CỦA GIÁM THỊ (CỘNG PHÚT / THU BÀI / THI LẠI)
  // ===================================================================
  async function handleProctorAction(attemptId, action, studentName) {
    let val = null;
    if (action === 'add_minutes') {
      const inp = prompt(`Cộng thêm bao nhiêu phút cho em ${studentName}?`, '5');
      if (inp === null) return;
      val = String(Math.max(1, parseInt(inp, 10) || 5));
    } else if (action === 'force_submit') {
      if (!confirm(`Thu bài và chấm điểm ngay bài đang làm của em ${studentName}?`)) return;
    } else if (action === 'reset_attempt') {
      if (!confirm(`Xóa lượt thi này để em ${studentName} được vào làm lại từ đầu?`)) return;
    }

    try {
      const res = await NP.rpc('rpc_teacher_proctor_action', {
        p_token: NP.state.session.token,
        p_attempt_id: attemptId,
        p_action: action,
        p_value: val
      });
      NP.toast(res.message || 'Thao tác thành công.', 'success');
      await loadMonitorData();
      renderMonitorUI(MON.container);
    } catch (err) {
      NP.toast(err.message, 'error');
    }
  }

  // ===================================================================
  // 3. MODAL XEM CHI TIẾT BÀI LÀM (ĐỀ ĐẢO / ĐỀ GỐC + NHẬT KÝ GIÁM SÁT)
  // ===================================================================
  async function openAttemptDetailModal(attemptId) {
    NP.openModal({
      title: 'Đang tải chi tiết bài làm...',
      icon: 'eye',
      size: 'lg',
      bodyHtml: `<div style="text-align:center; padding:30px;"><div class="spinner-ring" style="margin:0 auto;"></div></div>`
    });

    try {
      const detail = await NP.rpc('rpc_teacher_get_attempt_detail', {
        p_token: NP.state.session.token,
        p_attempt_id: attemptId
      });
      renderAttemptDetailContent(detail, 'snapshot');
    } catch (err) {
      NP.closeModal();
      NP.toast(err.message, 'error');
    }
  }

  function renderAttemptDetailContent(detail, orderMode) {
    const st = detail.student || {};
    const att = detail.attempt || {};
    const logs = detail.proctoring_logs || [];
    const items = [...(detail.items || [])].sort((a, b) =>
      orderMode === 'original'
        ? (a.section_number - b.section_number) || (a.original_order - b.original_order)
        : (a.snapshot_order - b.snapshot_order)
    );

    const eventLabel = {
      exit_fullscreen: 'Thoát toàn màn hình',
      tab_hidden: 'Rời trang / Chuyển tab',
      window_blur: 'Mất tiêu điểm cửa sổ',
      devtools_ai: 'Phím tắt DevTools / Chụp ảnh'
    };

    const logsHtml = logs.length === 0
      ? `<div style="font-size:13px; color:var(--success); font-weight:600;">Không ghi nhận cảnh báo giám sát nào.</div>`
      : `<div style="max-height:150px; overflow-y:auto; display:flex; flex-direction:column; gap:5px;">
          ${logs.map((lg) => `
            <div style="font-size:12.5px; padding:6px 10px; background:var(--danger-bg); border-radius:8px; color:var(--danger); display:flex; justify-content:space-between;">
              <span><strong>${NP.esc(eventLabel[lg.event_type] || lg.event_type)}</strong>${lg.duration_ms > 0 ? ` (${Math.max(1, Math.round(lg.duration_ms / 1000))} giây)` : ''}</span>
              <span>${NP.fmtDateTime(lg.created_at)}</span>
            </div>
          `).join('')}
        </div>`;

    const itemsHtml = items.map((it, i) => {
      const stu = it.student_answer || {};
      const key = it.correct_answer || {};
      let stuText = 'Bỏ trống', keyText = '—';
      if (it.q_type === 'mcq') {
        stuText = stu.selected || 'Bỏ trống';
        keyText = key.correct || '—';
      } else if (it.q_type === 'multi_select') {
        stuText = (stu.selected_list || []).join(', ') || 'Bỏ trống';
        keyText = (key.correct || []).join(', ') || '—';
      } else if (it.q_type === 'true_false') {
        const ch = stu.choices || {};
        stuText = ['a', 'b', 'c', 'd'].map((k) => `${k}:${ch[k] === true ? 'Đ' : ch[k] === false ? 'S' : '-'}`).join(' ');
        keyText = ['a', 'b', 'c', 'd'].map((k) => `${k}:${key[k] === true ? 'Đ' : key[k] === false ? 'S' : '-'}`).join(' ');
      } else {
        stuText = stu.text || 'Bỏ trống';
        keyText = (key.accepted || []).join(' | ') || '—';
      }

      return `
        <div class="q-block" style="padding:12px 14px; margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px; flex-wrap:wrap;">
            <strong style="color:var(--primary-hover);">
              ${orderMode === 'original' ? `Đề gốc #${it.original_order}` : `Đề đảo #${it.snapshot_order}`} (Phần ${it.section_number})
            </strong>
            <span class="badge ${it.is_correct ? 'badge-success' : it.is_partial ? 'badge-warm' : 'badge-danger'}">
              +${it.earned_points} / ${it.points} đ
            </span>
          </div>
          <div class="q-content" style="font-size:13.5px; margin-bottom:8px;">${renderHtml(it.content_md)}</div>
          <div style="display:flex; flex-wrap:wrap; gap:10px; font-size:12.5px;">
            <span class="badge ${it.is_correct ? 'badge-success' : 'badge-danger'}">HS chọn: <strong class="code-mono">${NP.esc(stuText)}</strong></span>
            <span class="badge badge-teal">Đáp án: <strong class="code-mono">${NP.esc(keyText)}</strong></span>
          </div>
        </div>
      `;
    }).join('');

    NP.openModal({
      title: `Bài làm: ${st.full_name} (${st.class_code}) — ${att.total_score ?? 'Chưa chấm'} điểm`,
      icon: 'eye',
      size: 'lg',
      bodyHtml: `
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; gap:10px; margin-bottom:14px; padding:10px 14px; background:var(--bg-main); border-radius:10px; border:1px solid var(--border); font-size:13px;">
          <div>Mã vnEdu: <strong class="code-mono">${NP.esc(st.vnedu_code)}</strong> • STT: <strong>${st.order_index}</strong></div>
          <div>Nộp lúc: <strong>${NP.fmtDateTime(att.submitted_at)}</strong></div>
        </div>

        <div style="margin-bottom:14px;">
          <label class="form-label">Nhật ký giám sát phòng thi (${logs.length} sự kiện)</label>
          ${logsHtml}
        </div>

        <div class="form-group">
          <label class="form-label">Nhận xét của giáo viên gửi học sinh</label>
          <div style="display:flex; gap:8px;">
            <input id="det-comment-inp" class="form-control" value="${NP.esc(att.teacher_comment || '')}" placeholder="Nhập nhận xét ngắn gọn..." />
            <button class="btn btn-soft btn-sm" id="btn-save-det-comment">${NP.icon('check', 'ico-sm')} Lưu</button>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <strong style="font-size:14px;">Chi tiết từng câu hỏi</strong>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-sm ${orderMode === 'snapshot' ? 'btn-primary' : 'btn-outline'}" id="btn-ord-snap">Thứ tự Đề đảo</button>
            <button class="btn btn-sm ${orderMode === 'original' ? 'btn-primary' : 'btn-outline'}" id="btn-ord-orig">Thứ tự Đề gốc</button>
          </div>
        </div>

        <div id="det-items-wrap">${itemsHtml}</div>
      `,
      footerHtml: `<button class="btn btn-outline" onclick="window.NP.closeModal()">Đóng</button>`
    });

    NP.renderMath(document.getElementById('det-items-wrap'));

    document.getElementById('btn-ord-snap').onclick = () => renderAttemptDetailContent(detail, 'snapshot');
    document.getElementById('btn-ord-orig').onclick = () => renderAttemptDetailContent(detail, 'original');
    document.getElementById('btn-save-det-comment').onclick = async () => {
      const cmt = document.getElementById('det-comment-inp').value.trim();
      try {
        await NP.rpc('rpc_teacher_proctor_action', {
          p_token: NP.state.session.token,
          p_attempt_id: att.id,
          p_action: 'comment',
          p_value: cmt
        });
        att.teacher_comment = cmt;
        NP.toast('Đã lưu nhận xét cho học sinh!', 'success');
      } catch (err) {
        NP.toast(err.message, 'error');
      }
    };
  }

  // ===================================================================
  // 4. XUẤT BẢNG ĐIỂM EXCEL CHUẨN 100% THỨ TỰ STT GỐC SỔ ĐIỂM VNEDU
  // ===================================================================
  function exportResultsExcel(exam, rows) {
    if (typeof window.XLSX === 'undefined') {
      return NP.toast('Thư viện xuất Excel chưa tải xong, thầy thử lại sau 2 giây.', 'warn');
    }
    if (!rows || rows.length === 0) {
      return NP.toast('Không có dữ liệu học sinh để xuất Excel.', 'warn');
    }

    const wb = window.XLSX.utils.book_new();
    const byClass = {};
    rows.forEach((r) => {
      const code = r.class_code || 'Khac';
      if (!byClass[code]) byClass[code] = [];
      byClass[code].push(r);
    });

    Object.keys(byClass).sort().forEach((classCode) => {
      // Bảo toàn tuyệt đối thứ tự STT gốc (order_index tăng dần)
      const clsRows = byClass[classCode].sort((a, b) => a.order_index - b.order_index);
      const sheetData = clsRows.map((r) => {
        const sc = r.section_scores || {};
        const isDone = ['submitted', 'graded', 'force_submitted'].includes(r.attempt_status);
        return {
          'STT': r.order_index,
          'Mã học sinh (vnEdu)': r.vnedu_code,
          'Họ và tên đệm': r.last_name,
          'Tên': r.first_name,
          'Ngày sinh': r.dob_text,
          'Lớp': r.class_code,
          'Điểm tổng': isDone && r.total_score !== null ? Number(r.total_score) : '',
          'Điểm Phần I': sc['1'] !== undefined ? Number(sc['1']) : '',
          'Điểm Phần II': sc['2'] !== undefined ? Number(sc['2']) : '',
          'Điểm Phần III': sc['3'] !== undefined ? Number(sc['3']) : '',
          'Trạng thái': isDone ? 'Đã nộp' : r.attempt_status === 'in_progress' ? 'Đang thi' : 'Vắng / Chưa thi',
          'Thời gian làm': r.attempt_id ? fmtDuration(r.duration_seconds) : '',
          'Cảnh báo giám sát': r.attempt_id ? totalWarnings(r) : 0,
          'Nhận xét': r.teacher_comment || ''
        };
      });
      const ws = window.XLSX.utils.json_to_sheet(sheetData);
      window.XLSX.utils.book_append_sheet(wb, ws, classCode.slice(0, 31));
    });

    const safeTitle = String(exam.short_code || 'BangDiem').replace(/[^a-zA-Z0-9_-]/g, '');
    const suffix = MON.selectedClassId === 'all' ? 'TatCaLop' : (Object.keys(byClass)[0] || 'Lop');
    window.XLSX.writeFile(wb, `BangDiem_vnEdu_${safeTitle}_${suffix}.xlsx`);
    NP.toast('Đã xuất file bảng điểm Excel chuẩn thứ tự STT vnEdu!', 'success');
  }

  NP.Modules.monitor = { render };
})();
