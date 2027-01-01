// =====================================================================
// NGỌC PHÚ PHYSICS — V7.7 Pro: module-timetable-sub.js
// 1. Tra cứu Thời khóa biểu Toàn trường (25 Lớp & 54 Giáo viên) cho mọi người dùng
// 2. Động cơ Dạy thay / Đổi tiết Thông minh (Đi công tác 1, 2, 3+ ngày ->
//    Lọc 3 tầng GV trống tiết -> Gợi ý Đổi tiết cùng lớp + Dạy trả chéo ->
//    Tự cập nhật màu nền & viền cảnh báo trên TKB GV & HS + Tự hoàn tác về TKB gốc!)
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const DAYS_VN = [
    { d: 2, short: 'T2', name: 'Thứ 2' },
    { d: 3, short: 'T3', name: 'Thứ 3' },
    { d: 4, short: 'T4', name: 'Thứ 4' },
    { d: 5, short: 'T5', name: 'Thứ 5' },
    { d: 6, short: 'T6', name: 'Thứ 6' },
    { d: 7, short: 'T7', name: 'Thứ 7' }
  ];

  const TS = {
    loaded: false,
    data: { version: null, entries: [], overrides: [], my_alerts: [], my_name: '', my_class: '', is_admin: false, role: 'student' },
    historyOverrides: [],
    hubTab: 'classes',       // 'classes' | 'teachers' | 'sub_engine' | 'history'
    weekOffset: 0,           // 0 = tuần hiện tại, +1 = tuần sau, -1 = tuần trước
    sessionPart: 'Sáng',     // 'Sáng' | 'Chiều'
    selectedClass: '',
    selectedTeacher: '',
    teacherSearch: '',
    // Smart Sub / Swap Planner state
    absentTeacher: '',
    absentFrom: '',
    absentDays: 1,
    absentReason: '',
    expandedLessonKey: '',   // dateIso|session|period|class
    customReturnOpenFor: ''  // teacherName for custom return lesson picker
  };

  function pad2(n) { return String(n).padStart(2, '0'); }
  function toIso(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
  function getTodayIso() { return toIso(new Date()); }
  function addDays(iso, delta) {
    const p = String(iso || getTodayIso()).split('-').map(Number);
    return toIso(new Date(p[0], (p[1] || 1) - 1, (p[2] || 1) + delta));
  }
  function fmtDateVn(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
  }
  function fmtShortVn(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}` : String(iso || '');
  }
  function getDowFromIso(iso) {
    const p = String(iso || '').split('-').map(Number);
    const g = new Date(p[0], (p[1] || 1) - 1, p[2] || 1).getDay(); // 0=CN, 1=T2..6=T7
    return g === 0 ? 8 : (g + 1); // 2..7, 8=CN
  }
  function normVi(s) {
    return (NP.removeAccents ? NP.removeAccents(String(s || '')) : String(s || ''))
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function getSubjColor(sub) {
    const n = normVi(sub);
    if (n.includes('toan')) return '#2563EB';
    if (n.includes('vat li') || n.includes('vat ly') || n === 'ly') return '#07A4B5';
    if (n.includes('hoa')) return '#7C3AED';
    if (n.includes('sinh') && !n.includes('hoat')) return '#059669';
    if (n.includes('van')) return '#E11D48';
    if (n.includes('anh')) return '#4F46E5';
    if (n.includes('su')) return '#D97706';
    if (n.includes('dia')) return '#0891B2';
    if (n.includes('gdkt') || n.includes('ktpl')) return '#EA580C';
    if (n.includes('tin')) return '#1E293B';
    if (n.includes('cong nghe')) return '#0D9488';
    if (n.includes('qp')) return '#15803D';
    if (n.includes('gdtc')) return '#16A34A';
    if (n.includes('chao co') || n.includes('shl')) return '#F59E0B';
    return '#64748B';
  }
  function ovTypeLabel(t) {
    if (t === 'swap') return 'ĐỔI TIẾT';
    if (t === 'makeup') return 'DẠY TRẢ';
    if (t === 'cancel') return 'TẠM NGHỈ';
    return 'DẠY THAY';
  }

  // Tính ngày dương lịch (YYYY-MM-DD) của Thứ 2..Thứ 7 cho tuần lệch weekOffset
  function getWeekDatesMap(weekOffset = 0) {
    const now = new Date();
    const hour = now.getHours();
    const jsDay = now.getDay();
    const isEvening = hour >= 17;
    const isSunday = jsDay === 0;
    const isSatEve = jsDay === 6 && isEvening;

    const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (isSunday) mon.setDate(mon.getDate() + 1);
    else if (isSatEve) mon.setDate(mon.getDate() + 2);
    else mon.setDate(mon.getDate() - (jsDay - 1));
    mon.setDate(mon.getDate() + weekOffset * 7);

    const isoByDow = {};
    for (let d = 2; d <= 7; d++) {
      isoByDow[d] = toIso(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + (d - 2)));
    }
    const todayIso = toIso(now);
    const tmrIso = (isSunday || isSatEve) ? isoByDow[2] : (isEvening ? addDays(todayIso, 1) : '');
    return { isoByDow, todayIso, tmrIso, isEvening, monIso: isoByDow[2], satIso: isoByDow[7] };
  }

  async function loadFullTimetable(force = false) {
    if (!NP.state?.session?.token) return TS.data;
    if (TS.loaded && !force) return TS.data;
    try {
      const today = getTodayIso();
      const res = await NP.rpc('rpc_get_school_full_timetable', {
        p_token: NP.state.session.token,
        p_date_from: addDays(today, -21),
        p_date_to: addDays(today, 45)
      }, 14000);
      if (res && res.ok) {
        TS.data = res;
        TS.loaded = true;
      }
    } catch (e) {}
    return TS.data;
  }

  // ===================================================================
  // 1. BỘ HỢP NHẤT LỚP PHỦ ĐỔI TIẾT THEO NGÀY (TỰ HOÀN TÁC KHI QUA NGÀY!)
  // ===================================================================
  function getActiveOverrideForClassSlot(dateIso, classCode, sessionPart, periodNo) {
    if (!dateIso || !classCode) return null;
    const cls = String(classCode).toUpperCase().trim();
    const list = TS.data?.overrides || [];
    return list.find((o) =>
      o.status === 'active'
      && String(o.override_date || '').slice(0, 10) === dateIso
      && String(o.class_code || '').toUpperCase().trim() === cls
      && o.session_part === sessionPart
      && Number(o.period_no) === Number(periodNo)
    ) || null;
  }

  // Trả về danh sách tiết hiệu lực của 1 giáo viên tại 1 ô (ngày, buổi, tiết) — xét cả Dạy thay vào lẫn Bị thay ra!
  function getEffectiveTeacherSlot(dateIso, teacherName, sessionPart, periodNo) {
    const tNorm = normVi(teacherName);
    if (!tNorm) return null;
    const dow = getDowFromIso(dateIso);
    const ovs = (TS.data?.overrides || []).filter((o) =>
      o.status === 'active'
      && String(o.override_date || '').slice(0, 10) === dateIso
      && o.session_part === sessionPart
      && Number(o.period_no) === Number(periodNo)
    );

    // 1. Giáo viên này được phân công DẠY THAY / ĐỔI TIẾT / DẠY TRẢ vào tiết này!
    const incoming = ovs.find((o) => normVi(o.new_teacher) === tNorm);
    if (incoming) {
      return {
        isOverride: true, isIncoming: true, isReplacedOut: false,
        kind: incoming.override_type,
        class_code: incoming.class_code,
        subject_name: incoming.new_subject,
        teacher_name: incoming.new_teacher,
        note: incoming.original_teacher ? `Thay ${incoming.original_teacher}` : '',
        ov: incoming
      };
    }

    // 2. Giáo viên này có tiết gốc nhưng ĐÃ CÓ NGƯỜI KHÁC DẠY THAY (hiển thị gạch mờ + báo tên người dạy thay!)
    const outgoing = ovs.find((o) => normVi(o.original_teacher) === tNorm);
    if (outgoing) {
      return {
        isOverride: true, isIncoming: false, isReplacedOut: true,
        kind: outgoing.override_type,
        class_code: outgoing.class_code,
        subject_name: outgoing.original_subject,
        teacher_name: outgoing.new_teacher,
        note: `GV ${outgoing.new_teacher} dạy thay`,
        ov: outgoing
      };
    }

    // 3. Tiết gốc bình thường
    const base = (TS.data?.entries || []).find((e) =>
      Number(e.day_of_week) === dow
      && e.session_part === sessionPart
      && Number(e.period_no) === Number(periodNo)
      && normVi(e.teacher_name) === tNorm
    );
    if (!base) return null;
    return {
      isOverride: false, isIncoming: false, isReplacedOut: false,
      class_code: base.class_code,
      subject_name: base.subject_name,
      teacher_name: base.teacher_name,
      room: base.room || ''
    };
  }

  // Banner Thông báo Đổi tiết / Dạy thay nổi bật cho Trang chủ GV & HS!
  function buildUpcomingAlertsBannerHtml() {
    const alerts = TS.data?.my_alerts || [];
    if (!alerts.length) return '';
    const todayIso = getTodayIso();
    const tmrIso = addDays(todayIso, 1);
    const isStu = NP.state?.session?.role === 'student';
    return `
      <div class="v77-sub-alert-banner">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:7px;">
          <span class="v77-sub-badge">${NP.icon('bell', 'ico-sm')} THÔNG BÁO ĐỔI TIẾT / DẠY THAY TKB (${alerts.length} tiết)</span>
          <button type="button" class="btn btn-sm v77-sub-jumpbtn" id="btn-v77-alert-jump">Xem chi tiết TKB ›</button>
        </div>
        <div style="display:flex; flex-direction:column; gap:6px;">
          ${alerts.slice(0, 5).map((o) => {
            const dIso = String(o.override_date || '').slice(0, 10);
            const tag = dIso === todayIso ? 'HÔM NAY' : (dIso === tmrIso ? 'NGÀY MAI' : fmtDateVn(dIso));
            return `<div class="v77-sub-alert-row">
              <div style="flex:1; min-width:0;">
                <div><strong>${tag} · ${NP.esc(o.session_part)} Tiết ${o.period_no} · Lớp ${NP.esc(o.class_code)}</strong> <span class="badge badge-warm" style="font-size:9.8px; margin-left:4px;">${ovTypeLabel(o.override_type)}</span></div>
                <div style="font-size:12px; opacity:0.94; margin-top:2px;">
                  ${isStu
                    ? `Đổi sang môn <strong>${NP.esc(o.new_subject)}</strong> (GV <strong>${NP.esc(o.new_teacher)}</strong>)${o.original_subject ? ` thay cho ${NP.esc(o.original_subject)}` : ''}`
                    : `GV <strong>${NP.esc(o.new_teacher)}</strong> dạy <strong>${NP.esc(o.new_subject)}</strong>${o.original_teacher ? ` thay cho GV ${NP.esc(o.original_teacher)}` : ''}${o.reason ? ` (${NP.esc(o.reason)})` : ''}`}
                </div>
              </div>
            </div>`;
          }).join('')}
        </div>
        <div style="font-size:11px; opacity:0.86; margin-top:6px;">✦ Lưu ý: Qua ngày đổi tiết, thời khóa biểu sẽ tự động khôi phục về Thời khóa biểu gốc.</div>
      </div>`;
  }

  function computeWeekOffsetForDate(targetIso) {
    if (!targetIso) return 0;
    const wk0 = getWeekDatesMap(0);
    const p0 = wk0.monIso.split('-').map(Number);
    const p1 = String(targetIso).slice(0, 10).split('-').map(Number);
    const d0 = new Date(p0[0], p0[1] - 1, p0[2]);
    const d1 = new Date(p1[0], p1[1] - 1, p1[2]);
    return Math.floor((d1 - d0) / (7 * 86400000));
  }

  function bindAlertJumpButton(root) {
    const b = (root || document).querySelector('#btn-v77-alert-jump');
    if (!b) return;
    b.onclick = () => {
      const firstAl = (TS.data?.my_alerts || [])[0];
      if (firstAl) {
        TS.weekOffset = computeWeekOffsetForDate(firstAl.override_date);
        TS.sessionPart = firstAl.session_part || 'Sáng';
        if (firstAl.class_code) TS.selectedClass = firstAl.class_code;
      }
      if (NP.state?.session?.role === 'student') {
        NP.state.studentPortalTab = 'stu_school_tt';
        TS.hubTab = 'classes';
        NP.renderStudentShell?.();
      } else {
        TS.hubTab = 'teachers';
        if (NP.state.teacherTab === 'school_timetable') renderSchoolTimetableHub(document.getElementById('teacher-main'), false);
        else { NP.state.teacherTab = 'school_timetable'; NP.renderTeacherShell?.(); }
      }
    };
  }

  // ===================================================================
  // 2. THUẬT TOÁN TÌM NGƯỜI DẠY THAY / ĐỔI TIẾT THÔNG MINH 3 TẦNG
  // ===================================================================
  function getAllTeachersList() {
    const map = new Map();
    (TS.data?.entries || []).forEach((e) => {
      const nm = String(e.teacher_name || '').trim();
      if (!nm || nm.split(' ').length < 2) return;
      const k = normVi(nm);
      if (!map.has(k)) map.set(k, { name: nm, norm: k, subjects: new Set(), classes: new Set(), lessons: [] });
      const it = map.get(k);
      if (e.subject_name) it.subjects.add(e.subject_name);
      if (e.class_code) it.classes.add(e.class_code);
      it.lessons.push(e);
    });
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }

  function getAllClassesList() {
    return [...new Set((TS.data?.entries || []).map((e) => e.class_code).filter((c) => /^1[0-2][A-E]\d{1,2}$/i.test(c)))].sort();
  }

  function isTeacherBusyAt(teacherNorm, dateIso, sessionPart, periodNo) {
    const dow = getDowFromIso(dateIso);
    if (dow < 2 || dow > 7) return true;
    const ovs = (TS.data?.overrides || []).filter((o) =>
      o.status === 'active'
      && String(o.override_date || '').slice(0, 10) === dateIso
      && o.session_part === sessionPart
      && Number(o.period_no) === Number(periodNo)
    );
    // Bận nếu đang nhận dạy thay vào tiết đó
    if (ovs.some((o) => normVi(o.new_teacher) === teacherNorm)) return true;
    // Rảnh nếu tiết gốc đã có người khác dạy thay!
    if (ovs.some((o) => normVi(o.original_teacher) === teacherNorm)) return false;
    return (TS.data?.entries || []).some((e) =>
      Number(e.day_of_week) === dow
      && e.session_part === sessionPart
      && Number(e.period_no) === Number(periodNo)
      && normVi(e.teacher_name) === teacherNorm
    );
  }

  function findSmartSubstitutes(lesson, absentStartIso, absentEndIso) {
    const allTeachers = getAllTeachersList();
    const absNorm = normVi(lesson.teacher_name);
    const subjNorm = normVi(lesson.subject_name);
    const cls = lesson.class_code;

    const group1SameClass = [];
    const group2SameSubj = [];
    const group3OtherFree = [];

    // Quét 14 ngày kế tiếp (sau ngày kết thúc đi công tác) để gợi ý tự động các tiết GV A có thể DẠY TRẢ lại cho GV B!
    const findReturnSlotsForPair = (candTeacher) => {
      const returns = [];
      const startSearch = addDays(absentEndIso, 1);
      for (let d = 0; d < 14 && returns.length < 4; d++) {
        const dt = addDays(startSearch, d);
        const dow = getDowFromIso(dt);
        if (dow < 2 || dow > 7) continue;
        // Tìm tiết mà GV B (candTeacher) đang dạy CHÍNH LỚP cls vào ngày dt, mà GV A đang RẢNH!
        const bLessons = candTeacher.lessons.filter((e) => Number(e.day_of_week) === dow && e.class_code === cls);
        bLessons.forEach((bl) => {
          if (returns.length >= 4) return;
          if (!isTeacherBusyAt(absNorm, dt, bl.session_part, bl.period_no)) {
            returns.push({
              date: dt, dow, session_part: bl.session_part, period_no: bl.period_no,
              class_code: cls, b_subject: bl.subject_name
            });
          }
        });
      }
      return returns;
    };

    allTeachers.forEach((t) => {
      if (t.norm === absNorm) return;
      if (isTeacherBusyAt(t.norm, lesson.date, lesson.session_part, lesson.period_no)) return;

      const teachesSameClass = t.classes.has(cls);
      const teachesSameSubj = [...t.subjects].some((s) => normVi(s) === subjNorm);
      // Lấy môn GV này dạy ở lớp cls (nếu có) hoặc môn chính
      const classSubj = (t.lessons.find((e) => e.class_code === cls && !/ch[àa]o|shl|shcn/i.test(e.subject_name))?.subject_name)
        || ([...t.subjects].find((s) => !/ch[àa]o|shl|shcn/i.test(s)))
        || lesson.subject_name;

      if (teachesSameClass) {
        group1SameClass.push({ teacher: t, classSubj, returnSlots: findReturnSlotsForPair(t) });
      } else if (teachesSameSubj) {
        group2SameSubj.push({ teacher: t, classSubj: lesson.subject_name, returnSlots: [] });
      } else {
        group3OtherFree.push({ teacher: t, classSubj, returnSlots: [] });
      }
    });

    return { group1SameClass, group2SameSubj, group3OtherFree };
  }

  // ===================================================================
  // 3. MÀN HÌNH CHÍNH: TKB TOÀN TRƯỜNG (25 LỚP · 54 GV) & DẠY THAY / ĐỔI TIẾT
  // ===================================================================
  async function renderSchoolTimetableHub(container, force = true) {
    if (!container) return;
    const isStu = NP.state?.session?.role === 'student';
    if (isStu && (TS.hubTab === 'sub_engine' || TS.hubTab === 'history')) TS.hubTab = 'classes';

    if (force || !TS.loaded) {
      container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Thời khóa biểu Toàn trường (25 lớp &amp; 54 Giáo viên)...</p></div></div>`;
      await loadFullTimetable(true);
    }

    const classes = getAllClassesList();
    const teachers = getAllTeachersList();
    if (!TS.selectedClass) TS.selectedClass = TS.data.my_class || classes[0] || '12B1';
    if (!TS.selectedTeacher) {
      const myHit = teachers.find((t) => t.norm === normVi(TS.data.my_name || NP.state?.session?.user?.full_name || ''));
      TS.selectedTeacher = myHit ? myHit.name : (teachers[0]?.name || '');
    }
    if (!TS.absentTeacher) TS.absentTeacher = TS.selectedTeacher;
    if (!TS.absentFrom) {
      const tmr = addDays(getTodayIso(), 1);
      TS.absentFrom = getDowFromIso(tmr) === 8 ? addDays(tmr, 1) : tmr;
    }

    const wk = getWeekDatesMap(TS.weekOffset);
    const activeOvCnt = (TS.data.overrides || []).filter((o) => String(o.override_date || '').slice(0, 10) >= getTodayIso()).length;

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">${isStu ? 'Thời khóa biểu Toàn trường (25 Lớp &amp; 54 GV)' : 'TKB Toàn trường &amp; Điều phối Dạy thay / Đổi tiết'}</h1>
          <p class="page-sub">${TS.data.version ? `${NP.esc(TS.data.version.title)} · ` : ''}Tra cứu lịch học 25 lớp &amp; lịch dạy 54 giáo viên${!isStu ? ' — lọc tức thì giáo viên trống tiết để dạy thay / đổi tiết, tự cập nhật &amp; tự hoàn tác về TKB gốc.' : '.'}</p>
        </div>
        <div class="toolbar-right" style="gap:6px;">
          <button type="button" class="btn btn-outline btn-sm" id="btn-v77-ref">${NP.icon('refresh', 'ico-sm')} Làm mới</button>
        </div>
      </div>

      ${buildUpcomingAlertsBannerHtml()}

      <div class="v67-sw-tabs" style="grid-template-columns:repeat(${isStu ? 2 : 4}, minmax(0,1fr)); margin-bottom:12px;">
        <button type="button" class="v67-sw-tab ${TS.hubTab === 'classes' ? 'active' : ''}" data-v77-tab="classes">TKB 25 Lớp</button>
        <button type="button" class="v67-sw-tab ${TS.hubTab === 'teachers' ? 'active' : ''}" data-v77-tab="teachers">TKB 54 Giáo viên</button>
        ${!isStu ? `<button type="button" class="v67-sw-tab ${TS.hubTab === 'sub_engine' ? 'active' : ''}" data-v77-tab="sub_engine">⚡ Dạy thay / Đổi tiết</button>` : ''}
        ${!isStu ? `<button type="button" class="v67-sw-tab ${TS.hubTab === 'history' ? 'active' : ''}" data-v77-tab="history">Lịch sử (${activeOvCnt})</button>` : ''}
      </div>

      <div id="v77-hub-body"></div>`;

    bindAlertJumpButton(container);
    document.getElementById('btn-v77-ref').onclick = () => renderSchoolTimetableHub(container, true);
    container.querySelectorAll('[data-v77-tab]').forEach((b) => {
      b.onclick = () => { TS.hubTab = b.dataset.v77Tab; renderSchoolTimetableHub(container, false); };
    });

    const body = document.getElementById('v77-hub-body');
    if (TS.hubTab === 'classes') renderAllClassesTab(body, classes, wk, () => renderSchoolTimetableHub(container, false));
    else if (TS.hubTab === 'teachers') renderAllTeachersTab(body, teachers, wk, () => renderSchoolTimetableHub(container, false));
    else if (TS.hubTab === 'sub_engine' && !isStu) renderSmartSubEngineTab(body, teachers, () => renderSchoolTimetableHub(container, true));
    else if (TS.hubTab === 'history' && !isStu) renderOverridesHistoryTab(body, () => renderSchoolTimetableHub(container, true));
  }

  function buildWeekNavBarHtml(wk) {
    const lbl = TS.weekOffset === 0 ? 'Tuần hiện tại' : (TS.weekOffset === 1 ? 'Tuần sau' : (TS.weekOffset === -1 ? 'Tuần trước' : `Lệch ${TS.weekOffset > 0 ? '+' : ''}${TS.weekOffset} tuần`));
    return `
      <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
        <button type="button" class="btn btn-outline btn-sm" id="btn-v77-wprev" style="padding:4px 9px;">‹</button>
        <span class="badge badge-teal" style="font-size:11.5px; padding:5px 10px;">${lbl}: ${fmtShortVn(wk.monIso)} – ${fmtShortVn(wk.satIso)}</span>
        <button type="button" class="btn btn-outline btn-sm" id="btn-v77-wnext" style="padding:4px 9px;">›</button>
        ${TS.weekOffset !== 0 ? `<button type="button" class="btn btn-soft btn-sm" id="btn-v77-w0" style="padding:4px 8px;">Về tuần này</button>` : ''}
      </div>`;
  }

  function bindWeekNavButtons(onRefresh) {
    const bp = document.getElementById('btn-v77-wprev');
    const bn = document.getElementById('btn-v77-wnext');
    const b0 = document.getElementById('btn-v77-w0');
    if (bp) bp.onclick = () => { TS.weekOffset--; onRefresh(); };
    if (bn) bn.onclick = () => { TS.weekOffset++; onRefresh(); };
    if (b0) b0.onclick = () => { TS.weekOffset = 0; onRefresh(); };
  }

  // TAB 1: XEM TKB 25 LỚP (CÓ LỚP PHỦ ĐỔI TIẾT ĐỔI MÀU CẢNH BÁO!)
  function renderAllClassesTab(body, classes, wk, onRefresh) {
    const cls = TS.selectedClass;
    const entries = (TS.data.entries || []).filter((e) => e.class_code === cls && e.session_part === TS.sessionPart);
    const cellMap = new Map();
    entries.forEach((e) => cellMap.set(`${e.day_of_week}-${e.period_no}`, e));

    body.innerHTML = `
      <div class="card">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
            <select id="v77-cls-sel" class="form-control" style="width:auto; min-width:118px; height:32px; font-size:13px; font-weight:900;">
              ${classes.map((c) => `<option value="${NP.esc(c)}" ${c === cls ? 'selected' : ''}>Lớp ${NP.esc(c)}</option>`).join('')}
            </select>
            <div class="v67-layout-toggle">
              <button type="button" class="v67-lt-btn ${TS.sessionPart === 'Sáng' ? 'active' : ''}" data-v77-ses="Sáng">Buổi Sáng</button>
              <button type="button" class="v67-lt-btn ${TS.sessionPart === 'Chiều' ? 'active' : ''}" data-v77-ses="Chiều">Buổi Chiều</button>
            </div>
          </div>
          ${buildWeekNavBarHtml(wk)}
        </div>
        <div class="card-body" style="padding:8px;">
          <div class="table-wrap">
            <table class="data-table v69-tt-tbl">
              <thead><tr>
                <th class="v71-sticky-col" style="width:46px; text-align:center;">Tiết</th>
                ${DAYS_VN.map((x) => {
                  const dIso = wk.isoByDow[x.d];
                  const isTmr = wk.tmrIso && dIso === wk.tmrIso;
                  const isTod = dIso === wk.todayIso;
                  return `<th class="${isTmr ? 'v71-th-tmr' : (isTod ? 'v71-th-today' : '')}" style="text-align:center;">
                    <div>${x.short} · ${fmtShortVn(dIso)}</div>
                    ${isTmr ? '<div style="font-size:9px; color:#B45309;">✦ NGÀY MAI</div>' : (isTod ? '<div style="font-size:9px; color:var(--primary-hover);">HÔM NAY</div>' : '')}
                  </th>`;
                }).join('')}
              </tr></thead>
              <tbody>
                ${[1, 2, 3, 4, 5].map((per) => `
                  <tr>
                    <td class="v71-sticky-col" style="text-align:center; font-weight:900; color:var(--primary-hover);">T${per}</td>
                    ${DAYS_VN.map((x) => {
                      const dIso = wk.isoByDow[x.d];
                      const base = cellMap.get(`${x.d}-${per}`);
                      const ov = getActiveOverrideForClassSlot(dIso, cls, TS.sessionPart, per);
                      const isTmr = wk.tmrIso && dIso === wk.tmrIso;
                      const isTod = dIso === wk.todayIso;
                      if (ov) {
                        return `<td class="v69-tt-cell v77-ov-cell">
                          <div class="v77-ov-chip">
                            <span class="v77-ov-tag">${ovTypeLabel(ov.override_type)}</span>
                            <div class="v69-tt-sub" style="color:#9A3412;">${NP.esc(ov.new_subject)}</div>
                            <div class="v69-tt-gv" style="color:#B45309; font-weight:800;">${NP.esc(ov.new_teacher)}</div>
                            ${ov.original_subject ? `<div class="v77-ov-orig">Gốc: ${NP.esc(ov.original_subject)}</div>` : ''}
                          </div>
                        </td>`;
                      }
                      return `<td class="v69-tt-cell ${isTmr ? 'v71-col-tmr' : (isTod ? 'is-today-col' : '')}">
                        ${base ? `<div class="v71-tt-chip" style="border-top:2.5px solid ${getSubjColor(base.subject_name)};">
                          <div class="v69-tt-sub">${NP.esc(base.subject_name)}</div>
                          ${base.teacher_name ? `<div class="v69-tt-gv">${NP.esc(base.teacher_name)}</div>` : ''}
                        </div>` : '<span style="color:var(--border-strong);">—</span>'}
                      </td>`;
                    }).join('')}
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;

    document.getElementById('v77-cls-sel').onchange = (e) => { TS.selectedClass = e.target.value; onRefresh(); };
    body.querySelectorAll('[data-v77-ses]').forEach((b) => { b.onclick = () => { TS.sessionPart = b.dataset.v77Ses; onRefresh(); }; });
    bindWeekNavButtons(onRefresh);
  }

  // TAB 2: XEM TKB 54 GIÁO VIÊN (AI CŨNG XEM ĐƯỢC ĐỂ TRA TIẾT TRỐNG & ĐỔI TIẾT!)
  function renderAllTeachersTab(body, teachers, wk, onRefresh) {
    const q = normVi(TS.teacherSearch);
    const fltT = q ? teachers.filter((t) => t.norm.includes(q) || [...t.subjects].some((s) => normVi(s).includes(q))) : teachers;
    if (fltT.length && !fltT.some((t) => t.name === TS.selectedTeacher)) TS.selectedTeacher = fltT[0].name;
    const curT = teachers.find((t) => t.name === TS.selectedTeacher) || teachers[0];
    const tName = curT ? curT.name : '';
    const amCnt = curT ? curT.lessons.filter((e) => e.session_part === 'Sáng').length : 0;
    const pmCnt = curT ? curT.lessons.filter((e) => e.session_part === 'Chiều').length : 0;
    const isStu = NP.state?.session?.role === 'student';

    body.innerHTML = `
      <div class="card">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <input id="v77-gv-q" class="form-control" style="width:145px; height:32px; font-size:12.2px;" placeholder="Tìm tên GV, môn..." value="${NP.esc(TS.teacherSearch)}" />
            <select id="v77-gv-sel" class="form-control" style="width:auto; min-width:185px; height:32px; font-size:12.8px; font-weight:800;">
              ${fltT.map((t) => `<option value="${NP.esc(t.name)}" ${t.name === tName ? 'selected' : ''}>${NP.esc(t.name)} (${t.lessons.length} tiết)</option>`).join('')}
            </select>
            <div class="v67-layout-toggle">
              <button type="button" class="v67-lt-btn ${TS.sessionPart === 'Sáng' ? 'active' : ''}" data-v77-ses="Sáng">Sáng (${amCnt})</button>
              <button type="button" class="v67-lt-btn ${TS.sessionPart === 'Chiều' ? 'active' : ''}" data-v77-ses="Chiều">Chiều (${pmCnt})</button>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            ${buildWeekNavBarHtml(wk)}
            ${!isStu && tName ? `<button type="button" class="btn btn-primary btn-sm" id="btn-v77-quick-sub">⚡ Tìm dạy thay cho GV này</button>` : ''}
          </div>
        </div>
        <div class="card-body" style="padding:8px;">
          ${curT ? `<div style="font-size:12px; color:var(--text-sub); margin-bottom:7px; padding:0 4px;">
            Giáo viên: <strong style="color:var(--text-main);">${NP.esc(curT.name)}</strong> · Môn: <strong>${NP.esc([...curT.subjects].slice(0, 4).join(', '))}</strong> · Ô trống (<em>Trống tiết</em>) là khung giờ thầy/cô có thể nhận dạy thay hoặc đổi tiết.
          </div>` : ''}
          <div class="table-wrap">
            <table class="data-table v69-tt-tbl">
              <thead><tr>
                <th class="v71-sticky-col" style="width:46px; text-align:center;">Tiết</th>
                ${DAYS_VN.map((x) => {
                  const dIso = wk.isoByDow[x.d];
                  const isTmr = wk.tmrIso && dIso === wk.tmrIso;
                  const isTod = dIso === wk.todayIso;
                  return `<th class="${isTmr ? 'v71-th-tmr' : (isTod ? 'v71-th-today' : '')}" style="text-align:center;">
                    <div>${x.short} · ${fmtShortVn(dIso)}</div>
                    ${isTmr ? '<div style="font-size:9px; color:#B45309;">✦ NGÀY MAI</div>' : (isTod ? '<div style="font-size:9px; color:var(--primary-hover);">HÔM NAY</div>' : '')}
                  </th>`;
                }).join('')}
              </tr></thead>
              <tbody>
                ${[1, 2, 3, 4, 5].map((per) => `
                  <tr>
                    <td class="v71-sticky-col" style="text-align:center; font-weight:900; color:var(--primary-hover);">T${per}</td>
                    ${DAYS_VN.map((x) => {
                      const dIso = wk.isoByDow[x.d];
                      const slot = getEffectiveTeacherSlot(dIso, tName, TS.sessionPart, per);
                      const isTmr = wk.tmrIso && dIso === wk.tmrIso;
                      const isTod = dIso === wk.todayIso;
                      if (slot && slot.isOverride) {
                        return `<td class="v69-tt-cell ${slot.isReplacedOut ? 'v77-ov-out' : 'v77-ov-cell'}">
                          <div class="v77-ov-chip ${slot.isReplacedOut ? 'is-out' : ''}">
                            <span class="v77-ov-tag">${slot.isReplacedOut ? 'ĐÃ CÓ NGƯỜI THAY' : ovTypeLabel(slot.kind)}</span>
                            <div class="v69-tt-sub">Lớp ${NP.esc(slot.class_code)}</div>
                            <div class="v69-tt-gv">${NP.esc(slot.subject_name)}</div>
                            ${slot.note ? `<div class="v77-ov-orig">${NP.esc(slot.note)}</div>` : ''}
                          </div>
                        </td>`;
                      }
                      return `<td class="v69-tt-cell ${isTmr ? 'v71-col-tmr' : (isTod ? 'is-today-col' : '')}">
                        ${slot ? `<div class="v71-tt-chip" style="border-top:2.5px solid ${getSubjColor(slot.subject_name)};">
                          <div class="v69-tt-sub">Lớp ${NP.esc(slot.class_code)}</div>
                          <div class="v69-tt-gv">${NP.esc(slot.subject_name)}</div>
                        </div>` : '<span class="v77-free-slot">Trống</span>'}
                      </td>`;
                    }).join('')}
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;

    document.getElementById('v77-gv-q').oninput = (e) => { TS.teacherSearch = e.target.value; onRefresh(); };
    document.getElementById('v77-gv-sel').onchange = (e) => { TS.selectedTeacher = e.target.value; onRefresh(); };
    body.querySelectorAll('[data-v77-ses]').forEach((b) => { b.onclick = () => { TS.sessionPart = b.dataset.v77Ses; onRefresh(); }; });
    const bQs = document.getElementById('btn-v77-quick-sub');
    if (bQs) bQs.onclick = () => { TS.absentTeacher = tName; TS.hubTab = 'sub_engine'; onRefresh(); };
    bindWeekNavButtons(onRefresh);
  }

  // TAB 3: ĐỘNG CƠ TÌM NGƯỜI DẠY THAY / ĐỔI TIẾT THÔNG MINH 3 TẦNG!
  function renderSmartSubEngineTab(body, teachers, onReload) {
    const absName = TS.absentTeacher || (teachers[0]?.name || '');
    const absNorm = normVi(absName);
    const fromIso = TS.absentFrom || getTodayIso();
    const daysCnt = Math.max(1, Math.min(7, Number(TS.absentDays) || 1));
    const endIso = addDays(fromIso, daysCnt - 1);

    // Liệt kê tất cả các tiết GV A phải dạy trong khoảng [fromIso .. endIso]
    const lessonsToCover = [];
    for (let d = 0; d < daysCnt; d++) {
      const dt = addDays(fromIso, d);
      const dow = getDowFromIso(dt);
      if (dow < 2 || dow > 7) continue;
      const dayBase = (TS.data.entries || [])
        .filter((e) => Number(e.day_of_week) === dow && normVi(e.teacher_name) === absNorm)
        .sort((a, b) => a.session_part.localeCompare(b.session_part) || a.period_no - b.period_no);
      dayBase.forEach((e) => {
        const key = `${dt}|${e.session_part}|${e.period_no}|${e.class_code}`;
        const existingOv = getActiveOverrideForClassSlot(dt, e.class_code, e.session_part, e.period_no);
        lessonsToCover.push(Object.assign({}, e, { date: dt, dow, key, existingOv }));
      });
    }

    body.innerHTML = `
      <div class="card" style="margin-bottom:12px; border:1.5px solid var(--primary);">
        <div class="card-header">
          <strong>⚡ Trợ lý Điều phối Dạy thay &amp; Đổi tiết Thông minh (Đi công tác 1–7 ngày)</strong>
        </div>
        <div class="card-body">
          <div class="form-grid-3">
            <div class="form-group">
              <label class="form-label">Giáo viên bận / đi công tác *</label>
              <select id="v77-abs-gv" class="form-control">
                ${teachers.map((t) => `<option value="${NP.esc(t.name)}" ${t.name === absName ? 'selected' : ''}>${NP.esc(t.name)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Ngày bắt đầu nghỉ / công tác *</label>
              <input id="v77-abs-from" class="form-control" type="date" value="${NP.esc(fromIso)}" />
            </div>
            <div class="form-group">
              <label class="form-label">Số ngày công tác (1, 2, 3... ngày)</label>
              <div style="display:flex; gap:5px; align-items:center;">
                ${[1, 2, 3, 5].map((n) => `<button type="button" class="btn ${daysCnt === n ? 'btn-primary' : 'btn-outline'} btn-sm" data-abs-days="${n}" style="flex:1; padding:6px 4px;">${n} ngày</button>`).join('')}
              </div>
            </div>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">Lý do công tác / đổi tiết (hiển thị trong thông báo GV &amp; HS)</label>
            <input id="v77-abs-rsn" class="form-control" value="${NP.esc(TS.absentReason)}" placeholder="VD: Đi tập huấn chuyên môn tại Sở GD&ĐT 2 ngày" />
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Các tiết cần sắp xếp của ${NP.esc(absName)} (${fmtDateVn(fromIso)}${daysCnt > 1 ? ` → ${fmtDateVn(endIso)}` : ''})</strong>
          <span class="badge badge-teal">${lessonsToCover.length} tiết</span>
        </div>
        <div class="card-body" style="padding:10px 12px;">
          ${!lessonsToCover.length ? `<div class="empty-state" style="padding:24px;"><p style="font-size:13px; color:var(--text-muted);">Giáo viên <strong>${NP.esc(absName)}</strong> không có tiết dạy nào trong khoảng ngày đã chọn (hoặc rơi vào Chủ nhật).</p></div>` : `
            <div style="display:flex; flex-direction:column; gap:10px;">
              ${lessonsToCover.map((ls) => {
                const isExp = TS.expandedLessonKey === ls.key;
                const ov = ls.existingOv;
                let suggHtml = '';
                if (isExp) {
                  const res = findSmartSubstitutes(ls, fromIso, endIso);
                  const renderCandCard = (item, tierTag, tierCls) => {
                    const t = item.teacher;
                    const customOpen = TS.customReturnOpenFor === `${ls.key}::${t.name}`;
                    return `
                      <div class="v77-cand-card">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
                          <div style="flex:1; min-width:170px;">
                            <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                              <strong style="font-size:13.5px;">${NP.esc(t.name)}</strong>
                              <span class="badge ${tierCls}" style="font-size:9.8px;">${tierTag}</span>
                            </div>
                            <div style="font-size:11.6px; color:var(--text-sub); margin-top:2px;">Dạy môn: <strong>${NP.esc(item.classSubj)}</strong> · Đang <strong>TRỐNG TIẾT</strong> lúc ${ls.session_part} T${ls.period_no} ngày ${fmtShortVn(ls.date)}</div>
                          </div>
                          <div style="display:flex; gap:5px; flex-wrap:wrap;">
                            <button type="button" class="btn btn-soft btn-sm" data-commit-sub="1" data-ls-key="${NP.esc(ls.key)}" data-new-gv="${NP.esc(t.name)}" data-new-sub="${NP.esc(item.classSubj)}" data-otype="substitute" style="font-size:11.5px; padding:4px 9px;">Chọn Dạy thay</button>
                            <button type="button" class="btn btn-outline btn-sm" data-open-ret="${NP.esc(ls.key + '::' + t.name)}" style="font-size:11.5px; padding:4px 9px;">+ Hẹn dạy trả</button>
                          </div>
                        </div>

                        ${item.returnSlots.length ? `
                          <div class="v77-ret-bar">
                            <span style="font-size:11px; font-weight:800; color:#059669;">✦ Gợi ý ĐỔI TIẾT + DẠY TRẢ 1 chạm (cả 2 đều rảnh):</span>
                            <div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:4px;">
                              ${item.returnSlots.map((rs) => `
                                <button type="button" class="v77-ret-pill"
                                  data-commit-pair="1"
                                  data-ls-key="${NP.esc(ls.key)}"
                                  data-new-gv="${NP.esc(t.name)}"
                                  data-new-sub="${NP.esc(item.classSubj)}"
                                  data-ret-date="${rs.date}"
                                  data-ret-ses="${rs.session_part}"
                                  data-ret-per="${rs.period_no}"
                                  data-ret-bsub="${NP.esc(rs.b_subject)}">
                                  Đổi ngay &amp; Trả ${fmtShortVn(rs.date)} (${rs.session_part} T${rs.period_no})
                                </button>`).join('')}
                            </div>
                          </div>` : ''}

                        ${customOpen ? `
                          <div class="v77-custom-ret">
                            <div style="font-size:11.5px; font-weight:800; color:var(--primary-hover); margin-bottom:6px;">Chọn ngày &amp; tiết ${NP.esc(absName)} sẽ dạy trả lại cho ${NP.esc(t.name)}:</div>
                            <div class="form-grid-3" style="margin-bottom:6px;">
                              <input class="form-control" id="cret-dt" type="date" value="${addDays(endIso, 2)}" style="height:32px; font-size:12px;" />
                              <select class="form-control" id="cret-ses" style="height:32px; font-size:12px;"><option value="Sáng">Buổi Sáng</option><option value="Chiều">Buổi Chiều</option></select>
                              <select class="form-control" id="cret-per" style="height:32px; font-size:12px;">${[1,2,3,4,5].map((p)=>`<option value="${p}">Tiết ${p}</option>`).join('')}</select>
                            </div>
                            <button type="button" class="btn btn-primary btn-sm" id="btn-cret-go" data-ls-key="${NP.esc(ls.key)}" data-new-gv="${NP.esc(t.name)}" data-new-sub="${NP.esc(item.classSubj)}">${NP.icon('check', 'ico-sm')} Xác nhận cặp Đổi tiết + Dạy trả</button>
                          </div>` : ''}
                      </div>`;
                  };

                  suggHtml = `
                    <div class="v77-sugg-box">
                      ${res.group1SameClass.length ? `
                        <div class="v77-tier-hdr">🌟 NHÓM 1 — ĐỔI TIẾT CÙNG LỚP ${NP.esc(ls.class_code)} (Tối ưu nhất · ${res.group1SameClass.length} GV trống tiết)</div>
                        ${res.group1SameClass.map((it) => renderCandCard(it, 'Cùng lớp ' + ls.class_code, 'badge-success')).join('')}
                      ` : ''}
                      ${res.group2SameSubj.length ? `
                        <div class="v77-tier-hdr" style="margin-top:8px;">📘 NHÓM 2 — CÙNG MÔN ${NP.esc(ls.subject_name.toUpperCase())} ĐANG TRỐNG TIẾT (${res.group2SameSubj.length} GV)</div>
                        ${res.group2SameSubj.map((it) => renderCandCard(it, 'Cùng chuyên môn', 'badge-teal')).join('')}
                      ` : ''}
                      ${res.group3OtherFree.length ? `
                        <details style="margin-top:8px;">
                          <summary style="cursor:pointer; font-size:12px; font-weight:800; color:var(--text-sub);">👤 Xem thêm ${res.group3OtherFree.length} Giáo viên khác đang trống tiết khung giờ này</summary>
                          <div style="display:flex; flex-direction:column; gap:6px; margin-top:6px;">
                            ${res.group3OtherFree.slice(0, 18).map((it) => renderCandCard(it, 'Trống tiết', 'badge-gray')).join('')}
                          </div>
                        </details>` : ''}
                    </div>`;
                }

                return `
                  <div class="v77-lesson-card ${ov ? 'is-done' : ''}">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                      <div style="flex:1; min-width:190px;">
                        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                          <span class="badge badge-teal">Thứ ${ls.dow} · ${fmtDateVn(ls.date)}</span>
                          <span class="badge badge-gray">${NP.esc(ls.session_part)} · Tiết ${ls.period_no}</span>
                          <strong class="code-mono" style="font-size:14px; color:var(--primary-hover);">Lớp ${NP.esc(ls.class_code)}</strong>
                          <strong>· ${NP.esc(ls.subject_name)}</strong>
                        </div>
                        ${ov ? `<div style="font-size:12.2px; color:#059669; font-weight:800; margin-top:4px;">✓ Đã sắp xếp (${ovTypeLabel(ov.override_type)}): GV <strong>${NP.esc(ov.new_teacher)}</strong> dạy môn <strong>${NP.esc(ov.new_subject)}</strong></div>` : ''}
                      </div>
                      <div style="display:flex; gap:6px;">
                        ${ov ? `<button type="button" class="btn btn-outline btn-sm" data-cancel-ov="${ov.id}" style="color:#DC2626; border-color:#FCA5A5;">Hủy lệnh</button>` : ''}
                        <button type="button" class="btn ${isExp ? 'btn-soft' : 'btn-primary'} btn-sm" data-exp-ls="${NP.esc(ls.key)}">
                          ${isExp ? 'Thu gọn ▲' : '⚡ Tìm GV Dạy thay / Đổi tiết'}
                        </button>
                      </div>
                    </div>
                    ${suggHtml}
                  </div>`;
              }).join('')}
            </div>`}
        </div>
      </div>`;

    document.getElementById('v77-abs-gv').onchange = (e) => { TS.absentTeacher = e.target.value; TS.expandedLessonKey = ''; renderSmartSubEngineTab(body, teachers, onReload); };
    document.getElementById('v77-abs-from').onchange = (e) => { TS.absentFrom = e.target.value; TS.expandedLessonKey = ''; renderSmartSubEngineTab(body, teachers, onReload); };
    document.getElementById('v77-abs-rsn').oninput = (e) => { TS.absentReason = e.target.value; };
    body.querySelectorAll('[data-abs-days]').forEach((b) => {
      b.onclick = () => { TS.absentDays = Number(b.dataset.absDays); TS.expandedLessonKey = ''; renderSmartSubEngineTab(body, teachers, onReload); };
    });
    body.querySelectorAll('[data-exp-ls]').forEach((b) => {
      b.onclick = () => { TS.expandedLessonKey = (TS.expandedLessonKey === b.dataset.expLs) ? '' : b.dataset.expLs; TS.customReturnOpenFor = ''; renderSmartSubEngineTab(body, teachers, onReload); };
    });
    body.querySelectorAll('[data-open-ret]').forEach((b) => {
      b.onclick = () => { TS.customReturnOpenFor = (TS.customReturnOpenFor === b.dataset.openRet) ? '' : b.dataset.openRet; renderSmartSubEngineTab(body, teachers, onReload); };
    });

    const saveOverrideBatch = async (items) => {
      try {
        const r = await NP.rpc('rpc_save_timetable_override_batch', {
          p_token: NP.state.session.token,
          p_reason: TS.absentReason || `Điều phối dạy thay / đổi tiết (${absName})`,
          p_items: items
        }, 14000);
        TS.expandedLessonKey = ''; TS.customReturnOpenFor = '';
        NP.toast(r.message || 'Đã cập nhật Đổi tiết / Dạy thay!', 'success');
        onReload();
      } catch (err) { NP.toast(err.message, 'error'); }
    };

    // 1. Chỉ dạy thay 1 tiết
    body.querySelectorAll('[data-commit-sub]').forEach((b) => {
      b.onclick = () => {
        const ls = lessonsToCover.find((x) => x.key === b.dataset.lsKey);
        if (!ls) return;
        saveOverrideBatch([{
          override_date: ls.date, session_part: ls.session_part, period_no: ls.period_no,
          class_code: ls.class_code, override_type: b.dataset.otype || 'substitute',
          original_teacher: absName, original_subject: ls.subject_name,
          new_teacher: b.dataset.newGv, new_subject: b.dataset.newSub
        }]);
      };
    });

    // 2. Chốt cặp Đổi tiết + Dạy trả 1 chạm (gợi ý tự động!)
    body.querySelectorAll('[data-commit-pair]').forEach((b) => {
      b.onclick = () => {
        const ls = lessonsToCover.find((x) => x.key === b.dataset.lsKey);
        if (!ls) return;
        saveOverrideBatch([
          {
            override_date: ls.date, session_part: ls.session_part, period_no: ls.period_no,
            class_code: ls.class_code, override_type: 'swap',
            original_teacher: absName, original_subject: ls.subject_name,
            new_teacher: b.dataset.newGv, new_subject: b.dataset.newSub
          },
          {
            override_date: b.dataset.retDate, session_part: b.dataset.retSes, period_no: Number(b.dataset.retPer),
            class_code: ls.class_code, override_type: 'makeup',
            original_teacher: b.dataset.newGv, original_subject: b.dataset.retBsub,
            new_teacher: absName, new_subject: ls.subject_name
          }
        ]);
      };
    });

    // 3. Chốt cặp Đổi tiết + Dạy trả tùy chọn ngày
    const bCret = document.getElementById('btn-cret-go');
    if (bCret) bCret.onclick = () => {
      const ls = lessonsToCover.find((x) => x.key === bCret.dataset.lsKey);
      const rdt = document.getElementById('cret-dt').value;
      if (!ls || !rdt) return NP.toast('Chọn ngày dạy trả.', 'warn');
      if (getDowFromIso(rdt) === 8) return NP.toast('Ngày dạy trả rơi vào Chủ nhật, hãy chọn Thứ 2–Thứ 7.', 'warn');
      saveOverrideBatch([
        {
          override_date: ls.date, session_part: ls.session_part, period_no: ls.period_no,
          class_code: ls.class_code, override_type: 'swap',
          original_teacher: absName, original_subject: ls.subject_name,
          new_teacher: bCret.dataset.newGv, new_subject: bCret.dataset.newSub
        },
        {
          override_date: rdt, session_part: document.getElementById('cret-ses').value, period_no: Number(document.getElementById('cret-per').value),
          class_code: ls.class_code, override_type: 'makeup',
          original_teacher: bCret.dataset.newGv, original_subject: bCret.dataset.newSub,
          new_teacher: absName, new_subject: ls.subject_name
        }
      ]);
    };

    // Hủy lệnh đổi tiết
    body.querySelectorAll('[data-cancel-ov]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Hủy trọn cặp Đổi tiết / Dạy thay (kèm tiết Dạy trả liên kết) và khôi phục về TKB gốc?')) return;
        try {
          const r = await NP.rpc('rpc_cancel_timetable_override', { p_token: NP.state.session.token, p_override_id: b.dataset.cancelOv, p_cancel_group: true });
          await loadFullTimetable(true);
          NP.toast(r.message || 'Đã khôi phục về TKB gốc!', 'success');
          onReload();
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });
  }

  // TAB 4: LỊCH SỬ & THEO DÕI BÙ TRỪ TIẾT DẠY THAY / ĐỔI TIẾT
  async function renderOverridesHistoryTab(body, onReload) {
    body.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải lịch sử Dạy thay &amp; Đổi tiết...</p></div></div>`;
    let rows = [];
    try {
      const r = await NP.rpc('rpc_get_timetable_overrides', { p_token: NP.state.session.token, p_include_history: true }, 12000);
      rows = r.overrides || [];
    } catch (err) {
      body.innerHTML = `<div class="card"><div class="empty-state"><p>${NP.esc(err.message)}</p></div></div>`;
      return;
    }
    const todayIso = getTodayIso();

    body.innerHTML = `
      <div class="card">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Nhật ký Bù trừ Tiết Dạy thay &amp; Đổi tiết (${rows.length} lượt)</strong>
          <button type="button" class="btn btn-primary btn-sm" id="btn-v77-exp-ov">${NP.icon('download', 'ico-sm')} Xuất Excel Bù trừ tiết</button>
        </div>
        <div class="card-body" style="padding:8px;">
          ${!rows.length ? `<div class="empty-state" style="padding:24px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có lượt dạy thay / đổi tiết nào.</p></div>` : `
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Ngày / Tiết</th><th>Lớp</th><th>Loại</th><th>GV gốc → GV dạy</th><th>Trạng thái</th><th style="text-align:right;">Thao tác</th></tr></thead>
              <tbody>
                ${rows.map((o) => {
                  const dIso = String(o.override_date || '').slice(0, 10);
                  const isPast = dIso < todayIso;
                  const stBadge = o.status === 'cancelled'
                    ? `<span class="badge badge-gray">Đã hủy</span>`
                    : (isPast ? `<span class="badge badge-success">✓ Đã tự hoàn tác TKB gốc</span>` : `<span class="badge badge-warm">Đang áp dụng</span>`);
                  return `<tr>
                    <td style="white-space:nowrap;"><strong>${fmtDateVn(dIso)}</strong><div style="font-size:11px; color:var(--text-muted);">${NP.esc(o.session_part)} · T${o.period_no}</div></td>
                    <td class="code-mono"><strong>${NP.esc(o.class_code)}</strong></td>
                    <td><span class="badge badge-teal" style="font-size:10px;">${ovTypeLabel(o.override_type)}</span></td>
                    <td>
                      <div>${NP.esc(o.original_teacher || '—')} → <strong style="color:var(--primary-hover);">${NP.esc(o.new_teacher)}</strong></div>
                      <div style="font-size:11.2px; color:var(--text-sub);">Môn: <strong>${NP.esc(o.new_subject)}</strong>${o.reason ? ` · ${NP.esc(o.reason)}` : ''}</div>
                    </td>
                    <td>${stBadge}</td>
                    <td style="text-align:right;">
                      ${o.status === 'active' && !isPast ? `<button type="button" class="btn btn-outline btn-sm" data-hist-cancel="${o.id}" style="font-size:11px; padding:3px 8px; color:#DC2626;">Hủy</button>` : '—'}
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table></div>`}
        </div>
      </div>`;

    document.getElementById('btn-v77-exp-ov').onclick = () => {
      if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
      const wb = window.XLSX.utils.book_new();
      const dataRows = rows.map((o, i) => ({
        'STT': i + 1, 'Ngày': fmtDateVn(o.override_date), 'Buổi': o.session_part, 'Tiết': o.period_no,
        'Lớp': o.class_code, 'Loại': ovTypeLabel(o.override_type),
        'GV gốc': o.original_teacher, 'Môn gốc': o.original_subject,
        'GV dạy thay/đổi': o.new_teacher, 'Môn dạy': o.new_subject,
        'Lý do': o.reason || '', 'Trạng thái': o.status === 'cancelled' ? 'Đã hủy' : (String(o.override_date).slice(0, 10) < todayIso ? 'Đã hoàn tác về TKB gốc' : 'Đang áp dụng')
      }));
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(dataRows.length ? dataRows : [{ 'Ghi chú': 'Trống' }]), 'DayThay_DoiTiet');
      window.XLSX.writeFile(wb, `BangTheoDoi_DayThay_DoiTiet_${todayIso.replace(/-/g, '')}.xlsx`);
      NP.toast('Đã xuất file Excel theo dõi Dạy thay – Đổi tiết!', 'success');
    };

    body.querySelectorAll('[data-hist-cancel]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Hủy trọn cặp Đổi tiết / Dạy thay liên kết này và khôi phục về TKB gốc?')) return;
        try {
          const r = await NP.rpc('rpc_cancel_timetable_override', { p_token: NP.state.session.token, p_override_id: b.dataset.histCancel, p_cancel_group: true });
          await loadFullTimetable(true);
          NP.toast(r.message || 'Đã khôi phục về TKB gốc!', 'success');
          onReload();
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });
  }

  NP.TimetableSub = {
    version: 'V8.0',
    state: TS,
    loadFullTimetable,
    getActiveOverrideForClassSlot,
    getEffectiveTeacherSlot,
    buildUpcomingAlertsBannerHtml,
    bindAlertJumpButton,
    renderSchoolTimetableHub,
    ovTypeLabel,
    clearCache: () => { TS.loaded = false; TS.data.overrides = []; TS.data.my_alerts = []; TS.expandedLessonKey = ''; }
  };
})();
