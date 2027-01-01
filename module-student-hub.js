// =====================================================================
// NGỌC PHÚ PHYSICS — V6.7 Pro: module-student-hub.js
// Hệ sinh thái Cổng Học tập Cá nhân cho 1.045 Học sinh (Đa môn, Mobile-First):
// - Tự động hợp nhất toàn bộ Phiếu OMR + Đề kiểm tra trực tuyến + Nhận xét theo từng Môn
// - Màn hình chính dạng Lưới Môn học (2 cột Mobile / 3 cột PC) ↔ Danh sách gọn
// - Không gian Chi tiết từng Môn học:
//     1. Các đợt kiểm tra & Phiếu chấm (phân nhóm chuẩn Thông tư 22: CK · GK · TX)
//     2. Biểu đồ Tiến bộ Cá nhân (SVG) + Công cụ Tính Điểm Mục Tiêu Thông tư 22
//     3. Đề kiểm tra trực tuyến của môn
// - Xem phiếu chấm OMR 3 tầng dự phòng: Ảnh thật 7 ngày -> Drive Private -> Bảng câu đúng/sai vĩnh viễn
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const SH = {
    data: null,
    loading: false,
    error: '',
    subject: 'all',
    activeSubject: '',
    subjectSubTab: 'tests', // 'tests' | 'progress' | 'online'
    homeLayout: localStorage.getItem('np_stu_home_layout_v67') || 'grid', // 'grid' | 'list'
    viewMode: window.innerWidth >= 760 ? 'table' : 'cards',
    targetAvg: 8.0,
    container: null
  };

  // Bảng màu & ký hiệu khoa học cho 17 môn GDPT 2018
  const SUBJECT_THEMES = {
    'vật lí':     { code: 'VL', color: '#07A4B5', bg: 'rgba(7,164,181,0.12)', grad: 'linear-gradient(135deg,#07A4B5,#0284C7)' },
    'vật lý':     { code: 'VL', color: '#07A4B5', bg: 'rgba(7,164,181,0.12)', grad: 'linear-gradient(135deg,#07A4B5,#0284C7)' },
    'toán học':   { code: 'TO', color: '#2563EB', bg: 'rgba(37,99,235,0.12)', grad: 'linear-gradient(135deg,#2563EB,#4F46E5)' },
    'toán':       { code: 'TO', color: '#2563EB', bg: 'rgba(37,99,235,0.12)', grad: 'linear-gradient(135deg,#2563EB,#4F46E5)' },
    'hóa học':    { code: 'HH', color: '#7C3AED', bg: 'rgba(124,58,237,0.12)', grad: 'linear-gradient(135deg,#7C3AED,#A855F7)' },
    'sinh học':   { code: 'SH', color: '#059669', bg: 'rgba(5,150,105,0.12)', grad: 'linear-gradient(135deg,#059669,#10B981)' },
    'ngữ văn':    { code: 'NV', color: '#E11D48', bg: 'rgba(225,29,72,0.12)', grad: 'linear-gradient(135deg,#E11D48,#F43F5E)' },
    'tiếng anh':  { code: 'TA', color: '#4F46E5', bg: 'rgba(79,70,229,0.12)', grad: 'linear-gradient(135deg,#4F46E5,#6366F1)' },
    'lịch sử':    { code: 'LS', color: '#D97706', bg: 'rgba(217,119,6,0.13)', grad: 'linear-gradient(135deg,#D97706,#F59E0B)' },
    'địa lí':     { code: 'ĐL', color: '#0891B2', bg: 'rgba(8,145,178,0.12)', grad: 'linear-gradient(135deg,#0891B2,#06B6D4)' },
    'tin học':    { code: 'TH', color: '#0F172A', bg: 'rgba(15,23,42,0.10)', grad: 'linear-gradient(135deg,#1E293B,#334155)' },
    'gdkt & pl':  { code: 'KT', color: '#EA580C', bg: 'rgba(234,88,12,0.12)', grad: 'linear-gradient(135deg,#EA580C,#F97316)' },
    'công nghệ':  { code: 'CN', color: '#0D9488', bg: 'rgba(13,148,136,0.12)', grad: 'linear-gradient(135deg,#0D9488,#14B8A6)' },
    'giáo dục qp': { code: 'QP', color: '#15803D', bg: 'rgba(21,128,61,0.12)', grad: 'linear-gradient(135deg,#15803D,#16A34A)' }
  };

  function normSubjName(raw) {
    const s = String(raw || '').trim();
    if (!s) return 'Vật lí';
    const low = s.toLowerCase();
    if (low === 'vật lý' || low === 'vat ly' || low === 'vat li') return 'Vật lí';
    if (low === 'địa lý' || low === 'dia ly' || low === 'dia li') return 'Địa lí';
    if (low === 'toán' || low === 'toan') return 'Toán học';
    if (low === 'hóa' || low === 'hoa') return 'Hóa học';
    if (low === 'sinh') return 'Sinh học';
    return s;
  }

  function getSubjectTheme(subj) {
    const low = normSubjName(subj).toLowerCase();
    for (const key of Object.keys(SUBJECT_THEMES)) {
      if (low.includes(key)) return SUBJECT_THEMES[key];
    }
    const initials = normSubjName(subj).split(/\s+/).slice(0, 2).map((w) => (w[0] || '').toUpperCase()).join('') || 'MH';
    return { code: initials, color: '#07A4B5', bg: 'rgba(7,164,181,0.12)', grad: 'linear-gradient(135deg,#07A4B5,#0EA5E9)' };
  }

  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function fmtVn(n) { return String(r2(n)).replace('.', ','); }
  function norm10(sc, mx) { return r2((Number(sc) / Math.max(1, Number(mx) || 10)) * 10); }
  function fmtDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  // Phân loại đợt kiểm tra theo Thông tư 22 (Hệ số 1 = TX, Hệ số 2 = GK, Hệ số 3 = CK)
  function classifyAssessmentTier(title) {
    const t = NP.removeAccents ? NP.removeAccents(String(title || '')).toLowerCase() : String(title || '').toLowerCase();
    if (/cuoi\s*(hk|ki|ky|nam)|\bck\s*[12i]|\bck1\b|\bck2\b|hoc\s*ki\s*[12i]\b|thi\s*thu/.test(t) && !/giua/.test(t)) {
      return { key: 'ck', weight: 3, label: 'Đánh giá Cuối kì (Hệ số 3)', short: 'Cuối kì (HS3)', badge: 'badge-teal' };
    }
    if (/giua\s*(hk|ki|ky)|\bgk\s*[12i]|\bgk1\b|\bgk2\b/.test(t)) {
      return { key: 'gk', weight: 2, label: 'Đánh giá Giữa kì (Hệ số 2)', short: 'Giữa kì (HS2)', badge: 'badge-warm' };
    }
    return { key: 'tx', weight: 1, label: 'Đánh giá Thường xuyên (Hệ số 1)', short: 'Thường xuyên (HS1)', badge: 'badge-gray' };
  }

  function buildStudentAutoEncouragement(scoredItems) {
    if (!scoredItems.length) {
      return 'Khi thầy/cô chấm phiếu trắc nghiệm hoặc em nộp bài trực tuyến, điểm số và biểu đồ tiến bộ sẽ tự động cập nhật tại đây nhé!';
    }
    const vals10 = scoredItems.map((x) => norm10(x.score, x.max_score));
    if (NP.Modules?.gradebook?.evaluateStudentPsychology) {
      return NP.Modules.gradebook.evaluateStudentPsychology(vals10).suggestion;
    }
    const avg = vals10.reduce((a, b) => a + b, 0) / vals10.length;
    if (avg >= 8) return 'Phong độ của em rất ấn tượng! Hãy giữ vững sự cẩn thận và thử sức thêm các câu vận dụng cao nhé.';
    if (avg >= 6.5) return 'Em đang nắm khá vững kiến thức. Rà kỹ những câu sai trong từng phiếu để bứt phá lên mức Tốt nhé!';
    return 'Mỗi bài kiểm tra là một cơ hội để nhìn rõ phần cần bổ sung. Em xem lại chi tiết bài làm và trao đổi thêm với thầy/cô nhé!';
  }

  function getSwrKey() {
    const vn = NP.state?.session?.user?.vnedu_code || 'stu';
    return 'np_stu_prog_swr_v70_' + String(vn).replace(/\W/g, '');
  }
  function hydrateSwrCache() {
    if (SH.data) return;
    try {
      const raw = localStorage.getItem(getSwrKey());
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && Array.isArray(obj.items)) SH.data = obj;
      }
    } catch (e) {}
  }

  // Tải & đệm dữ liệu Hồ sơ Điểm số (SWR — hiện đệm tức thì < 0,1s, làm mới nền siêu tốc!)
  async function loadData(force = false) {
    hydrateSwrCache();
    if (!force && SH.data && !SH.error) return SH.data;
    SH.loading = true;
    SH.error = '';
    try {
      const fresh = await NP.rpc('rpc_student_get_progress_hub', {
        p_token: NP.state.session.token
      }, 22000);
      if (fresh) {
        SH.data = fresh;
        try { localStorage.setItem(getSwrKey(), JSON.stringify(fresh)); } catch (e) {}
      }
      return SH.data;
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa cập nhật SQL V7.0 trên Supabase') : { detail: err.message };
      SH.error = ce.detail || err.message || 'Kết nối máy chủ tạm chậm, bấm Thử lại nhé.';
      return SH.data;
    } finally {
      SH.loading = false;
    }
  }

  // Hợp nhất dữ liệu thành Danh mục các Môn học (Subject Catalog) cho Lưới Môn học & Sidebar
  function getSubjectCardsData() {
    const map = new Map();
    const ensure = (rawSub) => {
      const name = normSubjName(rawSub);
      if (!map.has(name)) {
        map.set(name, {
          subject: name,
          theme: getSubjectTheme(name),
          teachers: new Set(),
          items: [],       // OMR + Online attempts từ progress hub
          onlineExams: [], // Đề kiểm tra trực tuyến từ studentExams
          notes: [],
          omrCount: 0,
          onlineCount: 0,
          openExamsCount: 0,
          latestDate: ''
        });
      }
      return map.get(name);
    };

    const allItems = (SH.data && Array.isArray(SH.data.items)) ? SH.data.items : [];
    allItems.forEach((raw) => {
      const it = Object.assign({}, raw, { subject: normSubjName(raw.subject) });
      const card = ensure(it.subject);
      card.items.push(it);
      if (it.teacher_name) card.teachers.add(it.teacher_name);
      if (it.kind === 'omr') card.omrCount++;
      else card.onlineCount++;
      if (it.date_at && (!card.latestDate || it.date_at > card.latestDate)) card.latestDate = it.date_at;
    });

    const notes = (SH.data && Array.isArray(SH.data.notes)) ? SH.data.notes : [];
    notes.forEach((n) => {
      const card = ensure(n.subject);
      card.notes.push(n);
      if (n.teacher_name) card.teachers.add(n.teacher_name);
    });

    // V6.8 Pro: Tự động nạp đủ mọi môn học & đúng tên GVBM theo Bảng Phân công Chuyên môn của lớp!
    const pccmList = Array.isArray(NP.Ecosystem?.state?.classAssignments) ? NP.Ecosystem.state.classAssignments : [];
    pccmList.forEach((a) => {
      const card = ensure(a.subject_name);
      if (a.teacher_name) card.teachers.add(a.teacher_name);
      if (a.teacher_id && !card.teacherId) card.teacherId = a.teacher_id;
    });

    // V7.0 Pro: Bổ sung môn học & tên GV từ Thời khóa biểu (nếu lớp đã có TKB)
    const ttEntries = Array.isArray(NP.TkbConduct?.state?.ttData?.entries) ? NP.TkbConduct.state.ttData.entries : [];
    ttEntries.forEach((e) => {
      const sn = normSubjName(e.subject_name);
      const low = sn.toLowerCase();
      if (!sn || low.includes('chào cờ') || low === 'shl' || low.includes('sinh hoạt')) return;
      const card = ensure(sn);
      if (e.teacher_name) card.teachers.add(e.teacher_name);
    });

    const stuExams = Array.isArray(NP.state?.studentExams) ? NP.state.studentExams : [];
    stuExams.forEach((ex) => {
      const card = ensure(ex.subject);
      card.onlineExams.push(ex);
      if (ex.teacher_name) card.teachers.add(ex.teacher_name);
      if (ex.time_state === 'open') card.openExamsCount++;
    });

    // Tính điểm TB (/10) và xu hướng cho từng môn
    const list = [...map.values()].map((c) => {
      const scored = c.items.filter((x) => x.can_view_score && x.score !== null && !isNaN(Number(x.score)));
      const vals10 = scored.map((x) => norm10(x.score, x.max_score));
      const avg10 = vals10.length ? r2(vals10.reduce((a, b) => a + b, 0) / vals10.length) : null;
      const lastDelta = vals10.length >= 2 ? r2(vals10[vals10.length - 1] - vals10[vals10.length - 2]) : null;
      return Object.assign(c, {
        teacherText: [...c.teachers].join(', ') || 'Giáo viên bộ môn',
        scoredItems: scored,
        avg10,
        lastDelta,
        totalActivity: c.items.length + c.onlineExams.length
      });
    });

    // Ưu tiên môn đang có đề mở thi lên đầu, tiếp đến môn nhiều đợt chấm nhất, rồi thứ tự ABC
    list.sort((a, b) => (b.openExamsCount - a.openExamsCount) || (b.items.length - a.items.length) || a.subject.localeCompare(b.subject, 'vi'));
    return list;
  }

  function buildProgressLineChartSvg(scoredItems) {
    if (!scoredItems.length) {
      return `<div style="text-align:center; padding:18px; color:var(--text-muted); font-size:13px;">Chưa có dữ liệu điểm để vẽ biểu đồ tiến bộ.</div>`;
    }
    const W = 540, H = 200, pL = 34, pR = 18, pT = 24, pB = 34;
    const plotW = W - pL - pR, plotH = H - pT - pB, baseY = pT + plotH;
    const n = scoredItems.length;
    const xAt = (i) => n === 1 ? (pL + plotW / 2) : (pL + (i / (n - 1)) * plotW);
    const yAt = (v10) => baseY - (Math.max(0, Math.min(10, v10)) / 10) * plotH;

    let grid = '';
    [0, 2.5, 5, 7.5, 10].forEach((val) => {
      const y = yAt(val).toFixed(1);
      grid += `<line x1="${pL}" y1="${y}" x2="${W - pR}" y2="${y}" stroke="${val === 5 ? '#CBD5E1' : '#E2E8F0'}" stroke-dasharray="${val === 5 ? '4,3' : ''}" stroke-width="1"/>` +
        `<text x="${pL - 6}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" font-size="10" font-weight="600" fill="#64748B">${fmtVn(val)}</text>`;
    });

    const myPts = scoredItems.map((it, i) => ({ x: xAt(i), y: yAt(norm10(it.score, it.max_score)), v10: norm10(it.score, it.max_score), it }));
    const avgPts = scoredItems
      .map((it, i) => (it.class_avg !== null && it.class_avg !== undefined && !isNaN(Number(it.class_avg)))
        ? { x: xAt(i), y: yAt(norm10(it.class_avg, it.max_score)), v10: norm10(it.class_avg, it.max_score) }
        : null)
      .filter(Boolean);

    let areaPath = '', myLine = '';
    if (myPts.length >= 2) {
      const lineStr = myPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      myLine = `<polyline fill="none" stroke="#07A4B5" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${lineStr}"/>`;
      areaPath = `<polygon fill="rgba(7,164,181,0.12)" points="${myPts[0].x.toFixed(1)},${baseY.toFixed(1)} ${lineStr} ${myPts[myPts.length - 1].x.toFixed(1)},${baseY.toFixed(1)}"/>`;
    }

    let avgLine = '';
    if (avgPts.length >= 2) {
      avgLine = `<polyline fill="none" stroke="#94A3B8" stroke-width="2" stroke-dasharray="5,4" stroke-linecap="round" points="${avgPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}"/>`;
    } else if (avgPts.length === 1) {
      avgLine = `<circle cx="${avgPts[0].x.toFixed(1)}" cy="${avgPts[0].y.toFixed(1)}" r="4" fill="#94A3B8"/>`;
    }

    let dots = '';
    myPts.forEach((p, idx) => {
      const shortLbl = (p.it.title || `Đợt ${idx + 1}`).slice(0, 11);
      dots += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="#FFFFFF" stroke="#07A4B5" stroke-width="3"/>` +
        `<text x="${p.x.toFixed(1)}" y="${Math.max(13, p.y - 9).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="800" fill="#0F4C5C">${fmtVn(p.v10)}</text>` +
        `<text x="${p.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#475569">${NP.esc(shortLbl)}</text>`;
    });

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">
        ${grid}${areaPath}${avgLine}${myLine}${dots}
      </svg>
      <div style="display:flex; justify-content:center; gap:16px; flex-wrap:wrap; margin-top:4px; font-size:11.5px; color:var(--text-sub);">
        <span style="display:inline-flex; align-items:center; gap:5px;"><span style="width:16px; height:3px; background:#07A4B5; border-radius:2px; display:inline-block;"></span>Điểm của em (quy đổi /10)</span>
        <span style="display:inline-flex; align-items:center; gap:5px;"><span style="width:16px; border-top:2px dashed #94A3B8; display:inline-block;"></span>Trung bình lớp</span>
      </div>`;
  }

  // Công cụ Tính Điểm Mục Tiêu chuẩn Thông tư 22/2021/TT-BGDĐT
  function buildTargetCalculatorHtml(scoredItems, subjectName) {
    const txVals = [], gkVals = [], ckVals = [];
    scoredItems.forEach((it) => {
      const v10 = norm10(it.score, it.max_score);
      const tier = classifyAssessmentTier(it.title).key;
      if (tier === 'ck') ckVals.push(v10);
      else if (tier === 'gk') gkVals.push(v10);
      else txVals.push(v10);
    });
    const txCount = Math.max(txVals.length, 2);
    const txSum = txVals.reduce((a, b) => a + b, 0);
    const gkVal = gkVals.length ? gkVals[gkVals.length - 1] : null;
    const ckVal = ckVals.length ? ckVals[ckVals.length - 1] : null;

    // Tính ĐTB hiện tại theo TT22 nếu đã có đủ hoặc tạm tính
    const curNum = txSum + (gkVal !== null ? 2 * gkVal : 0) + (ckVal !== null ? 3 * ckVal : 0);
    const curDen = txVals.length + (gkVal !== null ? 2 : 0) + (ckVal !== null ? 3 : 0);
    const curAvg = curDen > 0 ? r2(curNum / curDen) : null;

    const target = Number(SH.targetAvg || 8.0);
    let adviceHtml = '';
    if (ckVal !== null && gkVal !== null && txVals.length >= 1) {
      const finalAvg = r2((txSum + 2 * gkVal + 3 * ckVal) / (txVals.length + 5));
      const rank = finalAvg >= 8 ? 'Mức Tốt' : (finalAvg >= 6.5 ? 'Mức Khá' : (finalAvg >= 5 ? 'Mức Đạt' : 'Cần cố gắng'));
      adviceHtml = `Điểm TB tạm tính môn <strong>${NP.esc(subjectName)}</strong> theo Thông tư 22 hiện là <strong>${fmtVn(finalAvg)} điểm</strong> (${rank}).`;
    } else {
      // Dự báo điểm cần đạt ở bài Cuối kì (Hệ số 3)
      const assumeGk = gkVal !== null ? gkVal : target;
      const missingTx = Math.max(0, txCount - txVals.length);
      const assumeTxSum = txSum + missingTx * target;
      const totalDen = txCount + 5;
      const neededCk = r2((target * totalDen - assumeTxSum - 2 * assumeGk) / 3);
      if (neededCk <= 0) {
        adviceHtml = `Điểm hiện tại của em đã rất cao — chỉ cần giữ vững phong độ là chắc chắn vượt mục tiêu <strong>${fmtVn(target)}đ</strong>!`;
      } else if (neededCk > 10) {
        adviceHtml = `Để đạt <strong>${fmtVn(target)}đ</strong>, cần điểm Cuối kì <strong>${fmtVn(neededCk)}đ</strong> (vượt 10). Em hãy thử nâng thêm điểm ĐG Thường xuyên hoặc điều chỉnh mục tiêu phù hợp nhé.`;
      } else {
        adviceHtml = `Để đạt TB môn <strong>${fmtVn(target)}đ</strong>, bài <strong>Đánh giá Cuối kì (Hệ số 3)</strong> em cần đạt tối thiểu <strong style="color:var(--primary-hover); font-size:14.5px;">${fmtVn(neededCk)} điểm</strong>.`;
      }
    }

    return `
      <div class="v67-calc-box">
        <div class="v67-calc-head">
          <div>
            <div class="v67-calc-title">Tính điểm mục tiêu (Thông tư 22)</div>
            <div class="v67-calc-sub">Công thức: (Tổng TX + 2×GK + 3×CK) ÷ (Số cột TX + 5)</div>
          </div>
          ${curAvg !== null ? `<span class="badge badge-teal">Hiện tại: <strong>${fmtVn(curAvg)}đ</strong></span>` : ''}
        </div>
        <div class="v67-calc-presets">
          ${[6.5, 8.0, 8.5, 9.0].map((t) => `<button type="button" class="v67-calc-pill ${Math.abs(target - t) < 0.05 ? 'active' : ''}" data-calc-target="${t}">Mục tiêu ${fmtVn(t)}đ</button>`).join('')}
        </div>
        <div class="v67-calc-msg">${adviceHtml}</div>
      </div>`;
  }

  async function openStudentOmrDetailModal(item) {
    NP.openModal({
      title: `Đang mở phiếu chấm — ${item.title}`,
      icon: 'eye',
      size: 'xl',
      bodyHtml: `<div style="text-align:center; padding:28px;"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải ảnh phiếu chấm &amp; chi tiết từng câu của em...</p></div>`
    });
    try {
      const det = await NP.rpc('rpc_student_get_omr_detail', {
        p_token: NP.state.session.token,
        p_result_id: item.result_id
      }, 12000);

      const digHtml = NP.Modules?.gradebook?.buildOmrDigitalTableHtml
        ? NP.Modules.gradebook.buildOmrDigitalTableHtml(det.answers_json, det.answer_key, det.structure_config)
        : `<div style="font-size:13px;">Phần I: ${fmtVn(det.score_p1)}đ · Phần II: ${fmtVn(det.score_p2)}đ · Phần III: ${fmtVn(det.score_p3)}đ</div>`;

      NP.openModal({
        title: `${det.title} · Môn ${normSubjName(det.subject)}`,
        icon: 'eye',
        size: 'xl',
        bodyHtml: `
          <div class="v54-detail-top">
            <div class="v54-dt-score">${fmtVn(det.total_score)}<span>/${fmtVn(det.max_score)}</span></div>
            <div class="v54-dt-meta">
              <div><strong>${NP.esc(det.title)}</strong> · GV: ${NP.esc(det.teacher_name)}</div>
              <div style="margin-top:4px; display:flex; gap:6px; flex-wrap:wrap;">
                <span class="badge badge-teal">Mã đề: ${NP.esc(det.exam_code || '—')}</span>
                <span class="badge badge-gray">Phần I: ${fmtVn(det.score_p1)}đ</span>
                <span class="badge badge-gray">Phần II: ${fmtVn(det.score_p2)}đ</span>
                <span class="badge badge-gray">Phần III: ${fmtVn(det.score_p3)}đ</span>
                ${Number(det.score_p4 || 0) > 0 ? `<span class="badge badge-warm">Tự luận: ${fmtVn(det.score_p4)}đ</span>` : ''}
              </div>
            </div>
          </div>
          <div class="v54-detail-split">
            <div class="v54-detail-img-col" id="v55-stu-img-slot">
              ${det.image_url ? `
                <img src="${det.image_url}" alt="Phiếu bài làm của em" style="width:100%; border-radius:11px; border:1px solid var(--border); display:block;" />
                <div style="margin-top:7px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; font-size:12px; color:var(--text-sub);">
                  <span>Ảnh phiếu gốc lưu đám mây <strong>7 ngày</strong> — em nên tải về máy lưu lại.</span>
                  <a class="btn btn-soft btn-sm" href="${det.image_url}" download="BaiLam_${NP.esc(det.exam_code || 'OMR')}.jpg" style="padding:4px 10px; font-size:12px;">${NP.icon('download', 'ico-sm')} Tải ảnh phiếu</a>
                </div>
              ` : (det.drive_file_id ? `
                <div style="text-align:center; padding:26px; border:1px dashed var(--border-strong); border-radius:11px;">
                  <div class="spinner-ring" style="margin:0 auto 10px;"></div>
                  <div style="font-size:12.5px; color:var(--text-sub);">Đang xác thực quyền riêng tư &amp; tải phiếu bài làm từ kho lưu trữ vĩnh viễn của Thầy/Cô...</div>
                </div>
              ` : `
                <div class="info-banner teal" style="margin:0;">
                  ${NP.icon('info', 'ico-sm')}
                  <div><strong>Ảnh chụp phiếu đã quá hạn 7 ngày trên đám mây</strong> (hoặc thầy/cô đã dọn cho nhẹ dữ liệu). Bảng đối chiếu chi tiết từng câu đúng/sai ở bên cạnh vẫn được lưu <strong>vĩnh viễn</strong> cho em xem lại bất cứ lúc nào.</div>
                </div>
              `)}
            </div>
            <div class="v54-detail-dig-col">${digHtml}</div>
          </div>`,
        footerHtml: `${NP.Ecosystem?.getFlag?.('score_feedback', true) ? `<button type="button" class="btn btn-soft btn-sm" id="btn-omr-det-fb">${NP.icon('edit', 'ico-sm')} Phản hồi điểm GVBM</button>` : ''}<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
      });

      const bFbOmr = document.getElementById('btn-omr-det-fb');
      if (bFbOmr && NP.Ecosystem?.openStudentFeedbackModal) {
        bFbOmr.onclick = () => NP.Ecosystem.openStudentFeedbackModal({
          subject_name: normSubjName(det.subject),
          teacher_name: det.teacher_name,
          assessment_kind: 'omr',
          assessment_id: String(det.id || item.result_id || ''),
          assessment_title: det.title,
          exam_code: det.exam_code || '',
          score_display: `${fmtVn(det.total_score)}/${fmtVn(det.max_score)}`,
          lockTitle: true
        });
      }

      if (!det.image_url && det.drive_file_id && NP.DriveVault?.loadProtectedImage) {
        const slot = document.getElementById('v55-stu-img-slot');
        const res = await NP.DriveVault.loadProtectedImage(det.id);
        if (!slot) return;
        if (res.ok && res.dataUrl) {
          slot.innerHTML = `
            <img src="${res.dataUrl}" alt="Phiếu bài làm của em" style="width:100%; border-radius:11px; border:1px solid var(--border); display:block;" />
            <div style="margin-top:7px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; font-size:12px; color:#15803D; font-weight:700;">
              <span>✓ Phiếu lưu trữ vĩnh viễn trên kho bảo mật của Thầy/Cô (chỉ mình em xem được)</span>
              <a class="btn btn-soft btn-sm" href="${res.dataUrl}" download="BaiLam_${NP.esc(det.exam_code || 'OMR')}.jpg" style="padding:4px 10px; font-size:12px;">${NP.icon('download', 'ico-sm')} Tải ảnh phiếu</a>
            </div>`;
        } else {
          slot.innerHTML = `<div class="info-banner warm" style="margin:0;">${NP.icon('alert', 'ico-sm')}<div>Chưa tải được ảnh từ kho lưu trữ: ${NP.esc(res.error || 'Thử lại sau')}. Em vẫn xem được đầy đủ từng câu đúng/sai ở bảng bên cạnh nhé.</div></div>`;
        }
      }
    } catch (err) {
      NP.closeModal();
      NP.toast(err.message || 'Không tải được chi tiết bài làm.', 'error');
    }
  }

  function openStudentOnlineDetail(item) {
    if (item.can_view_detail && NP.Modules?.takeExam?.openAttemptReview && item.attempt_id) {
      NP.Modules.takeExam.openAttemptReview(item.attempt_id, item.short_code || '');
      return;
    }
    NP.openModal({
      title: `${item.title} · Môn ${normSubjName(item.subject)}`,
      icon: 'fileText',
      size: 'sm',
      bodyHtml: `
        <div class="v54-detail-top">
          <div class="v54-dt-score">${item.can_view_score && item.score !== null ? fmtVn(item.score) : '—'}<span>/${fmtVn(item.max_score)}</span></div>
          <div class="v54-dt-meta">
            <div><strong>${NP.esc(item.title)}</strong></div>
            <div style="font-size:12px; color:var(--text-sub); margin-top:2px;">GV: ${NP.esc(item.teacher_name)} · Ngày ${fmtDate(item.date_at)}</div>
          </div>
        </div>
        <div class="info-banner warm" style="margin-top:8px; font-size:12.5px;">
          ${NP.icon('clock', 'ico-sm')}
          <div>${item.can_view_score ? 'Giáo viên chưa mở chế độ xem đáp án chi tiết cho kỳ kiểm tra trực tuyến này.' : 'Điểm số và đáp án sẽ tự động hiển thị ngay khi giáo viên mở công bố.'}</div>
        </div>
        ${item.teacher_comment ? `<div class="info-banner teal" style="margin-top:8px;"><strong>Lời nhắn của Thầy/Cô:</strong> ${NP.esc(item.teacher_comment)}</div>` : ''}`,
      footerHtml: `${NP.Ecosystem?.getFlag?.('score_feedback', true) ? `<button type="button" class="btn btn-soft btn-sm" id="btn-onl-det-fb">${NP.icon('edit', 'ico-sm')} Phản hồi điểm GVBM</button>` : ''}<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });
    const bFbOnl = document.getElementById('btn-onl-det-fb');
    if (bFbOnl && NP.Ecosystem?.openStudentFeedbackModal) {
      bFbOnl.onclick = () => NP.Ecosystem.openStudentFeedbackModal({
        subject_name: normSubjName(item.subject),
        teacher_name: item.teacher_name,
        assessment_kind: 'online',
        assessment_id: String(item.attempt_id || ''),
        assessment_title: item.title,
        score_display: (item.can_view_score && item.score !== null) ? `${fmtVn(item.score)}/${fmtVn(item.max_score)}` : 'Chờ công bố',
        lockTitle: true
      });
    }
  }

  // ===================================================================
  // 1. MÀN HÌNH CHÍNH HỌC SINH: LƯỚI MÔN HỌC (GRID / LIST)
  // ===================================================================
  function renderHomeSubjects(container, onOpenSubject) {
    SH.container = container;
    if (SH.loading && !SH.data) {
      container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tổng hợp các môn học &amp; phiếu chấm của em...</p></div></div>`;
      return;
    }

    const cards = getSubjectCardsData();
    const openExams = (NP.state?.studentExams || []).filter((ex) => ex.time_state === 'open');
    const allScored = cards.flatMap((c) => c.scoredItems);
    const totalOmr = cards.reduce((s, c) => s + c.omrCount, 0);
    const overallAvg = allScored.length ? r2(allScored.reduce((a, x) => a + norm10(x.score, x.max_score), 0) / allScored.length) : null;

    const errBanner = SH.error ? `
      <div class="info-banner danger" style="margin-bottom:10px; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <div style="display:flex; gap:8px; align-items:center; flex:1; min-width:180px;">
          ${NP.icon('alert', 'ico-sm')}
          <div><strong>Chưa tải được hồ sơ điểm số:</strong> ${NP.esc(SH.error)}</div>
        </div>
        <button type="button" class="btn btn-soft btn-sm" id="btn-sh-home-retry">${NP.icon('refresh', 'ico-sm')} Thử lại</button>
      </div>` : '';

    const liveBanner = openExams.length ? `
      <div class="v67-live-banner" role="region" aria-label="Đề kiểm tra đang mở">
        <div class="v67-live-dot"></div>
        <div style="flex:1; min-width:0;">
          <div style="font-size:12.5px; font-weight:800; color:#065F46;">Đang mở ${openExams.length} phòng kiểm tra trực tuyến!</div>
          <div style="font-size:11.8px; color:#047857; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${NP.esc(openExams[0].title)} · ${NP.esc(normSubjName(openExams[0].subject))}</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-v67-open-live" style="white-space:nowrap;">${NP.icon('play', 'ico-sm')} Vào thi ngay</button>
      </div>` : '';

    const ecoSet = NP.Ecosystem?.state?.settings || {};
    const annHtml = (ecoSet.announcement_active && ecoSet.announcement_text) ? `
      <div class="info-banner teal" style="margin-bottom:10px; font-size:12.5px;">
        ${NP.icon('bell', 'ico-sm')}
        <div><strong>Thông báo nhà trường:</strong> ${NP.esc(ecoSet.announcement_text)}</div>
      </div>` : '';

    // V7.0 Pro: Thẻ Đếm Ngược Kỳ Thi Prestige Luminous cho CẢ 3 KHỐI (12: Tốt nghiệp THPT | 10 & 11: Giữa/Cuối kì)
    let cdHtml = '';
    let cdTargetMs = 0;
    const stuClsCode = String(NP.state?.session?.user?.class_code || '').trim();
    const stuGrade = /^12/.test(stuClsCode) ? 12 : (/^11/.test(stuClsCode) ? 11 : (/^10/.test(stuClsCode) ? 10 : 12));
    if (NP.Ecosystem?.getFlag?.('show_countdown', true)) {
      let cdTitle = '', cdDate = '', cdBadge = '';
      if (stuGrade === 12) {
        cdTitle = ecoSet.countdown_title || '';
        cdDate  = ecoSet.countdown_date || '';
        cdBadge = 'KHỐI 12 · MỐC QUAN TRỌNG';
      } else {
        cdTitle = ecoSet.countdown_1011_title || ecoSet.countdown_title || '';
        cdDate  = ecoSet.countdown_1011_date || ecoSet.countdown_date || '';
        cdBadge = `KHỐI ${stuGrade} · LỊCH KIỂM TRA`;
      }
      if (cdTitle && cdDate) {
        const ms = new Date(cdDate + 'T07:30:00').getTime();
        const diffMs = ms - Date.now();
        if (!isNaN(ms) && diffMs > 0) {
          cdTargetMs = ms;
          const totalSec = Math.floor(diffMs / 1000);
          const dVal = Math.floor(totalSec / 86400);
          const hVal = Math.floor((totalSec % 86400) / 3600);
          const mVal = Math.floor((totalSec % 3600) / 60);
          const sVal = totalSec % 60;
          const quotes12 = [
            'Mỗi ngày chắc thêm 2 dạng bài — tự tin bứt phá vào cánh cổng Đại học mơ ước!',
            'Kỷ luật hôm nay là điểm số rực rỡ trong ngày thi chính thức!',
            'Tập trung ôn đúng trọng tâm, rà kỹ câu sai — thành công đang đến gần từng ngày!'
          ];
          const quotes1011 = [
            'Ôn tập sớm mỗi ngày 30 phút — nhẹ nhàng chinh phục điểm Tốt theo Thông tư 22!',
            'Chắc kiến thức nền hôm nay là bước đệm vững vàng cho năm học cuối cấp!',
            'Rà soát lại phiếu chấm OMR các đợt trước để không lặp lại sai sót nhé!'
          ];
          const qPool = stuGrade === 12 ? quotes12 : quotes1011;
          const dayIdx = Math.floor(Date.now() / 86400000) % qPool.length;
          cdHtml = `
            <div class="v70-cd-hero" id="v70-cd-hero" data-target-ms="${ms}">
              <div class="v70-cd-beam" aria-hidden="true"></div>
              <div class="v70-cd-top">
                <div class="v70-cd-left">
                  <span class="v70-cd-pill">${NP.esc(cdBadge)}</span>
                  <div class="v70-cd-title">${NP.esc(cdTitle)}</div>
                  <div class="v70-cd-date">${NP.icon('calendar', 'ico-sm')} <span>Ngày thi: <strong>${fmtDate(cdDate)}</strong></span></div>
                </div>
                <div class="v70-cd-daybox">
                  <div class="v70-cd-daynum" id="v70-cd-d">${dVal}</div>
                  <div class="v70-cd-daylbl">NGÀY CÒN LẠI</div>
                </div>
              </div>
              <div class="v70-cd-clock">
                <div class="v70-cd-unit"><strong id="v70-cd-h">${String(hVal).padStart(2, '0')}</strong><span>GIỜ</span></div>
                <div class="v70-cd-sep">:</div>
                <div class="v70-cd-unit"><strong id="v70-cd-m">${String(mVal).padStart(2, '0')}</strong><span>PHÚT</span></div>
                <div class="v70-cd-sep">:</div>
                <div class="v70-cd-unit is-sec"><strong id="v70-cd-s">${String(sVal).padStart(2, '0')}</strong><span>GIÂY</span></div>
              </div>
              <div class="v70-cd-quote">✦ ${NP.esc(qPool[dayIdx])}</div>
            </div>`;
        }
      }
    }

    container.innerHTML = `
      ${errBanner}
      ${annHtml}
      ${cdHtml}
      ${liveBanner}

      <div class="v66-kpi-row" style="margin-bottom:12px;">
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('fileText', 'ico-sm')}</span><strong class="v66-kpi-num">${cards.length}</strong></div>
          <div class="v66-kpi-lbl">Môn học của em</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('check', 'ico-sm')}</span><strong class="v66-kpi-num">${totalOmr}</strong></div>
          <div class="v66-kpi-lbl">Phiếu OMR đã chấm</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('chart', 'ico-sm')}</span><strong class="v66-kpi-num">${overallAvg !== null ? fmtVn(overallAvg) : '—'}</strong></div>
          <div class="v66-kpi-lbl">Điểm TB chung (/10)</div>
        </div>
      </div>

      <div class="v67-sec-bar">
        <div class="v67-sec-title">CÁC MÔN HỌC CỦA EM</div>
        <div class="v67-layout-toggle">
          <button type="button" class="v67-lt-btn ${SH.homeLayout === 'grid' ? 'active' : ''}" id="btn-sh-lay-grid" title="Xem dạng lưới">Lưới</button>
          <button type="button" class="v67-lt-btn ${SH.homeLayout === 'list' ? 'active' : ''}" id="btn-sh-lay-list" title="Xem dạng danh sách">Danh sách</button>
        </div>
      </div>

      ${!cards.length ? `
        <div class="card"><div class="empty-state" style="padding:26px 16px;">
          <div class="empty-ico">${NP.icon('fileText', 'ico-lg')}</div>
          <h3>Chưa có môn học hoặc đợt kiểm tra nào</h3>
          <p style="max-width:420px; margin:6px auto 12px;">Khi thầy/cô chấm phiếu OMR hoặc mở bài kiểm tra trực tuyến cho lớp em, thẻ từng môn học sẽ tự động xuất hiện gọn gàng tại đây.</p>
          <button type="button" class="btn btn-primary btn-sm" id="btn-sh-join-code-empty">${NP.icon('qr', 'ico-sm')} Nhập mã đề thi</button>
        </div></div>
      ` : (SH.homeLayout === 'grid' ? `
        <div class="v67-subj-grid">
          ${cards.map((c) => `
            <button type="button" class="v67-subj-card" data-open-subj="${NP.esc(c.subject)}" style="--subj-color:${c.theme.color}; --subj-bg:${c.theme.bg};">
              <div class="v67-subj-top">
                <span class="v67-subj-ico" style="background:${c.theme.grad};">${NP.esc(c.theme.code)}</span>
                ${c.openExamsCount > 0
                  ? `<span class="badge badge-success" style="font-size:10px; padding:2px 7px;">● Đang mở thi</span>`
                  : (c.avg10 !== null ? `<span class="v67-subj-avg">${fmtVn(c.avg10)}<span>/10</span></span>` : `<span class="v67-subj-avg is-empty">—</span>`)}
              </div>
              <div class="v67-subj-name">${NP.esc(c.subject)}</div>
              <div class="v67-subj-gv">${NP.esc(c.teacherText)}</div>
              <div class="v67-subj-foot">
                <span>${c.omrCount} phiếu · ${c.onlineExams.length} đề</span>
                <span class="v67-subj-arr">›</span>
              </div>
            </button>`).join('')}
        </div>
      ` : `
        <div class="v67-subj-list">
          ${cards.map((c) => `
            <button type="button" class="v67-subj-row" data-open-subj="${NP.esc(c.subject)}">
              <span class="v67-subj-ico sm" style="background:${c.theme.grad};">${NP.esc(c.theme.code)}</span>
              <div style="flex:1; min-width:0; text-align:left;">
                <div style="font-size:14px; font-weight:800; color:var(--text-main);">${NP.esc(c.subject)} ${c.openExamsCount > 0 ? '<span class="badge badge-success" style="font-size:9.5px; margin-left:4px;">Đang mở thi</span>' : ''}</div>
                <div style="font-size:11.8px; color:var(--text-sub);">${NP.esc(c.teacherText)} · ${c.omrCount} phiếu OMR · ${c.onlineExams.length} đề trực tuyến</div>
              </div>
              <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                ${c.avg10 !== null ? `<span class="v67-subj-avg">${fmtVn(c.avg10)}<span>/10</span></span>` : `<span class="v67-subj-avg is-empty">—</span>`}
                <span class="v67-subj-arr">›</span>
              </div>
            </button>`).join('')}
        </div>
      `)}
    `;

    if (window.__NP_CD_TIMER__) { clearInterval(window.__NP_CD_TIMER__); window.__NP_CD_TIMER__ = null; }
    if (cdTargetMs > 0) {
      const tickCd = () => {
        if (document.hidden) return;
        const elD = document.getElementById('v70-cd-d');
        if (!elD) { clearInterval(window.__NP_CD_TIMER__); window.__NP_CD_TIMER__ = null; return; }
        const diff = Math.max(0, Math.floor((cdTargetMs - Date.now()) / 1000));
        elD.textContent = String(Math.floor(diff / 86400));
        const elH = document.getElementById('v70-cd-h'); if (elH) elH.textContent = String(Math.floor((diff % 86400) / 3600)).padStart(2, '0');
        const elM = document.getElementById('v70-cd-m'); if (elM) elM.textContent = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
        const elS = document.getElementById('v70-cd-s'); if (elS) elS.textContent = String(diff % 60).padStart(2, '0');
      };
      window.__NP_CD_TIMER__ = setInterval(tickCd, 1000);
    }

    const bRetry = document.getElementById('btn-sh-home-retry');
    if (bRetry) bRetry.onclick = async () => { await loadData(true); renderHomeSubjects(container, onOpenSubject); };
    const bLive = document.getElementById('btn-v67-open-live');
    if (bLive && openExams[0]) bLive.onclick = () => NP.openStudentExamLobby(openExams[0].short_code);
    const bJoinE = document.getElementById('btn-sh-join-code-empty');
    if (bJoinE) bJoinE.onclick = () => NP.openStudentJoinCodeModal?.();

    const bGrid = document.getElementById('btn-sh-lay-grid');
    const bList = document.getElementById('btn-sh-lay-list');
    if (bGrid) bGrid.onclick = () => { SH.homeLayout = 'grid'; try { localStorage.setItem('np_stu_home_layout_v67', 'grid'); } catch (e) {} renderHomeSubjects(container, onOpenSubject); };
    if (bList) bList.onclick = () => { SH.homeLayout = 'list'; try { localStorage.setItem('np_stu_home_layout_v67', 'list'); } catch (e) {} renderHomeSubjects(container, onOpenSubject); };

    container.querySelectorAll('[data-open-subj]').forEach((b) => {
      b.onclick = () => {
        SH.activeSubject = b.dataset.openSubj;
        SH.subjectSubTab = 'tests';
        if (typeof onOpenSubject === 'function') onOpenSubject(SH.activeSubject);
      };
    });
  }

  // ===================================================================
  // 2. KHÔNG GIAN CHI TIẾT TỪNG MÔN HỌC (SUBJECT WORKSPACE)
  // ===================================================================
  function renderSubjectWorkspace(container, subjectName, onBackHome) {
    SH.container = container;
    const normName = normSubjName(subjectName || SH.activeSubject);
    SH.activeSubject = normName;
    const cards = getSubjectCardsData();
    const subj = cards.find((c) => c.subject === normName) || {
      subject: normName, theme: getSubjectTheme(normName), teacherText: 'Giáo viên bộ môn',
      items: [], onlineExams: [], notes: [], scoredItems: [], avg10: null, lastDelta: null, omrCount: 0, openExamsCount: 0
    };

    const itemsChrono = [...subj.items];
    let prev10 = null;
    const enriched = itemsChrono.map((it) => {
      let delta = null;
      if (it.can_view_score && it.score !== null && !isNaN(Number(it.score))) {
        const c10 = norm10(it.score, it.max_score);
        if (prev10 !== null) delta = r2(c10 - prev10);
        prev10 = c10;
      }
      return Object.assign({}, it, { _delta10: delta, _tier: classifyAssessmentTier(it.title) });
    });
    const revItems = [...enriched].reverse();

    const trendTxt = subj.lastDelta === null ? 'Ổn định' : (subj.lastDelta >= 0.4 ? `▲ +${fmtVn(subj.lastDelta)}đ` : (subj.lastDelta <= -0.4 ? `▼ ${fmtVn(subj.lastDelta)}đ` : 'Ổn định'));
    const subTab = SH.subjectSubTab || 'tests';

    // Phân nhóm các đợt kiểm tra theo Thông tư 22 (CK -> GK -> TX)
    const groups = [
      { key: 'ck', label: 'Đánh giá Cuối kì (Hệ số 3)', list: revItems.filter((x) => x._tier.key === 'ck') },
      { key: 'gk', label: 'Đánh giá Giữa kì (Hệ số 2)', list: revItems.filter((x) => x._tier.key === 'gk') },
      { key: 'tx', label: 'Đánh giá Thường xuyên (Hệ số 1)', list: revItems.filter((x) => x._tier.key === 'tx') }
    ].filter((g) => g.list.length > 0);

    let bodyHtml = '';
    if (subTab === 'tests') {
      if (!revItems.length) {
        bodyHtml = `<div class="card"><div class="empty-state" style="padding:26px 14px;">
          <div class="empty-ico">${NP.icon('fileText', 'ico-lg')}</div>
          <h3>Chưa có phiếu chấm hoặc bài đã nộp ở môn ${NP.esc(subj.subject)}</h3>
          <p style="font-size:12.5px;">${subj.onlineExams.length ? `Hiện có ${subj.onlineExams.length} đề trực tuyến ở tab <strong>Đề trực tuyến</strong>.` : 'Điểm số và phiếu chấm OMR sẽ tự động xuất hiện ngay khi thầy/cô chấm xong.'}</p>
        </div></div>`;
      } else {
        bodyHtml = groups.map((g) => `
          <div class="v67-tier-group">
            <div class="v67-tier-hdr"><span>${NP.esc(g.label)}</span><span class="badge badge-gray">${g.list.length} đợt</span></div>
            <div class="v54-tl-list">
              ${g.list.map((it) => {
                const origIdx = revItems.indexOf(it);
                const scTxt = (it.can_view_score && it.score !== null) ? `${fmtVn(it.score)}/${fmtVn(it.max_score)}` : 'Chờ công bố';
                const dHtml = (it._delta10 !== null && Math.abs(it._delta10) >= 0.05)
                  ? `<span class="v54-delta ${it._delta10 > 0 ? 'up' : 'dn'}">${it._delta10 > 0 ? '▲+' : '▼'}${fmtVn(it._delta10)}</span>` : '';
                return `<div class="v54-tl-card">
                  <div class="v54-tl-left">
                    <div class="v54-tl-tags">
                      <span class="v54-kind-pill ${it.kind === 'omr' ? 'is-omr' : 'is-on'}">${it.kind === 'omr' ? 'Phiếu OMR' : 'Trực tuyến'}</span>
                      <span class="v54-tl-date">${fmtDate(it.date_at)}</span>
                    </div>
                    <div class="v54-tl-title">${NP.esc(it.title)}</div>
                    <div class="v54-tl-sub">GV: ${NP.esc(it.teacher_name)}${it.class_avg ? ` · TB lớp: <strong>${fmtVn(it.class_avg)}/${fmtVn(it.max_score)}</strong>` : ''}${it.has_image ? ` · <span style="color:#16A34A; font-weight:700;">Có ảnh phiếu</span>` : ''}</div>
                  </div>
                  <div class="v54-tl-right">
                    <div class="v54-tl-score">${NP.esc(scTxt)} ${dHtml}</div>
                    <button type="button" class="btn btn-soft btn-sm" data-sw-open="${origIdx}" style="font-size:12px; padding:5px 10px;">${NP.icon('eye', 'ico-sm')} ${it.kind === 'omr' ? 'Xem phiếu' : 'Xem bài'}</button>
                  </div>
                </div>`;
              }).join('')}
            </div>
          </div>`).join('');
      }
    } else if (subTab === 'progress') {
      const note = subj.notes[0];
      const coachText = note ? note.note_text : buildStudentAutoEncouragement(subj.scoredItems);
      const coachAuthor = note ? `${note.teacher_name} · Môn ${subj.subject}` : 'Gợi ý đồng hành học tập';
      bodyHtml = `
        <div class="v54-coach-card" style="margin-bottom:10px;">
          <div class="v54-coach-ico">${NP.icon('info', 'ico-sm')}</div>
          <div>
            <div class="v54-coach-hdr"><strong>Lời nhắn từ Thầy/Cô</strong> <span>· ${NP.esc(coachAuthor)}</span></div>
            <div class="v54-coach-body">${NP.esc(coachText)}</div>
          </div>
        </div>
        ${NP.HomeworkVnedu?.buildStudentVneduSubjectCardHtml ? NP.HomeworkVnedu.buildStudentVneduSubjectCardHtml(subj.subject) : ''}
        <div class="card" style="margin-bottom:10px;">
          <div class="card-header"><strong>Biểu đồ Tiến bộ — ${NP.esc(subj.subject)}</strong><span class="badge badge-teal">${subj.scoredItems.length} đợt</span></div>
          <div class="card-body">${buildProgressLineChartSvg(subj.scoredItems)}</div>
        </div>
        ${NP.Ecosystem?.getFlag?.('target_calc', true) ? buildTargetCalculatorHtml(subj.scoredItems, subj.subject) : ''}`;
    } else if (subTab === 'homework') {
      bodyHtml = `<div id="v73-sw-hw-slot"></div>`;
    } else if (subTab === 'feedback') {
      bodyHtml = `
        <div class="card">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <div><strong>Phản hồi điểm số với GVBM (${NP.esc(subj.teacherText)})</strong></div>
            ${NP.Ecosystem?.getFlag?.('score_feedback', true) ? `<button type="button" class="btn btn-primary btn-sm" id="btn-sw-new-fb">${NP.icon('edit', 'ico-sm')} Gửi thắc mắc cho GVBM</button>` : '<span class="badge badge-gray">Đang tạm khóa</span>'}
          </div>
          <div class="card-body">
            ${NP.Ecosystem?.renderStudentFeedbackListHtml ? NP.Ecosystem.renderStudentFeedbackListHtml(subj.subject) : ''}
          </div>
        </div>`;
    } else {
      bodyHtml = !subj.onlineExams.length
        ? `<div class="card"><div class="empty-state" style="padding:24px 12px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có bài kiểm tra trực tuyến nào ở môn ${NP.esc(subj.subject)}.</p></div></div>`
        : `<div class="exam-card-grid">${subj.onlineExams.map((ex) => {
            const st = ex.time_state === 'upcoming' ? `<span class="badge badge-warm">Chưa tới giờ</span>` : ex.time_state === 'closed' ? `<span class="badge badge-gray">Đã khóa</span>` : `<span class="badge badge-success">Đang mở</span>`;
            const att = ex.latest_attempt;
            return `<div class="exam-card">
              <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;"><span class="badge badge-teal">Khối ${ex.grade}</span>${st}</div>
              <div><h3 style="font-size:15px; font-weight:800; margin-bottom:4px;">${NP.esc(ex.title)}</h3><div style="font-size:12px; color:var(--text-sub);">${ex.question_count} câu · ${ex.duration_minutes > 0 ? ex.duration_minutes + ' phút' : 'Tự do'}${ex.exam_mode === 'one_by_one_locked' ? ' · <strong style="color:var(--accent-warm-text);">Từng câu 1 chiều</strong>' : ''}</div></div>
              <div style="font-size:11.8px; color:var(--text-muted); border-top:1px dashed var(--border); padding-top:7px;"><div>Mở: <strong>${NP.fmtDateTime(ex.starts_at)}</strong></div><div>Khóa: <strong>${NP.fmtDateTime(ex.ends_at)}</strong></div></div>
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:auto;">
                ${att && att.can_view_score && att.total_score !== null ? `<span class="badge badge-teal">Điểm: <strong>${att.total_score}/10</strong></span>` : att && att.status !== 'in_progress' ? `<span class="badge badge-warm">Chờ công bố</span>` : `<span style="font-size:12px; color:var(--text-muted);">Lượt: ${ex.attempt_count}/${ex.max_attempts || '∞'}</span>`}
                <button class="btn btn-primary btn-sm" data-sw-exam="${NP.esc(ex.short_code)}">${NP.icon('play', 'ico-sm')} ${att?.status === 'in_progress' ? 'Làm tiếp' : 'Mở đề'}</button>
              </div>
            </div>`;
          }).join('')}</div>`;
    }

    container.innerHTML = `
      <div class="v67-sw-head">
        <div style="display:flex; align-items:center; gap:10px; min-width:0; flex:1;">
          <span class="v67-subj-ico" style="background:${subj.theme.grad};">${NP.esc(subj.theme.code)}</span>
          <div style="min-width:0;">
            <div class="v67-sw-title">${NP.esc(subj.subject)}</div>
            <div class="v67-sw-sub">GV: ${NP.esc(subj.teacherText)}</div>
          </div>
        </div>
        <button type="button" class="btn btn-outline btn-sm" id="btn-sw-back" style="white-space:nowrap;">${NP.icon('arrowLeft', 'ico-sm')} Tất cả môn</button>
      </div>

      <div class="v66-kpi-row" style="margin-bottom:10px;">
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('fileText', 'ico-sm')}</span><strong class="v66-kpi-num">${subj.items.length}</strong></div>
          <div class="v66-kpi-lbl">Đợt đã chấm</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('chart', 'ico-sm')}</span><strong class="v66-kpi-num">${subj.avg10 !== null ? fmtVn(subj.avg10) : '—'}</strong></div>
          <div class="v66-kpi-lbl">TB môn (/10)</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('check', 'ico-sm')}</span><strong class="v66-kpi-num" style="font-size:15px;">${NP.esc(trendTxt)}</strong></div>
          <div class="v66-kpi-lbl">Xu hướng</div>
        </div>
      </div>

      <div class="v67-sw-tabs v73-cols-5">
        <button type="button" class="v67-sw-tab ${subTab === 'tests' ? 'active' : ''}" data-sw-tab="tests">Phiếu (${revItems.length})</button>
        <button type="button" class="v67-sw-tab ${subTab === 'progress' ? 'active' : ''}" data-sw-tab="progress">Tiến bộ</button>
        <button type="button" class="v67-sw-tab ${subTab === 'homework' ? 'active' : ''}" data-sw-tab="homework">Bài tập</button>
        <button type="button" class="v67-sw-tab ${subTab === 'online' ? 'active' : ''}" data-sw-tab="online">Đề (${subj.onlineExams.length})</button>
        <button type="button" class="v67-sw-tab ${subTab === 'feedback' ? 'active' : ''}" data-sw-tab="feedback">Phản hồi</button>
      </div>

      <div id="v67-sw-body">${bodyHtml}</div>
    `;

    document.getElementById('btn-sw-back').onclick = () => {
      SH.activeSubject = '';
      if (typeof onBackHome === 'function') onBackHome();
    };
    container.querySelectorAll('[data-sw-tab]').forEach((b) => {
      b.onclick = () => { SH.subjectSubTab = b.dataset.swTab; renderSubjectWorkspace(container, normName, onBackHome); };
    });
    container.querySelectorAll('[data-sw-open]').forEach((b) => {
      b.onclick = () => {
        const it = revItems[Number(b.dataset.swOpen)];
        if (!it) return;
        if (it.kind === 'omr') openStudentOmrDetailModal(it);
        else openStudentOnlineDetail(it);
      };
    });
    container.querySelectorAll('[data-sw-exam]').forEach((b) => {
      b.onclick = () => NP.openStudentExamLobby(b.dataset.swExam);
    });
    if (subTab === 'homework') {
      const hwSlot = document.getElementById('v73-sw-hw-slot');
      if (hwSlot && NP.HomeworkVnedu?.renderStudentHomeworkTab) {
        NP.HomeworkVnedu.renderStudentHomeworkTab(hwSlot, subj.subject);
      }
    }
    const bNewFb = document.getElementById('btn-sw-new-fb');
    if (bNewFb && NP.Ecosystem?.openStudentFeedbackModal) {
      bNewFb.onclick = () => NP.Ecosystem.openStudentFeedbackModal({
        subject_name: subj.subject,
        teacher_name: subj.teacherText,
        teacher_id: subj.teacherId || '',
        assessment_kind: 'general',
        assessment_title: `Trao đổi điểm môn ${subj.subject}`,
        onSent: () => renderSubjectWorkspace(container, normName, onBackHome)
      });
    }
    container.querySelectorAll('[data-calc-target]').forEach((b) => {
      b.onclick = () => {
        SH.targetAvg = Number(b.dataset.calcTarget) || 8.0;
        renderSubjectWorkspace(container, normName, onBackHome);
      };
    });
  }

  // ===================================================================
  // 3. TAB TỔNG HỢP: BẢNG ĐIỂM & TIẾN BỘ TOÀN MÔN (GIỮ ĐỦ TÍNH NĂNG V5.5)
  // ===================================================================
  async function render(container) {
    SH.container = container;
    if (!SH.data) {
      container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tổng hợp bảng điểm &amp; biểu đồ tiến bộ của em...</p></div></div>`;
      await loadData(true);
    }
    if (!SH.data && SH.error) {
      container.innerHTML = `<div class="card"><div class="empty-state">
        <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
        <h3>Chưa tải được hồ sơ điểm số</h3>
        <p style="max-width:440px; margin:6px auto 12px;">${NP.esc(SH.error)}</p>
        <button type="button" class="btn btn-soft btn-sm" id="btn-sh-retry">${NP.icon('refresh', 'ico-sm')} Tải lại</button>
      </div></div>`;
      const br = document.getElementById('btn-sh-retry');
      if (br) br.onclick = async () => { await loadData(true); render(container); };
      return;
    }
    renderProgressView(container);
  }

  function renderProgressView(container) {
    const data = SH.data;
    if (!data || !container) return;
    const allItems = (data.items || []).map((x) => Object.assign({}, x, { subject: normSubjName(x.subject) }));
    const notes = (data.notes || []).map((n) => Object.assign({}, n, { subject: normSubjName(n.subject) }));
    const subjects = [...new Set(allItems.map((x) => x.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
    if (SH.subject !== 'all' && !subjects.includes(SH.subject)) SH.subject = 'all';

    const items = SH.subject === 'all' ? allItems : allItems.filter((x) => x.subject === SH.subject);
    const scoredItems = items.filter((x) => x.can_view_score && x.score !== null && !isNaN(Number(x.score)));
    const vals10 = scoredItems.map((x) => norm10(x.score, x.max_score));
    const avg10 = vals10.length ? r2(vals10.reduce((a, b) => a + b, 0) / vals10.length) : null;
    const lastDelta = vals10.length >= 2 ? r2(vals10[vals10.length - 1] - vals10[vals10.length - 2]) : null;
    const trendTxt = lastDelta === null ? 'Ổn định' : (lastDelta >= 0.4 ? `▲ +${fmtVn(lastDelta)}đ` : (lastDelta <= -0.4 ? `▼ ${fmtVn(lastDelta)}đ` : 'Ổn định'));

    const matchedNote = SH.subject === 'all' ? notes[0] : (notes.find((n) => n.subject === SH.subject) || notes[0]);
    const coachText = matchedNote ? matchedNote.note_text : buildStudentAutoEncouragement(scoredItems);
    const coachAuthor = matchedNote ? `${matchedNote.teacher_name} · Môn ${matchedNote.subject}` : 'Gợi ý đồng hành học tập';

    let prev10 = null;
    const enriched = items.map((it) => {
      let delta = null;
      if (it.can_view_score && it.score !== null && !isNaN(Number(it.score))) {
        const c10 = norm10(it.score, it.max_score);
        if (prev10 !== null) delta = r2(c10 - prev10);
        prev10 = c10;
      }
      return Object.assign({}, it, { _delta10: delta });
    });
    const displayList = [...enriched].reverse();

    container.innerHTML = `
      <div class="v54-sh-wrap">
        <div class="v54-sub-pills">
          <button type="button" class="v54-sub-pill ${SH.subject === 'all' ? 'active' : ''}" data-sh-sub="all">Tất cả môn (${allItems.length})</button>
          ${subjects.map((sb) => `<button type="button" class="v54-sub-pill ${SH.subject === sb ? 'active' : ''}" data-sh-sub="${NP.esc(sb)}">${NP.esc(sb)} (${allItems.filter((x) => x.subject === sb).length})</button>`).join('')}
        </div>

        <div class="v66-kpi-row">
          <div class="v66-kpi-card">
            <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('fileText', 'ico-sm')}</span><strong class="v66-kpi-num">${items.length}</strong></div>
            <div class="v66-kpi-lbl">Bài kiểm tra đã có</div>
          </div>
          <div class="v66-kpi-card">
            <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('chart', 'ico-sm')}</span><strong class="v66-kpi-num">${avg10 !== null ? fmtVn(avg10) : '—'}</strong></div>
            <div class="v66-kpi-lbl">Điểm TB quy đổi (/10)</div>
          </div>
          <div class="v66-kpi-card">
            <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('check', 'ico-sm')}</span><strong class="v66-kpi-num" style="font-size:15px;">${NP.esc(trendTxt)}</strong></div>
            <div class="v66-kpi-lbl">Xu hướng gần nhất</div>
          </div>
        </div>

        <div class="v54-coach-card">
          <div class="v54-coach-ico">${NP.icon('info', 'ico-sm')}</div>
          <div>
            <div class="v54-coach-hdr"><strong>Lời nhắn đồng hành từ Thầy/Cô</strong> <span>· ${NP.esc(coachAuthor)}</span></div>
            <div class="v54-coach-body">${NP.esc(coachText)}</div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <strong>Biểu đồ Tiến bộ Cá nhân</strong>
            <span class="badge badge-teal">${SH.subject === 'all' ? 'Tất cả môn' : NP.esc(SH.subject)} · ${scoredItems.length} đợt</span>
          </div>
          <div class="card-body">${buildProgressLineChartSvg(scoredItems)}</div>
        </div>

        <div class="card">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong>Dòng thời gian các đợt kiểm tra (${displayList.length})</strong>
            <div style="display:flex; gap:5px;">
              <button type="button" class="btn btn-sm ${SH.viewMode === 'cards' ? 'btn-primary' : 'btn-outline'}" id="btn-sh-v-cards" style="padding:4px 9px; font-size:11.5px;">Dạng thẻ</button>
              <button type="button" class="btn btn-sm ${SH.viewMode === 'table' ? 'btn-primary' : 'btn-outline'}" id="btn-sh-v-table" style="padding:4px 9px; font-size:11.5px;">Dạng bảng</button>
              <button type="button" class="btn btn-sm btn-outline" id="btn-sh-ref" style="padding:4px 8px;">${NP.icon('refresh', 'ico-sm')}</button>
            </div>
          </div>
          <div class="card-body" style="padding:${SH.viewMode === 'table' ? '0' : '12px'};">
            ${!displayList.length ? `
              <div class="empty-state" style="padding:24px 12px;">
                <p style="font-size:13px; color:var(--text-muted);">Chưa có đợt kiểm tra nào trong mục này.</p>
              </div>
            ` : (SH.viewMode === 'cards' ? `
              <div class="v54-tl-list">
                ${displayList.map((it, idx) => {
                  const scTxt = (it.can_view_score && it.score !== null) ? `${fmtVn(it.score)}/${fmtVn(it.max_score)}` : 'Chờ công bố';
                  const dHtml = (it._delta10 !== null && Math.abs(it._delta10) >= 0.05)
                    ? `<span class="v54-delta ${it._delta10 > 0 ? 'up' : 'dn'}">${it._delta10 > 0 ? '▲+' : '▼'}${fmtVn(it._delta10)}</span>` : '';
                  return `<div class="v54-tl-card">
                    <div class="v54-tl-left">
                      <div class="v54-tl-tags">
                        <span class="v54-kind-pill ${it.kind === 'omr' ? 'is-omr' : 'is-on'}">${it.kind === 'omr' ? 'Phiếu OMR' : 'Trực tuyến'}</span>
                        <span class="badge badge-gray" style="font-size:10.5px;">${NP.esc(it.subject)}</span>
                        <span class="v54-tl-date">${fmtDate(it.date_at)}</span>
                      </div>
                      <div class="v54-tl-title">${NP.esc(it.title)}</div>
                      <div class="v54-tl-sub">GV: ${NP.esc(it.teacher_name)}${it.class_avg ? ` · TB lớp: <strong>${fmtVn(it.class_avg)}/${fmtVn(it.max_score)}</strong>` : ''}${it.has_image ? ` · <span style="color:#16A34A; font-weight:700;">Có ảnh phiếu</span>` : ''}</div>
                    </div>
                    <div class="v54-tl-right">
                      <div class="v54-tl-score">${NP.esc(scTxt)} ${dHtml}</div>
                      <button type="button" class="btn btn-soft btn-sm" data-sh-open="${idx}" style="font-size:12px; padding:5px 10px;">${NP.icon('eye', 'ico-sm')} ${it.kind === 'omr' ? 'Xem phiếu' : 'Xem bài'}</button>
                    </div>
                  </div>`;
                }).join('')}
              </div>
            ` : `
              <div class="table-wrap">
                <table class="data-table">
                  <thead><tr><th>Ngày</th><th>Môn</th><th>Đợt kiểm tra</th><th>Hình thức</th><th style="text-align:center;">Điểm của em</th><th style="text-align:center;">TB lớp</th><th style="text-align:right;">Bài làm</th></tr></thead>
                  <tbody>
                    ${displayList.map((it, idx) => {
                      const scTxt = (it.can_view_score && it.score !== null) ? `${fmtVn(it.score)} / ${fmtVn(it.max_score)}` : 'Chờ công bố';
                      const dHtml = (it._delta10 !== null && Math.abs(it._delta10) >= 0.05)
                        ? ` <span class="v54-delta ${it._delta10 > 0 ? 'up' : 'dn'}">${it._delta10 > 0 ? '▲+' : '▼'}${fmtVn(it._delta10)}</span>` : '';
                      return `<tr>
                        <td style="white-space:nowrap;">${fmtDate(it.date_at)}</td>
                        <td><span class="badge badge-gray">${NP.esc(it.subject)}</span></td>
                        <td><strong>${NP.esc(it.title)}</strong><div style="font-size:11.5px; color:var(--text-muted);">GV: ${NP.esc(it.teacher_name)}</div></td>
                        <td><span class="v54-kind-pill ${it.kind === 'omr' ? 'is-omr' : 'is-on'}">${it.kind === 'omr' ? 'OMR' : 'Online'}</span></td>
                        <td style="text-align:center; font-weight:900; color:var(--primary-hover); white-space:nowrap;">${NP.esc(scTxt)}${dHtml}</td>
                        <td style="text-align:center; color:var(--text-sub);">${it.class_avg ? `${fmtVn(it.class_avg)}/${fmtVn(it.max_score)}` : '—'}</td>
                        <td style="text-align:right;"><button type="button" class="btn btn-soft btn-sm" data-sh-open="${idx}">${NP.icon('eye', 'ico-sm')} Xem bài</button></td>
                      </tr>`;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            `)}
          </div>
        </div>
      </div>`;

    container.querySelectorAll('[data-sh-sub]').forEach((b) => {
      b.onclick = () => { SH.subject = b.dataset.shSub; renderProgressView(container); };
    });
    const bCards = document.getElementById('btn-sh-v-cards');
    const bTable = document.getElementById('btn-sh-v-table');
    if (bCards) bCards.onclick = () => { SH.viewMode = 'cards'; renderProgressView(container); };
    if (bTable) bTable.onclick = () => { SH.viewMode = 'table'; renderProgressView(container); };
    const bRef = document.getElementById('btn-sh-ref');
    if (bRef) bRef.onclick = async () => { await loadData(true); render(container); };

    container.querySelectorAll('[data-sh-open]').forEach((b) => {
      b.onclick = () => {
        const it = displayList[Number(b.dataset.shOpen)];
        if (!it) return;
        if (it.kind === 'omr') openStudentOmrDetailModal(it);
        else openStudentOnlineDetail(it);
      };
    });
  }

  NP.Modules.studentHub = {
    version: 'V7.3',
    loadData,
    getSubjectCardsData,
    renderHomeSubjects,
    renderSubjectWorkspace,
    render,
    clearCache: () => { SH.data = null; SH.error = ''; SH.activeSubject = ''; },
    getActiveSubject: () => SH.activeSubject || ''
  };
})();
