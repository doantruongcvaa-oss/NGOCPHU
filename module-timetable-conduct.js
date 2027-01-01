// =====================================================================
// NGỌC PHÚ PHYSICS — V6.9 Pro: module-timetable-conduct.js
// Chặng 3 Hệ sinh thái Toàn trường:
// 1. Thời khóa biểu 25 lớp Đa tầng (Offline Excel/Word/PDF + AI Vision)
//    - Lưu đệm Offline 100% trên điện thoại học sinh, tự tô sáng Thứ hôm nay
//    - Admin quản lý phiên bản, hoàn tác 1 chạm, chạm sửa từng tiết dạy thay
//    - Giáo viên xem nhanh "Lịch dạy của tôi"
// 2. Cầu nối 2 chiều Hệ thống Thi đua Chi đoàn (Google Sheets <-> Supabase)
//    - Học sinh xem riêng nhật ký rèn luyện cá nhân & vị trí Chi đoàn lớp mình
//    - Học sinh gửi Khiếu nại điểm thi đua trực tiếp (đẩy sang sheet KHIEU_NAI
//      qua vé ký số HMAC-SHA256 an toàn tuyệt đối, không lộ khóa bí mật)
//    - Admin đồng bộ 2 chiều 1 chạm + dự phòng nạp Excel Đoàn trường trực tiếp
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const TT_CACHE_KEY = 'np_timetable_offline_v69';
  const DAYS_VN = [
    { d: 2, short: 'T2', name: 'Thứ Hai' },
    { d: 3, short: 'T3', name: 'Thứ Ba' },
    { d: 4, short: 'T4', name: 'Thứ Tư' },
    { d: 5, short: 'T5', name: 'Thứ Năm' },
    { d: 6, short: 'T6', name: 'Thứ Sáu' },
    { d: 7, short: 'T7', name: 'Thứ Bảy' }
  ];

  const TC = {
    ttData: null,        // { version, class_code, classes, entries }
    ttAdminCls: '',
    ttAdminSession: 'Sáng',
    ttStuSession: 'Sáng',
    ttStuDay: 0,         // 0 = auto today (2..7)
    conductStuData: null,
    conductAdminData: null,
    conductStuSubTab: 'logs', // 'logs' | 'appeals'
    conductAdmSubTab: 'sync', // 'sync' | 'standings' | 'appeals'
    teacherViewSub: 'schedule' // 'schedule' | 'homeroom'
  };

  function getTodayDowVn() {
    const g = new Date().getDay(); // 0=CN, 1=T2..6=T7
    return (g >= 1 && g <= 6) ? (g + 1) : 2;
  }

  function normVi(s) {
    return (NP.removeAccents ? NP.removeAccents(String(s || '')) : String(s || ''))
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function cleanClassCode(raw) {
    const s = String(raw || '').normalize('NFC').trim().toUpperCase().replace(/\s+/g, '');
    if (s === '1.00E+02' || s === '1,00E+02' || s === '100') return '10E1';
    const m = s.match(/1[0-2][A-Z]\d{1,2}/);
    return m ? m[0] : '';
  }

  function normSubjectLabel(raw) {
    const s = String(raw || '').normalize('NFC').trim();
    if (!s || /^[-–—.]+$/.test(s)) return '';
    const n = normVi(s);
    if (/^(chao co|cc)$/.test(n)) return 'Chào cờ';
    if (/^(shl|shcn|sinh hoat|sinh hoat cn|sinh hoat lop)$/.test(n)) return 'SHL';
    if (/^(gdtc|the duc|td)$/.test(n)) return 'GDTC';
    if (/^(hdtn|hdtnhn|hdtn hn|trai nghiem)$/.test(n)) return 'HĐTN-HN';
    if (/^(cdl|cdht ly|cdht li)$/.test(n)) return 'CĐHT Vật lí';
    if (/^(cdt|cdht toan)$/.test(n)) return 'CĐHT Toán';
    if (/^(cdh|cdht hoa)$/.test(n)) return 'CĐHT Hóa';
    if (/^(cds|cdht su)$/.test(n)) return 'CĐHT Lịch sử';
    if (/^(cdd|cdht dia)$/.test(n)) return 'CĐHT Địa lí';
    if (/^(cdv|cdth van|cdht van)$/.test(n)) return 'CĐHT Ngữ văn';
    if (/^(cdgdkt|cdhtgdkt|cdht gdkt)$/.test(n)) return 'CĐHT GDKT&PL';
    if (NP.Ecosystem?.normalizeSubjectName) {
      const hit = NP.Ecosystem.normalizeSubjectName(s);
      if (hit) return hit;
    }
    return s;
  }

  function getSubjColor(sub) {
    const n = normVi(sub);
    if (n.includes('toan')) return '#2563EB';
    if (n.includes('vat li') || n.includes('vat ly') || n.includes('ly')) return '#07A4B5';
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

  // Tính ngày dương lịch thật của tuần học hiện tại (Thứ 2 .. Thứ 7) + chế độ Tối (>=17h) tự chiếu sáng NGÀY MAI!
  function getSmartWeekContext() {
    const now = new Date();
    const hour = now.getHours();
    const jsDay = now.getDay(); // 0=CN, 1=T2 .. 6=T7
    const isEvening = hour >= 17;
    const isSunday = jsDay === 0;
    const isSatEve = jsDay === 6 && isEvening;

    // Tính ngày Thứ 2 của tuần đang hiển thị (nếu tối Thứ 7 hoặc Chủ nhật -> nhảy sang Thứ 2 tuần tới!)
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (isSunday) monday.setDate(monday.getDate() + 1);
    else if (isSatEve) monday.setDate(monday.getDate() + 2);
    else monday.setDate(monday.getDate() - (jsDay - 1));

    const dateByDow = {};
    const isoByDow = {};
    for (let d = 2; d <= 7; d++) {
      const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + (d - 2));
      dateByDow[d] = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
      isoByDow[d] = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    }

    const todayDow = (jsDay >= 1 && jsDay <= 6) ? (jsDay + 1) : 0;
    let focusDow = todayDow || 2;
    let focusMode = 'today'; // 'today' | 'tomorrow' | 'next_monday'
    let focusBadge = 'HÔM NAY';
    if (isSunday || isSatEve) {
      focusDow = 2;
      focusMode = 'next_monday';
      focusBadge = 'SOẠN BÀI THỨ HAI';
    } else if (isEvening && todayDow >= 2 && todayDow <= 6) {
      focusDow = todayDow + 1;
      focusMode = 'tomorrow';
      focusBadge = 'NGÀY MAI';
    }
    return { todayDow, focusDow, focusMode, focusBadge, isEvening, dateByDow, isoByDow };
  }

  function splitSubjTeacherCell(raw, ctxClass = '') {
    const s = String(raw || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!s || /^[-–—.xX]+$/.test(s)) return null;
    let subPart = s, gvPart = '', roomPart = '';
    const mRoom = subPart.match(/\[([^\]]+)\]/);
    if (mRoom) { roomPart = mRoom[1].trim(); subPart = subPart.replace(mRoom[0], '').trim(); }

    // V7.1: Tách theo dấu '-' / '/' TRƯỚC dấu ngoặc đơn để xử lý chuẩn "CHÀO CỜ - Vân(L)", "GDQP - Tân(QP)"!
    if (/\s+[-–—/]\s+/.test(subPart)) {
      const parts = subPart.split(/\s+[-–—/]\s+/);
      subPart = parts[0].trim();
      gvPart = parts.slice(1).join(' - ').trim();
    } else {
      const mParen = subPart.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
      if (mParen && mParen[2].trim().length >= 2) {
        subPart = mParen[1].trim();
        gvPart = mParen[2].trim();
      }
    }
    const sub = normSubjectLabel(subPart);
    if (!sub) return null;
    // Giải tên tắt (Sim, Vân(L), Thùy, M Hùng...) -> Họ tên đầy đủ qua từ điển GV!
    let fullGv = gvPart;
    if (fullGv && NP.ExamOps?.resolveFullTeacherName) {
      fullGv = NP.ExamOps.resolveFullTeacherName(fullGv, ctxClass, sub);
    }
    return { subject_name: sub, teacher_name: fullGv, room: roomPart };
  }

  function hydrateTtCache() {
    try {
      const raw = localStorage.getItem(TT_CACHE_KEY);
      if (raw) TC.ttData = JSON.parse(raw);
    } catch (e) {}
  }
  hydrateTtCache();

  function saveTtCache(data) {
    TC.ttData = data;
    try { localStorage.setItem(TT_CACHE_KEY, JSON.stringify(data)); } catch (e) {}
  }

  async function loadTimetable(classCode = null, force = false) {
    if (!force && TC.ttData && TC.ttData.entries && !classCode && navigator.onLine === false) return TC.ttData;
    try {
      const res = await NP.rpc('rpc_get_timetable', {
        p_token: NP.state.session.token,
        p_class_code: classCode || null
      }, 12000);
      if (res && res.ok) {
        if (!classCode) saveTtCache(res);
        else TC.ttData = res;
      }
      return res;
    } catch (e) {
      return TC.ttData;
    }
  }

  // ===================================================================
  // 1. BỘ ĐỌC THỜI KHÓA BIỂU 25 LỚP ĐA TẦNG (EXCEL / WORD / PDF / AI)
  // ===================================================================
  function parseDayNumber(raw) {
    const n = normVi(raw);
    if (!n) return 0;
    const m = n.match(/(?:thu\s*|t)([2-7])\b/);
    if (m) return parseInt(m[1], 10);
    if (n.includes('hai')) return 2;
    if (n.includes('ba') && !n.includes('bay')) return 3;
    if (n.includes('tu')) return 4;
    if (n.includes('nam')) return 5;
    if (n.includes('sau')) return 6;
    if (n.includes('bay')) return 7;
    if (/^[2-7]$/.test(n)) return parseInt(n, 10);
    return 0;
  }

  function parsePeriodNumber(raw) {
    const n = normVi(raw);
    const m = n.match(/(?:tiet\s*|t)?([1-5])\b/);
    return m ? parseInt(m[1], 10) : 0;
  }

  function parseTimetableMatrixRows(rows) {
    const clean = (rows || [])
      .map((r) => (r || []).map((c) => String(c == null ? '' : c).normalize('NFC').replace(/\s+/g, ' ').trim()))
      .filter((r) => r.some(Boolean));
    if (!clean.length) return [];

    const outMap = new Map();
    const put = (cls, sp, day, per, sub, gv, room) => {
      const c = cleanClassCode(cls);
      const s = normSubjectLabel(sub);
      if (!c || !s || day < 2 || day > 7 || per < 1 || per > 5) return;
      const ses = /chi/i.test(String(sp || '')) ? 'Chiều' : 'Sáng';
      outMap.set(`${c}|${ses}|${day}|${per}`, {
        class_code: c, session_part: ses, day_of_week: day, period_no: per,
        subject_name: s, teacher_name: String(gv || '').trim(), room: String(room || '').trim()
      });
    };

    // --- KIỂU A: BẢNG PHẲNG CHUẨN (Lớp | Buổi | Thứ | Tiết | Môn học | Giáo viên | Phòng) ---
    let hdrFlat = -1, cCls = -1, cSes = -1, cDay = -1, cPer = -1, cSub = -1, cGv = -1, cRoom = -1;
    for (let r = 0; r < Math.min(10, clean.length); r++) {
      const rw = clean[r];
      let cl = -1, se = -1, dy = -1, pr = -1, sb = -1, gv = -1, rm = -1;
      for (let c = 0; c < rw.length; c++) {
        const n = normVi(rw[c]);
        if (!n) continue;
        if (/^(lop|chi doan)$/.test(n) && cl < 0) cl = c;
        else if (/^buoi$/.test(n) && se < 0) se = c;
        else if (/^thu$/.test(n) && dy < 0) dy = c;
        else if (/^tiet$/.test(n) && pr < 0) pr = c;
        else if (/(mon hoc|mon day|^mon$)/.test(n) && sb < 0) sb = c;
        else if (/(giao vien|gv|gvbm)/.test(n) && gv < 0) gv = c;
        else if (/^phong/.test(n) && rm < 0) rm = c;
      }
      if (cl >= 0 && dy >= 0 && pr >= 0 && sb >= 0) {
        hdrFlat = r; cCls = cl; cSes = se; cDay = dy; cPer = pr; cSub = sb; cGv = gv; cRoom = rm;
        break;
      }
    }
    if (hdrFlat >= 0) {
      let curSes = 'Sáng', curDay = 2;
      for (let r = hdrFlat + 1; r < clean.length; r++) {
        const rw = clean[r];
        if (cSes >= 0 && rw[cSes]) curSes = /chi/i.test(rw[cSes]) ? 'Chiều' : 'Sáng';
        const d = parseDayNumber(rw[cDay]); if (d) curDay = d;
        const p = parsePeriodNumber(rw[cPer]);
        const cellObj = splitSubjTeacherCell(rw[cSub]);
        if (!cellObj || !p) continue;
        put(rw[cCls], curSes, curDay, p, cellObj.subject_name, (cGv >= 0 && rw[cGv]) ? rw[cGv] : cellObj.teacher_name, (cRoom >= 0 && rw[cRoom]) ? rw[cRoom] : cellObj.room);
      }
      if (outMap.size > 0) return [...outMap.values()];
    }

    // --- KIỂU B: MA TRẬN TOÀN TRƯỜNG (Buổi | Thứ | Tiết | 10A1 | 10B1 | ... | 12D2) ---
    let hdrMat = -1, clsCols = [], mSes = -1, mDay = -1, mPer = -1;
    for (let r = 0; r < Math.min(12, clean.length); r++) {
      const rw = clean[r];
      const fCls = [];
      let se = -1, dy = -1, pr = -1;
      for (let c = 0; c < rw.length; c++) {
        const n = normVi(rw[c]);
        if (/^buoi$/.test(n)) { se = c; continue; }
        if (/^thu$/.test(n)) { dy = c; continue; }
        if (/^tiet$/.test(n)) { pr = c; continue; }
        const cl = cleanClassCode(rw[c]);
        if (cl && rw[c].length <= 10) fCls.push({ col: c, cls: cl });
      }
      if (fCls.length >= 2) {
        hdrMat = r; clsCols = fCls; mSes = se; mDay = dy; mPer = pr;
        break;
      }
    }
    if (hdrMat >= 0) {
      let curSes = 'Sáng', curDay = 2;
      for (let r = hdrMat + 1; r < clean.length; r++) {
        const rw = clean[r];
        const joined = rw.join(' ');
        if (/bu[ổo]i\s*chi[ềe]u/i.test(joined) && rw.filter(Boolean).length <= 3) { curSes = 'Chiều'; continue; }
        if (/bu[ổo]i\s*s[áa]ng/i.test(joined) && rw.filter(Boolean).length <= 3) { curSes = 'Sáng'; continue; }
        if (mSes >= 0 && rw[mSes]) curSes = /chi/i.test(rw[mSes]) ? 'Chiều' : 'Sáng';
        const dHit = parseDayNumber(mDay >= 0 ? rw[mDay] : rw[0]);
        if (dHit) curDay = dHit;
        const pHit = parsePeriodNumber(mPer >= 0 ? rw[mPer] : (mDay >= 0 ? rw[mDay + 1] : rw[1]));
        if (!pHit) continue;
        clsCols.forEach(({ col, cls }) => {
          const cellObj = splitSubjTeacherCell(rw[col], typeof cls !== 'undefined' ? cls : curClass);
          if (cellObj) put(cls, curSes, curDay, pHit, cellObj.subject_name, cellObj.teacher_name, cellObj.room);
        });
      }
      if (outMap.size > 0) return [...outMap.values()];
    }

    // --- KIỂU C: BẢNG TỪNG LỚP (Tiết | Thứ 2 | Thứ 3 | Thứ 4 | Thứ 5 | Thứ 6 | Thứ 7) ---
    let curClass = '', curSes = 'Sáng', dayCols = [], perCol = 0;
    for (let r = 0; r < clean.length; r++) {
      const rw = clean[r];
      const joined = rw.join(' ');
      const cHit = cleanClassCode(joined);
      if (cHit && /l[ớo]p|tkb|th[ờo]i\s*kh[óo]a/i.test(joined) && rw.filter(Boolean).length <= 4) {
        curClass = cHit;
      }
      if (/bu[ổo]i\s*chi[ềe]u/i.test(joined) && rw.filter(Boolean).length <= 3) { curSes = 'Chiều'; continue; }
      if (/bu[ổo]i\s*s[áa]ng/i.test(joined) && rw.filter(Boolean).length <= 3) { curSes = 'Sáng'; continue; }

      const fDays = [];
      for (let c = 0; c < rw.length; c++) {
        const d = parseDayNumber(rw[c]);
        if (d >= 2 && d <= 7 && rw[c].length <= 12) fDays.push({ col: c, day: d });
      }
      if (fDays.length >= 4) {
        dayCols = fDays;
        perCol = fDays[0].col > 0 ? fDays[0].col - 1 : 0;
        continue;
      }
      if (curClass && dayCols.length) {
        const p = parsePeriodNumber(rw[perCol]);
        if (!p) continue;
        dayCols.forEach(({ col, day }) => {
          const cellObj = splitSubjTeacherCell(rw[col], typeof cls !== 'undefined' ? cls : curClass);
          if (cellObj) put(curClass, curSes, day, p, cellObj.subject_name, cellObj.teacher_name, cellObj.room);
        });
      }
    }

    return [...outMap.values()];
  }

  function ensurePdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      s.onload = () => {
        if (window.pdfjsLib) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
          res(window.pdfjsLib);
        } else rej(new Error('Không khởi tạo được bộ đọc PDF.'));
      };
      s.onerror = () => rej(new Error('Không tải được thư viện đọc PDF.'));
      document.head.appendChild(s);
    });
  }

  async function parseTimetableFromFile(file) {
    const name = (file.name || '').toLowerCase();
    if (/\.(jpg|jpeg|png|webp|bmp|heic)$/i.test(name) || (file.type && file.type.startsWith('image/'))) {
      return { entries: [], rawText: '', isImage: true };
    }
    let entries = [];
    let rawText = '';

    // Bộ đọc chuyên dụng sheet 'TKBGiaovien' (lấy 100% HỌ TÊN ĐẦY ĐỦ 54 GV + cả Buổi Sáng & Buổi Chiều!)
    const parseTkbGiaoVienRows = (rows) => {
      const out = [];
      let curGv = '', curSes = 'Sáng', dayCols = [];
      for (let r = 0; r < rows.length; r++) {
        const rw = (rows[r] || []).map((x) => String(x == null ? '' : x).normalize('NFC').replace(/\s+/g, ' ').trim());
        const gvIdx = rw.findIndex((c) => /^gi[áa]o\s*vi[êe]n$/i.test(c));
        if (gvIdx >= 0) {
          const nm = rw.slice(gvIdx + 1).filter(Boolean).join(' ').trim();
          if (nm) curGv = NP.ExamOps?.toTitleCaseVi ? NP.ExamOps.toTitleCaseVi(nm) : nm;
          curSes = 'Sáng';
          continue;
        }
        const joined = rw.filter(Boolean).join(' ');
        if (/^bu[ổo]i\s*s[áa]ng$/i.test(joined)) { curSes = 'Sáng'; continue; }
        if (/^bu[ổo]i\s*chi[ềe]u$/i.test(joined)) { curSes = 'Chiều'; continue; }
        const fDays = [];
        for (let c = 0; c < rw.length; c++) {
          const d = parseDayNumber(rw[c]);
          if (d >= 2 && d <= 7 && rw[c].length <= 10) fDays.push({ col: c, day: d });
        }
        if (fDays.length >= 5) { dayCols = fDays; continue; }
        const per = parsePeriodNumber(rw[0]);
        if (per >= 1 && per <= 5 && curGv && dayCols.length) {
          dayCols.forEach(({ col, day }) => {
            const cell = rw[col] || '';
            if (!cell) return;
            // Định dạng chuẩn trong TKBGiaovien: "12A2 - Tin học", "10A1 - CHÀO CỜ", "12B1 - Vật lý"
            let clsCode = '', subRaw = cell;
            if (/\s+[-–—]\s+/.test(cell)) {
              const ps = cell.split(/\s+[-–—]\s+/);
              clsCode = cleanClassCode(ps[0]) || ps[0].toUpperCase().replace(/\s+/g, '');
              subRaw = ps.slice(1).join(' - ').trim();
            } else {
              clsCode = cleanClassCode(cell);
              subRaw = cell.replace(clsCode, '').replace(/^[-–—\s]+/, '').trim();
            }
            const sub = normSubjectLabel(subRaw);
            if (clsCode && sub) {
              out.push({
                class_code: clsCode, session_part: curSes, day_of_week: day, period_no: per,
                subject_name: sub, teacher_name: curGv, room: ''
              });
            }
          });
        }
      }
      return out;
    };

    if (/\.xlsx?$|\.csv$/i.test(name)) {
      if (typeof window.XLSX === 'undefined') throw new Error('Thư viện Excel đang tải, thử lại sau 2 giây.');
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const parts = [];
      let gvEntries = [];
      let lopEntries = [];
      wb.SheetNames.forEach((sn) => {
        const ws = wb.Sheets[sn]; if (!ws) return;
        const rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
        const merges = Array.isArray(ws['!merges']) ? ws['!merges'] : [];
        merges.forEach((m) => {
          const val = (rows[m.s.r] && rows[m.s.r][m.s.c] != null) ? rows[m.s.r][m.s.c] : '';
          if (!String(val).trim()) return;
          for (let r = m.s.r; r <= m.e.r; r++) {
            if (!rows[r]) rows[r] = [];
            for (let c = m.s.c; c <= m.e.c; c++) {
              if (!String(rows[r][c] || '').trim()) rows[r][c] = val;
            }
          }
        });
        parts.push(`[Sheet ${sn}]\n` + rows.slice(0, 60).map((r) => (r || []).filter(Boolean).join(' | ')).filter(Boolean).join('\n'));
        // Kiểm tra có phải sheet TKBGiaovien không (chứa >= 3 dòng "Giáo viên")
        const gvMarks = rows.filter((r) => (r || []).some((c) => /^gi[áa]o\s*vi[êe]n$/i.test(String(c || '').trim()))).length;
        if (gvMarks >= 2 || /giaovien|gv/i.test(sn)) {
          gvEntries.push(...parseTkbGiaoVienRows(rows));
        } else {
          const shCls = cleanClassCode(sn);
          const feed = shCls ? [[`Lớp ${shCls}`], ...rows] : rows;
          lopEntries.push(...parseTimetableMatrixRows(feed));
        }
      });
      // Ưu tiên tuyệt đối dữ liệu có HỌ TÊN ĐẦY ĐỦ từ TKBGiaovien, bổ sung phần còn thiếu từ TKBLop_Sang!
      entries = [...lopEntries, ...gvEntries];
      rawText = parts.join('\n\n');
    } else if (/\.docx$/i.test(name)) {
      if (typeof window.JSZip === 'undefined') throw new Error('Thư viện Word đang tải.');
      const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
      const docEntry = zip.file('word/document.xml');
      if (!docEntry) throw new Error('Tệp Word (.docx) không hợp lệ.');
      const xmlDoc = new DOMParser().parseFromString(await docEntry.async('string'), 'application/xml');
      const body = xmlDoc.getElementsByTagNameNS('*', 'body')[0];
      const rows = [];
      for (const ch of Array.from(body?.childNodes || [])) {
        const ln = (ch.localName || '').toLowerCase();
        if (ln === 'tbl') {
          const trs = Array.from(ch.childNodes || []).filter((n) => (n.localName || '').toLowerCase() === 'tr');
          const grid = [];
          for (let r = 0; r < trs.length; r++) {
            const rw = []; let ci = 0;
            const tcs = Array.from(trs[r].childNodes || []).filter((n) => (n.localName || '').toLowerCase() === 'tc');
            for (const tc of tcs) {
              let span = 1, vM = null;
              const tcPr = Array.from(tc.childNodes || []).find((n) => (n.localName || '').toLowerCase() === 'tcpr');
              if (tcPr) {
                for (const pr of Array.from(tcPr.childNodes || [])) {
                  const pn = (pr.localName || '').toLowerCase();
                  if (pn === 'gridspan') span = Math.max(1, parseInt(pr.getAttribute('w:val') || pr.getAttribute('val') || '1', 10));
                  else if (pn === 'vmerge') vM = ((pr.getAttribute('w:val') || pr.getAttribute('val') || '').toLowerCase() === 'restart') ? 'restart' : 'continue';
                }
              }
              const txt = (tc.textContent || '').replace(/\s+/g, ' ').trim();
              for (let s = 0; s < span; s++) {
                let val = txt;
                if (vM === 'continue' && !val && r > 0 && grid[r - 1] && grid[r - 1][ci]) val = grid[r - 1][ci];
                rw[ci++] = val;
              }
            }
            if (rw.some(Boolean)) { grid.push(rw); rows.push(rw); }
          }
        } else if (ln === 'p') {
          const t = (ch.textContent || '').replace(/\s+/g, ' ').trim();
          if (t) rows.push([t]);
        }
      }
      rawText = rows.map((r) => r.filter(Boolean).join(' | ')).join('\n');
      entries = parseTimetableMatrixRows(rows);
    } else if (/\.pdf$/i.test(name)) {
      const pdfjs = await ensurePdfJs();
      const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      const rows = [];
      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        const buckets = [];
        for (const it of content.items || []) {
          const str = String(it.str || '').normalize('NFC').trim();
          if (!str) continue;
          const y = it.transform[5], x = it.transform[4], w = Math.max(4, Number(it.width) || (str.length * 5));
          let b = buckets.find((k) => Math.abs(k.y - y) <= 4.5);
          if (!b) { b = { y, items: [] }; buckets.push(b); }
          b.items.push({ x, xEnd: x + w, text: str });
        }
        buckets.sort((a, b) => b.y - a.y);
        for (const b of buckets) {
          b.items.sort((a, c) => a.x - c.x);
          const merged = [];
          for (const it of b.items) {
            const prev = merged[merged.length - 1];
            if (prev && (it.x - prev.xEnd) <= 8) { prev.text += ' ' + it.text; prev.xEnd = Math.max(prev.xEnd, it.xEnd); }
            else merged.push({ x: it.x, xEnd: it.xEnd, text: it.text });
          }
          if (merged.length) rows.push(merged.map((m) => m.text));
        }
      }
      rawText = rows.map((r) => r.join(' | ')).join('\n');
      entries = parseTimetableMatrixRows(rows);
    } else {
      throw new Error('Hỗ trợ Excel (.xlsx/.xls/.csv), Word (.docx), PDF (.pdf) và Ảnh chụp Zalo (.jpg/.png).');
    }

    const uniq = new Map();
    entries.forEach((e) => uniq.set(`${e.class_code}|${e.session_part}|${e.day_of_week}|${e.period_no}`, e));
    return { entries: [...uniq.values()], rawText, isImage: false };
  }

  async function parseTimetableWithAI(file, rawTextHint = '') {
    if (navigator.onLine === false) throw new Error('Cần kết nối Internet để dùng AI đọc Thời khóa biểu.');
    const cfg = await NP.rpc('rpc_essay_get_ai_config', { p_token: NP.state.session.token }, 10000);
    if (!cfg || !cfg.gateway_url) throw new Error('Chưa kết nối Cổng Google Apps Script (V6.9). Hãy dán Link Web App trong mục Tài khoản & Drive.');

    const name = (file.name || '').toLowerCase();
    const images = [];
    const toJpeg = (imgFile) => new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const im = new Image();
        im.onload = () => {
          const sc = Math.min(1, 1500 / Math.max(im.width, im.height));
          const c = document.createElement('canvas');
          c.width = Math.max(120, Math.round(im.width * sc)); c.height = Math.max(120, Math.round(im.height * sc));
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.84));
        };
        im.onerror = () => reject(new Error('Không đọc được ảnh.'));
        im.src = fr.result;
      };
      fr.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
      fr.readAsDataURL(imgFile);
    });

    if (/\.(jpg|jpeg|png|webp|bmp)$/i.test(name) || (file.type && file.type.startsWith('image/'))) {
      images.push(await toJpeg(file));
    } else if (/\.pdf$/i.test(name)) {
      const pdfjs = await ensurePdfJs();
      const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      for (let p = 1; p <= Math.min(6, pdf.numPages || 0); p++) {
        const page = await pdf.getPage(p);
        const vp0 = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: Math.min(2, 1450 / Math.max(vp0.width, vp0.height)) });
        const c = document.createElement('canvas');
        c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        images.push(c.toDataURL('image/jpeg', 0.82));
      }
    }

    const resp = await fetch(cfg.gateway_url, {
      method: 'POST', mode: 'cors', redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'parse_timetable',
        secret: cfg.gateway_secret,
        geminiApiKey: cfg.effective_gemini_key || '',
        model: 'gemini-3.5-flash-lite',
        rawText: rawTextHint || '',
        images
      })
    });
    const txt = await resp.text();
    let json = null;
    try { json = JSON.parse(txt); } catch (e) {
      throw new Error('Cổng Google Apps Script chưa cập nhật bản V6.9 (hãy dán tệp V69_GoogleAppsScript_Drive_Va_AI_NguVan.gs và triển khai Phiên bản mới).');
    }
    if (!json || !json.ok) throw new Error(json?.error || 'AI không đọc được Thời khóa biểu.');
    const uniq = new Map();
    (json.entries || []).forEach((e) => {
      const c = cleanClassCode(e.class_code);
      const s = normSubjectLabel(e.subject_name);
      const d = Number(e.day_of_week), p = Number(e.period_no);
      const sp = /chi/i.test(String(e.session_part || '')) ? 'Chiều' : 'Sáng';
      if (c && s && d >= 2 && d <= 7 && p >= 1 && p <= 5) {
        uniq.set(`${c}|${sp}|${d}|${p}`, {
          class_code: c, session_part: sp, day_of_week: d, period_no: p,
          subject_name: s, teacher_name: String(e.teacher_name || '').trim(), room: String(e.room || '').trim()
        });
      }
    });
    return [...uniq.values()];
  }

  function downloadSampleTimetableExcel() {
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
    const wb = window.XLSX.utils.book_new();
    const s1 = [
      ['Buổi', 'Thứ', 'Tiết', '12A1', '12B1', '12C1'],
      ['Sáng', 'Thứ 2', 1, 'Chào cờ', 'Chào cờ', 'Chào cờ'],
      ['Sáng', 'Thứ 2', 2, 'Toán học - Hằng', 'Vật lí - Phú', 'Ngữ văn - Kiều'],
      ['Sáng', 'Thứ 2', 3, 'Toán học - Hằng', 'Vật lí - Phú', 'Tiếng Anh - Khoa'],
      ['Sáng', 'Thứ 2', 4, 'Vật lí - Phú', 'Toán học - Hằng', 'GDKT & PL - Phương'],
      ['Sáng', 'Thứ 2', 5, 'Hóa học - Hiếu', 'Hóa học - Hiếu', 'Lịch sử - Thế'],
      ['Sáng', 'Thứ 3', 1, 'Tiếng Anh - Khoa', 'Ngữ văn - Kiều', 'Toán học - Hằng'],
      ['Sáng', 'Thứ 3', 2, 'Vật lí - Phú', 'Tiếng Anh - Khoa', 'Toán học - Hằng'],
      ['Chiều', 'Thứ 2', 1, 'GDTC', 'HĐTN-HN', 'Tin học'],
      ['Chiều', 'Thứ 2', 2, 'GDTC', 'Vật lí - Phú', 'Tin học']
    ];
    const s2 = [
      ['Lớp', 'Buổi', 'Thứ', 'Tiết', 'Môn học', 'Giáo viên', 'Phòng'],
      ['12B1', 'Sáng', 'Thứ 2', 1, 'Chào cờ', 'Đặng Ngọc Phú', 'Sân trường'],
      ['12B1', 'Sáng', 'Thứ 2', 2, 'Vật lí', 'Đặng Ngọc Phú', '12B1'],
      ['12B1', 'Sáng', 'Thứ 2', 3, 'Vật lí', 'Đặng Ngọc Phú', '12B1'],
      ['12B1', 'Sáng', 'Thứ 2', 4, 'Toán học', 'Phạm Thị Thúy Hằng', '12B1'],
      ['12B1', 'Sáng', 'Thứ 2', 5, 'Hóa học', 'Nguyễn Thị Ngọc Hiếu', '12B1']
    ];
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(s1), 'Mau_MaTran_25Lop');
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(s2), 'Mau_BangPhang');
    window.XLSX.writeFile(wb, 'Mau_ThoiKhoaBieu_25Lop_CVAA.xlsx');
    NP.toast('Đã tải file Excel mẫu Thời khóa biểu 25 lớp!', 'success');
  }

  // ===================================================================
  // 2. ADMIN TAB: QUẢN TRỊ THỜI KHÓA BIỂU 25 LỚP + HOÀN TÁC + SỬA Ô
  // ===================================================================
  async function renderAdminTimetableTab(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Thời khóa biểu toàn trường...</p></div></div>`;
    let tt = null, vers = [];
    try {
      const [r1, r2] = await Promise.all([
        NP.rpc('rpc_get_timetable', { p_token: NP.state.session.token, p_class_code: null }, 12000),
        NP.rpc('rpc_admin_list_timetable_versions', { p_token: NP.state.session.token }, 10000)
      ]);
      tt = r1; vers = r2?.versions || [];
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt bảng Thời khóa biểu trên Supabase') : { kind: 'other', title: 'Chưa tải được Thời khóa biểu', detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:26px 14px;">
        <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
        <h3>${NP.esc(ce.title)}</h3>
        <p style="max-width:460px; margin:6px auto 12px;">${NP.esc(ce.detail)}</p>
        ${ce.kind === 'session'
          ? `<button type="button" class="btn btn-primary btn-sm" id="btn-tt-err-relogin">${NP.icon('play', 'ico-sm')} Đăng nhập lại ngay</button>`
          : `<button type="button" class="btn btn-soft btn-sm" id="btn-tt-err-retry">${NP.icon('refresh', 'ico-sm')} Thử lại</button>`}
      </div></div>`;
      const b1 = document.getElementById('btn-tt-err-retry'); if (b1) b1.onclick = () => renderAdminTimetableTab(container);
      const b2 = document.getElementById('btn-tt-err-relogin'); if (b2) b2.onclick = () => NP.logout?.();
      return;
    }

    const ver = tt?.version || null;
    const classes = tt?.classes || [];
    const entries = tt?.entries || [];
    if (!TC.ttAdminCls || !classes.includes(TC.ttAdminCls)) TC.ttAdminCls = classes[0] || '';
    const clsEntries = entries.filter((e) => e.class_code === TC.ttAdminCls && e.session_part === TC.ttAdminSession);
    const cellMap = new Map();
    clsEntries.forEach((e) => cellMap.set(`${e.day_of_week}-${e.period_no}`, e));

    container.innerHTML = `
      <div class="v66-kpi-row" style="margin-bottom:10px;">
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('calendar', 'ico-sm')}</span><strong class="v66-kpi-num">${classes.length}</strong></div>
          <div class="v66-kpi-lbl">Lớp đã có TKB</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('check', 'ico-sm')}</span><strong class="v66-kpi-num">${entries.length}</strong></div>
          <div class="v66-kpi-lbl">Tổng số tiết học</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('clock', 'ico-sm')}</span><strong class="v66-kpi-num">${vers.length}</strong></div>
          <div class="v66-kpi-lbl">Phiên bản lưu trữ</div>
        </div>
      </div>

      <div class="card" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <div>
            <strong>${ver ? NP.esc(ver.title) : 'Chưa phát hành Thời khóa biểu nào'}</strong>
            ${ver ? `<div style="font-size:11.5px; color:var(--text-sub);">Áp dụng từ: <strong>${NP.esc(ver.effective_from || '')}</strong> · Chạm vào bất kỳ ô tiết nào để sửa dạy thay / đổi phòng</div>` : ''}
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn btn-soft btn-sm" id="btn-tt-sample">${NP.icon('download', 'ico-sm')} Excel mẫu</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-tt-gen-pccm" title="Tự động tạo Bảng Phân công Chuyên môn từ TKB 25 lớp (đủ họ tên GV)">${NP.icon('users', 'ico-sm')} Tạo PCCM từ TKB</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-tt-test-ai">${NP.icon('shield', 'ico-sm')} Kiểm tra AI</button>
          </div>
        </div>
        <div class="card-body" style="padding:10px 12px;">
          <!-- V7.1 Pro: Khung Kéo-Thả TKB trực tiếp ngay trong trang (không mở thêm cửa sổ!) -->
          <div class="v71-inline-up" style="margin-bottom:12px;">
            <div class="form-grid-2" style="margin-bottom:8px;">
              <div class="form-group" style="margin:0;"><label class="form-label">Tên phiên bản TKB</label><input id="tti-inline-title" class="form-control" style="height:34px; font-size:12.5px;" value="Thời khóa biểu HKI (${NP.Ecosystem?.state?.settings?.school_year || '2026 - 2027'})" /></div>
              <div class="form-group" style="margin:0;"><label class="form-label">Áp dụng từ ngày</label><input id="tti-inline-date" class="form-control" style="height:34px; font-size:12.5px;" type="date" value="${new Date().toISOString().slice(0, 10)}" /></div>
            </div>
            <div class="v65-dz v71-dz-compact" id="tt-inline-dz" tabindex="0" role="button">
              <input id="tt-inline-inp" type="file" accept=".xlsx,.xls,.docx,.pdf,.csv,image/*" style="display:none;" />
              <div class="v65-dz-title">${NP.icon('upload', 'ico-sm')} Kéo thả file Thời khóa biểu (Excel .xls/.xlsx, Word, PDF, Ảnh) vào đây</div>
              <div class="v65-dz-sub">Tự ưu tiên sheet <strong>TKBGiaovien</strong> lấy đủ <strong>100% Họ tên đầy đủ 54 GV + cả Sáng &amp; Chiều</strong> • Dán nhanh ảnh <strong>Ctrl+V</strong></div>
              <div class="v65-dz-file" id="tt-inline-file" style="display:none;"></div>
            </div>
            <div id="tt-inline-pv" style="margin-top:8px;"></div>
          </div>
          ${!ver || !classes.length ? `
            <div class="empty-state" style="padding:24px 10px;">
              <p style="font-size:13px; color:var(--text-muted);">Bấm <strong>Nạp TKB Mới (File/Ảnh)</strong> để tải lên file Excel, Word, PDF hoặc ảnh chụp Thời khóa biểu 25 lớp. Toàn bộ 1.045 học sinh sẽ nhận được ngay và xem Offline 100%.</p>
            </div>
          ` : `
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
              <div style="display:flex; gap:6px; align-items:center;">
                <select id="tt-adm-cls" class="form-control" style="width:auto; min-width:110px; height:32px; font-size:12.5px; font-weight:800;">
                  ${classes.map((c) => `<option value="${NP.esc(c)}" ${c === TC.ttAdminCls ? 'selected' : ''}>Lớp ${NP.esc(c)}</option>`).join('')}
                </select>
                <div class="v67-layout-toggle">
                  <button type="button" class="v67-lt-btn ${TC.ttAdminSession === 'Sáng' ? 'active' : ''}" data-tt-ases="Sáng">Buổi Sáng</button>
                  <button type="button" class="v67-lt-btn ${TC.ttAdminSession === 'Chiều' ? 'active' : ''}" data-tt-ases="Chiều">Buổi Chiều</button>
                </div>
              </div>
              <span style="font-size:11.5px; color:var(--text-muted);">Chạm ô bất kỳ để chỉnh nhanh</span>
            </div>

            <div class="table-wrap">
              <table class="data-table v69-tt-tbl">
                <thead>
                  <tr>
                    <th style="width:52px; text-align:center;">Tiết</th>
                    ${DAYS_VN.map((x) => `<th style="text-align:center;">${x.name}</th>`).join('')}
                  </tr>
                </thead>
                <tbody>
                  ${[1, 2, 3, 4, 5].map((per) => `
                    <tr>
                      <td style="text-align:center; font-weight:900; color:var(--primary-hover);">T${per}</td>
                      ${DAYS_VN.map((x) => {
                        const cell = cellMap.get(`${x.d}-${per}`);
                        return `<td class="v69-tt-cell is-edit" data-tt-edit="${x.d}-${per}">
                          ${cell ? `<div class="v69-tt-sub">${NP.esc(cell.subject_name)}</div>${cell.teacher_name ? `<div class="v69-tt-gv">${NP.esc(cell.teacher_name)}</div>` : ''}${cell.room ? `<div class="v69-tt-rm">${NP.esc(cell.room)}</div>` : ''}` : '<span style="color:var(--border-strong); font-size:11px;">+</span>'}
                        </td>`;
                      }).join('')}
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>

      ${vers.length > 1 ? `
        <div class="card">
          <div class="card-header"><strong>Lịch sử phiên bản TKB (Hoàn tác 1 chạm)</strong></div>
          <div class="card-body" style="padding:10px 12px; display:flex; flex-direction:column; gap:7px;">
            ${vers.slice(0, 8).map((v) => `
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; padding:8px 10px; border-radius:10px; background:var(--bg-main); border:1px solid ${v.is_active ? 'var(--primary)' : 'var(--border)'};">
                <div>
                  <strong style="font-size:13px;">${NP.esc(v.title)}</strong>
                  ${v.is_active ? '<span class="badge badge-success" style="margin-left:6px; font-size:10px;">Đang áp dụng</span>' : ''}
                  <div style="font-size:11.3px; color:var(--text-muted);">Áp dụng: ${NP.esc(v.effective_from || '')} · ${v.entry_count || 0} tiết</div>
                </div>
                ${!v.is_active ? `<button type="button" class="btn btn-outline btn-sm" data-tt-rollback="${v.id}">Khôi phục bản này</button>` : ''}
              </div>`).join('')}
          </div>
        </div>` : ''}
    `;

    document.getElementById('btn-tt-sample').onclick = downloadSampleTimetableExcel;
    const bTestAi = document.getElementById('btn-tt-test-ai');
    if (bTestAi && NP.ExamOps?.testVaultConnection) bTestAi.onclick = NP.ExamOps.testVaultConnection;

    // 1 chạm tự sinh Bảng PCCM từ TKB 25 lớp đang có (lấy 100% họ tên đầy đủ 54 GV!)
    const bGenPccm = document.getElementById('btn-tt-gen-pccm');
    if (bGenPccm) {
      bGenPccm.onclick = async () => {
        if (!entries.length) return NP.toast('Hãy nạp Thời khóa biểu 25 lớp trước khi tạo PCCM tự động.', 'warn');
        const map = new Map();
        entries.forEach((e) => {
          const cls = cleanClassCode(e.class_code);
          const gv = String(e.teacher_name || '').trim();
          const sn = String(e.subject_name || '').trim();
          if (!cls || !gv || gv.split(' ').length < 2) return;
          const isHr = /ch[àa]o\s*c[ờo]|shl|sinh\s*ho[ạa]t/i.test(sn);
          const canonSub = NP.Ecosystem?.normalizeSubjectName ? NP.Ecosystem.normalizeSubjectName(sn) : '';
          if (canonSub) {
            const k = `${cls}||${canonSub}`;
            const prev = map.get(k);
            map.set(k, { class_code: cls, subject_name: canonSub, teacher_name: gv, teacher_phone: '', is_homeroom: !!(isHr || prev?.is_homeroom) });
          } else if (isHr) {
            // Đánh dấu GVCN cho dòng môn dạy của GV đó tại lớp đó
            for (const [k, v] of map.entries()) {
              if (v.class_code === cls && normVi(v.teacher_name) === normVi(gv)) v.is_homeroom = true;
            }
          }
        });
        const rowsOut = [...map.values()];
        if (!rowsOut.length) return NP.toast('TKB chưa có đủ họ tên giáo viên đầy đủ để tạo PCCM.', 'warn');
        if (!confirm(`Tự động sinh & lưu ${rowsOut.length} phân công chuyên môn (đủ họ tên GV) từ Thời khóa biểu?`)) return;
        try {
          const r = await NP.rpc('rpc_admin_save_pccm', {
            p_token: NP.state.session.token,
            p_school_year: NP.Ecosystem?.state?.settings?.school_year || '2026 - 2027',
            p_semester: NP.Ecosystem?.state?.settings?.semester || 'HKI',
            p_mode: 'merge', p_rows: rowsOut
          }, 22000);
          NP.toast(r.message || `Đã tự sinh ${rowsOut.length} phân công chuyên môn từ TKB!`, 'success');
          NP.Ecosystem?.loadBootstrap?.(true).catch(() => {});
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    }

    // Bind Inline Dropzone TKB trực tiếp ngay trong trang!
    (() => {
      const dz = document.getElementById('tt-inline-dz'), inp = document.getElementById('tt-inline-inp');
      const dzF = document.getElementById('tt-inline-file'), pv = document.getElementById('tt-inline-pv');
      if (!dz || !inp) return;
      let parsed = [], lastFile = null, lastRaw = '', srcLbl = 'Offline <0,4s';

      const runAi = async () => {
        if (!lastFile) return;
        pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>AI đang đọc TKB từ <strong>${NP.esc(lastFile.name)}</strong>...</div></div>`;
        try {
          parsed = await parseTimetableWithAI(lastFile, lastRaw);
          srcLbl = 'AI Vision V7.1';
          renderPv();
        } catch (err) { pv.innerHTML = `<div class="info-banner danger"><strong>Lỗi đọc AI:</strong> ${NP.esc(err.message)}</div>`; }
      };

      const renderPv = () => {
        if (!parsed.length) {
          pv.innerHTML = `<div class="info-banner warm" style="align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
            <div>Chưa tách được tiết học bằng bộ đọc Offline.</div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-tti-ai">Đọc TKB bằng AI</button>
          </div>`;
          document.getElementById('btn-tti-ai').onclick = runAi;
          return;
        }
        const clsSet = [...new Set(parsed.map((x) => x.class_code))].sort();
        const pmCnt = parsed.filter((x) => x.session_part === 'Chiều').length;
        pv.innerHTML = `
          <div class="info-banner success" style="margin-bottom:8px; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;">
            <div>✓ Đã đọc <strong>${parsed.length} tiết</strong> (${parsed.length - pmCnt} Sáng · ${pmCnt} Chiều) của <strong>${clsSet.length} lớp</strong> · Họ tên GV đầy đủ • ${NP.esc(srcLbl)}</div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-tti-ai-re">↻ Đọc AI</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-tti-pub">${NP.icon('check', 'ico-sm')} Phát hành cho 1.045 HS</button>
            </div>
          </div>
          <div class="table-wrap" style="max-height:175px; overflow-y:auto; border:1px solid var(--border); border-radius:10px;">
            <table class="data-table"><thead><tr><th>Lớp</th><th>Buổi</th><th>Thứ</th><th>Tiết</th><th>Môn học</th><th>Giáo viên (Đầy đủ)</th></tr></thead><tbody>
              ${parsed.slice(0, 45).map((e) => `<tr><td class="code-mono"><strong>${NP.esc(e.class_code)}</strong></td><td>${NP.esc(e.session_part)}</td><td>Thứ ${e.day_of_week}</td><td>T${e.period_no}</td><td><strong>${NP.esc(e.subject_name)}</strong></td><td>${NP.esc(e.teacher_name || '—')}</td></tr>`).join('')}
            </tbody></table>
          </div>`;
        document.getElementById('btn-tti-ai-re').onclick = runAi;
        document.getElementById('btn-tti-pub').onclick = async () => {
          const btn = document.getElementById('btn-tti-pub');
          btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang phát hành...`;
          try {
            const title = (document.getElementById('tti-inline-title')?.value || '').trim() || 'Thời khóa biểu toàn trường';
            const eff = document.getElementById('tti-inline-date')?.value || new Date().toISOString().slice(0, 10);
            const r = await NP.rpc('rpc_admin_save_timetable', {
              p_token: NP.state.session.token, p_title: title, p_effective_from: eff, p_entries: parsed
            }, 24000);
            NP.toast(r.message || 'Đã phát hành Thời khóa biểu 25 lớp!', 'success');
            renderAdminTimetableTab(container);
          } catch (err) { NP.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Phát hành cho 1.045 HS'; }
        };
      };

      const handle = async (f) => {
        if (!f) return;
        lastFile = f; lastRaw = ''; parsed = [];
        dz.classList.add('has-file'); dzF.style.display = 'inline-flex';
        dzF.innerHTML = `<span class="badge badge-teal">TKB</span><strong>${NP.esc(f.name)}</strong><span class="v65-dz-chg">Đổi tệp</span>`;
        pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>Đang đọc Thời khóa biểu từ <strong>${NP.esc(f.name)}</strong>...</div></div>`;
        try {
          const res = await parseTimetableFromFile(f);
          lastRaw = res.rawText || '';
          if (res.isImage) return runAi();
          parsed = res.entries || [];
          srcLbl = 'Offline <0,4s';
          renderPv();
        } catch (err) { pv.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`; }
      };

      dz.onclick = () => inp.click();
      inp.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handle(f); };
      ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); }));
      ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); }));
      dz.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) handle(f); });
    })();
    const clsSel = document.getElementById('tt-adm-cls');
    if (clsSel) clsSel.onchange = () => { TC.ttAdminCls = clsSel.value; renderAdminTimetableTab(container); };
    container.querySelectorAll('[data-tt-ases]').forEach((b) => {
      b.onclick = () => { TC.ttAdminSession = b.dataset.ttAses; renderAdminTimetableTab(container); };
    });

    container.querySelectorAll('[data-tt-rollback]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Khôi phục phiên bản Thời khóa biểu này cho toàn bộ 1.045 học sinh?')) return;
        try {
          const r = await NP.rpc('rpc_admin_activate_timetable_version', { p_token: NP.state.session.token, p_version_id: b.dataset.ttRollback });
          NP.toast(r.message || 'Đã hoàn tác Thời khóa biểu!', 'success');
          renderAdminTimetableTab(container);
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });

    if (ver) {
      container.querySelectorAll('[data-tt-edit]').forEach((td) => {
        td.onclick = () => {
          const [dStr, pStr] = td.dataset.ttEdit.split('-');
          const day = parseInt(dStr, 10), per = parseInt(pStr, 10);
          const cur = cellMap.get(`${day}-${per}`) || { subject_name: '', teacher_name: '', room: '' };
          const dLbl = (DAYS_VN.find((x) => x.d === day) || {}).name || `Thứ ${day}`;
          NP.openModal({
            title: `Sửa tiết ${per} (${TC.ttAdminSession}) · ${dLbl} · Lớp ${TC.ttAdminCls}`,
            icon: 'edit', size: 'sm',
            bodyHtml: `
              <div class="form-group"><label class="form-label">Môn học (để trống để xóa tiết)</label><input id="ttc-sub" class="form-control" value="${NP.esc(cur.subject_name)}" placeholder="VD: Vật lí, Toán học, Chào cờ..." /></div>
              <div class="form-group"><label class="form-label">Giáo viên giảng dạy</label><input id="ttc-gv" class="form-control" value="${NP.esc(cur.teacher_name)}" placeholder="VD: Đặng Ngọc Phú" /></div>
              <div class="form-group"><label class="form-label">Phòng học (tùy chọn)</label><input id="ttc-rm" class="form-control" value="${NP.esc(cur.room)}" placeholder="VD: 12B1, P.Thí nghiệm" /></div>`,
            footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button type="button" class="btn btn-primary btn-sm" id="btn-ttc-save">${NP.icon('save', 'ico-sm')} Lưu tiết</button>`
          });
          document.getElementById('btn-ttc-save').onclick = async () => {
            try {
              await NP.rpc('rpc_admin_update_timetable_cell', {
                p_token: NP.state.session.token, p_version_id: ver.id,
                p_class_code: TC.ttAdminCls, p_session_part: TC.ttAdminSession,
                p_day_of_week: day, p_period_no: per,
                p_subject_name: document.getElementById('ttc-sub').value.trim(),
                p_teacher_name: document.getElementById('ttc-gv').value.trim(),
                p_room: document.getElementById('ttc-rm').value.trim()
              });
              NP.closeModal();
              NP.toast('Đã cập nhật tiết học!', 'success');
              renderAdminTimetableTab(container);
            } catch (err) { NP.toast(err.message, 'error'); }
          };
        };
      });
    }
  }

  function openTimetableImportModal(onDone) {
    let parsed = [], lastFile = null, lastRaw = '', srcLbl = 'Offline <0,5s';
    const todayIso = new Date().toISOString().slice(0, 10);
    NP.openModal({
      title: 'Nạp Thời khóa biểu 25 lớp Đa tầng',
      icon: 'calendar', size: 'lg',
      bodyHtml: `
        <div class="form-grid-2" style="margin-bottom:10px;">
          <div class="form-group" style="margin:0;"><label class="form-label">Tên phiên bản TKB *</label><input id="tti-title" class="form-control" value="Thời khóa biểu HKI (${NP.Ecosystem?.state?.settings?.school_year || '2026 - 2027'})" /></div>
          <div class="form-group" style="margin:0;"><label class="form-label">Ngày bắt đầu áp dụng</label><input id="tti-date" class="form-control" type="date" value="${todayIso}" /></div>
        </div>
        <div class="v65-dz" id="tt-dropzone" tabindex="0" role="button">
          <input id="tt-file-inp" type="file" accept=".xlsx,.xls,.docx,.pdf,.csv,image/*" style="display:none;" />
          <div class="v65-dz-ico">${NP.icon('upload', 'ico-lg')}</div>
          <div class="v65-dz-title">Kéo thả file Thời khóa biểu vào đây hoặc bấm để chọn</div>
          <div class="v65-dz-sub">Hỗ trợ Ma trận 25 lớp, Bảng phẳng &amp; Từng lớp: <strong>Excel</strong>, <strong>Word</strong>, <strong>PDF</strong> &amp; <strong>Ảnh chụp Zalo</strong> • Dán nhanh ảnh <strong>Ctrl+V / Cmd+V</strong></div>
          <div class="v65-dz-file" id="tt-dz-file" style="display:none;"></div>
        </div>
        <div id="tt-preview" style="margin-top:10px;"></div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button><button type="button" class="btn btn-primary btn-sm" id="btn-tt-publish" disabled>${NP.icon('check', 'ico-sm')} Phát hành cho 1.045 HS</button>`
    });

    const dz = document.getElementById('tt-dropzone'), inp = document.getElementById('tt-file-inp');
    const dzF = document.getElementById('tt-dz-file'), pv = document.getElementById('tt-preview'), pubBtn = document.getElementById('btn-tt-publish');

    const runAi = async () => {
      if (!lastFile) return;
      pubBtn.disabled = true;
      pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>AI (Gemini 3.5 Flash-Lite) đang đọc Thời khóa biểu từ <strong>${NP.esc(lastFile.name)}</strong> (~6–12 giây)...</div></div>`;
      try {
        parsed = await parseTimetableWithAI(lastFile, lastRaw);
        srcLbl = 'AI Vision (3.5 Flash-Lite)';
        renderPv();
      } catch (err) {
        pv.innerHTML = `<div class="info-banner danger"><div><strong>Lỗi đọc AI:</strong> ${NP.esc(err.message)}</div></div>`;
      }
    };

    const renderPv = () => {
      if (!parsed.length) {
        pubBtn.disabled = true;
        pv.innerHTML = `<div class="info-banner warm" style="align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <div>Chưa tách được tiết học nào bằng bộ đọc Offline (tệp có thể là ảnh chụp hoặc PDF scan).</div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-tt-ai-go">${NP.icon('play', 'ico-sm')} Đọc TKB bằng AI (Miễn phí)</button>
        </div>`;
        const b = document.getElementById('btn-tt-ai-go'); if (b) b.onclick = runAi;
        return;
      }
      const clsSet = [...new Set(parsed.map((x) => x.class_code))].sort();
      pv.innerHTML = `
        <div class="info-banner success" style="margin-bottom:8px; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;">
          <div>✓ Đã đọc <strong>${parsed.length} tiết học</strong> của <strong>${clsSet.length} lớp</strong> (${NP.esc(clsSet.slice(0, 8).join(', '))}${clsSet.length > 8 ? '...' : ''}) • ${NP.esc(srcLbl)}</div>
          <button type="button" class="btn btn-outline btn-sm" id="btn-tt-ai-re" style="font-size:11.5px; padding:4px 8px;">↻ Đọc lại bằng AI</button>
        </div>
        <div class="table-wrap" style="max-height:190px; overflow-y:auto; border:1px solid var(--border); border-radius:10px;">
          <table class="data-table">
            <thead><tr><th>Lớp</th><th>Buổi</th><th>Thứ</th><th>Tiết</th><th>Môn học</th><th>Giáo viên</th></tr></thead>
            <tbody>
              ${parsed.slice(0, 50).map((e) => `<tr><td class="code-mono"><strong>${NP.esc(e.class_code)}</strong></td><td>${NP.esc(e.session_part)}</td><td>Thứ ${e.day_of_week}</td><td>T${e.period_no}</td><td><strong>${NP.esc(e.subject_name)}</strong></td><td>${NP.esc(e.teacher_name || '—')}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>`;
      pubBtn.disabled = false;
      const bRe = document.getElementById('btn-tt-ai-re'); if (bRe) bRe.onclick = runAi;
    };

    const handleFile = async (f) => {
      if (!f) return;
      lastFile = f; lastRaw = ''; parsed = [];
      dz.classList.add('has-file');
      dzF.style.display = 'inline-flex';
      dzF.innerHTML = `<span class="badge badge-teal">TKB</span><strong>${NP.esc(f.name)}</strong><span class="v65-dz-chg">Đổi tệp</span>`;
      pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>Đang đọc Thời khóa biểu từ <strong>${NP.esc(f.name)}</strong>...</div></div>`;
      pubBtn.disabled = true;
      try {
        const res = await parseTimetableFromFile(f);
        lastRaw = res.rawText || '';
        if (res.isImage) return runAi();
        parsed = res.entries || [];
        srcLbl = 'Offline <0,5s';
        renderPv();
      } catch (err) {
        pv.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`;
      }
    };

    dz.onclick = () => inp.click();
    inp.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleFile(f); };
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); }));
    dz.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) handleFile(f); });

    const onPaste = (e) => {
      if (!document.getElementById('tt-dropzone')) { window.removeEventListener('paste', onPaste); return; }
      const items = e.clipboardData?.items || [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type?.startsWith('image/')) {
          const bl = items[i].getAsFile();
          if (bl) { e.preventDefault(); handleFile(new File([bl], `Anh_TKB_${Date.now()}.png`, { type: bl.type || 'image/png' })); break; }
        }
      }
    };
    window.addEventListener('paste', onPaste);

    pubBtn.onclick = async () => {
      if (!parsed.length) return;
      const title = (document.getElementById('tti-title')?.value || '').trim() || 'Thời khóa biểu toàn trường';
      const eff = document.getElementById('tti-date')?.value || todayIso;
      pubBtn.disabled = true; pubBtn.innerHTML = `<span class="spinner-sm"></span> Đang phát hành...`;
      try {
        const res = await NP.rpc('rpc_admin_save_timetable', {
          p_token: NP.state.session.token, p_title: title, p_effective_from: eff, p_entries: parsed
        }, 24000);
        window.removeEventListener('paste', onPaste);
        NP.closeModal();
        NP.toast(res.message || 'Đã phát hành Thời khóa biểu thành công!', 'success');
        if (typeof onDone === 'function') onDone();
      } catch (err) {
        NP.toast(err.message, 'error');
        pubBtn.disabled = false; pubBtn.textContent = 'Phát hành cho 1.045 HS';
      }
    };
  }

  // ===================================================================
  // 3. CỔNG HỌC SINH: THỜI KHÓA BIỂU OFFLINE 100% + WIDGET "HÔM NAY"
  // ===================================================================
  function buildTodayMiniStripHtml() {
    if (NP.Ecosystem?.getFlag && !NP.Ecosystem.getFlag('timetable', true)) return '';
    const d = TC.ttData;
    if (!d || !Array.isArray(d.entries) || !d.entries.length) return '';
    const wk = getSmartWeekContext();
    const targetDay = wk.focusDow;
    const dayObj = DAYS_VN.find((x) => x.d === targetDay) || { name: `Thứ ${targetDay}` };
    const list = d.entries.filter((e) => Number(e.day_of_week) === targetDay).sort((a, b) => (a.session_part.localeCompare(b.session_part) || a.period_no - b.period_no));
    if (!list.length) return '';
    const isTmr = wk.focusMode !== 'today';
    return `
      <div class="v69-today-strip ${isTmr ? 'v71-tmr-glow' : ''}" id="v69-home-today-strip" role="button" tabindex="0" title="Bấm để xem Thời khóa biểu cả tuần">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px; flex-wrap:wrap;">
          <div style="display:inline-flex; align-items:center; gap:6px; font-size:12px; font-weight:900; color:${isTmr ? '#B45309' : 'var(--primary-hover)'};">
            ${NP.icon('calendar', 'ico-sm')}
            <span>${isTmr ? `Soạn cặp cho ${wk.focusMode === 'next_monday' ? 'Thứ Hai' : 'Ngày mai'} · ${dayObj.name} (${wk.dateByDow[targetDay]})` : `Lịch học hôm nay · ${dayObj.name} (${wk.dateByDow[targetDay]})`}</span>
          </div>
          <span style="font-size:11px; font-weight:800; color:var(--primary);">Cả tuần ›</span>
        </div>
        <div class="v69-today-pills">
          ${list.map((e) => {
            const cls = d.class_code || NP.state?.session?.user?.class_code || '';
            const ov = NP.TimetableSub?.getActiveOverrideForClassSlot?.(wk.isoByDow[targetDay], cls, e.session_part, e.period_no);
            if (ov) {
              return `<span class="v69-today-pill v77-pill-ov" title="Đổi tiết/Dạy thay: ${NP.esc(ov.new_subject)} (${NP.esc(ov.new_teacher)})"><strong>${e.session_part === 'Chiều' ? 'C' : 'T'}${e.period_no}</strong> ${NP.esc(ov.new_subject)} <em>(Đổi)</em></span>`;
            }
            return `<span class="v69-today-pill" style="border-left:3px solid ${getSubjColor(e.subject_name)};"><strong>${e.session_part === 'Chiều' ? 'C' : 'T'}${e.period_no}</strong> ${NP.esc(e.subject_name)}</span>`;
          }).join('')}
        </div>
      </div>`;
  }

  async function renderStudentTimetable(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang mở Thời khóa biểu của lớp em...</p></div></div>`;
    const [data] = await Promise.all([
      loadTimetable(null, navigator.onLine !== false),
      NP.TimetableSub?.loadFullTimetable ? NP.TimetableSub.loadFullTimetable(false).catch(() => null) : Promise.resolve()
    ]);
    const ver = data?.version || null;
    const entries = data?.entries || [];
    const cls = data?.class_code || NP.state?.session?.user?.class_code || '';
    const wk = getSmartWeekContext();
    if (!TC.ttStuDay) TC.ttStuDay = wk.focusDow;

    if (!ver || !entries.length) {
      container.innerHTML = `
        <div class="card"><div class="empty-state" style="padding:30px 14px;">
          <div class="empty-ico">${NP.icon('calendar', 'ico-lg')}</div>
          <h3>Chưa có Thời khóa biểu cho lớp ${NP.esc(cls)}</h3>
          <p style="font-size:13px; max-width:400px; margin:6px auto;">Khi nhà trường phát hành Thời khóa biểu mới, lịch học Sáng / Chiều của lớp em sẽ tự động đồng bộ và lưu xem <strong>Offline 100%</strong> tại đây.</p>
        </div></div>`;
      return;
    }

    const hasAfternoon = entries.some((e) => e.session_part === 'Chiều');
    const dayEntries = entries.filter((e) => Number(e.day_of_week) === TC.ttStuDay);
    const morning = dayEntries.filter((e) => e.session_part === 'Sáng').sort((a, b) => a.period_no - b.period_no);
    const afternoon = dayEntries.filter((e) => e.session_part === 'Chiều').sort((a, b) => a.period_no - b.period_no);

    const sesEntries = entries.filter((e) => e.session_part === TC.ttStuSession);
    const cellMap = new Map();
    sesEntries.forEach((e) => cellMap.set(`${e.day_of_week}-${e.period_no}`, e));
    const isFocusTmr = (wk.focusMode !== 'today') && (TC.ttStuDay === wk.focusDow);

    container.innerHTML = `
      <div class="v67-sw-head" style="margin-bottom:10px;">
        <div style="min-width:0;">
          <div class="v67-sw-title" style="font-size:15.5px;">Thời khóa biểu lớp ${NP.esc(cls)}</div>
          <div class="v67-sw-sub">${NP.esc(ver.title)} · <strong style="color:#059669;">Đã lưu xem Offline</strong>${wk.focusMode !== 'today' ? ` · <strong style="color:#D97706;">Đang chiếu sáng ngày mai để soạn bài!</strong>` : ''}</div>
        </div>
        <div style="display:flex; gap:6px; align-items:center;">
          <button type="button" class="btn btn-soft btn-sm" id="btn-stu-all-tt" style="white-space:nowrap;">TKB 25 Lớp &amp; 54 GV ›</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-stu-tt-ref">${NP.icon('refresh', 'ico-sm')}</button>
        </div>
      </div>
      ${NP.TimetableSub?.buildUpcomingAlertsBannerHtml ? NP.TimetableSub.buildUpcomingAlertsBannerHtml() : ''}

      <!-- Chọn nhanh Thứ trong tuần kèm Ngày Dương lịch thực tế + Hiệu ứng sáng Ngày mai buổi tối -->
      <div class="v69-day-bar">
        ${DAYS_VN.map((x) => {
          const isTmrBtn = wk.focusMode !== 'today' && x.d === wk.focusDow;
          const isTodBtn = wk.todayDow === x.d;
          return `
            <button type="button" class="v69-day-btn ${TC.ttStuDay === x.d ? 'active' : ''} ${isTmrBtn ? 'v71-day-tmr' : (isTodBtn ? 'is-today' : '')}" data-stu-day="${x.d}">
              <span>${x.short}</span>
              <small style="font-size:9.5px; opacity:0.85; font-weight:700;">${wk.dateByDow[x.d]}</small>
            </button>`;
        }).join('')}
      </div>

      <div class="card ${isFocusTmr ? 'v71-tmr-glow' : ''}" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>${(DAYS_VN.find((x) => x.d === TC.ttStuDay) || {}).name || ''} · ${wk.dateByDow[TC.ttStuDay]}</strong>
          <div style="display:flex; gap:5px; align-items:center;">
            ${isFocusTmr ? `<span class="badge badge-warm">✦ ${wk.focusBadge}</span>` : (TC.ttStuDay === wk.todayDow ? `<span class="badge badge-success">HÔM NAY</span>` : '')}
            <span class="badge badge-teal">${dayEntries.length} tiết</span>
          </div>
        </div>
        <div class="card-body" style="padding:10px 12px;">
          ${!dayEntries.length ? `<div style="text-align:center; padding:16px; font-size:13px; color:var(--text-muted);">Không có tiết học trong ngày này.</div>` : `
            ${morning.length ? `
              <div class="v69-ses-lbl">Buổi Sáng</div>
              <div class="v69-per-list">
                ${morning.map((e) => {
                  const ov = NP.TimetableSub?.getActiveOverrideForClassSlot?.(wk.isoByDow[TC.ttStuDay], cls, 'Sáng', e.period_no);
                  if (ov) {
                    return `<div class="v69-per-row v77-per-ov">
                      <span class="v69-per-num" style="background:#EA580C; color:#FFF;">Tiết ${e.period_no}</span>
                      <div style="flex:1; min-width:0;">
                        <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;"><strong style="font-size:14px; color:#9A3412;">${NP.esc(ov.new_subject)}</strong><span class="v77-ov-tag">${NP.TimetableSub.ovTypeLabel(ov.override_type)}</span></div>
                        <div style="font-size:11.8px; color:#B45309;">GV: <strong>${NP.esc(ov.new_teacher)}</strong>${ov.original_subject ? ` · <span style="text-decoration:line-through; opacity:0.75;">Gốc: ${NP.esc(ov.original_subject)}</span>` : ''}</div>
                      </div>
                    </div>`;
                  }
                  return `<div class="v69-per-row" style="border-left-color:${getSubjColor(e.subject_name)};">
                    <span class="v69-per-num">Tiết ${e.period_no}</span>
                    <div style="flex:1; min-width:0;">
                      <div style="font-size:14px; font-weight:900; color:var(--text-main);">${NP.esc(e.subject_name)}</div>
                      ${(e.teacher_name || e.room) ? `<div style="font-size:11.8px; color:var(--text-sub);">${e.teacher_name ? `GV: <strong>${NP.esc(e.teacher_name)}</strong>` : ''}${e.room ? ` · Phòng ${NP.esc(e.room)}` : ''}</div>` : ''}
                    </div>
                  </div>`;
                }).join('')}
              </div>` : ''}
            ${afternoon.length ? `
              <div class="v69-ses-lbl" style="margin-top:10px; color:#B45309;">Buổi Chiều</div>
              <div class="v69-per-list">
                ${afternoon.map((e) => `
                  <div class="v69-per-row is-pm" style="border-left-color:${getSubjColor(e.subject_name)};">
                    <span class="v69-per-num">Tiết ${e.period_no}</span>
                    <div style="flex:1; min-width:0;">
                      <div style="font-size:14px; font-weight:900; color:var(--text-main);">${NP.esc(e.subject_name)}</div>
                      ${(e.teacher_name || e.room) ? `<div style="font-size:11.8px; color:var(--text-sub);">${e.teacher_name ? `GV: <strong>${NP.esc(e.teacher_name)}</strong>` : ''}${e.room ? ` · Phòng ${NP.esc(e.room)}` : ''}</div>` : ''}
                    </div>
                  </div>`).join('')}
              </div>` : ''}
          `}
        </div>
      </div>

      <div class="card">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Bảng Thời khóa biểu Cả tuần (Chuẩn mã màu môn học)</strong>
          ${hasAfternoon ? `
            <div class="v67-layout-toggle">
              <button type="button" class="v67-lt-btn ${TC.ttStuSession === 'Sáng' ? 'active' : ''}" data-stu-tses="Sáng">Buổi Sáng</button>
              <button type="button" class="v67-lt-btn ${TC.ttStuSession === 'Chiều' ? 'active' : ''}" data-stu-tses="Chiều">Buổi Chiều</button>
            </div>` : ''}
        </div>
        <div class="card-body" style="padding:8px;">
          <div class="table-wrap">
            <table class="data-table v69-tt-tbl">
              <thead><tr>
                <th class="v71-sticky-col" style="width:46px; text-align:center;">Tiết</th>
                ${DAYS_VN.map((x) => {
                  const isTmrCol = wk.focusMode !== 'today' && x.d === wk.focusDow;
                  const isTodCol = wk.todayDow === x.d;
                  return `<th class="${isTmrCol ? 'v71-th-tmr' : (isTodCol ? 'v71-th-today' : '')}" style="text-align:center;">
                    <div>${x.short} · ${wk.dateByDow[x.d]}</div>
                    ${isTmrCol ? '<div style="font-size:9px; color:#B45309;">✦ NGÀY MAI</div>' : (isTodCol ? '<div style="font-size:9px; color:var(--primary-hover);">HÔM NAY</div>' : '')}
                  </th>`;
                }).join('')}
              </tr></thead>
              <tbody>
                ${[1, 2, 3, 4, 5].map((per) => `
                  <tr>
                    <td class="v71-sticky-col" style="text-align:center; font-weight:900; color:var(--primary-hover);">T${per}</td>
                    ${DAYS_VN.map((x) => {
                      const c = cellMap.get(`${x.d}-${per}`);
                      const isTmrCol = wk.focusMode !== 'today' && x.d === wk.focusDow;
                      const isTodCol = wk.todayDow === x.d;
                      const ov = NP.TimetableSub?.getActiveOverrideForClassSlot?.(wk.isoByDow[x.d], cls, TC.ttStuSession, per);
                      if (ov) {
                        return `<td class="v69-tt-cell v77-ov-cell">
                          <div class="v77-ov-chip">
                            <span class="v77-ov-tag">${NP.TimetableSub.ovTypeLabel(ov.override_type)}</span>
                            <div class="v69-tt-sub" style="color:#9A3412;">${NP.esc(ov.new_subject)}</div>
                            <div class="v69-tt-gv" style="color:#B45309; font-weight:800;">${NP.esc(ov.new_teacher)}</div>
                          </div>
                        </td>`;
                      }
                      return `<td class="v69-tt-cell ${isTmrCol ? 'v71-col-tmr' : (isTodCol ? 'is-today-col' : '')}">
                        ${c ? `<div class="v71-tt-chip" style="border-top:2.5px solid ${getSubjColor(c.subject_name)};">
                          <div class="v69-tt-sub">${NP.esc(c.subject_name)}</div>
                          ${c.teacher_name ? `<div class="v69-tt-gv">${NP.esc(c.teacher_name)}</div>` : ''}
                        </div>` : '<span style="color:var(--border-strong);">—</span>'}
                      </td>`;
                    }).join('')}
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;

    document.getElementById('btn-stu-tt-ref').onclick = async () => { await Promise.all([loadTimetable(null, true), NP.TimetableSub?.loadFullTimetable?.(true)]); renderStudentTimetable(container); };
    const bAllTt = document.getElementById('btn-stu-all-tt');
    if (bAllTt) bAllTt.onclick = () => { NP.state.studentPortalTab = 'stu_school_tt'; NP.renderStudentShell?.(); };
    container.querySelectorAll('[data-stu-day]').forEach((b) => {
      b.onclick = () => { TC.ttStuDay = Number(b.dataset.stuDay); renderStudentTimetable(container); };
    });
    container.querySelectorAll('[data-stu-tses]').forEach((b) => {
      b.onclick = () => { TC.ttStuSession = b.dataset.stuTses; renderStudentTimetable(container); };
    });
  }

  // ===================================================================
  // 4. ADMIN TAB: CẦU NỐI 2 CHIỀU HỆ THỐNG THI ĐUA CHI ĐOÀN
  // ===================================================================
  function parseDoanExcelFallback(wb) {
    const standings = [], logs = [], appealsStatus = [];
    // 1. Đọc BANG_XEP_HANG
    const shRank = wb.Sheets['BANG_XEP_HANG'] || wb.Sheets[wb.SheetNames.find((n) => /bang.*xep.*hang/i.test(n))];
    if (shRank) {
      const vals = window.XLSX.utils.sheet_to_json(shRank, { header: 1, raw: false, defval: '' });
      let hdr = -1, cCls = -1, cGv = -1, cSi = -1, cHk1A = -1, cHk1R = -1, cHk1X = -1, cYrA = -1, cYrR = -1, cYrX = -1;
      for (let r = 0; r < Math.min(12, vals.length); r++) {
        const rw = vals[r];
        for (let c = 0; c < rw.length; c++) {
          const n = normVi(rw[c]);
          if ((n === 'lop' || n === 'chi doan') && cCls < 0) cCls = c;
          else if (n.includes('giao vien chu nhiem') && cGv < 0) cGv = c;
          else if (n === 'si so' && cSi < 0) cSi = c;
          else if (n.includes('diem tb hk1') || n.includes('diem hk1')) cHk1A = c;
          else if (n.includes('hang hk1')) cHk1R = c;
          else if (n.includes('xep loai') && n.includes('hk1')) cHk1X = c;
          else if (n.includes('diem tb ca nam') || n.includes('tong diem ca nam')) cYrA = c;
          else if (n.includes('hang ca nam')) cYrR = c;
          else if (n.includes('xep loai') && n.includes('ca nam')) cYrX = c;
        }
        if (cCls >= 0) { hdr = r; break; }
      }
      if (hdr >= 0) {
        for (let r = hdr + 1; r < vals.length; r++) {
          const rw = vals[r];
          const cls = cleanClassCode(rw[cCls]);
          if (!cls) continue;
          standings.push({
            class_code: cls, homeroom_teacher: cGv >= 0 ? rw[cGv] : '', student_count: cSi >= 0 ? rw[cSi] : 0,
            current_score: cYrA >= 0 ? rw[cYrA] : (cHk1A >= 0 ? rw[cHk1A] : 200),
            hk1_avg: cHk1A >= 0 ? rw[cHk1A] : '', hk1_rank: cHk1R >= 0 ? rw[cHk1R] : '', hk1_rating: cHk1X >= 0 ? rw[cHk1X] : '',
            year_avg: cYrA >= 0 ? rw[cYrA] : '', year_rank: cYrR >= 0 ? rw[cYrR] : '', year_rating: cYrX >= 0 ? rw[cYrX] : ''
          });
        }
      }
    }
    // 2. Đọc CHI_TIET_DIEM
    const shLog = wb.Sheets['CHI_TIET_DIEM'] || wb.Sheets[wb.SheetNames.find((n) => /chi.*tiet.*diem/i.test(n))];
    if (shLog) {
      const vals = window.XLSX.utils.sheet_to_json(shLog, { header: 1, raw: false, defval: '' });
      let hdr = -1, cD = -1, cW = -1, cC = -1, cV = -1, cN = -1, cM = -1, cT = -1, cK = -1, cP = -1, cR = -1;
      for (let r = 0; r < Math.min(10, vals.length); r++) {
        const rw = vals[r];
        for (let c = 0; c < rw.length; c++) {
          const n = normVi(rw[c]);
          if (n.includes('ngay') && cD < 0) cD = c;
          else if (n === 'tuan' && cW < 0) cW = c;
          else if ((n === 'chi doan' || n === 'lop') && cC < 0) cC = c;
          else if (n.includes('ma hs') || n.includes('ma hoc sinh') || n.includes('vnedu')) cV = c;
          else if (n.includes('ho ten') || n.includes('ho va ten')) cN = c;
          else if (n.includes('ma noi dung') || n === 'ky hieu') cM = c;
          else if (n.includes('noi dung chi tiet') || n.includes('hinh thuc')) cT = c;
          else if (n.includes('phan loai')) cK = c;
          else if (n.includes('thanh tien') || n === 'tong diem') cP = c;
          else if (n.includes('nguoi ghi nhan')) cR = c;
        }
        if (cC >= 0 && cT >= 0) { hdr = r; break; }
      }
      if (hdr >= 0) {
        for (let r = hdr + 1; r < vals.length; r++) {
          const rw = vals[r];
          const vn = cV >= 0 ? String(rw[cV] || '').replace(/\D/g, '') : '';
          if (vn.length < 6) continue;
          const pts = cP >= 0 ? Number(String(rw[cP] || '0').replace(',', '.')) || 0 : 0;
          const kNorm = cK >= 0 ? normVi(rw[cK]) : '';
          const cat = kNorm.includes('go') ? 'recover' : (kNorm.includes('cong') || pts > 0 ? 'plus' : (kNorm.includes('tru') || pts < 0 ? 'minus' : 'info'));
          logs.push({
            student_vnedu: vn, student_name: cN >= 0 ? rw[cN] : '', class_code: cleanClassCode(rw[cC]),
            week_label: cW >= 0 ? rw[cW] : '', log_date: cD >= 0 ? rw[cD] : '', rule_code: cM >= 0 ? rw[cM] : '',
            description: rw[cT], category: cat, points: pts, recorder: cR >= 0 ? rw[cR] : ''
          });
        }
      }
    }
    return { standings, logs, appealsStatus };
  }

  async function renderAdminConductTab(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Trung tâm Cầu nối Thi đua Đoàn trường...</p></div></div>`;
    let data = null;
    try {
      data = await NP.rpc('rpc_admin_get_conduct_console', { p_token: NP.state.session.token }, 12000);
      TC.conductAdminData = data;
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt bảng Thi đua Đoàn trường trên Supabase') : { kind: 'other', title: 'Chưa tải được dữ liệu Thi đua Đoàn trường', detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:26px 14px;">
        <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
        <h3>${NP.esc(ce.title)}</h3>
        <p style="max-width:460px; margin:6px auto 12px;">${NP.esc(ce.detail)}</p>
        ${ce.kind === 'session'
          ? `<button type="button" class="btn btn-primary btn-sm" id="btn-cd-err-relogin">${NP.icon('play', 'ico-sm')} Đăng nhập lại ngay</button>`
          : `<button type="button" class="btn btn-soft btn-sm" id="btn-cd-err-retry">${NP.icon('refresh', 'ico-sm')} Thử lại</button>`}
      </div></div>`;
      const b1 = document.getElementById('btn-cd-err-retry'); if (b1) b1.onclick = () => renderAdminConductTab(container);
      const b2 = document.getElementById('btn-cd-err-relogin'); if (b2) b2.onclick = () => NP.logout?.();
      return;
    }

    const standings = data.standings || [];
    const appeals = data.appeals || [];
    const pendApp = appeals.filter((a) => a.status === 'pending').length;
    const unsyncedApp = appeals.filter((a) => !a.synced_to_doan).length;
    const subTab = TC.conductAdmSubTab || 'sync';

    container.innerHTML = `
      <div class="v66-kpi-row" style="margin-bottom:10px;">
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('award', 'ico-sm')}</span><strong class="v66-kpi-num">${standings.length}</strong></div>
          <div class="v66-kpi-lbl">Chi đoàn đồng bộ</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('fileText', 'ico-sm')}</span><strong class="v66-kpi-num">${(data.total_logs || 0).toLocaleString('vi-VN')}</strong></div>
          <div class="v66-kpi-lbl">Lượt điểm cá nhân</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('flag', 'ico-sm')}</span><strong class="v66-kpi-num">${pendApp}</strong></div>
          <div class="v66-kpi-lbl">Khiếu nại chờ duyệt</div>
        </div>
      </div>

      <div class="v67-sw-tabs" style="margin-bottom:10px;">
        <button type="button" class="v67-sw-tab ${subTab === 'sync' ? 'active' : ''}" data-cadm-tab="sync">Cầu nối &amp; Đồng bộ</button>
        <button type="button" class="v67-sw-tab ${subTab === 'standings' ? 'active' : ''}" data-cadm-tab="standings">25 Chi đoàn (${standings.length})</button>
        <button type="button" class="v67-sw-tab ${subTab === 'appeals' ? 'active' : ''}" data-cadm-tab="appeals">Khiếu nại (${pendApp})</button>
      </div>

      <div id="v69-cadm-body"></div>`;

    container.querySelectorAll('[data-cadm-tab]').forEach((b) => {
      b.onclick = () => { TC.conductAdmSubTab = b.dataset.cadmTab; renderAdminConductTab(container); };
    });

    const body = document.getElementById('v69-cadm-body');
    if (subTab === 'sync') {
      body.innerHTML = `
        <div class="card" style="margin-bottom:12px;">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <div>
              <strong>Cầu nối 2 chiều Apps Script Đoàn trường ↔ NGỌC PHÚ PHYSICS</strong>
              <div style="font-size:11.5px; color:var(--text-sub);">Lần đồng bộ gần nhất: <strong>${data.last_sync_at ? NP.fmtDateTime(data.last_sync_at) : 'Chưa đồng bộ'}</strong></div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-doan-sync-now" ${data.has_bridge ? '' : 'disabled'}>${NP.icon('refresh', 'ico-sm')} Đồng bộ 2 chiều ngay${unsyncedApp ? ` (+đẩy ${unsyncedApp} KN)` : ''}</button>
          </div>
          <div class="card-body">
            <div class="form-group">
              <label class="form-label">Link Web App Cầu nối Đoàn trường (<code>V69_DoanTruong_Bridge_AppsScript.gs</code>)</label>
              <input id="doan-br-url" class="form-control" value="${NP.esc(data.bridge_url || '')}" placeholder="https://script.google.com/macros/s/.../exec" />
            </div>
            <div class="form-group">
              <label class="form-label">Khóa bí mật Cầu nối (<code>DOAN_BRIDGE_SECRET</code>)</label>
              <input id="doan-br-sec" class="form-control code-mono" type="password" value="${NP.esc(data.bridge_secret || '')}" placeholder="Nhập đúng chuỗi DOAN_BRIDGE_SECRET đã cài ở Apps Script Đoàn trường" />
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
              <button type="button" class="btn btn-soft btn-sm" id="btn-doan-save-cfg">${NP.icon('save', 'ico-sm')} Lưu cấu hình Cầu nối</button>
              <label class="btn btn-outline btn-sm" style="cursor:pointer; margin:0;">
                ${NP.icon('upload', 'ico-sm')} Hoặc nạp file Excel Thi đua Đoàn (.xlsx)
                <input id="doan-xls-fallback" type="file" accept=".xlsx,.xls" style="display:none;" />
              </label>
            </div>
          </div>
        </div>`;

      document.getElementById('btn-doan-save-cfg').onclick = async () => {
        try {
          const r = await NP.rpc('rpc_admin_save_doan_bridge', {
            p_token: NP.state.session.token,
            p_bridge_url: document.getElementById('doan-br-url').value.trim(),
            p_bridge_secret: document.getElementById('doan-br-sec').value.trim()
          });
          NP.toast(r.message || 'Đã lưu cấu hình Cầu nối!', 'success');
          renderAdminConductTab(container);
        } catch (err) { NP.toast(err.message, 'error'); }
      };

      document.getElementById('btn-doan-sync-now').onclick = async () => {
        const btn = document.getElementById('btn-doan-sync-now');
        btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang đồng bộ 2 chiều...`;
        try {
          // 1. Đẩy các đơn khiếu nại chưa sang sheet KHIEU_NAI của Đoàn trường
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
            const pJson = await pResp.json().catch(() => null);
            if (pJson && pJson.ok) {
              await NP.rpc('rpc_student_mark_appeal_synced', { p_token: NP.state.session.token, p_appeal_id: ap.id });
              pushed++;
            }
          }
          // 2. Kéo bảng xếp hạng + nhật ký điểm + trạng thái duyệt khiếu nại từ Đoàn trường về Supabase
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
            p_mode: 'merge'
          }, 24000);
          NP.toast(`${syncRes.message}${pushed ? ` • Đã chuyển ${pushed} đơn khiếu nại sang Đoàn trường!` : ''}`, 'success');
          renderAdminConductTab(container);
        } catch (err) {
          NP.toast(err.message || 'Lỗi đồng bộ Cầu nối Đoàn trường.', 'error');
          btn.disabled = false; btn.textContent = 'Đồng bộ 2 chiều ngay';
        }
      };

      document.getElementById('doan-xls-fallback').onchange = async (e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f || typeof window.XLSX === 'undefined') return;
        try {
          NP.toast('Đang đọc file Excel Thi đua Đoàn trường...', 'info');
          const wb = window.XLSX.read(await f.arrayBuffer(), { type: 'array' });
          const parsed = parseDoanExcelFallback(wb);
          if (!parsed.standings.length && !parsed.logs.length) throw new Error('Không tìm thấy sheet BANG_XEP_HANG hoặc CHI_TIET_DIEM hợp lệ.');
          const r = await NP.rpc('rpc_admin_sync_conduct_data', {
            p_token: NP.state.session.token,
            p_standings: parsed.standings, p_logs: parsed.logs, p_appeals_status: [], p_mode: 'merge'
          }, 24000);
          NP.toast(r.message || 'Đã nạp dữ liệu Thi đua từ Excel!', 'success');
          renderAdminConductTab(container);
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    } else if (subTab === 'standings') {
      body.innerHTML = !standings.length
        ? `<div class="card"><div class="empty-state" style="padding:24px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có dữ liệu 25 Chi đoàn. Bấm <strong>Đồng bộ 2 chiều</strong> hoặc nạp file Excel Đoàn trường.</p></div></div>`
        : `<div class="card"><div class="table-wrap"><table class="data-table">
            <thead><tr><th>Chi đoàn</th><th>GVCN</th><th style="text-align:center;">Điểm TB HK1</th><th style="text-align:center;">Hạng HK1</th><th>Xếp loại</th></tr></thead>
            <tbody>
              ${standings.map((s) => `<tr>
                <td><strong class="code-mono">${NP.esc(s.class_code)}</strong></td>
                <td>${NP.esc(s.homeroom_teacher || '—')}</td>
                <td style="text-align:center; font-weight:800; color:var(--primary-hover);">${s.hk1_avg != null ? s.hk1_avg : (s.current_score || '—')}</td>
                <td style="text-align:center;"><strong>${NP.esc(s.hk1_rank || s.year_rank || '—')}</strong></td>
                <td><span class="badge badge-teal" style="font-size:10.5px;">${NP.esc(s.hk1_rating || s.year_rating || 'Đạt chuẩn')}</span></td>
              </tr>`).join('')}
            </tbody>
          </table></div></div>`;
    } else {
      body.innerHTML = !appeals.length
        ? `<div class="card"><div class="empty-state" style="padding:24px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có đơn khiếu nại điểm thi đua nào từ học sinh.</p></div></div>`
        : `<div style="display:flex; flex-direction:column; gap:10px;">
            ${appeals.map((a, idx) => `
              <div class="card"><div class="card-body" style="padding:12px 14px;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:5px;">
                  <div>
                    <span class="badge badge-teal code-mono">${NP.esc(a.appeal_code)}</span>
                    <strong style="margin-left:4px;">${NP.esc(a.student_name)}</strong> (${NP.esc(a.class_code)} · <span class="code-mono">${NP.esc(a.student_vnedu)}</span>)
                  </div>
                  <div style="display:flex; gap:5px; align-items:center;">
                    <span class="badge ${a.synced_to_doan ? 'badge-success' : 'badge-gray'}" style="font-size:10px;">${a.synced_to_doan ? '✓ Đã sang Đoàn' : 'Chưa sang Sheet'}</span>
                    <span class="badge ${a.status === 'approved' ? 'badge-success' : (a.status === 'rejected' ? 'badge-danger' : 'badge-warm')}">
                      ${a.status === 'approved' ? 'Đã duyệt' : (a.status === 'rejected' ? 'Từ chối' : 'Chờ duyệt')}
                    </span>
                  </div>
                </div>
                <div style="font-size:12px; color:var(--text-sub); margin-bottom:5px;">Lỗi ghi nhận: <strong>${NP.esc(a.log_summary)}</strong>${a.week_label ? ` · ${NP.esc(a.week_label)}` : ''}${a.log_date ? ` (${NP.esc(a.log_date)})` : ''}</div>
                <div class="v68-fb-q" style="margin-bottom:6px;">“${NP.esc(a.reason)}”</div>
                ${a.admin_reply ? `<div class="v68-fb-a" style="margin-bottom:6px;"><strong>Phản hồi Ban Thi đua:</strong> ${NP.esc(a.admin_reply)}</div>` : ''}
                ${data.is_admin ? `<button type="button" class="btn btn-primary btn-sm" data-adm-ap-reply="${idx}">${NP.icon('edit', 'ico-sm')} Duyệt / Phản hồi</button>` : ''}
              </div></div>`).join('')}
          </div>`;

      body.querySelectorAll('[data-adm-ap-reply]').forEach((b) => {
        b.onclick = () => {
          const ap = appeals[Number(b.dataset.admApReply)];
          NP.openModal({
            title: `Xử lý khiếu nại ${ap.appeal_code}`, icon: 'flag',
            bodyHtml: `
              <div class="v68-fb-q" style="margin-bottom:10px;"><strong>${NP.esc(ap.student_name)} (${NP.esc(ap.class_code)}):</strong><br/>“${NP.esc(ap.reason)}”</div>
              <div class="form-group"><label class="form-label">Quyết định của Ban Thi đua</label>
                <select id="ap-rep-st" class="form-control">
                  <option value="approved" ${ap.status === 'approved' ? 'selected' : ''}>Chấp nhận — Miễn trừ / Gỡ điểm</option>
                  <option value="rejected" ${ap.status === 'rejected' ? 'selected' : ''}>Từ chối khiếu nại</option>
                  <option value="pending" ${ap.status === 'pending' ? 'selected' : ''}>Đang xác minh thêm</option>
                </select>
              </div>
              <div class="form-group"><label class="form-label">Phản hồi gửi học sinh</label><textarea id="ap-rep-txt" class="form-control" rows="3" placeholder="VD: Đoàn trường đã đối chiếu giấy xác nhận GVCN và hoàn trả điểm cho lớp...">${NP.esc(ap.admin_reply || '')}</textarea></div>`,
            footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button><button type="button" class="btn btn-primary btn-sm" id="btn-ap-rep-save">Lưu kết quả</button>`
          });
          document.getElementById('btn-ap-rep-save').onclick = async () => {
            try {
              await NP.rpc('rpc_admin_reply_conduct_appeal', {
                p_token: NP.state.session.token, p_appeal_id: ap.id,
                p_status: document.getElementById('ap-rep-st').value,
                p_reply: document.getElementById('ap-rep-txt').value.trim()
              });
              NP.closeModal();
              NP.toast('Đã cập nhật trạng thái khiếu nại!', 'success');
              renderAdminConductTab(container);
            } catch (err) { NP.toast(err.message, 'error'); }
          };
        };
      });
    }
  }

  // ===================================================================
  // 5. CỔNG HỌC SINH: THI ĐUA CHI ĐOÀN & GỬI KHIẾU NẠI TRỰC TIẾP
  // ===================================================================
  function openStudentAppealModal(prefill = {}, onDone = null) {
    const u = NP.state?.session?.user || {};
    NP.openModal({
      title: 'Gửi Khiếu nại Điểm Thi đua tới Đoàn trường',
      icon: 'flag',
      bodyHtml: `
        <div class="info-banner teal" style="margin-bottom:10px; font-size:12.2px;">
          ${NP.icon('shield', 'ico-sm')}
          <div>Định danh tự động (không thể giả mạo): <strong>${NP.esc(u.full_name)}</strong> · Lớp <strong>${NP.esc(u.class_code)}</strong> · Mã HS <span class="code-mono">${NP.esc(u.vnedu_code)}</span></div>
        </div>
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Tuần thi đua</label><input id="sap-week" class="form-control" value="${NP.esc(prefill.week_label || '')}" placeholder="VD: Tuần 14" /></div>
          <div class="form-group"><label class="form-label">Ngày bị ghi nhận</label><input id="sap-date" class="form-control" value="${NP.esc(prefill.log_date || '')}" placeholder="VD: 25/12/2026" /></div>
        </div>
        <div class="form-group">
          <label class="form-label">Nội dung lỗi / điểm bị ghi nhận *</label>
          <input id="sap-sum" class="form-control" value="${NP.esc(prefill.log_summary || '')}" ${prefill.lockSummary ? 'readonly' : ''} placeholder="VD: Đi học trễ sau trống lệnh (-2đ)" />
        </div>
        <div class="form-group">
          <label class="form-label">Lý do khiếu nại &amp; minh chứng cụ thể *</label>
          <textarea id="sap-reason" class="form-control" rows="4" maxlength="600" placeholder="VD: Sáng hôm đó em có xin phép GVCN vì bị sốt và đã nộp đơn có chữ ký phụ huynh cho lớp trưởng..."></textarea>
        </div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button type="button" class="btn btn-primary btn-sm" id="btn-sap-send">${NP.icon('check', 'ico-sm')} Gửi đơn sang Đoàn trường</button>`
    });

    document.getElementById('btn-sap-send').onclick = async () => {
      const summary = (document.getElementById('sap-sum')?.value || '').trim();
      const reason = (document.getElementById('sap-reason')?.value || '').trim();
      const week = (document.getElementById('sap-week')?.value || '').trim();
      const logDate = (document.getElementById('sap-date')?.value || '').trim();
      if (!summary) return NP.toast('Em hãy ghi rõ nội dung lỗi bị ghi nhận.', 'warn');
      if (reason.length < 8) return NP.toast('Em hãy trình bày rõ lý do khiếu nại (tối thiểu 8 ký tự).', 'warn');

      const btn = document.getElementById('btn-sap-send');
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang gửi...`;
      try {
        const res = await NP.rpc('rpc_student_submit_conduct_appeal', {
          p_token: NP.state.session.token,
          p_payload: { week_label: week, log_date: logDate, log_summary: summary, reason }
        });

        // Đẩy thẳng sang sheet KHIEU_NAI của Đoàn trường bằng vé ký số HMAC (nếu Admin đã nối Bridge)
        let pushedNow = false;
        if (res.push_url && res.push_sig) {
          try {
            const pResp = await fetch(res.push_url, {
              method: 'POST', mode: 'cors', redirect: 'follow',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                action: 'push_conduct_appeal',
                appealCode: res.appeal_code,
                studentVnedu: res.student_vnedu,
                studentName: res.student_name,
                classCode: res.class_code,
                weekLabel: week, logSummary: summary, logDate, reason,
                exp: res.push_exp, sig: res.push_sig
              })
            });
            const pj = await pResp.json().catch(() => null);
            if (pj && pj.ok) {
              await NP.rpc('rpc_student_mark_appeal_synced', { p_token: NP.state.session.token, p_appeal_id: res.id }).catch(() => {});
              pushedNow = true;
            }
          } catch (e) {}
        }

        NP.closeModal();
        NP.toast(pushedNow
          ? `Đã gửi đơn ${res.appeal_code} thẳng sang hệ thống Đoàn trường!`
          : `Đã lưu đơn ${res.appeal_code} — hệ thống sẽ tự chuyển sang Đoàn trường ở đợt đồng bộ tiếp theo!`, 'success');
        if (typeof onDone === 'function') onDone();
      } catch (err) {
        NP.toast(err.message, 'error');
        btn.disabled = false; btn.textContent = 'Gửi đơn sang Đoàn trường';
      }
    };
  }

  async function renderStudentConduct(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải điểm Thi đua Chi đoàn &amp; Nhật ký rèn luyện của em...</p></div></div>`;
    let data = null;
    try {
      data = await NP.rpc('rpc_get_student_conduct_hub', { p_token: NP.state.session.token }, 12000);
      TC.conductStuData = data;
    } catch (err) {
      container.innerHTML = `<div class="card"><div class="empty-state">
        <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
        <h3>Chưa kết nối dữ liệu Thi đua Đoàn trường</h3>
        <p style="max-width:420px; margin:6px auto 12px;">${NP.esc(err.message || 'Nhà trường đang hoàn tất kết nối dữ liệu thi đua.')}</p>
      </div></div>`;
      return;
    }

    const st = data.class_standing;
    const logs = data.my_logs || [];
    const appeals = data.my_appeals || [];
    const plusSum = logs.filter((l) => Number(l.points) > 0).reduce((a, b) => a + Number(b.points), 0);
    const minusSum = logs.filter((l) => Number(l.points) < 0).reduce((a, b) => a + Number(b.points), 0);
    const subTab = TC.conductStuSubTab || 'logs';

    container.innerHTML = `
      <div class="v67-sw-head" style="margin-bottom:10px;">
        <div style="min-width:0;">
          <div class="v67-sw-title" style="font-size:15.5px;">Thi đua &amp; Rèn luyện · Chi đoàn ${NP.esc(data.class_code || '')}</div>
          <div class="v67-sw-sub">Chỉ hiển thị nhật ký riêng của em &amp; thành tích Chi đoàn${data.last_sync_at ? ` · Cập nhật ${NP.fmtDateTime(data.last_sync_at)}` : ''}</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-stu-new-appeal" style="white-space:nowrap;">${NP.icon('flag', 'ico-sm')} Khiếu nại</button>
      </div>

      ${st ? `
        <div class="v69-cd-hero">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
            <div>
              <span class="badge badge-teal">Chi đoàn ${NP.esc(st.class_code)}</span>
              ${st.homeroom_teacher ? `<span style="font-size:12px; color:var(--text-sub); margin-left:6px;">GVCN: <strong>${NP.esc(st.homeroom_teacher)}</strong></span>` : ''}
            </div>
            <span class="badge badge-success">${NP.esc(st.hk1_rating || st.year_rating || 'Đạt chuẩn nề nếp')}</span>
          </div>
          <div class="v66-kpi-row" style="margin:0;">
            <div class="v66-kpi-card">
              <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('award', 'ico-sm')}</span><strong class="v66-kpi-num" style="font-size:16px;">${NP.esc(st.hk1_rank || st.year_rank || '—')}</strong></div>
              <div class="v66-kpi-lbl">Thứ hạng Chi đoàn</div>
            </div>
            <div class="v66-kpi-card">
              <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('check', 'ico-sm')}</span><strong class="v66-kpi-num">${plusSum > 0 ? `+${plusSum}` : '0'}</strong></div>
              <div class="v66-kpi-lbl">Điểm cộng cá nhân</div>
            </div>
            <div class="v66-kpi-card">
              <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('alert', 'ico-sm')}</span><strong class="v66-kpi-num">${minusSum}</strong></div>
              <div class="v66-kpi-lbl">Điểm trừ cá nhân</div>
            </div>
          </div>
        </div>` : ''}

      <div class="v67-sw-tabs" style="grid-template-columns:repeat(2, minmax(0,1fr)); margin-top:10px;">
        <button type="button" class="v67-sw-tab ${subTab === 'logs' ? 'active' : ''}" data-cstu-tab="logs">Nhật ký của em (${logs.length})</button>
        <button type="button" class="v67-sw-tab ${subTab === 'appeals' ? 'active' : ''}" data-cstu-tab="appeals">Đơn khiếu nại (${appeals.length})</button>
      </div>

      ${subTab === 'logs' ? (
        !logs.length ? `<div class="card"><div class="empty-state" style="padding:26px 14px;">
          <div class="empty-ico">${NP.icon('award', 'ico-lg')}</div>
          <h3>Rèn luyện nề nếp rất tốt!</h3>
          <p style="font-size:13px; color:var(--text-muted);">Hiện chưa ghi nhận lượt trừ điểm hay vi phạm nề nếp nào của riêng em trong học kì này.</p>
        </div></div>` : `<div style="display:flex; flex-direction:column; gap:8px;">
          ${logs.map((l, idx) => {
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
                ${isMinus ? `<button type="button" class="btn btn-outline btn-sm" data-stu-appeal-log="${idx}" style="font-size:11.5px; padding:4px 9px; white-space:nowrap;">${NP.icon('flag', 'ico-sm')} Khiếu nại</button>` : ''}
              </div>
            </div>`;
          }).join('')}
        </div>`
      ) : (
        !appeals.length ? `<div class="card"><div class="empty-state" style="padding:24px 12px;"><p style="font-size:13px; color:var(--text-muted);">Em chưa gửi đơn khiếu nại điểm thi đua nào.</p></div></div>`
        : `<div style="display:flex; flex-direction:column; gap:8px;">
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
      )}
    `;

    document.getElementById('btn-stu-new-appeal').onclick = () => openStudentAppealModal({}, () => renderStudentConduct(container));
    container.querySelectorAll('[data-cstu-tab]').forEach((b) => {
      b.onclick = () => { TC.conductStuSubTab = b.dataset.cstuTab; renderStudentConduct(container); };
    });
    container.querySelectorAll('[data-stu-appeal-log]').forEach((b) => {
      b.onclick = () => {
        const l = logs[Number(b.dataset.stuAppealLog)];
        if (!l) return;
        openStudentAppealModal({
          week_label: l.week_label || '',
          log_date: l.log_date || '',
          log_summary: `${l.rule_code ? `[${l.rule_code}] ` : ''}${l.description} (${l.points}đ)`,
          lockSummary: true
        }, () => { TC.conductStuSubTab = 'appeals'; renderStudentConduct(container); });
      };
    });
  }

  // ===================================================================
  // 6. GIÁO VIÊN: LỊCH DẠY CỦA TÔI (TỪ TKB 25 LỚP) & THI ĐUA LỚP CHỦ NHIỆM
  // ===================================================================
  async function renderTeacherScheduleView(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Lịch giảng dạy cá nhân...</p></div></div>`;
    const u = NP.state?.session?.user || {};
    const myNorm = normVi(u.full_name || '');
    const myLastWord = myNorm.split(' ').filter(Boolean).slice(-1)[0] || '';
    const myPccmClasses = new Set((NP.Ecosystem?.getMyPccmClassCodes ? NP.Ecosystem.getMyPccmClassCodes() : []));
    const mySubjectsNorm = new Set((NP.Ecosystem?.getMySubjects ? NP.Ecosystem.getMySubjects() : [u.subject_specialty || 'Vật lí']).map(normVi));

    const [tt] = await Promise.all([loadTimetable(null, true), NP.TimetableSub?.loadFullTimetable ? NP.TimetableSub.loadFullTimetable(false).catch(() => null) : Promise.resolve()]);
    const entries = tt?.entries || [];
    const ver = tt?.version || null;
    const wk = getSmartWeekContext();

    const myLessons = entries.filter((e) => {
      const gn = normVi(e.teacher_name || '');
      if (gn && myNorm && (gn === myNorm || myNorm.includes(gn) || gn.includes(myNorm) || (myLastWord.length >= 2 && gn === myLastWord && mySubjectsNorm.has(normVi(e.subject_name))))) return true;
      if (myPccmClasses.has(e.class_code) && mySubjectsNorm.has(normVi(e.subject_name))) return true;
      return false;
    });

    const amCnt = myLessons.filter((e) => e.session_part === 'Sáng').length;
    const pmCnt = myLessons.filter((e) => e.session_part === 'Chiều').length;
    const cellMap = new Map();
    myLessons.filter((e) => e.session_part === TC.ttAdminSession).forEach((e) => cellMap.set(`${e.day_of_week}-${e.period_no}`, e));

    container.innerHTML = `
      <div class="card">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <div>
            <strong>Lịch giảng dạy cá nhân (${myLessons.length} tiết/tuần: ${amCnt} Sáng · ${pmCnt} Chiều)</strong>
            <div style="font-size:11.5px; color:var(--text-sub);">${ver ? `${NP.esc(ver.title)} · Áp dụng ${NP.esc(ver.effective_from || '')}` : 'Nhà trường chưa phát hành Thời khóa biểu.'}${wk.focusMode !== 'today' ? ' · <strong style="color:#D97706;">Đang chiếu sáng lịch dạy ngày mai!</strong>' : ''}</div>
          </div>
          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
            <div class="v67-layout-toggle">
              <button type="button" class="v67-lt-btn ${TC.ttAdminSession === 'Sáng' ? 'active' : ''}" data-tch-tses="Sáng">Buổi Sáng (${amCnt})</button>
              <button type="button" class="v67-lt-btn ${TC.ttAdminSession === 'Chiều' ? 'active' : ''}" data-tch-tses="Chiều">Buổi Chiều (${pmCnt})</button>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-tsv-sub-engine">⚡ Dạy thay / Đổi tiết &amp; TKB 54 GV</button>
          </div>
        </div>
        <div class="card-body" style="padding:10px;">
          ${!ver ? `<div class="empty-state" style="padding:24px;"><p style="font-size:13px; color:var(--text-muted);">Khi Quản trị viên nạp Thời khóa biểu 25 lớp (file Excel có sheet TKBGiaovien), lịch dạy Sáng &amp; Chiều của thầy/cô sẽ tự động hiển thị tại đây.</p></div>` : `
            <div class="table-wrap">
              <table class="data-table v69-tt-tbl">
                <thead><tr>
                  <th class="v71-sticky-col" style="width:46px; text-align:center;">Tiết</th>
                  ${DAYS_VN.map((x) => {
                    const isTmrCol = wk.focusMode !== 'today' && x.d === wk.focusDow;
                    const isTodCol = wk.todayDow === x.d;
                    return `<th class="${isTmrCol ? 'v71-th-tmr' : (isTodCol ? 'v71-th-today' : '')}" style="text-align:center;">
                      <div>${x.short} · ${wk.dateByDow[x.d]}</div>
                      ${isTmrCol ? '<div style="font-size:9px; color:#B45309;">✦ NGÀY MAI</div>' : (isTodCol ? '<div style="font-size:9px; color:var(--primary-hover);">HÔM NAY</div>' : '')}
                    </th>`;
                  }).join('')}
                </tr></thead>
                <tbody>
                  ${[1, 2, 3, 4, 5].map((per) => `
                    <tr>
                      <td class="v71-sticky-col" style="text-align:center; font-weight:900; color:var(--primary-hover);">T${per}</td>
                      ${DAYS_VN.map((x) => {
                        const c = cellMap.get(`${x.d}-${per}`);
                        const isTmrCol = wk.focusMode !== 'today' && x.d === wk.focusDow;
                        const isTodCol = wk.todayDow === x.d;
                        const eff = NP.TimetableSub?.getEffectiveTeacherSlot?.(wk.isoByDow[x.d], u.full_name || '', TC.ttAdminSession, per);
                        if (eff && eff.isOverride) {
                          return `<td class="v69-tt-cell ${eff.isReplacedOut ? 'v77-ov-out' : 'v77-ov-cell'}">
                            <div class="v77-ov-chip ${eff.isReplacedOut ? 'is-out' : ''}">
                              <span class="v77-ov-tag">${eff.isReplacedOut ? 'ĐÃ CÓ NGƯỜI THAY' : NP.TimetableSub.ovTypeLabel(eff.kind)}</span>
                              <div class="v69-tt-sub">Lớp ${NP.esc(eff.class_code)}</div>
                              <div class="v69-tt-gv">${NP.esc(eff.subject_name)}</div>
                              ${eff.note ? `<div class="v77-ov-orig">${NP.esc(eff.note)}</div>` : ''}
                            </div>
                          </td>`;
                        }
                        return `<td class="v69-tt-cell ${isTmrCol ? 'v71-col-tmr' : (isTodCol ? 'is-today-col' : '')}">
                          ${c ? `<div class="v71-tt-chip" style="border-top:2.5px solid ${getSubjColor(c.subject_name)};">
                            <div class="v69-tt-sub">Lớp ${NP.esc(c.class_code)}</div>
                            <div class="v69-tt-gv">${NP.esc(c.subject_name)}</div>
                          </div>` : '<span style="color:var(--border-strong);">—</span>'}
                        </td>`;
                      }).join('')}
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>`}
        </div>
      </div>`;

    container.querySelectorAll('[data-tch-tses]').forEach((b) => {
      b.onclick = () => { TC.ttAdminSession = b.dataset.tchTses; renderTeacherScheduleView(container); };
    });
    const bSubE = document.getElementById('btn-tsv-sub-engine');
    if (bSubE) bSubE.onclick = () => {
      if (NP.TimetableSub?.state) NP.TimetableSub.state.hubTab = 'sub_engine';
      NP.state.teacherTab = 'school_timetable';
      NP.renderTeacherShell?.();
    };
  }

  NP.TkbConduct = {
    version: 'V7.7',
    state: TC,
    loadTimetable,
    buildTodayMiniStripHtml,
    renderAdminTimetableTab,
    renderAdminConductTab,
    renderStudentTimetable,
    renderStudentConduct,
    renderTeacherScheduleView,
    openStudentAppealModal,
    parseTimetableMatrixRows,
    clearCache: () => { TC.ttData = null; TC.conductStuData = null; TC.conductAdminData = null; }
  };
})();
