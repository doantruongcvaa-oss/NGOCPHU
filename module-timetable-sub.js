// =====================================================================
// NGỌC PHÚ PHYSICS — V8.2 Pro: module-timetable-sub.js
// 1. Tra cứu Thời khóa biểu Toàn trường (25 Lớp & 54 Giáo viên) cho mọi người dùng
// 2. Chọn ngày nghỉ linh hoạt: Theo khoảng (1 ngày -> 3 tuần) HOẶC Lịch mini chọn nhiều ngày lẻ
// 3. Thuật toán 4 Tầng "LẤP TIẾT LỦNG ĐÔI" (Double Gap-Filling Algorithm):
//    - Ưu tiên GV cùng lớp đang có tiết lủng kẹp giữa / liền kề tại trường buổi đó
//    - Tự động chấm điểm lịch Dạy trả vào đúng ngày GV xin nghỉ bị lủng tiết tại trường
// 4. AI Đọc Đơn Xin Nghỉ Phép mọi định dạng (Ảnh / PDF / Word / Excel / Văn bản)
// 5. Xuất Đơn Xin Nghỉ Phép & Bảng Phân Công Dạy Thay chuẩn Nghị định 30/2020/NĐ-CP
//    ra đủ 3 định dạng: PDF A4 · Word (.doc) · Excel (.xlsx) + Zalo / Chia sẻ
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

  const LEAVE_META_KEY = 'np_v82_leave_meta';

  function loadSavedLeaveMeta() {
    try { return JSON.parse(localStorage.getItem(LEAVE_META_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function saveLeaveMeta(obj) {
    try { localStorage.setItem(LEAVE_META_KEY, JSON.stringify(obj || {})); } catch (e) {}
  }

  const savedMeta = loadSavedLeaveMeta();

  const TS = {
    loaded: false,
    data: { version: null, entries: [], overrides: [], my_alerts: [], my_name: '', my_class: '', is_admin: false, role: 'student' },
    hubTab: 'classes',       // 'classes' | 'teachers' | 'sub_engine' | 'history'
    weekOffset: 0,
    sessionPart: 'Sáng',
    selectedClass: '',
    selectedTeacher: '',
    teacherSearch: '',
    // V8.2 Flexible Leave & Double Gap-Filling Planner state
    absentTeacher: '',
    leaveMode: 'range',      // 'range' (Từ ngày -> Đến ngày) | 'dates' (Chọn nhiều ngày lẻ trên lịch mini)
    absentFrom: '',
    absentTo: '',
    selectedDates: [],       // ['YYYY-MM-DD', ...]
    miniCalOffset: 0,        // tuần lệch của lịch mini 3 tuần
    absentReason: '',
    expandedLessonKey: '',
    customReturnOpenFor: '',
    // Legal Leave Request Form metadata (Nghị định 30/2020/NĐ-CP)
    leaveFormTitle: 'ĐƠN XIN NGHỈ PHÉP',
    leaveDept: savedMeta.leaveDept || '',
    leavePosition: savedMeta.leavePosition || 'Giáo viên',
    leaveDeptHead: savedMeta.leaveDeptHead || '',
    leavePrincipal: savedMeta.leavePrincipal || 'Nguyễn Văn Nghiêm',
    leavePhone: savedMeta.leavePhone || '',
    leaveDest: savedMeta.leaveDest || '',
    leaveFormOpen: false,
    aiBoxOpen: false,
    aiParsedPreview: null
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
    const g = new Date(p[0], (p[1] || 1) - 1, p[2] || 1).getDay();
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

  function inferDepartmentName(teacherObj) {
    const subStr = teacherObj ? [...teacherObj.subjects].join(' ').toLowerCase() : '';
    if (/vật l|công nghệ/.test(subStr)) return 'Tổ Vật lí – Công nghệ';
    if (/toán|tin/.test(subStr)) return 'Tổ Toán – Tin';
    if (/hóa|sinh/.test(subStr)) return 'Tổ Hóa – Sinh';
    if (/văn/.test(subStr)) return 'Tổ Ngữ văn';
    if (/anh/.test(subStr)) return 'Tổ Tiếng Anh';
    if (/sử|địa|gdkt/.test(subStr)) return 'Tổ Sử – Địa – GDKT&PL';
    if (/thể chất|quốc phòng|qp/.test(subStr)) return 'Tổ GDTC – GDQP&AN';
    return 'Tổ chuyên môn';
  }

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
        p_date_to: addDays(today, 65)
      }, 14000);
      if (res && res.ok) {
        TS.data = res;
        TS.loaded = true;
      }
    } catch (e) {}
    return TS.data;
  }

  function getActiveOverrideForClassSlot(dateIso, classCode, sessionPart, periodNo) {
    if (!dateIso || !classCode) return null;
    const cls = String(classCode).toUpperCase().trim();
    return (TS.data?.overrides || []).find((o) =>
      o.status === 'active'
      && String(o.override_date || '').slice(0, 10) === dateIso
      && String(o.class_code || '').toUpperCase().trim() === cls
      && o.session_part === sessionPart
      && Number(o.period_no) === Number(periodNo)
    ) || null;
  }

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
    const incoming = ovs.find((o) => normVi(o.new_teacher) === tNorm);
    if (incoming) {
      return {
        isOverride: true, isIncoming: true, isReplacedOut: false,
        kind: incoming.override_type, class_code: incoming.class_code,
        subject_name: incoming.new_subject, teacher_name: incoming.new_teacher,
        note: incoming.original_teacher ? `Thay ${incoming.original_teacher}` : '', ov: incoming
      };
    }
    const outgoing = ovs.find((o) => normVi(o.original_teacher) === tNorm);
    if (outgoing) {
      return {
        isOverride: true, isIncoming: false, isReplacedOut: true,
        kind: outgoing.override_type, class_code: outgoing.class_code,
        subject_name: outgoing.original_subject, teacher_name: outgoing.new_teacher,
        note: `GV ${outgoing.new_teacher} dạy thay`, ov: outgoing
      };
    }
    const base = (TS.data?.entries || []).find((e) =>
      Number(e.day_of_week) === dow && e.session_part === sessionPart
      && Number(e.period_no) === Number(periodNo) && normVi(e.teacher_name) === tNorm
    );
    if (!base) return null;
    return {
      isOverride: false, isIncoming: false, isReplacedOut: false,
      class_code: base.class_code, subject_name: base.subject_name,
      teacher_name: base.teacher_name, room: base.room || ''
    };
  }

  function buildUpcomingAlertsBannerHtml() {
    const alerts = TS.data?.my_alerts || [];
    if (!alerts.length) return '';
    const todayIso = getTodayIso(), tmrIso = addDays(todayIso, 1);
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
    return Math.floor((new Date(p1[0], p1[1] - 1, p1[2]) - new Date(p0[0], p0[1] - 1, p0[2])) / (7 * 86400000));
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

  // ===================================================================
  // 2. THUẬT TOÁN 4 TẦNG "LẤP TIẾT LỦNG ĐÔI" (DOUBLE GAP-FILLING V8.2!)
  // ===================================================================
  function getTeacherSessionBusyPeriods(teacherNorm, dateIso, sessionPart) {
    const dow = getDowFromIso(dateIso);
    if (dow < 2 || dow > 7) return [1, 2, 3, 4, 5];
    const busy = new Set();
    const ovs = (TS.data?.overrides || []).filter((o) =>
      o.status === 'active'
      && String(o.override_date || '').slice(0, 10) === dateIso
      && o.session_part === sessionPart
    );
    (TS.data?.entries || []).forEach((e) => {
      if (Number(e.day_of_week) === dow && e.session_part === sessionPart && normVi(e.teacher_name) === teacherNorm) {
        const replaced = ovs.some((o) => Number(o.period_no) === Number(e.period_no) && normVi(o.original_teacher) === teacherNorm);
        if (!replaced) busy.add(Number(e.period_no));
      }
    });
    ovs.forEach((o) => {
      if (normVi(o.new_teacher) === teacherNorm) busy.add(Number(o.period_no));
    });
    return [...busy].sort((a, b) => a - b);
  }

  // Phân tích độ "lủng tiết" của 1 giáo viên tại 1 ô trống (dateIso, sessionPart, periodNo)
  function analyzeGapFit(teacherNorm, dateIso, sessionPart, periodNo) {
    const busy = getTeacherSessionBusyPeriods(teacherNorm, dateIso, sessionPart);
    const p = Number(periodNo);
    if (busy.includes(p)) return { free: false, score: -1, kind: 'busy', busy, label: 'Đang bận' };
    if (!busy.length) return { free: true, score: 10, kind: 'free_session', busy, label: 'Trống cả buổi' };

    const hasBefore = busy.some((x) => x < p);
    const hasAfter = busy.some((x) => x > p);
    const isAdj = busy.some((x) => Math.abs(x - p) === 1);
    const busyStr = busy.map((x) => `T${x}`).join(', ');

    if (hasBefore && hasAfter) {
      return { free: true, score: 100, kind: 'sandwiched_gap', busy, label: `Lấp tiết lủng (đang có ${busyStr})` };
    }
    if (isAdj) {
      return { free: true, score: 70, kind: 'adjacent', busy, label: `✓ Liền kề tại trường (${busyStr})` };
    }
    return { free: true, score: 45, kind: 'at_school', busy, label: `✓ Có mặt buổi này (${busyStr})` };
  }

  function getActiveLeaveDates() {
    if (TS.leaveMode === 'dates') {
      return [...new Set((TS.selectedDates || []).filter((d) => getDowFromIso(d) <= 7))].sort();
    }
    const from = TS.absentFrom || getTodayIso();
    const to = (TS.absentTo && TS.absentTo >= from) ? TS.absentTo : from;
    const out = [];
    for (let i = 0; i < 31; i++) {
      const dt = addDays(from, i);
      if (dt > to) break;
      if (getDowFromIso(dt) <= 7) out.push(dt);
    }
    return out;
  }

  function findSmartSubstitutesV82(lesson, absentDatesList) {
    const allTeachers = getAllTeachersList();
    const absNorm = normVi(lesson.teacher_name);
    const subjNorm = normVi(lesson.subject_name);
    const cls = lesson.class_code;
    const absentSet = new Set(absentDatesList || [lesson.date]);
    const lastAbsentIso = (absentDatesList && absentDatesList.length) ? absentDatesList[absentDatesList.length - 1] : lesson.date;

    const tier1SameClassAtSchool = [];
    const tier2SameClassFree = [];
    const tier3SameSubj = [];
    const tier4OtherFree = [];

    // Quét 21 ngày (từ ngày hôm sau bài học, tránh mọi ngày GV A xin nghỉ!) để tìm lịch DẠY TRẢ khớp tiết lủng đôi!
    const findOptimalReturnSlots = (candTeacher) => {
      const candidates = [];
      const scanStart = addDays(lesson.date, 1);
      for (let d = 0; d < 24; d++) {
        const dt = addDays(scanStart, d);
        if (absentSet.has(dt)) continue;
        const dow = getDowFromIso(dt);
        if (dow < 2 || dow > 7) continue;
        // Tìm tiết mà GV B đang dạy CHÍNH LỚP cls vào ngày dt -> kiểm tra độ khớp tiết lủng của GV A!
        const bLessons = candTeacher.lessons.filter((e) => Number(e.day_of_week) === dow && e.class_code === cls);
        bLessons.forEach((bl) => {
          const fitA = analyzeGapFit(absNorm, dt, bl.session_part, bl.period_no);
          if (!fitA.free) return;
          const afterLeaveBonus = dt > lastAbsentIso ? 12 : 0;
          candidates.push({
            date: dt, dow, session_part: bl.session_part, period_no: bl.period_no,
            class_code: cls, b_subject: bl.subject_name,
            fitA, totalScore: fitA.score + afterLeaveBonus
          });
        });
      }
      candidates.sort((a, b) => b.totalScore - a.totalScore || a.date.localeCompare(b.date));
      return candidates.slice(0, 5);
    };

    allTeachers.forEach((t) => {
      if (t.norm === absNorm) return;
      const gapB = analyzeGapFit(t.norm, lesson.date, lesson.session_part, lesson.period_no);
      if (!gapB.free) return;

      const teachesSameClass = t.classes.has(cls);
      const teachesSameSubj = [...t.subjects].some((s) => normVi(s) === subjNorm);
      const classSubj = (t.lessons.find((e) => e.class_code === cls && !/ch[àa]o|shl|shcn/i.test(e.subject_name))?.subject_name)
        || ([...t.subjects].find((s) => !/ch[àa]o|shl|shcn/i.test(s)))
        || lesson.subject_name;

      const retSlots = teachesSameClass ? findOptimalReturnSlots(t) : [];
      const bestRetGap = retSlots.length ? retSlots[0].fitA.score : 0;
      const rec = { teacher: t, classSubj, gapB, returnSlots: retSlots, rankScore: gapB.score * 2 + bestRetGap };

      if (teachesSameClass && gapB.kind !== 'free_session') tier1SameClassAtSchool.push(rec);
      else if (teachesSameClass) tier2SameClassFree.push(rec);
      else if (teachesSameSubj) tier3SameSubj.push(rec);
      else tier4OtherFree.push(rec);
    });

    const sorter = (a, b) => b.rankScore - a.rankScore || b.gapB.score - a.gapB.score || a.teacher.name.localeCompare(b.teacher.name, 'vi');
    tier1SameClassAtSchool.sort(sorter);
    tier2SameClassFree.sort(sorter);
    tier3SameSubj.sort(sorter);
    tier4OtherFree.sort(sorter);

    return { tier1SameClassAtSchool, tier2SameClassFree, tier3SameSubj, tier4OtherFree };
  }

  // ===================================================================
  // 3. AI ĐỌC ĐƠN XIN NGHỈ PHÉP MỌI ĐỊNH DẠNG (ẢNH · PDF · WORD · EXCEL · TEXT)
  // ===================================================================
  async function extractFileForLeaveAi(file) {
    const nm = (file.name || '').toLowerCase();
    const isImg = (file.type && file.type.startsWith('image/')) || /\.(jpg|jpeg|png|webp|bmp)$/i.test(nm);
    if (isImg) {
      const dataUrl = await new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => {
          const im = new Image();
          im.onload = () => {
            const sc = Math.min(1, 1500 / Math.max(im.width, im.height));
            const c = document.createElement('canvas'); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc);
            const ctx = c.getContext('2d'); ctx.fillStyle = '#FFF'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(im, 0, 0, c.width, c.height);
            res(c.toDataURL('image/jpeg', 0.85));
          };
          im.onerror = rej; im.src = fr.result;
        };
        fr.onerror = rej; fr.readAsDataURL(file);
      });
      return { rawText: '', images: [dataUrl] };
    }
    if (/\.(xlsx|xls|csv)$/i.test(nm) && typeof window.XLSX !== 'undefined') {
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const lines = [];
      wb.SheetNames.forEach((sn) => {
        const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false, defval: '' });
        rows.forEach((r) => { const s = (r || []).filter(Boolean).join(' | '); if (s) lines.push(s); });
      });
      return { rawText: lines.join('\n'), images: [] };
    }
    if (/\.docx$/i.test(nm) && typeof window.JSZip !== 'undefined') {
      const z = await window.JSZip.loadAsync(await file.arrayBuffer());
      const docXml = await z.file('word/document.xml')?.async('string');
      const txt = String(docXml || '').replace(/<\/w:p>/g, '\n').replace(/<\/w:tc>/g, ' | ').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim();
      return { rawText: txt, images: [] };
    }
    if (/\.pdf$/i.test(nm)) {
      try {
        if (typeof window.pdfjsLib === 'undefined') {
          await new Promise((res, rej) => {
            const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
            s.onload = res; s.onerror = rej; document.head.appendChild(s);
          });
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        }
        const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
        const page = await pdf.getPage(1);
        const tc = await page.getTextContent();
        const txt = (tc.items || []).map((x) => x.str).join(' ').trim();
        const vp = page.getViewport({ scale: 1.5 });
        const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        return { rawText: txt, images: [c.toDataURL('image/jpeg', 0.85)] };
      } catch (e) {}
    }
    return { rawText: await file.text().catch(() => ''), images: [] };
  }

  function matchCanonicalTeacher(rawName, teachers) {
    const q = String(rawName || '').trim();
    if (!q) return '';
    if (NP.SmartPicker?.rankVietnameseItems) {
      const hit = NP.SmartPicker.rankVietnameseItems(teachers, q, (t) => t.name);
      if (hit.length) return hit[0].name;
    }
    const qn = normVi(q);
    const exact = teachers.find((t) => t.norm === qn || t.norm.includes(qn));
    return exact ? exact.name : q;
  }

  // ===================================================================
  // 4. XUẤT ĐƠN XIN NGHỈ PHÉP CHUẨN NGHỊ ĐỊNH 30/2020/NĐ-CP (PDF · WORD · EXCEL)
  // ===================================================================
  function buildLegalLeaveFormData(absName, leaveDates, lessonsToCover, teachers) {
    const tObj = teachers.find((t) => t.name === absName);
    const dept = TS.leaveDept || inferDepartmentName(tObj);
    const pos = TS.leavePosition || 'Giáo viên';
    const subjsStr = tObj ? [...tObj.subjects].slice(0, 4).join(', ') : '';
    const phone = TS.leavePhone || NP.state?.session?.user?.phone || '';
    const reason = TS.absentReason || 'Đi công tác / giải quyết việc riêng theo kế hoạch';

    // Lấy toàn bộ tiết nghỉ kèm thông tin đã sắp xếp GV dạy thay & lịch dạy trả (tìm luôn lệnh makeup cùng linked_group_id!)
    const allOvs = TS.data?.overrides || [];
    const rows = lessonsToCover.map((ls, idx) => {
      const ov = ls.existingOv;
      let makeup = null;
      if (ov && ov.linked_group_id) {
        makeup = allOvs.find((x) => x.status === 'active' && x.linked_group_id === ov.linked_group_id && x.id !== ov.id && x.override_type === 'makeup');
      }
      return {
        stt: idx + 1,
        date: fmtDateVn(ls.date),
        dow: `Thứ ${ls.dow}`,
        session: ls.session_part,
        period: `Tiết ${ls.period_no}`,
        class_code: ls.class_code,
        subject: ls.subject_name,
        type: ov ? ovTypeLabel(ov.override_type) : 'Chưa bố trí',
        sub_teacher: ov ? ov.new_teacher : '................................',
        sub_subject: ov ? ov.new_subject : ls.subject_name,
        makeup_text: makeup ? `${fmtDateVn(makeup.override_date)} (${makeup.session_part} T${makeup.period_no})` : (ov?.override_type === 'substitute' ? 'Dạy thay trực tiếp' : '—')
      };
    });

    const dateDesc = TS.leaveMode === 'dates'
      ? `Các ngày: ${leaveDates.map(fmtDateVn).join(', ')} (Tổng cộng: ${leaveDates.length} ngày)`
      : (leaveDates.length > 1
        ? `Từ ngày ${fmtDateVn(leaveDates[0])} đến hết ngày ${fmtDateVn(leaveDates[leaveDates.length - 1])} (Tổng cộng: ${leaveDates.length} ngày dạy)`
        : `Ngày ${fmtDateVn(leaveDates[0] || getTodayIso())} (01 ngày)`);

    const uniqueSubTeachers = [...new Set(rows.map((r) => r.sub_teacher).filter((x) => x && !x.startsWith('.')))];
    const br = NP.DataSaas?.state?.branding || {};
    const school = br.school_name || NP.Ecosystem?.state?.settings?.school_name || 'Trường THPT Chu Văn An A';
    const addr = br.school_address || 'P. Chơn Thành, TP. Đồng Nai';
    const today = new Date();
    const dateLine = `Chơn Thành, ngày ${pad2(today.getDate())} tháng ${pad2(today.getMonth() + 1)} năm ${today.getFullYear()}`;

    const fullHtml = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8" /><title>${NP.esc(TS.leaveFormTitle)} - ${NP.esc(absName)}</title>
      <style>
        @page { size: A4 portrait; margin: 16mm 16mm 16mm 22mm; }
        * { box-sizing: border-box; }
        body { font-family: "Times New Roman", "Noto Serif", serif; font-size: 13pt; line-height: 1.48; color: #000000; margin: 0; padding: 0; }
        .qh { text-align: center; margin-bottom: 12px; }
        .qh .l1 { font-weight: bold; font-size: 12.5pt; text-transform: uppercase; letter-spacing: 0.02em; }
        .qh .l2 { font-weight: bold; font-size: 13pt; margin-top: 2px; }
        .qh .rule { width: 170px; height: 1px; background: #000; margin: 4px auto 8px; }
        .dline { text-align: right; font-style: italic; font-size: 12.5pt; margin-bottom: 10px; }
        h1 { text-align: center; font-size: 15pt; font-weight: bold; text-transform: uppercase; margin: 6px 0 10px; }
        .kg { margin: 0 0 10px 42px; font-size: 13pt; }
        .kg div { margin-bottom: 2px; }
        p { margin: 0 0 7px; text-align: justify; text-indent: 24px; }
        .sec-lbl { font-weight: bold; margin: 10px 0 5px; text-indent: 0; }
        table.t-sub { width: 100%; border-collapse: collapse; margin: 6px 0 10px; font-size: 11.2pt; }
        table.t-sub th, table.t-sub td { border: 1px solid #000; padding: 5px 5px; text-align: center; vertical-align: middle; }
        table.t-sub th { background: #F1F5F9; font-weight: bold; }
        table.t-sub td.tl { text-align: left; }
        table.sig-grid { width: 100%; border-collapse: collapse; margin-top: 14px; page-break-inside: avoid; }
        table.sig-grid td { width: 50%; text-align: center; vertical-align: top; padding: 6px 8px 54px; font-size: 12pt; }
        .sig-title { font-weight: bold; text-transform: uppercase; font-size: 11.5pt; }
        .sig-sub { font-style: italic; font-size: 10.5pt; margin-top: 2px; }
        .sig-name { font-weight: bold; margin-top: 44px; font-size: 12pt; }
        .ft-meta { margin-top: 10px; border-top: 1px dashed #94A3B8; padding-top: 5px; font-size: 9pt; color: #475569; display: flex; justify-content: space-between; }
      </style></head><body>
      <div class="qh">
        <div class="l1">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
        <div class="l2">Độc lập - Tự do - Hạnh phúc</div>
        <div class="rule"></div>
      </div>
      <div class="dline">${dateLine}</div>
      <h1>${NP.esc(TS.leaveFormTitle || 'ĐƠN XIN NGHỈ PHÉP')}</h1>
      <div class="kg">
        <div><strong>Kính gửi:</strong> – Ban Giám hiệu ${NP.esc(school)};</div>
        <div style="padding-left: 72px;">– Tổ trưởng ${NP.esc(dept)}.</div>
      </div>
      <p><strong>Tôi tên là:</strong> <strong>${NP.esc(absName)}</strong>.</p>
      <p><strong>Chức vụ / Đơn vị công tác:</strong> ${NP.esc(pos)} – ${NP.esc(dept)}, ${NP.esc(school)} (${NP.esc(addr)}).${subjsStr ? ` Giảng dạy môn: ${NP.esc(subjsStr)}.` : ''}${phone ? ` Điện thoại liên hệ: ${NP.esc(phone)}.` : ''}</p>
      <p><strong>Thời gian xin nghỉ:</strong> ${NP.esc(dateDesc)}.</p>
      <p><strong>Lý do xin nghỉ:</strong> ${NP.esc(reason)}.${TS.leaveDest ? ` Nơi đến: ${NP.esc(TS.leaveDest)}.` : ''}</p>

      <div class="sec-lbl">BẢNG PHÂN CÔNG DẠY THAY / ĐỔI TIẾT TRONG THỜI GIAN NGHỈ (${rows.length} tiết):</div>
      <table class="t-sub">
        <thead><tr>
          <th style="width:34px;">STT</th><th>Ngày / Thứ</th><th>Buổi · Tiết</th><th>Lớp</th><th>Môn gốc</th><th>Hình thức</th><th>GV nhận dạy thay / đổi tiết</th><th>Lịch dạy trả</th>
        </tr></thead>
        <tbody>
          ${rows.length ? rows.map((r) => `<tr>
            <td>${r.stt}</td>
            <td>${r.date}<br/><small>${r.dow}</small></td>
            <td>${r.session} · ${r.period}</td>
            <td><strong>${NP.esc(r.class_code)}</strong></td>
            <td class="tl">${NP.esc(r.subject)}</td>
            <td>${NP.esc(r.type)}</td>
            <td class="tl"><strong>${NP.esc(r.sub_teacher)}</strong>${r.sub_subject !== r.subject ? `<br/><small>(Dạy ${NP.esc(r.sub_subject)})</small>` : ''}</td>
            <td>${NP.esc(r.makeup_text)}</td>
          </tr>`).join('') : `<tr><td colspan="8">Không có tiết giảng dạy chính khóa trong thời gian xin nghỉ.</td></tr>`}
        </tbody>
      </table>

      <p>Tôi đã chủ động trao đổi, bàn giao giáo án và thống nhất kế hoạch dạy thay/đổi tiết với quý thầy/cô có tên trong bảng trên nhằm đảm bảo đúng tiến độ chương trình của nhà trường. Kính mong Ban Giám hiệu và Tổ trưởng chuyên môn xem xét, chấp thuận. Tôi xin trân trọng cảm ơn!</p>

      <table class="sig-grid">
        <tr>
          <td>
            <div class="sig-title">GIÁO VIÊN NHẬN DẠY THAY</div>
            <div class="sig-sub">(Ký xác nhận)</div>
            <div class="sig-name">${uniqueSubTeachers.length ? NP.esc(uniqueSubTeachers.join(' · ')) : '&nbsp;'}</div>
          </td>
          <td>
            <div class="sig-title">NGƯỜI LÀM ĐƠN</div>
            <div class="sig-sub">(Ký, ghi rõ họ tên)</div>
            <div class="sig-name">${NP.esc(absName)}</div>
          </td>
        </tr>
        <tr>
          <td>
            <div class="sig-title">Ý KIẾN TỔ TRƯỞNG CHUYÊN MÔN</div>
            <div class="sig-sub">(Ký, ghi rõ họ tên)</div>
            <div class="sig-name">${NP.esc(TS.leaveDeptHead || '................................')}</div>
          </td>
          <td>
            <div class="sig-title">PHÊ DUYỆT CỦA HIỆU TRƯỞNG</div>
            <div class="sig-sub">(Ký tên, đóng dấu)</div>
            <div class="sig-name">${NP.esc(TS.leavePrincipal || 'Nguyễn Văn Nghiêm')}</div>
          </td>
        </tr>
      </table>
      <div class="ft-meta">
        <span>Tạo tự động từ NGỌC PHÚ PHYSICS Pro V8.2 · ${NP.esc(school)}, ${NP.esc(addr)}</span>
        <span>Hỗ trợ: Đặng Ngọc Phú · ĐT/Zalo: 0979.545.416</span>
      </div>
      </body></html>`;

    const zaloMsg = [
      `📋 THÔNG BÁO XIN NGHỈ / ĐỔI TIẾT – DẠY THAY`,
      `👤 Giáo viên: ${absName} (${dept})`,
      `📅 Thời gian: ${dateDesc}`,
      `📌 Lý do: ${reason}`,
      '',
      `🔁 CHI TIẾT PHÂN CÔNG (${rows.length} tiết):`,
      ...rows.map((r) => `• ${r.date} (${r.session} ${r.period} · Lớp ${r.class_code}): ${r.sub_teacher} [${r.type}${r.makeup_text !== '—' ? ` · Trả ${r.makeup_text}` : ''}]`)
    ].join('\n');

    return { fullHtml, rows, dateDesc, dept, pos, reason, zaloMsg };
  }

  function openPrintLeavePdf(html, fileName) {
    const w = window.open('', '_blank', 'width=900,height=820');
    if (!w) {
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `${fileName}.html`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      return NP.toast('Đã tải bản in Đơn xin nghỉ phép (.html) — mở và chọn In / Lưu PDF!', 'info');
    }
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 380);
  }

  function exportLeaveWord(html, fileName) {
    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `${fileName}.doc`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    NP.toast('Đã xuất Đơn xin nghỉ phép chuẩn Nghị định 30/2020/NĐ-CP (.doc)!', 'success');
  }

  // ===================================================================
  // 5. MÀN HÌNH CHÍNH: TKB TOÀN TRƯỜNG (25 LỚP · 54 GV) & ĐIỀU PHỐI V8.2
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
    if (!TS.absentTo || TS.absentTo < TS.absentFrom) TS.absentTo = TS.absentFrom;
    if (!TS.selectedDates.length) TS.selectedDates = [TS.absentFrom];

    const wk = getWeekDatesMap(TS.weekOffset);
    const activeOvCnt = (TS.data.overrides || []).filter((o) => String(o.override_date || '').slice(0, 10) >= getTodayIso()).length;

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">${isStu ? 'Thời khóa biểu Toàn trường (25 Lớp &amp; 54 GV)' : 'TKB Toàn trường · Lấp Tiết Lủng Đôi &amp; Đơn Nghỉ Phép'}</h1>
          <p class="page-sub">${TS.data.version ? `${NP.esc(TS.data.version.title)} · ` : ''}Tra cứu 25 lớp &amp; 54 GV${!isStu ? ' — chọn ngày nghỉ linh hoạt 1–3 tuần hoặc ngày lẻ, tối ưu lấp tiết lủng, AI đọc đơn &amp; xuất Đơn xin nghỉ phép chuẩn Nghị định 30/2020/NĐ-CP.' : '.'}</p>
        </div>
        <div class="toolbar-right" style="gap:6px;">
          <button type="button" class="btn btn-outline btn-sm" id="btn-v77-ref">${NP.icon('refresh', 'ico-sm')} Làm mới</button>
        </div>
      </div>

      ${buildUpcomingAlertsBannerHtml()}

      <div class="v67-sw-tabs" style="grid-template-columns:repeat(${isStu ? 2 : 4}, minmax(0,1fr)); margin-bottom:12px;">
        <button type="button" class="v67-sw-tab ${TS.hubTab === 'classes' ? 'active' : ''}" data-v77-tab="classes">TKB 25 Lớp</button>
        <button type="button" class="v67-sw-tab ${TS.hubTab === 'teachers' ? 'active' : ''}" data-v77-tab="teachers">TKB 54 Giáo viên</button>
        ${!isStu ? `<button type="button" class="v67-sw-tab ${TS.hubTab === 'sub_engine' ? 'active' : ''}" data-v77-tab="sub_engine">${NP.icon('zap', 'ico-xs')} Dạy thay &amp; Đơn phép</button>` : ''}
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
    return `<div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
      <button type="button" class="btn btn-outline btn-sm" id="btn-v77-wprev" style="padding:4px 9px;">‹</button>
      <span class="badge badge-teal" style="font-size:11.5px; padding:5px 10px;">${lbl}: ${fmtShortVn(wk.monIso)} – ${fmtShortVn(wk.satIso)}</span>
      <button type="button" class="btn btn-outline btn-sm" id="btn-v77-wnext" style="padding:4px 9px;">›</button>
      ${TS.weekOffset !== 0 ? `<button type="button" class="btn btn-soft btn-sm" id="btn-v77-w0" style="padding:4px 8px;">Về tuần này</button>` : ''}
    </div>`;
  }
  function bindWeekNavButtons(onRefresh) {
    const bp = document.getElementById('btn-v77-wprev'), bn = document.getElementById('btn-v77-wnext'), b0 = document.getElementById('btn-v77-w0');
    if (bp) bp.onclick = () => { TS.weekOffset--; onRefresh(); };
    if (bn) bn.onclick = () => { TS.weekOffset++; onRefresh(); };
    if (b0) b0.onclick = () => { TS.weekOffset = 0; onRefresh(); };
  }

  // TAB 1: TKB 25 LỚP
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
          <div class="table-wrap"><table class="data-table v69-tt-tbl">
            <thead><tr>
              <th class="v71-sticky-col" style="width:46px; text-align:center;">Tiết</th>
              ${DAYS_VN.map((x) => {
                const dIso = wk.isoByDow[x.d], isTmr = wk.tmrIso && dIso === wk.tmrIso, isTod = dIso === wk.todayIso;
                return `<th class="${isTmr ? 'v71-th-tmr' : (isTod ? 'v71-th-today' : '')}" style="text-align:center;"><div>${x.short} · ${fmtShortVn(dIso)}</div>${isTmr ? '<div style="font-size:9px; color:#B45309;">✦ NGÀY MAI</div>' : (isTod ? '<div style="font-size:9px; color:var(--primary-hover);">HÔM NAY</div>' : '')}</th>`;
              }).join('')}
            </tr></thead>
            <tbody>
              ${[1, 2, 3, 4, 5].map((per) => `<tr>
                <td class="v71-sticky-col" style="text-align:center; font-weight:900; color:var(--primary-hover);">T${per}</td>
                ${DAYS_VN.map((x) => {
                  const dIso = wk.isoByDow[x.d], base = cellMap.get(`${x.d}-${per}`), ov = getActiveOverrideForClassSlot(dIso, cls, TS.sessionPart, per);
                  const isTmr = wk.tmrIso && dIso === wk.tmrIso, isTod = dIso === wk.todayIso;
                  if (ov) {
                    return `<td class="v69-tt-cell v77-ov-cell"><div class="v77-ov-chip"><span class="v77-ov-tag">${ovTypeLabel(ov.override_type)}</span><div class="v69-tt-sub" style="color:#9A3412;">${NP.esc(ov.new_subject)}</div><div class="v69-tt-gv" style="color:#B45309; font-weight:800;">${NP.esc(ov.new_teacher)}</div>${ov.original_subject ? `<div class="v77-ov-orig">Gốc: ${NP.esc(ov.original_subject)}</div>` : ''}</div></td>`;
                  }
                  return `<td class="v69-tt-cell ${isTmr ? 'v71-col-tmr' : (isTod ? 'is-today-col' : '')}">${base ? `<div class="v71-tt-chip" style="border-top:2.5px solid ${getSubjColor(base.subject_name)};"><div class="v69-tt-sub">${NP.esc(base.subject_name)}</div>${base.teacher_name ? `<div class="v69-tt-gv">${NP.esc(base.teacher_name)}</div>` : ''}</div>` : '<span style="color:var(--border-strong);">—</span>'}</td>`;
                }).join('')}
              </tr>`).join('')}
            </tbody>
          </table></div>
        </div>
      </div>`;

    document.getElementById('v77-cls-sel').onchange = (e) => { TS.selectedClass = e.target.value; onRefresh(); };
    body.querySelectorAll('[data-v77-ses]').forEach((b) => { b.onclick = () => { TS.sessionPart = b.dataset.v77Ses; onRefresh(); }; });
    bindWeekNavButtons(onRefresh);
  }

  // TAB 2: TKB 54 GIÁO VIÊN
  function renderAllTeachersTab(body, teachers, wk, onRefresh) {
    const fltT = TS.teacherSearch
      ? (NP.SmartPicker?.rankVietnameseItems ? NP.SmartPicker.rankVietnameseItems(teachers, TS.teacherSearch, (t) => `${t.name} ${[...t.subjects].join(' ')}`) : teachers.filter((t) => t.norm.includes(normVi(TS.teacherSearch))))
      : teachers;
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
            <input id="v77-gv-q" class="form-control" style="width:155px; height:32px; font-size:12.2px;" placeholder="Gõ tên GV, môn..." value="${NP.esc(TS.teacherSearch)}" />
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
            ${!isStu && tName ? `<button type="button" class="btn btn-primary btn-sm" id="btn-v77-quick-sub">${NP.icon('zap', 'ico-xs')} Dạy thay / Làm đơn phép</button>` : ''}
          </div>
        </div>
        <div class="card-body" style="padding:8px;">
          ${curT ? `<div style="font-size:12px; color:var(--text-sub); margin-bottom:7px; padding:0 4px;">Giáo viên: <strong style="color:var(--text-main);">${NP.esc(curT.name)}</strong> · Môn: <strong>${NP.esc([...curT.subjects].slice(0, 4).join(', '))}</strong></div>` : ''}
          <div class="table-wrap"><table class="data-table v69-tt-tbl">
            <thead><tr>
              <th class="v71-sticky-col" style="width:46px; text-align:center;">Tiết</th>
              ${DAYS_VN.map((x) => {
                const dIso = wk.isoByDow[x.d], isTmr = wk.tmrIso && dIso === wk.tmrIso, isTod = dIso === wk.todayIso;
                return `<th class="${isTmr ? 'v71-th-tmr' : (isTod ? 'v71-th-today' : '')}" style="text-align:center;"><div>${x.short} · ${fmtShortVn(dIso)}</div>${isTmr ? '<div style="font-size:9px; color:#B45309;">✦ NGÀY MAI</div>' : (isTod ? '<div style="font-size:9px; color:var(--primary-hover);">HÔM NAY</div>' : '')}</th>`;
              }).join('')}
            </tr></thead>
            <tbody>
              ${[1, 2, 3, 4, 5].map((per) => `<tr>
                <td class="v71-sticky-col" style="text-align:center; font-weight:900; color:var(--primary-hover);">T${per}</td>
                ${DAYS_VN.map((x) => {
                  const dIso = wk.isoByDow[x.d], slot = getEffectiveTeacherSlot(dIso, tName, TS.sessionPart, per);
                  const isTmr = wk.tmrIso && dIso === wk.tmrIso, isTod = dIso === wk.todayIso;
                  if (slot && slot.isOverride) {
                    return `<td class="v69-tt-cell ${slot.isReplacedOut ? 'v77-ov-out' : 'v77-ov-cell'}"><div class="v77-ov-chip ${slot.isReplacedOut ? 'is-out' : ''}"><span class="v77-ov-tag">${slot.isReplacedOut ? 'ĐÃ CÓ NGƯỜI THAY' : ovTypeLabel(slot.kind)}</span><div class="v69-tt-sub">Lớp ${NP.esc(slot.class_code)}</div><div class="v69-tt-gv">${NP.esc(slot.subject_name)}</div>${slot.note ? `<div class="v77-ov-orig">${NP.esc(slot.note)}</div>` : ''}</div></td>`;
                  }
                  return `<td class="v69-tt-cell ${isTmr ? 'v71-col-tmr' : (isTod ? 'is-today-col' : '')}">${slot ? `<div class="v71-tt-chip" style="border-top:2.5px solid ${getSubjColor(slot.subject_name)};"><div class="v69-tt-sub">Lớp ${NP.esc(slot.class_code)}</div><div class="v69-tt-gv">${NP.esc(slot.subject_name)}</div></div>` : '<span class="v77-free-slot">Trống</span>'}</td>`;
                }).join('')}
              </tr>`).join('')}
            </tbody>
          </table></div>
        </div>
      </div>`;

    document.getElementById('v77-gv-q').oninput = (e) => { TS.teacherSearch = e.target.value; onRefresh(); };
    document.getElementById('v77-gv-sel').onchange = (e) => { TS.selectedTeacher = e.target.value; onRefresh(); };
    body.querySelectorAll('[data-v77-ses]').forEach((b) => { b.onclick = () => { TS.sessionPart = b.dataset.v77Ses; onRefresh(); }; });
    const bQs = document.getElementById('btn-v77-quick-sub');
    if (bQs) bQs.onclick = () => { TS.absentTeacher = tName; TS.hubTab = 'sub_engine'; onRefresh(); };
    bindWeekNavButtons(onRefresh);
  }

  // ===================================================================
  // TAB 3: ĐỘNG CƠ 4 TẦNG LẤP TIẾT LỦNG ĐÔI + AI ĐỌC ĐƠN + ĐƠN NGHỈ PHÉP NĐ 30/2020
  // ===================================================================
  function renderSmartSubEngineTab(body, teachers, onReload) {
    const absName = TS.absentTeacher || (teachers[0]?.name || '');
    const absNorm = normVi(absName);
    const absTeacherObj = teachers.find((t) => t.name === absName);
    if (!TS.leaveDept && absTeacherObj) TS.leaveDept = inferDepartmentName(absTeacherObj);

    const leaveDates = getActiveLeaveDates();
    const lessonsToCover = [];
    leaveDates.forEach((dt) => {
      const dow = getDowFromIso(dt);
      const dayBase = (TS.data.entries || [])
        .filter((e) => Number(e.day_of_week) === dow && normVi(e.teacher_name) === absNorm)
        .sort((a, b) => a.session_part.localeCompare(b.session_part) || a.period_no - b.period_no);
      dayBase.forEach((e) => {
        const key = `${dt}|${e.session_part}|${e.period_no}|${e.class_code}`;
        const existingOv = getActiveOverrideForClassSlot(dt, e.class_code, e.session_part, e.period_no);
        lessonsToCover.push(Object.assign({}, e, { date: dt, dow, key, existingOv }));
      });
    });

    const arrangedCnt = lessonsToCover.filter((l) => !!l.existingOv).length;

    // Lịch Mini 3 tuần cho chế độ chọn nhiều ngày lẻ tự do
    const miniWeeksHtml = (() => {
      if (TS.leaveMode !== 'dates') return '';
      const selSet = new Set(TS.selectedDates || []);
      const wkBlocks = [0, 1, 2].map((w) => {
        const wm = getWeekDatesMap(TS.miniCalOffset + w);
        return `
          <div class="v82-mini-wk">
            <div class="v82-mini-wklbl">Tuần ${fmtShortVn(wm.monIso)} – ${fmtShortVn(wm.satIso)}</div>
            <div class="v82-mini-days">
              ${DAYS_VN.map((x) => {
                const iso = wm.isoByDow[x.d];
                const cnt = (TS.data.entries || []).filter((e) => Number(e.day_of_week) === x.d && normVi(e.teacher_name) === absNorm).length;
                const isSel = selSet.has(iso);
                return `<button type="button" class="v82-mday ${isSel ? 'is-on' : ''} ${cnt === 0 ? 'is-zero' : ''}" data-pick-dt="${iso}">
                  <span>${x.short}</span><strong>${fmtShortVn(iso)}</strong><small>${cnt} tiết</small>
                </button>`;
              }).join('')}
            </div>
          </div>`;
      }).join('');
      return `
        <div class="v82-minical-box">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:7px; flex-wrap:wrap;">
            <span style="font-size:12px; font-weight:800; color:var(--primary-hover);">Chạm tích chọn nhiều ngày nghỉ lẻ (không cần liền nhau):</span>
            <div style="display:flex; gap:5px;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-mc-prev" style="padding:3px 8px;">‹ Tuần trước</button>
              <button type="button" class="btn btn-outline btn-sm" id="btn-mc-next" style="padding:3px 8px;">Tuần sau ›</button>
              <button type="button" class="btn btn-soft btn-sm" id="btn-mc-clr" style="padding:3px 8px;">Xóa chọn</button>
            </div>
          </div>
          ${wkBlocks}
          ${TS.selectedDates.length ? `
            <div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:7px;">
              ${TS.selectedDates.map((d) => `<span class="v80-ms-chip">Thứ ${getDowFromIso(d)} · ${fmtDateVn(d)}<button type="button" data-rm-dt="${d}">×</button></span>`).join('')}
            </div>` : ''}
        </div>`;
    })();

    // Khung AI đọc đơn xin nghỉ mọi định dạng
    const aiPreview = TS.aiParsedPreview;
    const aiBoxHtml = TS.aiBoxOpen ? `
      <div class="card v76-inline-form-card" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong class="v832-in">${NP.icon('sparkles', 'ico-xs')} AI Đọc Đơn Xin Nghỉ / Tin Nhắn Nhờ Dạy Thay (Mọi định dạng: Ảnh · PDF · Word · Excel)</strong>
          <button type="button" class="btn btn-outline btn-sm" id="btn-ai-lv-close">Đóng</button>
        </div>
        <div class="card-body">
          <div class="v65-dz v71-dz-compact" id="v82-lv-dz" tabindex="0" role="button" style="margin-bottom:8px;">
            <input id="v82-lv-inp" type="file" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt" style="display:none;" />
            <div class="v65-dz-title">${NP.icon('upload', 'ico-sm')} Kéo thả hoặc chạm để tải Ảnh chụp Đơn / PDF / Word / Excel xin nghỉ phép</div>
            <div class="v65-dz-sub">AI tự hiểu người xin nghỉ, các ngày nghỉ, lý do và tên GV đã nhờ dạy thay/đổi tiết để tự động điền toàn bộ!</div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:flex-end;">
            <div style="flex:1; min-width:220px;">
              <label class="form-label" style="margin-bottom:3px;">Hoặc dán nhanh tin nhắn Zalo nhờ dạy thay:</label>
              <textarea id="v82-lv-txt" class="form-control" rows="2" placeholder="VD: Tôi Đặng Ngọc Phú xin nghỉ ngày 06/01 đi tập huấn. Tiết 2 lớp 12B1 nhờ cô Hoàng Thị Hòa dạy thay, trả tiết 5 sáng 07/01."></textarea>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-v82-lv-parse" style="height:38px;">${NP.icon('sparkles', 'ico-xs')} AI Đọc &amp; Tự điền</button>
          </div>
          <div id="v82-lv-st" style="margin-top:8px;"></div>
          ${aiPreview ? `
            <div class="v82-ai-preview">
              <div style="font-size:13px; font-weight:900; color:#065F46; margin-bottom:5px;">✓ AI đã đọc xong đơn của: ${NP.esc(aiPreview.applicant_name || absName)}</div>
              <div style="font-size:12px; color:var(--text-sub); margin-bottom:6px;">
                Lý do: <strong>${NP.esc(aiPreview.reason || '—')}</strong> · Tiết có ghi người nhờ: <strong>${(aiPreview.planned_assignments || []).length} tiết</strong>
              </div>
              ${(aiPreview.planned_assignments || []).length ? `
                <div style="display:flex; flex-direction:column; gap:4px; margin-bottom:8px;">
                  ${aiPreview.planned_assignments.map((pa) => `<div style="font-size:11.8px; padding:5px 8px; border-radius:8px; background:var(--surface); border:1px solid var(--border);">
                    <strong>${fmtDateVn(pa.date)} · ${NP.esc(pa.session_part)} T${pa.period_no} · Lớp ${NP.esc(pa.class_code)}</strong> → Nhờ GV <strong>${NP.esc(pa.sub_teacher)}</strong> (${NP.esc(pa.sub_subject || pa.original_subject || '')})${pa.return_date ? ` · Trả ${fmtDateVn(pa.return_date)} (${pa.return_session || 'Sáng'} T${pa.return_period || 1})` : ''}
                  </div>`).join('')}
                </div>
                <button type="button" class="btn btn-primary btn-sm" id="btn-v82-ai-apply">${NP.icon('check', 'ico-sm')} Lưu tự động toàn bộ ${aiPreview.planned_assignments.length} tiết theo đơn</button>` : ''}
            </div>` : ''}
        </div>
      </div>` : '';

    // Khung Nhập & Xuất Đơn Xin Nghỉ Phép chuẩn Nghị định 30/2020/NĐ-CP
    const leaveFormHtml = TS.leaveFormOpen ? `
      <div class="card v76-inline-form-card" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong class="v832-in">${NP.icon('fileText', 'ico-xs')} Xuất Đơn Xin Nghỉ Phép &amp; Bảng Dạy Thay (Chuẩn Nghị định 30/2020/NĐ-CP)</strong>
          <button type="button" class="btn btn-outline btn-sm" id="btn-lf-close">Thu gọn</button>
        </div>
        <div class="card-body">
          <div class="form-grid-3">
            <div class="form-group"><label class="form-label">Tiêu đề đơn</label>
              <select id="lf-title" class="form-control">
                <option value="ĐƠN XIN NGHỈ PHÉP" ${TS.leaveFormTitle === 'ĐƠN XIN NGHỈ PHÉP' ? 'selected' : ''}>ĐƠN XIN NGHỈ PHÉP</option>
                <option value="ĐƠN XIN PHÉP ĐI CÔNG TÁC" ${TS.leaveFormTitle === 'ĐƠN XIN PHÉP ĐI CÔNG TÁC' ? 'selected' : ''}>ĐƠN XIN PHÉP ĐI CÔNG TÁC</option>
                <option value="ĐƠN XIN ĐỔI TIẾT / PHÂN CÔNG DẠY THAY" ${TS.leaveFormTitle === 'ĐƠN XIN ĐỔI TIẾT / PHÂN CÔNG DẠY THAY' ? 'selected' : ''}>ĐƠN XIN ĐỔI TIẾT / DẠY THAY</option>
              </select>
            </div>
            <div class="form-group"><label class="form-label">Tổ chuyên môn</label><input id="lf-dept" class="form-control" value="${NP.esc(TS.leaveDept)}" placeholder="VD: Tổ Vật lí – Công nghệ" /></div>
            <div class="form-group"><label class="form-label">Chức vụ</label><input id="lf-pos" class="form-control" value="${NP.esc(TS.leavePosition)}" placeholder="VD: Giáo viên · Phó Bí thư Đoàn" /></div>
          </div>
          <div class="form-grid-3">
            <div class="form-group"><label class="form-label">Tổ trưởng chuyên môn (gõ để gợi ý)</label><input id="lf-tt" class="form-control" value="${NP.esc(TS.leaveDeptHead)}" placeholder="VD: Nguyễn Thị Ngọc Hiếu" autocomplete="off" /></div>
            <div class="form-group"><label class="form-label">Hiệu trưởng phê duyệt</label><input id="lf-ht" class="form-control" value="${NP.esc(TS.leavePrincipal)}" placeholder="Nguyễn Văn Nghiêm" /></div>
            <div class="form-group"><label class="form-label">SĐT liên hệ / Nơi đến</label><input id="lf-ph" class="form-control" value="${NP.esc(TS.leavePhone || NP.state?.session?.user?.phone || '')}" placeholder="0979545416" /></div>
          </div>
          <div class="v80-exp-strip" style="margin-top:4px;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-lf-pdf">${NP.icon('printer', 'ico-sm')} Xuất Đơn PDF A4</button>
            <button type="button" class="btn btn-soft btn-sm" id="btn-lf-doc">${NP.icon('fileText', 'ico-sm')} Xuất Đơn Word (.doc)</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-lf-xls">${NP.icon('download', 'ico-sm')} Xuất Excel 2 Sheet</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-lf-zalo">${NP.icon('copy', 'ico-sm')} Chép Zalo Tổ/Lớp</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-lf-share">${NP.icon('share', 'ico-sm')} Chia sẻ</button>
          </div>
        </div>
      </div>` : '';

    body.innerHTML = `
      <!-- Thanh công cụ nhanh: AI Đọc Đơn & Xuất Đơn Xin Nghỉ Phép -->
      <div style="display:flex; gap:7px; flex-wrap:wrap; margin-bottom:10px;">
        <button type="button" class="btn ${TS.aiBoxOpen ? 'btn-primary' : 'btn-soft'} btn-sm" id="btn-v82-tog-ai">${NP.icon('sparkles', 'ico-xs')} AI Đọc Đơn Nghỉ Phép (Ảnh/PDF/Word/Excel)</button>
        <button type="button" class="btn ${TS.leaveFormOpen ? 'btn-primary' : 'btn-outline'} btn-sm" id="btn-v82-tog-lf">${NP.icon('fileText', 'ico-xs')} Xuất Đơn Xin Nghỉ Phép (NĐ 30/2020 · PDF/Word/Excel)</button>
      </div>

      ${aiBoxHtml}
      ${leaveFormHtml}

      <!-- Khung cấu hình người nghỉ & chọn ngày linh hoạt -->
      <div class="card" style="margin-bottom:12px; border:1.5px solid var(--primary);">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong class="v832-in">${NP.icon('zap', 'ico-xs')} Điều phối Dạy thay / Đổi tiết Thông minh — Thuật toán 4 Tầng Lấp Tiết Lủng Đôi</strong>
          <div class="v67-layout-toggle">
            <button type="button" class="v67-lt-btn ${TS.leaveMode === 'range' ? 'active' : ''}" data-lmode="range">Từ ngày → Đến ngày</button>
            <button type="button" class="v67-lt-btn ${TS.leaveMode === 'dates' ? 'active' : ''}" data-lmode="dates">Chọn nhiều ngày lẻ</button>
          </div>
        </div>
        <div class="card-body">
          <div class="form-grid-3">
            <div class="form-group">
              <label class="form-label">Giáo viên xin nghỉ / đi công tác (gõ tên để chọn nhanh) *</label>
              <input id="v82-abs-gv-inp" class="form-control" value="${NP.esc(absName)}" placeholder="Gõ tên GV (VD: phú, vinh...)" autocomplete="off" />
            </div>
            ${TS.leaveMode === 'range' ? `
              <div class="form-group"><label class="form-label">Từ ngày *</label><input id="v82-abs-from" class="form-control" type="date" value="${NP.esc(TS.absentFrom)}" /></div>
              <div class="form-group"><label class="form-label">Đến ngày (hỗ trợ 1 ngày → 3 tuần) *</label>
                <div style="display:flex; gap:5px; align-items:center;">
                  <input id="v82-abs-to" class="form-control" type="date" value="${NP.esc(TS.absentTo)}" style="flex:1;" />
                </div>
              </div>` : `
              <div class="form-group" style="grid-column:span 2;">
                <label class="form-label">Chế độ chọn ngày lẻ tự do</label>
                <div class="info-banner teal" style="padding:7px 10px; font-size:12px;">Đang chọn <strong>${leaveDates.length} ngày dạy</strong> không liền nhau bên dưới — bấm trực tiếp vào từng ngày trên lịch mini để thêm/bỏ!</div>
              </div>`}
          </div>

          ${TS.leaveMode === 'range' ? `
            <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center; margin:-4px 0 9px;">
              <span style="font-size:11.2px; color:var(--text-muted); font-weight:700;">Chọn nhanh:</span>
              <button type="button" class="v75-spot-chip" data-qspan="0">Trong ngày</button>
              <button type="button" class="v75-spot-chip" data-qspan="6">1 tuần</button>
              <button type="button" class="v75-spot-chip" data-qspan="13">2 tuần</button>
              <button type="button" class="v75-spot-chip" data-qspan="20">3 tuần</button>
            </div>` : miniWeeksHtml}

          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">Lý do xin nghỉ / đi công tác (hiển thị trên Đơn xin phép &amp; thông báo TKB)</label>
            <input id="v77-abs-rsn" class="form-control" value="${NP.esc(TS.absentReason)}" placeholder="VD: Đi tập huấn chuyên môn tại Sở GD&ĐT / Giải quyết việc gia đình" />
          </div>
        </div>
      </div>

      <!-- Danh sách các tiết cần sắp xếp + Gợi ý 4 Tầng Lấp Tiết Lủng Đôi -->
      <div class="card">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Các tiết cần bố trí của ${NP.esc(absName)} (${leaveDates.length} ngày · ${arrangedCnt}/${lessonsToCover.length} tiết đã xếp)</strong>
          <span class="badge ${arrangedCnt === lessonsToCover.length && lessonsToCover.length > 0 ? 'badge-success' : 'badge-warm'}">${arrangedCnt}/${lessonsToCover.length} tiết</span>
        </div>
        <div class="card-body" style="padding:10px 12px;">
          ${!lessonsToCover.length ? `<div class="empty-state" style="padding:24px;"><p style="font-size:13px; color:var(--text-muted);">Giáo viên <strong>${NP.esc(absName)}</strong> không có tiết dạy nào trong các ngày đã chọn.</p></div>` : `
            <div style="display:flex; flex-direction:column; gap:10px;">
              ${lessonsToCover.map((ls) => {
                const isExp = TS.expandedLessonKey === ls.key;
                const ov = ls.existingOv;
                let suggHtml = '';
                if (isExp) {
                  const res = findSmartSubstitutesV82(ls, leaveDates);
                  const renderCand = (item, tierTag, tierCls) => {
                    const t = item.teacher;
                    const gb = item.gapB;
                    const customOpen = TS.customReturnOpenFor === `${ls.key}::${t.name}`;
                    const gapBadgeCls = gb.kind === 'sandwiched_gap' ? 'badge-success' : (gb.kind === 'free_session' ? 'badge-gray' : 'badge-teal');
                    return `
                      <div class="v77-cand-card ${gb.kind === 'sandwiched_gap' ? 'v82-gap-gold' : ''}">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
                          <div style="flex:1; min-width:175px;">
                            <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                              <strong style="font-size:13.6px;">${NP.esc(t.name)}</strong>
                              <span class="badge ${tierCls}" style="font-size:9.8px;">${tierTag}</span>
                              <span class="badge ${gapBadgeCls}" style="font-size:9.8px;">${NP.esc(gb.label)}</span>
                            </div>
                            <div style="font-size:11.6px; color:var(--text-sub); margin-top:3px;">Môn: <strong>${NP.esc(item.classSubj)}</strong> · Trống ${ls.session_part} T${ls.period_no} (${fmtShortVn(ls.date)})</div>
                          </div>
                          <div style="display:flex; gap:5px; flex-wrap:wrap;">
                            <button type="button" class="btn btn-soft btn-sm" data-commit-sub="1" data-ls-key="${NP.esc(ls.key)}" data-new-gv="${NP.esc(t.name)}" data-new-sub="${NP.esc(item.classSubj)}" data-otype="substitute" style="font-size:11.5px; padding:4px 9px;">Chọn Dạy thay</button>
                            <button type="button" class="btn btn-outline btn-sm" data-open-ret="${NP.esc(ls.key + '::' + t.name)}" style="font-size:11.5px; padding:4px 9px;">+ Hẹn dạy trả</button>
                          </div>
                        </div>

                        ${item.returnSlots.length ? `
                          <div class="v77-ret-bar">
                            <span style="font-size:11.2px; font-weight:800; color:#059669;">${NP.icon('zap', 'ico-xs')} Gợi ý ĐỔI TIẾT + DẠY TRẢ tối ưu tiết lủng của cả 2 GV (1 chạm):</span>
                            <div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:4px;">
                              ${item.returnSlots.map((rs) => {
                                const isDoubleGap = rs.fitA.kind === 'sandwiched_gap' || rs.fitA.kind === 'adjacent';
                                return `<button type="button" class="v77-ret-pill ${isDoubleGap ? 'is-double' : ''}"
                                  data-commit-pair="1" data-ls-key="${NP.esc(ls.key)}" data-new-gv="${NP.esc(t.name)}" data-new-sub="${NP.esc(item.classSubj)}"
                                  data-ret-date="${rs.date}" data-ret-ses="${rs.session_part}" data-ret-per="${rs.period_no}" data-ret-bsub="${NP.esc(rs.b_subject)}"
                                  title="${NP.esc(rs.fitA.label)}">
                                  ${rs.fitA.kind === 'sandwiched_gap' ? `${NP.icon('zap', 'ico-xs')} Khớp lủng đôi · ` : (rs.fitA.kind === 'adjacent' ? '✓ Liền kề · ' : '')}Trả ${fmtShortVn(rs.date)} (${rs.session_part} T${rs.period_no})
                                </button>`;
                              }).join('')}
                            </div>
                          </div>` : ''}

                        ${customOpen ? `
                          <div class="v77-custom-ret">
                            <div style="font-size:11.5px; font-weight:800; color:var(--primary-hover); margin-bottom:6px;">Chọn ngày &amp; tiết ${NP.esc(absName)} dạy trả lại cho ${NP.esc(t.name)}:</div>
                            <div class="form-grid-3" style="margin-bottom:6px;">
                              <input class="form-control" id="cret-dt" type="date" value="${addDays(leaveDates[leaveDates.length - 1] || ls.date, 2)}" style="height:32px; font-size:12px;" />
                              <select class="form-control" id="cret-ses" style="height:32px; font-size:12px;"><option value="Sáng">Buổi Sáng</option><option value="Chiều">Buổi Chiều</option></select>
                              <select class="form-control" id="cret-per" style="height:32px; font-size:12px;">${[1, 2, 3, 4, 5].map((p) => `<option value="${p}">Tiết ${p}</option>`).join('')}</select>
                            </div>
                            <button type="button" class="btn btn-primary btn-sm" id="btn-cret-go" data-ls-key="${NP.esc(ls.key)}" data-new-gv="${NP.esc(t.name)}" data-new-sub="${NP.esc(item.classSubj)}">${NP.icon('check', 'ico-sm')} Xác nhận cặp Đổi tiết + Dạy trả</button>
                          </div>` : ''}
                      </div>`;
                  };

                  suggHtml = `
                    <div class="v77-sugg-box">
                      ${res.tier1SameClassAtSchool.length ? `
                        <div class="v77-tier-hdr">${NP.icon('star', 'ico-xs')} TẦNG 1 — CÙNG LỚP ${NP.esc(ls.class_code)} &amp; ĐANG LỦNG TIẾT / CÓ MẶT TẠI TRƯỜNG BUỔI NÀY (${res.tier1SameClassAtSchool.length} GV — Tối ưu nhất!)</div>
                        ${res.tier1SameClassAtSchool.map((it) => renderCand(it, 'Cùng lớp ' + ls.class_code, 'badge-success')).join('')}
                      ` : ''}
                      ${res.tier2SameClassFree.length ? `
                        <div class="v77-tier-hdr" style="margin-top:6px;">${NP.icon('award', 'ico-xs')} TẦNG 2 — CÙNG LỚP ${NP.esc(ls.class_code)} (Trống nguyên buổi · ${res.tier2SameClassFree.length} GV)</div>
                        ${res.tier2SameClassFree.map((it) => renderCand(it, 'Cùng lớp ' + ls.class_code, 'badge-teal')).join('')}
                      ` : ''}
                      ${res.tier3SameSubj.length ? `
                        <div class="v77-tier-hdr" style="margin-top:6px;">${NP.icon('bookOpen', 'ico-xs')} TẦNG 3 — CÙNG MÔN ${NP.esc(ls.subject_name.toUpperCase())} ĐANG TRỐNG TIẾT (${res.tier3SameSubj.length} GV — Ưu tiên GV có tiết lủng)</div>
                        ${res.tier3SameSubj.map((it) => renderCand(it, 'Cùng tổ CM', 'badge-teal')).join('')}
                      ` : ''}
                      ${res.tier4OtherFree.length ? `
                        <details style="margin-top:6px;" ${(!res.tier1SameClassAtSchool.length && !res.tier2SameClassFree.length && !res.tier3SameSubj.length) ? 'open' : ''}>
                          <summary style="cursor:pointer; font-size:12px; font-weight:800; color:var(--text-sub);">${NP.icon('user', 'ico-xs')} TẦNG 4 — ${res.tier4OtherFree.length} Giáo viên khác đang trống tiết (đã xếp GV lủng tiết tại trường lên đầu!)</summary>
                          <div style="display:flex; flex-direction:column; gap:6px; margin-top:6px;">
                            ${res.tier4OtherFree.slice(0, 20).map((it) => renderCand(it, 'Coi lớp / Thay', 'badge-gray')).join('')}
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
                        ${ov ? `<div style="font-size:12.2px; color:#059669; font-weight:800; margin-top:4px;">✓ Đã bố trí (${ovTypeLabel(ov.override_type)}): GV <strong>${NP.esc(ov.new_teacher)}</strong> dạy môn <strong>${NP.esc(ov.new_subject)}</strong></div>` : ''}
                      </div>
                      <div style="display:flex; gap:6px;">
                        ${ov ? `<button type="button" class="btn btn-outline btn-sm" data-cancel-ov="${ov.id}" style="color:#DC2626; border-color:#FCA5A5;">Hủy cặp</button>` : ''}
                        <button type="button" class="btn ${isExp ? 'btn-soft' : 'btn-primary'} btn-sm" data-exp-ls="${NP.esc(ls.key)}">
                          ${isExp ? 'Thu gọn ▲' : `${NP.icon('zap', 'ico-xs')} Tìm GV Lấp tiết lủng`}
                        </button>
                      </div>
                    </div>
                    ${suggHtml}
                  </div>`;
              }).join('')}
            </div>`}
        </div>
      </div>`;

    // Bind Autocomplete SmartPicker cho ô Giáo viên xin nghỉ & Tổ trưởng chuyên môn!
    const gvInp = document.getElementById('v82-abs-gv-inp');
    if (gvInp && NP.SmartPicker?.attachAutocomplete) {
      NP.SmartPicker.attachAutocomplete(gvInp, () => teachers.map((t) => ({ value: t.name, label: t.name, sub: [...t.subjects].slice(0, 2).join(', ') })), (pick) => {
        TS.absentTeacher = pick.value || pick.label;
        const found = teachers.find((x) => x.name === TS.absentTeacher);
        if (found) TS.leaveDept = inferDepartmentName(found);
        TS.expandedLessonKey = '';
        renderSmartSubEngineTab(body, teachers, onReload);
      });
    } else if (gvInp) {
      gvInp.onchange = () => { TS.absentTeacher = matchCanonicalTeacher(gvInp.value, teachers); TS.expandedLessonKey = ''; renderSmartSubEngineTab(body, teachers, onReload); };
    }

    // Bind mode toggle (Từ ngày -> Đến ngày | Chọn ngày lẻ)
    body.querySelectorAll('[data-lmode]').forEach((b) => {
      b.onclick = () => { TS.leaveMode = b.dataset.lmode; TS.expandedLessonKey = ''; renderSmartSubEngineTab(body, teachers, onReload); };
    });

    const fInp = document.getElementById('v82-abs-from'), tInp = document.getElementById('v82-abs-to');
    if (fInp) fInp.onchange = () => { TS.absentFrom = fInp.value; if (!TS.absentTo || TS.absentTo < TS.absentFrom) TS.absentTo = TS.absentFrom; TS.expandedLessonKey = ''; renderSmartSubEngineTab(body, teachers, onReload); };
    if (tInp) tInp.onchange = () => { TS.absentTo = tInp.value; if (TS.absentTo < TS.absentFrom) TS.absentTo = TS.absentFrom; TS.expandedLessonKey = ''; renderSmartSubEngineTab(body, teachers, onReload); };

    body.querySelectorAll('[data-qspan]').forEach((b) => {
      b.onclick = () => { TS.absentTo = addDays(TS.absentFrom, Number(b.dataset.qspan)); TS.expandedLessonKey = ''; renderSmartSubEngineTab(body, teachers, onReload); };
    });

    // Mini Calendar 3 weeks multi-date picker
    const bMcPrev = document.getElementById('btn-mc-prev'), bMcNext = document.getElementById('btn-mc-next'), bMcClr = document.getElementById('btn-mc-clr');
    if (bMcPrev) bMcPrev.onclick = () => { TS.miniCalOffset--; renderSmartSubEngineTab(body, teachers, onReload); };
    if (bMcNext) bMcNext.onclick = () => { TS.miniCalOffset++; renderSmartSubEngineTab(body, teachers, onReload); };
    if (bMcClr) bMcClr.onclick = () => { TS.selectedDates = []; renderSmartSubEngineTab(body, teachers, onReload); };
    body.querySelectorAll('[data-pick-dt]').forEach((b) => {
      b.onclick = () => {
        const dt = b.dataset.pickDt;
        if (TS.selectedDates.includes(dt)) TS.selectedDates = TS.selectedDates.filter((x) => x !== dt);
        else TS.selectedDates = [...TS.selectedDates, dt].sort();
        renderSmartSubEngineTab(body, teachers, onReload);
      };
    });
    body.querySelectorAll('[data-rm-dt]').forEach((b) => {
      b.onclick = () => { TS.selectedDates = TS.selectedDates.filter((x) => x !== b.dataset.rmDt); renderSmartSubEngineTab(body, teachers, onReload); };
    });

    document.getElementById('v77-abs-rsn').oninput = (e) => { TS.absentReason = e.target.value; };
    document.getElementById('btn-v82-tog-ai').onclick = () => { TS.aiBoxOpen = !TS.aiBoxOpen; renderSmartSubEngineTab(body, teachers, onReload); };
    document.getElementById('btn-v82-tog-lf').onclick = () => { TS.leaveFormOpen = !TS.leaveFormOpen; renderSmartSubEngineTab(body, teachers, onReload); };

    // Bind AI Leave Request Parser
    const bAiX = document.getElementById('btn-ai-lv-close');
    if (bAiX) bAiX.onclick = () => { TS.aiBoxOpen = false; renderSmartSubEngineTab(body, teachers, onReload); };

    const runAiLeaveParse = async (fileObj, pastedText) => {
      const stBox = document.getElementById('v82-lv-st');
      stBox.innerHTML = `<div class="info-banner teal"><span class="spinner-sm"></span> AI đang đọc nội dung đơn &amp; tự khớp danh sách 54 giáo viên...</div>`;
      try {
        const cfg = await NP.rpc('rpc_essay_get_ai_config', { p_token: NP.state.session.token }, 10000);
        if (!cfg || !cfg.gateway_url) throw new Error('Chưa kết nối Cổng Google Apps Script V8.2 (gắn link tại Tài khoản & Drive).');
        const ext = fileObj ? await extractFileForLeaveAi(fileObj) : { rawText: '', images: [] };
        const combinedTxt = [ext.rawText, pastedText].filter(Boolean).join('\n').trim();
        const resp = await fetch(cfg.gateway_url, {
          method: 'POST', mode: 'cors', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'parse_leave_request',
            secret: cfg.gateway_secret, geminiApiKey: cfg.effective_gemini_key || '',
            todayIso: getTodayIso(),
            teacherList: teachers.map((t) => `${t.name} (${[...t.subjects].slice(0, 2).join(', ')})`).join('; '),
            rawText: combinedTxt, images: ext.images || []
          })
        });
        const j = await resp.json().catch(() => null);
        if (!j || !j.ok || !j.leave) throw new Error(j?.error || 'AI chưa đọc được đơn (kiểm tra đã cập nhật Apps Script V8.2 chưa).');

        const lv = j.leave;
        if (lv.applicant_name) TS.absentTeacher = matchCanonicalTeacher(lv.applicant_name, teachers);
        if (lv.department_name) TS.leaveDept = lv.department_name;
        if (lv.reason) TS.absentReason = lv.reason;
        if (lv.mode === 'dates' && Array.isArray(lv.dates) && lv.dates.length) {
          TS.leaveMode = 'dates';
          TS.selectedDates = lv.dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
        } else if (lv.from_date && /^\d{4}-\d{2}-\d{2}$/.test(lv.from_date)) {
          TS.leaveMode = 'range';
          TS.absentFrom = lv.from_date;
          TS.absentTo = (lv.to_date && lv.to_date >= lv.from_date) ? lv.to_date : lv.from_date;
        }
        // Chuẩn hóa tên GV được nhờ dạy thay theo Từ điển 54 GV!
        const planned = (lv.planned_assignments || []).map((pa) => Object.assign({}, pa, {
          sub_teacher: matchCanonicalTeacher(pa.sub_teacher, teachers)
        })).filter((pa) => pa.date && pa.class_code && pa.sub_teacher);
        TS.aiParsedPreview = Object.assign({}, lv, { applicant_name: TS.absentTeacher, planned_assignments: planned });
        NP.toast(`AI đã đọc xong đơn của ${TS.absentTeacher} (${planned.length} tiết dạy thay)!`, 'success');
        renderSmartSubEngineTab(body, teachers, onReload);
      } catch (err) {
        stBox.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`;
      }
    };

    const lvDz = document.getElementById('v82-lv-dz'), lvInp = document.getElementById('v82-lv-inp');
    if (lvDz && lvInp) {
      lvDz.onclick = () => lvInp.click();
      lvInp.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) runAiLeaveParse(f, document.getElementById('v82-lv-txt')?.value?.trim() || ''); };
      ['dragenter', 'dragover'].forEach((ev) => lvDz.addEventListener(ev, (e) => { e.preventDefault(); lvDz.classList.add('is-dragover'); }));
      ['dragleave', 'drop'].forEach((ev) => lvDz.addEventListener(ev, (e) => { e.preventDefault(); lvDz.classList.remove('is-dragover'); }));
      lvDz.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) runAiLeaveParse(f, document.getElementById('v82-lv-txt')?.value?.trim() || ''); });
    }
    const bLvParse = document.getElementById('btn-v82-lv-parse');
    if (bLvParse) bLvParse.onclick = () => {
      const txt = document.getElementById('v82-lv-txt')?.value?.trim() || '';
      if (!txt) return NP.toast('Hãy kéo thả file đơn hoặc dán nội dung tin nhắn nhờ dạy thay.', 'warn');
      runAiLeaveParse(null, txt);
    };

    const bAiApply = document.getElementById('btn-v82-ai-apply');
    if (bAiApply && TS.aiParsedPreview) bAiApply.onclick = () => {
      const batch = [];
      (TS.aiParsedPreview.planned_assignments || []).forEach((pa) => {
        batch.push({
          override_date: pa.date, session_part: pa.session_part || 'Sáng', period_no: Number(pa.period_no) || 1,
          class_code: String(pa.class_code || '').toUpperCase(), override_type: pa.return_date ? 'swap' : (pa.override_type || 'substitute'),
          original_teacher: TS.absentTeacher, original_subject: pa.original_subject || 'Vật lí',
          new_teacher: pa.sub_teacher, new_subject: pa.sub_subject || pa.original_subject || 'Vật lí'
        });
        if (pa.return_date && /^\d{4}-\d{2}-\d{2}$/.test(pa.return_date)) {
          batch.push({
            override_date: pa.return_date, session_part: pa.return_session || 'Sáng', period_no: Number(pa.return_period) || 1,
            class_code: String(pa.class_code || '').toUpperCase(), override_type: 'makeup',
            original_teacher: pa.sub_teacher, original_subject: pa.sub_subject || pa.original_subject || 'Vật lí',
            new_teacher: TS.absentTeacher, new_subject: pa.original_subject || 'Vật lí'
          });
        }
      });
      if (!batch.length) return NP.toast('Không có tiết hợp lệ để lưu.', 'warn');
      TS.aiParsedPreview = null; TS.aiBoxOpen = false; TS.leaveFormOpen = true;
      saveOverrideBatch(batch);
    };

    // Bind Legal Leave Form controls (Nghị định 30/2020/NĐ-CP)
    const bLfClose = document.getElementById('btn-lf-close');
    if (bLfClose) bLfClose.onclick = () => { TS.leaveFormOpen = false; renderSmartSubEngineTab(body, teachers, onReload); };
    const syncLfMeta = () => {
      TS.leaveFormTitle = document.getElementById('lf-title')?.value || TS.leaveFormTitle;
      TS.leaveDept = document.getElementById('lf-dept')?.value?.trim() || TS.leaveDept;
      TS.leavePosition = document.getElementById('lf-pos')?.value?.trim() || TS.leavePosition;
      TS.leaveDeptHead = document.getElementById('lf-tt')?.value?.trim() || '';
      TS.leavePrincipal = document.getElementById('lf-ht')?.value?.trim() || 'Nguyễn Văn Nghiêm';
      TS.leavePhone = document.getElementById('lf-ph')?.value?.trim() || '';
      saveLeaveMeta({ leaveDept: TS.leaveDept, leavePosition: TS.leavePosition, leaveDeptHead: TS.leaveDeptHead, leavePrincipal: TS.leavePrincipal, leavePhone: TS.leavePhone });
    };
    const lfTtInp = document.getElementById('lf-tt');
    if (lfTtInp && NP.SmartPicker?.attachAutocomplete) {
      NP.SmartPicker.attachAutocomplete(lfTtInp, () => teachers.map((t) => t.name));
    }

    const bLfPdf = document.getElementById('btn-lf-pdf');
    if (bLfPdf) bLfPdf.onclick = () => { syncLfMeta(); const d = buildLegalLeaveFormData(absName, leaveDates, lessonsToCover, teachers); openPrintLeavePdf(d.fullHtml, `DonXinNghiPhep_${normVi(absName).replace(/\s+/g, '_')}`); };
    const bLfDoc = document.getElementById('btn-lf-doc');
    if (bLfDoc) bLfDoc.onclick = () => { syncLfMeta(); const d = buildLegalLeaveFormData(absName, leaveDates, lessonsToCover, teachers); exportLeaveWord(d.fullHtml, `DonXinNghiPhep_${normVi(absName).replace(/\s+/g, '_')}`); };
    const bLfXls = document.getElementById('btn-lf-xls');
    if (bLfXls) bLfXls.onclick = () => {
      syncLfMeta();
      const d = buildLegalLeaveFormData(absName, leaveDates, lessonsToCover, teachers);
      NP.UniversalExporter?.exportExcel({
        filename: `DonXinNghiPhep_DayThay_${normVi(absName).replace(/\s+/g, '_')}`,
        sheets: [
          {
            name: 'DonXinNghiPhep',
            aoa: [
              ['CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM — Độc lập - Tự do - Hạnh phúc'],
              [TS.leaveFormTitle],
              ['Giáo viên làm đơn', absName],
              ['Tổ chuyên môn', d.dept],
              ['Chức vụ', d.pos],
              ['Thời gian xin nghỉ', d.dateDesc],
              ['Lý do xin nghỉ', d.reason],
              ['Tổ trưởng CM ký duyệt', TS.leaveDeptHead || ''],
              ['Hiệu trưởng phê duyệt', TS.leavePrincipal || 'Nguyễn Văn Nghiêm']
            ]
          },
          {
            name: 'BangPhanCongDayThay',
            rows: d.rows.map((r) => ({
              'STT': r.stt, 'Ngày': r.date, 'Thứ': r.dow, 'Buổi': r.session, 'Tiết': r.period,
              'Lớp': r.class_code, 'Môn gốc': r.subject, 'Hình thức': r.type,
              'GV nhận dạy thay / đổi tiết': r.sub_teacher, 'Môn dạy': r.sub_subject, 'Lịch dạy trả': r.makeup_text
            }))
          }
        ]
      });
    };
    const bLfZalo = document.getElementById('btn-lf-zalo');
    if (bLfZalo) bLfZalo.onclick = () => { syncLfMeta(); NP.UniversalExporter?.copyZalo(buildLegalLeaveFormData(absName, leaveDates, lessonsToCover, teachers).zaloMsg); };
    const bLfShare = document.getElementById('btn-lf-share');
    if (bLfShare) bLfShare.onclick = () => { syncLfMeta(); NP.UniversalExporter?.shareNative({ title: `Đơn xin nghỉ phép - ${absName}`, text: buildLegalLeaveFormData(absName, leaveDates, lessonsToCover, teachers).zaloMsg }); };

    // Bind lesson expand & commit overrides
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

    const bCret = document.getElementById('btn-cret-go');
    if (bCret) bCret.onclick = () => {
      const ls = lessonsToCover.find((x) => x.key === bCret.dataset.lsKey);
      const rdt = document.getElementById('cret-dt').value;
      if (!ls || !rdt) return NP.toast('Chọn ngày dạy trả.', 'warn');
      if (getDowFromIso(rdt) === 8) return NP.toast('Ngày dạy trả rơi vào Chủ nhật, hãy chọn Thứ 2–Thứ 7.', 'warn');
      saveOverrideBatch([
        { override_date: ls.date, session_part: ls.session_part, period_no: ls.period_no, class_code: ls.class_code, override_type: 'swap', original_teacher: absName, original_subject: ls.subject_name, new_teacher: bCret.dataset.newGv, new_subject: bCret.dataset.newSub },
        { override_date: rdt, session_part: document.getElementById('cret-ses').value, period_no: Number(document.getElementById('cret-per').value), class_code: ls.class_code, override_type: 'makeup', original_teacher: bCret.dataset.newGv, original_subject: bCret.dataset.newSub, new_teacher: absName, new_subject: ls.subject_name }
      ]);
    };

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

  // TAB 4: LỊCH SỬ BÙ TRỪ TIẾT
  async function renderOverridesHistoryTab(body, onReload) {
    body.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải lịch sử Dạy thay &amp; Đổi tiết...</p></div></div>`;
    let rows = [];
    try {
      const r = await NP.rpc('rpc_get_timetable_overrides', { p_token: NP.state.session.token, p_include_history: true }, 12000);
      rows = r.overrides || [];
    } catch (err) { body.innerHTML = `<div class="card"><div class="empty-state"><p>${NP.esc(err.message)}</p></div></div>`; return; }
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
                  const dIso = String(o.override_date || '').slice(0, 10), isPast = dIso < todayIso;
                  const stBadge = o.status === 'cancelled' ? `<span class="badge badge-gray">Đã hủy</span>` : (isPast ? `<span class="badge badge-success">✓ Đã hoàn tác TKB gốc</span>` : `<span class="badge badge-warm">Đang áp dụng</span>`);
                  return `<tr>
                    <td style="white-space:nowrap;"><strong>${fmtDateVn(dIso)}</strong><div style="font-size:11px; color:var(--text-muted);">${NP.esc(o.session_part)} · T${o.period_no}</div></td>
                    <td class="code-mono"><strong>${NP.esc(o.class_code)}</strong></td>
                    <td><span class="badge badge-teal" style="font-size:10px;">${ovTypeLabel(o.override_type)}</span></td>
                    <td><div>${NP.esc(o.original_teacher || '—')} → <strong style="color:var(--primary-hover);">${NP.esc(o.new_teacher)}</strong></div><div style="font-size:11.2px; color:var(--text-sub);">Môn: <strong>${NP.esc(o.new_subject)}</strong>${o.reason ? ` · ${NP.esc(o.reason)}` : ''}</div></td>
                    <td>${stBadge}</td>
                    <td style="text-align:right;">${o.status === 'active' && !isPast ? `<button type="button" class="btn btn-outline btn-sm" data-hist-cancel="${o.id}" style="font-size:11px; padding:3px 8px; color:#DC2626;">Hủy cặp</button>` : '—'}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table></div>`}
        </div>
      </div>`;

    document.getElementById('btn-v77-exp-ov').onclick = () => {
      NP.UniversalExporter?.exportExcel({
        filename: `BangTheoDoi_DayThay_DoiTiet_${todayIso.replace(/-/g, '')}`,
        sheets: [{
          name: 'DayThay_DoiTiet',
          rows: rows.map((o, i) => ({
            'STT': i + 1, 'Ngày': fmtDateVn(o.override_date), 'Buổi': o.session_part, 'Tiết': o.period_no,
            'Lớp': o.class_code, 'Loại': ovTypeLabel(o.override_type),
            'GV gốc': o.original_teacher, 'Môn gốc': o.original_subject,
            'GV dạy thay/đổi': o.new_teacher, 'Môn dạy': o.new_subject,
            'Lý do': o.reason || '', 'Trạng thái': o.status === 'cancelled' ? 'Đã hủy' : (String(o.override_date).slice(0, 10) < todayIso ? 'Đã hoàn tác về TKB gốc' : 'Đang áp dụng')
          }))
        }]
      });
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
    version: 'V8.2',
    state: TS,
    loadFullTimetable,
    getActiveOverrideForClassSlot,
    getEffectiveTeacherSlot,
    buildUpcomingAlertsBannerHtml,
    bindAlertJumpButton,
    renderSchoolTimetableHub,
    ovTypeLabel,
    clearCache: () => { TS.loaded = false; TS.data.overrides = []; TS.data.my_alerts = []; TS.expandedLessonKey = ''; TS.aiParsedPreview = null; }
  };
})();
