// =====================================================================
// NGỌC PHÚ PHYSICS — V7.5 Pro: module-spotlight-v75.js
// 1. Tìm kiếm Toàn năng 360° (Global Spotlight Search — RBAC tuyệt đối, Ctrl+K)
// 2. Chạm sửa trực tiếp (Inline Edit) GV · PCCM · HS + Trường dữ liệu động
//    (CCCD, Ngày sinh, Số thẻ Đoàn... tự thêm không cần sửa code!)
// 3. Bộ chuyển 3 Không gian làm việc (Focus Mode) cho Super Admin Đặng Ngọc Phú
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const FOCUS_KEY = 'np_admin_focus_ws_v75';
  const V75 = { fieldDefs: [], fieldDefsLoaded: false, focusWorkspace: 'admin', lastQuery: '' };

  try {
    const saved = localStorage.getItem(FOCUS_KEY);
    if (saved && ['teaching', 'youth', 'admin'].includes(saved)) V75.focusWorkspace = saved;
  } catch (e) {}

  function setFocusWorkspace(mode) {
    if (!['teaching', 'youth', 'admin'].includes(mode)) return;
    V75.focusWorkspace = mode;
    try { localStorage.setItem(FOCUS_KEY, mode); } catch (e) {}
    if (NP.state?.session?.role === 'teacher') {
      if (mode === 'youth') NP.state.teacherTab = 'homeroom';
      else if (mode === 'teaching' && NP.state.teacherTab === 'admin') NP.state.teacherTab = 'home';
      else if (mode === 'admin') NP.state.teacherTab = 'admin';
      NP.renderTeacherShell?.();
    }
  }

  function getFocusWorkspace() { return V75.focusWorkspace || 'admin'; }
  function fmtDateVn(iso) { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || ''); }
  function fmtVnNum(v) { return (v === null || v === undefined || isNaN(Number(v))) ? '—' : String(Math.round(Number(v) * 100) / 100).replace('.', ','); }

  async function loadCustomFieldDefs(force = false) {
    if (!NP.state?.session?.token) return V75.fieldDefs;
    if (V75.fieldDefsLoaded && !force) return V75.fieldDefs;
    try {
      const r = await NP.rpc('rpc_get_custom_field_defs', { p_token: NP.state.session.token }, 9000);
      if (r && Array.isArray(r.defs)) { V75.fieldDefs = r.defs; V75.fieldDefsLoaded = true; }
    } catch (e) {}
    return V75.fieldDefs;
  }

  function openSpotlightSearch(initialQuery = '') {
    if (!NP.state?.session?.token) return;
    const old = document.getElementById('v75-spot-bd');
    if (old) old.remove();

    const isStu = NP.state.session.role === 'student';
    const isAdmin = NP.state.session.user?.teacher_role === 'super_admin';
    const cls = NP.state.session.user?.class_code || '12B1';
    const quickChips = isStu
      ? ['Vật lí', 'Toán', 'Ngữ văn', 'Tiếng Anh', 'Thi đua', cls]
      : (isAdmin ? ['12B1', '10A1', 'Vật lí', 'Đặng Ngọc Phú', 'Thi đua', 'K12'] : [NP.state.session.user?.subject_specialty || 'Vật lí', '12B1', 'K12', 'Thi đua']);

    document.body.classList.add('v4-modal-open');
    const bd = document.createElement('div');
    bd.id = 'v75-spot-bd';
    bd.className = 'v75-spot-backdrop no-print';
    bd.innerHTML = `
      <div class="v75-spot-dialog" role="dialog" aria-modal="true" aria-label="Tìm kiếm toàn năng">
        <div class="v75-spot-bar">
          <span class="v75-spot-ico">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7.5"/><line x1="20.5" y1="20.5" x2="16.4" y2="16.4"/></svg>
          </span>
          <input id="v75-spot-inp" type="search" autocomplete="off" spellcheck="false"
            placeholder="${isStu ? 'Gõ tên môn (VD: Vật lí, Toán), lịch thi, thi đua...' : 'Tìm mọi thông tin: lớp (12B1), tên GV, HS, môn học, lịch thi...'}"
            value="${NP.esc(initialQuery || V75.lastQuery || '')}" />
          <button type="button" class="v75-spot-close" id="v75-spot-x" aria-label="Đóng">✕</button>
        </div>
        <div class="v75-spot-chips">
          <span style="font-size:11px; font-weight:800; color:var(--text-muted);">Gợi ý nhanh:</span>
          ${quickChips.map((c) => `<button type="button" class="v75-spot-chip" data-sq="${NP.esc(c)}">${NP.esc(c)}</button>`).join('')}
        </div>
        <div class="v75-spot-body" id="v75-spot-results">
          <div class="v75-spot-hint">
            <strong>Tìm kiếm Toàn năng 360° (${isAdmin ? 'Toàn trường · Super Admin' : (isStu ? 'Học tập &amp; Phong trào cá nhân' : 'Giảng dạy &amp; Toàn trường')})</strong>
            <p>${isStu
              ? 'Gõ tên môn học để xem ngay điểm TX, GK, CK, phiếu OMR, bài thi trực tuyến, lịch thi &amp; lịch học của riêng em (bảo mật tuyệt đối — không hiện điểm bạn khác).'
              : 'Gõ mã lớp (VD: 12B1), họ tên GV/HS, tên môn hoặc khối (K12) để tra cứu tức thì điểm số, thi đua Chi đoàn, lịch thi, TKB &amp; phân công giảng dạy.'}</p>
          </div>
        </div>
      </div>`;
    document.body.appendChild(bd);

    const close = () => { bd.remove(); document.body.classList.remove('v4-modal-open'); };
    bd.querySelector('#v75-spot-x').onclick = close;
    bd.onclick = (e) => { if (e.target === bd) close(); };

    const inp = bd.querySelector('#v75-spot-inp');
    const resBox = bd.querySelector('#v75-spot-results');
    let timer = null, reqSeq = 0;

    const renderResults = (data) => {
      const pccm = data.pccm || [], tt = data.timetable || [], sch = data.exam_schedules || [];
      const cond = data.conduct || [], ms = data.milestones || [], tchs = data.teachers || [];
      const stus = data.students || [], grds = data.vnedu_grades || [], exs = data.online_exams || [], omrs = data.omr_results || [];
      const total = pccm.length + tt.length + sch.length + cond.length + ms.length + tchs.length + stus.length + grds.length + exs.length + omrs.length;
      if (!total) {
        resBox.innerHTML = `<div class="v75-spot-hint"><strong>Không tìm thấy kết quả cho “${NP.esc(data.query)}”</strong><p>Thử gõ ngắn gọn hơn (VD: 12B1, Vật lí, Toán, hoặc tên không dấu).</p></div>`;
        return;
      }

      const secMap = {};
      if (tchs.length) {
        secMap.teachers = `<div class="v75-spot-sec"><div class="v75-spot-sec-title">${NP.icon('user', 'ico-sm')} Hồ sơ Giáo viên (${tchs.length}) · Chạm xem 360°</div>
          ${tchs.map((t) => `<div class="v75-spot-row" data-spot-view-gv="${t.id}"><div style="flex:1; min-width:0;"><strong>${NP.esc(t.full_name)}</strong>${t.homeroom_class_code ? ` <span class="badge badge-warm" style="font-size:9.5px;">GVCN ${NP.esc(t.homeroom_class_code)}</span>` : ''}<div class="v75-spot-sub">Môn: ${NP.esc(t.subject_specialty || '—')}${t.phone ? ` · SĐT: ${NP.esc(t.phone)}` : ''}</div></div><div style="display:flex; gap:5px; align-items:center;"><span class="badge badge-teal" style="font-size:10px;">Xem 360° ›</span>${isAdmin ? `<button type="button" class="btn btn-soft btn-sm" data-spot-edit-gv="${t.id}" style="font-size:11px; padding:3px 8px;">Sửa</button>` : ''}</div></div>`).join('')}</div>`;
      }
      if (stus.length) {
        secMap.students = `<div class="v75-spot-sec"><div class="v75-spot-sec-title">${NP.icon('users', 'ico-sm')} Hồ sơ Học sinh (${stus.length}) · Chạm xem 360°</div>
          ${stus.map((s) => `<div class="v75-spot-row" data-spot-view-stu="${NP.esc(s.vnedu_code)}" data-spot-stuname="${NP.esc(s.full_name)}"><div style="flex:1; min-width:0;"><strong>${NP.esc(s.full_name)}</strong> <span class="badge badge-teal code-mono" style="font-size:10px;">${NP.esc(s.class_code)}</span><div class="v75-spot-sub">Mã vnEdu: <b class="code-mono">${NP.esc(s.vnedu_code)}</b>${s.exam_sbd ? ` · SBD: <b class="code-mono">${NP.esc(s.exam_sbd)}</b>` : ''}${s.extra_fields?.cccd ? ` · CCCD: <b class="code-mono">${NP.esc(s.extra_fields.cccd)}</b>` : ''}</div></div><div style="display:flex; gap:5px; align-items:center;"><span class="badge badge-teal" style="font-size:10px;">Xem 360° ›</span>${isAdmin ? `<button type="button" class="btn btn-soft btn-sm" data-spot-edit-stu="${NP.esc(s.vnedu_code)}" data-spot-stu-name="${NP.esc(s.full_name)}" style="font-size:11px; padding:3px 8px;">Sửa</button>` : ''}</div></div>`).join('')}</div>`;
      }
      if (exs.length) {
        secMap.exams = `<div class="v75-spot-sec"><div class="v75-spot-sec-title">${NP.icon('fileText', 'ico-sm')} Bài kiểm tra trực tuyến của em (${exs.length})</div>
          ${exs.map((e) => `<div class="v75-spot-row" data-jump-exam="${NP.esc(e.short_code || '')}"><div style="flex:1; min-width:0;"><strong>${NP.esc(e.title)}</strong><div class="v75-spot-sub">Môn ${NP.esc(e.subject)}${e.short_code ? ` · Mã đề: <b class="code-mono">${NP.esc(e.short_code)}</b>` : ''}</div></div><span class="badge ${e.my_status === 'not_started' ? 'badge-warm' : 'badge-success'}">${e.my_score !== null && e.my_score !== undefined ? `${fmtVnNum(e.my_score)}đ` : (e.my_status === 'not_started' ? 'Vào thi ›' : 'Đã nộp')}</span></div>`).join('')}</div>`;
      }
      if (grds.length) {
        secMap.grades = `<div class="v75-spot-sec"><div class="v75-spot-sec-title">${NP.icon('sheet', 'ico-sm')} Bảng điểm vnEdu &amp; Thông tư 22 (${grds.length})</div>
          ${grds.map((g) => {
            const tx = Array.isArray(g.tx_scores) ? g.tx_scores.map((x) => (typeof x === 'number' ? fmtVnNum(x) : x)).join(', ') : '';
            return `<div class="v75-spot-row"><div style="flex:1; min-width:0;"><strong>${g.student_name ? `${NP.esc(g.student_name)} · ` : ''}${NP.esc(g.subject_name)} (${NP.esc(g.class_code)} · ${NP.esc(g.semester)})</strong><div class="v75-spot-sub">${tx ? `TX: ${NP.esc(tx)} · ` : ''}GK: <b>${fmtVnNum(g.gk_score)}</b> · CK: <b>${fmtVnNum(g.ck_score)}</b></div></div><span class="badge badge-teal">ĐTB: ${g.grade_mode === 'comment' ? NP.esc(g.avg_text || g.tt22_level) : fmtVnNum(g.avg_score)} · ${NP.esc(g.tt22_level || '')}</span></div>`;
          }).join('')}</div>`;
      }
      if (omrs.length) {
        secMap.omrs = `<div class="v75-spot-sec"><div class="v75-spot-sec-title">${NP.icon('camera', 'ico-sm')} Phiếu chấm OMR của em (${omrs.length})</div>
          ${omrs.map((o) => `<div class="v75-spot-row" data-jump-stu-tab="progress"><div style="flex:1; min-width:0;"><strong>${NP.esc(o.title)}</strong><div class="v75-spot-sub">Môn ${NP.esc(o.subject)}${o.scanned_at ? ` · ${NP.fmtDateTime(o.scanned_at)}` : ''}</div></div><span class="badge badge-success">${fmtVnNum(o.score)}đ</span></div>`).join('')}</div>`;
      }
      if (cond.length) {
        secMap.conduct = `<div class="v75-spot-sec"><div class="v75-spot-sec-title">${NP.icon('award', 'ico-sm')} Thi đua Chi đoàn (${cond.length})</div>
          ${cond.map((c) => `<div class="v75-spot-row" data-jump-conduct="${NP.esc(c.class_code)}"><div style="flex:1; min-width:0;"><strong>Chi đoàn ${NP.esc(c.class_code)}</strong>${c.homeroom_teacher ? ` · GVCN: ${NP.esc(NP.ExamOps?.toTitleCaseVi ? NP.ExamOps.toTitleCaseVi(c.homeroom_teacher) : c.homeroom_teacher)}` : ''}<div class="v75-spot-sub">ĐTB HK1: <b>${fmtVnNum(c.hk1_avg)}</b> · ${NP.esc(c.hk1_rating || '')}</div></div><span class="badge badge-warm">${NP.esc(c.hk1_rank || c.current_week || 'Chi đoàn')}</span></div>`).join('')}</div>`;
      }
      if (sch.length) {
        secMap.schedules = `<div class="v75-spot-sec"><div class="v75-spot-sec-title">${NP.icon('flag', 'ico-sm')} Lịch kiểm tra &amp; Sơ đồ phòng (${sch.length})</div>
          ${sch.map((s) => `<div class="v75-spot-row" data-jump-examops="1"><div style="flex:1; min-width:0;"><strong>Khối ${s.grade} · ${NP.esc(s.subject_name)} (${NP.esc(s.session_part)})</strong><div class="v75-spot-sub">${NP.esc(s.day_label || '')} ${fmtDateVn(s.exam_date)} · Phát đề: <b style="color:#DC2626;">${NP.esc(s.release_time || '—')}</b> · ${NP.esc(s.work_time || '')}</div></div><span class="badge badge-teal">${NP.esc(s.duration_text || '')}</span></div>`).join('')}</div>`;
      }
      if (pccm.length) {
        secMap.pccm = `<div class="v75-spot-sec"><div class="v75-spot-sec-title">${NP.icon('users', 'ico-sm')} Giáo viên giảng dạy &amp; Phân công CM (${pccm.length})</div>
          ${pccm.map((p) => `<div class="v75-spot-row" ${p.teacher_id ? `data-spot-view-gv="${p.teacher_id}"` : ''}><div style="flex:1; min-width:0;"><strong>Lớp ${NP.esc(p.class_code)} · ${NP.esc(p.subject_name)}</strong>${p.is_homeroom ? ' <span class="badge badge-warm" style="font-size:9.5px;">GVCN</span>' : ''}<div class="v75-spot-sub">Giáo viên: <b>${NP.esc(p.teacher_name)}</b></div></div></div>`).join('')}</div>`;
      }
      if (tt.length) {
        secMap.timetable = `<div class="v75-spot-sec"><div class="v75-spot-sec-title">${NP.icon('calendar', 'ico-sm')} Thời khóa biểu (${tt.length} tiết khớp)</div>
          ${tt.slice(0, 14).map((e) => `<div class="v75-spot-row" data-jump-tt="1"><div style="flex:1; min-width:0;"><strong>Lớp ${NP.esc(e.class_code)} · Thứ ${e.day_of_week} · ${NP.esc(e.session_part)} T${e.period_no}</strong><div class="v75-spot-sub">${NP.esc(e.subject_name)}${e.teacher_name ? ` — GV: ${NP.esc(e.teacher_name)}` : ''}</div></div></div>`).join('')}</div>`;
      }
      if (ms.length) {
        secMap.milestones = `<div class="v75-spot-sec"><div class="v75-spot-sec-title">${NP.icon('bell', 'ico-sm')} Mốc thời gian quan trọng (${ms.length})</div>
          ${ms.map((m) => `<div class="v75-spot-row"><div style="flex:1; min-width:0;"><strong>${NP.esc(m.title)}</strong><div class="v75-spot-sub">Ngày ${fmtDateVn(m.milestone_date)}${m.week_label ? ` · ${NP.esc(m.week_label)}` : ''}</div></div></div>`).join('')}</div>`;
      }

      const intent = data.intent || 'person';
      const order = intent === 'class'
        ? ['conduct', 'pccm', 'timetable', 'schedules', 'grades', 'students', 'teachers', 'exams', 'omrs', 'milestones']
        : (intent === 'subject'
          ? ['exams', 'grades', 'omrs', 'schedules', 'pccm', 'timetable', 'teachers', 'students', 'conduct', 'milestones']
          : ['teachers', 'students', 'exams', 'grades', 'omrs', 'conduct', 'pccm', 'schedules', 'timetable', 'milestones']);
      const sections = order.map((k) => secMap[k]).filter(Boolean);
      resBox.innerHTML = sections.join('');
      resBox.querySelectorAll('[data-jump-exam]').forEach((el) => {
        el.onclick = () => { const code = el.dataset.jumpExam; close(); if (code && NP.openStudentExamLobby) NP.openStudentExamLobby(code); else { NP.state.studentPortalTab = 'exams'; NP.renderStudentShell?.(); } };
      });
      resBox.querySelectorAll('[data-jump-stu-tab]').forEach((el) => { el.onclick = () => { close(); NP.state.studentPortalTab = el.dataset.jumpStuTab; NP.renderStudentShell?.(); }; });
      resBox.querySelectorAll('[data-jump-tt]').forEach((el) => { el.onclick = () => { close(); if (isStu) { NP.state.studentPortalTab = 'timetable'; NP.renderStudentShell?.(); } else { NP.state.teacherTab = 'schedule'; NP.renderTeacherShell?.(); } }; });
      resBox.querySelectorAll('[data-jump-examops]').forEach((el) => { el.onclick = () => { close(); if (isStu) { NP.state.studentPortalTab = 'student_info'; NP.renderStudentShell?.(); } else { NP.state.teacherTab = 'teacher_info'; NP.renderTeacherShell?.(); } }; });
      resBox.querySelectorAll('[data-jump-conduct]').forEach((el) => {
        el.onclick = () => { const c = el.dataset.jumpConduct; close(); if (isStu) { NP.state.studentPortalTab = 'conduct'; NP.renderStudentShell?.(); } else { if (NP.ConductAnalytics?.state && c) NP.ConductAnalytics.state.gvcnClass = c; NP.state.teacherTab = 'homeroom'; NP.renderTeacherShell?.(); } };
      });
      resBox.querySelectorAll('[data-spot-view-gv]').forEach((row) => {
        row.onclick = () => { const tid = row.dataset.spotViewGv; const tObj = tchs.find((x) => x.id === tid); close(); NP.Profile360?.openTeacher360Modal?.(tid, tObj); };
      });
      resBox.querySelectorAll('[data-spot-view-stu]').forEach((row) => {
        row.onclick = () => { const vn = row.dataset.spotViewStu; const sObj = stus.find((x) => x.vnedu_code === vn); close(); NP.Profile360?.openStudent360Modal?.(vn, sObj || { full_name: row.dataset.spotStuname }); };
      });
      resBox.querySelectorAll('[data-spot-edit-gv]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); const tObj = tchs.find((x) => x.id === b.dataset.spotEditGv); close(); if (tObj) openInlineEditTeacherModal(tObj); }; });
      resBox.querySelectorAll('[data-spot-edit-stu]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); const sObj = stus.find((x) => x.vnedu_code === b.dataset.spotEditStu); close(); if (sObj) openInlineEditStudentModal(sObj); }; });
    };

    const runSearch = async (q) => {
      const clean = String(q || '').trim();
      V75.lastQuery = clean;
      if (!clean) return;
      const mySeq = ++reqSeq;
      resBox.innerHTML = `<div style="text-align:center; padding:26px;"><div class="spinner-ring" style="margin:0 auto 8px;"></div><div style="font-size:12.5px; color:var(--text-sub);">Đang tìm kiếm 360° cho “${NP.esc(clean)}”...</div></div>`;
      try {
        const r = await NP.rpc('rpc_global_spotlight_search', { p_token: NP.state.session.token, p_query: clean }, 10000);
        if (mySeq !== reqSeq) return;
        renderResults(r || { query: clean });
      } catch (err) {
        if (mySeq !== reqSeq) return;
        resBox.innerHTML = `<div class="info-banner danger" style="margin:12px;">${NP.esc(err.message || 'Chưa kích hoạt SQL V7.5 Tìm kiếm 360°.')}</div>`;
      }
    };

    inp.oninput = () => { clearTimeout(timer); timer = setTimeout(() => runSearch(inp.value), 260); };
    inp.onkeydown = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'Enter') { clearTimeout(timer); runSearch(inp.value); } };
    bd.querySelectorAll('[data-sq]').forEach((b) => { b.onclick = () => { inp.value = b.dataset.sq; runSearch(b.dataset.sq); inp.focus(); }; });
    setTimeout(() => { inp.focus(); if (inp.value.trim()) runSearch(inp.value); }, 30);
  }

  if (!window.__NP_V75_KEYS__) {
    window.__NP_V75_KEYS__ = true;
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k' && NP.state?.session?.token) {
        e.preventDefault();
        openSpotlightSearch();
      }
    });
  }

  function renderDynamicFieldInputsHtml(entityType, existingExtra = {}) {
    const defs = (V75.fieldDefs || []).filter((d) => d.entity_type === entityType);
    if (!defs.length) return '';
    return `
      <div style="margin-top:10px; padding:10px 12px; border-radius:11px; background:var(--bg-main); border:1px solid var(--border);">
        <div style="font-size:11.8px; font-weight:800; color:var(--primary-hover); margin-bottom:7px;">Trường thông tin mở rộng (CCCD, Ngày sinh, Hồ sơ động):</div>
        <div class="form-grid-2">
          ${defs.map((d) => {
            const val = existingExtra && existingExtra[d.field_key] != null ? String(existingExtra[d.field_key]) : '';
            const inpType = d.field_type === 'number' ? 'number' : 'text';
            return `<div class="form-group" style="margin-bottom:6px;">
              <label class="form-label">${NP.esc(d.field_label)}${d.is_sensitive ? ' ' + NP.icon('lock', 'ico-xs') : ''}</label>
              <input class="form-control v75-dyn-inp" data-fkey="${NP.esc(d.field_key)}" type="${inpType}" value="${NP.esc(val)}" placeholder="${d.field_type === 'date' ? 'DD/MM/YYYY' : 'Nhập ' + NP.esc(d.field_label)}" />
            </div>`;
          }).join('')}
        </div>
      </div>`;
  }

  function collectDynamicFields(root) {
    const extra = {};
    (root || document).querySelectorAll('.v75-dyn-inp').forEach((inp) => { const k = inp.dataset.fkey; if (k) extra[k] = inp.value.trim(); });
    return extra;
  }

  async function openInlineEditTeacherModal(t, onSaved) {
    await loadCustomFieldDefs();
    NP.openModal({
      title: `Sửa trực tiếp Hồ sơ Giáo viên`, icon: 'edit',
      bodyHtml: `
        <div class="form-group"><label class="form-label">Họ và tên chuẩn (tự đồng bộ sang PCCM &amp; Coi thi) *</label><input id="v75-et-name" class="form-control" value="${NP.esc(t.full_name || '')}" /></div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Môn giảng dạy chính</label><input id="v75-et-sub" class="form-control" value="${NP.esc(t.subject_specialty || '')}" /></div>
          <div class="form-group"><label class="form-label">Số điện thoại</label><input id="v75-et-phone" class="form-control" value="${NP.esc(t.phone || '')}" /></div>
        </div>
        <div class="form-group"><label class="form-label">Lớp Chủ nhiệm (nếu có)</label><input id="v75-et-hr" class="form-control code-mono" value="${NP.esc(t.homeroom_class_code || '')}" placeholder="VD: 12B1" /></div>
        ${renderDynamicFieldInputsHtml('teacher', t.extra_fields || {})}`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button type="button" class="btn btn-primary btn-sm" id="btn-v75-et-save">${NP.icon('save', 'ico-sm')} Lưu thay đổi</button>`
    });
    document.getElementById('btn-v75-et-save').onclick = async () => {
      const name = document.getElementById('v75-et-name').value.trim();
      if (!name) return NP.toast('Họ tên giáo viên không được để trống.', 'warn');
      try {
        const r = await NP.rpc('rpc_admin_inline_update_teacher', {
          p_token: NP.state.session.token, p_teacher_id: t.id,
          p_payload: { full_name: name, subject_specialty: document.getElementById('v75-et-sub').value.trim(), phone: document.getElementById('v75-et-phone').value.trim(), homeroom_class_code: document.getElementById('v75-et-hr').value.trim().toUpperCase(), extra_fields: collectDynamicFields(document) }
        });
        NP.closeModal(); NP.toast(r.message || 'Đã sửa hồ sơ giáo viên!', 'success');
        if (typeof onSaved === 'function') onSaved();
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  function openInlineEditPccmModal(row, onSaved) {
    NP.openModal({
      title: `Sửa trực tiếp Phân công (${row.class_code})`, icon: 'edit', size: 'sm',
      bodyHtml: `
        <div class="form-group"><label class="form-label">Tên Giáo viên chuẩn trong PCCM *</label><input id="v75-ep-name" class="form-control" value="${NP.esc(row.teacher_name_raw || '')}" /></div>
        <div class="form-group"><label class="form-label">Môn học</label><input id="v75-ep-sub" class="form-control" value="${NP.esc(row.subject_name || '')}" /></div>
        <label style="display:flex; align-items:center; gap:8px; font-size:13px; cursor:pointer; margin-top:4px;"><input type="checkbox" id="v75-ep-hr" ${row.is_homeroom ? 'checked' : ''} /> <strong>Là Giáo viên Chủ nhiệm lớp ${NP.esc(row.class_code)}</strong></label>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button type="button" class="btn btn-primary btn-sm" id="btn-v75-ep-save">${NP.icon('save', 'ico-sm')} Lưu dòng PCCM</button>`
    });
    if (NP.SmartPicker?.attachAutocomplete) {
      NP.SmartPicker.attachAutocomplete(document.getElementById('v75-ep-name'), () => {
        const set = new Set();
        (NP.ExamOps?.state?.data?.teacher_dictionary || []).forEach((d) => { if (d.full_name) set.add(d.full_name); });
        (NP.state?.adminTeachers || []).forEach((t) => { if (t.full_name) set.add(t.full_name); });
        return [...set];
      });
      NP.SmartPicker.attachAutocomplete(document.getElementById('v75-ep-sub'), () => NP.SmartPicker.SUBJECT_LIST_14);
    }
    document.getElementById('btn-v75-ep-save').onclick = async () => {
      try {
        const r = await NP.rpc('rpc_admin_inline_update_pccm_row', {
          p_token: NP.state.session.token, p_row_id: row.id,
          p_payload: { teacher_name_raw: document.getElementById('v75-ep-name').value.trim(), subject_name: document.getElementById('v75-ep-sub').value.trim(), is_homeroom: !!document.getElementById('v75-ep-hr').checked }
        });
        NP.closeModal(); NP.toast(r.message || 'Đã cập nhật dòng PCCM!', 'success');
        if (typeof onSaved === 'function') onSaved();
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  async function openInlineEditStudentModal(s, onSaved) {
    await loadCustomFieldDefs();
    NP.openModal({
      title: `Sửa trực tiếp Hồ sơ Học sinh (${s.class_code || ''})`, icon: 'edit',
      bodyHtml: `
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Mã học sinh vnEdu</label><input class="form-control code-mono" value="${NP.esc(s.vnedu_code || '')}" readonly /></div>
          <div class="form-group"><label class="form-label">Họ và tên chuẩn *</label><input id="v75-es-name" class="form-control" value="${NP.esc(s.full_name || '')}" /></div>
        </div>
        ${renderDynamicFieldInputsHtml('student', s.extra_fields || {})}`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button type="button" class="btn btn-primary btn-sm" id="btn-v75-es-save">${NP.icon('save', 'ico-sm')} Lưu hồ sơ HS</button>`
    });
    document.getElementById('btn-v75-es-save').onclick = async () => {
      try {
        const r = await NP.rpc('rpc_admin_inline_update_student', {
          p_token: NP.state.session.token, p_vnedu_code: s.vnedu_code,
          p_payload: { full_name: document.getElementById('v75-es-name').value.trim(), extra_fields: collectDynamicFields(document) }
        });
        NP.closeModal(); NP.toast(r.message || 'Đã cập nhật hồ sơ học sinh!', 'success');
        if (typeof onSaved === 'function') onSaved();
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  async function renderCustomFieldsManagerCard(slot) {
    if (!slot) return;
    await loadCustomFieldDefs(true);
    const defs = V75.fieldDefs || [];
    slot.innerHTML = `
      <div class="card" style="margin-top:12px;">
        <div class="card-header"><strong>Trường Dữ Liệu Động Hồ sơ GV &amp; HS (Thêm CCCD, Ngày sinh... không cần viết code)</strong><span class="badge badge-teal">${defs.length} trường</span></div>
        <div class="card-body">
          <div class="form-grid-3" style="margin-bottom:8px;">
            <div class="form-group" style="margin:0;"><label class="form-label">Áp dụng cho</label><select id="cf-ent" class="form-control"><option value="student">Học sinh</option><option value="teacher">Giáo viên</option></select></div>
            <div class="form-group" style="margin:0;"><label class="form-label">Tên trường thông tin mới *</label><input id="cf-lbl" class="form-control" placeholder="VD: Dân tộc / Nơi sinh / Email phụ huynh" /></div>
            <div class="form-group" style="margin:0;"><label class="form-label">Kiểu dữ liệu</label><select id="cf-type" class="form-control"><option value="text">Chữ / Mã số</option><option value="date">Ngày tháng</option><option value="number">Số</option></select></div>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
            <label style="display:inline-flex; align-items:center; gap:6px; font-size:12.5px; cursor:pointer;"><input type="checkbox" id="cf-sens" checked /> ${NP.icon('lock', 'ico-xs')} Bảo mật (chỉ Admin &amp; chủ tài khoản xem)</label>
            <button type="button" class="btn btn-primary btn-sm" id="btn-cf-add">${NP.icon('plus', 'ico-sm')} Thêm trường mới</button>
          </div>
          <div class="table-wrap"><table class="data-table">
            <thead><tr><th>Đối tượng</th><th>Tên trường</th><th>Mã khóa</th><th>Kiểu</th><th style="text-align:right;">Xóa</th></tr></thead>
            <tbody>
              ${defs.map((d) => `<tr><td><span class="badge ${d.entity_type === 'teacher' ? 'badge-warm' : 'badge-teal'}">${d.entity_type === 'teacher' ? 'Giáo viên' : 'Học sinh'}</span></td><td><strong>${NP.esc(d.field_label)}</strong>${d.is_sensitive ? ' ' + NP.icon('lock', 'ico-xs') : ''}</td><td class="code-mono" style="font-size:11.5px;">${NP.esc(d.field_key)}</td><td>${NP.esc(d.field_type)}</td><td style="text-align:right;"><button type="button" class="btn-icon danger" data-del-cf="${d.id}">${NP.icon('trash', 'ico-sm')}</button></td></tr>`).join('')}
            </tbody>
          </table></div>
        </div>
      </div>`;
    document.getElementById('btn-cf-add').onclick = async () => {
      const lbl = document.getElementById('cf-lbl').value.trim();
      if (!lbl) return NP.toast('Vui lòng nhập Tên trường thông tin.', 'warn');
      try {
        const r = await NP.rpc('rpc_admin_save_custom_field_def', {
          p_token: NP.state.session.token,
          p_payload: { entity_type: document.getElementById('cf-ent').value, field_label: lbl, field_type: document.getElementById('cf-type').value, is_sensitive: !!document.getElementById('cf-sens').checked }
        });
        NP.toast(r.message || 'Đã thêm trường mới!', 'success'); renderCustomFieldsManagerCard(slot);
      } catch (err) { NP.toast(err.message, 'error'); }
    };
    slot.querySelectorAll('[data-del-cf]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Xóa định nghĩa trường mở rộng này?')) return;
        try {
          await NP.rpc('rpc_admin_delete_custom_field_def', { p_token: NP.state.session.token, p_id: b.dataset.delCf });
          NP.toast('Đã xóa trường mở rộng.', 'success'); renderCustomFieldsManagerCard(slot);
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });
  }

  NP.SpotlightV75 = {
    version: 'V8.0', state: V75, openSpotlightSearch, loadCustomFieldDefs,
    openInlineEditTeacherModal, openInlineEditPccmModal, openInlineEditStudentModal,
    renderCustomFieldsManagerCard, getFocusWorkspace, setFocusWorkspace,
    clearCache: () => { V75.fieldDefsLoaded = false; V75.lastQuery = ''; }
  };
})();
