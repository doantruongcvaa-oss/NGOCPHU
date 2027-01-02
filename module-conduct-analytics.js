// =====================================================================
// NGỌC PHÚ PHYSICS — V8.5 Pro: module-conduct-analytics.js
// TRUNG TÂM THI ĐUA CHI ĐOÀN HỢP NHẤT 12 SHEET (V39.5 / V39.7 YOUTH PULSE):
// 1. BXH 25 Chi đoàn (Tuần 1..35 · HK1 · HK2 · Cả Năm) cho MỌI GV & 1.045 HS
// 2. Biểu đồ Cột ngang SVG 25 Chi đoàn + Biểu đồ Đường Biến động Thứ hạng SVG
//    tương thích 100% 6 chủ đề giao diện + Huy hiệu Tăng/Giảm hạng so với tuần trước
// 3. Ghi chú động viên khích lệ tự động (từ THU_VIEN_TAM_LY_HOC_DUONG)
// 4. 5 Tab hợp nhất: BXH & Tiến bộ · Báo cáo Ngày & Cộng/Trừ · Xếp loại Tiết học (PA1) ·
//    Sao đỏ & Ban Cán Sự (tự gộp kiêm nhiệm từ AUDIT_LOG) · Khiếu nại & Xin về
// 5. Nút Vector SVG Tải BXH (PDF A4 / Excel) + Mở Hệ thống Thi đua gốc + Đồng bộ 12 Sheet
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const DEFAULT_WEEK1_ISO = '2026-09-07';
  const DEFAULT_DOAN_PORTAL = 'https://script.google.com/macros/s/AKfycbyva-bKyTZne9bCjjFqT-T00N4spYTqDqEH5iaoF4eSOXVxoqWOa8iILPC-Zi76u4ZCxg/exec';

  const CA = {
    activeTab: 'bxh',
    selectedClass: '',
    periodMode: 'week',
    selectedWeek: '',
    stuFilter: 'all',
    officerScope: 'all',
    officerPeriod: 'all',
    lessonFilter: 'ALL',
    appealScope: 'all',
    appealWeekFilter: 'all',
    bxhSearch: '',
    studentOfficer: null,
    data: null
  };

  function computeOfficialRatingV863(rank, score, rawRating) {
    if (rawRating && String(rawRating).trim()) return String(rawRating).trim();
    const sc = Number(score) || 0, rk = Number(rank) || 25;
    if (rk <= 5 && sc >= 380) return 'Hoàn thành xuất sắc nhiệm vụ';
    if (sc >= 300) return 'Hoàn thành tốt nhiệm vụ';
    return 'Hoàn thành nhiệm vụ';
  }
  function getExcludedWeeksMap(unified) {
    const raw = (unified && unified.excluded_weeks && typeof unified.excluded_weeks === 'object') ? unified.excluded_weeks : { 17: 'Kiểm tra đánh giá cuối HK1' };
    const out = {};
    Object.entries(raw).forEach(([k, v]) => { const n = parseWeekNum(k); if (n > 0) out[n] = String(v || 'Tuần kiểm tra đánh giá'); });
    return out;
  }
  function getWeekExpectedSessionsMap(unified) {
    const raw = (unified && unified.week_expected_sessions && typeof unified.week_expected_sessions === 'object') ? unified.week_expected_sessions : { 16: 4 };
    const out = {};
    Object.entries(raw).forEach(([k, v]) => { const n = parseWeekNum(k), s = Number(v); if (n > 0 && s >= 2 && s <= 6) out[n] = s; });
    return out;
  }
  function buildMicroErrorPillsHtml(eb) {
    if (!eb || typeof eb !== 'object') return '';
    const kp = Number(eb.vangKP || 0), late = Number(eb.diTre || 0), cp = Number(eb.vangCP || 0);
    const other = Number(eb.tacPhong || 0) + Number(eb.noiQuy || 0) + Number(eb.atgtNang || 0) + Number(eb.khac || 0);
    const tags = [];
    if (kp > 0) tags.push(`<span class="v863-err-tag is-kp">KP/BT: ${kp}</span>`);
    if (late > 0) tags.push(`<span class="v863-err-tag is-late">Trễ: ${late}</span>`);
    if (cp > 0) tags.push(`<span class="v863-err-tag is-cp">CP: ${cp}</span>`);
    if (other > 0) tags.push(`<span class="v863-err-tag is-other">Khác: ${other}</span>`);
    if (!tags.length) return '';
    return `<div class="v863-err-strip">${tags.join('')}</div>`;
  }

  const SVG_V85 = {
    up: `<svg class="v85-svg-tri" viewBox="0 0 12 12" aria-hidden="true"><polygon points="6,1.8 11.2,10.2 0.8,10.2" fill="currentColor"/></svg>`,
    down: `<svg class="v85-svg-tri" viewBox="0 0 12 12" aria-hidden="true"><polygon points="0.8,1.8 11.2,1.8 6,10.2" fill="currentColor"/></svg>`,
    same: `<svg class="v85-svg-tri" viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="5.1" width="8" height="1.8" rx="0.9" fill="currentColor"/></svg>`,
    ext: `<svg class="ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
    barchart: `<svg class="ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="12" width="4" height="9" rx="1"/><rect x="10" y="7" width="4" height="14" rx="1"/><rect x="17" y="3" width="4" height="18" rx="1"/></svg>`
  };

  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmtVn(n) { return (n === null || n === undefined || isNaN(Number(n))) ? '—' : String(Math.round(Number(n) * 10) / 10).replace('.', ','); }
  function parseWeekNum(lbl) { const m = String(lbl || '').match(/(\d+)/); return m ? parseInt(m[1], 10) : 0; }
  function parseRankNum(raw) { const m = String(raw || '').match(/(\d+)/); return m ? parseInt(m[1], 10) : null; }
  function toTitle(s) { return NP.ExamOps?.toTitleCaseVi ? NP.ExamOps.toTitleCaseVi(s) : String(s || '').trim(); }
  function normVi(s) { return NP.removeAccents ? NP.removeAccents(String(s || '')).toLowerCase().trim() : String(s || '').toLowerCase().trim(); }

  function getWeekDateRange(weekNum, week1Iso = DEFAULT_WEEK1_ISO) {
    const wn = Number(weekNum) || 0;
    if (wn <= 0) return null;
    const p = String(week1Iso || DEFAULT_WEEK1_ISO).slice(0, 10).split('-').map(Number);
    const mon = new Date(p[0] || 2026, (p[1] || 9) - 1, (p[2] || 7) + (wn - 1) * 7);
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    const f = (d) => `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`;
    return { short: `${f(mon)} – ${f(sun)}`, full: `${f(mon)}/${mon.getFullYear()} – ${f(sun)}/${sun.getFullYear()}` };
  }

  function parseLogDateIso(raw) {
    const s = String(raw || '').trim();
    const mIso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (mIso) return `${mIso[1]}-${pad2(mIso[2])}-${pad2(mIso[3])}`;
    const mVn = s.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
    if (mVn) return `${mVn[3]}-${pad2(mVn[2])}-${pad2(mVn[1])}`;
    return '';
  }

  function inferLogWeekNum(l, week1Iso = DEFAULT_WEEK1_ISO) {
    const byLbl = parseWeekNum(l?.week_label || l?.week);
    if (byLbl > 0) return byLbl;
    const dIso = parseLogDateIso(l?.log_date || l?.date);
    if (!dIso) return 0;
    const p0 = String(week1Iso || DEFAULT_WEEK1_ISO).slice(0, 10).split('-').map(Number);
    const p1 = dIso.split('-').map(Number);
    const diffDays = Math.floor((new Date(p1[0], (p1[1] || 1) - 1, p1[2] || 1) - new Date(p0[0] || 2026, (p0[1] || 9) - 1, p0[2] || 7)) / 86400000);
    return (diffDays >= 0 && diffDays < 300) ? (Math.floor(diffDays / 7) + 1) : 0;
  }

  function getLogRecorder(l) { return String(l?.recorder || l?.recorder_name || l?.officer_name || l?.created_by || '').trim(); }
  function isPositiveLog(l) { const pts = Number(l.points) || 0, cat = String(l.category || '').toLowerCase(); return pts > 0 || cat === 'plus' || cat === 'recover'; }
  function isNegativeLog(l) { const pts = Number(l.points) || 0, cat = String(l.category || '').toLowerCase(); return pts < 0 || cat === 'minus'; }

  function readWeeklyCell(weeklyJson, wn) {
    if (!weeklyJson || typeof weeklyJson !== 'object') return null;
    for (const [k, v] of Object.entries(weeklyJson)) {
      if (parseWeekNum(k) !== wn) continue;
      if (v && typeof v === 'object') {
        const sc = Number(v.score);
        if (!isNaN(sc)) return {
          score: sc, rank: v.rank ? Number(v.rank) : null,
          rating: v.rating || '', plus: Number(v.plus || 0), minus: Number(v.minus || 0),
          lessons: Number(v.lessons || 0), lesson_note: v.lesson_note || '',
          bonus100: Number(v.bonus100 || 0), err_buckets: v.err_buckets || null
        };
      } else if (v !== null && v !== undefined && String(v).trim() !== '' && String(v).trim() !== '-') {
        const rawS = String(v).replace(/\n/g, ' ').trim();
        const mH = rawS.match(/h[ạa]ng\s*(\d+)\s*\(\s*([0-9.,\-]+)/i);
        if (mH) {
          const sc = parseFloat(mH[2].replace(',', '.'));
          if (!isNaN(sc)) return { score: sc, rank: parseInt(mH[1], 10) };
        }
        const num = parseFloat(rawS.replace(',', '.'));
        if (!isNaN(num)) return { score: num, rank: null };
      }
    }
    return null;
  }
  function sortLogsNewestFirst(arr) {
    return (arr || []).slice().sort((a, b) => {
      const da = parseLogDateIso(a?.log_date || a?.date || ''), db = parseLogDateIso(b?.log_date || b?.date || '');
      if (da !== db) return db.localeCompare(da);
      return (parseWeekNum(b?.week_label) - parseWeekNum(a?.week_label)) || (Number(b?.id) || 0) - (Number(a?.id) || 0);
    });
  }
  function getAll35WeeksWithDataFlags(allStandings, logs = [], week1Iso = DEFAULT_WEEK1_ISO) {
    const activeSet = new Set(getAvailableWeeks(allStandings, logs, week1Iso));
    const list = [];
    for (let w = 1; w <= 35; w++) list.push({ wn: w, hasData: activeSet.has(w) });
    return { activeWeeks: [...activeSet].sort((a, b) => b - a), all35: list };
  }

  function getAvailableWeeks(allStandings, logs = [], week1Iso = DEFAULT_WEEK1_ISO) {
    const set = new Set();
    (allStandings || []).forEach((st) => {
      Object.keys(st.weekly_json || {}).forEach((k) => { const n = parseWeekNum(k); if (n > 0) set.add(n); });
      const cw = parseWeekNum(st.current_week); if (cw > 0) set.add(cw);
    });
    (logs || []).forEach((l) => { const n = inferLogWeekNum(l, week1Iso); if (n > 0) set.add(n); });
    return [...set].sort((a, b) => b - a);
  }

  function buildRankedStandings(allStandings, mode, weekNum) {
    const weeksAsc = getAvailableWeeks(allStandings).sort((a, b) => a - b);
    const prevWeekNum = mode === 'week' ? (weeksAsc.filter((w) => w < weekNum).slice(-1)[0] || 0) : 0;

    const prevRankMap = new Map();
    if (prevWeekNum > 0) {
      const prevArr = (allStandings || []).map((st) => {
        const cell = readWeeklyCell(st.weekly_json, prevWeekNum);
        return cell ? { cls: st.class_code, score: cell.score, explicitRank: cell.rank } : null;
      }).filter(Boolean).sort((a, b) => (a.explicitRank && b.explicitRank) ? (a.explicitRank - b.explicitRank) : (b.score - a.score));
      prevArr.forEach((p, idx) => prevRankMap.set(p.cls, p.explicitRank || (idx + 1)));
    }

    const rows = (allStandings || []).map((st) => {
      let score = null, explicitRank = null, rating = '';
      if (mode === 'hk1') {
        score = st.hk1_avg !== null && st.hk1_avg !== undefined ? Number(st.hk1_avg) : null;
        explicitRank = parseRankNum(st.hk1_rank); rating = st.hk1_rating || '';
      } else if (mode === 'hk2') {
        score = st.hk2_avg !== null && st.hk2_avg !== undefined ? Number(st.hk2_avg) : null;
        explicitRank = parseRankNum(st.hk2_rank); rating = st.hk2_rating || '';
      } else if (mode === 'year') {
        score = st.year_avg !== null && st.year_avg !== undefined ? Number(st.year_avg) : (st.hk1_avg != null ? Number(st.hk1_avg) : null);
        explicitRank = parseRankNum(st.year_rank || st.hk1_rank); rating = st.year_rating || st.hk1_rating || '';
      } else {
        const cell = readWeeklyCell(st.weekly_json, weekNum);
        if (cell) { score = cell.score; explicitRank = cell.rank; if (cell.rating) rating = cell.rating; st._wkMeta = cell; }
        else if (parseWeekNum(st.current_week) === weekNum && st.current_score != null) score = Number(st.current_score);
      }
      const wm = (mode === 'week' && st._wkMeta) ? st._wkMeta : null;
      return {
        class_code: String(st.class_code || '').toUpperCase(),
        gvcn: toTitle(st.homeroom_teacher || ''),
        student_count: Number(st.student_count) || 0,
        score, explicitRank, rating,
        plus: wm ? wm.plus : 0, minus: wm ? wm.minus : 0,
        lessons: wm ? wm.lessons : 0, lesson_note: wm ? wm.lesson_note : '',
        bonus100: wm ? wm.bonus100 : 0, err_buckets: wm ? wm.err_buckets : null,
        raw: st
      };
    }).filter((r) => r.score !== null && !isNaN(r.score));

    rows.sort((a, b) => {
      if (a.explicitRank && b.explicitRank && a.explicitRank !== b.explicitRank) return a.explicitRank - b.explicitRank;
      return b.score - a.score || a.class_code.localeCompare(b.class_code);
    });

    rows.forEach((r, idx) => {
      r.rank = r.explicitRank || (idx + 1);
      const pr = prevRankMap.get(r.class_code);
      r.prevRank = pr || null;
      r.delta = pr ? (pr - r.rank) : 0;
    });
    return { rows, prevWeekNum };
  }

  function buildClassWeeklySeries(allStandings, classCode, classLogs, week1Iso) {
    const cls = String(classCode || '').toUpperCase();
    const weeksAsc = getAvailableWeeks(allStandings, classLogs, week1Iso).sort((a, b) => a - b);
    const pts = [];
    weeksAsc.forEach((wn) => {
      const mySt = (allStandings || []).find((s) => String(s.class_code || '').toUpperCase() === cls);
      const cell = mySt ? readWeeklyCell(mySt.weekly_json, wn) : null;
      if (!cell) return;
      let rank = cell.rank;
      if (!rank) {
        const scores = (allStandings || []).map((s) => {
          const c = readWeeklyCell(s.weekly_json, wn);
          return c ? { cls: String(s.class_code).toUpperCase(), sc: c.score } : null;
        }).filter(Boolean).sort((a, b) => b.sc - a.sc);
        const found = scores.findIndex((x) => x.cls === cls);
        rank = found >= 0 ? (found + 1) : 13;
      }
      const wkLogs = (classLogs || []).filter((l) => inferLogWeekNum(l, week1Iso) === wn);
      let plusPts = 0, minusPts = 0, plusCnt = 0, minusCnt = 0;
      wkLogs.forEach((l) => {
        const p = Number(l.points) || 0;
        if (isPositiveLog(l)) { plusPts += Math.abs(p); plusCnt++; }
        else if (isNegativeLog(l)) { minusPts += Math.abs(p); minusCnt++; }
      });
      const range = getWeekDateRange(wn, week1Iso);
      pts.push({ weekNum: wn, week: `Tuần ${wn}`, dateShort: range?.short || '', rank, score: cell.score, plusPts, minusPts, plusCnt, minusCnt });
    });
    pts.forEach((p, i) => { p.delta = i > 0 ? (pts[i - 1].rank - p.rank) : 0; });
    return pts;
  }

  function buildEncouragementMessage(classRow, psychLib) {
    if (!classRow) return { title: 'Ghi nhận Thi đua Chi đoàn', text: 'Hãy giữ vững tinh thần đoàn kết, chuyên cần và kỷ luật tích cực để tạo nên môi trường Trường học Hạnh phúc!', tone: 'teal' };
    const r = classRow.rank, d = classRow.delta || 0;
    const lib = Array.isArray(psychLib) ? psychLib : [];
    const pickLib = (rx) => {
      const hit = lib.find((x) => rx.test(`${x.group} ${x.situation} ${x.message}`));
      return hit ? String(hit.message || '').replace(/^[\u{1F300}-\u{1FAFF}\u2600-\u27BF]\uFE0F?\s*/u, '') : '';
    };
    if (r <= 3) {
      return {
        tone: 'success',
        title: `Tuyên dương Top ${r} toàn trường — Chi đoàn ${classRow.class_code}`,
        text: pickLib(/xuất sắc|tự hào|kiểu mẫu/i) || `Chi đoàn ${classRow.class_code} đạt Hạng ${r} (${fmtVn(classRow.score)}đ)${d > 0 ? `, bứt phá tăng ${d} bậc so với tuần trước` : ''}! Tập thể duy trì nền nếp và tinh thần học tập rất đáng tự hào.`
      };
    }
    if (d >= 3) {
      return {
        tone: 'success',
        title: `Bứt phá ấn tượng (+${d} bậc) — Chi đoàn ${classRow.class_code}`,
        text: `Chúc mừng Chi đoàn ${classRow.class_code} đã tăng liền ${d} bậc lên Hạng ${r} (${fmtVn(classRow.score)}đ)! Sự đồng lòng của tập thể và Ban Cán Sự đang mang lại kết quả rất tích cực.`
      };
    }
    if (r <= 12) {
      return {
        tone: 'teal',
        title: `Phong độ ổn định (Hạng ${r}) — Chi đoàn ${classRow.class_code}`,
        text: `Chi đoàn ${classRow.class_code} đang giữ nhóm dẫn đầu với ${fmtVn(classRow.score)}đ. Duy trì 100% tiết Tốt và chuyên cần buổi sáng để bứt phá vào Top 5 tuần tới nhé!`
      };
    }
    return {
      tone: 'warm',
      title: `Động viên & Đồng hành cùng Chi đoàn ${classRow.class_code} (Hạng ${r})`,
      text: `Mỗi tuần học mới là một cơ hội làm mới bảng điểm! Chi đoàn ${classRow.class_code} hãy rà lại chuyên cần đầu giờ, tích cực tham gia Đoàn viên chung sức (+15đ–20đ) để bứt hạng mạnh mẽ trong tuần tiếp theo nhé.`
    };
  }

  function renderDeltaBadgeHtml(delta) {
    if (!delta) return `<span class="v85-delta is-same" title="Giữ nguyên thứ hạng">${SVG_V85.same}<span>0</span></span>`;
    if (delta > 0) return `<span class="v85-delta is-up" title="Tăng ${delta} bậc">${SVG_V85.up}<span>${delta}</span></span>`;
    return `<span class="v85-delta is-down" title="Giảm ${Math.abs(delta)} bậc">${SVG_V85.down}<span>${Math.abs(delta)}</span></span>`;
  }

  function build25ClassBarChartSvg(rankedRows, highlightCls) {
    if (!rankedRows.length) return `<div style="text-align:center; padding:18px; color:var(--text-muted); font-size:12.5px;">Chưa có dữ liệu điểm xếp hạng cho kỳ này.</div>`;
    const maxSc = Math.max(100, ...rankedRows.map((r) => Math.max(0, Number(r.score) || 0)));

    const rowsHtml = rankedRows.map((r) => {
      const pct = Math.max(6, Math.min(100, Math.round((Math.max(0, r.score) / maxSc) * 100)));
      const isMe = r.class_code === highlightCls;
      const tierCls = isMe ? 'is-me' : (r.rank <= 5 ? 'is-top5' : (r.rank <= 15 ? 'is-mid' : 'is-low'));
      const rkCls = r.rank === 1 ? 'rk-1' : (r.rank === 2 ? 'rk-2' : (r.rank === 3 ? 'rk-3' : (r.rank <= 5 ? 'rk-top5' : '')));
      return `
        <div class="v861-bar-item ${tierCls}" data-pick-cls="${NP.esc(r.class_code)}" role="button" tabindex="0" title="Chạm xem biến động tuần lớp ${NP.esc(r.class_code)}">
          <span class="v861-rk-pill ${rkCls}">#${r.rank}</span>
          <span class="v861-cls-code">${NP.esc(r.class_code)}</span>
          <div class="v861-track"><div class="v861-fill ${tierCls}" style="width:${pct}%;"></div></div>
          <span class="v861-score">${fmtVn(r.score)}đ</span>
          <span class="v861-delta-col">${renderDeltaBadgeHtml(r.delta)}</span>
        </div>`;
    }).join('');

    return `
      <div class="v861-barchart-list">${rowsHtml}</div>
      <div class="v861-chart-legend">
        <span><span class="v832-dot is-green"></span>Top 1–5</span>
        <span><span class="v832-dot is-blue"></span>Hạng 6–15</span>
        <span><span class="v832-dot is-orange"></span>Hạng 16–25</span>
        <span class="v861-leg-hint">Chạm lớp xem biểu đồ tuần</span>
      </div>`;
  }

  function buildInteractiveRankChartHtml(series, selectedWeekLabel) {
    if (!series.length) return `<div style="text-align:center; padding:18px; color:var(--text-muted); font-size:12.5px;">Chưa có dữ liệu điểm tuần để vẽ đồ thị biến động thứ hạng.</div>`;
    const W = 460, H = 188, pL = 36, pR = 18, pT = 24, pB = 32;
    const plotW = W - pL - pR, plotH = H - pT - pB;
    const n = series.length;
    const xAt = (i) => n === 1 ? (pL + plotW / 2) : (pL + (i / (n - 1)) * plotW);
    const yAt = (rk) => pT + ((Math.max(1, Math.min(25, rk)) - 1) / 24) * plotH;

    let grid = '';
    [1, 5, 10, 15, 20, 25].forEach((rk) => {
      const y = yAt(rk).toFixed(1);
      grid += `<line x1="${pL}" y1="${y}" x2="${W - pR}" y2="${y}" stroke="var(--border-strong)" stroke-dasharray="${rk === 1 || rk === 25 ? '' : '4,3'}" stroke-width="1" opacity="0.65"/>` +
        `<text x="${pL - 6}" y="${(Number(y) + 3.5).toFixed(1)}" text-anchor="end" font-size="11" font-weight="800" fill="var(--text-muted)">#${rk}</text>`;
    });

    const ptsStr = series.map((s, i) => `${xAt(i).toFixed(1)},${yAt(s.rank).toFixed(1)}`).join(' ');
    const areaPoly = n >= 2 ? `<polygon fill="var(--primary)" opacity="0.11" points="${xAt(0).toFixed(1)},${(pT + plotH).toFixed(1)} ${ptsStr} ${xAt(n - 1).toFixed(1)},${(pT + plotH).toFixed(1)}"/>` : '';
    const lineEl = n >= 2 ? `<polyline fill="none" stroke="var(--primary)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${ptsStr}"/>` : '';

    const dots = series.map((s, i) => {
      const x = xAt(i).toFixed(1), y = yAt(s.rank).toFixed(1);
      const isSel = s.week === selectedWeekLabel;
      const stroke = s.rank <= 5 ? '#10B981' : (s.rank <= 15 ? 'var(--primary)' : '#F59E0B');
      return `<g class="v80-ca-pt" data-pt-idx="${i}" style="cursor:pointer;">
        <circle cx="${x}" cy="${y}" r="14" fill="transparent"/>
        <circle cx="${x}" cy="${y}" r="${isSel ? 7 : 5}" fill="var(--surface)" stroke="${stroke}" stroke-width="${isSel ? 3.5 : 2.8}"/>
        <text x="${x}" y="${Math.max(12, Number(y) - 9).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="900" fill="var(--text-main)">#${s.rank}</text>
        <text x="${x}" y="${H - 12}" text-anchor="middle" font-size="11" font-weight="800" fill="${isSel ? 'var(--primary)' : 'var(--text-muted)'}">T${s.weekNum}</text>
      </g>`;
    }).join('');

    const activePt = series.find((s) => s.week === selectedWeekLabel) || series[series.length - 1];
    return `
      <div class="v80-ca-chart-wrap">
        <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">${grid}${areaPoly}${lineEl}${dots}</svg>
        <div class="v80-ca-popover" id="v80-ca-popover">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <strong style="font-size:13.2px; color:var(--primary);">${NP.esc(activePt.week)}</strong>
              ${activePt.dateShort ? `<span class="badge badge-gray" style="font-size:10.8px;">${NP.icon('calendar', 'ico-xs')} ${NP.esc(activePt.dateShort)}</span>` : ''}
              <span class="badge ${activePt.rank <= 5 ? 'badge-success' : 'badge-teal'}">Hạng #${activePt.rank}/25</span>
              ${renderDeltaBadgeHtml(activePt.delta)}
            </div>
            <div style="font-size:12.4px; font-weight:800;">
              Điểm: <strong>${fmtVn(activePt.score)}đ</strong> · <span style="color:#059669;">+${fmtVn(activePt.plusPts)}đ</span> · <span style="color:#DC2626;">-${fmtVn(activePt.minusPts)}đ</span>
            </div>
          </div>
        </div>
      </div>`;
  }

  function buildLessonStackedSvg(tot, kha, tb, yeu, kem) {
    const sum = Math.max(1, tot + kha + tb + yeu + kem);
    const W = 520, H = 22;
    const segs = [
      { v: tot, c: '#10B981', lbl: 'Tốt' }, { v: kha, c: '#0284C7', lbl: 'Khá' },
      { v: tb, c: '#F59E0B', lbl: 'TB' }, { v: yeu, c: '#EA580C', lbl: 'Yếu' }, { v: kem, c: '#DC2626', lbl: 'Kém' }
    ];
    let x = 0;
    const rects = segs.filter((s) => s.v > 0).map((s) => {
      const w = (s.v / sum) * W;
      const el = `<rect x="${x.toFixed(1)}" y="0" width="${w.toFixed(1)}" height="${H}" fill="${s.c}"><title>${s.lbl}: ${s.v} tiết (${Math.round((s.v / sum) * 100)}%)</title></rect>`;
      x += w; return el;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:16px; border-radius:999px; overflow:hidden; display:block; background:var(--border);">${rects}</svg>`;
  }

  function exportBxhDocument(format, rankedRows, periodTitle, subtitle) {
    const tblHtml = `
      <table>
        <thead><tr><th style="width:52px;">Hạng</th><th>Chi đoàn</th><th>GVCN</th><th>Sĩ số</th><th>Điểm</th><th>So tuần trước</th><th>Xếp loại</th></tr></thead>
        <tbody>
          ${rankedRows.map((r) => `<tr>
            <td style="text-align:center; font-weight:bold;">#${r.rank}</td>
            <td style="text-align:center; font-weight:bold;">${NP.esc(r.class_code)}</td>
            <td>${NP.esc(r.gvcn || '—')}</td>
            <td style="text-align:center;">${r.student_count || '—'}</td>
            <td style="text-align:center; font-weight:bold;">${fmtVn(r.score)}đ</td>
            <td style="text-align:center;">${r.delta > 0 ? `+${r.delta} bậc` : (r.delta < 0 ? `${r.delta} bậc` : 'Giữ hạng')}</td>
            <td>${NP.esc(computeOfficialRatingV863(r.rank, r.score, r.rating))}</td>
          </tr>`).join('')}
        </tbody>
      </table>`;

    if (format === 'pdf') {
      NP.UniversalExporter?.exportPdfA4({
        filename: `BXH_25ChiDoan_${periodTitle.replace(/\s+/g, '_')}`,
        title: `BẢNG XẾP HẠNG THI ĐUA 25 CHI ĐOÀN — ${periodTitle.toUpperCase()}`,
        subtitle, bodyHtml: tblHtml
      });
    } else if (format === 'excel') {
      NP.UniversalExporter?.exportExcel({
        filename: `BXH_25ChiDoan_${periodTitle.replace(/\s+/g, '_')}`,
        sheets: [{
          name: 'BXH_25_ChiDoan',
          rows: rankedRows.map((r) => ({
            'Hạng': r.rank, 'Chi đoàn': r.class_code, 'GVCN': r.gvcn, 'Sĩ số': r.student_count,
            'Điểm': r.score, 'Tăng/Giảm hạng': r.delta, 'Xếp loại': r.rating || ''
          }))
        }]
      });
    }
  }

  async function runDirectDoanV85Sync(btnEl, onDone) {
    if (btnEl) { btnEl.disabled = true; btnEl.innerHTML = `<span class="spinner-sm"></span> Đang kéo dữ liệu Đoàn trường...`; }
    try {
      const cfg = await NP.rpc('rpc_admin_get_doan_bridge_config', { p_token: NP.state.session.token }, 10000);
      if (!cfg || !cfg.bridge_url || !cfg.bridge_secret) {
        throw new Error('Chưa cấu hình Link & Khóa bí mật Cầu nối Đoàn trường (vào Trung tâm Quản trị → Thi đua Đoàn để lưu).');
      }
      const resp = await fetch(cfg.bridge_url, {
        method: 'POST', mode: 'cors', redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'pull_conduct_v86', secret: cfg.bridge_secret })
      });
      const j = await resp.json().catch(() => null);
      if (!j || !j.ok) throw new Error(j?.error || 'Cầu nối Apps Script chưa trả về dữ liệu (kiểm tra đã cài NP_Bridge_V86.gs và triển khai Phiên bản mới).');

      const standings = j.standings || [], logs = j.logs || [], appealsStatus = j.appeals_status || [];
      const unified = j.unified || null, scanned = j.scanned_sheets || [], studentDobs = j.student_dobs || [];

      // PHA 1: Lưu BXH 25 Chi đoàn + Snapshot 12 Sheet + Khiếu nại (< 0.8s, không kèm logs/DOB -> chống timeout 100%!)
      if (btnEl) btnEl.innerHTML = `<span class="spinner-sm"></span> Đang lưu BXH 35 tuần &amp; 12 sheet...`;
      await NP.rpc('rpc_admin_sync_conduct_data', {
        p_token: NP.state.session.token,
        p_standings: standings,
        p_logs: [],
        p_appeals_status: appealsStatus,
        p_mode: 'merge',
        p_unified: unified,
        p_scanned_sheets: scanned,
        p_student_dobs: null
      }, 28000);

      // PHA 2: Lưu sổ cái CHI_TIET_DIEM theo lô nhỏ 350 dòng/nhịp (chạy siêu nhanh không bao giờ chạm timeout!)
      const CHUNK = 350;
      const totalBatches = Math.ceil(logs.length / CHUNK);
      for (let bi = 0; bi < totalBatches; bi++) {
        if (btnEl) btnEl.innerHTML = `<span class="spinner-sm"></span> Đang lưu nhật ký ${bi + 1}/${totalBatches}...`;
        await NP.rpc('rpc_admin_sync_conduct_data', {
          p_token: NP.state.session.token,
          p_standings: [],
          p_logs: logs.slice(bi * CHUNK, (bi + 1) * CHUNK),
          p_appeals_status: [],
          p_mode: 'merge',
          p_unified: null,
          p_scanned_sheets: null,
          p_student_dobs: null
        }, 28000);
      }

      // PHA 3: Đồng bộ Ngày sinh 1.045 HS bằng hàm Set-Based siêu tốc (< 0.3s)
      let dobUpdated = 0;
      if (studentDobs.length) {
        if (btnEl) btnEl.innerHTML = `<span class="spinner-sm"></span> Đang đồng bộ ${studentDobs.length} ngày sinh...`;
        try {
          const rDob = await NP.rpc('rpc_admin_bulk_update_student_dobs', {
            p_token: NP.state.session.token,
            p_items: studentDobs,
            p_reset_default_pin: false
          }, 25000);
          dobUpdated = Number(rDob?.roster_updated || rDob?.students_updated || 0);
        } catch (eDob) {
          console.warn('DOB sync optional skip:', eDob.message);
        }
      }

      NP.toast(`Đồng bộ xong: ${standings.length} Chi đoàn · ${logs.length} lượt điểm${dobUpdated ? ` · ${dobUpdated} ngày sinh` : ''}!`, 'success');
      if (typeof onDone === 'function') onDone();
    } catch (err) {
      NP.toast(err.message, 'error');
      if (btnEl) { btnEl.disabled = false; btnEl.innerHTML = `${NP.icon('refresh', 'ico-xs')} Đồng bộ Thi đua (V8.6)`; }
    }
  }

  async function openClassDrilldownModalV863(targetCls, targetWeekNum, allStandings, unified, week1Iso) {
    const wLbl = targetWeekNum > 0 ? `Tuần ${targetWeekNum}` : '';
    const stObj = (allStandings || []).find((s) => s.class_code === targetCls) || {};
    const wkCell = targetWeekNum > 0 ? readWeeklyCell(stObj.weekly_json, targetWeekNum) : null;

    NP.openModal({
      title: `Chi tiết Chi đoàn ${targetCls}${wLbl ? ` — ${wLbl}` : ''}${wkCell ? ` (Hạng #${wkCell.rank || '—'} · ${fmtVn(wkCell.score)}đ)` : ''}`,
      icon: 'award',
      size: 'xl',
      bodyHtml: `<div class="empty-state" style="padding:28px;"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải chi tiết điểm Chi đoàn ${NP.esc(targetCls)}...</p></div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });

    let logs = [];
    try {
      const dd = await NP.rpc('rpc_v86_class_week_drilldown', {
        p_token: NP.state.session.token,
        p_class_code: targetCls,
        p_week_label: wLbl || null
      }, 15000);
      logs = dd?.logs || [];
    } catch (err) {
      logs = (CA.data?.class_logs || []).filter((l) => String(l.class_code || '').toUpperCase() === targetCls && (!targetWeekNum || parseWeekNum(l.week_label) === targetWeekNum));
    }

    const colLogs = [], stuMap = {}, errFreq = {};
    logs.forEach((l) => {
      const vn = String(l.student_vnedu || '').toUpperCase();
      const nm = String(l.student_name || '').trim();
      const rc = String(l.rule_code || '').trim();
      const isCol = !vn || vn.startsWith('CLASS_') || vn.startsWith('TT-') || /^tập thể/i.test(nm) || rc === '2101' || rc === '2198' || rc === '2106';
      if (isCol) {
        colLogs.push(l);
      } else {
        const key = vn || normVi(nm);
        if (!stuMap[key]) stuMap[key] = { name: nm || vn, vnedu: vn, plus: 0, minus: 0, net: 0, rows: [] };
        const pts = Number(l.points) || 0;
        if (pts > 0) stuMap[key].plus += pts;
        else if (pts < 0) {
          stuMap[key].minus += pts;
          const shortErr = String(l.description || '').replace(/^.*?\[Cụ thể:\s*/i, '').replace(/\].*$/, '').split('—')[0].trim().slice(0, 42) || `Mã ${rc}`;
          errFreq[shortErr] = (errFreq[shortErr] || 0) + 1;
        }
        stuMap[key].net += pts;
        stuMap[key].rows.push(l);
      }
    });

    const stuGroups = Object.values(stuMap).sort((a, b) => b.net - a.net || b.plus - a.plus || a.name.localeCompare(b.name, 'vi'));
    const topErrs = Object.entries(errFreq).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const colPlus = colLogs.filter((x) => Number(x.points) > 0).reduce((s, x) => s + Number(x.points), 0);
    const colMinus = colLogs.filter((x) => Number(x.points) < 0).reduce((s, x) => s + Number(x.points), 0);
    const colNet = colPlus + colMinus;
    const totPlus = wkCell?.plus || (colPlus + stuGroups.reduce((s, g) => s + g.plus, 0));
    const totMinus = wkCell?.minus || (colMinus + stuGroups.reduce((s, g) => s + g.minus, 0));
    const totScore = wkCell?.score ?? (200 + totPlus + totMinus);

    let stt = 0, tbodyHtml = '';
    if (colLogs.length) {
      stt++;
      colLogs.forEach((l, i) => {
        const pts = Number(l.points) || 0;
        tbodyHtml += `<tr class="v863-dd-col">
          ${i === 0 ? `<td rowspan="${colLogs.length}" style="text-align:center; font-weight:800;">${stt}</td><td rowspan="${colLogs.length}"><strong>Tập thể ${NP.esc(targetCls)}</strong><div style="font-size:11px; color:var(--text-muted);">Thứ 2 → Thứ 7</div></td>` : ''}
          <td style="white-space:nowrap; font-size:12px;">${NP.esc(l.log_date || 'Cuối tuần')}</td>
          <td style="font-size:12.2px;">${l.rule_code ? `<span class="badge badge-teal" style="margin-right:4px;">${NP.esc(l.rule_code)}</span>` : ''}${NP.esc(l.description || '')} <strong style="color:${pts >= 0 ? '#059669' : '#DC2626'};">(${pts > 0 ? '+' : ''}${fmtVn(pts)}đ)</strong></td>
          <td style="font-size:11.6px; color:var(--text-sub);">${NP.esc(getLogRecorder(l) || '—')}</td>
          ${i === 0 ? `<td rowspan="${colLogs.length}" style="text-align:center; font-weight:800; color:#059669;">+${fmtVn(colPlus)}</td><td rowspan="${colLogs.length}" style="text-align:center; font-weight:800; color:#DC2626;">${fmtVn(colMinus)}</td><td rowspan="${colLogs.length}" style="text-align:center; font-weight:900;">${colNet >= 0 ? '+' : ''}${fmtVn(colNet)}đ</td>` : ''}
        </tr>`;
      });
    }
    stuGroups.forEach((g) => {
      stt++;
      const rs = g.rows.length;
      g.rows.forEach((l, i) => {
        const pts = Number(l.points) || 0;
        tbodyHtml += `<tr>
          ${i === 0 ? `<td rowspan="${rs}" style="text-align:center; font-weight:700;">${stt}</td><td rowspan="${rs}"><strong>${NP.esc(g.name)}</strong><div class="code-mono" style="font-size:10.8px; color:var(--text-muted);">${NP.esc(g.vnedu)}</div></td>` : ''}
          <td style="white-space:nowrap; font-size:12px;">${NP.esc(l.log_date || '')}</td>
          <td style="font-size:12.2px;">${l.rule_code ? `<span class="badge badge-gray" style="margin-right:4px;">${NP.esc(l.rule_code)}</span>` : ''}${NP.esc(l.description || '')} <strong style="color:${pts >= 0 ? '#059669' : '#DC2626'};">(${pts > 0 ? '+' : ''}${fmtVn(pts)}đ)</strong></td>
          <td style="font-size:11.6px; color:var(--text-sub);">${NP.esc(getLogRecorder(l) || '—')}</td>
          ${i === 0 ? `<td rowspan="${rs}" style="text-align:center; font-weight:700; color:#059669;">${g.plus ? '+' + fmtVn(g.plus) : '0'}</td><td rowspan="${rs}" style="text-align:center; font-weight:700; color:#DC2626;">${fmtVn(g.minus)}</td><td rowspan="${rs}" style="text-align:center; font-weight:900; color:${g.net < 0 ? '#DC2626' : '#059669'};">${g.net > 0 ? '+' : ''}${fmtVn(g.net)}đ</td>` : ''}
        </tr>`;
      });
    });

    const modalBody = document.querySelector('#modal-root .modal-body');
    const modalFoot = document.querySelector('#modal-root .modal-footer');
    if (modalBody) {
      modalBody.innerHTML = `
        <div class="v863-dd-kpis">
          <div class="v863-dd-kpi"><span>Thứ hạng</span><strong style="color:var(--primary);">#${wkCell?.rank || '—'}/25</strong></div>
          <div class="v863-dd-kpi"><span>Cộng &amp; Tiết PA1</span><strong style="color:#059669;">+${fmtVn(totPlus)}đ</strong></div>
          <div class="v863-dd-kpi"><span>Tổng Điểm trừ</span><strong style="color:#DC2626;">${fmtVn(totMinus)}đ</strong></div>
          <div class="v863-dd-kpi"><span>Tổng điểm</span><strong>${fmtVn(totScore)}đ</strong></div>
        </div>
        ${topErrs.length ? `<div class="info-banner teal" style="margin:8px 0; font-size:12.2px;">${NP.icon('info', 'ico-xs')}<div><strong>Gợi ý Sinh hoạt lớp (Top lỗi lặp):</strong> ${topErrs.map(([k, v]) => `${NP.esc(k)} (<strong>${v}</strong>)`).join(' · ')}</div></div>` : ''}
        ${!tbodyHtml
          ? `<div class="empty-state" style="padding:20px;"><p style="font-size:13px; color:var(--text-muted);">Chi đoàn ${NP.esc(targetCls)} chưa có dòng ghi nhận chi tiết nào trong ${NP.esc(wLbl || 'kỳ này')}.</p></div>`
          : `<div class="table-wrap v863-dd-scroll"><table class="data-table v863-dd-tbl">
              <thead><tr><th style="width:36px; text-align:center;">#</th><th>Tập thể / Học sinh</th><th>Ngày</th><th>Nội dung cụ thể</th><th>Người ghi</th><th style="text-align:center;">Cộng</th><th style="text-align:center;">Trừ</th><th style="text-align:center;">Tổng</th></tr></thead>
              <tbody>${tbodyHtml}</tbody>
            </table></div>`}`;
    }
    if (modalFoot) {
      modalFoot.innerHTML = `<button type="button" class="btn btn-primary btn-sm" id="btn-v863-dd-print">${NP.icon('printer', 'ico-xs')} Xuất Báo cáo A4 (Gộp ô)</button><button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`;
      const bPr = document.getElementById('btn-v863-dd-print');
      if (bPr) bPr.onclick = () => {
        const w = window.open('', '_blank', 'width=1020,height=740');
        if (!w) return NP.toast('Trình duyệt đang chặn cửa sổ in.', 'info');
        w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Chi tiết ${NP.esc(targetCls)} ${NP.esc(wLbl)}</title><style>@page{size:A4 landscape;margin:12mm;}body{font-family:"Times New Roman",serif;font-size:11.5pt;color:#000;}h2{text-align:center;margin:6px 0;}table{width:100%;border-collapse:collapse;margin-top:8px;font-size:10pt;}th,td{border:1px solid #000;padding:4px 6px;vertical-align:middle;}th{background:#E8F4FD;}</style></head><body><h2>BÁO CÁO CHI TIẾT THI ĐUA CHI ĐOÀN ${NP.esc(targetCls)} — ${NP.esc(wLbl || 'CẢ NĂM')}</h2><div style="text-align:center;margin-bottom:8px;">GVCN: <b>${NP.esc(stObj.homeroom_teacher || '')}</b> • Hạng #${wkCell?.rank || '—'}/25 • Tổng điểm: <b>${fmtVn(totScore)}đ</b></div><table><thead><tr><th>#</th><th>Tập thể / Học sinh</th><th>Ngày</th><th>Nội dung cụ thể</th><th>Người ghi</th><th>Cộng</th><th>Trừ</th><th>Tổng</th></tr></thead><tbody>${tbodyHtml}</tbody></table><script>window.onload=function(){window.print();};</scr` + `ipt></body></html>`);
        w.document.close();
      };
    }
  }

  async function renderHomeroomDashboard(container) {
    if (!container) return;
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Trung tâm Thi đua 25 Chi đoàn (V8.5)...</p></div></div>`;

    let data = null;
    try {
      data = await NP.rpc('rpc_v80_homeroom_conduct_dashboard', {
        p_token: NP.state.session.token, p_class_code: CA.selectedClass || null
      }, 14000);
    } catch (err) {
      container.innerHTML = `<div class="card"><div class="empty-state"><p style="color:#DC2626;">${NP.esc(err.message)}</p></div></div>`;
      return;
    }

    CA.data = data;
    const week1Iso = data.week1_start_date || DEFAULT_WEEK1_ISO;
    const doanUrl = data.doan_portal_url || DEFAULT_DOAN_PORTAL;
    const allStandings = data.all_standings || [];
    const myTeachingSet = new Set((NP.state?.classes || []).map((c) => String(c.code || c.name || '').toUpperCase()));
    const myHrCode = String(NP.state?.session?.user?.homeroom_class_code || '').trim().toUpperCase();
    const rawAllowed = (data.allowed_classes && data.allowed_classes.length) ? data.allowed_classes.slice() : allStandings.map((s) => s.class_code);
    const allowed = rawAllowed.sort((a, b) => {
      const ua = String(a || '').toUpperCase(), ub = String(b || '').toUpperCase();
      if (myHrCode && ua === myHrCode && ub !== myHrCode) return -1;
      if (myHrCode && ub === myHrCode && ua !== myHrCode) return 1;
      const ta = myTeachingSet.has(ua) ? 0 : 1, tb = myTeachingSet.has(ub) ? 0 : 1;
      if (ta !== tb) return ta - tb;
      return ua.localeCompare(ub, 'vi', { numeric: true });
    });
    const cls = data.active_class || allowed[0] || '';
    CA.selectedClass = cls;

    const classLogs = sortLogsNewestFirst(data.class_logs || []), unified = data.unified || {}, scannedSheets = data.scanned_sheets || [];
    const lessonRatings = unified.lesson_ratings || [], dailyReports = unified.daily_reports || [], psychLib = unified.psych_library || [];
    const movements = unified.movements || [], officerWorkload = unified.officer_workload || [], appealsSheet = unified.appeals_sheet || [], earlyLeaves = unified.early_leaves || [];

    const excludedWeeksMap = getExcludedWeeksMap(unified);
    const weekExpSessMap = getWeekExpectedSessionsMap(unified);
    const availWeeks = getAvailableWeeks(allStandings, classLogs, week1Iso).filter((w) => !excludedWeeksMap[w]);
    if (!CA.selectedWeek) {
      CA.selectedWeek = availWeeks.length ? `Tuần ${availWeeks[0]}` : 'Tuần 16';
    }
    const selWn = CA.selectedWeek === 'ALL' ? (availWeeks[0] || 0) : parseWeekNum(CA.selectedWeek);
    const isSelExcluded = (CA.periodMode === 'week' && selWn > 0 && !!excludedWeeksMap[selWn]);
    const selExcludeReason = isSelExcluded ? excludedWeeksMap[selWn] : '';
    const latestRankedWn = availWeeks.length ? availWeeks[0] : 16;
    const { rows: rankedRows, prevWeekNum } = buildRankedStandings(allStandings, CA.periodMode, selWn);
    const myRankRow = rankedRows.find((r) => r.class_code === cls) || rankedRows[0] || null;
    const enc = buildEncouragementMessage(myRankRow, psychLib);
    const periodTitle = CA.periodMode === 'hk1' ? 'Học kỳ 1' : (CA.periodMode === 'hk2' ? 'Học kỳ 2' : (CA.periodMode === 'year' ? 'Cả năm học' : (selWn ? `Tuần ${selWn}` : 'Hiện tại')));
    const selRange = selWn ? getWeekDateRange(selWn, week1Iso) : null;
    const weeklySeries = buildClassWeeklySeries(allStandings, cls, classLogs, week1Iso);

    let tabBodyHtml = '';
    if (CA.activeTab === 'bxh') {
      const fltRows = CA.bxhSearch ? rankedRows.filter((r) => normVi(`${r.class_code} ${r.gvcn}`).includes(normVi(CA.bxhSearch))) : rankedRows;
      tabBodyHtml = `
        <div class="info-banner ${enc.tone}" style="margin-bottom:12px;">
          ${NP.icon('heart', 'ico-sm')}
          <div><strong>${NP.esc(enc.title)}:</strong> ${NP.esc(enc.text)}</div>
        </div>
        <div class="card" style="margin-bottom:12px;">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong class="v832-in">${SVG_V85.barchart} Bảng Xếp Hạng 25 Chi đoàn — ${NP.esc(periodTitle)}${CA.periodMode === 'week' && selRange ? ` (${selRange.short})` : ''}</strong>
            <div class="v861-bxh-controls">
              <div class="v67-layout-toggle">
                <button type="button" class="v67-lt-btn ${CA.periodMode === 'week' ? 'active' : ''}" data-pmode="week">Tuần</button>
                <button type="button" class="v67-lt-btn ${CA.periodMode === 'hk1' ? 'active' : ''}" data-pmode="hk1">HK1</button>
                <button type="button" class="v67-lt-btn ${CA.periodMode === 'hk2' ? 'active' : ''}" data-pmode="hk2">HK2</button>
                <button type="button" class="v67-lt-btn ${CA.periodMode === 'year' ? 'active' : ''}" data-pmode="year">Cả năm</button>
              </div>
              <div class="v861-exp-pair">
                <button type="button" class="btn btn-primary btn-sm" id="btn-v85-bxh-pdf" title="Tải BXH PDF A4">${NP.icon('download', 'ico-xs')} PDF</button>
                <button type="button" class="btn btn-outline btn-sm" id="btn-v85-bxh-xls" title="Tải BXH Excel">${NP.icon('sheet', 'ico-xs')} Excel</button>
              </div>
            </div>
          </div>
          <div class="card-body" style="padding:10px 10px 12px;">${isSelExcluded
            ? `<div class="v863-excl-card">
                <span class="v863-excl-badge">${NP.icon('calendar', 'ico-xs')} Không xét thi đua</span>
                <div class="v863-excl-title">Tuần ${selWn} — ${NP.esc(selExcludeReason)}</div>
                <div class="v863-excl-sub">Điểm số và thứ hạng tuần này không tính vào Điểm trung bình Học kỳ và Năm học.</div>
                <button type="button" class="btn btn-primary btn-sm" id="btn-v863-jump-ranked" data-jwk="Tuần ${latestRankedWn}" style="margin-top:10px;">Xem BXH Tuần ${latestRankedWn} (gần nhất)</button>
               </div>`
            : build25ClassBarChartSvg(rankedRows, cls)}</div>
        </div>
        <div class="card" style="margin-bottom:12px;">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong>Biến động Thứ hạng Chi đoàn ${NP.esc(cls)} (Tuần ${weeklySeries[0]?.weekNum || 1} → Tuần ${weeklySeries[weeklySeries.length - 1]?.weekNum || selWn})</strong>
            <span class="badge badge-teal">Lịch khung 35 tuần</span>
          </div>
          <div class="card-body">${buildInteractiveRankChartHtml(weeklySeries, `Tuần ${selWn}`)}</div>
        </div>
        <div class="card">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong>Bảng tổng hợp chi tiết 25 Chi đoàn (${fltRows.length} lớp)</strong>
            <input id="v85-bxh-q" class="form-control" style="width:170px;" placeholder="Tìm lớp, GVCN..." value="${NP.esc(CA.bxhSearch)}" />
          </div>
          <div class="card-body" style="padding:8px;">
            <div class="table-wrap"><table class="data-table v861-rank-table">
              <thead><tr><th style="width:48px; text-align:center;">Hạng</th><th>Chi đoàn &amp; Lỗi phổ biến</th><th class="v861-col-desk">GVCN</th><th style="text-align:center;">Điểm</th><th style="text-align:center;">${prevWeekNum ? `So T${prevWeekNum}` : 'Biến động'}</th><th class="v861-col-desk">Xếp loại</th><th style="width:58px; text-align:center;">Chi tiết</th></tr></thead>
              <tbody>
                ${fltRows.map((r) => {
                  const fullRate = computeOfficialRatingV863(r.rank, r.score, r.rating);
                  const shortRate = /xuất sắc/i.test(fullRate) ? 'Xuất sắc' : (/tốt/i.test(fullRate) ? 'Tốt' : 'Hoàn thành');
                  const rkCls = r.rank === 1 ? 'rk-1' : (r.rank === 2 ? 'rk-2' : (r.rank === 3 ? 'rk-3' : (r.rank <= 5 ? 'rk-top5' : '')));
                  return `<tr class="${r.class_code === cls ? 'v85-row-me' : ''}" data-pick-cls="${NP.esc(r.class_code)}" style="cursor:pointer;">
                    <td style="text-align:center;"><span class="v861-rk-pill ${rkCls}">#${r.rank}</span></td>
                    <td>
                      <div class="v861-tbl-cls"><strong class="code-mono">${NP.esc(r.class_code)}</strong>${r.student_count ? ` <span class="v861-tbl-ss">(${r.student_count})</span>` : ''}</div>
                      <div class="v861-mob-gvcn">${NP.esc(r.gvcn || '—')}</div>
                      ${buildMicroErrorPillsHtml(r.err_buckets)}
                    </td>
                    <td class="v861-col-desk" style="font-size:12.4px; white-space:nowrap;">${NP.esc(r.gvcn || '—')}</td>
                    <td style="text-align:center;">
                      <div style="font-weight:900; color:var(--primary-hover); white-space:nowrap;">${fmtVn(r.score)}đ</div>
                      ${r.plus || r.minus ? `<div style="font-size:10.5px; color:var(--text-muted); white-space:nowrap;"><span style="color:#059669;">+${fmtVn(r.plus)}</span> / <span style="color:#DC2626;">${fmtVn(r.minus)}</span></div>` : ''}
                      <div class="v861-mob-rate">${NP.esc(shortRate)}</div>
                    </td>
                    <td style="text-align:center;">${renderDeltaBadgeHtml(r.delta)}</td>
                    <td class="v861-col-desk" style="font-size:12px; white-space:nowrap;"><span class="badge ${/xuất sắc/i.test(fullRate) ? 'badge-success' : (/tốt/i.test(fullRate) ? 'badge-teal' : 'badge-warm')}">${NP.esc(fullRate)}</span></td>
                    <td style="text-align:center;"><button type="button" class="btn btn-soft btn-sm v863-btn-xem" data-dd-cls="${NP.esc(r.class_code)}">Xem ›</button></td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table></div>
          </div>
        </div>`;
    } else if (CA.activeTab === 'daily') {
      const wkLogs = CA.selectedWeek === 'ALL' ? classLogs : classLogs.filter((l) => inferLogWeekNum(l, week1Iso) === selWn);
      const fltLogs = wkLogs.filter((l) => CA.stuFilter === 'praise' ? isPositiveLog(l) : (CA.stuFilter === 'remind' ? isNegativeLog(l) : true));
      const praiseCnt = wkLogs.filter(isPositiveLog).length, remindCnt = wkLogs.filter(isNegativeLog).length;
      const clsDaily = dailyReports.filter((d) => d.class_code === cls && (CA.selectedWeek === 'ALL' || parseWeekNum(d.week) === selWn)).slice(0, 60);
      const clsMov = movements.filter((m) => (!cls || m.class_code === cls || data.is_admin) && (CA.selectedWeek === 'ALL' || parseWeekNum(m.week) === selWn)).slice(0, 40);
      tabBodyHtml = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong>Nhật ký Cộng / Trừ Chi đoàn ${NP.esc(cls)} — ${NP.esc(CA.selectedWeek === 'ALL' ? 'Cả kỳ' : CA.selectedWeek)} (${fltLogs.length} lượt)</strong>
            <div style="display:flex; gap:5px; flex-wrap:wrap;">
              <button type="button" class="v75-spot-chip ${CA.stuFilter === 'all' ? 'v76-chip-on' : ''}" data-ca-sf="all">Tất cả (${wkLogs.length})</button>
              <button type="button" class="v75-spot-chip ${CA.stuFilter === 'praise' ? 'v76-chip-on' : ''}" data-ca-sf="praise">${NP.icon('award', 'ico-xs')} Tuyên dương / Cộng (${praiseCnt})</button>
              <button type="button" class="v75-spot-chip ${CA.stuFilter === 'remind' ? 'v76-chip-on' : ''}" data-ca-sf="remind">${NP.icon('alert', 'ico-xs')} Cần nhắc nhở (${remindCnt})</button>
            </div>
          </div>
          <div class="card-body" style="padding:8px;">
            ${!fltLogs.length ? `<div class="empty-state" style="padding:18px;"><p style="font-size:12.5px; color:var(--text-muted);">Không có lượt ghi nhận nào trong bộ lọc này.</p></div>` : `
              <div class="table-wrap"><table class="data-table">
                <thead><tr><th>Ngày / Tuần</th><th>Đối tượng</th><th>Nội dung chi tiết</th><th style="text-align:center;">Điểm</th><th>Cán bộ ghi nhận</th></tr></thead>
                <tbody>
                  ${fltLogs.slice(0, 100).map((l) => {
                    const p = Number(l.points) || 0, isCls = String(l.student_vnedu || '').startsWith('CLASS_');
                    return `<tr>
                      <td style="white-space:nowrap; font-size:12px;"><strong>${NP.esc(l.log_date || '—')}</strong><div style="font-size:10.8px; color:var(--text-muted);">${NP.esc(l.week_label || '')}</div></td>
                      <td><strong>${NP.esc(l.student_name || l.student_vnedu)}</strong>${isCls ? ' <span class="badge badge-teal" style="font-size:9.5px;">Tập thể</span>' : ''}</td>
                      <td style="font-size:12.2px;">${NP.esc(l.description || '')}</td>
                      <td style="text-align:center; font-weight:900; color:${p > 0 ? '#059669' : (p < 0 ? '#DC2626' : 'var(--text-muted)')};">${p > 0 ? '+' : ''}${fmtVn(p)}</td>
                      <td style="font-size:11.8px; color:var(--text-sub);">${NP.esc(getLogRecorder(l) || '—')}</td>
                    </tr>`;
                  }).join('')}
                </tbody>
              </table></div>`}
          </div>
        </div>
        ${clsDaily.length ? `
          <div class="card" style="margin-bottom:12px;">
            <div class="card-header"><strong>Báo cáo Hằng ngày &amp; Ghi chú Tâm lý Trường học Hạnh phúc (${clsDaily.length} dòng)</strong></div>
            <div class="card-body" style="padding:8px;">
              <div style="display:flex; flex-direction:column; gap:7px; max-height:320px; overflow-y:auto;">
                ${clsDaily.slice(0, 35).map((d) => `
                  <div class="v85-daily-item">
                    <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; font-size:12.2px;">
                      <strong>${NP.esc(d.name)} (${NP.esc(d.class_code)})</strong>
                      <span style="color:var(--text-muted); font-size:11.2px;">${NP.esc(d.dow)} · ${NP.esc(d.date)} ${NP.esc(d.time)}</span>
                    </div>
                    <div style="font-size:12.2px; margin-top:2px;">${NP.esc(d.content)}</div>
                    ${d.psych ? `<div class="v85-psych-line">${NP.icon('heart', 'ico-xs')} ${NP.esc(d.psych)}</div>` : ''}
                  </div>`).join('')}
              </div>
            </div>
          </div>` : ''}
        ${clsMov.length ? `
          <div class="card">
            <div class="card-header"><strong>Phong trào Đoàn viên Chung sức &amp; Lao động Vinh quang (${clsMov.length} lượt)</strong></div>
            <div class="card-body" style="padding:8px;">
              <div class="table-wrap"><table class="data-table">
                <thead><tr><th>Loại</th><th>Lớp · Học sinh</th><th>Hoạt động / Nhiệm vụ</th><th>Thời gian</th><th style="text-align:center;">Điểm</th></tr></thead>
                <tbody>
                  ${clsMov.map((m) => `<tr>
                    <td><span class="badge ${m.kind === 'chung_suc' ? 'badge-success' : 'badge-warm'}" style="font-size:10px;">${m.kind === 'chung_suc' ? 'Chung sức' : 'Lao động'}</span></td>
                    <td><strong>${NP.esc(m.class_code)}</strong> · ${NP.esc(m.name)}</td>
                    <td style="font-size:12px;">${NP.esc(m.activity)}</td>
                    <td style="font-size:11.5px; color:var(--text-sub);">${NP.esc(m.date_range || m.week)}</td>
                    <td style="text-align:center; font-weight:900; color:#059669;">${m.points > 0 ? `+${fmtVn(m.points)}` : NP.esc(m.status || '0')}</td>
                  </tr>`).join('')}
                </tbody>
              </table></div>
            </div>
          </div>` : ''}`;
    } else if (CA.activeTab === 'lessons') {
      const targetStdSess = (selWn > 0 && weekExpSessMap[selWn]) ? weekExpSessMap[selWn] : 6;
      const isLesExcl = (selWn > 0 && !!excludedWeeksMap[selWn]);
      const scoped = lessonRatings.filter((x) => (CA.selectedWeek === 'ALL' || parseWeekNum(x.week) === selWn));
      const allClsCodes = allStandings.length ? allStandings.map((s) => s.class_code) : allowed;

      let okCnt = 0, partialCnt = 0, missingCnt = 0, errCnt = 0;
      const auditRows = allClsCodes.map((cCode) => {
        const stM = allStandings.find((s) => s.class_code === cCode) || {};
        const cRows = scoped.filter((x) => String(x.class_code || '').toUpperCase() === cCode);
        const uniqDays = {}, updaters = new Set();
        let hasDup = false, tot = 0, kha = 0, tb = 0, yeu = 0, kem = 0, pts = 0;
        cRows.forEach((x) => {
          const dk = `${parseWeekNum(x.week)}_${x.dow || x.date}`;
          if (uniqDays[dk]) hasDup = true;
          uniqDays[dk] = x;
          if (x.updater) updaters.add(x.updater);
        });
        const uArr = Object.values(uniqDays);
        uArr.forEach((x) => { tot += x.tot || 0; kha += x.kha || 0; tb += x.tb || 0; yeu += x.yeu || 0; kem += x.kem || 0; pts += x.score || 0; });
        const sessCnt = uArr.length;
        const pct = targetStdSess > 0 ? Math.min(100, Math.round((sessCnt / targetStdSess) * 100)) : 100;
        let statusCode = 'OK', statusLbl = 'Đủ tiến độ', pillCls = 'badge-success';
        if (isLesExcl) { statusCode = 'EXCL'; statusLbl = 'Không xét thi đua'; pillCls = 'badge-teal'; }
        else if (hasDup) { statusCode = 'ERROR'; statusLbl = 'Sai lệch / Trùng'; pillCls = 'badge-danger'; errCnt++; }
        else if (sessCnt === 0) { statusCode = 'MISSING'; statusLbl = 'Chưa cập nhật'; pillCls = 'badge-gray'; missingCnt++; }
        else if (sessCnt < targetStdSess) { statusCode = 'PARTIAL'; statusLbl = `Thiếu ${targetStdSess - sessCnt} buổi`; pillCls = 'badge-warm'; partialCnt++; }
        else { okCnt++; }
        return {
          class_code: cCode, gvcn: stM.homeroom_teacher || '', updaters: [...updaters].join(', ') || '—',
          sessCnt, expected: targetStdSess, pct, tot, kha, tb, yeu, kem, totalT: tot + kha + tb + yeu + kem,
          pts, statusCode, statusLbl, pillCls
        };
      });
      const fltAudit = auditRows.filter((r) => CA.lessonFilter === 'ALL' || r.statusCode === CA.lessonFilter);

      tabBodyHtml = `
        <div class="card">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong>Kiểm toán Xếp loại Tiết học PA1 — ${NP.esc(CA.selectedWeek === 'ALL' ? 'Tất cả các tuần' : CA.selectedWeek)}</strong>
            <span class="badge ${isLesExcl ? 'badge-teal' : 'badge-warm'}">${isLesExcl ? 'Không xét thi đua' : `Chuẩn tuần này: ${targetStdSess} buổi`}</span>
          </div>
          <div class="card-body" style="padding:10px;">
            ${isLesExcl ? `<div class="v863-excl-card" style="margin-bottom:10px;"><span class="v863-excl-badge">Không xét thi đua</span><div class="v863-excl-title">Tuần ${selWn} — ${NP.esc(excludedWeeksMap[selWn])}</div><div class="v863-excl-sub">Tuần kiểm tra đánh giá không bắt buộc chốt tiết thi đua.</div></div>` : `
              <div class="v863-la-cards">
                <button type="button" class="v863-la-card ${CA.lessonFilter === 'OK' ? 'active' : ''}" data-laf="OK"><strong style="color:#059669;">${okCnt}</strong><span><i class="v863-dot is-ok"></i>Đủ tiến độ</span></button>
                <button type="button" class="v863-la-card ${CA.lessonFilter === 'PARTIAL' ? 'active' : ''}" data-laf="PARTIAL"><strong style="color:#D97706;">${partialCnt}</strong><span><i class="v863-dot is-warn"></i>Thiếu tiến độ</span></button>
                <button type="button" class="v863-la-card ${CA.lessonFilter === 'MISSING' ? 'active' : ''}" data-laf="MISSING"><strong style="color:var(--text-muted);">${missingCnt}</strong><span><i class="v863-dot is-gray"></i>Chưa cập nhật</span></button>
                <button type="button" class="v863-la-card ${CA.lessonFilter === 'ERROR' ? 'active' : ''}" data-laf="ERROR"><strong style="color:#DC2626;">${errCnt}</strong><span><i class="v863-dot is-err"></i>Sai lệch</span></button>
              </div>`}
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Lớp</th><th class="v861-col-desk">BCS cập nhật</th><th style="text-align:center;">Tiến độ</th><th style="text-align:center;">Tiết (T/K/TB)</th><th style="text-align:center;">Điểm</th><th>Trạng thái</th></tr></thead>
              <tbody>
                ${fltAudit.map((r) => `<tr class="${r.class_code === cls ? 'v85-row-me' : ''}" data-dd-cls="${NP.esc(r.class_code)}" style="cursor:pointer;">
                  <td><strong class="code-mono">${NP.esc(r.class_code)}</strong><div style="font-size:11px; color:var(--text-muted);">${NP.esc(r.gvcn)}</div></td>
                  <td class="v861-col-desk" style="font-size:11.6px; max-width:210px;">${NP.esc(r.updaters)}</td>
                  <td style="text-align:center; white-space:nowrap;"><strong>${r.sessCnt}/${r.expected}</strong> <span class="badge badge-teal" style="font-size:10.5px;">${r.pct}%</span></td>
                  <td style="text-align:center; font-size:11.8px; white-space:nowrap;"><strong>${r.totalT}t</strong> (${r.tot}/${r.kha}/${r.tb})</td>
                  <td style="text-align:center; font-weight:900; color:#059669; white-space:nowrap;">+${fmtVn(r.pts)}đ</td>
                  <td><span class="badge ${r.pillCls}">${NP.esc(r.statusLbl)}</span></td>
                </tr>`).join('')}
              </tbody>
            </table></div>
          </div>
        </div>`;
    } else if (CA.activeTab === 'officers') {
      const scopedOff = officerWorkload.filter((o) => CA.officerScope === 'all' ? true : (String(o.class_code || '').toUpperCase() === cls));
      const activeOffWeeks = [...new Set(officerWorkload.flatMap((o) => Object.entries(o.by_week || {}).filter(([, v]) => Number(v) > 0).map(([k]) => parseWeekNum(k))).filter((n) => n > 0))].sort((a, b) => b - a);
      const rowsOff = scopedOff.map((o) => {
        let ops = Number(o.year_ops || o.save_ops || o.score_entries || 0);
        const byWEntries = Object.entries(o.by_week || {});
        if (CA.officerPeriod === 'week' && selWn > 0) {
          ops = (o.by_week && Number(o.by_week[`Tuần ${selWn}`])) || 0;
        } else if (CA.officerPeriod === 'hk1') {
          const sumW = byWEntries.reduce((s, [k, v]) => s + (parseWeekNum(k) <= 18 ? Number(v) : 0), 0);
          ops = o.hk1_ops != null ? Number(o.hk1_ops) : (sumW || ops);
        } else if (CA.officerPeriod === 'hk2') {
          const sumW = byWEntries.reduce((s, [k, v]) => s + (parseWeekNum(k) >= 19 ? Number(v) : 0), 0);
          ops = o.hk2_ops != null ? Number(o.hk2_ops) : sumW;
        }
        return Object.assign({}, o, { displayOps: ops });
      }).filter((o) => o.displayOps > 0 || CA.officerScope === 'class').sort((a, b) => b.displayOps - a.displayOps || (b.score_entries || 0) - (a.score_entries || 0));
      tabBodyHtml = `
        <div class="card">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong>Đánh giá Khối lượng Sao đỏ &amp; Ban Cán Sự (${rowsOff.length} cán bộ)</strong>
            <div style="display:flex; gap:5px; flex-wrap:wrap;">
              <div class="v67-layout-toggle">
                <button type="button" class="v67-lt-btn ${CA.officerScope === 'class' ? 'active' : ''}" data-oscope="class">Lớp ${NP.esc(cls)}</button>
                <button type="button" class="v67-lt-btn ${CA.officerScope === 'all' ? 'active' : ''}" data-oscope="all">Toàn trường</button>
              </div>
              <div class="v67-layout-toggle">
                <button type="button" class="v67-lt-btn ${CA.officerPeriod === 'week' ? 'active' : ''}" data-oper="week">Tuần ${selWn}</button>
                <button type="button" class="v67-lt-btn ${CA.officerPeriod === 'hk1' ? 'active' : ''}" data-oper="hk1">HK1</button>
                <button type="button" class="v67-lt-btn ${CA.officerPeriod === 'hk2' ? 'active' : ''}" data-oper="hk2">HK2</button>
                <button type="button" class="v67-lt-btn ${CA.officerPeriod === 'all' ? 'active' : ''}" data-oper="all">Cả năm</button>
              </div>
            </div>
          </div>
          <div class="card-body" style="padding:10px;">
            <div class="v863-la-cards" style="margin-bottom:10px;">
              <div class="v863-la-card"><strong>${scopedOff.length}</strong><span>Tổng Sao đỏ &amp; BCS</span></div>
              <div class="v863-la-card"><strong style="color:#059669;">${rowsOff.filter((x) => x.displayOps >= 10).length}</strong><span>Tích cực xuất sắc</span></div>
              <div class="v863-la-card"><strong style="color:var(--primary);">${scopedOff.filter((x) => x.is_dual).length}</strong><span>Kiêm nhiệm (đã gộp)</span></div>
              <div class="v863-la-card"><strong style="color:#D97706;">${scopedOff.filter((x) => !rowsOff.some((r) => r.name === x.name && r.displayOps > 0)).length}</strong><span>Chưa phát sinh lượt</span></div>
            </div>
            <div class="info-banner teal" style="margin-bottom:9px; font-size:12px;">
              ${NP.icon('shield', 'ico-sm')}
              <div><strong>Nguyên tắc thống kê:</strong> 1 lần bấm Lưu (<code>AUDIT_LOG</code>) = 1 lượt thao tác; tự động gộp số lượt kiêm nhiệm Sao đỏ &amp; BCS.</div>
            </div>
            ${!rowsOff.length ? `<div class="empty-state" style="padding:18px;">
              ${officerWorkload.length > 0
                ? `<p style="font-size:12.8px; color:var(--text-main); margin-bottom:9px;">Kỳ đang chọn (<strong>${CA.officerPeriod === 'week' ? `Tuần ${selWn}` : CA.officerPeriod.toUpperCase()}</strong>) chưa có lượt lưu nào${activeOffWeeks.length ? ` (đã có dữ liệu tại: <strong>${activeOffWeeks.slice(0, 4).map((w) => 'T' + w).join(', ')}</strong>)` : ''}.</p>
                   <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap;">
                     <button type="button" class="btn btn-primary btn-sm" data-oper="all">Xem Cả năm (${officerWorkload.length} cán bộ)</button>
                     ${activeOffWeeks.length ? `<button type="button" class="btn btn-soft btn-sm" id="btn-v862-jump-off-wk" data-jwk="Tuần ${activeOffWeeks[0]}">Xem Tuần ${activeOffWeeks[0]}</button>` : ''}
                   </div>`
                : `<p style="font-size:12.5px; color:var(--text-muted);">Chưa có dữ liệu khối lượng Sao đỏ / BCS — hãy bấm <strong>Đồng bộ Thi đua (V8.6)</strong>.</p>`}
            </div>` : `
              <div class="table-wrap"><table class="data-table">
                <thead><tr><th style="width:42px; text-align:center;">#</th><th>Họ và tên</th><th>Chi đoàn</th><th>Chức danh</th><th style="text-align:center;">Lượt lưu</th><th style="text-align:center;">Bản ghi điểm</th></tr></thead>
                <tbody>
                  ${rowsOff.slice(0, 80).map((o, i) => `<tr>
                    <td style="text-align:center; font-weight:800;">${i + 1}</td>
                    <td><strong>${NP.esc(o.name)}</strong>${o.is_dual ? ' <span class="badge badge-warm" style="font-size:9.5px;">Kiêm nhiệm</span>' : ''}</td>
                    <td class="code-mono">${NP.esc(o.class_code || 'Đoàn trường')}</td>
                    <td style="font-size:12px; color:var(--text-sub);">${NP.esc(o.role || 'Cán bộ')}</td>
                    <td style="text-align:center; font-weight:900; color:var(--primary-hover);">${o.displayOps}</td>
                    <td style="text-align:center; font-size:12px;">${o.score_entries || 0}</td>
                  </tr>`).join('')}
                </tbody>
              </table></div>`}
          </div>
        </div>`;
    } else {
      const fltAp = appealsSheet.filter((a) => {
        const clsOk = (!data.is_admin || CA.appealScope === 'class') ? (String(a.class_code || '').toUpperCase() === cls) : true;
        const wkOk = (CA.appealWeekFilter === 'week' && selWn > 0) ? (parseWeekNum(a.week) === selWn) : true;
        return clsOk && wkOk;
      });
      const fltXv = earlyLeaves.filter((x) => {
        const clsOk = (!data.is_admin || CA.appealScope === 'class') ? (String(x.class_code || '').toUpperCase() === cls) : true;
        const wkOk = (CA.appealWeekFilter === 'week' && selWn > 0) ? (parseWeekNum(x.week) === selWn) : true;
        return clsOk && wkOk;
      });
      tabBodyHtml = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong>Khiếu nại Điểm Thi đua (${fltAp.length} đơn)</strong>
            <div style="display:flex; gap:5px; flex-wrap:wrap;">
              ${data.is_admin ? `<div class="v67-layout-toggle"><button type="button" class="v67-lt-btn ${CA.appealScope === 'class' ? 'active' : ''}" data-apsc="class">Lớp ${NP.esc(cls)}</button><button type="button" class="v67-lt-btn ${CA.appealScope === 'all' ? 'active' : ''}" data-apsc="all">Toàn trường</button></div>` : ''}
              <div class="v67-layout-toggle">
                <button type="button" class="v67-lt-btn ${CA.appealWeekFilter === 'week' ? 'active' : ''}" data-apwk="week">${selWn ? `Tuần ${selWn}` : 'Tuần này'}</button>
                <button type="button" class="v67-lt-btn ${CA.appealWeekFilter === 'all' ? 'active' : ''}" data-apwk="all">Tất cả tuần</button>
              </div>
            </div>
          </div>
          <div class="card-body" style="padding:8px;">
            ${!fltAp.length ? `<div class="empty-state" style="padding:16px;"><p style="font-size:12.5px; color:var(--text-muted);">Chưa có khiếu nại nào.</p></div>` : `
              <div class="table-wrap"><table class="data-table">
                <thead><tr><th>Mã KN</th><th>Lớp / Tuần</th><th>Mục &amp; Lý do khiếu nại</th><th>Trạng thái xử lý</th></tr></thead>
                <tbody>
                  ${fltAp.map((a) => {
                    const isOk = /đã duyệt|điều chỉnh|hoàn thành/i.test(a.status_text);
                    return `<tr>
                      <td class="code-mono"><strong>${NP.esc(a.appeal_code)}</strong><div style="font-size:10.5px; color:var(--text-muted);">${NP.esc(a.sent_at)}</div></td>
                      <td><strong>${NP.esc(a.class_code)}</strong><div style="font-size:11px; color:var(--text-muted);">${NP.esc(a.week)}</div></td>
                      <td style="font-size:12px;"><div><strong>${NP.esc(a.target || a.category)}</strong></div><div style="color:var(--text-sub); margin-top:2px;">${NP.esc(a.reason)}</div></td>
                      <td><span class="badge ${isOk ? 'badge-success' : 'badge-warm'}">${NP.esc(a.status_text || 'Chờ xử lý')}</span></td>
                    </tr>`;
                  }).join('')}
                </tbody>
              </table></div>`}
          </div>
        </div>
        <div class="card">
          <div class="card-header"><strong>Sổ Quản lý Học sinh Xin về giữa buổi (${fltXv.length} lượt)</strong></div>
          <div class="card-body" style="padding:8px;">
            ${!fltXv.length ? `<div class="empty-state" style="padding:16px;"><p style="font-size:12.5px; color:var(--text-muted);">Chưa có lượt học sinh xin về giữa buổi.</p></div>` : `
              <div class="table-wrap"><table class="data-table">
                <thead><tr><th>Thời gian / Tuần</th><th>Lớp · Học sinh</th><th>Số tiết</th><th>Lý do</th><th>Người xác nhận</th></tr></thead>
                <tbody>
                  ${fltXv.map((x) => `<tr>
                    <td style="white-space:nowrap; font-size:12px;"><strong>${NP.esc(x.time)}</strong><div style="font-size:10.8px; color:var(--text-muted);">${NP.esc(x.week)}</div></td>
                    <td><strong>${NP.esc(x.class_code)}</strong> · ${NP.esc(x.name)}</td>
                    <td style="white-space:nowrap;">${NP.esc(x.periods)}</td>
                    <td style="font-size:12px;">${NP.esc(x.reason)}</td>
                    <td style="font-size:11.6px; color:var(--text-sub);">${NP.esc(x.approver)}</td>
                  </tr>`).join('')}
                </tbody>
              </table></div>`}
          </div>
        </div>`;
    }

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Lớp Chủ nhiệm &amp; Thi đua 25 Chi đoàn</h1>
          <p class="page-sub">Chi đoàn <strong>${NP.esc(cls)}</strong>${myRankRow?.gvcn ? ` · GVCN: <strong>${NP.esc(myRankRow.gvcn)}</strong>` : ''}${scannedSheets.length ? ` · Đã nối ${scannedSheets.length} sheet thực tế` : ''}</p>
        </div>
        <div class="toolbar-right" style="gap:6px; flex-wrap:wrap;">
          <select id="ca-cls-sel" class="form-control v863-compact-sel">
            ${allowed.map((c) => `<option value="${NP.esc(c)}" ${c === cls ? 'selected' : ''}>Lớp ${NP.esc(c)}</option>`).join('')}
          </select>
          <select id="ca-wk-sel" class="form-control v863-compact-sel">
            <option value="ALL" ${CA.selectedWeek === 'ALL' ? 'selected' : ''}>Tất cả các tuần</option>
            ${Array.from({ length: 35 }, (_, idx) => idx + 1).map((wn) => {
              const r = getWeekDateRange(wn, week1Iso), wLbl = `Tuần ${wn}`;
              const isEx = !!excludedWeeksMap[wn];
              const hasD = availWeeks.includes(wn);
              const tag = isEx ? ' [Không xét]' : (hasD ? ' •' : '');
              return `<option value="${wLbl}" ${CA.selectedWeek === wLbl ? 'selected' : ''}>${wLbl}${r ? ` (${r.short})` : ''}${tag}</option>`;
            }).join('')}
          </select>
          ${data.is_admin ? `<button type="button" class="btn btn-primary btn-sm" id="btn-v85-sync-now">${NP.icon('refresh', 'ico-xs')} Đồng bộ Thi đua (V8.6)</button>` : ''}
          <a href="${NP.esc(doanUrl)}#class=${encodeURIComponent(cls)}&week=${selWn || 1}" target="_blank" rel="noopener" class="btn btn-soft btn-sm v85-doan-ext-btn">${SVG_V85.ext} <span>Hệ thống Thi đua</span></a>
        </div>
      </div>

      <div class="v85-tabs-5" style="margin-bottom:12px;">
        <button type="button" class="v85-tab ${CA.activeTab === 'bxh' ? 'active' : ''}" data-ca-tab="bxh">${NP.icon('award', 'ico-xs')} <span>BXH 25 Chi đoàn</span></button>
        <button type="button" class="v85-tab ${CA.activeTab === 'daily' ? 'active' : ''}" data-ca-tab="daily">${NP.icon('fileText', 'ico-xs')} <span>Báo cáo &amp; Cộng/Trừ</span></button>
        <button type="button" class="v85-tab ${CA.activeTab === 'lessons' ? 'active' : ''}" data-ca-tab="lessons">${NP.icon('bookOpen', 'ico-xs')} <span>Tiết học PA1</span></button>
        <button type="button" class="v85-tab ${CA.activeTab === 'officers' ? 'active' : ''}" data-ca-tab="officers">${NP.icon('users', 'ico-xs')} <span>Sao đỏ &amp; BCS</span></button>
        <button type="button" class="v85-tab ${CA.activeTab === 'appeals' ? 'active' : ''}" data-ca-tab="appeals">${NP.icon('bell', 'ico-xs')} <span>Khiếu nại (${appealsSheet.length})</span></button>
      </div>
      <div id="v85-ca-body">${tabBodyHtml}</div>`;

    document.getElementById('ca-cls-sel').onchange = (e) => { CA.selectedClass = e.target.value; renderHomeroomDashboard(container); };
    document.getElementById('ca-wk-sel').onchange = (e) => { CA.selectedWeek = e.target.value; renderHomeroomDashboard(container); };
    container.querySelectorAll('[data-ca-tab]').forEach((b) => { b.onclick = () => { CA.activeTab = b.dataset.caTab; renderHomeroomDashboard(container); }; });
    container.querySelectorAll('[data-pmode]').forEach((b) => { b.onclick = () => { CA.periodMode = b.dataset.pmode; renderHomeroomDashboard(container); }; });
    container.querySelectorAll('[data-ca-sf]').forEach((b) => { b.onclick = () => { CA.stuFilter = b.dataset.caSf; renderHomeroomDashboard(container); }; });
    container.querySelectorAll('[data-oscope]').forEach((b) => { b.onclick = () => { CA.officerScope = b.dataset.oscope; renderHomeroomDashboard(container); }; });
    container.querySelectorAll('[data-oper]').forEach((b) => { b.onclick = () => { CA.officerPeriod = b.dataset.oper; renderHomeroomDashboard(container); }; });
    const jWk = document.getElementById('btn-v862-jump-off-wk'); if (jWk) jWk.onclick = () => { CA.selectedWeek = jWk.dataset.jwk; CA.officerPeriod = 'week'; renderHomeroomDashboard(container); };
    container.querySelectorAll('[data-pick-cls]').forEach((el) => {
      el.onclick = (ev) => {
        if (ev.target && ev.target.closest('[data-dd-cls]')) return;
        const picked = el.dataset.pickCls;
        if (!picked) return;
        openClassDrilldownModalV863(picked, CA.periodMode === 'week' ? selWn : 0, allStandings, unified, week1Iso);
      };
    });
    container.querySelectorAll('[data-dd-cls]').forEach((el) => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        const picked = el.dataset.ddCls;
        if (picked) openClassDrilldownModalV863(picked, CA.periodMode === 'week' ? selWn : 0, allStandings, unified, week1Iso);
      };
    });
    container.querySelectorAll('[data-laf]').forEach((b) => {
      b.onclick = () => { CA.lessonFilter = CA.lessonFilter === b.dataset.laf ? 'ALL' : b.dataset.laf; renderHomeroomDashboard(container); };
    });
    container.querySelectorAll('[data-apsc]').forEach((b) => { b.onclick = () => { CA.appealScope = b.dataset.apsc; renderHomeroomDashboard(container); }; });
    container.querySelectorAll('[data-apwk]').forEach((b) => { b.onclick = () => { CA.appealWeekFilter = b.dataset.apwk; renderHomeroomDashboard(container); }; });
    const bJumpRk = document.getElementById('btn-v863-jump-ranked');
    if (bJumpRk) bJumpRk.onclick = () => { CA.selectedWeek = bJumpRk.dataset.jwk; CA.periodMode = 'week'; renderHomeroomDashboard(container); };

    const bSync = document.getElementById('btn-v85-sync-now');
    if (bSync) bSync.onclick = () => runDirectDoanV85Sync(bSync, () => renderHomeroomDashboard(container));
    const bPdf = document.getElementById('btn-v85-bxh-pdf');
    if (bPdf) bPdf.onclick = () => exportBxhDocument('pdf', rankedRows, periodTitle, `Trường THPT Chu Văn An A · ${selRange ? selRange.full : 'Năm học 2026–2027'}`);
    const bXls = document.getElementById('btn-v85-bxh-xls');
    if (bXls) bXls.onclick = () => exportBxhDocument('excel', rankedRows, periodTitle, '');
    const qInp = document.getElementById('v85-bxh-q');
    if (qInp) qInp.oninput = (e) => { CA.bxhSearch = e.target.value; renderHomeroomDashboard(container); };

    container.querySelectorAll('.v80-ca-pt').forEach((g) => {
      const showPt = () => {
        const pt = weeklySeries[Number(g.dataset.ptIdx)], pop = document.getElementById('v80-ca-popover');
        if (!pt || !pop) return;
        pop.innerHTML = `<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <strong style="font-size:13.2px; color:var(--primary);">${NP.esc(pt.week)}</strong>
            ${pt.dateShort ? `<span class="badge badge-gray" style="font-size:10.8px;">${NP.icon('calendar', 'ico-xs')} ${NP.esc(pt.dateShort)}</span>` : ''}
            <span class="badge ${pt.rank <= 5 ? 'badge-success' : 'badge-teal'}">Hạng #${pt.rank}/25</span>
            ${renderDeltaBadgeHtml(pt.delta)}
          </div>
          <div style="font-size:12.4px; font-weight:800;">Điểm: <strong>${fmtVn(pt.score)}đ</strong> · <span style="color:#059669;">+${fmtVn(pt.plusPts)}đ</span> · <span style="color:#DC2626;">-${fmtVn(pt.minusPts)}đ</span></div>
        </div>`;
      };
      g.onmouseenter = showPt;
      g.onclick = () => { const pt = weeklySeries[Number(g.dataset.ptIdx)]; if (pt) { CA.selectedWeek = pt.week; showPt(); } };
    });
  }

  async function preloadStudentOfficerBadge() {
    if (NP.state?.session?.role !== 'student') return null;
    try {
      const r = await NP.rpc('rpc_v80_student_conduct_analytics', { p_token: NP.state.session.token }, 9000);
      if (r && r.ok) {
        const cnt = (r.my_officer_stat?.save_ops || r.my_officer_stat?.score_entries || (r.officer_logs || []).length);
        CA.studentOfficer = { role_title: r.role_title || '', count: cnt };
        return CA.studentOfficer;
      }
    } catch (e) {}
    return CA.studentOfficer;
  }
  function getStudentOfficer() { return CA.studentOfficer; }

  async function renderStudentConductPro(container) {
    if (!container) return;
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Bảng Xếp Hạng 25 Chi đoàn &amp; Rèn luyện của em...</p></div></div>`;
    let data = null;
    try { data = await NP.rpc('rpc_v80_student_conduct_analytics', { p_token: NP.state.session.token }, 12000); }
    catch (err) {
      if (NP.TkbConduct?.renderStudentConduct) return NP.TkbConduct.renderStudentConduct(container);
      container.innerHTML = `<div class="card"><div class="empty-state"><p>${NP.esc(err.message)}</p></div></div>`;
      return;
    }

    const cls = String(data.class_code || '').toUpperCase(), week1Iso = data.week1_start_date || DEFAULT_WEEK1_ISO;
    const doanUrl = data.doan_portal_url || DEFAULT_DOAN_PORTAL, allSt = data.all_standings || [];
    const myLogs = sortLogsNewestFirst(data.my_logs || []), clsLessons = data.class_lesson_ratings || [], clsMov = data.class_movements || [];
    const psychLib = data.psych_library || [], myAppeals = data.my_appeals || [];
    const availWeeks = getAvailableWeeks(allSt, myLogs, week1Iso);
    if (!CA.selectedWeek || CA.selectedWeek === 'ALL') CA.selectedWeek = availWeeks.length ? `Tuần ${availWeeks[0]}` : 'ALL';
    const selWn = parseWeekNum(CA.selectedWeek) || availWeeks[0] || 0;
    const { rows: rankedRows } = buildRankedStandings(allSt, CA.periodMode, selWn);
    const myRow = rankedRows.find((r) => r.class_code === cls) || null;
    const enc = buildEncouragementMessage(myRow, psychLib);
    const periodTitle = CA.periodMode === 'hk1' ? 'Học kỳ 1' : (CA.periodMode === 'hk2' ? 'Học kỳ 2' : (CA.periodMode === 'year' ? 'Cả năm' : (selWn ? `Tuần ${selWn}` : 'Hiện tại')));
    const weeklySeries = buildClassWeeklySeries(allSt, cls, data.class_collective_logs || [], week1Iso);

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Thi đua Chi đoàn ${NP.esc(cls)} &amp; BXH 25 Lớp</h1>
          <p class="page-sub">${myRow?.gvcn ? `GVCN: <strong>${NP.esc(myRow.gvcn)}</strong>` : ''}${data.role_title ? ` · <span class="badge badge-warm">${NP.icon('star', 'ico-xs')} ${NP.esc(data.role_title)}${data.my_officer_stat?.save_ops ? ` (${data.my_officer_stat.save_ops} lượt)` : ''}</span>` : ''}</p>
        </div>
        <div class="toolbar-right" style="gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" id="btn-s85-bxh-pdf">${NP.icon('download', 'ico-xs')} Tải BXH PDF</button>
          <a href="${NP.esc(doanUrl)}#class=${encodeURIComponent(cls)}&week=${selWn || 1}" target="_blank" rel="noopener" class="btn btn-soft btn-sm v85-doan-ext-btn">${SVG_V85.ext} <span>Hệ thống Thi đua</span></a>
        </div>
      </div>

      <div class="info-banner ${enc.tone}" style="margin-bottom:12px;">
        ${NP.icon('heart', 'ico-sm')}
        <div><strong>${NP.esc(enc.title)}:</strong> ${NP.esc(enc.text)}</div>
      </div>

      <div class="card" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong class="v832-in">${SVG_V85.barchart} BXH 25 Chi đoàn — ${NP.esc(periodTitle)}</strong>
          <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
            <div class="v67-layout-toggle">
              <button type="button" class="v67-lt-btn ${CA.periodMode === 'week' ? 'active' : ''}" data-spmode="week">Tuần</button>
              <button type="button" class="v67-lt-btn ${CA.periodMode === 'hk1' ? 'active' : ''}" data-spmode="hk1">HK1</button>
              <button type="button" class="v67-lt-btn ${CA.periodMode === 'hk2' ? 'active' : ''}" data-spmode="hk2">HK2</button>
              <button type="button" class="v67-lt-btn ${CA.periodMode === 'year' ? 'active' : ''}" data-spmode="year">Cả năm</button>
            </div>
            ${CA.periodMode === 'week' ? `
              <select id="s85-wk-sel" class="form-control" style="width:auto; min-width:130px;">
                ${Array.from({ length: 35 }, (_, idx) => idx + 1).map((w) => {
                  const hasD = availWeeks.includes(w);
                  const rg = getWeekDateRange(w, week1Iso);
                  return `<option value="Tuần ${w}" ${w === selWn ? 'selected' : ''}>Tuần ${w}${rg ? ` (${rg.short})` : ''}${hasD ? ' ●' : ''}</option>`;
                }).join('')}
              </select>` : ''}
          </div>
        </div>
        <div class="card-body">${(CA.periodMode === 'week' && getExcludedWeeksMap(data.unified || {})[selWn])
          ? `<div class="v863-excl-card"><span class="v863-excl-badge">${NP.icon('calendar', 'ico-xs')} Không xét thi đua</span><div class="v863-excl-title">Tuần ${selWn} — ${NP.esc(getExcludedWeeksMap(data.unified || {})[selWn])}</div><div class="v863-excl-sub">Tuần kiểm tra đánh giá không tính vào điểm thi đua.</div></div>`
          : build25ClassBarChartSvg(rankedRows, cls)}</div>
      </div>

      <div class="card" style="margin-bottom:12px;">
        <div class="card-header"><strong>Biến động Thứ hạng Chi đoàn ${NP.esc(cls)} qua các tuần</strong></div>
        <div class="card-body">${buildInteractiveRankChartHtml(weeklySeries, `Tuần ${selWn}`)}</div>
      </div>

      ${clsLessons.length ? `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-header"><strong>Xếp loại Tiết học hằng ngày Chi đoàn ${NP.esc(cls)} (${clsLessons.length} buổi gần đây)</strong></div>
          <div class="card-body" style="padding:8px;">
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Ngày / Thứ</th><th>Buổi</th><th style="text-align:center;">Tốt</th><th style="text-align:center;">Khá</th><th style="text-align:center;">TB</th><th style="text-align:center;">Yếu/Kém</th><th style="text-align:center;">Điểm</th></tr></thead>
              <tbody>
                ${clsLessons.slice(0, 15).map((x) => `<tr>
                  <td><strong>${NP.esc(x.date)}</strong> (${NP.esc(x.dow)})</td><td>${NP.esc(x.session)}</td>
                  <td style="text-align:center; color:#059669; font-weight:800;">${x.tot}</td>
                  <td style="text-align:center; color:#0284C7;">${x.kha}</td><td style="text-align:center;">${x.tb}</td>
                  <td style="text-align:center; color:${(x.yeu + x.kem) > 0 ? '#DC2626' : 'var(--text-muted)'};">${x.yeu + x.kem}</td>
                  <td style="text-align:center; font-weight:900;">${fmtVn(x.score)}đ</td>
                </tr>`).join('')}
              </tbody>
            </table></div>
          </div>
        </div>` : ''}

      <div class="card" style="margin-bottom:12px;">
        <div class="card-header"><strong>Nhật ký Cộng / Trừ Rèn luyện của riêng em (${myLogs.length} lượt)</strong><span class="badge badge-gray">${NP.icon('lock', 'ico-xs')} Riêng tư</span></div>
        <div class="card-body" style="padding:8px;">
          ${!myLogs.length ? `<div class="info-banner success" style="margin:6px;">${NP.icon('check', 'ico-sm')}<div><strong>Nề nếp tốt · 0 vi phạm:</strong> Tiếp tục giữ vững tinh thần học tập và rèn luyện tích cực nhé!</div></div>` : `
            <div class="v86-stu-log-cards">
              ${myLogs.slice(0, 60).map((l) => {
                const p = Number(l.points) || 0;
                const rec = getLogRecorder(l);
                return `<div class="v86-stu-log-card">
                  <div class="v86-slc-top">
                    <span class="v86-slc-when"><strong>${NP.esc(l.week_label || '')}</strong> · ${NP.esc(l.log_date || '')}</span>
                    <span class="v86-slc-pts ${p > 0 ? 'is-pos' : (p < 0 ? 'is-neg' : 'is-zero')}">${p > 0 ? '+' : ''}${fmtVn(p)}đ</span>
                  </div>
                  <div class="v86-slc-desc">${NP.esc(l.description || '')}</div>
                  ${rec ? `<div class="v86-slc-rec">${NP.icon('user', 'ico-xs')} ${NP.esc(rec)}</div>` : ''}
                </div>`;
              }).join('')}
            </div>
            <div class="table-wrap v86-stu-log-table"><table class="data-table">
              <thead><tr><th>Tuần / Ngày</th><th>Nội dung ghi nhận</th><th style="text-align:center;">Điểm</th><th>Cán bộ ghi</th></tr></thead>
              <tbody>
                ${myLogs.slice(0, 60).map((l) => {
                  const p = Number(l.points) || 0;
                  return `<tr>
                    <td style="white-space:nowrap;"><strong>${NP.esc(l.week_label || '')}</strong><div style="font-size:11px; color:var(--text-muted);">${NP.esc(l.log_date || '')}</div></td>
                    <td style="font-size:12.4px;">${NP.esc(l.description || '')}</td>
                    <td style="text-align:center; font-weight:900; color:${p > 0 ? '#059669' : (p < 0 ? '#DC2626' : 'var(--text-muted)')};">${p > 0 ? '+' : ''}${fmtVn(p)}</td>
                    <td style="font-size:11.6px; color:var(--text-sub);">${NP.esc(getLogRecorder(l) || '—')}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table></div>`}
        </div>
      </div>

      ${clsMov.length ? `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-header"><strong>Gương sáng Đoàn viên Chung sức lớp ${NP.esc(cls)} (${clsMov.length} lượt)</strong></div>
          <div class="card-body" style="padding:8px;">
            <div style="display:flex; flex-direction:column; gap:6px;">
              ${clsMov.slice(0, 15).map((m) => `<div class="v85-daily-item">
                <div style="display:flex; justify-content:space-between; gap:8px;"><strong>${NP.esc(m.name)}</strong><span class="badge badge-success">+${fmtVn(m.points)}đ</span></div>
                <div style="font-size:12px; color:var(--text-sub); margin-top:2px;">${NP.esc(m.activity)} · ${NP.esc(m.date_range || m.week)}</div>
              </div>`).join('')}
            </div>
          </div>
        </div>` : ''}

      ${myAppeals.length ? `
        <div class="card">
          <div class="card-header"><strong>Khiếu nại của em (${myAppeals.length})</strong></div>
          <div class="card-body" style="padding:8px;">
            ${myAppeals.map((a) => `<div class="v85-daily-item" style="margin-bottom:6px;">
              <div style="display:flex; justify-content:space-between; gap:8px;"><strong class="code-mono">${NP.esc(a.appeal_code)}</strong><span class="badge ${a.status === 'approved' ? 'badge-success' : (a.status === 'rejected' ? 'badge-danger' : 'badge-warm')}">${a.status === 'approved' ? 'Đã duyệt' : (a.status === 'rejected' ? 'Từ chối' : 'Chờ duyệt')}</span></div>
              <div style="font-size:12.2px; margin-top:3px;">${NP.esc(a.student_message || '')}</div>
              ${a.admin_reply ? `<div style="font-size:11.8px; color:var(--primary-hover); margin-top:2px;">Phản hồi Đoàn trường: ${NP.esc(a.admin_reply)}</div>` : ''}
            </div>`).join('')}
          </div>
        </div>` : ''}`;

    container.querySelectorAll('[data-spmode]').forEach((b) => { b.onclick = () => { CA.periodMode = b.dataset.spmode; renderStudentConductPro(container); }; });
    const sWk = document.getElementById('s85-wk-sel');
    if (sWk) sWk.onchange = (e) => { CA.selectedWeek = e.target.value; renderStudentConductPro(container); };
    const bSPdf = document.getElementById('btn-s85-bxh-pdf');
    if (bSPdf) bSPdf.onclick = () => exportBxhDocument('pdf', rankedRows, periodTitle, `Trường THPT Chu Văn An A · Bảng Xếp Hạng Thi đua Chi đoàn`);
  }

  async function renderAdminConductPro(container) { return renderHomeroomDashboard(container); }

  NP.ConductAnalytics = {
    version: 'V8.6.3', state: CA,
    renderHomeroomDashboard, renderStudentConductPro, renderAdminConductPro,
    preloadStudentOfficerBadge, getStudentOfficer, runDirectDoanV85Sync, runDirectDoanV86Sync: runDirectDoanV85Sync, getWeekDateRange
  };
})();
