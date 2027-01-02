// =====================================================================
// NGỌC PHÚ PHYSICS — V8.0 Pro: module-conduct-analytics.js
// 1. Không gian Lớp Chủ nhiệm & Thi đua 25 Chi đoàn (Đồng bộ 100% theo Tuần chọn)
// 2. Lịch khung 35 Tuần năm học (Tuần 1 chuẩn vnEdu: 07/09/2026 – 13/09/2026)
// 3. Đồ thị Xếp hạng Thi đua SVG Đa phương tiện: chữ to, Hover/Tap Popover,
//    Icon SVG Tăng/Giảm hạng, chạm lọc chi tiết tuần + Nút SVG mở trang Thi đua gốc
// 4. Khối lượng công việc Ban Cán Sự (từ Tuần 10+) & Danh sách Tuyên dương / Nhắc nhở
// 5. Tích hợp NP.UniversalExporter (PDF A4 · Word · Excel · Zalo · Chia sẻ)
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const DEFAULT_DOAN_PORTAL = 'https://script.google.com/macros/s/AKfycbyva-bKyTZne9bCjjFqT-T00N4spYTqDqEH5iaoF4eSOXVxoqWOa8iILPC-Zi76u4ZCxg/exec';
  const DEFAULT_WEEK1_ISO = '2026-09-07';

  const CA = {
    gvcnClass: '',
    selectedWeek: '',
    bcsRange: 'week',
    stuFilter: 'all',
    activePointWeek: '',
    studentOfficer: null,
    lastHrData: null
  };

  const C_SVG = {
    up: `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="#10B981" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13l4.5-4.5 3 3L16 6"/><polyline points="11.5 6 16 6 16 10.5"/></svg>`,
    down: `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="#EF4444" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l4.5 4.5 3-3L16 14"/><polyline points="11.5 14 16 14 16 9.5"/></svg>`,
    flat: `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="#F59E0B" stroke-width="2.4" stroke-linecap="round"><line x1="4" y1="10" x2="16" y2="10"/><circle cx="10" cy="10" r="2.2" fill="#F59E0B"/></svg>`,
    trophy: `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="#D97706" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8v5a4 4 0 0 1-8 0V3z"/><path d="M6 5H3.5a2 2 0 0 0 2 2.5"/><path d="M14 5h2.5a2 2 0 0 1-2 2.5"/><line x1="10" y1="12" x2="10" y2="16"/><line x1="7" y1="16" x2="13" y2="16"/></svg>`,
    extLink: `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4h5v5"/><line x1="9" y1="11" x2="16" y2="4"/><path d="M15 11v4a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 4 15V7a1.5 1.5 0 0 1 1.5-1.5H9"/></svg>`
  };

  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtVn(n) { return (n === null || n === undefined || isNaN(Number(n))) ? '—' : String(Math.round(Number(n) * 10) / 10).replace('.', ','); }
  function parseWeekNum(lbl) { const m = String(lbl || '').match(/(\d+)/); return m ? parseInt(m[1], 10) : 0; }
  function toTitle(s) { return NP.ExamOps?.toTitleCaseVi ? NP.ExamOps.toTitleCaseVi(s) : String(s || '').trim(); }

  // Lịch khung 35 Tuần năm học (Tuần 1 chuẩn vnEdu: Thứ 2 07/09/2026 – Chủ nhật 13/09/2026!)
  function getWeekDateRange(weekNum, week1Iso = DEFAULT_WEEK1_ISO) {
    const wn = Number(weekNum) || 0;
    if (wn <= 0) return { short: '', full: '', startIso: '', endIso: '' };
    const parts = String(week1Iso || DEFAULT_WEEK1_ISO).slice(0, 10).split('-').map(Number);
    const base = new Date(parts[0] || 2026, (parts[1] || 9) - 1, parts[2] || 7);
    const mon = new Date(base.getFullYear(), base.getMonth(), base.getDate() + (wn - 1) * 7);
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    const sStr = `${pad2(mon.getDate())}/${pad2(mon.getMonth() + 1)}`;
    const eStr = `${pad2(sun.getDate())}/${pad2(sun.getMonth() + 1)}`;
    return {
      short: `${sStr} – ${eStr}`,
      full: `${sStr}/${mon.getFullYear()} – ${eStr}/${sun.getFullYear()}`,
      startIso: `${mon.getFullYear()}-${pad2(mon.getMonth() + 1)}-${pad2(mon.getDate())}`,
      endIso: `${sun.getFullYear()}-${pad2(sun.getMonth() + 1)}-${pad2(sun.getDate())}`
    };
  }

  function parseLogDateIso(raw) {
    const s = String(raw || '').trim();
    const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (mIso) return `${mIso[1]}-${mIso[2]}-${mIso[3]}`;
    const mVn = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
    if (mVn) { const y = mVn[3].length === 2 ? `20${mVn[3]}` : mVn[3]; return `${y}-${pad2(mVn[2])}-${pad2(mVn[1])}`; }
    return '';
  }
  function inferLogWeekNum(l, week1Iso = DEFAULT_WEEK1_ISO) {
    const byLbl = parseWeekNum(l?.week_label);
    if (byLbl > 0) return byLbl;
    const dIso = parseLogDateIso(l?.log_date);
    if (!dIso) return 0;
    const p0 = String(week1Iso || DEFAULT_WEEK1_ISO).slice(0, 10).split('-').map(Number);
    const p1 = dIso.split('-').map(Number);
    const diffDays = Math.floor((new Date(p1[0], (p1[1] || 1) - 1, p1[2] || 1) - new Date(p0[0] || 2026, (p0[1] || 9) - 1, p0[2] || 7)) / 86400000);
    return (diffDays >= 0 && diffDays < 300) ? (Math.floor(diffDays / 7) + 1) : 0;
  }
  function getLogRecorder(l) {
    return String(l?.recorder || l?.recorder_name || l?.officer_name || l?.created_by || '').trim();
  }
  function isPositiveLog(l) { const pts = Number(l.points) || 0, cat = String(l.category || '').toLowerCase(); return pts > 0 || cat === 'plus' || cat === 'recover'; }
  function isNegativeLog(l) { const pts = Number(l.points) || 0, cat = String(l.category || '').toLowerCase(); return pts < 0 || cat === 'minus'; }

  function buildClassWeeklySeries(allStandings, classCode, classLogs, week1Iso) {
    const cls = String(classCode || '').toUpperCase().trim();
    const totalCls = Math.max(1, (allStandings || []).length);
    const weekNumsSet = new Set();
    (allStandings || []).forEach((st) => {
      Object.keys(st.weekly_json || {}).forEach((k) => { const n = parseWeekNum(k); if (n > 0) weekNumsSet.add(n); });
    });
    const sortedWeeks = [...weekNumsSet].sort((a, b) => a - b);
    const series = [];
    sortedWeeks.forEach((wn) => {
      const scores = []; let myScore = null;
      (allStandings || []).forEach((st) => {
        let foundVal = null;
        for (const [k, v] of Object.entries(st.weekly_json || {})) {
          if (parseWeekNum(k) === wn) { const num = parseFloat(String(v).replace(',', '.')); if (!isNaN(num)) { foundVal = num; break; } }
        }
        if (foundVal !== null) {
          scores.push({ cls: String(st.class_code || '').toUpperCase(), score: foundVal });
          if (String(st.class_code || '').toUpperCase() === cls) myScore = foundVal;
        }
      });
      if (myScore === null) return;
      scores.sort((a, b) => b.score - a.score);
      let rank = 1;
      for (let i = 0; i < scores.length; i++) {
        if (i > 0 && scores[i].score < scores[i - 1].score) rank = i + 1;
        if (scores[i].cls === cls) break;
      }
      const wkLogs = (classLogs || []).filter((l) => inferLogWeekNum(l, week1Iso) === wn);
      let plusPts = 0, minusPts = 0, plusCnt = 0, minusCnt = 0;
      wkLogs.forEach((l) => {
        const p = Number(l.points) || 0;
        if (isPositiveLog(l)) { plusPts += Math.abs(p); plusCnt++; }
        else if (isNegativeLog(l)) { minusPts += Math.abs(p); minusCnt++; }
      });
      const prev = series.length ? series[series.length - 1] : null;
      const rng = getWeekDateRange(wn, week1Iso);
      series.push({
        weekNum: wn, weekLabel: `Tuần ${wn}`, shortLabel: `T${wn}`,
        dateShort: rng.short, dateFull: rng.full, score: myScore, rank, totalCls: scores.length || totalCls,
        deltaRank: prev ? (prev.rank - rank) : 0,
        plusPts: Math.round(plusPts * 10) / 10, minusPts: Math.round(minusPts * 10) / 10,
        plusCnt, minusCnt, logsCount: wkLogs.length
      });
    });
    return series;
  }

  function buildInteractiveRankChartHtml(series, selectedWeekLabel) {
    if (!series.length) return `<div style="text-align:center; padding:18px; font-size:13px; color:var(--text-muted);">Chưa có dữ liệu điểm tuần để vẽ đồ thị thứ hạng.</div>`;
    const W = 680, H = 265, pL = 52, pR = 28, pT = 36, pB = 46;
    const plotW = W - pL - pR, plotH = H - pT - pB;
    const maxRank = Math.max(25, ...series.map((s) => s.totalCls || 25));
    const xAt = (idx) => series.length === 1 ? (pL + plotW / 2) : (pL + (idx / (series.length - 1)) * plotW);
    const yAt = (rk) => pT + ((Math.max(1, Math.min(maxRank, rk)) - 1) / Math.max(1, maxRank - 1)) * plotH;

    const pts = series.map((s, idx) => Object.assign({}, s, { x: xAt(idx), y: yAt(s.rank) }));
    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(pT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(pT + plotH).toFixed(1)} Z`;

    const gridLines = [1, 5, 10, 15, 20, maxRank].map((rk) => {
      const y = yAt(rk);
      return `<line x1="${pL}" y1="${y.toFixed(1)}" x2="${W - pR}" y2="${y.toFixed(1)}" stroke="#CBD5E1" stroke-dasharray="4 4" stroke-width="1"/>
        <text x="${pL - 9}" y="${(y + 4.5).toFixed(1)}" text-anchor="end" font-size="12.5" font-weight="800" fill="#475569">H${rk}</text>`;
    }).join('');

    const activeWk = CA.activePointWeek || (selectedWeekLabel !== 'ALL' ? selectedWeekLabel : series[series.length - 1].weekLabel);
    const activePt = pts.find((p) => p.weekLabel === activeWk) || pts[pts.length - 1];

    const dots = pts.map((p) => {
      const isAct = p.weekLabel === activePt.weekLabel;
      const fillCol = p.deltaRank > 0 ? '#10B981' : (p.deltaRank < 0 ? '#EF4444' : '#07A4B5');
      return `<g class="v80-svg-pt" data-ca-pt="${NP.esc(p.weekLabel)}" style="cursor:pointer;">
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="19" fill="transparent"/>
        ${isAct ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="12.5" fill="rgba(7,164,181,0.22)"/>` : ''}
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isAct ? '8.5' : '6.5'}" fill="#FFFFFF" stroke="${fillCol}" stroke-width="${isAct ? '4' : '3.2'}"/>
        <text x="${p.x.toFixed(1)}" y="${(p.y - 13).toFixed(1)}" text-anchor="middle" font-size="13.5" font-weight="900" fill="${isAct ? '#0F172A' : fillCol}">H${p.rank}</text>
        <text x="${p.x.toFixed(1)}" y="${(H - 16).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="${isAct ? '900' : '800'}" fill="${isAct ? '#07A4B5' : '#334155'}">${p.shortLabel}</text>
      </g>`;
    }).join('');

    const deltaIco = activePt.deltaRank > 0 ? C_SVG.up : (activePt.deltaRank < 0 ? C_SVG.down : C_SVG.flat);
    const deltaTxt = activePt.deltaRank > 0
      ? `<span style="color:#059669;">Tăng +${activePt.deltaRank} hạng so với tuần trước</span>`
      : (activePt.deltaRank < 0 ? `<span style="color:#DC2626;">Giảm ${Math.abs(activePt.deltaRank)} hạng so với tuần trước</span>` : `<span style="color:#D97706;">Giữ vững Hạng ${activePt.rank}</span>`);

    return `
      <div class="v80-chart-shell">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
          <div style="font-size:12.4px; font-weight:700; color:var(--text-sub);">Rê chuột hoặc chạm vào vòng tròn <strong>T8..T${series[series.length - 1].weekNum}</strong> để xem chi tiết &amp; lọc nhật ký cộng/trừ</div>
          <button type="button" class="btn btn-soft btn-sm v80-doan-ext-btn" id="btn-ca-open-doan" title="Mở Cổng Thi đua Chi đoàn THPT Chu Văn An A (xem chi tiết đầy đủ)">
            ${C_SVG.extLink} <span>Mở trang Thi đua gốc</span>
          </button>
        </div>

        <div class="v80-chart-popover" id="v80-ca-popover">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
              ${C_SVG.trophy} <strong style="font-size:14.2px;">${NP.esc(activePt.weekLabel)}</strong>
              ${activePt.dateShort ? `<span class="badge badge-gray" style="font-size:11px;">${NP.icon('calendar', 'ico-xs')} ${NP.esc(activePt.dateShort)}</span>` : ''}
              <span class="badge badge-teal" style="font-size:12px; font-weight:900;">Hạng ${activePt.rank}/${activePt.totalCls}</span>
              <span class="badge badge-warm" style="font-size:12px; font-weight:900;">Điểm: ${fmtVn(activePt.score)}</span>
            </div>
            <div style="display:inline-flex; align-items:center; gap:5px; font-size:12.2px; font-weight:800;">${deltaIco} ${deltaTxt}</div>
          </div>
          <div style="display:flex; gap:12px; flex-wrap:wrap; margin-top:6px; font-size:12.2px; font-weight:700;">
            <span style="color:#059669;">▲ Tổng cộng: <strong>+${fmtVn(activePt.plusPts)}đ</strong> (${activePt.plusCnt} lượt)</span>
            <span style="color:#DC2626;">▼ Tổng trừ: <strong>-${fmtVn(activePt.minusPts)}đ</strong> (${activePt.minusCnt} lượt)</span>
            <span style="color:var(--text-muted);">Tổng ghi nhận tuần: <strong>${activePt.logsCount}</strong> lượt</span>
          </div>
        </div>

        <div style="width:100%; overflow-x:auto; margin-top:6px;">
          <svg viewBox="0 0 ${W} ${H}" style="width:100%; min-width:460px; height:auto; display:block;">
            <defs><linearGradient id="v80RankFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#07A4B5" stop-opacity="0.26"/><stop offset="100%" stop-color="#07A4B5" stop-opacity="0.02"/></linearGradient></defs>
            ${gridLines}
            <path d="${areaPath}" fill="url(#v80RankFill)"/>
            <path d="${linePath}" fill="none" stroke="#07A4B5" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
            ${dots}
          </svg>
        </div>
      </div>`;
  }

  async function renderHomeroomDashboard(container) {
    if (!container) return;
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Dữ liệu Thi đua &amp; Ban Cán Sự Lớp Chủ nhiệm...</p></div></div>`;

    let data = null;
    try {
      data = await NP.rpc('rpc_v80_homeroom_conduct_dashboard', { p_token: NP.state.session.token, p_class_code: CA.gvcnClass || null }, 14000);
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt SQL V8.0 Lớp Chủ nhiệm') : { title: 'Lỗi tải Lớp Chủ nhiệm', detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:26px;"><h3>${NP.esc(ce.title)}</h3><p style="margin:6px auto 12px; max-width:460px;">${NP.esc(ce.detail)}</p><button type="button" class="btn btn-soft btn-sm" id="btn-hr-rt">Thử lại</button></div></div>`;
      const b = document.getElementById('btn-hr-rt'); if (b) b.onclick = () => renderHomeroomDashboard(container);
      return;
    }

    CA.lastHrData = data;
    const allowed = data.allowed_classes || [], cls = data.active_class || allowed[0] || '';
    CA.gvcnClass = cls;
    if (!cls) {
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:30px;"><div class="empty-ico">${NP.icon('award', 'ico-lg')}</div><h3>Tài khoản hiện chưa gắn Lớp Chủ nhiệm</h3><p style="max-width:440px; margin:6px auto;">Khi Admin cập nhật cột GVCN trong PCCM hoặc Đồng bộ Thi đua 25 Chi đoàn, không gian lớp chủ nhiệm sẽ tự động mở khóa.</p></div></div>`;
      return;
    }

    const allStandings = data.all_standings || [];
    const mySt = allStandings.find((s) => String(s.class_code || '').toUpperCase() === cls) || {};
    const classLogs = data.class_logs || [];
    const week1Iso = data.week1_start_date || DEFAULT_WEEK1_ISO;
    const doanUrl = data.doan_portal_url || DEFAULT_DOAN_PORTAL;

    const series = buildClassWeeklySeries(allStandings, cls, classLogs, week1Iso);
    const weekOptions = series.map((s) => s.weekLabel);
    classLogs.forEach((l) => { const wn = inferLogWeekNum(l, week1Iso); if (wn > 0 && !weekOptions.includes(`Tuần ${wn}`)) weekOptions.push(`Tuần ${wn}`); });
    weekOptions.sort((a, b) => parseWeekNum(b) - parseWeekNum(a));

    if (!CA.selectedWeek || (CA.selectedWeek !== 'ALL' && !weekOptions.includes(CA.selectedWeek))) CA.selectedWeek = weekOptions[0] || 'ALL';
    const selWn = CA.selectedWeek === 'ALL' ? 0 : parseWeekNum(CA.selectedWeek);
    const selPt = selWn > 0 ? series.find((s) => s.weekNum === selWn) : series[series.length - 1];
    const selRange = selWn > 0 ? getWeekDateRange(selWn, week1Iso) : null;

    const logsForSelectedWeek = selWn > 0 ? classLogs.filter((l) => inferLogWeekNum(l, week1Iso) === selWn) : classLogs;
    const todayIso = new Date().toISOString().slice(0, 10);
    let bcsLogs = classLogs;
    if (CA.bcsRange === 'week' && selWn > 0) bcsLogs = logsForSelectedWeek;
    else if (CA.bcsRange === 'day') bcsLogs = classLogs.filter((l) => parseLogDateIso(l.log_date) === todayIso);
    else if (CA.bcsRange === 'semester') bcsLogs = classLogs.filter((l) => { const w = inferLogWeekNum(l, week1Iso); return selWn >= 19 ? w >= 19 : w <= 18; });

    const bcsMap = new Map();
    bcsLogs.forEach((l) => {
      const rec = getLogRecorder(l);
      if (!rec) return;
      if (!bcsMap.has(rec)) bcsMap.set(rec, { name: rec, total: 0, plus: 0, minus: 0 });
      const it = bcsMap.get(rec); it.total++;
      if (isPositiveLog(l)) it.plus++; else if (isNegativeLog(l)) it.minus++;
    });
    const bcsList = [...bcsMap.values()].sort((a, b) => b.total - a.total);
    const bcsMax = Math.max(1, ...bcsList.map((x) => x.total));

    const filteredLogs = logsForSelectedWeek.filter((l) => CA.stuFilter === 'praise' ? isPositiveLog(l) : (CA.stuFilter === 'remind' ? isNegativeLog(l) : true));
    const stuMap = new Map();
    filteredLogs.forEach((l) => {
      const key = l.student_vnedu || l.student_name || 'unknown';
      if (!stuMap.has(key)) stuMap.set(key, { vnedu: l.student_vnedu, name: l.student_name || l.student_vnedu, plus: 0, minus: 0, net: 0, items: [] });
      const st = stuMap.get(key), pts = Number(l.points) || 0;
      if (isPositiveLog(l)) st.plus += Math.abs(pts); else if (isNegativeLog(l)) st.minus += Math.abs(pts);
      st.net += pts; st.items.push(l);
    });
    const stuRows = [...stuMap.values()].sort((a, b) => (CA.stuFilter === 'praise' ? (b.plus - a.plus) : (a.net - b.net)) || a.name.localeCompare(b.name, 'vi'));
    const praiseCount = logsForSelectedWeek.filter(isPositiveLog).length;
    const remindCount = logsForSelectedWeek.filter(isNegativeLog).length;

    const kpiRankTxt = selPt ? `H${selPt.rank}/${selPt.totalCls}` : (mySt.hk1_rank || '—');
    const kpiRankSub = selWn > 0 ? `${CA.selectedWeek}${selRange?.short ? ` (${selRange.short})` : ''}` : `Mới nhất: ${selPt?.weekLabel || mySt.current_week || 'HK1'}`;
    const kpiScoreVal = selWn > 0 && selPt ? fmtVn(selPt.score) : fmtVn(mySt.hk1_avg || selPt?.score);
    const kpiScoreSub = selWn > 0 ? `Điểm ${CA.selectedWeek} (TB HK1: ${fmtVn(mySt.hk1_avg)})` : 'Điểm TB Học kì I';

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Lớp Chủ nhiệm ${NP.esc(cls)} · Thi đua &amp; Ban Cán Sự</h1>
          <p class="page-sub">GVCN: <strong>${NP.esc(toTitle(mySt.homeroom_teacher || ''))}</strong>${mySt.hk1_rating ? ` · Xếp loại: <strong>${NP.esc(mySt.hk1_rating)}</strong>` : ''}${selRange?.full ? ` · ${NP.icon('calendar', 'ico-xs')} ${CA.selectedWeek}: <strong>${selRange.full}</strong>` : ''}</p>
        </div>
        <div class="toolbar-right" style="gap:6px; flex-wrap:wrap;">
          ${allowed.length > 1 ? `<select id="ca-cls-sel" class="form-control" style="width:auto; min-width:105px; height:33px; font-size:13px; font-weight:800;">${allowed.map((c) => `<option value="${NP.esc(c)}" ${c === cls ? 'selected' : ''}>Lớp ${NP.esc(c)}</option>`).join('')}</select>` : ''}
          <select id="ca-wk-sel" class="form-control" style="width:auto; min-width:175px; height:33px; font-size:12.8px; font-weight:800;">
            <option value="ALL" ${CA.selectedWeek === 'ALL' ? 'selected' : ''}>Tất cả các tuần (${classLogs.length} lượt)</option>
            ${weekOptions.map((w) => { const r = getWeekDateRange(parseWeekNum(w), week1Iso); return `<option value="${NP.esc(w)}" ${CA.selectedWeek === w ? 'selected' : ''}>${NP.esc(w)}${r.short ? ` (${r.short})` : ''}</option>`; }).join('')}
          </select>
        </div>
      </div>

      <div class="v80-exp-strip" style="margin-bottom:10px;">
        ${data.is_admin ? `<button type="button" class="btn btn-primary btn-sm" id="btn-ca-sync-doan">${NP.icon('refresh', 'ico-sm')} Đồng bộ Thi đua Đoàn</button>` : ''}
        <button type="button" class="btn btn-soft btn-sm" id="btn-ca-pdf">${NP.icon('printer', 'ico-sm')} PDF A4</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-ca-doc">${NP.icon('fileText', 'ico-sm')} Word</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-ca-xls">${NP.icon('download', 'ico-sm')} Excel</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-ca-zalo">${NP.icon('copy', 'ico-sm')} Zalo lớp</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-ca-share">${NP.icon('share', 'ico-sm')} Chia sẻ</button>
      </div>

      <div class="v66-kpi-row" style="margin-bottom:12px;">
        <div class="v66-kpi-card"><div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('award', 'ico-sm')}</span><strong class="v66-kpi-num">${NP.esc(kpiRankTxt)}</strong></div><div class="v66-kpi-lbl">${NP.esc(kpiRankSub)}</div></div>
        <div class="v66-kpi-card"><div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('chart', 'ico-sm')}</span><strong class="v66-kpi-num">${kpiScoreVal}</strong></div><div class="v66-kpi-lbl">${NP.esc(kpiScoreSub)}</div></div>
        <div class="v66-kpi-card"><div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('users', 'ico-sm')}</span><strong class="v66-kpi-num">${bcsLogs.length}</strong></div><div class="v66-kpi-lbl">Lượt BCS (${CA.bcsRange === 'week' ? (selWn > 0 ? CA.selectedWeek : 'Tất cả') : (CA.bcsRange === 'semester' ? 'Học kì' : (CA.bcsRange === 'year' ? 'Cả năm' : 'Hôm nay'))})</div></div>
      </div>

      <div class="card" style="margin-bottom:12px;">
        <div class="card-header"><strong>Đồ thị Biến động Thứ hạng Chi đoàn ${NP.esc(cls)} qua các tuần</strong><span class="badge badge-warm">${series.length} tuần</span></div>
        <div class="card-body" style="padding:10px 12px;">${buildInteractiveRankChartHtml(series, CA.selectedWeek)}</div>
      </div>

      <div class="card" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Khối lượng công việc Ban Cán Sự (Bí thư / Sao đỏ lớp ${NP.esc(cls)})</strong>
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            ${[{ k: 'week', l: selWn > 0 ? CA.selectedWeek : 'Tuần' }, { k: 'semester', l: 'Học kì' }, { k: 'year', l: 'Cả năm' }, { k: 'day', l: 'Hôm nay' }]
              .map((it) => `<button type="button" class="v75-spot-chip ${CA.bcsRange === it.k ? 'v76-chip-on' : ''}" data-ca-bcs="${it.k}">${NP.esc(it.l)}</button>`).join('')}
          </div>
        </div>
        <div class="card-body" style="padding:10px 12px;">
          ${!bcsList.length ? `<div style="text-align:center; padding:14px; font-size:12.8px; color:var(--text-muted);">Chưa có lượt Ban Cán Sự nào trong khung <strong>${CA.bcsRange === 'day' ? 'Hôm nay' : (CA.bcsRange === 'week' ? CA.selectedWeek : 'đang chọn')}</strong>.${!classLogs.some((l) => !!getLogRecorder(l)) ? '<div style="margin-top:5px; font-size:11.6px;">(Nếu bảng Thi đua Chi đoàn đã có cột Người ghi/Ban cán sự, hãy cập nhật Cầu nối Đoàn trường <strong>V8.3.3</strong> và bấm <strong>Đồng bộ Thi đua Đoàn</strong> ở trên để kéo đủ dữ liệu!)</div>' : ''}${CA.bcsRange !== 'year' && classLogs.some((l) => !!getLogRecorder(l)) ? `<div style="margin-top:8px;"><button type="button" class="btn btn-soft btn-sm" id="btn-ca-bcs-all">Xem tổng hợp Cả năm (từ Tuần 10 đến nay) ›</button></div>` : ''}</div>` : `
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${bcsList.map((b) => {
                const pct = Math.max(8, Math.round((b.total / bcsMax) * 100));
                return `<div style="padding:8px 10px; border-radius:10px; background:var(--bg-main); border:1px solid var(--border);">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;"><strong style="font-size:13.2px;">${NP.icon('star', 'ico-xs')} ${NP.esc(b.name)}</strong><span style="font-size:12px; font-weight:800; color:var(--primary-hover);">${b.total} lượt <span style="color:#059669;">(+${b.plus})</span> <span style="color:#DC2626;">(-${b.minus})</span></span></div>
                  <div style="height:9px; border-radius:999px; background:#E2E8F0; overflow:hidden;"><div style="width:${pct}%; height:100%; background:linear-gradient(90deg,#07A4B5,#10B981); border-radius:999px;"></div></div>
                </div>`;
              }).join('')}
            </div>`}
        </div>
      </div>

      <div class="card">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Chi tiết Cộng / Trừ Học sinh lớp ${NP.esc(cls)} — ${CA.selectedWeek === 'ALL' ? 'Cả năm' : CA.selectedWeek} (${stuRows.length} em)</strong>
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            <button type="button" class="v75-spot-chip ${CA.stuFilter === 'all' ? 'v76-chip-on' : ''}" data-ca-sf="all">Tất cả (${logsForSelectedWeek.length})</button>
            <button type="button" class="v75-spot-chip ${CA.stuFilter === 'praise' ? 'v76-chip-on' : ''}" data-ca-sf="praise">${NP.icon('award', 'ico-xs')} Tuyên dương (${praiseCount})</button>
            <button type="button" class="v75-spot-chip ${CA.stuFilter === 'remind' ? 'v76-chip-on' : ''}" data-ca-sf="remind">${NP.icon('alert', 'ico-xs')} Cần nhắc nhở (${remindCount})</button>
          </div>
        </div>
        <div class="card-body" style="padding:8px;">
          ${!stuRows.length ? `<div style="text-align:center; padding:18px; font-size:13px; color:var(--text-muted);">Không có lượt ghi nhận nào trong nhóm lọc này (${CA.selectedWeek === 'ALL' ? 'Cả năm' : CA.selectedWeek}).</div>` : `
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Học sinh (Chạm xem 360°)</th><th style="text-align:center;">Cộng / Trừ</th><th>Nội dung chi tiết &amp; Người ghi</th></tr></thead>
              <tbody>
                ${stuRows.map((s) => `<tr data-ca-stu360="${NP.esc(s.vnedu)}" data-ca-stuname="${NP.esc(s.name)}" style="cursor:pointer;">
                  <td><strong style="color:var(--primary-hover);">${NP.esc(s.name)}</strong>${s.vnedu ? `<div class="code-mono" style="font-size:10.5px; color:var(--text-muted);">${NP.esc(s.vnedu)}</div>` : ''}</td>
                  <td style="text-align:center; white-space:nowrap;">${s.plus > 0 ? `<span class="badge badge-success" style="margin:1px;">+${fmtVn(s.plus)}</span>` : ''}${s.minus > 0 ? `<span class="badge badge-danger" style="margin:1px;">-${fmtVn(s.minus)}</span>` : ''}</td>
                  <td style="font-size:12.2px;">${s.items.slice(0, 5).map((it) => `<div style="margin-bottom:3px;"><strong>${NP.esc(it.week_label || it.log_date || '')}:</strong> ${NP.esc(it.description || '')} <span style="color:${isPositiveLog(it) ? '#059669' : '#DC2626'}; font-weight:800;">(${Number(it.points) > 0 ? '+' : ''}${it.points})</span>${it.recorder ? ` <em style="color:var(--text-muted);">— ${NP.esc(it.recorder)}</em>` : ''}</div>`).join('')}</td>
                </tr>`).join('')}
              </tbody>
            </table></div>`}
        </div>
      </div>`;

    const clsSel = document.getElementById('ca-cls-sel'); if (clsSel) clsSel.onchange = () => { CA.gvcnClass = clsSel.value; CA.activePointWeek = ''; renderHomeroomDashboard(container); };
    const wkSel = document.getElementById('ca-wk-sel'); if (wkSel) wkSel.onchange = () => { CA.selectedWeek = wkSel.value; CA.activePointWeek = wkSel.value === 'ALL' ? '' : wkSel.value; renderHomeroomDashboard(container); };
    container.querySelectorAll('[data-ca-bcs]').forEach((b) => { b.onclick = () => { CA.bcsRange = b.dataset.caBcs; renderHomeroomDashboard(container); }; });
    const bBcsAll = document.getElementById('btn-ca-bcs-all'); if (bBcsAll) bBcsAll.onclick = () => { CA.bcsRange = 'year'; renderHomeroomDashboard(container); };
    container.querySelectorAll('[data-ca-sf]').forEach((b) => { b.onclick = () => { CA.stuFilter = b.dataset.caSf; renderHomeroomDashboard(container); }; });

    container.querySelectorAll('[data-ca-pt]').forEach((g) => {
      g.addEventListener('mouseenter', () => {
        const pt = series.find((x) => x.weekLabel === g.dataset.caPt), pop = document.getElementById('v80-ca-popover');
        if (!pt || !pop) return;
        const dIco = pt.deltaRank > 0 ? C_SVG.up : (pt.deltaRank < 0 ? C_SVG.down : C_SVG.flat);
        const dTxt = pt.deltaRank > 0 ? `<span style="color:#059669;">Tăng +${pt.deltaRank} hạng so với tuần trước</span>` : (pt.deltaRank < 0 ? `<span style="color:#DC2626;">Giảm ${Math.abs(pt.deltaRank)} hạng so với tuần trước</span>` : `<span style="color:#D97706;">Giữ vững Hạng ${pt.rank}</span>`);
        pop.innerHTML = `<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;"><div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">${C_SVG.trophy} <strong style="font-size:14.2px;">${NP.esc(pt.weekLabel)}</strong>${pt.dateShort ? `<span class="badge badge-gray" style="font-size:11px;">${NP.icon('calendar', 'ico-xs')} ${NP.esc(pt.dateShort)}</span>` : ''}<span class="badge badge-teal" style="font-size:12px; font-weight:900;">Hạng ${pt.rank}/${pt.totalCls}</span><span class="badge badge-warm" style="font-size:12px; font-weight:900;">Điểm: ${fmtVn(pt.score)}</span></div><div style="display:inline-flex; align-items:center; gap:5px; font-size:12.2px; font-weight:800;">${dIco} ${dTxt}</div></div><div style="display:flex; gap:12px; flex-wrap:wrap; margin-top:6px; font-size:12.2px; font-weight:700;"><span style="color:#059669;">▲ Tổng cộng: <strong>+${fmtVn(pt.plusPts)}đ</strong> (${pt.plusCnt} lượt)</span><span style="color:#DC2626;">▼ Tổng trừ: <strong>-${fmtVn(pt.minusPts)}đ</strong> (${pt.minusCnt} lượt)</span><span style="color:var(--text-muted);">Chạm để lọc chi tiết ${NP.esc(pt.weekLabel)}</span></div>`;
      });
      g.addEventListener('click', () => { CA.selectedWeek = g.dataset.caPt; CA.activePointWeek = g.dataset.caPt; renderHomeroomDashboard(container); });
    });

    const bSyncDoan = document.getElementById('btn-ca-sync-doan');
    if (bSyncDoan) bSyncDoan.onclick = () => {
      if (NP.Ecosystem?.state) NP.Ecosystem.state.adminSubTab = 'conduct';
      NP.state.teacherTab = 'admin';
      NP.renderTeacherShell?.();
    };
    const bExt = document.getElementById('btn-ca-open-doan');
    if (bExt) bExt.onclick = () => window.open(doanUrl || DEFAULT_DOAN_PORTAL, '_blank', 'noopener,noreferrer');

    container.querySelectorAll('[data-ca-stu360]').forEach((tr) => {
      tr.onclick = () => { if (tr.dataset.caStu360 && NP.Profile360?.openStudent360Modal) NP.Profile360.openStudent360Modal(tr.dataset.caStu360, { full_name: tr.dataset.caStuname, class_code: cls }); };
    });

    const buildReportBodyHtml = () => `<p><strong>Chi đoàn:</strong> ${NP.esc(cls)} · <strong>GVCN:</strong> ${NP.esc(toTitle(mySt.homeroom_teacher || ''))} · <strong>Kỳ báo cáo:</strong> ${NP.esc(CA.selectedWeek === 'ALL' ? 'Cả năm' : CA.selectedWeek)} ${selRange?.full ? `(${selRange.full})` : ''}</p>
      <p><strong>Thứ hạng:</strong> ${NP.esc(kpiRankTxt)} · <strong>Điểm thi đua:</strong> ${kpiScoreVal} · <strong>Tuyên dương:</strong> ${praiseCount} lượt · <strong>Cần nhắc nhở:</strong> ${remindCount} lượt</p>
      <table><thead><tr><th>STT</th><th>Học sinh</th><th>Cộng</th><th>Trừ</th><th>Nội dung chi tiết</th></tr></thead><tbody>
        ${stuRows.length ? stuRows.map((s, i) => `<tr><td style="text-align:center;">${i + 1}</td><td><strong>${NP.esc(s.name)}</strong></td><td style="text-align:center;">${s.plus ? '+' + fmtVn(s.plus) : ''}</td><td style="text-align:center;">${s.minus ? '-' + fmtVn(s.minus) : ''}</td><td>${s.items.map((it) => `${NP.esc(it.week_label || '')}: ${NP.esc(it.description)} (${it.points})`).join('<br/>')}</td></tr>`).join('') : '<tr><td colspan="5" style="text-align:center;">Không có ghi nhận nào</td></tr>'}
      </tbody></table>`;
    const buildZaloSummary = () => {
      const lines = [`🚩 BÁO CÁO THI ĐUA CHI ĐOÀN ${cls} — ${CA.selectedWeek === 'ALL' ? 'TỔNG HỢP' : CA.selectedWeek.toUpperCase()}${selRange?.short ? ` (${selRange.short})` : ''}`, `🏆 Thứ hạng: ${kpiRankTxt} · Điểm: ${kpiScoreVal}`, `✨ Tuyên dương: ${praiseCount} lượt · ⚠ Cần nhắc nhở: ${remindCount} lượt`];
      const praised = stuRows.filter((s) => s.plus > 0).slice(0, 8), reminded = stuRows.filter((s) => s.minus > 0).slice(0, 8);
      if (praised.length) { lines.push('', '🌟 TUYÊN DƯƠNG:'); praised.forEach((s) => lines.push(`• ${s.name} (+${fmtVn(s.plus)}đ)`)); }
      if (reminded.length) { lines.push('', '📌 CẦN NHẮC NHỞ KHẮC PHỤC:'); reminded.forEach((s) => lines.push(`• ${s.name} (-${fmtVn(s.minus)}đ): ${s.items[0]?.description || ''}`)); }
      return lines.join('\n');
    };

    document.getElementById('btn-ca-pdf').onclick = () => NP.UniversalExporter?.exportPdfA4({ filename: `BaoCao_ThiDua_${cls}_${CA.selectedWeek}`, title: `BÁO CÁO THI ĐUA CHI ĐOÀN ${cls}`, subtitle: `${CA.selectedWeek === 'ALL' ? 'Tổng hợp năm học' : CA.selectedWeek}`, bodyHtml: buildReportBodyHtml() });
    document.getElementById('btn-ca-doc').onclick = () => NP.UniversalExporter?.exportWordDoc({ filename: `BaoCao_ThiDua_${cls}_${CA.selectedWeek}`, title: `BÁO CÁO THI ĐUA CHI ĐOÀN ${cls}`, subtitle: `${CA.selectedWeek === 'ALL' ? 'Tổng hợp năm học' : CA.selectedWeek}`, bodyHtml: buildReportBodyHtml() });
    document.getElementById('btn-ca-xls').onclick = () => NP.UniversalExporter?.exportExcel({
      filename: `ThiDua_${cls}_${CA.selectedWeek.replace(/\s+/g, '')}`,
      sheets: [
        { name: 'ChiTiet_HocSinh', rows: stuRows.map((s, i) => ({ 'STT': i + 1, 'Mã vnEdu': s.vnedu, 'Họ và tên': s.name, 'Điểm cộng': s.plus, 'Điểm trừ': s.minus, 'Chi tiết': s.items.map((x) => `${x.week_label}: ${x.description} (${x.points})`).join(' | ') })) },
        { name: 'BanCanSu', rows: bcsList.map((b, i) => ({ 'STT': i + 1, 'Ban Cán Sự': b.name, 'Tổng lượt': b.total, 'Cộng': b.plus, 'Trừ': b.minus })) }
      ]
    });
    document.getElementById('btn-ca-zalo').onclick = () => NP.UniversalExporter?.copyZalo(buildZaloSummary());
    document.getElementById('btn-ca-share').onclick = () => NP.UniversalExporter?.shareNative({ title: `Báo cáo Thi đua ${cls}`, text: buildZaloSummary() });
  }

  async function preloadStudentOfficerBadge() {
    if (NP.state?.session?.role !== 'student') return null;
    try {
      const r = await NP.rpc('rpc_v80_student_conduct_analytics', { p_token: NP.state.session.token }, 9000);
      if (r && r.ok) { CA.studentOfficer = { role_title: r.role_title || '', count: (r.officer_logs || []).length }; return CA.studentOfficer; }
    } catch (e) {}
    return CA.studentOfficer;
  }
  function getStudentOfficer() { return CA.studentOfficer; }

  async function renderStudentConductPro(container) {
    if (!container) return;
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Thi đua Chi đoàn &amp; Rèn luyện của em...</p></div></div>`;
    let data = null;
    try { data = await NP.rpc('rpc_v80_student_conduct_analytics', { p_token: NP.state.session.token }, 12000); }
    catch (err) {
      if (NP.TkbConduct?.renderStudentConduct) return NP.TkbConduct.renderStudentConduct(container);
      container.innerHTML = `<div class="card"><div class="empty-state"><p>${NP.esc(err.message)}</p></div></div>`;
      return;
    }

    const cls = data.class_code || '', allSt = data.all_standings || [];
    const mySt = allSt.find((s) => String(s.class_code || '').toUpperCase() === cls) || {};
    const myLogs = data.my_logs || [], offLogs = data.officer_logs || [], myAppeals = data.my_appeals || [];
    const week1Iso = data.week1_start_date || DEFAULT_WEEK1_ISO;
    const doanUrl = data.doan_portal_url || DEFAULT_DOAN_PORTAL;

    const series = buildClassWeeklySeries(allSt, cls, myLogs, week1Iso);
    const latest = series[series.length - 1];
    CA.studentOfficer = { role_title: data.role_title || '', count: offLogs.length };

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Thi đua Chi đoàn ${NP.esc(cls)} &amp; Rèn luyện Cá nhân</h1>
          <p class="page-sub">GVCN: <strong>${NP.esc(toTitle(mySt.homeroom_teacher || ''))}</strong>${data.role_title ? ` · <span class="badge badge-warm">${NP.icon('star', 'ico-xs')} ${NP.esc(data.role_title)} (${offLogs.length} lượt đã nhập)</span>` : ''}</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-sc-appeal">${NP.icon('bell', 'ico-sm')} Gửi Khiếu nại</button>
      </div>
      <div class="v66-kpi-row" style="margin-bottom:12px;">
        <div class="v66-kpi-card"><div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('award', 'ico-sm')}</span><strong class="v66-kpi-num">${latest ? `H${latest.rank}/${latest.totalCls}` : (mySt.hk1_rank || '—')}</strong></div><div class="v66-kpi-lbl">${latest ? `${latest.weekLabel} (${latest.dateShort})` : 'Hạng Chi đoàn'}</div></div>
        <div class="v66-kpi-card"><div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('chart', 'ico-sm')}</span><strong class="v66-kpi-num">${fmtVn(mySt.hk1_avg || latest?.score)}</strong></div><div class="v66-kpi-lbl">Điểm TB HK1 · ${NP.esc(mySt.hk1_rating || '')}</div></div>
        <div class="v66-kpi-card"><div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('fileText', 'ico-sm')}</span><strong class="v66-kpi-num">${myLogs.length}</strong></div><div class="v66-kpi-lbl">Ghi nhận riêng em</div></div>
      </div>
      <div class="card" style="margin-bottom:12px;">
        <div class="card-header"><strong>Đồ thị Xếp hạng Chi đoàn ${NP.esc(cls)} qua các tuần</strong><span class="badge badge-teal">${series.length} tuần</span></div>
        <div class="card-body" style="padding:10px 12px;">${buildInteractiveRankChartHtml(series, 'ALL')}</div>
      </div>
      <div class="card">
        <div class="card-header"><strong>Nhật ký Cộng / Trừ Rèn luyện của riêng em (${myLogs.length} lượt)</strong><span class="badge badge-gray">${NP.icon('lock', 'ico-xs')} Riêng tư</span></div>
        <div class="card-body" style="padding:8px;">
          ${!myLogs.length ? `<div class="empty-state" style="padding:20px;"><p style="font-size:13px; color:var(--text-muted);">Em chưa có lượt cộng hoặc trừ điểm nề nếp nào. Tiếp tục phát huy nhé!</p></div>` : `
            <div class="table-wrap"><table class="data-table"><thead><tr><th>Tuần / Ngày</th><th>Nội dung ghi nhận</th><th style="text-align:center;">Điểm</th></tr></thead><tbody>
              ${myLogs.map((l) => `<tr><td style="white-space:nowrap;"><strong>${NP.esc(l.week_label || '')}</strong><div style="font-size:11px; color:var(--text-muted);">${NP.esc(l.log_date || '')}</div></td><td>${NP.esc(l.description || '')}${l.recorder ? `<div style="font-size:11px; color:var(--text-muted);">Ghi nhận: ${NP.esc(l.recorder)}</div>` : ''}</td><td style="text-align:center;"><span class="badge ${isPositiveLog(l) ? 'badge-success' : 'badge-danger'}">${Number(l.points) > 0 ? '+' : ''}${l.points}</span></td></tr>`).join('')}
            </tbody></table></div>`}
        </div>
      </div>
      ${myAppeals.length ? `<div class="card" style="margin-top:12px;"><div class="card-header"><strong>Khiếu nại của em (${myAppeals.length})</strong></div><div class="card-body" style="padding:8px; display:flex; flex-direction:column; gap:6px;">${myAppeals.map((a) => `<div style="padding:8px 10px; border-radius:10px; background:var(--bg-main); border:1px solid var(--border); font-size:12.4px;"><div style="display:flex; justify-content:space-between;"><strong>${NP.esc(a.week_label || a.appeal_code || '')}</strong><span class="badge ${a.status === 'approved' ? 'badge-success' : (a.status === 'rejected' ? 'badge-danger' : 'badge-warm')}">${a.status === 'approved' ? 'Đã chấp nhận' : (a.status === 'rejected' ? 'Từ chối' : 'Đang xem xét')}</span></div><div style="margin-top:3px;">${NP.esc(a.student_message || '')}</div>${a.admin_reply ? `<div style="margin-top:3px; color:var(--primary-hover);"><strong>Phản hồi Đoàn trường:</strong> ${NP.esc(a.admin_reply)}</div>` : ''}</div>`).join('')}</div></div>` : ''}`;

    const bAp = document.getElementById('btn-sc-appeal');
    if (bAp) bAp.onclick = () => { if (NP.TkbConduct?.openStudentAppealModal) NP.TkbConduct.openStudentAppealModal(() => renderStudentConductPro(container)); };
    const bExt = document.getElementById('btn-ca-open-doan');
    if (bExt) bExt.onclick = () => window.open(doanUrl || DEFAULT_DOAN_PORTAL, '_blank', 'noopener,noreferrer');
    container.querySelectorAll('[data-ca-pt]').forEach((g) => { g.addEventListener('click', () => { CA.activePointWeek = g.dataset.caPt; renderStudentConductPro(container); }); });
  }

  async function renderAdminConductPro(container) {
    if (NP.TkbConduct?.renderAdminConductTab) return NP.TkbConduct.renderAdminConductTab(container);
    return renderHomeroomDashboard(container);
  }

  NP.ConductAnalytics = {
    version: 'V8.3.3', state: CA, getWeekDateRange, preloadStudentOfficerBadge, getStudentOfficer,
    renderHomeroomDashboard, renderStudentConductPro, renderAdminConductPro,
    clearCache: () => { CA.studentOfficer = null; CA.lastHrData = null; CA.activePointWeek = ''; }
  };
})();
