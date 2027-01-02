// =====================================================================
// NGỌC PHÚ PHYSICS — V7.6 Pro: module-calendar-timeline.js
// 1. Lịch Công tác Nhà trường 3 Lớp (Native Calendar — không cắt chữ):
//    - Lịch Công tác Nhà trường dành riêng cho Giáo viên (54 GV)
//    - Lịch Hoạt động Nhà trường dành riêng cho Học sinh (1.045 HS)
//    - Lịch Công tác / Học tập Cá nhân tự nhập của từng GV & HS
//    - Hỗ trợ 3 chế độ xem (Tháng · Tuần · Dòng sự kiện), nhập/xuất .ics
// 2. Danh mục Dòng Thời Gian / Lịch Sử Mọi Cập Nhật (Audit Trail):
//    - Lưu vết tự động TKB, PCCM, Khảo thí, Coi thi, Lịch công tác, Thi đua, Điểm
//    - Truy xuất lọc theo phân loại, xem bản chụp chi tiết & Xuất Excel kiểm tra
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const now0 = new Date();
  const CT = {
    viewMode: 'month',         // 'month' | 'week' | 'agenda'
    layerFilter: 'all',        // 'all' | 'school' | 'personal'
    curYear: now0.getFullYear(),
    curMonth: now0.getMonth(), // 0..11
    selectedDate: `${now0.getFullYear()}-${String(now0.getMonth() + 1).padStart(2, '0')}-${String(now0.getDate()).padStart(2, '0')}`,
    showPersonalForm: false,
    editEventObj: null,
    cachedEvents: [],
    adminScope: 'teacher',     // 'teacher' | 'student'
    adminEditObj: null,
    tlTypeFilter: 'all',
    tlSearch: '',
    tlExpandedId: ''
  };

  const CAT_META = {
    meeting:  { label: 'Họp / Hội nghị', color: '#2563EB', bg: 'rgba(37, 99, 235, 0.12)' },
    academic: { label: 'Chuyên môn',      color: '#07A4B5', bg: 'rgba(7, 164, 181, 0.13)' },
    exam:     { label: 'Thi / Kiểm tra',  color: '#DC2626', bg: 'rgba(220, 38, 38, 0.13)' },
    deadline: { label: 'Hạn chót',        color: '#EA580C', bg: 'rgba(234, 88, 12, 0.13)' },
    youth:    { label: 'Đoàn / Phong trào', color: '#7C3AED', bg: 'rgba(124, 58, 237, 0.13)' },
    holiday:  { label: 'Nghỉ lễ / Sự kiện', color: '#059669', bg: 'rgba(5, 150, 105, 0.13)' },
    personal: { label: 'Cá nhân',         color: '#0D9488', bg: 'rgba(13, 148, 136, 0.14)' },
    general:  { label: 'Công tác chung',  color: '#475569', bg: 'rgba(71, 85, 105, 0.12)' }
  };

  const TL_TYPE_META = {
    timetable:        { label: 'Thời khóa biểu',  badge: 'badge-teal',    color: '#07A4B5', icon: 'calendar' },
    timetable_override: { label: 'Đổi tiết / Dạy thay', badge: 'badge-warm', color: '#EA580C', icon: 'shuffle' },
    pccm:             { label: 'Phân công CM',    badge: 'badge-success', color: '#059669', icon: 'users' },
    exam_schedule:    { label: 'Lịch kiểm tra',   badge: 'badge-danger',  color: '#DC2626', icon: 'flag' },
    proctor:          { label: 'Coi kiểm tra',    badge: 'badge-warm',    color: '#EA580C', icon: 'shield' },
    calendar_teacher: { label: 'Lịch công tác GV', badge: 'badge-teal',   color: '#2563EB', icon: 'calendar' },
    calendar_student: { label: 'Lịch hoạt động HS', badge: 'badge-warm',  color: '#7C3AED', icon: 'calendar' },
    conduct:          { label: 'Thi đua Đoàn',    badge: 'badge-warm',    color: '#D97706', icon: 'award' },
    youth_contest:    { label: 'Cuộc thi Đoàn',   badge: 'badge-warm',    color: '#7C3AED', icon: 'flag' },
    grades:           { label: 'Bảng điểm vnEdu', badge: 'badge-success', color: '#10B981', icon: 'sheet' },
    milestone:        { label: 'Mốc quan trọng',  badge: 'badge-danger',  color: '#E11D48', icon: 'bell' },
    profile:          { label: 'Hồ sơ GV / HS',   badge: 'badge-gray',    color: '#475569', icon: 'user' },
    system:           { label: 'Hệ thống',        badge: 'badge-gray',    color: '#64748B', icon: 'settings' }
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
  function getWeekdayVn(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    const g = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay();
    return ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'][g] || '';
  }
  function normVi(s) {
    return (NP.removeAccents ? NP.removeAccents(String(s || '')) : String(s || ''))
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  // Ghi vết Dòng thời gian không chặn luồng chính (dùng chung cho mọi module!)
  function logAudit(eventType, visibility, title, summary, snapshot = {}) {
    if (!NP.state?.session?.token || NP.state.session.role !== 'teacher') return;
    NP.rpc('rpc_log_audit_event', {
      p_token: NP.state.session.token,
      p_event_type: eventType,
      p_visibility: visibility || 'teacher',
      p_title: title,
      p_summary: summary || '',
      p_snapshot: snapshot || {}
    }, 8000).catch(() => {});
  }

  // ===================================================================
  // 1. BỘ ĐỌC & XUẤT FILE .ICS (ĐỒNG BỘ GOOGLE CALENDAR KHÔNG CẦN CẤP QUYỀN!)
  // ===================================================================
  function parseIcsText(icsRaw) {
    // Gộp dòng gập theo chuẩn RFC 5545
    const unfolded = String(icsRaw || '').replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
    const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
    const out = [];
    const parseIcsDt = (val) => {
      const clean = String(val || '').trim();
      const mFull = clean.match(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/);
      if (mFull) {
        let dt = new Date(Date.UTC(Number(mFull[1]), Number(mFull[2]) - 1, Number(mFull[3]), Number(mFull[4]), Number(mFull[5])));
        if (!clean.endsWith('Z')) dt = new Date(Number(mFull[1]), Number(mFull[2]) - 1, Number(mFull[3]), Number(mFull[4]), Number(mFull[5]));
        return { date: toIso(dt), time: `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`, allDay: false };
      }
      const mDay = clean.match(/(\d{4})(\d{2})(\d{2})/);
      if (mDay) return { date: `${mDay[1]}-${mDay[2]}-${mDay[3]}`, time: '', allDay: true };
      return null;
    };
    const unesc = (s) => String(s || '').replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').trim();

    blocks.forEach((blk) => {
      const endPos = blk.search(/END:VEVENT/i);
      const body = endPos >= 0 ? blk.slice(0, endPos) : blk;
      const lines = body.split(/\r?\n/);
      let title = '', loc = '', desc = '', ds = null, de = null;
      lines.forEach((ln) => {
        const sep = ln.indexOf(':');
        if (sep < 0) return;
        const key = ln.slice(0, sep).split(';')[0].toUpperCase().trim();
        const val = ln.slice(sep + 1);
        if (key === 'SUMMARY') title = unesc(val);
        else if (key === 'LOCATION') loc = unesc(val);
        else if (key === 'DESCRIPTION') desc = unesc(val);
        else if (key === 'DTSTART') ds = parseIcsDt(val);
        else if (key === 'DTEND') de = parseIcsDt(val);
      });
      if (!title || !ds) return;
      let endIso = de ? de.date : ds.date;
      // Theo chuẩn .ics, sự kiện Cả ngày có DTEND là ngày hôm sau -> trừ 1 ngày
      if (ds.allDay && de && endIso > ds.date) endIso = addDays(endIso, -1);
      const low = normVi(title);
      const cat = /kiem tra|thi\b/.test(low) ? 'exam'
        : (/hop\b|hoi nghi|hdsp/.test(low) ? 'meeting'
        : (/nghi|le|tet|free day/.test(low) ? 'holiday'
        : (/so diem|han\b|bao cao|vnedu/.test(low) ? 'deadline'
        : (/doan|chi doan|phong trao/.test(low) ? 'youth' : 'academic'))));
      out.push({
        title, start_date: ds.date, end_date: endIso,
        start_time: ds.allDay ? '' : ds.time,
        end_time: (de && !ds.allDay) ? de.time : '',
        is_all_day: ds.allDay,
        category: cat,
        priority: (cat === 'exam' || cat === 'deadline') ? 'important' : 'normal',
        location: loc, description: desc
      });
    });
    return out;
  }

  function exportEventsToIcs(events, filename = 'LichCongTac_NgocPhuPhysics.ics') {
    if (!events || !events.length) return NP.toast('Chưa có sự kiện nào để xuất tệp .ics.', 'warn');
    const escIcs = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NGOC PHU PHYSICS//V7.6//VI', 'CALSCALE:GREGORIAN'];
    events.forEach((e, idx) => {
      const sd = String(e.start_date || '').slice(0, 10).replace(/-/g, '');
      const edRaw = String(e.end_date || e.start_date || '').slice(0, 10);
      if (!sd) return;
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:npv76-${e.id || idx}@ngocphuphysics`);
      if (e.is_all_day || !e.start_time) {
        const nextDay = addDays(edRaw, 1).replace(/-/g, '');
        lines.push(`DTSTART;VALUE=DATE:${sd}`);
        lines.push(`DTEND;VALUE=DATE:${nextDay}`);
      } else {
        const st = e.start_time.replace(':', '') + '00';
        const et = (e.end_time || e.start_time).replace(':', '') + '00';
        lines.push(`DTSTART:${sd}T${st}`);
        lines.push(`DTEND:${edRaw.replace(/-/g, '')}T${et}`);
      }
      lines.push(`SUMMARY:${escIcs(e.title)}`);
      if (e.location) lines.push(`LOCATION:${escIcs(e.location)}`);
      if (e.description) lines.push(`DESCRIPTION:${escIcs(e.description)}`);
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    NP.toast(`Đã xuất ${events.length} sự kiện ra tệp lịch chuẩn .ics!`, 'success');
  }

  // ===================================================================
  // 2. GIAO DIỆN LỊCH CÔNG TÁC & HOẠT ĐỘNG 3 LỚP (DÀNH CHO GV & HỌC SINH)
  // ===================================================================
  function isEventOnDate(ev, dateIso) {
    const s = String(ev.start_date || '').slice(0, 10);
    const e = String(ev.end_date || ev.start_date || '').slice(0, 10);
    return dateIso >= s && dateIso <= e;
  }

  function isPersonalEvent(ev) {
    return ev.scope === 'personal_teacher' || ev.scope === 'personal_student';
  }

  function getEventColor(ev) {
    if (ev.priority === 'urgent') return { color: '#DC2626', bg: 'rgba(220, 38, 38, 0.14)', label: 'Khẩn cấp' };
    const cm = CAT_META[ev.category] || CAT_META.general;
    return cm;
  }

  async function renderUserCalendarHub(container, force = true) {
    if (!container) return;
    const isStu = NP.state?.session?.role === 'student';
    const isAdmin = NP.state?.session?.user?.teacher_role === 'super_admin';

    if (force) {
      container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải ${isStu ? 'Lịch Hoạt động & Học tập' : 'Lịch Công tác 3 Lớp'}...</p></div></div>`;
      const mStart = toIso(new Date(CT.curYear, CT.curMonth - 1, 1));
      const mEnd = toIso(new Date(CT.curYear, CT.curMonth + 2, 28));
      try {
        const res = await NP.rpc('rpc_calendar_get_events', {
          p_token: NP.state.session.token,
          p_month_start: mStart,
          p_month_end: mEnd
        }, 12000);
        CT.cachedEvents = [...(res.events || []), ...(res.milestones_overlay || [])];
      } catch (err) {
        const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt SQL V7.6 Lịch Công tác 3 Lớp') : { title: 'Chưa tải được Lịch công tác', detail: err.message };
        container.innerHTML = `<div class="card"><div class="empty-state" style="padding:26px;">
          <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
          <h3>${NP.esc(ce.title)}</h3>
          <p style="max-width:460px; margin:6px auto 12px;">${NP.esc(ce.detail)}</p>
          <button type="button" class="btn btn-soft btn-sm" id="btn-cal-retry">${NP.icon('refresh', 'ico-sm')} Thử lại</button>
        </div></div>`;
        const b = document.getElementById('btn-cal-retry'); if (b) b.onclick = () => renderUserCalendarHub(container, true);
        return;
      }
    }

    const allEvents = CT.cachedEvents || [];
    const visibleEvents = allEvents.filter((e) => {
      if (CT.layerFilter === 'school') return !isPersonalEvent(e);
      if (CT.layerFilter === 'personal') return isPersonalEvent(e);
      return true;
    });

    const todayIso = getTodayIso();
    const tmrIso = addDays(todayIso, 1);
    const schoolCnt = allEvents.filter((e) => !isPersonalEvent(e)).length;
    const persCnt = allEvents.filter((e) => isPersonalEvent(e)).length;
    const monthLabel = `Tháng ${CT.curMonth + 1}, ${CT.curYear}`;

    // Form Inline Thêm / Sửa Lịch Cá nhân ngay trong trang!
    const edObj = CT.editEventObj;
    const personalFormHtml = CT.showPersonalForm ? `
      <div class="card v76-inline-form-card" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px;">
          <strong>${edObj ? 'Chỉnh sửa lịch cá nhân' : (isStu ? 'Thêm lịch học tập / ôn thi cá nhân' : 'Thêm lịch công tác cá nhân (riêng tư)')}</strong>
          <button type="button" class="btn btn-outline btn-sm" id="btn-v76-pform-x">Đóng</button>
        </div>
        <div class="card-body">
          <div class="form-group">
            <label class="form-label">Nội dung công việc / hoạt động *</label>
            <input id="pcal-title" class="form-control" value="${NP.esc(edObj?.title || '')}" placeholder="${isStu ? 'VD: Ôn tập Chương 2 Vật lí · Nộp bài tập Toán' : 'VD: Soạn đề kiểm tra giữa kì · Họp tổ chuyên môn'}" />
          </div>
          <div class="form-grid-3">
            <div class="form-group"><label class="form-label">Từ ngày *</label><input id="pcal-sd" class="form-control" type="date" value="${NP.esc(String(edObj?.start_date || CT.selectedDate).slice(0, 10))}" /></div>
            <div class="form-group"><label class="form-label">Đến ngày</label><input id="pcal-ed" class="form-control" type="date" value="${NP.esc(String(edObj?.end_date || edObj?.start_date || CT.selectedDate).slice(0, 10))}" /></div>
            <div class="form-group"><label class="form-label">Phân loại</label>
              <select id="pcal-cat" class="form-control">
                <option value="personal" ${(edObj?.category || 'personal') === 'personal' ? 'selected' : ''}>Cá nhân</option>
                <option value="academic" ${edObj?.category === 'academic' ? 'selected' : ''}>${isStu ? 'Học tập / Ôn thi' : 'Chuyên môn'}</option>
                <option value="deadline" ${edObj?.category === 'deadline' ? 'selected' : ''}>Hạn chót</option>
                <option value="meeting" ${edObj?.category === 'meeting' ? 'selected' : ''}>Họp / Nhóm</option>
                <option value="youth" ${edObj?.category === 'youth' ? 'selected' : ''}>Đoàn / Phong trào</option>
              </select>
            </div>
          </div>
          <div class="form-grid-3">
            <div class="form-group"><label class="form-label">Giờ bắt đầu (để trống = Cả ngày)</label><input id="pcal-st" class="form-control" type="time" value="${NP.esc(edObj?.start_time || '')}" /></div>
            <div class="form-group"><label class="form-label">Giờ kết thúc</label><input id="pcal-et" class="form-control" type="time" value="${NP.esc(edObj?.end_time || '')}" /></div>
            <div class="form-group"><label class="form-label">Địa điểm / Ghi chú nhanh</label><input id="pcal-loc" class="form-control" value="${NP.esc(edObj?.location || '')}" placeholder="VD: Phòng 12B1 / Ở nhà" /></div>
          </div>
          <div class="form-group">
            <label class="form-label">Chi tiết công việc</label>
            <textarea id="pcal-desc" class="form-control" rows="2" placeholder="Ghi chú đầy đủ để dễ nhớ, không lo bị cắt chữ...">${NP.esc(edObj?.description || '')}</textarea>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-v76-pform-save">${NP.icon('save', 'ico-sm')} ${edObj ? 'Lưu cập nhật' : 'Lưu vào lịch cá nhân'}</button>
        </div>
      </div>` : '';

    // Dựng nội dung theo 3 chế độ xem: Tháng / Tuần / Dòng sự kiện (Agenda)
    let viewHtml = '';
    if (CT.viewMode === 'month') {
      const firstOfMonth = new Date(CT.curYear, CT.curMonth, 1);
      const jsDay = firstOfMonth.getDay(); // 0=CN, 1=T2..6=T7
      const startOffset = jsDay === 0 ? 6 : (jsDay - 1); // Bắt đầu từ Thứ 2 chuẩn Việt Nam!
      const gridStart = new Date(CT.curYear, CT.curMonth, 1 - startOffset);
      const cells = [];
      for (let i = 0; i < 42; i++) {
        const dt = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
        const iso = toIso(dt);
        const inMonth = dt.getMonth() === CT.curMonth;
        const dayEvs = visibleEvents.filter((e) => isEventOnDate(e, iso));
        const isTod = iso === todayIso, isTmr = iso === tmrIso, isSel = iso === CT.selectedDate;
        cells.push(`
          <div class="v76-day-cell ${inMonth ? '' : 'is-out'} ${isTod ? 'is-today' : ''} ${isTmr ? 'is-tmr' : ''} ${isSel ? 'is-selected' : ''}" data-cal-day="${iso}">
            <div class="v76-day-num">
              <span>${dt.getDate()}</span>
              ${dayEvs.length ? `<small class="v76-day-cnt">${dayEvs.length}</small>` : ''}
            </div>
            <div class="v76-day-pills">
              ${dayEvs.slice(0, 3).map((ev) => {
                const c = getEventColor(ev);
                const pers = isPersonalEvent(ev);
                return `<div class="v76-ev-pill ${pers ? 'is-personal' : ''}" style="background:${c.bg}; border-left:3px solid ${c.color}; color:var(--text-main);" title="${NP.esc(ev.title)}">${ev.start_time ? `<b>${NP.esc(ev.start_time)}</b> ` : ''}${NP.esc(ev.title)}</div>`;
              }).join('')}
              ${dayEvs.length > 3 ? `<div class="v76-ev-more">+${dayEvs.length - 3} mục nữa</div>` : ''}
            </div>
          </div>`);
      }

      // Khung Chi tiết Toàn văn của ngày đang chọn (KHÔNG BAO GIỜ CẮT CHỮ!)
      const selEvs = visibleEvents.filter((e) => isEventOnDate(e, CT.selectedDate));
      viewHtml = `
        <div class="card" style="margin-bottom:12px;">
          <div class="v76-cal-head-bar">
            <div style="display:flex; align-items:center; gap:6px;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-cal-prev" title="Tháng trước">‹</button>
              <strong class="v76-month-lbl">${monthLabel}</strong>
              <button type="button" class="btn btn-outline btn-sm" id="btn-cal-next" title="Tháng sau">›</button>
              <button type="button" class="btn btn-soft btn-sm" id="btn-cal-today">Hôm nay</button>
            </div>
            <div class="v76-legend-inline">
              <span><i style="background:#DC2626;"></i> Thi / Khẩn</span>
              <span><i style="background:#2563EB;"></i> Họp</span>
              <span><i style="background:#07A4B5;"></i> Chuyên môn</span>
              <span><i style="background:#0D9488; border:1px dashed #0D9488;"></i> Cá nhân</span>
            </div>
          </div>
          <div class="v76-week-hdr">
            <div>Thứ 2</div><div>Thứ 3</div><div>Thứ 4</div><div>Thứ 5</div><div>Thứ 6</div><div>Thứ 7</div><div style="color:#DC2626;">CN</div>
          </div>
          <div class="v76-month-grid">${cells.join('')}</div>
        </div>

        <div class="card v76-day-detail-card">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <div>
              <strong>Chi tiết ngày ${getWeekdayVn(CT.selectedDate)} · ${fmtDateVn(CT.selectedDate)}</strong>
              ${CT.selectedDate === todayIso ? ' <span class="badge badge-success">HÔM NAY</span>' : (CT.selectedDate === tmrIso ? ' <span class="badge badge-warm">NGÀY MAI</span>' : '')}
            </div>
            <button type="button" class="btn btn-soft btn-sm" id="btn-cal-add-selday">${NP.icon('plus', 'ico-sm')} Thêm việc ngày này</button>
          </div>
          <div class="card-body" style="padding:10px 12px;">
            ${!selEvs.length
              ? `<div style="text-align:center; padding:16px; font-size:13px; color:var(--text-muted);">Không có sự kiện nào trong ngày ${fmtDateVn(CT.selectedDate)}. Bấm <strong>+ Thêm việc ngày này</strong> để ghi chú lịch cá nhân.</div>`
              : `<div style="display:flex; flex-direction:column; gap:8px;">${selEvs.map((ev) => buildFullEventRowHtml(ev, true)).join('')}</div>`}
          </div>
        </div>`;
    } else if (CT.viewMode === 'week') {
      // Xem Tuần: 7 ngày liên tiếp từ Thứ 2 của tuần chứa selectedDate
      const p = CT.selectedDate.split('-').map(Number);
      const selDt = new Date(p[0], p[1] - 1, p[2]);
      const g = selDt.getDay();
      const mon = new Date(selDt.getFullYear(), selDt.getMonth(), selDt.getDate() - (g === 0 ? 6 : g - 1));
      const days = [];
      for (let i = 0; i < 7; i++) {
        const dIso = toIso(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i));
        const evs = visibleEvents.filter((e) => isEventOnDate(e, dIso));
        days.push({ iso: dIso, evs });
      }
      viewHtml = `
        <div class="card">
          <div class="v76-cal-head-bar">
            <div style="display:flex; align-items:center; gap:6px;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-wk-prev">‹ Tuần trước</button>
              <strong class="v76-month-lbl">${fmtDateVn(days[0].iso)} – ${fmtDateVn(days[6].iso)}</strong>
              <button type="button" class="btn btn-outline btn-sm" id="btn-wk-next">Tuần sau ›</button>
            </div>
            <button type="button" class="btn btn-soft btn-sm" id="btn-cal-today">Tuần này</button>
          </div>
          <div class="card-body" style="padding:10px 12px; display:flex; flex-direction:column; gap:9px;">
            ${days.map((d) => `
              <div class="v76-wk-day ${d.iso === todayIso ? 'is-today' : (d.iso === tmrIso ? 'is-tmr' : '')}">
                <div class="v76-wk-head">
                  <strong>${getWeekdayVn(d.iso)} · ${fmtDateVn(d.iso)}</strong>
                  ${d.iso === todayIso ? '<span class="badge badge-success">HÔM NAY</span>' : (d.iso === tmrIso ? '<span class="badge badge-warm">NGÀY MAI</span>' : `<span style="font-size:11.5px; color:var(--text-muted);">${d.evs.length} việc</span>`)}
                </div>
                ${!d.evs.length
                  ? `<div style="font-size:12.2px; color:var(--text-muted); padding:4px 0;">Trống lịch</div>`
                  : `<div style="display:flex; flex-direction:column; gap:6px; margin-top:6px;">${d.evs.map((ev) => buildFullEventRowHtml(ev, true)).join('')}</div>`}
              </div>`).join('')}
          </div>
        </div>`;
    } else {
      // Chế độ Agenda (Dòng sự kiện — cỡ chữ thoáng cực dễ đọc cho GV lớn tuổi/lão thị & điện thoại!)
      const upcoming = [...visibleEvents]
        .filter((e) => String(e.end_date || e.start_date).slice(0, 10) >= addDays(todayIso, -3))
        .sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)) || String(a.start_time || '').localeCompare(String(b.start_time || '')));
      viewHtml = `
        <div class="card">
          <div class="card-header">
            <strong>Dòng sự kiện sắp tới (${upcoming.length} đầu việc — đọc trọn vẹn không cắt chữ)</strong>
          </div>
          <div class="card-body" style="padding:10px 12px;">
            ${!upcoming.length
              ? `<div class="empty-state" style="padding:24px;"><p style="font-size:13.5px; color:var(--text-muted);">Chưa có sự kiện nào sắp tới. Bấm <strong>+ Thêm lịch cá nhân</strong> ở trên để ghi chú kế hoạch.</p></div>`
              : `<div style="display:flex; flex-direction:column; gap:9px;">${upcoming.map((ev) => buildFullEventRowHtml(ev, true)).join('')}</div>`}
          </div>
        </div>`;
    }

    container.innerHTML = `
      <div class="v76-cal-wrap ${isStu ? 'is-student-vibe' : 'is-teacher-pro'}">
        <div class="page-header" style="margin-bottom:10px;">
          <div>
            <h1 class="page-title">${isStu ? 'Lịch Hoạt động &amp; Kế hoạch Học tập' : 'Lịch Công tác Nhà trường &amp; Cá nhân'}</h1>
            <p class="page-sub">${isStu
              ? 'Xem lịch kiểm tra, phong trào Đoàn/Trường và tự lập lịch ôn tập riêng của em — rõ ràng, không bao giờ sót hạn.'
              : 'Lịch công tác Nhà trường (riêng GV) kết hợp Lịch cá nhân riêng tư — chữ lớn rõ nét, chạm xem toàn văn không bị cắt chữ.'}</p>
          </div>
          <div class="toolbar-right" style="gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-v76-add-pers">${NP.icon('plus', 'ico-sm')} ${CT.showPersonalForm ? 'Đóng khung' : 'Thêm lịch cá nhân'}</button>
            ${isAdmin ? `<button type="button" class="btn btn-soft btn-sm" id="btn-v76-go-adm">${NP.icon('crown', 'ico-sm')} Nhập lịch Trường</button>` : ''}
            <button type="button" class="btn btn-outline btn-sm" id="btn-v76-exp-ics" title="Tải về file .ics cho điện thoại">${NP.icon('download', 'ico-sm')} .ICS</button>
          </div>
        </div>

        <div class="v76-toolbar-row">
          <div class="v67-layout-toggle">
            <button type="button" class="v67-lt-btn ${CT.layerFilter === 'all' ? 'active' : ''}" data-clayer="all">Tất cả (${allEvents.length})</button>
            <button type="button" class="v67-lt-btn ${CT.layerFilter === 'school' ? 'active' : ''}" data-clayer="school">Nhà trường (${schoolCnt})</button>
            <button type="button" class="v67-lt-btn ${CT.layerFilter === 'personal' ? 'active' : ''}" data-clayer="personal">Cá nhân (${persCnt})</button>
          </div>
          <div class="v67-layout-toggle">
            <button type="button" class="v67-lt-btn ${CT.viewMode === 'month' ? 'active' : ''}" data-cview="month">Tháng</button>
            <button type="button" class="v67-lt-btn ${CT.viewMode === 'week' ? 'active' : ''}" data-cview="week">Tuần</button>
            <button type="button" class="v67-lt-btn ${CT.viewMode === 'agenda' ? 'active' : ''}" data-cview="agenda">Danh sách</button>
          </div>
        </div>

        ${personalFormHtml}
        ${viewHtml}
      </div>`;

    // Bind events
    document.getElementById('btn-v76-add-pers').onclick = () => {
      CT.editEventObj = null;
      CT.showPersonalForm = !CT.showPersonalForm;
      renderUserCalendarHub(container, false);
    };
    const bGoAdm = document.getElementById('btn-v76-go-adm');
    if (bGoAdm) bGoAdm.onclick = () => {
      if (NP.Ecosystem?.state) NP.Ecosystem.state.adminSubTab = 'calendar';
      NP.state.teacherTab = 'admin';
      NP.renderTeacherShell?.();
    };
    document.getElementById('btn-v76-exp-ics').onclick = () => exportEventsToIcs(visibleEvents, `Lich_${isStu ? 'HocSinh' : 'GiaoVien'}_CVAA.ics`);

    container.querySelectorAll('[data-clayer]').forEach((b) => { b.onclick = () => { CT.layerFilter = b.dataset.clayer; renderUserCalendarHub(container, false); }; });
    container.querySelectorAll('[data-cview]').forEach((b) => { b.onclick = () => { CT.viewMode = b.dataset.cview; renderUserCalendarHub(container, false); }; });
    container.querySelectorAll('[data-cal-day]').forEach((cell) => {
      cell.onclick = () => { CT.selectedDate = cell.dataset.calDay; renderUserCalendarHub(container, false); };
    });

    const bPrev = document.getElementById('btn-cal-prev');
    if (bPrev) bPrev.onclick = () => {
      const d = new Date(CT.curYear, CT.curMonth - 1, 1);
      CT.curYear = d.getFullYear(); CT.curMonth = d.getMonth();
      renderUserCalendarHub(container, true);
    };
    const bNext = document.getElementById('btn-cal-next');
    if (bNext) bNext.onclick = () => {
      const d = new Date(CT.curYear, CT.curMonth + 1, 1);
      CT.curYear = d.getFullYear(); CT.curMonth = d.getMonth();
      renderUserCalendarHub(container, true);
    };
    const bTod = document.getElementById('btn-cal-today');
    if (bTod) bTod.onclick = () => {
      const d = new Date(); CT.curYear = d.getFullYear(); CT.curMonth = d.getMonth(); CT.selectedDate = toIso(d);
      renderUserCalendarHub(container, true);
    };
    const bWkPrev = document.getElementById('btn-wk-prev');
    if (bWkPrev) bWkPrev.onclick = () => { CT.selectedDate = addDays(CT.selectedDate, -7); renderUserCalendarHub(container, false); };
    const bWkNext = document.getElementById('btn-wk-next');
    if (bWkNext) bWkNext.onclick = () => { CT.selectedDate = addDays(CT.selectedDate, 7); renderUserCalendarHub(container, false); };
    const bAddSel = document.getElementById('btn-cal-add-selday');
    if (bAddSel) bAddSel.onclick = () => { CT.editEventObj = null; CT.showPersonalForm = true; renderUserCalendarHub(container, false); };

    const bPFx = document.getElementById('btn-v76-pform-x');
    if (bPFx) bPFx.onclick = () => { CT.showPersonalForm = false; CT.editEventObj = null; renderUserCalendarHub(container, false); };
    const bPFSave = document.getElementById('btn-v76-pform-save');
    if (bPFSave) bPFSave.onclick = async () => {
      const title = document.getElementById('pcal-title').value.trim();
      const sd = document.getElementById('pcal-sd').value;
      if (!title || !sd) return NP.toast('Vui lòng nhập Nội dung và Ngày bắt đầu.', 'warn');
      bPFSave.disabled = true; bPFSave.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
      try {
        const st = document.getElementById('pcal-st').value;
        const r = await NP.rpc('rpc_calendar_save_event', {
          p_token: NP.state.session.token,
          p_payload: {
            id: CT.editEventObj?.id || null,
            scope: isStu ? 'personal_student' : 'personal_teacher',
            title, start_date: sd,
            end_date: document.getElementById('pcal-ed').value || sd,
            start_time: st, end_time: document.getElementById('pcal-et').value,
            is_all_day: !st,
            category: document.getElementById('pcal-cat').value,
            priority: 'normal',
            location: document.getElementById('pcal-loc').value.trim(),
            description: document.getElementById('pcal-desc').value.trim()
          }
        });
        CT.showPersonalForm = false; CT.editEventObj = null;
        NP.toast(r.message || 'Đã lưu lịch cá nhân!', 'success');
        renderUserCalendarHub(container, true);
      } catch (err) { NP.toast(err.message, 'error'); bPFSave.disabled = false; bPFSave.textContent = 'Lưu vào lịch cá nhân'; }
    };

    // Edit & Delete personal events
    container.querySelectorAll('[data-edit-pev]').forEach((b) => {
      b.onclick = () => {
        const ev = allEvents.find((x) => x.id === b.dataset.editPev);
        if (!ev) return;
        CT.editEventObj = ev; CT.showPersonalForm = true;
        renderUserCalendarHub(container, false);
      };
    });
    container.querySelectorAll('[data-del-pev]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Xóa sự kiện cá nhân này khỏi lịch?')) return;
        try {
          await NP.rpc('rpc_calendar_delete_event', { p_token: NP.state.session.token, p_event_id: b.dataset.delPev });
          NP.toast('Đã xóa sự kiện.', 'success');
          renderUserCalendarHub(container, true);
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });
  }

  function buildFullEventRowHtml(ev, allowPersonalActions = false) {
    const c = getEventColor(ev);
    const pers = isPersonalEvent(ev);
    const sd = String(ev.start_date || '').slice(0, 10);
    const ed = String(ev.end_date || sd).slice(0, 10);
    const timeStr = (ev.is_all_day || !ev.start_time) ? 'Cả ngày' : `${ev.start_time}${ev.end_time ? ` – ${ev.end_time}` : ''}`;
    const dateRangeStr = ed > sd ? `${fmtDateVn(sd)} → ${fmtDateVn(ed)}` : `${getWeekdayVn(sd)}, ${fmtDateVn(sd)}`;

    return `
      <div class="v76-ev-card ${pers ? 'is-personal' : 'is-school'}" style="border-left:4px solid ${c.color};">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
          <div style="flex:1; min-width:190px;">
            <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap; margin-bottom:4px;">
              <span class="badge ${pers ? 'badge-teal' : 'badge-warm'}" style="font-size:10px;">${pers ? 'Lịch Cá nhân' : 'Lịch Nhà trường'}</span>
              <span class="badge badge-gray" style="font-size:10px; color:${c.color}; background:${c.bg};">${NP.esc(c.label)}</span>
              <span style="font-size:11.8px; font-weight:800; color:var(--text-sub);">${NP.esc(timeStr)}</span>
              ${ev.target_grade ? `<span class="badge badge-teal" style="font-size:10px;">Khối ${ev.target_grade}</span>` : ''}
            </div>
            <div class="v76-ev-title">${NP.esc(ev.title)}</div>
            <div class="v76-ev-meta">
              <span>${NP.icon('calendar', 'ico-sm')} ${NP.esc(dateRangeStr)}</span>
              ${ev.location ? `<span class="v832-in">· ${NP.icon('mapPin', 'ico-xs')} ${NP.esc(ev.location)}</span>` : ''}
            </div>
            ${ev.description ? `<div class="v76-ev-desc">${NP.esc(ev.description)}</div>` : ''}
          </div>
          ${(allowPersonalActions && pers && !ev.is_milestone_overlay) ? `
            <div style="display:flex; gap:4px;">
              <button type="button" class="btn-icon" data-edit-pev="${ev.id}" title="Sửa">${NP.icon('edit', 'ico-sm')}</button>
              <button type="button" class="btn-icon danger" data-del-pev="${ev.id}" title="Xóa">${NP.icon('trash', 'ico-sm')}</button>
            </div>` : ''}
        </div>
      </div>`;
  }

  // ===================================================================
  // 3. ADMIN TAB: QUẢN LÝ LỊCH CÔNG TÁC NHÀ TRƯỜNG (GV RIÊNG · HS RIÊNG · .ICS INLINE)
  // ===================================================================
  async function renderAdminCalendarTab(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Lịch công tác Nhà trường...</p></div></div>`;
    const sc = CT.adminScope || 'teacher';
    let events = [];
    try {
      const res = await NP.rpc('rpc_calendar_admin_list', { p_token: NP.state.session.token, p_scope: sc }, 12000);
      events = res.events || [];
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt SQL V7.6 Lịch Công tác 3 Lớp') : { title: 'Lỗi tải lịch', detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:24px;"><h3>${NP.esc(ce.title)}</h3><p style="margin:6px auto 12px; max-width:450px;">${NP.esc(ce.detail)}</p><button type="button" class="btn btn-soft btn-sm" id="btn-acal-rt">Thử lại</button></div></div>`;
      const b = document.getElementById('btn-acal-rt'); if (b) b.onclick = () => renderAdminCalendarTab(container);
      return;
    }

    const ed = CT.adminEditObj;
    const todayIso = getTodayIso();

    container.innerHTML = `
      <div class="v67-sw-tabs" style="grid-template-columns:repeat(2, minmax(0,1fr)); margin-bottom:12px;">
        <button type="button" class="v67-sw-tab ${sc === 'teacher' ? 'active' : ''}" data-acal-sc="teacher">Lịch Công tác Giáo viên (54 GV)</button>
        <button type="button" class="v67-sw-tab ${sc === 'student' ? 'active' : ''}" data-acal-sc="student">Lịch Hoạt động Học sinh (1.045 HS)</button>
      </div>

      <!-- Form Nhập Lịch Công tác trực tiếp trong trang (Inline!) -->
      <div class="card" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>${ed ? 'Chỉnh sửa sự kiện' : (sc === 'teacher' ? 'Nhập Lịch Công tác Nhà trường → Gửi toàn thể Giáo viên' : 'Nhập Lịch Hoạt động Nhà trường → Gửi toàn thể Học sinh')}</strong>
          ${ed ? `<button type="button" class="btn btn-outline btn-sm" id="btn-acal-cancel-ed">Hủy sửa</button>` : ''}
        </div>
        <div class="card-body">
          <div class="form-group">
            <label class="form-label">Tiêu đề sự kiện / Công việc *</label>
            <input id="acal-title" class="form-control" value="${NP.esc(ed?.title || '')}" placeholder="${sc === 'teacher' ? 'VD: Họp Hội đồng Sư phạm / Kiểm tra sổ điểm HKI / Nghỉ tết Dương lịch' : 'VD: Kiểm tra Cuối Học kì I / CVAA Free Day / Hội trại 26/3'}" />
          </div>
          <div class="form-grid-3">
            <div class="form-group"><label class="form-label">Từ ngày *</label><input id="acal-sd" class="form-control" type="date" value="${NP.esc(String(ed?.start_date || todayIso).slice(0, 10))}" /></div>
            <div class="form-group"><label class="form-label">Đến ngày (nếu kéo dài nhiều ngày)</label><input id="acal-ed" class="form-control" type="date" value="${NP.esc(String(ed?.end_date || ed?.start_date || todayIso).slice(0, 10))}" /></div>
            <div class="form-group"><label class="form-label">Phân loại màu</label>
              <select id="acal-cat" class="form-control">
                <option value="meeting" ${ed?.category === 'meeting' ? 'selected' : ''}>Họp / Hội nghị (Xanh dương)</option>
                <option value="academic" ${(ed?.category || 'academic') === 'academic' ? 'selected' : ''}>Chuyên môn (Ngọc lam)</option>
                <option value="exam" ${ed?.category === 'exam' ? 'selected' : ''}>Thi / Kiểm tra (Đỏ)</option>
                <option value="deadline" ${ed?.category === 'deadline' ? 'selected' : ''}>Hạn chót (Cam)</option>
                <option value="youth" ${ed?.category === 'youth' ? 'selected' : ''}>Đoàn / Phong trào (Tím)</option>
                <option value="holiday" ${ed?.category === 'holiday' ? 'selected' : ''}>Nghỉ lễ / Sự kiện (Xanh lá)</option>
              </select>
            </div>
          </div>
          <div class="form-grid-3">
            <div class="form-group"><label class="form-label">Giờ bắt đầu (trống = Cả ngày)</label><input id="acal-st" class="form-control" type="time" value="${NP.esc(ed?.start_time || '')}" /></div>
            <div class="form-group"><label class="form-label">Giờ kết thúc</label><input id="acal-et" class="form-control" type="time" value="${NP.esc(ed?.end_time || '')}" /></div>
            <div class="form-group"><label class="form-label">${sc === 'student' ? 'Phạm vi Khối áp dụng' : 'Mức độ ưu tiên'}</label>
              ${sc === 'student' ? `
                <select id="acal-grade" class="form-control">
                  <option value="">Tất cả 3 khối (1.045 HS)</option>
                  <option value="12" ${ed?.target_grade == 12 ? 'selected' : ''}>Riêng Khối 12</option>
                  <option value="11" ${ed?.target_grade == 11 ? 'selected' : ''}>Riêng Khối 11</option>
                  <option value="10" ${ed?.target_grade == 10 ? 'selected' : ''}>Riêng Khối 10</option>
                </select>` : `
                <select id="acal-prio" class="form-control">
                  <option value="important" ${(ed?.priority || 'important') === 'important' ? 'selected' : ''}>Quan trọng</option>
                  <option value="urgent" ${ed?.priority === 'urgent' ? 'selected' : ''}>Khẩn cấp (Nổi đỏ)</option>
                  <option value="normal" ${ed?.priority === 'normal' ? 'selected' : ''}>Thông thường</option>
                </select>`}
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-group"><label class="form-label">Địa điểm / Phòng họp</label><input id="acal-loc" class="form-control" value="${NP.esc(ed?.location || '')}" placeholder="VD: Hội trường A / Phòng HĐSP" /></div>
            <div class="form-group"><label class="form-label">Nội dung chi tiết (hiện toàn văn khi chạm)</label><input id="acal-desc" class="form-control" value="${NP.esc(ed?.description || '')}" placeholder="Thành phần tham dự, tài liệu cần chuẩn bị..." /></div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-acal-save">${NP.icon('save', 'ico-sm')} ${ed ? 'Cập nhật sự kiện' : (sc === 'teacher' ? 'Lưu & Phát hành tới 54 Giáo viên' : 'Lưu & Phát hành tới 1.045 Học sinh')}</button>

          <!-- Khung Kéo-Thả file .ICS (Google Calendar Export) Inline -->
          <div style="margin-top:12px; padding-top:12px; border-top:1px dashed var(--border);">
            <div class="v65-dz v71-dz-compact" id="acal-ics-dz" tabindex="0" role="button">
              <input id="acal-ics-inp" type="file" accept=".ics,text/calendar" style="display:none;" />
              <div class="v65-dz-title">${NP.icon('upload', 'ico-sm')} Hoặc kéo thả tệp <strong>.ICS</strong> (xuất từ Google Calendar nhà trường) để nạp hàng loạt!</div>
              <div class="v65-dz-sub">Tự động đọc toàn bộ ngày, giờ, tiêu đề, địa điểm và phát hành sạch không bao giờ bị lỗi quyền Google Calendar</div>
            </div>
          </div>
        </div>
      </div>

      <!-- Danh sách sự kiện đã phát hành -->
      <div class="card">
        <div class="card-header">
          <strong>Đã phát hành cho ${sc === 'teacher' ? 'Giáo viên' : 'Học sinh'} (${events.length} sự kiện)</strong>
        </div>
        <div class="card-body" style="padding:10px 12px;">
          ${!events.length ? `<div class="empty-state" style="padding:20px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có sự kiện nào trong mục này.</p></div>` : `
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${events.map((ev) => {
                const c = getEventColor(ev);
                const sd = String(ev.start_date || '').slice(0, 10), edD = String(ev.end_date || sd).slice(0, 10);
                return `<div class="v76-ev-card" style="border-left:4px solid ${c.color};">
                  <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                    <div style="flex:1; min-width:0;">
                      <div style="font-size:13.5px; font-weight:900;">${NP.esc(ev.title)}</div>
                      <div class="v76-ev-meta">
                        <span>${getWeekdayVn(sd)} ${fmtDateVn(sd)}${edD > sd ? ` → ${fmtDateVn(edD)}` : ''}</span>
                        <span>· ${ev.is_all_day || !ev.start_time ? 'Cả ngày' : `${ev.start_time}${ev.end_time ? '–' + ev.end_time : ''}`}</span>
                        ${ev.location ? `<span class="v832-in">· ${NP.icon('mapPin', 'ico-xs')} ${NP.esc(ev.location)}</span>` : ''}
                        ${ev.target_grade ? `<span class="badge badge-teal" style="font-size:10px;">Khối ${ev.target_grade}</span>` : ''}
                      </div>
                      ${ev.description ? `<div class="v76-ev-desc">${NP.esc(ev.description)}</div>` : ''}
                    </div>
                    <div style="display:flex; gap:4px;">
                      <button type="button" class="btn-icon" data-acal-ed="${ev.id}" title="Sửa">${NP.icon('edit', 'ico-sm')}</button>
                      <button type="button" class="btn-icon danger" data-acal-del="${ev.id}" title="Xóa">${NP.icon('trash', 'ico-sm')}</button>
                    </div>
                  </div>
                </div>`;
              }).join('')}
            </div>`}
        </div>
      </div>`;

    container.querySelectorAll('[data-acal-sc]').forEach((b) => { b.onclick = () => { CT.adminScope = b.dataset.acalSc; CT.adminEditObj = null; renderAdminCalendarTab(container); }; });
    const bCan = document.getElementById('btn-acal-cancel-ed');
    if (bCan) bCan.onclick = () => { CT.adminEditObj = null; renderAdminCalendarTab(container); };

    document.getElementById('btn-acal-save').onclick = async () => {
      const title = document.getElementById('acal-title').value.trim();
      const sd = document.getElementById('acal-sd').value;
      if (!title || !sd) return NP.toast('Vui lòng nhập Tiêu đề và Ngày bắt đầu.', 'warn');
      const st = document.getElementById('acal-st').value;
      try {
        const r = await NP.rpc('rpc_calendar_save_event', {
          p_token: NP.state.session.token,
          p_payload: {
            id: CT.adminEditObj?.id || null,
            scope: sc, title, start_date: sd,
            end_date: document.getElementById('acal-ed').value || sd,
            start_time: st, end_time: document.getElementById('acal-et').value,
            is_all_day: !st,
            category: document.getElementById('acal-cat').value,
            priority: document.getElementById('acal-prio')?.value || 'important',
            target_grade: document.getElementById('acal-grade')?.value || '',
            location: document.getElementById('acal-loc').value.trim(),
            description: document.getElementById('acal-desc').value.trim()
          }
        });
        CT.adminEditObj = null;
        NP.toast(r.message || 'Đã lưu sự kiện!', 'success');
        renderAdminCalendarTab(container);
      } catch (err) { NP.toast(err.message, 'error'); }
    };

    container.querySelectorAll('[data-acal-ed]').forEach((b) => {
      b.onclick = () => { CT.adminEditObj = events.find((x) => x.id === b.dataset.acalEd) || null; renderAdminCalendarTab(container); };
    });
    container.querySelectorAll('[data-acal-del]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Xóa sự kiện này khỏi lịch Nhà trường?')) return;
        try {
          await NP.rpc('rpc_calendar_delete_event', { p_token: NP.state.session.token, p_event_id: b.dataset.acalDel });
          NP.toast('Đã xóa sự kiện.', 'success');
          renderAdminCalendarTab(container);
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });

    // Bind .ICS Dropzone
    const dz = document.getElementById('acal-ics-dz'), inp = document.getElementById('acal-ics-inp');
    const handleIcs = async (f) => {
      if (!f) return;
      try {
        const parsed = parseIcsText(await f.text());
        if (!parsed.length) return NP.toast('Không tìm thấy sự kiện VEVENT nào trong tệp .ics này.', 'warn');
        if (!confirm(`Đã đọc ${parsed.length} sự kiện từ "${f.name}". Nhập vào Lịch ${sc === 'teacher' ? 'Giáo viên' : 'Học sinh'} ngay?`)) return;
        const r = await NP.rpc('rpc_calendar_import_ics_batch', {
          p_token: NP.state.session.token, p_scope: sc, p_events: parsed
        }, 20000);
        NP.toast(r.message || `Đã nhập ${r.imported_count} sự kiện!`, 'success');
        renderAdminCalendarTab(container);
      } catch (err) { NP.toast(err.message, 'error'); }
    };
    dz.onclick = () => inp.click();
    inp.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleIcs(f); };
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); }));
    dz.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) handleIcs(f); });
  }

  // ===================================================================
  // 4. DANH MỤC DÒNG THỜI GIAN / LỊCH SỬ MỌI CẬP NHẬT (AUDIT TRAIL)
  // ===================================================================
  async function renderAuditTimelineView(container) {
    if (!container) return;
    const isStu = NP.state?.session?.role === 'student';
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Dòng thời gian &amp; Lịch sử cập nhật...</p></div></div>`;
    let data = { events: [], counts_by_type: {} };
    try {
      data = await NP.rpc('rpc_get_audit_timeline', {
        p_token: NP.state.session.token,
        p_event_type: CT.tlTypeFilter || 'all',
        p_limit: 150
      }, 12000);
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt SQL V7.6 Dòng thời gian') : { title: 'Chưa tải được Dòng thời gian', detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:26px;"><h3>${NP.esc(ce.title)}</h3><p style="margin:6px auto 12px; max-width:450px;">${NP.esc(ce.detail)}</p><button type="button" class="btn btn-soft btn-sm" id="btn-tl-rt">Thử lại</button></div></div>`;
      const b = document.getElementById('btn-tl-rt'); if (b) b.onclick = () => renderAuditTimelineView(container);
      return;
    }

    const q = normVi(CT.tlSearch);
    const events = (data.events || []).filter((e) => !q || normVi(`${e.title} ${e.summary} ${e.actor_name}`).includes(q));
    const counts = data.counts_by_type || {};
    const totalAll = Object.values(counts).reduce((a, b) => a + Number(b || 0), 0);

    const filterOpts = isStu
      ? [
          { k: 'all', l: `Tất cả (${totalAll})` },
          { k: 'timetable', l: 'Thời khóa biểu' },
          { k: 'timetable_override', l: 'Đổi tiết / Dạy thay' },
          { k: 'exam_schedule', l: 'Lịch kiểm tra' },
          { k: 'calendar_student', l: 'Lịch hoạt động' },
          { k: 'conduct', l: 'Thi đua Đoàn' },
          { k: 'youth_contest', l: 'Cuộc thi Đoàn' }
        ]
      : [
          { k: 'all', l: `Tất cả (${totalAll})` },
          { k: 'timetable', l: 'Thời khóa biểu' },
          { k: 'timetable_override', l: 'Đổi tiết / Dạy thay' },
          { k: 'pccm', l: 'Phân công CM' },
          { k: 'exam_schedule', l: 'Lịch thi' },
          { k: 'proctor', l: 'Coi thi' },
          { k: 'calendar_teacher', l: 'Lịch công tác GV' },
          { k: 'calendar_student', l: 'Lịch HS' },
          { k: 'conduct', l: 'Thi đua Đoàn' },
          { k: 'youth_contest', l: 'Cuộc thi Đoàn' },
          { k: 'grades', l: 'Bảng điểm' }
        ];

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Dòng Thời Gian &amp; Lịch Sử Cập Nhật</h1>
          <p class="page-sub">${isStu
            ? 'Lưu giữ đầy đủ lịch sử các đợt phát hành Thời khóa biểu, Lịch kiểm tra, Hoạt động và Thi đua Chi đoàn để em dễ dàng tra cứu lại.'
            : 'Nhật ký kiểm toán minh bạch mọi đợt cập nhật TKB, PCCM, Lịch thi, Coi thi, Lịch công tác &amp; Bảng điểm — căn cứ phục vụ báo cáo và kiểm tra.'}</p>
        </div>
        <div class="toolbar-right" style="gap:6px; flex-wrap:wrap;">
          ${!isStu ? `<button type="button" class="btn btn-primary btn-sm" id="btn-tl-xls">${NP.icon('download', 'ico-sm')} Xuất Excel Lịch sử</button>` : ''}
          <button type="button" class="btn btn-outline btn-sm" id="btn-tl-ref">${NP.icon('refresh', 'ico-sm')}</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:12px;">
        <div class="card-body" style="padding:10px 12px;">
          <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:8px;">
            ${filterOpts.map((f) => `<button type="button" class="v75-spot-chip ${CT.tlTypeFilter === f.k ? 'v76-chip-on' : ''}" data-tl-flt="${f.k}">${NP.esc(f.l)}</button>`).join('')}
          </div>
          <input id="v76-tl-q" class="form-control" style="height:34px; font-size:12.8px;" placeholder="Tìm nhanh theo nội dung, đợt cập nhật, người thực hiện..." value="${NP.esc(CT.tlSearch)}" />
        </div>
      </div>

      <div class="card">
        <div class="card-body" style="padding:14px 14px 14px 18px;">
          ${!events.length ? `<div class="empty-state" style="padding:26px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có bản ghi lịch sử nào khớp bộ lọc.</p></div>` : `
            <div class="v76-tl-rail">
              ${events.map((ev) => {
                const m = TL_TYPE_META[ev.event_type] || TL_TYPE_META.system;
                const snap = ev.snapshot_json && typeof ev.snapshot_json === 'object' ? ev.snapshot_json : {};
                const snapKeys = Object.keys(snap).filter((k) => snap[k] !== null && snap[k] !== '' && snap[k] !== undefined);
                const isOpen = CT.tlExpandedId === ev.id;
                return `
                  <div class="v76-tl-item">
                    <div class="v76-tl-dot" style="background:${m.color};"></div>
                    <div class="v76-tl-card">
                      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
                        <span class="badge ${m.badge}" style="font-size:10.2px;">${NP.icon(m.icon, 'ico-sm')} ${NP.esc(m.label)}</span>
                        <span style="font-size:11.2px; font-weight:700; color:var(--text-muted);">${NP.fmtDateTime(ev.created_at)}</span>
                      </div>
                      <div style="font-size:14px; font-weight:900; color:var(--text-main); line-height:1.35;">${NP.esc(ev.title)}</div>
                      ${ev.summary ? `<div style="font-size:12.5px; color:var(--text-sub); margin-top:3px; line-height:1.45;">${NP.esc(ev.summary)}</div>` : ''}
                      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:6px; flex-wrap:wrap;">
                        <span style="font-size:11.2px; color:var(--text-muted);">Thực hiện: <strong>${NP.esc(ev.actor_name || 'Hệ thống')}</strong></span>
                        ${snapKeys.length ? `<button type="button" class="btn btn-soft btn-sm" data-tl-snap="${ev.id}" style="font-size:11px; padding:2px 8px;">${isOpen ? 'Thu gọn chi tiết ▲' : 'Xem thông số chi tiết ▼'}</button>` : ''}
                      </div>
                      ${isOpen && snapKeys.length ? `
                        <div class="v76-tl-snap">
                          ${snapKeys.map((k) => `<div><span class="code-mono" style="color:var(--text-muted);">${NP.esc(k)}:</span> <strong>${NP.esc(typeof snap[k] === 'object' ? JSON.stringify(snap[k]) : String(snap[k]))}</strong></div>`).join('')}
                        </div>` : ''}
                    </div>
                  </div>`;
              }).join('')}
            </div>`}
        </div>
      </div>`;

    document.getElementById('btn-tl-ref').onclick = () => renderAuditTimelineView(container);
    const bXls = document.getElementById('btn-tl-xls');
    if (bXls) bXls.onclick = () => {
      if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
      const wb = window.XLSX.utils.book_new();
      const rows = events.map((e, i) => ({
        'STT': i + 1,
        'Thời gian': NP.fmtDateTime(e.created_at),
        'Phân loại': (TL_TYPE_META[e.event_type] || TL_TYPE_META.system).label,
        'Tiêu đề sự kiện': e.title,
        'Nội dung tóm tắt': e.summary || '',
        'Người thực hiện': e.actor_name || 'Hệ thống'
      }));
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(rows.length ? rows : [{ 'Ghi chú': 'Trống' }]), 'DongThoiGian_LichSu');
      window.XLSX.writeFile(wb, `DongThoiGian_CapNhat_CVAA_${getTodayIso().replace(/-/g, '')}.xlsx`);
      NP.toast('Đã xuất báo cáo Excel Dòng thời gian kiểm tra!', 'success');
    };
    container.querySelectorAll('[data-tl-flt]').forEach((b) => { b.onclick = () => { CT.tlTypeFilter = b.dataset.tlFlt; renderAuditTimelineView(container); }; });
    const qInp = document.getElementById('v76-tl-q');
    if (qInp) qInp.oninput = () => { CT.tlSearch = qInp.value; renderAuditTimelineView(container); };
    container.querySelectorAll('[data-tl-snap]').forEach((b) => {
      b.onclick = () => { CT.tlExpandedId = (CT.tlExpandedId === b.dataset.tlSnap) ? '' : b.dataset.tlSnap; renderAuditTimelineView(container); };
    });
  }

  NP.CalendarTimeline = {
    version: 'V7.8',
    state: CT,
    renderUserCalendarHub,
    renderAdminCalendarTab,
    renderAuditTimelineView,
    logAudit,
    parseIcsText,
    exportEventsToIcs,
    clearCache: () => { CT.cachedEvents = []; CT.showPersonalForm = false; CT.editEventObj = null; }
  };
})();
