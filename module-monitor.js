// =====================================================================
// THẦY PHÚ VẬT LÝ — ĐỢT 4.2: module-monitor.js (V3)
// - Giám thị trực tiếp (Auto-refresh 15s + Can thiệp cộng phút/thu bài/thi lại)
// - Phân tích ma trận câu hỏi (Top câu học sinh sai nhiều nhất)
// - Xuất PDF hàng loạt: 1 em / 1 lớp / nhiều lớp (mỗi em 1 trang trong 1 file)
// - Xuất Excel chuẩn 100% STT sổ điểm vnEdu & Đẩy bảng điểm lên Google Sheets
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const MON = {
    exams: [],
    selectedExamId: null,
    subTab: 'monitor', // 'monitor' | 'analysis'
    selectedClassId: 'all',
    statusFilter: 'all',
    search: '',
    autoRefresh: false,
    refreshTimer: null,
    data: null,
    analysisItems: null,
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

  // ===================================================================
  // 1. ĐIỂM VÀO CHÍNH & TẢI DỮ LIỆU
  // ===================================================================
  async function render(container) {
    MON.container = container;
    stopAutoRefresh();

    if (NP.state.selectedMonitorExamId) {
      MON.selectedExamId = NP.state.selectedMonitorExamId;
      NP.state.selectedMonitorExamId = null;
    }

    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 12px;"></div><p>Đang tải dữ liệu giám thị &amp; bảng điểm...</p></div></div>`;

    try {
      const res = await NP.rpc('rpc_teacher_list_exams', { p_token: NP.state.session.token });
      MON.exams = res.exams || [];
      if (!MON.exams.length) {
        NP.setGhostFooterActions('');
        container.innerHTML = `
          <div class="card"><div class="empty-state">
            <div class="empty-ico">${NP.icon('chart', 'ico-lg')}</div>
            <h3>Chưa có đề thi nào để theo dõi</h3>
            <p>Thầy hãy tạo và xuất bản đề thi ở mục <strong>Kho đề &amp; Soạn đề</strong> trước, sau đó quay lại đây để giám sát, xuất PDF bài làm và bảng điểm vnEdu.</p>
          </div></div>`;
        return;
      }

      if (!MON.selectedExamId || !MON.exams.some((e) => e.id === MON.selectedExamId)) {
        MON.selectedExamId = MON.exams[0].id;
      }

      await loadMonitorData();
      if (MON.subTab === 'analysis') await loadItemAnalysis();
      renderMonitorShell(container);
      if (MON.autoRefresh && MON.subTab === 'monitor') startAutoRefresh();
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

  async function loadItemAnalysis() {
    if (!MON.selectedExamId) return;
    const res = await NP.rpc('rpc_teacher_get_item_analysis', {
      p_token: NP.state.session.token,
      p_exam_id: MON.selectedExamId
    });
    MON.analysisItems = res.items || [];
  }

  function startAutoRefresh() {
    stopAutoRefresh();
    MON.refreshTimer = setInterval(async () => {
      if (NP.state.teacherTab !== 'monitor' || MON.subTab !== 'monitor' || !document.getElementById('mon-table-body')) {
        stopAutoRefresh();
        return;
      }
      try {
        await loadMonitorData();
        renderMonitorShell(MON.container);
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
      if (q && !NP.removeAccents(`${r.full_name} ${r.vnedu_code} ${r.class_code}`).includes(q)) return false;
      return true;
    });
  }

  // ===================================================================
  // 2. GIAO DIỆN GIÁM THỊ PRO, PHỔ ĐIỂM & BẢNG ĐIỂM VNEDU
  // ===================================================================
  function renderMonitorShell(container) {
    const ex = (MON.data && MON.data.exam) || {};
    const allRows = (MON.data && MON.data.rows) || [];

    const inProg = allRows.filter((r) => r.attempt_status === 'in_progress').length;
    const doneRows = allRows.filter((r) => ['submitted', 'graded', 'force_submitted'].includes(r.attempt_status));
    const notStarted = allRows.filter((r) => r.attempt_status === 'not_started').length;
    const flagged = allRows.filter((r) => totalWarnings(r) > 0 || r.speed_anomaly_flag).length;

    const scores = doneRows.map((r) => Number(r.total_score)).filter((n) => !isNaN(n));
    const avgScore = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : '—';
    const maxScore = scores.length ? Math.max(...scores).toFixed(2) : '—';

    const cntGioi = scores.filter((s) => s >= 8.0).length;
    const cntKha = scores.filter((s) => s >= 6.5 && s < 8.0).length;
    const cntDat = scores.filter((s) => s >= 5.0 && s < 6.5).length;
    const cntYeu = scores.filter((s) => s < 5.0).length;
    const pct = (n) => (scores.length ? Math.round((n / scores.length) * 100) : 0);

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Giám thị Pro, Phổ điểm &amp; Xuất Báo cáo</h1>
          <p class="page-sub">Theo dõi trực tiếp, phân tích câu sai nhiều nhất, xuất PDF từng em (mỗi em 1 trang) &amp; Excel đúng 100% STT vnEdu.</p>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-soft btn-sm" id="btn-mon-pdf-bulk">${NP.icon('printer', 'ico-sm')} Xuất PDF bài làm</button>
          <button class="btn btn-primary btn-sm" id="btn-mon-excel-bulk">${NP.icon('download', 'ico-sm')} Xuất Excel vnEdu</button>
          <button class="btn btn-outline btn-sm" id="btn-mon-gsheet" title="Đẩy bảng điểm sang Google Sheets">${NP.icon('sheet', 'ico-sm')} Google Sheets</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:15px;">
        <div class="card-body" style="padding:13px 16px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px;">
          <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; flex:1; min-width:220px;">
            <label style="font-weight:800; font-size:13px; white-space:nowrap;">Đề thi:</label>
            <select id="mon-exam-select" class="form-control" style="max-width:420px; flex:1;">
              ${MON.exams.map((e) => `<option value="${e.id}" ${e.id === MON.selectedExamId ? 'selected' : ''}>${NP.esc(e.title)} (${NP.esc(e.short_code)}) — ${e.submitted_count} bài</option>`).join('')}
            </select>
          </div>
          <div style="display:flex; flex-wrap:wrap; align-items:center; gap:7px;">
            <button class="btn btn-soft btn-sm" id="btn-mon-regrade">${NP.icon('refresh', 'ico-sm')} Chấm lại</button>
            <button class="btn ${ex.results_published_manually ? 'btn-warm' : 'btn-outline'} btn-sm" id="btn-mon-publish">
              ${NP.icon(ex.results_published_manually ? 'unlock' : 'lock', 'ico-sm')} ${ex.results_published_manually ? 'Đang công bố' : 'Công bố điểm'}
            </button>
            <label style="display:inline-flex; align-items:center; gap:6px; font-size:12.5px; font-weight:700; cursor:pointer; color:var(--primary-hover); padding:0 4px;">
              <input type="checkbox" id="chk-mon-auto" ${MON.autoRefresh ? 'checked' : ''} style="accent-color:var(--primary); width:16px; height:16px;" />
              <span class="live-dot" style="display:${MON.autoRefresh ? 'inline-block' : 'none'};"></span> Tự tải 15s
            </label>
            <button class="btn-icon" id="btn-mon-refresh" title="Làm mới ngay">${NP.icon('refresh', 'ico-sm')}</button>
          </div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card"><div class="stat-ico teal">${NP.icon('play', 'ico-lg')}</div><div><div class="stat-num">${inProg}</div><div class="stat-label">Đang làm bài</div></div></div>
        <div class="stat-card"><div class="stat-ico success">${NP.icon('check', 'ico-lg')}</div><div><div class="stat-num">${doneRows.length}/${allRows.length}</div><div class="stat-label">Đã nộp (Chưa vào: ${notStarted})</div></div></div>
        <div class="stat-card"><div class="stat-ico warm">${NP.icon('chart', 'ico-lg')}</div><div><div class="stat-num">${avgScore}</div><div class="stat-label">Điểm TB (Cao nhất: ${maxScore})</div></div></div>
        <div class="stat-card"><div class="stat-ico danger">${NP.icon('alert', 'ico-lg')}</div><div><div class="stat-num">${flagged}</div><div class="stat-label">Có cảnh báo giám sát</div></div></div>
      </div>

      ${scores.length > 0 ? `
        <div class="card" style="margin-bottom:15px;">
          <div class="card-body" style="padding:13px 16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:9px; flex-wrap:wrap; gap:8px;">
              <strong style="font-size:13.5px;">Phổ điểm lớp (${scores.length} bài đã chấm)</strong>
              <div style="display:flex; gap:7px; flex-wrap:wrap;">
                <span class="badge badge-success">Giỏi (≥8): ${cntGioi} (${pct(cntGioi)}%)</span>
                <span class="badge badge-teal">Khá (6.5–7.9): ${cntKha} (${pct(cntKha)}%)</span>
                <span class="badge badge-warm">Đạt (5.0–6.4): ${cntDat} (${pct(cntDat)}%)</span>
                <span class="badge badge-danger">Chưa đạt (&lt;5): ${cntYeu} (${pct(cntYeu)}%)</span>
              </div>
            </div>
            <div style="height:12px; border-radius:999px; overflow:hidden; display:flex; background:#EEF5F8;">
              <div style="width:${pct(cntGioi)}%; background:var(--success);"></div>
              <div style="width:${pct(cntKha)}%; background:var(--primary);"></div>
              <div style="width:${pct(cntDat)}%; background:#F59E0B;"></div>
              <div style="width:${pct(cntYeu)}%; background:var(--danger);"></div>
            </div>
          </div>
        </div>
      ` : ''}

      <div class="class-pills">
        <button class="class-pill ${MON.subTab === 'monitor' ? 'active' : ''}" data-msub="monitor">${NP.icon('users', 'ico-sm')} Giám thị &amp; Bảng điểm</button>
        <button class="class-pill ${MON.subTab === 'analysis' ? 'active' : ''}" data-msub="analysis">${NP.icon('chart', 'ico-sm')} Phân tích câu sai nhiều nhất</button>
      </div>

      <div id="mon-sub-body"></div>
    `;

    // Thanh hành động nổi chân trang 2 giây khi cuộn danh sách dài
    NP.setGhostFooterActions(`
      <button type="button" class="btn btn-soft btn-sm" id="ghost-mon-pdf">${NP.icon('printer', 'ico-sm')} Xuất PDF</button>
      <button type="button" class="btn btn-primary btn-sm" id="ghost-mon-xls">${NP.icon('download', 'ico-sm')} Excel vnEdu</button>
      <button type="button" class="btn btn-outline btn-sm" style="color:#fff; background:transparent; border-color:rgba(255,255,255,0.35);" id="ghost-mon-ref">${NP.icon('refresh', 'ico-sm')} Làm mới</button>
    `);
    document.getElementById('ghost-mon-pdf').onclick = () => openBulkPdfModal(ex);
    document.getElementById('ghost-mon-xls').onclick = () => openExcelExportModal(ex);
    document.getElementById('ghost-mon-ref').onclick = async () => { await loadMonitorData(); renderMonitorShell(container); NP.toast('Đã làm mới!', 'info'); };

    document.getElementById('mon-exam-select').onchange = async (e) => {
      MON.selectedExamId = e.target.value;
      MON.analysisItems = null;
      await loadMonitorData();
      if (MON.subTab === 'analysis') await loadItemAnalysis();
      renderMonitorShell(container);
    };

    document.getElementById('chk-mon-auto').onchange = (e) => {
      MON.autoRefresh = e.target.checked;
      if (MON.autoRefresh && MON.subTab === 'monitor') startAutoRefresh();
      else stopAutoRefresh();
      renderMonitorShell(container);
    };

    document.getElementById('btn-mon-refresh').onclick = async () => {
      await loadMonitorData();
      if (MON.subTab === 'analysis') await loadItemAnalysis();
      renderMonitorShell(container);
      NP.toast('Đã cập nhật dữ liệu mới nhất.', 'info');
    };

    document.getElementById('btn-mon-regrade').onclick = async () => {
      if (!confirm('Chấm lại toàn bộ bài đã nộp của đề này?')) return;
      try {
        const res = await NP.rpc('rpc_teacher_regrade_exam', { p_token: NP.state.session.token, p_exam_id: MON.selectedExamId });
        NP.toast(`Đã chấm lại ${res.regraded_count} bài!`, 'success');
        await loadMonitorData();
        renderMonitorShell(container);
      } catch (err) { NP.toast(err.message, 'error'); }
    };

    document.getElementById('btn-mon-publish').onclick = async () => {
      const nextPub = !ex.results_published_manually;
      try {
        await NP.rpc('rpc_teacher_publish_results', { p_token: NP.state.session.token, p_exam_id: MON.selectedExamId, p_publish: nextPub });
        NP.toast(nextPub ? 'Đã công bố điểm & lời giải cho học sinh!' : 'Đã tắt công bố thủ công.', 'success');
        await loadMonitorData();
        renderMonitorShell(container);
      } catch (err) { NP.toast(err.message, 'error'); }
    };

    document.getElementById('btn-mon-pdf-bulk').onclick = () => openBulkPdfModal(ex);
    document.getElementById('btn-mon-excel-bulk').onclick = () => openExcelExportModal(ex);
    document.getElementById('btn-mon-gsheet').onclick = () => handlePushGoogleSheet(ex, allRows);

    container.querySelectorAll('[data-msub]').forEach((b) => {
      b.onclick = async () => {
        MON.subTab = b.dataset.msub;
        if (MON.subTab === 'analysis') {
          stopAutoRefresh();
          await loadItemAnalysis();
        } else if (MON.autoRefresh) {
          startAutoRefresh();
        }
        renderMonitorShell(container);
      };
    });

    const subBody = document.getElementById('mon-sub-body');
    if (MON.subTab === 'analysis') renderItemAnalysisView(subBody);
    else renderMonitorTableCard(subBody, ex);
  }

  function renderMonitorTableRows(ex) {
    const tbody = document.getElementById('mon-table-body');
    const lbl = document.getElementById('mon-count-lbl');
    if (!tbody) return;
    const filtered = getFilteredRows();
    if (lbl) lbl.innerHTML = `Hiển thị <strong>${filtered.length}</strong> học sinh (đúng thứ tự STT vnEdu)`;

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:32px; color:var(--text-muted);">Không có học sinh phù hợp bộ lọc.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map((r) => {
      const warns = totalWarnings(r);
      const isDone = ['submitted', 'graded', 'force_submitted'].includes(r.attempt_status);
      const isDoing = r.attempt_status === 'in_progress';
      const stBadge = isDoing
        ? `<span class="badge badge-teal"><span class="live-dot"></span> Đang thi</span>`
        : r.attempt_status === 'force_submitted'
          ? `<span class="badge badge-warm">Thu bài</span>`
          : isDone ? `<span class="badge badge-success">Đã nộp</span>` : `<span class="badge badge-gray">Chưa vào</span>`;

      const warnHtml = !r.attempt_id
        ? `<span style="color:var(--text-muted);">—</span>`
        : (warns === 0 && !r.speed_anomaly_flag)
          ? `<span class="badge badge-success">Sạch (0)</span>`
          : `<span class="badge badge-danger" title="Thoát FS: ${r.exit_fullscreen_count} | Tab: ${r.tab_switch_count} | Focus: ${r.blur_focus_count} | Dev: ${r.devtools_ai_count}">${warns} cảnh báo${r.speed_anomaly_flag ? ' • Nhanh' : ''}</span>`;

      return `<tr class="${warns >= 3 ? 'row-locked' : ''}">
        <td><strong>${r.order_index}</strong></td>
        <td><span class="badge badge-teal">${NP.esc(r.class_code)}</span></td>
        <td><span class="code-mono">${NP.esc(r.vnedu_code)}</span></td>
        <td><strong>${NP.esc(r.full_name)}</strong></td>
        <td>${stBadge}</td>
        <td style="font-size:12.5px; color:var(--text-sub);">${r.attempt_id ? `<strong>${r.answered_count || 0}/${ex.question_count || 0}</strong> câu • ${fmtDuration(r.duration_seconds)}${r.extra_minutes > 0 ? ` <span class="badge badge-warm">+${r.extra_minutes}p</span>` : ''}` : '—'}</td>
        <td>${isDone && r.total_score !== null ? `<strong style="font-size:15px; color:var(--primary-hover);">${Number(r.total_score).toFixed(2).replace(/\.00$/, '')}</strong>` : '<span style="color:var(--text-muted);">—</span>'}</td>
        <td>${warnHtml}</td>
        <td style="text-align:right;">
          ${r.attempt_id ? `<div class="action-row">
            <button class="btn-icon" data-mon-view="${r.attempt_id}" title="Xem bài chi tiết &amp; Nhật ký">${NP.icon('eye', 'ico-sm')}</button>
            ${isDone ? `<button class="btn-icon" data-mon-onepdf="${r.student_id}" title="Xuất PDF bài làm của em này">${NP.icon('printer', 'ico-sm')}</button>` : ''}
            ${isDoing ? `<button class="btn-icon warn" data-mon-act="add_minutes" data-aid="${r.attempt_id}" data-name="${NP.esc(r.full_name)}" title="Cộng thêm phút">${NP.icon('clock', 'ico-sm')}</button>` : ''}
            ${isDoing ? `<button class="btn-icon danger" data-mon-act="force_submit" data-aid="${r.attempt_id}" data-name="${NP.esc(r.full_name)}" title="Thu bài ngay">${NP.icon('lock', 'ico-sm')}</button>` : ''}
            <button class="btn-icon danger" data-mon-act="reset_attempt" data-aid="${r.attempt_id}" data-name="${NP.esc(r.full_name)}" title="Cho thi lại">${NP.icon('refresh', 'ico-sm')}</button>
          </div>` : `<span style="font-size:12px; color:var(--text-muted);">Chưa vào</span>`}
        </td>
      </tr>`;
    }).join('');

    tbody.querySelectorAll('[data-mon-view]').forEach((b) => { b.onclick = () => openAttemptDetailModal(b.dataset.monView); });
    tbody.querySelectorAll('[data-mon-onepdf]').forEach((b) => { b.onclick = () => runBulkPdfExport(null, [b.dataset.monOnepdf], true); });
    tbody.querySelectorAll('[data-mon-act]').forEach((b) => { b.onclick = () => handleProctorAction(b.dataset.aid, b.dataset.monAct, b.dataset.name); });
  }

  function renderMonitorTableCard(subBody, ex) {
    subBody.innerHTML = `
      <div class="class-pills">
        <button class="class-pill ${MON.selectedClassId === 'all' ? 'active' : ''}" data-mon-cid="all">Tất cả lớp</button>
        ${(NP.state.classes || []).map((c) => `<button class="class-pill ${MON.selectedClassId === c.id ? 'active' : ''}" data-mon-cid="${c.id}">Lớp ${NP.esc(c.code)} <span class="pill-count">${c.active_count}</span></button>`).join('')}
      </div>
      <div class="card">
        <div class="card-header">
          <div class="toolbar-left" style="flex:1;">
            <div class="input-with-icon search-box"><span class="left-ico">${NP.icon('search', 'ico-sm')}</span><input id="mon-search" class="form-control has-left" value="${NP.esc(MON.search)}" placeholder="Tìm họ tên hoặc mã vnEdu..." /></div>
            <select id="mon-status-filter" class="form-control" style="width:auto;">
              <option value="all" ${MON.statusFilter === 'all' ? 'selected' : ''}>Tất cả trạng thái</option>
              <option value="in_progress" ${MON.statusFilter === 'in_progress' ? 'selected' : ''}>Đang thi</option>
              <option value="submitted" ${MON.statusFilter === 'submitted' ? 'selected' : ''}>Đã nộp bài</option>
              <option value="not_started" ${MON.statusFilter === 'not_started' ? 'selected' : ''}>Chưa vào thi</option>
              <option value="flagged" ${MON.statusFilter === 'flagged' ? 'selected' : ''}>Có cảnh báo</option>
            </select>
          </div>
          <div id="mon-count-lbl" style="font-size:13px; color:var(--text-sub);"></div>
        </div>
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th style="width:54px;">STT</th><th>Lớp</th><th>Mã vnEdu</th><th>Họ và tên</th><th>Trạng thái</th><th>Tiến độ</th><th>Điểm</th><th>Giám sát</th><th style="text-align:right;">Thao tác</th></tr></thead>
          <tbody id="mon-table-body"></tbody>
        </table></div>
      </div>`;

    renderMonitorTableRows(ex);

    subBody.querySelectorAll('[data-mon-cid]').forEach((b) => {
      b.onclick = async () => { MON.selectedClassId = b.dataset.monCid; await loadMonitorData(); renderMonitorShell(MON.container); };
    });
    document.getElementById('mon-search').oninput = (e) => { MON.search = e.target.value; renderMonitorTableRows(ex); };
    document.getElementById('mon-status-filter').onchange = (e) => { MON.statusFilter = e.target.value; renderMonitorTableRows(ex); };
  }

  // ===================================================================
  // 3. PHÂN TÍCH MA TRẬN CÂU HỎI (TOP CÂU SAI NHIỀU NHẤT)
  // ===================================================================
  function renderItemAnalysisView(subBody) {
    const items = MON.analysisItems || [];
    if (!items.length || !items.some((x) => Number(x.total_attempts) > 0)) {
      subBody.innerHTML = `<div class="card"><div class="empty-state"><div class="empty-ico">${NP.icon('chart', 'ico-lg')}</div><h3>Chưa có dữ liệu bài nộp để phân tích</h3><p>Khi có học sinh nộp bài, hệ thống sẽ tự thống kê tỷ lệ làm đúng của từng câu và làm nổi bật Top 5 câu sai nhiều nhất.</p></div></div>`;
      return;
    }

    const withRate = items.map((it) => {
      const tot = Number(it.total_attempts) || 0;
      const right = Number(it.correct_count) || 0;
      const rate = tot > 0 ? Math.round((right / tot) * 100) : 0;
      return { ...it, tot, right, rate };
    });

    const topWrong = [...withRate].sort((a, b) => a.rate - b.rate).slice(0, 5);

    subBody.innerHTML = `
      <div class="card" style="margin-bottom:16px; border-color:#FECACA;">
        <div class="card-header" style="background:var(--danger-bg);">
          <strong style="color:var(--danger);">${NP.icon('alert', 'ico-sm')} Top 5 câu hỏi học sinh làm sai nhiều nhất (Cần ưu tiên chữa bài)</strong>
        </div>
        <div class="card-body" style="display:flex; flex-direction:column; gap:10px;">
          ${topWrong.map((it) => `
            <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 12px; background:#fff; border:1px solid var(--border); border-radius:10px; flex-wrap:wrap;">
              <div style="flex:1; min-width:220px;">
                <span class="badge badge-teal">Phần ${it.section_number} • Câu #${it.display_order}</span>
                <div style="font-size:13px; color:var(--text-main); margin-top:4px;">${NP.esc(it.preview_text || '')}...</div>
              </div>
              <div style="text-align:right; min-width:130px;">
                <div style="font-size:18px; font-weight:900; color:${it.rate < 50 ? 'var(--danger)' : 'var(--accent-warm-text)'};">${it.rate}% đúng</div>
                <div style="font-size:11.5px; color:var(--text-muted);">${it.right}/${it.tot} bài đúng • TB: ${it.avg_points}/${it.points}đ</div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header"><strong>Thống kê chi tiết toàn bộ ${withRate.length} câu hỏi</strong></div>
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>Câu</th><th>Phần</th><th>Trích nội dung</th><th>Đúng hoàn toàn</th><th>Tỷ lệ đúng</th><th>Điểm TB</th></tr></thead>
          <tbody>
            ${withRate.map((it) => `
              <tr>
                <td><strong>#${it.display_order}</strong></td>
                <td><span class="badge badge-teal">P.${it.section_number}</span></td>
                <td style="max-width:380px; font-size:13px;">${NP.esc(it.preview_text || '')}...</td>
                <td>${it.right} / ${it.tot}</td>
                <td style="min-width:150px;">
                  <div style="display:flex; align-items:center; gap:8px;">
                    <div style="flex:1; height:8px; background:#EEF5F8; border-radius:99px; overflow:hidden;"><div style="width:${it.rate}%; height:100%; background:${it.rate >= 70 ? 'var(--success)' : it.rate >= 45 ? '#F59E0B' : 'var(--danger)'};"></div></div>
                    <strong style="font-size:12.5px; width:36px;">${it.rate}%</strong>
                  </div>
                </td>
                <td><strong>${it.avg_points}</strong> / ${it.points}</td>
              </tr>
            `).join('')}
          </tbody>
        </table></div>
      </div>`;
  }

  // ===================================================================
  // 4. XUẤT PDF HÀNG LOẠT (1 EM / 1 LỚP / 2-3 LỚP — MỖI EM 1 TRANG A4)
  // ===================================================================
  function openBulkPdfModal(exam) {
    const classes = NP.state.classes || [];
    const doneRows = ((MON.data && MON.data.rows) || []).filter((r) => ['submitted', 'graded', 'force_submitted'].includes(r.attempt_status));

    NP.openModal({
      title: `Xuất PDF bài làm chi tiết (Mỗi học sinh 1 trang)`,
      icon: 'printer',
      size: 'lg',
      bodyHtml: `
        <div class="info-banner teal">
          ${NP.icon('fileText', 'ico-sm')}
          <div>Hệ thống ghép tất cả bài làm đã chọn vào <strong>1 tệp PDF duy nhất</strong> (mỗi học sinh tự ngắt sang <strong>trang A4 riêng</strong>, giữ nguyên 100% công thức Toán–Lý KaTeX và tô màu Đúng/Sai). Trong cửa sổ in, chọn máy in <strong>Save as PDF / Lưu dưới dạng PDF</strong>.</div>
        </div>

        <div class="form-group">
          <label class="form-label">Chọn phạm vi xuất PDF</label>
          <div class="role-tabs" style="grid-template-columns:1fr 1fr; margin-bottom:12px;">
            <button type="button" class="role-tab active" data-pdfmode="by_class">Theo 1 hoặc nhiều lớp (2–3 lớp)</button>
            <button type="button" class="role-tab" data-pdfmode="by_student">Chọn từng học sinh cụ thể</button>
          </div>
        </div>

        <div id="pdf-pick-classes">
          <div class="sheet-pick-grid">
            ${classes.map((c) => `
              <label class="sheet-pick-item selected">
                <input type="checkbox" class="pdf-cls-chk" value="${c.id}" checked />
                <div><strong>Lớp ${NP.esc(c.code)}</strong><div style="font-size:12px; color:var(--text-sub);">${c.active_count} học sinh</div></div>
              </label>
            `).join('')}
          </div>
        </div>

        <div id="pdf-pick-students" style="display:none;">
          ${!doneRows.length ? `<div class="info-banner warm">Chưa có học sinh nào nộp bài trong đề này.</div>` : `
            <div style="max-height:240px; overflow-y:auto; border:1px solid var(--border); border-radius:10px; padding:8px;">
              ${doneRows.map((r) => `
                <label style="display:flex; align-items:center; justify-content:space-between; padding:6px 8px; border-bottom:1px solid #F1F5F9; cursor:pointer;">
                  <span style="display:flex; align-items:center; gap:8px;">
                    <input type="checkbox" class="pdf-stu-chk" value="${r.student_id}" style="accent-color:var(--primary); width:16px; height:16px;" />
                    <strong>${r.order_index}. ${NP.esc(r.full_name)}</strong> <span class="badge badge-teal">${NP.esc(r.class_code)}</span>
                  </span>
                  <strong style="color:var(--primary-hover);">${r.total_score ?? '—'}đ</strong>
                </label>
              `).join('')}
            </div>
          `}
        </div>

        <label class="switch-row" style="margin-top:14px;">
          <span><strong>Kèm Hướng dẫn giải chi tiết dưới mỗi câu</strong> (Tắt nếu muốn bản gọn 1 trang/em)</span>
          <input type="checkbox" id="pdf-inc-expl" checked />
        </label>
      `,
      footerHtml: `<button class="btn btn-outline" onclick="window.NP.closeModal()">Đóng</button><button class="btn btn-primary" id="btn-go-bulk-pdf">${NP.icon('printer', 'ico-sm')} Tạo &amp; Lưu PDF ngay</button>`
    });

    let mode = 'by_class';
    document.querySelectorAll('[data-pdfmode]').forEach((b) => {
      b.onclick = () => {
        mode = b.dataset.pdfmode;
        document.querySelectorAll('[data-pdfmode]').forEach((x) => x.classList.toggle('active', x.dataset.pdfmode === mode));
        document.getElementById('pdf-pick-classes').style.display = mode === 'by_class' ? '' : 'none';
        document.getElementById('pdf-pick-students').style.display = mode === 'by_student' ? '' : 'none';
      };
    });

    document.querySelectorAll('.pdf-cls-chk').forEach((c) => {
      c.onchange = () => c.closest('label').classList.toggle('selected', c.checked);
    });

    document.getElementById('btn-go-bulk-pdf').onclick = async () => {
      const incExpl = document.getElementById('pdf-inc-expl').checked;
      let classIds = null, studentIds = null;
      if (mode === 'by_class') {
        classIds = [...document.querySelectorAll('.pdf-cls-chk:checked')].map((c) => c.value);
        if (!classIds.length) return NP.toast('Thầy vui lòng chọn ít nhất 1 lớp.', 'warn');
      } else {
        studentIds = [...document.querySelectorAll('.pdf-stu-chk:checked')].map((c) => c.value);
        if (!studentIds.length) return NP.toast('Thầy vui lòng tick chọn ít nhất 1 học sinh.', 'warn');
      }
      NP.closeModal();
      await runBulkPdfExport(classIds, studentIds, incExpl);
    };
  }

  async function runBulkPdfExport(classIds, studentIds, includeExplanations) {
    NP.toast('Đang tổng hợp bài làm chi tiết để xuất PDF...', 'info');
    try {
      const data = await NP.rpc('rpc_teacher_get_bulk_attempts_pdf', {
        p_token: NP.state.session.token,
        p_exam_id: MON.selectedExamId,
        p_class_ids: classIds,
        p_student_ids: studentIds
      });
      const bundles = data.bundles || [];
      if (!bundles.length) return NP.toast('Không có bài làm đã nộp nào trong phạm vi vừa chọn.', 'warn');

      const printRoot = document.getElementById('print-root');
      if (!printRoot) return NP.toast('Không tìm thấy vùng in PDF.', 'error');

      printRoot.innerHTML = bundles.map((b) => {
        const st = b.student || {}, att = b.attempt || {}, items = b.items || [];
        const sc = att.section_scores || {};
        const scStr = Object.keys(sc).sort().map((k) => `P.${k}: ${sc[k]}đ`).join(' | ');
        const secSeq = { 1: 0, 2: 0, 3: 0, 4: 0 };

        const qHtml = items.map((it) => {
          secSeq[it.section_number] = (secSeq[it.section_number] || 0) + 1;
          const stu = it.student_answer || {}, key = it.correct_answer || {};
          let stuTxt = 'Bỏ trống', keyTxt = '—';
          if (it.q_type === 'mcq') { stuTxt = stu.selected || 'Trống'; keyTxt = key.correct || '—'; }
          else if (it.q_type === 'multi_select') { stuTxt = (stu.selected_list || []).join(',') || 'Trống'; keyTxt = (key.correct || []).join(',') || '—'; }
          else if (it.q_type === 'true_false') {
            const ch = stu.choices || {};
            stuTxt = ['a', 'b', 'c', 'd'].map((k) => `${k}:${ch[k] === true ? 'Đ' : ch[k] === false ? 'S' : '-'}`).join(' ');
            keyTxt = ['a', 'b', 'c', 'd'].map((k) => `${k}:${key[k] === true ? 'Đ' : key[k] === false ? 'S' : '-'}`).join(' ');
          } else {
            stuTxt = stu.text || 'Trống';
            keyTxt = (key.accepted || []).join(' | ') || 'Tự luận';
          }
          const badgeColor = it.is_correct ? '#067647' : it.is_partial ? '#B45309' : '#D92D20';
          return `<div class="pdf-q-item">
            <div style="display:flex; justify-content:space-between; font-size:10.5pt; margin-bottom:4px;">
              <strong>Phần ${it.section_number} - Câu ${secSeq[it.section_number]}</strong>
              <span style="font-weight:700; color:${badgeColor};">${it.is_correct ? 'ĐÚNG' : it.is_partial ? 'ĐÚNG 1 PHẦN' : 'SAI'} (+${it.earned_points}/${it.points}đ)</span>
            </div>
            <div class="q-content" style="font-size:10.5pt; margin-bottom:4px;">${renderHtml(it.content_md)}</div>
            <div style="font-size:10pt;">HS chọn: <strong style="color:${badgeColor};">${NP.esc(stuTxt)}</strong> &nbsp;|&nbsp; Đáp án đúng: <strong style="color:#058391;">${NP.esc(keyTxt)}</strong></div>
            ${includeExplanations && it.explanation_md ? `<div style="margin-top:4px; padding:5px 8px; background:#F8FAFC; border-left:3px solid #07A4B5; font-size:9.8pt;"><strong>Lời giải:</strong> ${renderHtml(it.explanation_md)}</div>` : ''}
          </div>`;
        }).join('');

        return `<div class="pdf-student-page">
          <div class="pdf-page-header">
            <div>
              <div style="font-weight:900; font-size:14pt; color:#058391;">${NP.CONFIG.APP_NAME}</div>
              <div style="font-size:9.5pt; color:#475871;">${NP.esc(data.school_name || NP.CONFIG.SCHOOL_NAME)} • ${NP.esc(data.exam?.title || '')}</div>
            </div>
            <div style="text-align:right;">
              <div style="font-weight:800; font-size:11.5pt;">STT ${st.order_index}. ${NP.esc(st.full_name)} — Lớp ${NP.esc(st.class_code)}</div>
              <div style="font-size:9.5pt;">Mã vnEdu: ${NP.esc(st.vnedu_code)} • Điểm: <strong style="font-size:12pt; color:#058391;">${att.total_score ?? '—'}/10</strong> ${scStr ? `(${scStr})` : ''}</div>
            </div>
          </div>
          ${att.teacher_comment ? `<div style="margin-bottom:8px; font-size:10pt;"><strong>Nhận xét GV:</strong> ${NP.esc(att.teacher_comment)}</div>` : ''}
          ${qHtml}
        </div>`;
      }).join('');

      NP.renderMath(printRoot);
      NP.toast(`Đã tạo xong ${bundles.length} trang bài làm! Chọn "Lưu dưới dạng PDF" trong hộp thoại in.`, 'success');
      setTimeout(() => { window.print(); }, 350);
      window.addEventListener('afterprint', () => { printRoot.innerHTML = ''; }, { once: true });
    } catch (err) {
      NP.toast(err.message, 'error');
    }
  }

  // ===================================================================
  // 5. XUẤT EXCEL CHUẨN 100% STT VNEDU (1 LỚP HOẶC NHIỀU LỚP) & GOOGLE SHEETS
  // ===================================================================
  function openExcelExportModal(exam) {
    const classes = NP.state.classes || [];
    NP.openModal({
      title: 'Xuất Bảng điểm Excel chuẩn 100% STT sổ điểm vnEdu',
      icon: 'download',
      bodyHtml: `
        <div class="info-banner teal">${NP.icon('sheet', 'ico-sm')}<div>Mỗi lớp sẽ xuất thành <strong>1 sheet riêng</strong>, giữ chính xác <strong>thứ tự STT gốc</strong> từ file vnEdu (gồm cả học sinh vắng/chưa thi) để thầy copy dán thẳng cột điểm vào vnEdu không bị lệch dòng.</div></div>
        <label class="form-label">Chọn các lớp muốn xuất bảng điểm:</label>
        <div class="sheet-pick-grid">
          ${classes.map((c) => `
            <label class="sheet-pick-item selected">
              <input type="checkbox" class="xls-cls-chk" value="${c.id}" checked />
              <div><strong>Lớp ${NP.esc(c.code)}</strong><div style="font-size:12px; color:var(--text-sub);">${c.active_count} học sinh</div></div>
            </label>`).join('')}
        </div>`,
      footerHtml: `<button class="btn btn-outline" onclick="window.NP.closeModal()">Đóng</button><button class="btn btn-primary" id="btn-go-xls-exp">${NP.icon('download', 'ico-sm')} Tải file Excel (.xlsx)</button>`
    });

    document.querySelectorAll('.xls-cls-chk').forEach((c) => { c.onchange = () => c.closest('label').classList.toggle('selected', c.checked); });
    document.getElementById('btn-go-xls-exp').onclick = async () => {
      const picked = new Set([...document.querySelectorAll('.xls-cls-chk:checked')].map((c) => c.value));
      if (!picked.size) return NP.toast('Vui lòng chọn ít nhất 1 lớp.', 'warn');
      NP.closeModal();
      try {
        const full = await NP.rpc('rpc_teacher_get_exam_monitor_and_results', {
          p_token: NP.state.session.token,
          p_exam_id: MON.selectedExamId,
          p_class_id: null
        });
        const rows = (full.rows || []).filter((r) => picked.has(r.class_id));
        exportResultsExcel(exam, rows);
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  function exportResultsExcel(exam, rows) {
    if (window.NP_V35_EXCEL?.exportOnlineAnalyticsExcel) return window.NP_V35_EXCEL.exportOnlineAnalyticsExcel(exam, rows);
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
    if (!rows.length) return NP.toast('Không có dữ liệu để xuất.', 'warn');

    const wb = window.XLSX.utils.book_new();
    const byClass = {};
    rows.forEach((r) => {
      const code = r.class_code || 'Lop';
      if (!byClass[code]) byClass[code] = [];
      byClass[code].push(r);
    });

    Object.keys(byClass).sort().forEach((classCode) => {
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
          'Phần I': sc['1'] !== undefined ? Number(sc['1']) : '',
          'Phần II': sc['2'] !== undefined ? Number(sc['2']) : '',
          'Phần III': sc['3'] !== undefined ? Number(sc['3']) : '',
          'Phần IV': sc['4'] !== undefined ? Number(sc['4']) : '',
          'Trạng thái': isDone ? 'Đã nộp' : r.attempt_status === 'in_progress' ? 'Đang thi' : 'Vắng / Chưa thi',
          'Thời gian làm': r.attempt_id ? fmtDuration(r.duration_seconds) : '',
          'Cảnh báo': r.attempt_id ? totalWarnings(r) : 0,
          'Nhận xét': r.teacher_comment || ''
        };
      });
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(sheetData), classCode.slice(0, 31));
    });

    const safeCode = String(exam.short_code || 'BangDiem').replace(/[^a-zA-Z0-9_-]/g, '');
    window.XLSX.writeFile(wb, `BangDiem_vnEdu_${safeCode}.xlsx`);
    NP.toast('Đã tải bảng điểm Excel chuẩn 100% STT vnEdu!', 'success');
  }

  async function handlePushGoogleSheet(exam, rows) {
    const hook = NP.state?.session?.user?.google_sheet_webhook;
    if (!hook) {
      NP.toast('Thầy chưa gắn link Web App Google Sheets. Vào mục "Tài khoản & Drive" bên trái để cài đặt trong 1 phút nhé!', 'warn');
      return;
    }
    const headers = ['STT', 'Lớp', 'Mã vnEdu', 'Họ và tên', 'Ngày sinh', 'Điểm tổng', 'Phần I', 'Phần II', 'Phần III', 'Trạng thái', 'Cảnh báo'];
    const dataRows = [...rows]
      .sort((a, b) => String(a.class_code).localeCompare(String(b.class_code)) || (a.order_index - b.order_index))
      .map((r) => {
        const sc = r.section_scores || {};
        const isDone = ['submitted', 'graded', 'force_submitted'].includes(r.attempt_status);
        return [
          r.order_index, r.class_code, r.vnedu_code, r.full_name, r.dob_text,
          isDone && r.total_score !== null ? Number(r.total_score) : '',
          sc['1'] ?? '', sc['2'] ?? '', sc['3'] ?? '',
          isDone ? 'Đã nộp' : 'Chưa nộp', r.attempt_id ? totalWarnings(r) : 0
        ];
      });
    try {
      await NP.pushToGoogleSheet(hook, `${exam.short_code}_${exam.title}`, headers, dataRows);
      NP.toast('Đã đẩy bảng điểm trực tiếp sang Google Sheets của thầy!', 'success');
    } catch (err) { NP.toast(err.message, 'error'); }
  }

  // ===================================================================
  // 6. CAN THIỆP GIÁM THỊ & XEM CHI TIẾT BÀI LÀM 1 HỌC SINH
  // ===================================================================
  async function handleProctorAction(attemptId, action, studentName) {
    let val = null;
    if (action === 'add_minutes') {
      const inp = prompt(`Cộng thêm bao nhiêu phút cho em ${studentName}?`, '5');
      if (inp === null) return;
      val = String(Math.max(1, parseInt(inp, 10) || 5));
    } else if (action === 'force_submit' && !confirm(`Thu bài và chấm điểm ngay của em ${studentName}?`)) return;
    else if (action === 'reset_attempt' && !confirm(`Xóa lượt thi này để em ${studentName} làm lại từ đầu?`)) return;

    try {
      const res = await NP.rpc('rpc_teacher_proctor_action', { p_token: NP.state.session.token, p_attempt_id: attemptId, p_action: action, p_value: val });
      NP.toast(res.message || 'Thành công.', 'success');
      await loadMonitorData();
      renderMonitorShell(MON.container);
    } catch (err) { NP.toast(err.message, 'error'); }
  }

  async function openAttemptDetailModal(attemptId) {
    NP.openModal({
      title: 'Đang tải chi tiết bài làm...', icon: 'eye', size: 'lg',
      bodyHtml: `<div style="text-align:center; padding:30px;"><div class="spinner-ring" style="margin:0 auto;"></div></div>`
    });
    try {
      const detail = await NP.rpc('rpc_teacher_get_attempt_detail', { p_token: NP.state.session.token, p_attempt_id: attemptId });
      renderAttemptDetailContent(detail, 'snapshot');
    } catch (err) { NP.closeModal(); NP.toast(err.message, 'error'); }
  }

  function renderAttemptDetailContent(detail, orderMode) {
    const st = detail.student || {}, att = detail.attempt || {}, logs = detail.proctoring_logs || [];
    const items = [...(detail.items || [])].sort((a, b) =>
      orderMode === 'original' ? (a.section_number - b.section_number) || (a.original_order - b.original_order) : (a.snapshot_order - b.snapshot_order)
    );
    const evLb = { exit_fullscreen: 'Thoát toàn màn hình', tab_hidden: 'Rời trang / Chuyển tab', window_blur: 'Mất tiêu điểm', devtools_ai: 'Phím tắt DevTools' };

    const logsHtml = !logs.length
      ? `<div style="font-size:13px; color:var(--success); font-weight:700;">Không ghi nhận cảnh báo giám sát nào.</div>`
      : `<div style="max-height:140px; overflow-y:auto; display:flex; flex-direction:column; gap:5px;">${logs.map((lg) => `
          <div style="font-size:12.5px; padding:6px 10px; background:var(--danger-bg); border-radius:8px; color:var(--danger); display:flex; justify-content:space-between;">
            <span><strong>${NP.esc(evLb[lg.event_type] || lg.event_type)}</strong>${lg.duration_ms > 0 ? ` (${Math.max(1, Math.round(lg.duration_ms / 1000))}s)` : ''}</span>
            <span>${NP.fmtDateTime(lg.created_at)}</span>
          </div>`).join('')}</div>`;

    const itemsHtml = items.map((it) => {
      const stu = it.student_answer || {}, key = it.correct_answer || {};
      let stuT = 'Trống', keyT = '—';
      if (it.q_type === 'mcq') { stuT = stu.selected || 'Trống'; keyT = key.correct || '—'; }
      else if (it.q_type === 'multi_select') { stuT = (stu.selected_list || []).join(', ') || 'Trống'; keyT = (key.correct || []).join(', ') || '—'; }
      else if (it.q_type === 'true_false') {
        const ch = stu.choices || {};
        stuT = ['a', 'b', 'c', 'd'].map((k) => `${k}:${ch[k] === true ? 'Đ' : ch[k] === false ? 'S' : '-'}`).join(' ');
        keyT = ['a', 'b', 'c', 'd'].map((k) => `${k}:${key[k] === true ? 'Đ' : key[k] === false ? 'S' : '-'}`).join(' ');
      } else { stuT = stu.text || 'Trống'; keyT = (key.accepted || []).join(' | ') || '—'; }

      return `<div class="q-block" style="padding:11px 13px; margin-bottom:9px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:5px; flex-wrap:wrap;">
          <strong style="color:var(--primary-hover);">${orderMode === 'original' ? `Đề gốc #${it.original_order}` : `Đề đảo #${it.snapshot_order}`} (Phần ${it.section_number})</strong>
          <span class="badge ${it.is_correct ? 'badge-success' : it.is_partial ? 'badge-warm' : 'badge-danger'}">+${it.earned_points}/${it.points}đ</span>
        </div>
        <div class="q-content" style="font-size:13.5px; margin-bottom:7px;">${renderHtml(it.content_md)}</div>
        <div style="display:flex; flex-wrap:wrap; gap:8px; font-size:12.5px;">
          <span class="badge ${it.is_correct ? 'badge-success' : 'badge-danger'}">HS chọn: <strong class="code-mono">${NP.esc(stuT)}</strong></span>
          <span class="badge badge-teal">Đáp án: <strong class="code-mono">${NP.esc(keyT)}</strong></span>
        </div>
      </div>`;
    }).join('');

    NP.openModal({
      title: `Bài làm: ${st.full_name} (${st.class_code}) — ${att.total_score ?? 'Chưa chấm'}đ`,
      icon: 'eye', size: 'lg',
      bodyHtml: `
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; gap:8px; margin-bottom:12px; padding:10px 13px; background:var(--bg-main); border-radius:10px; border:1px solid var(--border); font-size:13px;">
          <div>Mã vnEdu: <strong class="code-mono">${NP.esc(st.vnedu_code)}</strong> • STT: <strong>${st.order_index}</strong></div>
          <div>Nộp lúc: <strong>${NP.fmtDateTime(att.submitted_at)}</strong></div>
        </div>
        <div style="margin-bottom:12px;"><label class="form-label">Nhật ký giám sát (${logs.length})</label>${logsHtml}</div>
        <div class="form-group">
          <label class="form-label">Nhận xét gửi học sinh</label>
          <div style="display:flex; gap:8px;">
            <input id="det-comment-inp" class="form-control" value="${NP.esc(att.teacher_comment || '')}" placeholder="Nhập nhận xét..." />
            <button class="btn btn-soft btn-sm" id="btn-save-det-cmt">${NP.icon('check', 'ico-sm')} Lưu</button>
          </div>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:6px;">
          <strong>Chi tiết từng câu</strong>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-sm ${orderMode === 'snapshot' ? 'btn-primary' : 'btn-outline'}" id="btn-ord-snap">Thứ tự Đề đảo</button>
            <button class="btn btn-sm ${orderMode === 'original' ? 'btn-primary' : 'btn-outline'}" id="btn-ord-orig">Thứ tự Đề gốc</button>
          </div>
        </div>
        <div id="det-items-wrap">${itemsHtml}</div>`,
      footerHtml: `
        <button class="btn btn-soft" id="btn-det-pdf">${NP.icon('printer', 'ico-sm')} Xuất PDF bài em này</button>
        <button class="btn btn-outline" onclick="window.NP.closeModal()">Đóng</button>`
    });

    NP.renderMath(document.getElementById('det-items-wrap'));
    document.getElementById('btn-ord-snap').onclick = () => renderAttemptDetailContent(detail, 'snapshot');
    document.getElementById('btn-ord-orig').onclick = () => renderAttemptDetailContent(detail, 'original');
    document.getElementById('btn-det-pdf').onclick = () => { NP.closeModal(); runBulkPdfExport(null, [st.id], true); };
    document.getElementById('btn-save-det-cmt').onclick = async () => {
      const cmt = document.getElementById('det-comment-inp').value.trim();
      try {
        await NP.rpc('rpc_teacher_proctor_action', { p_token: NP.state.session.token, p_attempt_id: att.id, p_action: 'comment', p_value: cmt });
        att.teacher_comment = cmt;
        NP.toast('Đã lưu nhận xét!', 'success');
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  NP.Modules.monitor = { render, openAttemptDetailModal };
})();
