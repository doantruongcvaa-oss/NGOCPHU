// =====================================================================
// NGỌC PHÚ PHYSICS — V7.2 Pro: module-conduct-analytics.js
// Thi đua 25 Chi đoàn Chuyên sâu, Chức danh Ban Cán Sự (Bí thư / Sao đỏ),
// Đồ thị Khối lượng Công việc (Ngày/Tuần/HK/Năm), Đồ thị Thứ hạng Chi đoàn
// & Không gian Quản trị Giáo viên Chủ nhiệm (GVCN)
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const CA = {
    adminPeriod: 'latest',   // 'latest' | 'all' | 'hk1' | 'hk2' | 'year' | 'week:Tuần 14'
    adminSubTab: 'standings', // 'sync' | 'standings' | 'officers' | 'appeals'
    stuPeriod: 'all',        // 'all' | 'latest' | 'hk1' | 'hk2' | 'year' | 'week:...'
    stuSubTab: 'logs',       // 'logs' | 'appeals'
    stuWorkMode: 'week',     // 'day' | 'week' | 'semester' | 'year'
    gvcnClass: '',
    gvcnPeriod: 'latest',
    gvcnWorkMode: 'week',
    gvcnStuFilter: 'all',    // 'all' | 'plus' | 'minus'
    stuOfficerCache: null
  };

  function normVi(s) {
    return (NP.removeAccents ? NP.removeAccents(String(s || '')) : String(s || ''))
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function toTitleCase(s) {
    if (NP.ExamOps?.toTitleCaseVi) return NP.ExamOps.toTitleCaseVi(s);
    return String(s || '').trim();
  }

  function extractWeekNum(label) {
    const m = String(label || '').match(/(\d{1,2})/);
    return m ? parseInt(m[1], 10) : 0;
  }

  function parseScoreFromCell(raw) {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === 'number' && !isNaN(raw)) return raw;
    const s = String(raw).trim();
    if (!s || /^[-–—]+$/.test(s)) return null;
    // Hỗ trợ "205đ (H1)", "198,5 đ", "210.5"
    const m = s.match(/(-?\d+(?:[.,]\d+)?)/);
    if (!m) return null;
    const v = parseFloat(m[1].replace(',', '.'));
    return isNaN(v) ? null : v;
  }

  function parseRankFromCell(raw) {
    if (raw === null || raw === undefined) return null;
    const m = String(raw).match(/(?:h[ạa]ng|h|#)\s*(\d{1,2})/i) || String(raw).match(/^(\d{1,2})$/);
    return m ? parseInt(m[1], 10) : null;
  }

  function r1(n) { return Math.round((Number(n) || 0) * 10) / 10; }
  function fmtVn(n) { return (n === null || n === undefined || isNaN(Number(n))) ? '—' : String(r1(n)).replace('.', ','); }

  // ===================================================================
  // 1. ĐỘNG CƠ TÍNH THỨ HẠNG 25 CHI ĐOÀN THEO TỪNG TUẦN & BIẾN ĐỘNG ▲/▼
  // ===================================================================
  function computeWeeklyRankings(allStandings) {
    const list = Array.isArray(allStandings) ? allStandings : [];
    const weekSet = new Map(); // weekNum -> label

    list.forEach((st) => {
      const wj = st.weekly_json && typeof st.weekly_json === 'object' ? st.weekly_json : {};
      Object.keys(wj).forEach((k) => {
        const val = parseScoreFromCell(wj[k]);
        if (val === null) return;
        const num = extractWeekNum(k);
        if (num > 0 && !weekSet.has(num)) weekSet.set(num, k);
      });
    });

    const weeks = [...weekSet.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([num, label]) => ({ num, label }));

    const latestWeek = weeks.length ? weeks[weeks.length - 1] : null;
    const byWeek = {}; // weekLabel -> Map(class_code -> { score, rank, delta })

    weeks.forEach((wk, wIdx) => {
      const arr = [];
      list.forEach((st) => {
        const wj = st.weekly_json || {};
        // Tìm key khớp đúng weekNum (tránh lệch "Tuần 1" vs "Tuần 01")
        let rawVal = wj[wk.label];
        if (rawVal === undefined) {
          const hitKey = Object.keys(wj).find((k) => extractWeekNum(k) === wk.num);
          if (hitKey) rawVal = wj[hitKey];
        }
        const sc = parseScoreFromCell(rawVal);
        if (sc !== null) {
          arr.push({ class_code: st.class_code, score: sc, explicitRank: parseRankFromCell(rawVal) });
        }
      });

      // Xếp hạng giảm dần theo điểm (đồng điểm cùng hạng)
      arr.sort((a, b) => b.score - a.score || a.class_code.localeCompare(b.class_code));
      const m = new Map();
      const prevMap = wIdx > 0 ? byWeek[weeks[wIdx - 1].label] : null;
      let curRank = 0, lastSc = null;
      arr.forEach((it, idx) => {
        if (lastSc === null || Math.abs(it.score - lastSc) > 0.001) {
          curRank = idx + 1;
          lastSc = it.score;
        }
        const rank = it.explicitRank || curRank;
        const prev = prevMap ? prevMap.get(it.class_code) : null;
        // delta > 0 = TĂNG BẬC (VD H8 -> H5 = +3); delta < 0 = TỤT BẬC
        const delta = (prev && prev.rank) ? (prev.rank - rank) : null;
        m.set(it.class_code, { score: it.score, rank, delta, totalClasses: arr.length });
      });
      byWeek[wk.label] = m;
    });

    return { weeks, latestWeek, byWeek };
  }

  function filterLogsByPeriod(logs, period, latestWeekLabel) {
    const arr = Array.isArray(logs) ? logs : [];
    if (!period || period === 'all' || period === 'year') return arr;
    if (period === 'latest') {
      if (!latestWeekLabel) return arr;
      const targetNum = extractWeekNum(latestWeekLabel);
      return arr.filter((l) => extractWeekNum(l.week_label) === targetNum);
    }
    if (period === 'hk1') {
      return arr.filter((l) => { const n = extractWeekNum(l.week_label); return n === 0 || (n >= 1 && n <= 18); });
    }
    if (period === 'hk2') {
      return arr.filter((l) => { const n = extractWeekNum(l.week_label); return n >= 19; });
    }
    if (period.startsWith('week:')) {
      const targetNum = extractWeekNum(period.slice(5));
      return arr.filter((l) => extractWeekNum(l.week_label) === targetNum);
    }
    return arr;
  }

  function buildPeriodOptionsHtml(weeks, selected, includeAll = true) {
    const latestLbl = weeks.length ? weeks[weeks.length - 1].label : '';
    return `
      ${latestLbl ? `<option value="latest" ${selected === 'latest' ? 'selected' : ''}>Tuần thực tế mới nhất (${NP.esc(latestLbl)})</option>` : ''}
      ${includeAll ? `<option value="all" ${selected === 'all' ? 'selected' : ''}>Tất cả các tuần</option>` : ''}
      <option value="hk1" ${selected === 'hk1' ? 'selected' : ''}>Học kì I (Tuần 1 – 18)</option>
      <option value="hk2" ${selected === 'hk2' ? 'selected' : ''}>Học kì II (Tuần 19 – 35)</option>
      <option value="year" ${selected === 'year' ? 'selected' : ''}>Tổng kết Cả năm học</option>
      ${weeks.length ? `<optgroup label="Chọn từng tuần cụ thể">
        ${[...weeks].reverse().map((w) => `<option value="week:${NP.esc(w.label)}" ${selected === `week:${w.label}` ? 'selected' : ''}>${NP.esc(w.label)}</option>`).join('')}
      </optgroup>` : ''}`;
  }

  // ===================================================================
  // 2. BIỂU ĐỒ SVG 1: XẾP HẠNG CHI ĐOÀN QUA CÁC TUẦN (ĐẢO TRỤC — HẠNG 1 Ở ĐỈNH!)
  // ===================================================================
  function buildClassRankTrajectorySvg(allStandings, classCode) {
    const cls = String(classCode || '').toUpperCase().trim();
    const eng = computeWeeklyRankings(allStandings);
    const pts = [];
    eng.weeks.forEach((wk) => {
      const rec = eng.byWeek[wk.label]?.get(cls);
      if (rec) pts.push({ week: wk.label, wNum: wk.num, rank: rec.rank, score: rec.score, delta: rec.delta, total: rec.totalClasses || 25 });
    });

    if (!pts.length) {
      return `<div style="text-align:center; padding:18px; font-size:12.8px; color:var(--text-muted);">Chưa có dữ liệu từng tuần để vẽ đồ thị biến động thứ hạng Chi đoàn ${NP.esc(cls)}.</div>`;
    }

    const last = pts[pts.length - 1];
    const prev = pts.length >= 2 ? pts[pts.length - 2] : null;
    const diff = prev ? (prev.rank - last.rank) : 0;
    const trendBadge = !prev
      ? `<span class="badge badge-teal">Hạng ${last.rank}/${last.total} (${NP.esc(last.week)})</span>`
      : (diff > 0
        ? `<span class="badge badge-success">▲ Tăng ${diff} bậc (${prev.rank} → ${last.rank}) · Đang tiến bộ!</span>`
        : (diff < 0
          ? `<span class="badge badge-danger">▼ Giảm ${Math.abs(diff)} bậc (${prev.rank} → ${last.rank}) · Cần bứt tốc!</span>`
          : `<span class="badge badge-teal">● Giữ vững Hạng ${last.rank} so với tuần trước</span>`));

    // Lấy tối đa 14 tuần gần nhất cho gọn sắc nét trên điện thoại
    const vis = pts.slice(-14);
    const maxR = Math.max(25, ...vis.map((p) => p.total || 25));
    const W = 560, H = 205, pL = 38, pR = 22, pT = 26, pB = 34;
    const plotW = W - pL - pR, plotH = H - pT - pB, baseY = pT + plotH;
    const n = vis.length;
    const xAt = (i) => n === 1 ? (pL + plotW / 2) : (pL + (i / (n - 1)) * plotW);
    // ĐẢO TRỤC: Hạng 1 ở đỉnh (pT), Hạng 25 ở đáy (baseY)!
    const yAt = (rank) => pT + ((Math.max(1, Math.min(maxR, rank)) - 1) / Math.max(1, maxR - 1)) * plotH;

    let grid = '';
    [1, 5, 10, 15, 20, 25].forEach((rVal) => {
      const y = yAt(rVal).toFixed(1);
      grid += `<line x1="${pL}" y1="${y}" x2="${W - pR}" y2="${y}" stroke="${rVal <= 5 ? '#BAE6FD' : '#E2E8F0'}" stroke-dasharray="${rVal === 1 ? '' : '4,3'}" stroke-width="1"/>` +
        `<text x="${pL - 6}" y="${(Number(y) + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" font-weight="700" fill="${rVal <= 5 ? '#0891B2' : '#64748B'}">H${rVal}</text>`;
    });

    const coords = vis.map((p, i) => ({ x: xAt(i), y: yAt(p.rank), p }));
    let poly = '', area = '';
    if (coords.length >= 2) {
      const str = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
      poly = `<polyline fill="none" stroke="#07A4B5" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${str}"/>`;
      area = `<polygon fill="rgba(7,164,181,0.13)" points="${coords[0].x.toFixed(1)},${baseY.toFixed(1)} ${str} ${coords[coords.length - 1].x.toFixed(1)},${baseY.toFixed(1)}"/>`;
    }

    const nodes = coords.map((c) => {
      const isTop = c.p.rank <= 5;
      const stroke = isTop ? '#059669' : (c.p.rank >= 20 ? '#DC2626' : '#07A4B5');
      return `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="5" fill="#FFFFFF" stroke="${stroke}" stroke-width="3"/>` +
        `<text x="${c.x.toFixed(1)}" y="${Math.max(13, c.y - 9).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="900" fill="${stroke}">H${c.p.rank}</text>` +
        `<text x="${c.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#475569">T${c.p.wNum}</text>`;
    }).join('');

    return `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
        <span style="font-size:12px; color:var(--text-sub); font-weight:700;">Đường đi lên = Tăng hạng (Hạng 1 cao nhất)</span>
        ${trendBadge}
      </div>
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">
        ${grid}${area}${poly}${nodes}
      </svg>`;
  }

  // ===================================================================
  // 3. BIỂU ĐỒ SVG 2: KHỐI LƯỢNG CÔNG VIỆC BAN CÁN SỰ (NGÀY / TUẦN / HK / NĂM)
  // ===================================================================
  function aggregateWorkloadBuckets(events, mode) {
    const arr = Array.isArray(events) ? events : [];
    const map = new Map();
    const inc = (key, label, sortKey) => {
      if (!map.has(key)) map.set(key, { key, label, sortKey, count: 0, plus: 0, minus: 0 });
      return map.get(key);
    };

    if (mode === 'day') {
      arr.forEach((e) => {
        const raw = String(e.log_date || '').trim();
        if (!raw) return;
        const m = raw.match(/(\d{1,2})[./-](\d{1,2})(?:[./-](\d{4}))?/);
        const lbl = m ? `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}` : raw.slice(0, 5);
        const sk = m ? `${m[3] || '2026'}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : raw;
        const b = inc(sk, lbl, sk);
        b.count++;
        if (Number(e.points) > 0) b.plus++; else if (Number(e.points) < 0) b.minus++;
      });
      return [...map.values()].sort((a, b) => a.sortKey.localeCompare(b.sortKey)).slice(-12);
    }

    if (mode === 'week') {
      arr.forEach((e) => {
        const wNum = extractWeekNum(e.week_label);
        if (!wNum) return;
        const b = inc(wNum, `T${wNum}`, wNum);
        b.count++;
        if (Number(e.points) > 0) b.plus++; else if (Number(e.points) < 0) b.minus++;
      });
      return [...map.values()].sort((a, b) => a.sortKey - b.sortKey).slice(-14);
    }

    if (mode === 'semester') {
      const b1 = inc('hk1', 'Học kì I', 1);
      const b2 = inc('hk2', 'Học kì II', 2);
      arr.forEach((e) => {
        const wNum = extractWeekNum(e.week_label);
        const tgt = (wNum >= 19) ? b2 : b1;
        tgt.count++;
        if (Number(e.points) > 0) tgt.plus++; else if (Number(e.points) < 0) tgt.minus++;
      });
      return [b1, b2];
    }

    // 'year' — Tổng hợp Cả năm học phân theo nhóm tác nghiệp
    const bAll = inc('all', 'Tổng lượt', 1);
    const bPlus = inc('plus', 'Điểm cộng', 2);
    const bMinus = inc('minus', 'Điểm trừ', 3);
    const bRec = inc('rec', 'Gỡ điểm', 4);
    arr.forEach((e) => {
      bAll.count++;
      if (e.category === 'recover') bRec.count++;
      else if (Number(e.points) > 0 || e.category === 'plus') bPlus.count++;
      else bMinus.count++;
    });
    return [bAll, bPlus, bMinus, bRec];
  }

  function buildWorkloadChartSvg(events, mode = 'week') {
    const buckets = aggregateWorkloadBuckets(events, mode);
    if (!buckets.length || buckets.every((b) => b.count === 0)) {
      return `<div style="text-align:center; padding:18px; font-size:12.5px; color:var(--text-muted);">Chưa ghi nhận lượt cập nhật điểm thi đua nào trong khung thời gian này.</div>`;
    }
    const maxV = Math.max(4, ...buckets.map((b) => b.count));
    const W = 540, H = 185, pL = 34, pR = 16, pT = 24, pB = 34;
    const plotW = W - pL - pR, plotH = H - pT - pB, baseY = pT + plotH;
    const step = plotW / buckets.length;
    const barW = Math.min(44, step * 0.56);

    let grid = '';
    [0, 0.5, 1].forEach((f) => {
      const val = Math.round(maxV * f);
      const y = (baseY - f * plotH).toFixed(1);
      grid += `<line x1="${pL}" y1="${y}" x2="${W - pR}" y2="${y}" stroke="#E2E8F0" stroke-dasharray="${f === 0 ? '' : '4,3'}" stroke-width="1"/>` +
        `<text x="${pL - 6}" y="${(Number(y) + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" font-weight="700" fill="#64748B">${val}</text>`;
    });

    const bars = buckets.map((b, i) => {
      const cx = pL + step * i + step / 2;
      const h = Math.max(b.count > 0 ? 4 : 0, (b.count / maxV) * plotH);
      const y = baseY - h;
      const fill = (mode === 'year' && b.key === 'plus') ? '#10B981' : ((mode === 'year' && b.key === 'minus') ? '#F59E0B' : '#07A4B5');
      return `<rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${fill}" opacity="0.90"/>` +
        `<text x="${cx.toFixed(1)}" y="${Math.max(13, y - 6).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="900" fill="#0F4C5C">${b.count}</text>` +
        `<text x="${cx.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="9.8" font-weight="700" fill="#475569">${NP.esc(b.label)}</text>`;
    }).join('');

    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">${grid}${bars}</svg>`;
  }

  // ===================================================================
  // 4. LỜI KHUYÊN & ĐỘNG VIÊN TÍCH CỰC CÁ NHÂN HÓA CHO HỌC SINH
  // ===================================================================
  function buildPositiveAdviceHtml(filteredLogs, officerObj, rankDelta) {
    const plusCnt = filteredLogs.filter((l) => Number(l.points) > 0).length;
    const minusCnt = filteredLogs.filter((l) => Number(l.points) < 0).length;
    const plusPts = filteredLogs.filter((l) => Number(l.points) > 0).reduce((a, b) => a + Number(b.points), 0);
    const minusPts = filteredLogs.filter((l) => Number(l.points) < 0).reduce((a, b) => a + Number(b.points), 0);

    let title = 'Lời động viên nề nếp & rèn luyện';
    let msg = '';
    if (minusCnt === 0 && plusCnt > 0) {
      title = 'Gương sáng nề nếp & phong trào!';
      msg = `Tuyệt vời! Em không có bất kỳ lỗi trừ điểm nào và còn đóng góp +${fmtVn(plusPts)} điểm cộng tích cực cho Chi đoàn. Hãy tiếp tục lan tỏa năng lượng gương mẫu này đến các bạn nhé!`;
    } else if (minusCnt === 0) {
      title = 'Phong độ rèn luyện rất ổn định!';
      msg = 'Em đang giữ nề nếp cực kỳ tốt, không bị nhắc nhở lỗi nào. Em có thể tích cực tham gia thêm Hoa điểm 9–10 hoặc hoạt động phong trào Đoàn để ghi điểm cộng rực rỡ cho tập thể lớp nhé!';
    } else if (plusPts >= Math.abs(minusPts)) {
      title = 'Tinh thần sửa sai & đóng góp rất đáng khen!';
      msg = `Dù có ${minusCnt} lượt nhắc nhở nhỏ (${fmtVn(minusPts)}đ), nhưng em đã nỗ lực bù đắp bằng +${fmtVn(plusPts)} điểm cộng. Chỉ cần chú ý thêm giờ giấc và nội quy là điểm rèn luyện sẽ hoàn hảo!`;
    } else {
      title = 'Mỗi ngày tiến bộ thêm một chút nhé!';
      msg = `Trong giai đoạn đang chọn em có ${minusCnt} lượt nhắc nhở (${fmtVn(minusPts)}đ). Đừng lo lắng — em xem kỹ nội dung bên dưới để rút kinh nghiệm, đồng thời tích cực phát biểu, đạt điểm tốt và tham gia phong trào để gỡ điểm cho bản thân và Chi đoàn nhé!`;
    }

    if (officerObj && officerObj.role_title) {
      msg += ` Cảm ơn ${officerObj.role_title} đã luôn trách nhiệm đồng hành cùng Ban Thi đua nhà trường!`;
    } else if (rankDelta && rankDelta > 0) {
      msg += ` Chi đoàn lớp em vừa tăng ${rankDelta} bậc — cả lớp cùng giữ đà đi lên nhé!`;
    }

    return `
      <div class="v54-coach-card" style="margin-bottom:10px;">
        <div class="v54-coach-ico">${NP.icon('award', 'ico-sm')}</div>
        <div>
          <div class="v54-coach-hdr"><strong>${NP.esc(title)}</strong></div>
          <div class="v54-coach-body">${NP.esc(msg)}</div>
        </div>
      </div>`;
  }

  // ===================================================================
  // 5. NÂNG CẤP ADMIN -> THI ĐUA ĐOÀN (4 TAB: ĐỒNG BỘ · 25 CHI ĐOÀN TUẦN/HK/NĂM · BAN CÁN SỰ · KHIẾU NẠI)
  // ===================================================================
  async function renderAdminConductPro(container, legacySyncCtx) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Trung tâm Thi đua 25 Chi đoàn &amp; Ban cán sự...</p></div></div>`;
    let data = null;
    try {
      data = await NP.rpc('rpc_admin_get_conduct_console', { p_token: NP.state.session.token }, 14000);
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt SQL V7.2 Thi đua Đoàn') : { kind: 'other', title: 'Chưa tải được Thi đua Đoàn', detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:24px;">
        <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
        <h3>${NP.esc(ce.title)}</h3>
        <p style="max-width:450px; margin:6px auto 12px;">${NP.esc(ce.detail)}</p>
        ${ce.kind === 'session'
          ? `<button type="button" class="btn btn-primary btn-sm" id="btn-ca-relogin">Đăng nhập lại</button>`
          : `<button type="button" class="btn btn-soft btn-sm" id="btn-ca-retry">Thử lại</button>`}
      </div></div>`;
      const b1 = document.getElementById('btn-ca-retry'); if (b1) b1.onclick = () => renderAdminConductPro(container, legacySyncCtx);
      const b2 = document.getElementById('btn-ca-relogin'); if (b2) b2.onclick = () => NP.logout?.();
      return;
    }

    const standings = data.standings || [];
    const officers = data.officers || [];
    const appeals = data.appeals || [];
    const pendApp = appeals.filter((a) => a.status === 'pending').length;
    const unsyncedApp = appeals.filter((a) => !a.synced_to_doan).length;
    const eng = computeWeeklyRankings(standings);
    const sub = CA.adminSubTab || 'standings';

    container.innerHTML = `
      <div class="v66-kpi-row" style="margin-bottom:10px;">
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('award', 'ico-sm')}</span><strong class="v66-kpi-num">${standings.length}</strong></div>
          <div class="v66-kpi-lbl">Chi đoàn (${eng.latestWeek ? NP.esc(eng.latestWeek.label) : 'Đồng bộ'})</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('fileText', 'ico-sm')}</span><strong class="v66-kpi-num">${(data.total_logs || 0).toLocaleString('vi-VN')}</strong></div>
          <div class="v66-kpi-lbl">Lượt điểm cá nhân</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('users', 'ico-sm')}</span><strong class="v66-kpi-num">${officers.length}</strong></div>
          <div class="v66-kpi-lbl">Bí thư / Sao đỏ</div>
        </div>
      </div>

      <div class="v67-sw-tabs v68-cols-4" style="margin-bottom:10px;">
        <button type="button" class="v67-sw-tab ${sub === 'standings' ? 'active' : ''}" data-cap-tab="standings">25 Chi đoàn</button>
        <button type="button" class="v67-sw-tab ${sub === 'officers' ? 'active' : ''}" data-cap-tab="officers">Ban cán sự (${officers.length})</button>
        <button type="button" class="v67-sw-tab ${sub === 'sync' ? 'active' : ''}" data-cap-tab="sync">Cầu nối &amp; ĐB</button>
        <button type="button" class="v67-sw-tab ${sub === 'appeals' ? 'active' : ''}" data-cap-tab="appeals">Khiếu nại (${pendApp})</button>
      </div>
      <div id="v72-cadm-body"></div>`;

    container.querySelectorAll('[data-cap-tab]').forEach((b) => {
      b.onclick = () => { CA.adminSubTab = b.dataset.capTab; renderAdminConductPro(container, legacySyncCtx); };
    });

    const body = document.getElementById('v72-cadm-body');
    if (sub === 'standings') {
      const per = CA.adminPeriod || (eng.latestWeek ? 'latest' : 'hk1');
      // Dựng bảng xếp hạng đúng theo giai đoạn chọn!
      const rows = standings.map((s) => {
        let score = null, rank = null, delta = null, rating = '';
        if (per === 'hk1') {
          score = s.hk1_avg; rank = parseRankFromCell(s.hk1_rank); rating = s.hk1_rating || '';
        } else if (per === 'hk2') {
          score = s.hk2_avg; rank = parseRankFromCell(s.hk2_rank); rating = s.hk2_rating || '';
        } else if (per === 'year' || per === 'all') {
          score = s.year_avg ?? s.hk1_avg ?? s.current_score;
          rank = parseRankFromCell(s.year_rank) || parseRankFromCell(s.hk1_rank);
          rating = s.year_rating || s.hk1_rating || '';
        } else {
          const wkLbl = (per === 'latest') ? (eng.latestWeek?.label || '') : per.slice(5);
          const rec = wkLbl ? eng.byWeek[wkLbl]?.get(s.class_code) : null;
          if (rec) { score = rec.score; rank = rec.rank; delta = rec.delta; }
          else { score = s.current_score; rank = parseRankFromCell(s.hk1_rank); }
          rating = s.hk1_rating || s.year_rating || '';
        }
        return { class_code: s.class_code, gvcn: toTitleCase(s.homeroom_teacher || ''), score, rank, delta, rating, raw: s };
      });
      rows.sort((a, b) => ((a.rank || 999) - (b.rank || 999)) || ((Number(b.score) || 0) - (Number(a.score) || 0)) || a.class_code.localeCompare(b.class_code));

      const periodLabel = per === 'latest' ? (eng.latestWeek ? eng.latestWeek.label : 'Mới nhất') : (per === 'hk1' ? 'Học kì I' : (per === 'hk2' ? 'Học kì II' : (per === 'year' ? 'Cả năm học' : (per === 'all' ? 'Tất cả các tuần' : per.slice(5)))));

      body.innerHTML = `
        <div class="card">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong>Bảng Xếp Hạng 25 Chi đoàn · ${NP.esc(periodLabel)}</strong>
            <select id="v72-adm-per" class="form-control" style="width:auto; min-width:190px; height:32px; font-size:12.2px; font-weight:800; padding:2px 8px;">
              ${buildPeriodOptionsHtml(eng.weeks, per, true)}
            </select>
          </div>
          <div class="card-body" style="padding:8px;">
            ${!rows.length ? `<div class="empty-state" style="padding:24px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có dữ liệu 25 Chi đoàn. Mở tab <strong>Cầu nối &amp; ĐB</strong> để đồng bộ.</p></div>` : `
              <div class="table-wrap"><table class="data-table">
                <thead><tr><th style="text-align:center;">Hạng</th><th>Chi đoàn</th><th>GVCN</th><th style="text-align:center;">Điểm</th><th style="text-align:center;">Biến động</th><th>Xếp loại</th></tr></thead>
                <tbody>
                  ${rows.map((r) => {
                    const dHtml = (r.delta === null || r.delta === undefined) ? '<span style="color:var(--text-muted);">—</span>'
                      : (r.delta > 0 ? `<span class="badge badge-success" style="font-size:10.5px;">▲ +${r.delta}</span>`
                      : (r.delta < 0 ? `<span class="badge badge-danger" style="font-size:10.5px;">▼ ${r.delta}</span>` : '<span class="badge badge-gray" style="font-size:10.5px;">● 0</span>'));
                    return `<tr>
                      <td style="text-align:center;"><strong class="badge ${r.rank && r.rank <= 3 ? 'badge-warm' : 'badge-teal'}">${r.rank ? `Hạng ${r.rank}` : '—'}</strong></td>
                      <td><strong class="code-mono">${NP.esc(r.class_code)}</strong></td>
                      <td>${NP.esc(r.gvcn || '—')}</td>
                      <td style="text-align:center; font-weight:900; color:var(--primary-hover);">${fmtVn(r.score)}</td>
                      <td style="text-align:center;">${dHtml}</td>
                      <td><span class="badge badge-gray" style="font-size:10.5px;">${NP.esc(r.rating || 'Đạt chuẩn')}</span></td>
                    </tr>`;
                  }).join('')}
                </tbody>
              </table></div>`}
          </div>
        </div>`;

      document.getElementById('v72-adm-per').onchange = (e) => { CA.adminPeriod = e.target.value; renderAdminConductPro(container, legacySyncCtx); };
    } else if (sub === 'officers') {
      body.innerHTML = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-header"><strong>Gán nhanh Chức danh Ban Cán Sự (Bí thư · Sao đỏ · Lớp trưởng)</strong></div>
          <div class="card-body">
            <div class="form-grid-3">
              <div class="form-group"><label class="form-label">Mã vnEdu hoặc Họ tên HS *</label><input id="of-id" class="form-control" placeholder="VD: 2404487713 hoặc Lê Nguyên Tấn Dũng" /></div>
              <div class="form-group"><label class="form-label">Lớp</label><input id="of-cls" class="form-control code-mono" placeholder="VD: 12B1" /></div>
              <div class="form-group"><label class="form-label">Chức danh *</label>
                <select id="of-role" class="form-control">
                  <option value="Bí thư Chi đoàn">Bí thư Chi đoàn</option>
                  <option value="Phó Bí thư Chi đoàn">Phó Bí thư Chi đoàn</option>
                  <option value="Sao đỏ">Sao đỏ</option>
                  <option value="Lớp trưởng">Lớp trưởng</option>
                  <option value="Cờ đỏ / Ban Thi đua">Cờ đỏ / Ban Thi đua</option>
                </select>
              </div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
              <input id="of-alias" class="form-control" style="flex:1; min-width:200px; height:34px; font-size:12.5px;" placeholder="Tên ghi nhận trong sheet CHI_TIET_DIEM (nếu khác họ tên đầy đủ)" />
              <button type="button" class="btn btn-primary btn-sm" id="btn-of-add">${NP.icon('plus', 'ico-sm')} Gán chức danh</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><strong>Danh sách Bí thư / Sao đỏ đang theo dõi khối lượng công việc (${officers.length})</strong></div>
          <div class="card-body" style="padding:8px;">
            ${!officers.length ? `<div class="empty-state" style="padding:20px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có danh sách Ban cán sự. Hệ thống sẽ tự đọc từ Cầu nối V7.2 hoặc Admin gán nhanh ở khung trên.</p></div>` : `
              <div class="table-wrap"><table class="data-table">
                <thead><tr><th>Lớp</th><th>Họ và tên</th><th>Mã vnEdu</th><th>Chức danh</th><th style="text-align:right;">Xóa</th></tr></thead>
                <tbody>
                  ${officers.map((o) => `<tr>
                    <td class="code-mono"><strong>${NP.esc(o.class_code || '—')}</strong></td>
                    <td><strong>${NP.esc(o.student_name || '—')}</strong>${o.recorder_alias ? `<div style="font-size:11px; color:var(--text-muted);">Bí danh ghi nhận: ${NP.esc(o.recorder_alias)}</div>` : ''}</td>
                    <td class="code-mono">${NP.esc(o.student_vnedu)}</td>
                    <td><span class="badge badge-warm">★ ${NP.esc(o.role_title)}</span></td>
                    <td style="text-align:right;"><button type="button" class="btn-icon danger" data-del-of="${NP.esc(o.student_vnedu)}">${NP.icon('trash', 'ico-sm')}</button></td>
                  </tr>`).join('')}
                </tbody>
              </table></div>`}
          </div>
        </div>`;

      document.getElementById('btn-of-add').onclick = async () => {
        const raw = document.getElementById('of-id').value.trim();
        const isNum = /^\d{6,}$/.test(raw.replace(/\s+/g, ''));
        if (!raw) return NP.toast('Nhập Mã vnEdu hoặc Họ tên học sinh.', 'warn');
        try {
          const r = await NP.rpc('rpc_admin_save_conduct_officer', {
            p_token: NP.state.session.token,
            p_payload: {
              student_vnedu: isNum ? raw : '',
              student_name: isNum ? '' : raw,
              class_code: document.getElementById('of-cls').value.trim().toUpperCase(),
              role_title: document.getElementById('of-role').value,
              recorder_alias: document.getElementById('of-alias').value.trim()
            }
          });
          NP.toast(r.message || 'Đã gán chức danh!', 'success');
          renderAdminConductPro(container, legacySyncCtx);
        } catch (err) { NP.toast(err.message, 'error'); }
      };

      body.querySelectorAll('[data-del-of]').forEach((b) => {
        b.onclick = async () => {
          if (!confirm('Gỡ chức danh Ban cán sự của học sinh này?')) return;
          try {
            await NP.rpc('rpc_admin_delete_conduct_officer', { p_token: NP.state.session.token, p_student_vnedu: b.dataset.delOf });
            NP.toast('Đã gỡ chức danh.', 'success');
            renderAdminConductPro(container, legacySyncCtx);
          } catch (err) { NP.toast(err.message, 'error'); }
        };
      });
    } else if (sub === 'sync') {
      body.innerHTML = `
        <div class="card">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <div>
              <strong>Cầu nối 2 chiều Apps Script Đoàn trường V7.2 ↔ NGỌC PHÚ PHYSICS</strong>
              <div style="font-size:11.5px; color:var(--text-sub);">Lần đồng bộ gần nhất: <strong>${data.last_sync_at ? NP.fmtDateTime(data.last_sync_at) : 'Chưa đồng bộ'}</strong></div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-doan-sync-v72" ${data.has_bridge ? '' : 'disabled'}>${NP.icon('refresh', 'ico-sm')} Đồng bộ 2 chiều ngay${unsyncedApp ? ` (+đẩy ${unsyncedApp} KN)` : ''}</button>
          </div>
          <div class="card-body">
            <div class="form-group">
              <label class="form-label">Link Web App Cầu nối Đoàn trường (<code>V72_DoanTruong_Bridge_AppsScript.gs</code>)</label>
              <input id="doan-br-url" class="form-control" value="${NP.esc(data.bridge_url || '')}" placeholder="https://script.google.com/macros/s/.../exec" />
            </div>
            <div class="form-group">
              <label class="form-label">Khóa bí mật Cầu nối (<code>DOAN_BRIDGE_SECRET</code>)</label>
              <input id="doan-br-sec" class="form-control code-mono" type="password" value="${NP.esc(data.bridge_secret || '')}" placeholder="Nhập đúng chuỗi DOAN_BRIDGE_SECRET" />
            </div>
            <button type="button" class="btn btn-soft btn-sm" id="btn-doan-save-v72">${NP.icon('save', 'ico-sm')} Lưu cấu hình Cầu nối</button>
          </div>
        </div>`;

      document.getElementById('btn-doan-save-v72').onclick = async () => {
        try {
          const r = await NP.rpc('rpc_admin_save_doan_bridge', {
            p_token: NP.state.session.token,
            p_bridge_url: document.getElementById('doan-br-url').value.trim(),
            p_bridge_secret: document.getElementById('doan-br-sec').value.trim()
          });
          NP.toast(r.message || 'Đã lưu cấu hình Cầu nối!', 'success');
          renderAdminConductPro(container, legacySyncCtx);
        } catch (err) { NP.toast(err.message, 'error'); }
      };

      document.getElementById('btn-doan-sync-v72').onclick = async () => {
        const btn = document.getElementById('btn-doan-sync-v72');
        btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang đồng bộ 2 chiều V7.2...`;
        try {
          let pushed = 0;
          for (const ap of appeals.filter((x) => !x.synced_to_doan)) {
            const pResp = await fetch(data.bridge_url, {
              method: 'POST', mode: 'cors', redirect: 'follow',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                action: 'push_conduct_appeal', secret: data.bridge_secret,
                appealCode: ap.appeal_code, classCode: ap.class_code, studentName: ap.student_name,
                studentVnedu: ap.student_vnedu, weekLabel: ap.week_label, logSummary: ap.log_summary,
                logDate: ap.log_date, reason: ap.reason, evidenceUrl: ap.evidence_url || ''
              })
            });
            const pj = await pResp.json().catch(() => null);
            if (pj && pj.ok) {
              await NP.rpc('rpc_student_mark_appeal_synced', { p_token: NP.state.session.token, p_appeal_id: ap.id });
              pushed++;
            }
          }
          const resp = await fetch(data.bridge_url, {
            method: 'POST', mode: 'cors', redirect: 'follow',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'pull_conduct_snapshot', secret: data.bridge_secret })
          });
          const j = await resp.json();
          if (!j || !j.ok) throw new Error(j?.error || 'Không đọc được dữ liệu từ Cầu nối Đoàn trường.');
          const syncRes = await NP.rpc('rpc_admin_sync_conduct_data', {
            p_token: NP.state.session.token,
            p_standings: j.standings || [],
            p_logs: j.logs || [],
            p_appeals_status: j.appeals_status || [],
            p_mode: 'merge',
            p_officers: j.officers || [],
            p_recorder_events: j.recorder_events || []
          }, 28000);
          NP.toast(`${syncRes.message}${pushed ? ` • Đã chuyển ${pushed} đơn KN sang Đoàn trường!` : ''}`, 'success');
          renderAdminConductPro(container, legacySyncCtx);
        } catch (err) {
          NP.toast(err.message || 'Lỗi đồng bộ Cầu nối Đoàn trường.', 'error');
          btn.disabled = false; btn.textContent = 'Đồng bộ 2 chiều ngay';
        }
      };
    } else {
      // Tab Khiếu nại (giữ nguyên đầy đủ tính năng duyệt & phản hồi!)
      body.innerHTML = !appeals.length
        ? `<div class="card"><div class="empty-state" style="padding:24px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có đơn khiếu nại điểm thi đua nào từ học sinh.</p></div></div>`
        : `<div style="display:flex; flex-direction:column; gap:10px;">
            ${appeals.map((a, idx) => `
              <div class="card"><div class="card-body" style="padding:12px 14px;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:5px;">
                  <div><span class="badge badge-teal code-mono">${NP.esc(a.appeal_code)}</span> <strong style="margin-left:4px;">${NP.esc(a.student_name)}</strong> (${NP.esc(a.class_code)})</div>
                  <div style="display:flex; gap:5px;">
                    <span class="badge ${a.synced_to_doan ? 'badge-success' : 'badge-gray'}" style="font-size:10px;">${a.synced_to_doan ? '✓ Đã sang Đoàn' : 'Chờ đồng bộ'}</span>
                    <span class="badge ${a.status === 'approved' ? 'badge-success' : (a.status === 'rejected' ? 'badge-danger' : 'badge-warm')}">${a.status === 'approved' ? 'Đã duyệt' : (a.status === 'rejected' ? 'Từ chối' : 'Chờ duyệt')}</span>
                  </div>
                </div>
                <div style="font-size:12px; color:var(--text-sub); margin-bottom:5px;">Lỗi: <strong>${NP.esc(a.log_summary)}</strong>${a.week_label ? ` · ${NP.esc(a.week_label)}` : ''}</div>
                <div class="v68-fb-q" style="margin-bottom:6px;">“${NP.esc(a.reason)}”</div>
                ${a.admin_reply ? `<div class="v68-fb-a" style="margin-bottom:6px;"><strong>Phản hồi Ban Thi đua:</strong> ${NP.esc(a.admin_reply)}</div>` : ''}
                ${data.is_admin ? `<button type="button" class="btn btn-primary btn-sm" data-adm-ap-v72="${idx}">${NP.icon('edit', 'ico-sm')} Duyệt / Phản hồi</button>` : ''}
              </div></div>`).join('')}
          </div>`;
      body.querySelectorAll('[data-adm-ap-v72]').forEach((b) => {
        b.onclick = () => {
          const ap = appeals[Number(b.dataset.admApV72)];
          NP.openModal({
            title: `Xử lý khiếu nại ${ap.appeal_code}`, icon: 'flag',
            bodyHtml: `
              <div class="v68-fb-q" style="margin-bottom:10px;"><strong>${NP.esc(ap.student_name)} (${NP.esc(ap.class_code)}):</strong><br/>“${NP.esc(ap.reason)}”</div>
              <div class="form-group"><label class="form-label">Quyết định Ban Thi đua</label>
                <select id="ap72-st" class="form-control"><option value="approved" ${ap.status === 'approved' ? 'selected' : ''}>Chấp nhận — Miễn trừ / Gỡ điểm</option><option value="rejected" ${ap.status === 'rejected' ? 'selected' : ''}>Từ chối khiếu nại</option><option value="pending" ${ap.status === 'pending' ? 'selected' : ''}>Đang xác minh thêm</option></select>
              </div>
              <div class="form-group"><label class="form-label">Phản hồi gửi học sinh</label><textarea id="ap72-txt" class="form-control" rows="3">${NP.esc(ap.admin_reply || '')}</textarea></div>`,
            footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button><button type="button" class="btn btn-primary btn-sm" id="btn-ap72-save">Lưu kết quả</button>`
          });
          document.getElementById('btn-ap72-save').onclick = async () => {
            try {
              await NP.rpc('rpc_admin_reply_conduct_appeal', {
                p_token: NP.state.session.token, p_appeal_id: ap.id,
                p_status: document.getElementById('ap72-st').value, p_reply: document.getElementById('ap72-txt').value.trim()
              });
              NP.closeModal(); NP.toast('Đã cập nhật trạng thái khiếu nại!', 'success');
              renderAdminConductPro(container, legacySyncCtx);
            } catch (err) { NP.toast(err.message, 'error'); }
          };
        };
      });
    }
  }

  // ===================================================================
  // 6. CỔNG HỌC SINH: THI ĐUA CHI ĐOÀN + ĐỒ THỊ HẠNG TUẦN + CHỨC DANH & CÔNG VIỆC BÍ THƯ/SAO ĐỎ
  // ===================================================================
  async function renderStudentConductPro(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải điểm Thi đua, Đồ thị Chi đoàn &amp; Hồ sơ Ban cán sự...</p></div></div>`;
    let data = null;
    try {
      data = await NP.rpc('rpc_get_student_conduct_hub', { p_token: NP.state.session.token }, 14000);
      CA.stuOfficerCache = data.officer || null;
    } catch (err) {
      container.innerHTML = `<div class="card"><div class="empty-state">
        <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
        <h3>Chưa kết nối dữ liệu Thi đua Đoàn trường</h3>
        <p style="max-width:420px; margin:6px auto 12px;">${NP.esc(err.message || 'Thử lại sau vài giây.')}</p>
      </div></div>`;
      return;
    }

    const st = data.class_standing;
    const allSt = data.all_standings || [];
    const cls = data.class_code || '';
    const logsAll = data.my_logs || [];
    const appeals = data.my_appeals || [];
    const officer = data.officer || null;
    const workload = data.officer_workload || [];
    const eng = computeWeeklyRankings(allSt);
    const latestRec = (eng.latestWeek && cls) ? eng.byWeek[eng.latestWeek.label]?.get(cls) : null;

    const filteredLogs = filterLogsByPeriod(logsAll, CA.stuPeriod, eng.latestWeek?.label || '');
    const plusSum = filteredLogs.filter((l) => Number(l.points) > 0).reduce((a, b) => a + Number(b.points), 0);
    const minusSum = filteredLogs.filter((l) => Number(l.points) < 0).reduce((a, b) => a + Number(b.points), 0);
    const sub = CA.stuSubTab || 'logs';

    container.innerHTML = `
      <div class="v67-sw-head" style="margin-bottom:10px;">
        <div style="min-width:0;">
          <div class="v67-sw-title" style="font-size:15.5px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <span>Thi đua &amp; Rèn luyện · Chi đoàn ${NP.esc(cls)}</span>
            ${officer ? `<span class="badge badge-warm v72-officer-pill">★ ${NP.esc(officer.role_title)}</span>` : ''}
          </div>
          <div class="v67-sw-sub">Chỉ hiển thị nhật ký riêng của em &amp; thứ hạng Chi đoàn${data.last_sync_at ? ` · Cập nhật ${NP.fmtDateTime(data.last_sync_at)}` : ''}</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-stu-new-ap72" style="white-space:nowrap;">${NP.icon('flag', 'ico-sm')} Khiếu nại</button>
      </div>

      <!-- Bộ lọc Tuần học thực tế / Tất cả tuần / HK1 / HK2 / Cả năm -->
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
        <span style="font-size:12px; font-weight:800; color:var(--text-sub);">Giai đoạn thống kê:</span>
        <select id="v72-stu-per" class="form-control" style="width:auto; min-width:190px; height:32px; font-size:12.2px; font-weight:800; padding:2px 8px;">
          ${buildPeriodOptionsHtml(eng.weeks, CA.stuPeriod, true)}
        </select>
      </div>

      ${st ? `
        <div class="v69-cd-hero" style="margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
            <div>
              <span class="badge badge-teal">Chi đoàn ${NP.esc(st.class_code)}</span>
              ${st.homeroom_teacher ? `<span style="font-size:12px; color:var(--text-sub); margin-left:6px;">GVCN: <strong>${NP.esc(toTitleCase(st.homeroom_teacher))}</strong></span>` : ''}
            </div>
            <span class="badge badge-success">${NP.esc(st.hk1_rating || st.year_rating || 'Đạt chuẩn nề nếp')}</span>
          </div>
          <div class="v66-kpi-row" style="margin:0;">
            <div class="v66-kpi-card">
              <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('award', 'ico-sm')}</span><strong class="v66-kpi-num" style="font-size:15.5px;">${latestRec ? `H${latestRec.rank}/${latestRec.totalClasses}` : NP.esc(st.hk1_rank || '—')}</strong></div>
              <div class="v66-kpi-lbl">${eng.latestWeek ? NP.esc(eng.latestWeek.label) : 'Thứ hạng'}</div>
            </div>
            <div class="v66-kpi-card">
              <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('check', 'ico-sm')}</span><strong class="v66-kpi-num">${plusSum > 0 ? `+${fmtVn(plusSum)}` : '0'}</strong></div>
              <div class="v66-kpi-lbl">Điểm cộng của em</div>
            </div>
            <div class="v66-kpi-card">
              <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('alert', 'ico-sm')}</span><strong class="v66-kpi-num">${fmtVn(minusSum)}</strong></div>
              <div class="v66-kpi-lbl">Điểm trừ của em</div>
            </div>
          </div>
        </div>` : ''}

      <!-- Lời khuyên & Động viên tích cực cá nhân hóa -->
      ${buildPositiveAdviceHtml(filteredLogs, officer, latestRec?.delta)}

      <!-- Đồ thị Biến động Thứ hạng Chi đoàn qua các tuần -->
      <div class="card" style="margin-bottom:10px;">
        <div class="card-header">
          <strong>Biểu đồ Xếp hạng Chi đoàn ${NP.esc(cls)} qua các tuần</strong>
          <span class="badge badge-teal">${eng.weeks.length} tuần</span>
        </div>
        <div class="card-body" style="padding:10px 12px;">
          ${buildClassRankTrajectorySvg(allSt, cls)}
        </div>
      </div>

      <!-- Khung Khối lượng Công việc riêng cho Bí thư / Sao đỏ / Lớp trưởng -->
      ${officer ? `
        <div class="card v72-officer-box" style="margin-bottom:10px;">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <div>
              <strong>★ Tiến độ Công tác Đoàn · ${NP.esc(officer.role_title)}</strong>
              <div style="font-size:11.5px; color:var(--text-sub);">Tổng số lượt đã cập nhật điểm cộng/trừ thi đua: <strong style="color:var(--primary-hover); font-size:13px;">${workload.length} lượt</strong></div>
            </div>
            <div class="v67-layout-toggle">
              ${[
                { k: 'day', l: 'Ngày' }, { k: 'week', l: 'Tuần' }, { k: 'semester', l: 'Học kì' }, { k: 'year', l: 'Năm' }
              ].map((m) => `<button type="button" class="v67-lt-btn ${CA.stuWorkMode === m.k ? 'active' : ''}" data-stu-wm="${m.k}">${m.l}</button>`).join('')}
            </div>
          </div>
          <div class="card-body" style="padding:10px 12px;">
            ${buildWorkloadChartSvg(workload, CA.stuWorkMode)}
          </div>
        </div>` : ''}

      <div class="v67-sw-tabs" style="grid-template-columns:repeat(2, minmax(0,1fr)); margin-bottom:10px;">
        <button type="button" class="v67-sw-tab ${sub === 'logs' ? 'active' : ''}" data-cstu72-tab="logs">Nhật ký của em (${filteredLogs.length})</button>
        <button type="button" class="v67-sw-tab ${sub === 'appeals' ? 'active' : ''}" data-cstu72-tab="appeals">Đơn khiếu nại (${appeals.length})</button>
      </div>

      ${sub === 'logs' ? (
        !filteredLogs.length ? `<div class="card"><div class="empty-state" style="padding:24px 12px;"><p style="font-size:13px; color:var(--text-muted);">Không có lượt cộng/trừ điểm nào trong khoảng thời gian đang chọn.</p></div></div>` : `
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${filteredLogs.map((l, idx) => {
              const isMinus = l.category === 'minus' || Number(l.points) < 0;
              const isRec = l.category === 'recover';
              const badgeCls = isRec ? 'badge-teal' : (isMinus ? 'badge-danger' : 'badge-success');
              const ptsStr = Number(l.points) > 0 ? `+${l.points}đ` : `${l.points}đ`;
              return `<div class="v68-fb-card">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                  <div style="flex:1; min-width:0;">
                    <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center; margin-bottom:4px;">
                      <span class="badge ${badgeCls}">${ptsStr}</span>
                      ${l.rule_code ? `<span class="badge badge-gray code-mono" style="font-size:10px;">${NP.esc(l.rule_code)}</span>` : ''}
                      ${l.week_label ? `<span style="font-size:11.2px; color:var(--text-muted);">${NP.esc(l.week_label)}</span>` : ''}
                      ${l.log_date ? `<span style="font-size:11.2px; color:var(--text-muted);">· ${NP.esc(l.log_date)}</span>` : ''}
                    </div>
                    <div style="font-size:13.2px; font-weight:700; color:var(--text-main);">${NP.esc(l.description)}</div>
                    ${l.recorder ? `<div style="font-size:11.2px; color:var(--text-muted); margin-top:2px;">Ghi nhận: ${NP.esc(l.recorder)}</div>` : ''}
                  </div>
                  ${isMinus ? `<button type="button" class="btn btn-outline btn-sm" data-stu-ap72-log="${idx}" style="font-size:11.5px; padding:4px 9px; white-space:nowrap;">${NP.icon('flag', 'ico-sm')} Khiếu nại</button>` : ''}
                </div>
              </div>`;
            }).join('')}
          </div>`
      ) : (
        !appeals.length ? `<div class="card"><div class="empty-state" style="padding:24px 12px;"><p style="font-size:13px; color:var(--text-muted);">Em chưa gửi đơn khiếu nại điểm thi đua nào.</p></div></div>` : `
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${appeals.map((a) => `
              <div class="v68-fb-card">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
                  <strong class="code-mono" style="font-size:12.5px; color:var(--primary-hover);">${NP.esc(a.appeal_code)}</strong>
                  <span class="badge ${a.status === 'approved' ? 'badge-success' : (a.status === 'rejected' ? 'badge-danger' : 'badge-warm')}">
                    ${a.status === 'approved' ? '✓ Đã duyệt — Gỡ điểm' : (a.status === 'rejected' ? 'Từ chối' : 'Đang chờ Đoàn trường duyệt')}
                  </span>
                </div>
                <div style="font-size:12.2px; color:var(--text-sub); margin-bottom:5px;"><strong>${NP.esc(a.log_summary)}</strong>${a.week_label ? ` · ${NP.esc(a.week_label)}` : ''}</div>
                <div class="v68-fb-q">“${NP.esc(a.reason)}”</div>
                ${a.admin_reply ? `<div class="v68-fb-a"><strong>Phản hồi Đoàn trường:</strong> ${NP.esc(a.admin_reply)}</div>` : ''}
              </div>`).join('')}
          </div>`
      )}`;

    document.getElementById('v72-stu-per').onchange = (e) => { CA.stuPeriod = e.target.value; renderStudentConductPro(container); };
    document.getElementById('btn-stu-new-ap72').onclick = () => NP.TkbConduct?.openStudentAppealModal?.({}, () => renderStudentConductPro(container));
    container.querySelectorAll('[data-cstu72-tab]').forEach((b) => { b.onclick = () => { CA.stuSubTab = b.dataset.cstu72Tab; renderStudentConductPro(container); }; });
    container.querySelectorAll('[data-stu-wm]').forEach((b) => { b.onclick = () => { CA.stuWorkMode = b.dataset.stuWm; renderStudentConductPro(container); }; });
    container.querySelectorAll('[data-stu-ap72-log]').forEach((b) => {
      b.onclick = () => {
        const l = filteredLogs[Number(b.dataset.stuAp72Log)];
        if (!l) return;
        NP.TkbConduct?.openStudentAppealModal?.({
          week_label: l.week_label || '', log_date: l.log_date || '',
          log_summary: `${l.rule_code ? `[${l.rule_code}] ` : ''}${l.description} (${l.points}đ)`, lockSummary: true
        }, () => { CA.stuSubTab = 'appeals'; renderStudentConductPro(container); });
      };
    });
  }

  // ===================================================================
  // 7. KHÔNG GIAN GIÁO VIÊN CHỦ NHIỆM (GVCN): ĐỒ THỊ LỚP & KHỐI LƯỢNG BAN CÁN SỰ
  // ===================================================================
  async function renderHomeroomDashboard(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Không gian Lớp Chủ Nhiệm...</p></div></div>`;
    let data = null;
    try {
      data = await NP.rpc('rpc_gvcn_get_homeroom_conduct', {
        p_token: NP.state.session.token,
        p_class_code: CA.gvcnClass || null
      }, 14000);
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt SQL V7.2 Không gian GVCN') : { kind: 'other', title: 'Chưa tải được Không gian GVCN', detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:26px 14px;">
        <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
        <h3>${NP.esc(ce.title)}</h3>
        <p style="max-width:450px; margin:6px auto 12px;">${NP.esc(ce.detail)}</p>
        <button type="button" class="btn btn-soft btn-sm" id="btn-gvcn-retry">Thử lại</button>
      </div></div>`;
      const b = document.getElementById('btn-gvcn-retry'); if (b) b.onclick = () => renderHomeroomDashboard(container);
      return;
    }

    const avail = data.available_classes || [];
    const cls = data.homeroom_class || '';
    if (cls) CA.gvcnClass = cls;

    if (!cls) {
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:30px 14px;">
        <div class="empty-ico">${NP.icon('award', 'ico-lg')}</div>
        <h3>Tài khoản chưa được gắn Lớp Chủ nhiệm</h3>
        <p style="max-width:440px; margin:6px auto;">Hệ thống tự động nhận diện GVCN từ <strong>Bảng Phân công Chuyên môn (PCCM)</strong> và <strong>Bảng 25 Chi đoàn Đoàn trường</strong>. Nếu thầy/cô có chủ nhiệm lớp, hãy nhờ Admin kiểm tra lại tên lớp chủ nhiệm trong PCCM.</p>
      </div></div>`;
      return;
    }

    const st = data.class_standing || {};
    const allSt = data.all_standings || [];
    const eng = computeWeeklyRankings(allSt);
    const latestRec = eng.latestWeek ? eng.byWeek[eng.latestWeek.label]?.get(cls) : null;
    const logsAll = data.class_logs || [];
    const officers = data.officers || [];
    const recEvents = data.recorder_events || [];
    const filteredLogs = filterLogsByPeriod(logsAll, CA.gvcnPeriod, eng.latestWeek?.label || '');

    // Tổng hợp khối lượng công việc của từng thành viên Ban cán sự lớp mình!
    const officerStats = officers.map((o) => {
      const nName = normVi(o.student_name);
      const nAlias = normVi(o.recorder_alias);
      const myEvs = recEvents.filter((e) => {
        const rn = normVi(e.recorder_norm || e.recorder_raw);
        return (o.student_vnedu && e.recorder_vnedu === o.student_vnedu)
          || (nName && rn.includes(nName))
          || (nAlias && rn.includes(nAlias));
      });
      const wkEvs = eng.latestWeek ? myEvs.filter((e) => extractWeekNum(e.week_label) === eng.latestWeek.num) : [];
      return Object.assign({}, o, { totalCount: myEvs.length, weekCount: wkEvs.length, events: myEvs });
    });

    // Nếu chưa gán danh sách officers, vẫn tự thống kê theo tên người ghi nhận trên lớp mình!
    const fallbackRecMap = new Map();
    recEvents.forEach((e) => {
      const nm = String(e.recorder_raw || '').trim();
      if (!nm) return;
      if (!fallbackRecMap.has(nm)) fallbackRecMap.set(nm, { student_name: nm, role_title: 'Cán bộ ghi nhận', totalCount: 0, weekCount: 0, events: [] });
      const it = fallbackRecMap.get(nm);
      it.totalCount++;
      if (eng.latestWeek && extractWeekNum(e.week_label) === eng.latestWeek.num) it.weekCount++;
      it.events.push(e);
    });
    const bcsList = officerStats.length ? officerStats : [...fallbackRecMap.values()].sort((a, b) => b.totalCount - a.totalCount).slice(0, 10);
    const allBcsEvents = officerStats.length ? officerStats.flatMap((x) => x.events) : recEvents;

    // Nhóm nhật ký nề nếp theo từng Học sinh lớp chủ nhiệm
    const stuMap = new Map();
    filteredLogs.forEach((l) => {
      const k = l.student_vnedu || l.student_name;
      if (!stuMap.has(k)) stuMap.set(k, { vnedu: l.student_vnedu, name: l.student_name || l.student_vnedu, plus: 0, minus: 0, plusCnt: 0, minusCnt: 0, logs: [] });
      const s = stuMap.get(k);
      const pts = Number(l.points) || 0;
      if (pts > 0) { s.plus += pts; s.plusCnt++; }
      else if (pts < 0) { s.minus += pts; s.minusCnt++; }
      s.logs.push(l);
    });
    let stuSummary = [...stuMap.values()].map((s) => Object.assign(s, { net: r1(s.plus + s.minus) }));
    if (CA.gvcnStuFilter === 'plus') stuSummary = stuSummary.filter((s) => s.plus > 0).sort((a, b) => b.plus - a.plus);
    else if (CA.gvcnStuFilter === 'minus') stuSummary = stuSummary.filter((s) => s.minus < 0).sort((a, b) => a.minus - b.minus);
    else stuSummary.sort((a, b) => a.net - b.net);

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Lớp Chủ nhiệm ${NP.esc(cls)} · Thi đua &amp; Ban Cán Sự</h1>
          <p class="page-sub">GVCN: <strong>${NP.esc(toTitleCase(st.homeroom_teacher || NP.state?.session?.user?.full_name || ''))}</strong> · Xếp loại: <strong>${NP.esc(st.hk1_rating || st.year_rating || 'Đạt chuẩn')}</strong></p>
        </div>
        <div class="toolbar-right" style="gap:6px; flex-wrap:wrap;">
          ${avail.length > 1 ? `
            <select id="v72-gvcn-cls" class="form-control" style="width:auto; min-width:110px; height:32px; font-size:12.5px; font-weight:800;">
              ${avail.map((c) => `<option value="${NP.esc(c)}" ${c === cls ? 'selected' : ''}>Lớp ${NP.esc(c)}</option>`).join('')}
            </select>` : ''}
          <select id="v72-gvcn-per" class="form-control" style="width:auto; min-width:175px; height:32px; font-size:12.2px; font-weight:800;">
            ${buildPeriodOptionsHtml(eng.weeks, CA.gvcnPeriod, true)}
          </select>
        </div>
      </div>

      <div class="v66-kpi-row" style="margin-bottom:12px;">
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('award', 'ico-sm')}</span><strong class="v66-kpi-num" style="font-size:16px;">${latestRec ? `H${latestRec.rank}/${latestRec.totalClasses}` : NP.esc(st.hk1_rank || '—')}</strong></div>
          <div class="v66-kpi-lbl">${eng.latestWeek ? NP.esc(eng.latestWeek.label) : 'Thứ hạng'}</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('chart', 'ico-sm')}</span><strong class="v66-kpi-num">${fmtVn(st.hk1_avg ?? st.current_score)}</strong></div>
          <div class="v66-kpi-lbl">Điểm TB HK1</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('users', 'ico-sm')}</span><strong class="v66-kpi-num">${allBcsEvents.length}</strong></div>
          <div class="v66-kpi-lbl">Lượt BCS cập nhật</div>
        </div>
      </div>

      <!-- 1. Đồ thị Biến động Thứ hạng Lớp Chủ Nhiệm -->
      <div class="card" style="margin-bottom:12px;">
        <div class="card-header">
          <strong>Đồ thị Biến động Thứ hạng Lớp ${NP.esc(cls)} qua các tuần</strong>
          <span class="badge badge-teal">${eng.weeks.length} tuần</span>
        </div>
        <div class="card-body" style="padding:10px 12px;">
          ${buildClassRankTrajectorySvg(allSt, cls)}
        </div>
      </div>

      <!-- 2. Theo dõi Khối lượng Công việc Ban Cán Sự lớp chủ nhiệm -->
      <div class="card" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Khối lượng công việc Ban Cán Sự (Bí thư / Sao đỏ lớp ${NP.esc(cls)})</strong>
          <div class="v67-layout-toggle">
            ${[{ k: 'day', l: 'Ngày' }, { k: 'week', l: 'Tuần' }, { k: 'semester', l: 'Học kì' }, { k: 'year', l: 'Năm' }]
              .map((m) => `<button type="button" class="v67-lt-btn ${CA.gvcnWorkMode === m.k ? 'active' : ''}" data-gvcn-wm="${m.k}">${m.l}</button>`).join('')}
          </div>
        </div>
        <div class="card-body" style="padding:10px 12px;">
          ${buildWorkloadChartSvg(allBcsEvents, CA.gvcnWorkMode)}
          ${bcsList.length ? `
            <div class="table-wrap" style="margin-top:10px;">
              <table class="data-table">
                <thead><tr><th>Cán bộ lớp / Người ghi nhận</th><th>Chức danh</th><th style="text-align:center;">Tuần gần nhất</th><th style="text-align:center;">Tổng lượt cả năm</th></tr></thead>
                <tbody>
                  ${bcsList.map((o) => `<tr>
                    <td><strong>${NP.esc(o.student_name)}</strong></td>
                    <td><span class="badge badge-warm" style="font-size:10.5px;">★ ${NP.esc(o.role_title)}</span></td>
                    <td style="text-align:center; font-weight:800;">${o.weekCount} lượt</td>
                    <td style="text-align:center; font-weight:900; color:var(--primary-hover);">${o.totalCount} lượt</td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>` : ''}
        </div>
      </div>

      <!-- 3. Tổng hợp Nề nếp Học sinh Lớp Chủ Nhiệm -->
      <div class="card">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Chi tiết Cộng / Trừ nề nếp Học sinh lớp ${NP.esc(cls)} (${stuSummary.length} em có ghi nhận)</strong>
          <div class="v67-layout-toggle">
            <button type="button" class="v67-lt-btn ${CA.gvcnStuFilter === 'all' ? 'active' : ''}" data-gvcn-sf="all">Tất cả</button>
            <button type="button" class="v67-lt-btn ${CA.gvcnStuFilter === 'plus' ? 'active' : ''}" data-gvcn-sf="plus">Tuyên dương</button>
            <button type="button" class="v67-lt-btn ${CA.gvcnStuFilter === 'minus' ? 'active' : ''}" data-gvcn-sf="minus">Cần nhắc nhở</button>
          </div>
        </div>
        <div class="card-body" style="padding:8px;">
          ${!stuSummary.length ? `<div class="empty-state" style="padding:22px;"><p style="font-size:13px; color:var(--text-muted);">Không có lượt ghi nhận nề nếp nào trong khoảng thời gian đang chọn.</p></div>` : `
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Học sinh</th><th style="text-align:center;">Điểm cộng</th><th style="text-align:center;">Điểm trừ</th><th style="text-align:center;">Tổng</th><th>Ghi nhận gần nhất</th></tr></thead>
              <tbody>
                ${stuSummary.map((s) => `<tr>
                  <td><strong>${NP.esc(s.name)}</strong><div class="code-mono" style="font-size:10.8px; color:var(--text-muted);">${NP.esc(s.vnedu || '')}</div></td>
                  <td style="text-align:center; color:#059669; font-weight:800;">${s.plus > 0 ? `+${fmtVn(s.plus)} (${s.plusCnt})` : '—'}</td>
                  <td style="text-align:center; color:#DC2626; font-weight:800;">${s.minus < 0 ? `${fmtVn(s.minus)} (${s.minusCnt})` : '—'}</td>
                  <td style="text-align:center; font-weight:900; color:${s.net >= 0 ? '#059669' : '#DC2626'};">${s.net > 0 ? `+${fmtVn(s.net)}` : fmtVn(s.net)}</td>
                  <td style="font-size:12px; color:var(--text-sub);">${NP.esc(s.logs[0]?.description || '')}${s.logs[0]?.week_label ? ` <span style="color:var(--text-muted);">(${NP.esc(s.logs[0].week_label)})</span>` : ''}</td>
                </tr>`).join('')}
              </tbody>
            </table></div>`}
        </div>
      </div>`;

    const cSel = document.getElementById('v72-gvcn-cls');
    if (cSel) cSel.onchange = () => { CA.gvcnClass = cSel.value; renderHomeroomDashboard(container); };
    document.getElementById('v72-gvcn-per').onchange = (e) => { CA.gvcnPeriod = e.target.value; renderHomeroomDashboard(container); };
    container.querySelectorAll('[data-gvcn-wm]').forEach((b) => { b.onclick = () => { CA.gvcnWorkMode = b.dataset.gvcnWm; renderHomeroomDashboard(container); }; });
    container.querySelectorAll('[data-gvcn-sf]').forEach((b) => { b.onclick = () => { CA.gvcnStuFilter = b.dataset.gvcnSf; renderHomeroomDashboard(container); }; });
  }

  // Nạp nhẹ chức danh Ban cán sự cho học sinh ngay khi đăng nhập để gắn huy hiệu trên Trang chủ!
  async function preloadStudentOfficerBadge() {
    if (NP.state?.session?.role !== 'student') return null;
    try {
      const r = await NP.rpc('rpc_get_student_conduct_hub', { p_token: NP.state.session.token }, 10000);
      if (r && r.ok) CA.stuOfficerCache = r.officer || null;
      return CA.stuOfficerCache;
    } catch (e) { return null; }
  }

  NP.ConductAnalytics = {
    version: 'V7.2',
    state: CA,
    computeWeeklyRankings,
    buildClassRankTrajectorySvg,
    buildWorkloadChartSvg,
    renderAdminConductPro,
    renderStudentConductPro,
    renderHomeroomDashboard,
    preloadStudentOfficerBadge,
    getStudentOfficer: () => CA.stuOfficerCache,
    clearCache: () => { CA.stuOfficerCache = null; CA.gvcnClass = ''; }
  };
})();
