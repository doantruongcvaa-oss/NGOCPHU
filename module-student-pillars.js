// =====================================================================
// NGỌC PHÚ PHYSICS — V7.8 Pro: module-student-pillars.js
// 1. Cổng Học sinh 2 Trụ cột chính: HỌC TẬP & PHONG TRÀO
// 2. Bảng điểm Tổng hợp HK1 / HK2 / Cả năm (Xếp loại Học tập & Rèn luyện TT22)
// 3. Trung tâm Kỳ kiểm tra: Nhiều phòng thi theo từng môn + SBD + Sơ đồ SVG + Online
// 4. Trung tâm Cuộc thi Trực tuyến (TW Đoàn / Tỉnh Đoàn / Trường):
//    - HS vào thi & nộp minh chứng Google Drive
//    - Phó Bí thư Đoàn / Admin & GVCN xem thống kê 25 Chi đoàn (Khen thưởng / Phê bình)
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const SP = {
    activePillar: 'study', // 'study' (Học tập) | 'movement' (Phong trào)
    stuContestsData: null,
    stuExamRooms: [],
    stuTermSummaries: [],
    selectedTermIdx: 0,
    examCenterSub: 'rooms', // 'rooms' | 'online' | 'schedule' | 'map'
    // Teacher / Phó Bí thư Đoàn Contests Console state
    tcActiveContestId: null,
    tcShowForm: false,
    tcEditObj: null,
    tcClassFilter: 'all',
    tcStatusFilter: 'missing', // 'all' | 'missing' | 'submitted'
    tcSearch: '',
    tcSort: 'desc' // 'desc' (Khen thưởng trước) | 'asc' (Phê bình / Nhắc trước)
  };

  function normVi(s) {
    return (NP.removeAccents ? NP.removeAccents(String(s || '')) : String(s || ''))
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function toTitleCase(s) {
    if (NP.ExamOps?.toTitleCaseVi) return NP.ExamOps.toTitleCaseVi(s);
    return String(s || '').trim();
  }
  function fmtDateVn(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
  }
  function fmtVn(n) {
    return (n === null || n === undefined || isNaN(Number(n))) ? '—' : String(Math.round(Number(n) * 10) / 10).replace('.', ',');
  }
  function getTodayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function compressImageToJpeg(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const im = new Image();
        im.onload = () => {
          const sc = Math.min(1, 1400 / Math.max(im.width, im.height));
          const c = document.createElement('canvas');
          c.width = Math.max(120, Math.round(im.width * sc));
          c.height = Math.max(120, Math.round(im.height * sc));
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(im, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.82));
        };
        im.onerror = () => reject(new Error('Không đọc được ảnh minh chứng.'));
        im.src = fr.result;
      };
      fr.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
      fr.readAsDataURL(file);
    });
  }

  async function preloadStudentPillarData() {
    if (NP.state?.session?.role !== 'student') return;
    await Promise.all([
      NP.rpc('rpc_student_get_youth_contests', { p_token: NP.state.session.token }, 10000)
        .then((r) => { if (r && r.ok) SP.stuContestsData = r; }).catch(() => {}),
      NP.rpc('rpc_student_get_my_exam_rooms', { p_token: NP.state.session.token }, 10000)
        .then((r) => { if (r && r.ok) SP.stuExamRooms = r.rooms || []; }).catch(() => {}),
      NP.rpc('rpc_student_get_vnedu_term_summaries', { p_token: NP.state.session.token }, 10000)
        .then((r) => { if (r && r.ok) SP.stuTermSummaries = r.summaries || []; }).catch(() => {})
    ]);
  }

  // ===================================================================
  // 1. GIAO DIỆN 2 TRỤ CỘT CHÍNH TRÊN TRANG CHỦ HỌC SINH: HỌC TẬP & PHONG TRÀO
  // ===================================================================
  function buildStudentDualPillarHtml() {
    const p = SP.activePillar || 'study';
    const openExams = (NP.state?.studentExams || []).filter((e) => e.time_state === 'open').length;
    const subjCnt = NP.Modules?.studentHub?.getSubjectCardsData ? NP.Modules.studentHub.getSubjectCardsData().length : 0;
    const contests = SP.stuContestsData?.contests || [];
    const subs = SP.stuContestsData?.my_submissions || [];
    const todayIso = getTodayIso();
    const openContests = contests.filter((c) => String(c.end_date || '').slice(0, 10) >= todayIso);
    const todoContests = openContests.filter((c) => !subs.some((s) => s.contest_id === c.id)).length;

    return `
      <div class="v78-pillars-grid">
        <button type="button" class="v78-pillar-card is-study ${p === 'study' ? 'active' : ''}" data-sp-pillar="study">
          <div class="v78-p-ico">${NP.icon('chart', 'ico-lg')}</div>
          <div class="v78-p-txt">
            <strong>HỌC TẬP</strong>
            <span>${subjCnt} môn học · Bảng điểm · Kỳ kiểm tra · TKB</span>
          </div>
          ${openExams ? `<span class="v78-p-badge">${openExams} đề mở</span>` : `<span class="v78-p-arr">›</span>`}
        </button>

        <button type="button" class="v78-pillar-card is-move ${p === 'movement' ? 'active' : ''}" data-sp-pillar="movement">
          <div class="v78-p-ico">${NP.icon('award', 'ico-lg')}</div>
          <div class="v78-p-txt">
            <strong>PHONG TRÀO</strong>
            <span>Thi đua Chi đoàn · Cuộc thi trực tuyến · Kế hoạch</span>
          </div>
          ${todoContests ? `<span class="v78-p-badge is-warm">${todoContests} cuộc thi mới</span>` : `<span class="v78-p-arr">›</span>`}
        </button>
      </div>

      ${p === 'study' ? `
        <div class="v78-quick-tiles">
          <button type="button" class="v78-qtile" data-sp-jump="stu_transcript">
            <span class="v78-qt-ico teal">${NP.icon('sheet', 'ico-sm')}</span>
            <div><strong>Bảng điểm Tổng hợp</strong><span>HK1 · HK2 · Cả năm · XLHT/RL</span></div>
          </button>
          <button type="button" class="v78-qtile" data-sp-jump="stu_exam_center">
            <span class="v78-qt-ico warm">${NP.icon('flag', 'ico-sm')}</span>
            <div><strong>Trung tâm Kỳ kiểm tra</strong><span>SBD · Phòng thi đa môn · Sơ đồ</span></div>
          </button>
          <button type="button" class="v78-qtile" data-sp-jump="exams">
            <span class="v78-qt-ico indigo">${NP.icon('fileText', 'ico-sm')}</span>
            <div><strong>Kiểm tra Trực tuyến</strong><span>${openExams ? `${openExams} đề đang mở — vào thi ngay` : 'Xem đề sắp mở &amp; đã làm'}</span></div>
          </button>
          <button type="button" class="v78-qtile" data-sp-jump="timetable">
            <span class="v78-qt-ico green">${NP.icon('calendar', 'ico-sm')}</span>
            <div><strong>Thời khóa biểu &amp; Lịch học</strong><span>Xem Offline · Cảnh báo đổi tiết</span></div>
          </button>
        </div>` : `
        <div class="v78-move-panel">
          <div class="v78-quick-tiles">
            <button type="button" class="v78-qtile" data-sp-jump="stu_contests">
              <span class="v78-qt-ico warm">${NP.icon('flag', 'ico-sm')}</span>
              <div><strong>Cuộc thi Trực tuyến</strong><span>TW Đoàn / Trường · ${openContests.length} đang mở</span></div>
            </button>
            <button type="button" class="v78-qtile" data-sp-jump="conduct">
              <span class="v78-qt-ico teal">${NP.icon('award', 'ico-sm')}</span>
              <div><strong>Thi đua &amp; Rèn luyện</strong><span>Hạng Chi đoàn · Cộng/Trừ · Khiếu nại</span></div>
            </button>
            <button type="button" class="v78-qtile" data-sp-jump="stu_calendar">
              <span class="v78-qt-ico indigo">${NP.icon('clock', 'ico-sm')}</span>
              <div><strong>Kế hoạch &amp; Lịch hoạt động</strong><span>Lịch Nhà trường &amp; Lịch cá nhân</span></div>
            </button>
            <button type="button" class="v78-qtile" data-sp-jump="stu_timeline">
              <span class="v78-qt-ico green">${NP.icon('fileText', 'ico-sm')}</span>
              <div><strong>Thông báo &amp; Dòng thời gian</strong><span>Lịch sử các đợt phát động mới nhất</span></div>
            </button>
          </div>
          <div id="v78-home-contests-preview" style="margin-top:10px;"></div>
        </div>`}`;
  }

  function bindStudentDualPillarHome(root) {
    if (!root) return;
    root.querySelectorAll('[data-sp-pillar]').forEach((b) => {
      b.onclick = () => {
        SP.activePillar = b.dataset.spPillar;
        NP.renderStudentShell?.();
      };
    });
    root.querySelectorAll('[data-sp-jump]').forEach((b) => {
      b.onclick = () => {
        NP.state.studentPortalTab = b.dataset.spJump;
        if (window.NP_V35?.scrollToTopInstant) window.NP_V35.scrollToTopInstant();
        NP.renderStudentShell?.();
      };
    });
    if (SP.activePillar === 'movement') {
      const slot = document.getElementById('v78-home-contests-preview');
      if (slot) renderStudentContestsHub(slot, true);
    }
  }

  // ===================================================================
  // 2. BẢNG ĐIỂM TỔNG HỢP TOÀN MÔN HỌC SINH (HK1 · HK2 · CẢ NĂM · XLHT & XLRL)
  // ===================================================================
  async function renderStudentTranscriptSummary(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Bảng điểm Tổng hợp các môn học...</p></div></div>`;
    let summaries = [], subGrades = [];
    try {
      const [r1, r2] = await Promise.all([
        NP.rpc('rpc_student_get_vnedu_term_summaries', { p_token: NP.state.session.token }, 10000).catch(() => ({ summaries: [] })),
        NP.rpc('rpc_student_get_vnedu_grades', { p_token: NP.state.session.token }, 10000).catch(() => ({ grades: [] }))
      ]);
      summaries = r1?.summaries || [];
      subGrades = r2?.grades || [];
      SP.stuTermSummaries = summaries;
    } catch (e) {}

    // Nếu chưa có file Tổng kết đa môn, tự tổng hợp tạm từ các môn lẻ đã nạp trong vnedu_subject_grades!
    if (!summaries.length && subGrades.length) {
      const byTerm = new Map();
      subGrades.forEach((g) => {
        const k = `${g.school_year || '2026 - 2027'}|${g.semester || 'HKI'}`;
        if (!byTerm.has(k)) byTerm.set(k, { school_year: g.school_year || '2026 - 2027', semester: g.semester || 'HKI', class_code: g.class_code, subjects_json: {}, academic_rank: '', conduct_rank: '' });
        const t = byTerm.get(k);
        t.subjects_json[g.subject_name] = g.grade_mode === 'comment' ? (g.avg_text || g.tt22_level || 'Đ') : (g.avg_score != null ? g.avg_score : '—');
      });
      summaries = [...byTerm.values()];
    }

    if (!summaries.length) {
      container.innerHTML = `
        <div class="page-header" style="margin-bottom:10px;">
          <div><h1 class="page-title">Bảng điểm Tổng hợp các Môn học</h1><p class="page-sub">Tổng hợp kết quả Học kì I · Học kì II · Cả năm theo Thông tư 22/2021/TT-BGDĐT.</p></div>
        </div>
        <div class="card"><div class="empty-state" style="padding:30px 14px;">
          <div class="empty-ico">${NP.icon('sheet', 'ico-lg')}</div>
          <h3>Nhà trường chưa phát hành Bảng điểm Tổng kết vnEdu</h3>
          <p style="max-width:430px; margin:6px auto 12px;">Khi GVCN / Nhà trường nạp Bảng tổng kết Học kì I, Học kì II hoặc Cả năm từ vnEdu, bảng điểm đầy đủ 12 môn, xếp loại Học tập, Rèn luyện &amp; Danh hiệu của em sẽ hiển thị tại đây.</p>
          <button type="button" class="btn btn-primary btn-sm" id="btn-tr-go-prog">Xem điểm các bài kiểm tra &amp; OMR ›</button>
        </div></div>`;
      const b = document.getElementById('btn-tr-go-prog');
      if (b) b.onclick = () => { NP.state.studentPortalTab = 'progress'; NP.renderStudentShell?.(); };
      return;
    }

    if (SP.selectedTermIdx >= summaries.length) SP.selectedTermIdx = 0;
    const cur = summaries[SP.selectedTermIdx];
    const subEntries = Object.entries(cur.subjects_json || {});
    const numericSubs = subEntries.map(([name, val]) => ({ name, num: parseFloat(String(val).replace(',', '.')) })).filter((x) => !isNaN(x.num));
    const overallAvg = numericSubs.length ? (numericSubs.reduce((a, b) => a + b.num, 0) / numericSubs.length) : null;

    // Vẽ biểu đồ cột SVG so sánh điểm các môn của học sinh!
    let chartSvg = '';
    if (numericSubs.length) {
      const W = 560, H = 190, pL = 30, pR = 14, pT = 22, pB = 46;
      const plotW = W - pL - pR, plotH = H - pT - pB, baseY = pT + plotH;
      const step = plotW / numericSubs.length, bw = Math.min(36, step * 0.56);
      const bars = numericSubs.map((s, i) => {
        const cx = pL + step * i + step / 2, h = (Math.max(0, Math.min(10, s.num)) / 10) * plotH, y = baseY - h;
        const col = s.num >= 8 ? '#10B981' : (s.num >= 6.5 ? '#07A4B5' : (s.num >= 5 ? '#F59E0B' : '#EF4444'));
        const shortName = s.name.replace('Giáo dục ', 'GD ').replace('Công nghệ ', 'CN ').slice(0, 8);
        return `<rect x="${(cx - bw / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="5" fill="${col}"/>` +
          `<text x="${cx.toFixed(1)}" y="${Math.max(13, y - 5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="900" fill="#0F4C5C">${fmtVn(s.num)}</text>` +
          `<text x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="9" font-weight="700" fill="#475569">${NP.esc(shortName)}</text>`;
      }).join('');
      chartSvg = `<div class="card" style="margin-bottom:12px;">
        <div class="card-header"><strong>Biểu đồ So sánh Điểm các Môn (${NP.esc(cur.semester)})</strong>${overallAvg !== null ? `<span class="badge badge-teal">TB chung: ${fmtVn(overallAvg)}</span>` : ''}</div>
        <div class="card-body" style="padding:10px 12px;"><svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">${bars}</svg></div>
      </div>`;
    }

    const semLabel = (s) => s === 'CA_NAM' ? 'Cả năm học' : (s === 'HKII' ? 'Học kì II' : 'Học kì I');

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Bảng điểm Tổng hợp · ${NP.esc(semLabel(cur.semester))} (${NP.esc(cur.school_year)})</h1>
          <p class="page-sub">Kết quả giáo dục toàn diện các môn học, xếp loại Học tập &amp; Rèn luyện chuẩn Thông tư 22.</p>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" id="btn-tr-pdf">${NP.icon('printer', 'ico-sm')} In / PDF</button>
          <button type="button" class="btn btn-soft btn-sm" id="btn-tr-back-home">‹ Về Trang chủ</button>
        </div>
      </div>

      ${summaries.length > 1 ? `
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;">
          ${summaries.map((s, idx) => `<button type="button" class="v75-spot-chip ${SP.selectedTermIdx === idx ? 'v76-chip-on' : ''}" data-tr-idx="${idx}">${NP.esc(semLabel(s.semester))} (${NP.esc(s.school_year)})</button>`).join('')}
        </div>` : ''}

      <div class="v66-kpi-row" style="margin-bottom:12px;">
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('award', 'ico-sm')}</span><strong class="v66-kpi-num" style="font-size:16px;">${NP.esc(cur.academic_rank || (overallAvg !== null ? fmtVn(overallAvg) : '—'))}</strong></div>
          <div class="v66-kpi-lbl">Kết quả Học tập</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('check', 'ico-sm')}</span><strong class="v66-kpi-num" style="font-size:16px;">${NP.esc(cur.conduct_rank || '—')}</strong></div>
          <div class="v66-kpi-lbl">Kết quả Rèn luyện</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('calendar', 'ico-sm')}</span><strong class="v66-kpi-num" style="font-size:15px;">${cur.absences_total || 0} buổi</strong></div>
          <div class="v66-kpi-lbl">Nghỉ (P: ${cur.absences_excused || 0} · K: ${cur.absences_unexcused || 0})</div>
        </div>
      </div>

      ${(cur.award_title || cur.note) ? `
        <div class="info-banner success" style="margin-bottom:12px;">
          ${NP.icon('award', 'ico-sm')}
          <div>${cur.award_title ? `<strong>Danh hiệu đạt được: ${NP.esc(cur.award_title)}</strong>` : ''}${cur.note ? `<div>${NP.esc(cur.note)}</div>` : ''}</div>
        </div>` : ''}

      ${chartSvg}

      <div class="card">
        <div class="card-header"><strong>Chi tiết điểm ${subEntries.length} môn học</strong><span class="badge badge-teal">Lớp ${NP.esc(cur.class_code || '')}</span></div>
        <div class="card-body" style="padding:8px;">
          <div class="table-wrap"><table class="data-table">
            <thead><tr><th>Môn học</th><th style="text-align:center;">Điểm TB / Nhận xét</th><th style="text-align:center;">Mức đạt TT22</th></tr></thead>
            <tbody>
              ${subEntries.map(([name, rawVal]) => {
                const num = parseFloat(String(rawVal).replace(',', '.'));
                const isNum = !isNaN(num);
                const lvl = isNum ? (num >= 8 ? 'Tốt' : (num >= 6.5 ? 'Khá' : (num >= 5 ? 'Đạt' : 'Chưa đạt'))) : (/^c/i.test(String(rawVal)) ? 'Chưa đạt' : 'Đạt');
                const cls = lvl === 'Tốt' ? 'badge-success' : (lvl === 'Khá' ? 'badge-teal' : (lvl === 'Đạt' ? 'badge-warm' : 'badge-danger'));
                return `<tr>
                  <td><strong>${NP.esc(name)}</strong></td>
                  <td style="text-align:center; font-weight:900; font-size:14px; color:var(--primary-hover);">${isNum ? fmtVn(num) : NP.esc(rawVal)}</td>
                  <td style="text-align:center;"><span class="badge ${cls}">${lvl}</span></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table></div>
        </div>
      </div>`;

    document.getElementById('btn-tr-back-home').onclick = () => { NP.state.studentPortalTab = 'home'; NP.renderStudentShell?.(); };
    const bTrPdf = document.getElementById('btn-tr-pdf');
    if (bTrPdf) bTrPdf.onclick = () => NP.UniversalExporter?.exportPdfA4({
      filename: `BangDiemTongHop_${cur.class_code || 'HS'}_${cur.semester}`,
      title: `PHIẾU BÁO KẾT QUẢ HỌC TẬP · ${semLabel(cur.semester).toUpperCase()}`,
      subtitle: `Năm học ${cur.school_year} · Lớp ${cur.class_code || ''}`,
      bodyHtml: `<p><strong>Học sinh:</strong> ${NP.esc(NP.state?.session?.user?.full_name || '')} &nbsp;|&nbsp; <strong>Kết quả Học tập:</strong> ${NP.esc(cur.academic_rank || '—')} &nbsp;|&nbsp; <strong>Kết quả Rèn luyện:</strong> ${NP.esc(cur.conduct_rank || '—')}</p>
        <table><thead><tr><th>Môn học</th><th>Điểm TB / Nhận xét</th></tr></thead><tbody>
        ${subEntries.map(([n, v]) => `<tr><td>${NP.esc(n)}</td><td style="text-align:center;"><b>${NP.esc(String(v))}</b></td></tr>`).join('')}
        </tbody></table>`
    });
    container.querySelectorAll('[data-tr-idx]').forEach((b) => {
      b.onclick = () => { SP.selectedTermIdx = Number(b.dataset.trIdx); renderStudentTranscriptSummary(container); };
    });
  }

  // ===================================================================
  // 3. TRUNG TÂM KỲ KIỂM TRA HỌC SINH (NHIỀU PHÒNG THI THEO MÔN + ONLINE + LỊCH + SƠ ĐỒ)
  // ===================================================================
  async function renderStudentExamCenter(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Trung tâm Kỳ kiểm tra &amp; Phòng thi đa môn...</p></div></div>`;
    const [rmRes] = await Promise.all([
      NP.rpc('rpc_student_get_my_exam_rooms', { p_token: NP.state.session.token }, 10000).catch(() => ({ rooms: [] })),
      NP.ExamOps?.loadHub ? NP.ExamOps.loadHub(true).catch(() => null) : Promise.resolve()
    ]);

    const rooms = rmRes?.rooms || [];
    SP.stuExamRooms = rooms;
    const u = NP.state?.session?.user || {};
    const cls = u.class_code || rmRes?.class_code || '';
    const grade = /^12/.test(cls) ? 12 : (/^11/.test(cls) ? 11 : (/^10/.test(cls) ? 10 : 12));
    const sbd = u.exam_sbd || rmRes?.exam_sbd || '';
    const schedules = (NP.ExamOps?.state?.data?.schedules || []).filter((x) => Number(x.grade) === grade);
    const onlineExams = NP.state?.studentExams || [];
    const sub = SP.examCenterSub || 'rooms';

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Trung tâm Kỳ kiểm tra · Khối ${grade}</h1>
          <p class="page-sub">Số báo danh: <strong class="code-mono" style="color:var(--primary-hover); font-size:14px;">${NP.esc(sbd || 'Chưa cấp SBD')}</strong> · Phòng thi riêng từng môn, đề trực tuyến &amp; sơ đồ chỉ đường.</p>
        </div>
        <button type="button" class="btn btn-soft btn-sm" id="btn-ec-prog">Điểm &amp; Biểu đồ ›</button>
      </div>

      <div class="v67-sw-tabs v68-cols-4" style="margin-bottom:12px;">
        <button type="button" class="v67-sw-tab ${sub === 'rooms' ? 'active' : ''}" data-ec-sub="rooms">Phòng thi (${rooms.length})</button>
        <button type="button" class="v67-sw-tab ${sub === 'online' ? 'active' : ''}" data-ec-sub="online">Thi Online (${onlineExams.length})</button>
        <button type="button" class="v67-sw-tab ${sub === 'schedule' ? 'active' : ''}" data-ec-sub="schedule">Lịch thi (${schedules.length})</button>
        <button type="button" class="v67-sw-tab ${sub === 'map' ? 'active' : ''}" data-ec-sub="map">Sơ đồ phòng</button>
      </div>

      <div id="v78-ec-body"></div>`;

    document.getElementById('btn-ec-prog').onclick = () => { NP.state.studentPortalTab = 'progress'; NP.renderStudentShell?.(); };
    container.querySelectorAll('[data-ec-sub]').forEach((b) => {
      b.onclick = () => { SP.examCenterSub = b.dataset.ecSub; renderStudentExamCenter(container); };
    });

    const body = document.getElementById('v78-ec-body');
    if (sub === 'rooms') {
      body.innerHTML = `
        <div class="card">
          <div class="card-header">
            <strong>Phòng kiểm tra của em theo từng môn (Hỗ trợ nhiều phòng khác nhau)</strong>
            <span class="badge badge-teal code-mono">SBD: ${NP.esc(sbd || '—')}</span>
          </div>
          <div class="card-body" style="padding:10px 12px;">
            ${!rooms.length ? `
              <div class="empty-state" style="padding:22px;">
                <p style="font-size:13px; color:var(--text-muted);">Nhà trường chưa nạp danh sách phân phòng riêng theo môn cho kỳ này. Em xem vị trí các phòng Khối ${grade} trực tiếp trong tab <strong>Sơ đồ phòng</strong> nhé!</p>
                <button type="button" class="btn btn-primary btn-sm" id="btn-ec-open-map" style="margin-top:8px;">Mở Sơ đồ phòng thi ›</button>
              </div>` : `
              <div style="display:flex; flex-direction:column; gap:8px;">
                ${rooms.map((r) => `
                  <div class="v78-room-row">
                    <div style="flex:1; min-width:170px;">
                      <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                        <span class="badge badge-warm" style="font-size:12.5px; font-weight:900;">Phòng ${NP.esc(r.room_code)}</span>
                        <strong style="font-size:14px;">${NP.esc(r.subject_name)}</strong>
                        ${r.seat_no ? `<span class="badge badge-gray">Ghế số ${NP.esc(r.seat_no)}</span>` : ''}
                      </div>
                      <div style="font-size:12px; color:var(--text-sub); margin-top:3px;">
                        Buổi <strong>${NP.esc(r.session_part)}</strong>${r.exam_date ? ` · Ngày <strong>${fmtDateVn(r.exam_date)}</strong>` : ''}${r.note ? ` · ${NP.esc(r.note)}` : ''}
                      </div>
                    </div>
                    <button type="button" class="btn btn-soft btn-sm" data-ec-map-rm="${grade}:${NP.esc(r.room_code)}" data-ec-map-ses="${r.session_part === 'Chiều' ? 'afternoon' : 'morning'}">Xem sơ đồ ›</button>
                  </div>`).join('')}
              </div>`}
          </div>
        </div>`;
      const bOm = document.getElementById('btn-ec-open-map');
      if (bOm) bOm.onclick = () => { SP.examCenterSub = 'map'; renderStudentExamCenter(container); };
      body.querySelectorAll('[data-ec-map-rm]').forEach((b) => {
        b.onclick = () => {
          if (NP.ExamOps?.state) {
            NP.ExamOps.state.mapMode = b.dataset.ecMapSes || (grade === 10 ? 'afternoon' : 'morning');
            NP.ExamOps.state.mapSelectedKey = b.dataset.ecMapRm || '';
          }
          SP.examCenterSub = 'map';
          renderStudentExamCenter(container);
        };
      });
    } else if (sub === 'online') {
      body.innerHTML = `
        <div class="card">
          <div class="card-header"><strong>Bài kiểm tra Trực tuyến (${onlineExams.length} đề — nhấp vào để vào phòng thi)</strong></div>
          <div class="card-body" style="padding:10px 12px;">
            ${!onlineExams.length ? `<div class="empty-state" style="padding:22px;"><p style="font-size:13px; color:var(--text-muted);">Hiện chưa có đề kiểm tra trực tuyến nào được giao cho lớp em.</p></div>` : `
              <div style="display:flex; flex-direction:column; gap:8px;">
                ${onlineExams.map((ex) => {
                  const att = ex.latest_attempt;
                  const isOpen = ex.time_state === 'open';
                  return `<div class="v78-room-row" data-ec-enter-exam="${NP.esc(ex.short_code || ex.id)}" style="cursor:pointer;">
                    <div style="flex:1; min-width:180px;">
                      <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                        <span class="badge ${isOpen ? 'badge-success' : (ex.time_state === 'upcoming' ? 'badge-warm' : 'badge-gray')}">${isOpen ? 'Đang mở' : (ex.time_state === 'upcoming' ? 'Sắp mở' : 'Đã đóng')}</span>
                        <span class="badge badge-teal">${NP.esc(ex.subject || 'Vật lí')}</span>
                        <strong>${NP.esc(ex.title)}</strong>
                      </div>
                      <div style="font-size:11.8px; color:var(--text-sub); margin-top:3px;">${ex.duration_minutes || 45} phút · ${att ? (att.can_view_score && att.total_score != null ? `Điểm: <strong>${fmtVn(att.total_score)}/10</strong>` : 'Đã nộp bài') : 'Chưa làm bài'}</div>
                    </div>
                    <button type="button" class="btn ${isOpen ? 'btn-primary' : 'btn-soft'} btn-sm">${att ? 'Xem bài ›' : 'Vào phòng thi ›'}</button>
                  </div>`;
                }).join('')}
              </div>`}
          </div>
        </div>`;
      body.querySelectorAll('[data-ec-enter-exam]').forEach((row) => {
        row.onclick = () => {
          const code = row.dataset.ecEnterExam;
          if (code && NP.openStudentExamLobby) NP.openStudentExamLobby(code);
          else { NP.state.studentPortalTab = 'exams'; NP.renderStudentShell?.(); }
        };
      });
    } else if (sub === 'schedule') {
      body.innerHTML = `
        <div class="card">
          <div class="card-header"><strong>Lịch kiểm tra Khối ${grade} (${grade === 10 ? 'Buổi Chiều' : 'Buổi Sáng'})</strong></div>
          <div class="card-body" style="padding:8px;">
            ${!schedules.length ? `<div class="empty-state" style="padding:20px;"><p style="font-size:13px; color:var(--text-muted);">Chưa phát hành lịch kiểm tra cho Khối ${grade}.</p></div>` : `
              <div class="table-wrap"><table class="data-table">
                <thead><tr><th>Ngày thi</th><th>Môn kiểm tra</th><th>Thời lượng</th><th>Phát đề</th><th>Giờ làm bài</th></tr></thead>
                <tbody>
                  ${schedules.map((s) => `<tr>
                    <td><strong>${fmtDateVn(s.exam_date)}</strong><div style="font-size:10.5px; color:var(--text-muted);">${NP.esc(s.day_label || '')}</div></td>
                    <td><strong>${NP.esc(s.subject_name)}</strong></td>
                    <td>${NP.esc(s.duration_text || '45 phút')}</td>
                    <td class="code-mono" style="color:#DC2626; font-weight:900;">${NP.esc(s.release_time || '—')}</td>
                    <td class="code-mono">${NP.esc(s.work_time || '—')}</td>
                  </tr>`).join('')}
                </tbody>
              </table></div>`}
          </div>
        </div>`;
    } else {
      body.innerHTML = `<div class="card"><div class="card-body" style="padding:10px 12px;" id="v78-ec-map-slot"></div></div>`;
      if (NP.ExamOps?.renderInteractiveCampusMap) {
        NP.ExamOps.renderInteractiveCampusMap(document.getElementById('v78-ec-map-slot'), {
          mode: NP.ExamOps.state?.mapMode || (grade === 10 ? 'afternoon' : 'morning')
        });
      }
    }
  }

  // ===================================================================
  // 4. PHÍA HỌC SINH: TRUNG TÂM CUỘC THI TRỰC TUYẾN (TW ĐOÀN / TRƯỜNG)
  // ===================================================================
  async function renderStudentContestsHub(container, compact = false) {
    if (!container) return;
    if (!compact) {
      container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải danh sách Cuộc thi Trực tuyến Đoàn trường &amp; TW Đoàn...</p></div></div>`;
    }
    let data = SP.stuContestsData;
    try {
      const fresh = await NP.rpc('rpc_student_get_youth_contests', { p_token: NP.state.session.token }, 10000);
      if (fresh && fresh.ok) { data = fresh; SP.stuContestsData = fresh; }
    } catch (e) {}

    const contests = data?.contests || [];
    const subs = data?.my_submissions || [];
    const cls = data?.class_code || NP.state?.session?.user?.class_code || '';
    const todayIso = getTodayIso();

    container.innerHTML = `
      ${!compact ? `
        <div class="page-header" style="margin-bottom:10px;">
          <div>
            <h1 class="page-title">Cuộc thi Trực tuyến · Trung ương Đoàn &amp; Nhà trường</h1>
            <p class="page-sub">Bấm vào thi trực tuyến, sau đó xác nhận hoàn thành &amp; gửi ảnh minh chứng để cộng tiến độ cho Chi đoàn <strong>${NP.esc(cls)}</strong>.</p>
          </div>
          <button type="button" class="btn btn-soft btn-sm" id="btn-sc-back">‹ Phong trào</button>
        </div>` : ''}

      ${!contests.length ? `
        <div class="card"><div class="empty-state" style="padding:24px;">
          <div class="empty-ico">${NP.icon('flag', 'ico-lg')}</div>
          <h3>Hiện chưa có cuộc thi trực tuyến nào đang phát động</h3>
          <p style="font-size:13px; color:var(--text-muted);">Khi Đoàn trường hoặc Trung ương Đoàn mở đợt thi trực tuyến mới, cuộc thi sẽ xuất hiện ngay tại đây.</p>
        </div></div>` : `
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${contests.map((ct) => {
            const mySub = subs.find((s) => s.contest_id === ct.id);
            const expired = String(ct.end_date || '').slice(0, 10) < todayIso;
            return `
              <div class="card v78-contest-card ${mySub ? 'is-done' : ''}">
                <div class="card-body" style="padding:12px 14px;">
                  <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                    <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
                      <span class="badge badge-warm">${NP.esc(ct.organizer)}</span>
                      <span class="badge ${expired ? 'badge-gray' : 'badge-teal'}">${expired ? 'Đã kết thúc' : `Hạn: ${fmtDateVn(ct.end_date)}`}</span>
                      ${ct.class_submitted_count > 0 ? `<span class="badge badge-success">Chi đoàn ${NP.esc(cls)}: ${ct.class_submitted_count} bạn đã thi</span>` : ''}
                    </div>
                    <span class="badge ${mySub ? 'badge-success' : 'badge-danger'}">${mySub ? '✓ Em đã hoàn thành' : 'Chưa tham gia'}</span>
                  </div>
                  <div style="font-size:15px; font-weight:900; color:var(--text-main); line-height:1.3;">${NP.esc(ct.title)}</div>
                  ${ct.description ? `<div style="font-size:12.6px; color:var(--text-sub); margin-top:4px; line-height:1.45;">${NP.esc(ct.description)}</div>` : ''}
                  ${mySub ? `<div style="font-size:12px; color:#059669; margin-top:6px; font-weight:700;">Đã nộp lúc ${NP.fmtDateTime(mySub.submitted_at)}${mySub.score_text ? ` · Kết quả: ${NP.esc(mySub.score_text)}` : ''}${mySub.drive_file_id ? ' · ✓ Đã đính kèm ảnh minh chứng' : ''}</div>` : ''}

                  <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">
                    ${ct.contest_url ? `<a href="${NP.esc(ct.contest_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">${NP.icon('play', 'ico-sm')} Vào thi trực tuyến ↗</a>` : ''}
                    <button type="button" class="btn ${mySub ? 'btn-soft' : 'btn-outline'} btn-sm" data-sc-submit="${ct.id}">
                      ${NP.icon('upload', 'ico-sm')} ${mySub ? 'Cập nhật minh chứng' : 'Xác nhận hoàn thành &amp; Nộp minh chứng'}
                    </button>
                    ${mySub && mySub.drive_file_id ? `<button type="button" class="btn btn-outline btn-sm" data-sc-view-proof="${mySub.id}">${NP.icon('eye', 'ico-sm')} Xem minh chứng</button>` : ''}
                  </div>
                </div>
              </div>`;
          }).join('')}
        </div>`}`;

    const bBk = document.getElementById('btn-sc-back');
    if (bBk) bBk.onclick = () => { SP.activePillar = 'movement'; NP.state.studentPortalTab = 'home'; NP.renderStudentShell?.(); };

    container.querySelectorAll('[data-sc-submit]').forEach((b) => {
      b.onclick = () => {
        const ct = contests.find((x) => x.id === b.dataset.scSubmit);
        const oldSub = subs.find((x) => x.contest_id === ct?.id);
        if (ct) openStudentSubmitContestModal(ct, oldSub, () => renderStudentContestsHub(container, compact));
      };
    });
    container.querySelectorAll('[data-sc-view-proof]').forEach((b) => {
      b.onclick = () => openContestProofViewerModal(b.dataset.scViewProof);
    });
  }

  function openStudentSubmitContestModal(ct, oldSub, onDone) {
    let pickedFile = null;
    NP.openModal({
      title: `Xác nhận hoàn thành · ${ct.title}`,
      icon: 'award',
      bodyHtml: `
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Điểm số / Kết quả đạt được (nếu có)</label><input id="sc-score" class="form-control" value="${NP.esc(oldSub?.score_text || '')}" placeholder="VD: 100/100 điểm hoặc Hoàn thành" /></div>
          <div class="form-group"><label class="form-label">Ghi chú thêm</label><input id="sc-note" class="form-control" value="${NP.esc(oldSub?.student_note || '')}" placeholder="VD: Đã làm xong tuần 1" /></div>
        </div>
        <div class="form-group">
          <label class="form-label">Ảnh chụp màn hình chứng nhận / kết quả ${ct.require_proof ? '(Khuyên nộp)' : '(Tùy chọn)'}</label>
          <div class="v65-dz v71-dz-compact" id="sc-proof-dz" tabindex="0" role="button">
            <input id="sc-proof-inp" type="file" accept="image/*" style="display:none;" />
            <div class="v65-dz-title">${NP.icon('upload', 'ico-sm')} Kéo thả hoặc chọn ảnh chụp màn hình kết quả</div>
            <div class="v65-dz-sub">Tự nén siêu nhẹ &amp; đẩy an toàn lên Google Drive của Đoàn trường</div>
            <div class="v65-dz-file" id="sc-proof-pill" style="display:none;"></div>
          </div>
        </div>
        <div id="sc-sub-st"></div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button><button type="button" class="btn btn-primary btn-sm" id="btn-sc-confirm">${NP.icon('check', 'ico-sm')} Gửi xác nhận hoàn thành</button>`
    });

    const dz = document.getElementById('sc-proof-dz'), inp = document.getElementById('sc-proof-inp'), pill = document.getElementById('sc-proof-pill');
    const setF = (f) => {
      if (!f) return;
      pickedFile = f; dz.classList.add('has-file'); pill.style.display = 'inline-flex';
      pill.innerHTML = `<span class="badge badge-teal">ẢNH</span><strong>${NP.esc(f.name)}</strong>`;
    };
    dz.onclick = () => inp.click();
    inp.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; setF(f); };
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); }));
    dz.addEventListener('drop', (e) => setF(e.dataTransfer?.files?.[0]));

    document.getElementById('btn-sc-confirm').onclick = async () => {
      const btn = document.getElementById('btn-sc-confirm');
      const stBox = document.getElementById('sc-sub-st');
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang ghi nhận...`;
      try {
        let driveId = oldSub?.drive_file_id || '', fName = oldSub?.proof_file_name || '', vOwner = oldSub?.vault_owner_teacher_id || null;
        if (pickedFile) {
          stBox.innerHTML = `<div class="info-banner teal">Đang nén &amp; đẩy ảnh minh chứng lên Google Drive...</div>`;
          const [b64Jpg, tk] = await Promise.all([
            compressImageToJpeg(pickedFile),
            NP.rpc('rpc_student_prepare_contest_proof_upload', { p_token: NP.state.session.token, p_contest_id: ct.id }, 12000)
          ]);
          if (tk && tk.has_drive && tk.upload_url) {
            const stamp = getTodayIso().replace(/-/g, '');
            const cleanName = normVi(tk.student_name).replace(/\s+/g, '_');
            const outFn = `${tk.class_code}_${cleanName}_${tk.student_vnedu}_${stamp}.jpg`;
            const resp = await fetch(tk.upload_url, {
              method: 'POST', mode: 'cors', redirect: 'follow',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                action: 'upload_homework_file',
                studentVnedu: tk.student_vnedu, exp: tk.exp, sig: tk.sig,
                folderPath: tk.folder_path, fileName: outFn, mimeType: 'image/jpeg', base64Data: b64Jpg
              })
            });
            const j = await resp.json().catch(() => null);
            if (j && j.ok && j.fileId) {
              driveId = j.fileId; fName = j.fileName || outFn; vOwner = tk.vault_owner_teacher_id;
            }
          }
        }
        const r = await NP.rpc('rpc_student_submit_contest', {
          p_token: NP.state.session.token,
          p_payload: {
            contest_id: ct.id,
            score_text: document.getElementById('sc-score').value.trim(),
            student_note: document.getElementById('sc-note').value.trim(),
            proof_file_name: fName, proof_mime_type: driveId ? 'image/jpeg' : '',
            drive_file_id: driveId, vault_owner_teacher_id: vOwner
          }
        });
        NP.closeModal();
        NP.toast(r.message || 'Đã ghi nhận hoàn thành cuộc thi!', 'success');
        if (typeof onDone === 'function') onDone();
      } catch (err) {
        stBox.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`;
        btn.disabled = false; btn.textContent = 'Gửi xác nhận hoàn thành';
      }
    };
  }

  async function openContestProofViewerModal(submissionId) {
    NP.openModal({
      title: 'Ảnh minh chứng hoàn thành Cuộc thi', icon: 'eye', size: 'lg',
      bodyHtml: `<div id="v78-pv-slot" style="text-align:center; padding:30px;"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang mở ảnh minh chứng từ Google Drive...</p></div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });
    const slot = document.getElementById('v78-pv-slot');
    try {
      const tk = await NP.rpc('rpc_issue_contest_proof_view_ticket', { p_token: NP.state.session.token, p_submission_id: submissionId }, 10000);
      const resp = await fetch(tk.proxy_url, { method: 'GET', mode: 'cors', redirect: 'follow' });
      const j = await resp.json();
      if (!slot) return;
      if (!j || !j.ok || !j.dataUrl) throw new Error(j?.error || 'Không tải được ảnh minh chứng.');
      slot.innerHTML = `<img src="${j.dataUrl}" alt="Minh chứng" style="max-width:100%; max-height:68vh; border-radius:12px; border:1px solid var(--border);" />`;
    } catch (err) {
      if (slot) slot.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`;
    }
  }

  // ===================================================================
  // 5. PHÍA PHÓ BÍ THƯ ĐOÀN / ADMIN & GVCN: THỐNG KÊ CUỘC THI 25 CHI ĐOÀN
  // ===================================================================
  function buildSvgPctBar(pctVal) {
    const p = Math.max(0, Math.min(100, Number(pctVal) || 0));
    const col = p >= 90 ? '#10B981' : (p >= 70 ? '#07A4B5' : (p >= 40 ? '#F59E0B' : '#EF4444'));
    return `<svg viewBox="0 0 220 14" preserveAspectRatio="none" style="width:100%; height:14px; border-radius:999px; overflow:hidden; display:block;">
      <rect x="0" y="0" width="220" height="14" rx="7" fill="#E2E8F0"/>
      <rect x="0" y="0" width="${((p / 100) * 220).toFixed(1)}" height="14" rx="7" fill="${col}"/>
    </svg>`;
  }

  function getRatingBadge(pctVal) {
    const p = Number(pctVal) || 0;
    if (p >= 90) return `<span class="badge badge-success">${NP.icon('award', 'ico-xs')} Khen thưởng</span>`;
    if (p >= 70) return `<span class="badge badge-teal">✓ Tốt</span>`;
    if (p >= 40) return `<span class="badge badge-warm">${NP.icon('alert', 'ico-xs')} Cần đôn đốc</span>`;
    return `<span class="badge badge-danger"><span class="v832-dot is-red"></span> Phê bình</span>`;
  }

  async function renderTeacherContestsConsole(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Trung tâm Cuộc thi &amp; Thống kê 25 Chi đoàn...</p></div></div>`;
    let data = null;
    try {
      data = await NP.rpc('rpc_get_youth_contest_analytics', {
        p_token: NP.state.session.token,
        p_contest_id: SP.tcActiveContestId || null
      }, 14000);
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt SQL V7.8 Trung tâm Cuộc thi Đoàn') : { title: 'Lỗi tải Cuộc thi', detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:26px;"><h3>${NP.esc(ce.title)}</h3><p style="margin:6px auto 12px; max-width:450px;">${NP.esc(ce.detail)}</p><button type="button" class="btn btn-soft btn-sm" id="btn-yc-rt">Thử lại</button></div></div>`;
      const b = document.getElementById('btn-yc-rt'); if (b) b.onclick = () => renderTeacherContestsConsole(container);
      return;
    }

    const isAdmin = !!data.is_admin;
    const contests = data.contests || [];
    const activeId = data.active_contest_id || (contests[0]?.id || null);
    SP.tcActiveContestId = activeId;
    const activeContest = contests.find((c) => c.id === activeId) || null;
    let clsStats = [...(data.class_stats || [])];
    if (SP.tcSort === 'asc') clsStats.sort((a, b) => a.pct - b.pct || a.class_code.localeCompare(b.class_code));
    const allStus = data.students || [];

    const totAll = clsStats.reduce((a, b) => a + b.total, 0);
    const subAll = clsStats.reduce((a, b) => a + b.submitted, 0);
    const pctAll = totAll ? Math.round((subAll / totAll) * 1000) / 10 : 0;
    const khenCnt = clsStats.filter((c) => c.pct >= 90).length;
    const pheCnt = clsStats.filter((c) => c.pct < 40).length;

    const q = normVi(SP.tcSearch);
    const fltStus = allStus.filter((s) => {
      if (SP.tcClassFilter !== 'all' && s.class_code !== SP.tcClassFilter) return false;
      if (SP.tcStatusFilter === 'missing' && s.has_submitted) return false;
      if (SP.tcStatusFilter === 'submitted' && !s.has_submitted) return false;
      if (q && !normVi(`${s.full_name} ${s.vnedu_code} ${s.class_code}`).includes(q)) return false;
      return true;
    });

    const ed = SP.tcEditObj;
    const todayIso = getTodayIso();

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Trung tâm Cuộc thi Trực tuyến &amp; Phong trào Đoàn</h1>
          <p class="page-sub">${isAdmin ? 'Phó Bí thư Đoàn / Admin: Phát động cuộc thi TW Đoàn / Trường, thống kê % 25 Chi đoàn để Khen thưởng &amp; Phê bình.' : 'GVCN: Theo dõi tiến độ tham gia các cuộc thi trực tuyến của học sinh lớp chủ nhiệm &amp; nhắc nhở 1 chạm.'}</p>
        </div>
        <div class="toolbar-right" style="gap:6px; flex-wrap:wrap;">
          ${isAdmin ? `<button type="button" class="btn btn-primary btn-sm" id="btn-yc-new">${NP.icon('plus', 'ico-sm')} ${SP.tcShowForm ? 'Đóng khung' : 'Phát động cuộc thi'}</button>` : ''}
          ${activeContest ? `<button type="button" class="btn btn-soft btn-sm" id="btn-yc-zalo">${NP.icon('copy', 'ico-sm')} Báo cáo Zalo</button>` : ''}
          ${activeContest ? `<button type="button" class="btn btn-outline btn-sm" id="btn-yc-xls">${NP.icon('download', 'ico-sm')} Excel</button>` : ''}
        </div>
      </div>

      ${isAdmin && SP.tcShowForm ? `
        <div class="card v76-inline-form-card" style="margin-bottom:12px;">
          <div class="card-header"><strong>${ed ? 'Chỉnh sửa Cuộc thi' : 'Phát động Cuộc thi Trực tuyến mới (Hiển thị ngay trên mục Phong trào của 1.045 HS)'}</strong></div>
          <div class="card-body">
            <div class="form-grid-2">
              <div class="form-group"><label class="form-label">Tên cuộc thi trực tuyến *</label><input id="yc-title" class="form-control" value="${NP.esc(ed?.title || '')}" placeholder="VD: Cuộc thi Tìm hiểu 95 năm Ngày thành lập Đoàn TNCS Hồ Chí Minh" /></div>
              <div class="form-group"><label class="form-label">Đơn vị tổ chức</label>
                <select id="yc-org" class="form-control">
                  <option value="Trung ương Đoàn" ${(ed?.organizer || '') === 'Trung ương Đoàn' ? 'selected' : ''}>Trung ương Đoàn</option>
                  <option value="Tỉnh Đoàn Đồng Nai" ${ed?.organizer === 'Tỉnh Đoàn Đồng Nai' ? 'selected' : ''}>Tỉnh Đoàn / Thành Đoàn</option>
                  <option value="Đoàn trường THPT Chu Văn An A" ${ed?.organizer === 'Đoàn trường THPT Chu Văn An A' ? 'selected' : ''}>Đoàn trường THPT Chu Văn An A</option>
                  <option value="Nhà trường / Sở GD&ĐT" ${ed?.organizer === 'Nhà trường / Sở GD&ĐT' ? 'selected' : ''}>Nhà trường / Sở GD&amp;ĐT</option>
                </select>
              </div>
            </div>
            <div class="form-group"><label class="form-label">Đường dẫn (Link) vào thi trực tuyến</label><input id="yc-url" class="form-control" type="url" value="${NP.esc(ed?.contest_url || '')}" placeholder="https://..." /></div>
            <div class="form-grid-3">
              <div class="form-group"><label class="form-label">Ngày bắt đầu</label><input id="yc-sd" class="form-control" type="date" value="${NP.esc(String(ed?.start_date || todayIso).slice(0, 10))}" /></div>
              <div class="form-group"><label class="form-label">Hạn chót tham gia *</label><input id="yc-ed" class="form-control" type="date" value="${NP.esc(String(ed?.end_date || todayIso).slice(0, 10))}" /></div>
              <div class="form-group"><label class="form-label">Đối tượng khối</label>
                <select id="yc-gr" class="form-control">
                  <option value="">Toàn trường (25 Chi đoàn)</option>
                  <option value="12" ${ed?.target_grade == 12 ? 'selected' : ''}>Riêng Khối 12</option>
                  <option value="11" ${ed?.target_grade == 11 ? 'selected' : ''}>Riêng Khối 11</option>
                  <option value="10" ${ed?.target_grade == 10 ? 'selected' : ''}>Riêng Khối 10</option>
                </select>
              </div>
            </div>
            <div class="form-group"><label class="form-label">Hướng dẫn tham gia &amp; Thể lệ ngắn</label><textarea id="yc-desc" class="form-control" rows="2" placeholder="VD: Mỗi đoàn viên hoàn thành ít nhất 1 lượt thi và chụp màn hình kết quả nộp minh chứng.">${NP.esc(ed?.description || '')}</textarea></div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-yc-save">${NP.icon('check', 'ico-sm')} ${ed ? 'Cập nhật cuộc thi' : 'Phát động ngay tới 1.045 HS'}</button>
          </div>
        </div>` : ''}

      ${!contests.length ? `<div class="card"><div class="empty-state" style="padding:26px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có cuộc thi trực tuyến nào. ${isAdmin ? 'Bấm nút <strong>+ Phát động cuộc thi</strong> ở góc trên để tạo đợt thi đầu tiên!' : ''}</p></div></div>` : `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-body" style="padding:10px 12px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:8px; flex:1; min-width:220px;">
              <strong style="font-size:12.5px; white-space:nowrap;">Chọn cuộc thi:</strong>
              <select id="yc-pick" class="form-control" style="height:34px; font-size:13px; font-weight:800;">
                ${contests.map((c) => `<option value="${c.id}" ${c.id === activeId ? 'selected' : ''}>${NP.esc(c.title)} (${c.submitted_total || 0} lượt · Hạn ${fmtDateVn(c.end_date)})</option>`).join('')}
              </select>
            </div>
            ${isAdmin && activeContest ? `
              <div style="display:flex; gap:5px;">
                <button type="button" class="btn btn-outline btn-sm" id="btn-yc-ed">${NP.icon('edit', 'ico-sm')}</button>
                <button type="button" class="btn btn-outline btn-sm" id="btn-yc-del" style="color:#DC2626;">${NP.icon('trash', 'ico-sm')}</button>
              </div>` : ''}
          </div>
        </div>

        <div class="v66-kpi-row" style="margin-bottom:12px;">
          <div class="v66-kpi-card">
            <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('users', 'ico-sm')}</span><strong class="v66-kpi-num">${subAll}/${totAll}</strong></div>
            <div class="v66-kpi-lbl">Đã tham gia (${fmtVn(pctAll)}%)</div>
          </div>
          <div class="v66-kpi-card">
            <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('award', 'ico-sm')}</span><strong class="v66-kpi-num">${khenCnt}</strong></div>
            <div class="v66-kpi-lbl">Chi đoàn Khen thưởng (≥90%)</div>
          </div>
          <div class="v66-kpi-card">
            <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('alert', 'ico-sm')}</span><strong class="v66-kpi-num">${pheCnt}</strong></div>
            <div class="v66-kpi-lbl">Chi đoàn Phê bình (&lt;40%)</div>
          </div>
        </div>

        <!-- Bảng Thống kê Tiến độ 25 Chi đoàn (Khen thưởng / Phê bình) -->
        <div class="card" style="margin-bottom:12px;">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong>Thống kê Tiến độ ${clsStats.length} Chi đoàn (Chạm lớp xem danh sách chi tiết)</strong>
            <select id="yc-sort" class="form-control" style="width:auto; height:30px; font-size:12px;">
              <option value="desc" ${SP.tcSort === 'desc' ? 'selected' : ''}>Khen thưởng trước (Cao → Thấp)</option>
              <option value="asc" ${SP.tcSort === 'asc' ? 'selected' : ''}>Phê bình / Nhắc trước (Thấp → Cao)</option>
            </select>
          </div>
          <div class="card-body" style="padding:8px;">
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Chi đoàn / GVCN</th><th style="min-width:140px;">Tiến độ SVG</th><th style="text-align:center;">Đã thi</th><th style="text-align:center;">Chưa thi</th><th style="text-align:center;">Đánh giá</th></tr></thead>
              <tbody>
                ${clsStats.map((c) => `<tr data-yc-cls="${NP.esc(c.class_code)}" style="cursor:pointer;">
                  <td><strong class="code-mono" style="color:var(--primary-hover);">${NP.esc(c.class_code)}</strong>${c.gvcn ? `<div style="font-size:11px; color:var(--text-sub);">${NP.esc(toTitleCase(c.gvcn))}</div>` : ''}</td>
                  <td>${buildSvgPctBar(c.pct)}<div style="font-size:10.5px; font-weight:800; color:var(--text-sub); margin-top:2px;">${fmtVn(c.pct)}% (${c.with_proof} có ảnh MC)</div></td>
                  <td style="text-align:center; font-weight:900; color:#059669;">${c.submitted}/${c.total}</td>
                  <td style="text-align:center;">${c.missing > 0 ? `<span class="badge badge-danger">${c.missing}</span>` : `<span class="badge badge-success">0</span>`}</td>
                  <td style="text-align:center;">${getRatingBadge(c.pct)}</td>
                </tr>`).join('')}
              </tbody>
            </table></div>
          </div>
        </div>

        <!-- Danh sách chi tiết Học sinh (ai đã thi / ai chưa thi + Xem minh chứng) -->
        <div class="card">
          <div class="card-header" style="gap:6px; flex-wrap:wrap;">
            <strong>Chi tiết Học sinh (${fltStus.length}/${allStus.length})</strong>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <select id="yc-f-cls" class="form-control" style="width:auto; height:30px; font-size:12px;">
                <option value="all">Tất cả Chi đoàn</option>
                ${clsStats.map((c) => `<option value="${NP.esc(c.class_code)}" ${SP.tcClassFilter === c.class_code ? 'selected' : ''}>${NP.esc(c.class_code)}</option>`).join('')}
              </select>
              <select id="yc-f-st" class="form-control" style="width:auto; height:30px; font-size:12px;">
                <option value="missing" ${SP.tcStatusFilter === 'missing' ? 'selected' : ''}>Chưa tham gia</option>
                <option value="submitted" ${SP.tcStatusFilter === 'submitted' ? 'selected' : ''}>Đã hoàn thành</option>
                <option value="all" ${SP.tcStatusFilter === 'all' ? 'selected' : ''}>Tất cả HS</option>
              </select>
              <input id="yc-f-q" class="form-control" style="width:150px; height:30px; font-size:12px;" placeholder="Tìm tên HS..." value="${NP.esc(SP.tcSearch)}" />
            </div>
          </div>
          <div class="card-body" style="padding:8px;">
            ${!fltStus.length ? `<div class="empty-state" style="padding:20px;"><p style="font-size:13px; color:var(--text-muted);">Không có học sinh nào trong nhóm lọc này!</p></div>` : `
              <div class="table-wrap"><table class="data-table">
                <thead><tr><th>Lớp</th><th>Học sinh</th><th>Trạng thái</th><th>Kết quả / Ghi chú</th><th style="text-align:right;">Minh chứng</th></tr></thead>
                <tbody>
                  ${fltStus.slice(0, 120).map((s) => `<tr>
                    <td class="code-mono"><strong>${NP.esc(s.class_code)}</strong></td>
                    <td><strong>${NP.esc(s.full_name)}</strong><div class="code-mono" style="font-size:10.5px; color:var(--text-muted);">${NP.esc(s.vnedu_code)}</div></td>
                    <td>${s.has_submitted ? `<span class="badge badge-success">✓ Đã thi</span>` : `<span class="badge badge-danger">Chưa thi</span>`}</td>
                    <td style="font-size:12px;">${NP.esc(s.score_text || s.student_note || '—')}</td>
                    <td style="text-align:right;">${s.has_proof ? `<button type="button" class="btn btn-soft btn-sm" data-yc-proof="${s.submission_id}" style="font-size:11px; padding:3px 8px;">${NP.icon('eye', 'ico-sm')} Xem ảnh</button>` : '—'}</td>
                  </tr>`).join('')}
                </tbody>
              </table></div>`}
          </div>
        </div>`}`;

    const bNew = document.getElementById('btn-yc-new');
    if (bNew) bNew.onclick = () => { SP.tcEditObj = null; SP.tcShowForm = !SP.tcShowForm; renderTeacherContestsConsole(container); };
    const bSave = document.getElementById('btn-yc-save');
    if (bSave) bSave.onclick = async () => {
      const title = document.getElementById('yc-title').value.trim();
      if (!title) return NP.toast('Nhập tên cuộc thi.', 'warn');
      try {
        const r = await NP.rpc('rpc_admin_save_youth_contest', {
          p_token: NP.state.session.token,
          p_payload: {
            id: SP.tcEditObj?.id || null, title,
            organizer: document.getElementById('yc-org').value,
            contest_url: document.getElementById('yc-url').value.trim(),
            start_date: document.getElementById('yc-sd').value,
            end_date: document.getElementById('yc-ed').value,
            target_grade: document.getElementById('yc-gr').value,
            description: document.getElementById('yc-desc').value.trim(),
            require_proof: true, is_active: true
          }
        });
        SP.tcShowForm = false; SP.tcEditObj = null;
        if (r.id) SP.tcActiveContestId = r.id;
        NP.toast(r.message || 'Đã phát động cuộc thi!', 'success');
        renderTeacherContestsConsole(container);
      } catch (err) { NP.toast(err.message, 'error'); }
    };

    const pick = document.getElementById('yc-pick');
    if (pick) pick.onchange = () => { SP.tcActiveContestId = pick.value; renderTeacherContestsConsole(container); };
    const bEd = document.getElementById('btn-yc-ed');
    if (bEd) bEd.onclick = () => { SP.tcEditObj = activeContest; SP.tcShowForm = true; renderTeacherContestsConsole(container); };
    const bDel = document.getElementById('btn-yc-del');
    if (bDel) bDel.onclick = async () => {
      if (!confirm('Xóa cuộc thi này và toàn bộ thống kê bài nộp của cuộc thi?')) return;
      try {
        await NP.rpc('rpc_admin_delete_youth_contest', { p_token: NP.state.session.token, p_contest_id: activeId });
        SP.tcActiveContestId = null; NP.toast('Đã xóa cuộc thi.', 'success');
        renderTeacherContestsConsole(container);
      } catch (err) { NP.toast(err.message, 'error'); }
    };

    const sSel = document.getElementById('yc-sort');
    if (sSel) sSel.onchange = () => { SP.tcSort = sSel.value; renderTeacherContestsConsole(container); };
    const fCls = document.getElementById('yc-f-cls');
    if (fCls) fCls.onchange = () => { SP.tcClassFilter = fCls.value; renderTeacherContestsConsole(container); };
    const fSt = document.getElementById('yc-f-st');
    if (fSt) fSt.onchange = () => { SP.tcStatusFilter = fSt.value; renderTeacherContestsConsole(container); };
    const fQ = document.getElementById('yc-f-q');
    if (fQ) fQ.oninput = () => { SP.tcSearch = fQ.value; renderTeacherContestsConsole(container); };

    container.querySelectorAll('[data-yc-cls]').forEach((tr) => {
      tr.onclick = () => { SP.tcClassFilter = tr.dataset.ycCls; SP.tcStatusFilter = 'missing'; renderTeacherContestsConsole(container); };
    });
    container.querySelectorAll('[data-yc-proof]').forEach((b) => {
      b.onclick = () => openContestProofViewerModal(b.dataset.ycProof);
    });

    // Báo cáo Zalo 1 chạm (Khen thưởng / Phê bình 25 Chi đoàn hoặc Nhắc HS lớp chủ nhiệm!)
    const bZalo = document.getElementById('btn-yc-zalo');
    if (bZalo && activeContest) bZalo.onclick = async () => {
      const lines = [
        `🚩 BÁO CÁO TIẾN ĐỘ CUỘC THI TRỰC TUYẾN: ${activeContest.title}`,
        `📌 Đơn vị: ${activeContest.organizer} · Hạn: ${fmtDateVn(activeContest.end_date)}`,
        `📊 Tổng tham gia: ${subAll}/${totAll} HS (${fmtVn(pctAll)}%)`
      ];
      const top = clsStats.filter((c) => c.pct >= 90);
      const low = clsStats.filter((c) => c.pct < 40);
      if (top.length) {
        lines.push('', `🏆 TUYÊN DƯƠNG / KHEN THƯỞNG (≥ 90%):`);
        top.forEach((c) => lines.push(`• Chi đoàn ${c.class_code}: ${c.submitted}/${c.total} (${fmtVn(c.pct)}%)`));
      }
      if (low.length) {
        lines.push('', `🔴 CẦN ĐÔN ĐỐC / PHÊ BÌNH (< 40%):`);
        low.forEach((c) => lines.push(`• Chi đoàn ${c.class_code}: ${c.submitted}/${c.total} (${fmtVn(c.pct)}%) — còn ${c.missing} em chưa thi`));
      }
      if (SP.tcClassFilter !== 'all') {
        const missInCls = allStus.filter((s) => s.class_code === SP.tcClassFilter && !s.has_submitted);
        if (missInCls.length) {
          lines.push('', `📋 DANH SÁCH CHƯA THAM GIA LỚP ${SP.tcClassFilter} (${missInCls.length} em):`);
          missInCls.forEach((s, i) => lines.push(`${i + 1}. ${s.full_name}`));
        }
      }
      try {
        await navigator.clipboard.writeText(lines.join('\n'));
        NP.toast('Đã sao chép Báo cáo Khen thưởng / Nhắc nhở Zalo!', 'success');
      } catch (e) { NP.toast('Không sao chép tự động được.', 'warn'); }
    };

    const bXls = document.getElementById('btn-yc-xls');
    if (bXls && activeContest) bXls.onclick = () => {
      if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(clsStats.map((c, i) => ({
        'STT': i + 1, 'Chi đoàn': c.class_code, 'GVCN': toTitleCase(c.gvcn || ''),
        'Sĩ số': c.total, 'Đã tham gia': c.submitted, 'Chưa tham gia': c.missing,
        'Tỷ lệ (%)': c.pct, 'Đánh giá': c.pct >= 90 ? 'Khen thưởng' : (c.pct >= 70 ? 'Tốt' : (c.pct >= 40 ? 'Đôn đốc' : 'Phê bình'))
      }))), 'ThongKe_25ChiDoan');
      const missRows = allStus.filter((s) => !s.has_submitted).map((s, i) => ({
        'STT': i + 1, 'Lớp': s.class_code, 'Mã vnEdu': s.vnedu_code, 'Họ và tên': s.full_name
      }));
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(missRows.length ? missRows : [{ 'Kết quả': '100% đã tham gia!' }]), 'HS_ChuaThamGia');
      window.XLSX.writeFile(wb, `BaoCao_CuocThi_${getTodayIso().replace(/-/g, '')}.xlsx`);
      NP.toast('Đã xuất báo cáo Excel 25 Chi đoàn!', 'success');
    };
  }

  // ===================================================================
  // 6. ADMIN INLINE: NẠP PHÂN PHÒNG KIỂM TRA ĐA MÔN (1 HS NHIỀU PHÒNG!)
  // ===================================================================
  function renderAdminMultiRoomInline(body) {
    let staged = [];
    body.innerHTML = `
      <div class="card">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Nạp Phân phòng Kiểm tra Đa môn (Hỗ trợ 1 Học sinh thi ở nhiều phòng khác nhau)</strong>
          <button type="button" class="btn btn-soft btn-sm" id="btn-mr-sample">${NP.icon('download', 'ico-sm')} Excel mẫu Phân phòng</button>
        </div>
        <div class="card-body">
          <div class="form-group" style="margin-bottom:8px;">
            <label class="form-label">Tên kỳ kiểm tra</label>
            <input id="mr-title" class="form-control" value="Kiểm tra Cuối Học kì I · 2026–2027" />
          </div>
          <div class="v65-dz v71-dz-compact" id="mr-dz" tabindex="0" role="button">
            <input id="mr-inp" type="file" accept=".xlsx,.xls,.csv" style="display:none;" />
            <div class="v65-dz-title">${NP.icon('upload', 'ico-sm')} Kéo thả tệp Excel Phân phòng theo từng môn (.xls / .xlsx / .csv) vào đây</div>
            <div class="v65-dz-sub">Các cột nhận diện tự động: <strong>Mã vnEdu</strong> (hoặc SBD / Họ tên + Lớp), <strong>Môn kiểm tra</strong>, <strong>Phòng thi</strong>, <strong>Số ghế</strong>, <strong>Buổi</strong>, <strong>Ngày thi</strong></div>
            <div class="v65-dz-file" id="mr-file" style="display:none;"></div>
          </div>
          <div id="mr-pv" style="margin-top:10px;"></div>
        </div>
      </div>`;

    document.getElementById('btn-mr-sample').onclick = () => {
      if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
      const wb = window.XLSX.utils.book_new();
      const rows = [
        ['Lớp', 'Mã vnEdu', 'SBD', 'Họ và tên', 'Môn kiểm tra', 'Phòng thi', 'Số ghế', 'Buổi', 'Ngày thi'],
        ['12B1', '2404487713', '12000105', 'Lê Nguyên Tấn Dũng', 'Ngữ văn & Toán', 'P3', '12', 'Sáng', '22/12/2026'],
        ['12B1', '2404487713', '12000105', 'Lê Nguyên Tấn Dũng', 'Vật lí', 'P8', '05', 'Sáng', '28/12/2026'],
        ['12B1', '2404487713', '12000105', 'Lê Nguyên Tấn Dũng', 'Tin học', 'Phòng Máy tính', '14', 'Sáng', '29/12/2026']
      ];
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(rows), 'PhanPhongDaMon');
      window.XLSX.writeFile(wb, 'Mau_PhanPhong_KiemTra_DaMon_CVAA.xlsx');
      NP.toast('Đã tải file Excel mẫu Phân phòng kiểm tra đa môn!', 'success');
    };

    const dz = document.getElementById('mr-dz'), inp = document.getElementById('mr-inp'), df = document.getElementById('mr-file'), pv = document.getElementById('mr-pv');
    const handle = async (f) => {
      if (!f) return;
      if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
      dz.classList.add('has-file'); df.style.display = 'inline-flex';
      df.innerHTML = `<span class="badge badge-teal">PHÒNG THI</span><strong>${NP.esc(f.name)}</strong>`;
      try {
        const wb = window.XLSX.read(await f.arrayBuffer(), { type: 'array' });
        staged = [];
        wb.SheetNames.forEach((sn) => {
          const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false, defval: '' });
          let hdr = -1, cCls = -1, cVn = -1, cSbd = -1, cName = -1, cSub = -1, cRm = -1, cSeat = -1, cSes = -1, cDt = -1;
          for (let r = 0; r < Math.min(10, rows.length); r++) {
            const rw = rows[r] || [];
            for (let c = 0; c < rw.length; c++) {
              const n = normVi(rw[c]);
              if (/^(lop|chi doan)$/.test(n)) cCls = c;
              else if (/(vnedu|ma hs|ma hoc sinh)/.test(n)) cVn = c;
              else if (/(sbd|so bao danh)/.test(n)) cSbd = c;
              else if (/(ho ten|ho va ten)/.test(n)) cName = c;
              else if (/(mon)/.test(n)) cSub = c;
              else if (/(phong)/.test(n)) cRm = c;
              else if (/(ghe|stt|cho ngoi)/.test(n) && cSeat < 0) cSeat = c;
              else if (/buoi/.test(n)) cSes = c;
              else if (/ngay/.test(n)) cDt = c;
            }
            if (cRm >= 0 && (cVn >= 0 || cSbd >= 0 || cName >= 0)) { hdr = r; break; }
          }
          if (hdr < 0) return;
          for (let r = hdr + 1; r < rows.length; r++) {
            const rw = rows[r] || [];
            const rm = String(rw[cRm] || '').trim();
            if (!rm) continue;
            staged.push({
              class_code: cCls >= 0 ? String(rw[cCls] || '').trim().toUpperCase() : '',
              student_vnedu: cVn >= 0 ? String(rw[cVn] || '').replace(/\D/g, '') : '',
              exam_sbd: cSbd >= 0 ? String(rw[cSbd] || '').replace(/\D/g, '') : '',
              student_name: cName >= 0 ? String(rw[cName] || '').trim() : '',
              subject_name: cSub >= 0 ? (String(rw[cSub] || '').trim() || 'Tất cả các môn') : 'Tất cả các môn',
              room_code: rm.toUpperCase(),
              seat_no: cSeat >= 0 ? String(rw[cSeat] || '').trim() : '',
              session_part: cSes >= 0 ? String(rw[cSes] || '').trim() : 'Sáng',
              exam_date: cDt >= 0 ? String(rw[cDt] || '').trim() : ''
            });
          }
        });
        if (!staged.length) { pv.innerHTML = `<div class="info-banner warm">Không tìm thấy cột Phòng thi / Mã HS trong tệp Excel này. Hãy xem file Excel mẫu.</div>`; return; }
        pv.innerHTML = `
          <div class="info-banner success" style="margin-bottom:8px; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
            <div>✓ Đã đọc <strong>${staged.length} lượt phân phòng</strong> theo môn học.</div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-mr-save">${NP.icon('check', 'ico-sm')} Phát hành tới 1.045 Học sinh</button>
          </div>
          <div class="table-wrap" style="max-height:175px; overflow-y:auto; border:1px solid var(--border); border-radius:10px;">
            <table class="data-table"><thead><tr><th>Lớp</th><th>Học sinh / Mã</th><th>Môn</th><th>Phòng</th><th>Buổi / Ngày</th></tr></thead><tbody>
              ${staged.slice(0, 45).map((r) => `<tr><td class="code-mono">${NP.esc(r.class_code)}</td><td><strong>${NP.esc(r.student_name || r.student_vnedu)}</strong></td><td>${NP.esc(r.subject_name)}</td><td><span class="badge badge-warm">${NP.esc(r.room_code)}</span></td><td>${NP.esc(r.session_part)} ${NP.esc(r.exam_date)}</td></tr>`).join('')}
            </tbody></table>
          </div>`;
        document.getElementById('btn-mr-save').onclick = async () => {
          const btn = document.getElementById('btn-mr-save');
          btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang phát hành...`;
          try {
            const res = await NP.rpc('rpc_admin_save_student_exam_rooms', {
              p_token: NP.state.session.token,
              p_exam_title: document.getElementById('mr-title').value.trim(),
              p_mode: 'merge', p_rows: staged
            }, 24000);
            NP.toast(res.message || 'Đã lưu phân phòng đa môn!', 'success');
            renderAdminMultiRoomInline(body);
          } catch (err) { NP.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Phát hành tới 1.045 Học sinh'; }
        };
      } catch (err) { pv.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`; }
    };
    dz.onclick = () => inp.click();
    inp.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handle(f); };
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); }));
    dz.addEventListener('drop', (e) => handle(e.dataTransfer?.files?.[0]));
  }

  NP.StudentPillars = {
    version: 'V8.0',
    state: SP,
    preloadStudentPillarData,
    buildStudentDualPillarHtml,
    bindStudentDualPillarHome,
    renderStudentTranscriptSummary,
    renderStudentExamCenter,
    renderStudentContestsHub,
    renderTeacherContestsConsole,
    renderAdminMultiRoomInline,
    clearCache: () => { SP.stuContestsData = null; SP.stuExamRooms = []; SP.stuTermSummaries = []; SP.activePillar = 'study'; }
  };
})();
