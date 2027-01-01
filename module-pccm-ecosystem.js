// =====================================================================
// NGỌC PHÚ PHYSICS — V6.8 Pro: module-pccm-ecosystem.js
// Hệ sinh thái Quản trị Toàn trường (Admin Control Center):
// 1. Trung tâm Quản trị 4 phân khu (Tài khoản GV • PCCM • Mã môn Bộ GD • Cấu hình)
// 2. Bộ đọc Bảng Phân công Chuyên môn (PCCM) Đa Tầng:
//    Excel (ô gộp) • Word (gridSpan/vMerge) • PDF (hình học) • Ảnh Zalo (AI Vision)
//    Nhận diện tự động cả Kiểu Danh sách GV lẫn Kiểu Ma trận Lớp x Môn!
// 3. Bảng Mã môn 2 chữ số chuẩn Bộ GD&ĐT (0101, 0201, 0501...) đồng bộ OMR & Đảo đề
// 4. Hộp thư Phản hồi / Thắc mắc Điểm số định tuyến thẳng từ Học sinh -> đúng GVBM
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const CACHE_KEY = 'np_ecosystem_boot_v68';

  const DEFAULT_SUBJECT_CATALOG = [
    { subject_name: 'Toán học',                code_prefix: '01', short_code: 'TO', color_hex: '#2563EB', sort_order: 1 },
    { subject_name: 'Vật lí',                  code_prefix: '02', short_code: 'VL', color_hex: '#07A4B5', sort_order: 2 },
    { subject_name: 'Hóa học',                 code_prefix: '03', short_code: 'HH', color_hex: '#7C3AED', sort_order: 3 },
    { subject_name: 'Sinh học',                code_prefix: '04', short_code: 'SH', color_hex: '#059669', sort_order: 4 },
    { subject_name: 'GDKT & PL',               code_prefix: '05', short_code: 'KT', color_hex: '#EA580C', sort_order: 5 },
    { subject_name: 'Lịch sử',                 code_prefix: '06', short_code: 'LS', color_hex: '#D97706', sort_order: 6 },
    { subject_name: 'Địa lí',                  code_prefix: '07', short_code: 'ĐL', color_hex: '#0891B2', sort_order: 7 },
    { subject_name: 'Công nghệ (Công nghiệp)', code_prefix: '08', short_code: 'CN', color_hex: '#0D9488', sort_order: 8 },
    { subject_name: 'Công nghệ (Nông nghiệp)', code_prefix: '09', short_code: 'NN', color_hex: '#16A34A', sort_order: 9 },
    { subject_name: 'Tin học',                 code_prefix: '10', short_code: 'TH', color_hex: '#1E293B', sort_order: 10 },
    { subject_name: 'Tiếng Anh',               code_prefix: '11', short_code: 'TA', color_hex: '#4F46E5', sort_order: 11 },
    { subject_name: 'Ngữ văn',                 code_prefix: '12', short_code: 'NV', color_hex: '#E11D48', sort_order: 12 },
    { subject_name: 'Giáo dục QP & AN',        code_prefix: '13', short_code: 'QP', color_hex: '#15803D', sort_order: 13 },
    { subject_name: 'Tiếng Pháp',              code_prefix: '14', short_code: 'TP', color_hex: '#0284C7', sort_order: 14 },
    { subject_name: 'Tiếng Nhật',              code_prefix: '15', short_code: 'TN', color_hex: '#DC2626', sort_order: 15 },
    { subject_name: 'Tiếng Trung',             code_prefix: '16', short_code: 'TT', color_hex: '#B91C1C', sort_order: 16 },
    { subject_name: 'Tiếng Hàn',               code_prefix: '17', short_code: 'KR', color_hex: '#7E22CE', sort_order: 17 }
  ];

  const ECO = {
    loaded: false,
    settings: {
      school_code: 'CVAA_DN',
      school_name: 'Trường THPT Chu Văn An A',
      school_year: '2026 - 2027',
      semester: 'HKI',
      announcement_active: false,
      announcement_text: '',
      countdown_title: '',
      countdown_date: '',
      feature_flags: { score_feedback: true, target_calc: true, subject_grid: true, auto_sync_pccm: true, show_countdown: true }
    },
    subjectCatalog: [...DEFAULT_SUBJECT_CATALOG],
    myAssignments: [],      // Teacher's assigned (class_code, subject_name, is_homeroom)
    classAssignments: [],   // Student's class assigned (subject_name, teacher_name, teacher_id, is_homeroom)
    myFeedbacks: [],        // Student's sent score feedbacks
    pendingFeedbackCount: 0,
    adminSubTab: 'teachers', // 'teachers' | 'pccm' | 'codes' | 'settings'
    pccmCache: null,
    pccmFilterCls: 'all',
    pccmFilterSub: 'all',
    pccmSearch: '',
    fbFilter: 'pending'     // 'pending' | 'replied' | 'all'
  };

  function normVi(s) {
    return (NP.removeAccents ? NP.removeAccents(String(s || '')) : String(s || ''))
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function hydrateCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return;
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object') {
        if (obj.settings) ECO.settings = Object.assign({}, ECO.settings, obj.settings);
        if (Array.isArray(obj.subjectCatalog) && obj.subjectCatalog.length) ECO.subjectCatalog = obj.subjectCatalog;
      }
    } catch (e) {}
  }
  hydrateCache();

  function saveCache() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        settings: ECO.settings,
        subjectCatalog: ECO.subjectCatalog,
        ts: Date.now()
      }));
    } catch (e) {}
  }

  // Chuẩn hóa tên môn viết tắt / biến thể về đúng chuẩn GDPT 2018
  function normalizeSubjectName(raw) {
    const s = String(raw || '').normalize('NFC').trim();
    if (!s) return '';
    const n = normVi(s);
    if (!n) return '';
    if (/^(toan|toan hoc|to)$/.test(n) || n.startsWith('toan ')) return 'Toán học';
    if (/^(vat li|vat ly|li|ly|vl)$/.test(n) || n.includes('vat li') || n.includes('vat ly')) return 'Vật lí';
    if (/^(hoa|hoa hoc|hh)$/.test(n) || n.startsWith('hoa ')) return 'Hóa học';
    if (/^(sinh|sinh hoc|sh)$/.test(n) || n.startsWith('sinh ')) return 'Sinh học';
    if (/^(ngu van|van|nv)$/.test(n) || n.includes('ngu van')) return 'Ngữ văn';
    if (/^(tieng anh|anh|anh van|ngoai ngu|ta|av)$/.test(n) || n.includes('tieng anh')) return 'Tiếng Anh';
    if (/^(lich su|su|ls)$/.test(n) || n.includes('lich su')) return 'Lịch sử';
    if (/^(dia li|dia ly|dia|dl)$/.test(n) || n.includes('dia li') || n.includes('dia ly')) return 'Địa lí';
    if (/^(gdkt|ktpl|gdkt pl|gdkt&pl|gdcd|kinh te phap luat|kt)$/.test(n) || n.includes('gdkt') || n.includes('ktpl') || n.includes('phap luat')) return 'GDKT & PL';
    if (/^(tin|tin hoc|th)$/.test(n) || n.startsWith('tin ')) return 'Tin học';
    if (n.includes('nong nghiep') || /^(cnnn|cn nn)$/.test(n)) return 'Công nghệ (Nông nghiệp)';
    if (/^(cong nghe|cncn|cn cn)$/.test(n) || n.includes('cong nghe')) return 'Công nghệ (Công nghiệp)';
    if (n.includes('gdtc') || n.includes('the duc') || n.includes('the chat')) return 'Giáo dục thể chất';
    if (n.includes('qp') || n.includes('quoc phong') || n.includes('an ninh')) return 'Giáo dục QP & AN';
    if (n.includes('hdtn') || n.includes('trai nghiem')) return 'HĐTN-HN';
    if (n.includes('gddp') || n.includes('dia phuong')) return 'ND GDDP';
    if (n.includes('tieng phap')) return 'Tiếng Pháp';
    if (n.includes('tieng nhat')) return 'Tiếng Nhật';
    if (n.includes('tieng trung')) return 'Tiếng Trung';
    if (n.includes('tieng han')) return 'Tiếng Hàn';
    // Khớp chính xác trong danh mục hiện có
    const hit = ECO.subjectCatalog.find((c) => normVi(c.subject_name) === n);
    return hit ? hit.subject_name : '';
  }

  // Trả về đầu mã 2 chữ số theo chuẩn Bộ GD&ĐT (VD: Vật lí -> '02', GDKT & PL -> '05', Toán -> '01')
  function getSubjectPrefix(subjectName) {
    const canon = normalizeSubjectName(subjectName) || String(subjectName || '').trim();
    const n = normVi(canon);
    const hit = ECO.subjectCatalog.find((c) => normVi(c.subject_name) === n)
      || DEFAULT_SUBJECT_CATALOG.find((c) => normVi(c.subject_name) === n);
    if (hit && hit.code_prefix) return String(hit.code_prefix).padStart(2, '0');
    return '02';
  }

  function getDefaultCodeRange(subjectName, count = 4) {
    const pref = getSubjectPrefix(subjectName);
    const n = Math.max(1, Math.min(48, Number(count) || 4));
    const list = [];
    for (let i = 1; i <= n; i++) list.push(pref + String(i).padStart(2, '0'));
    return { prefix: pref, from: list[0], to: list[list.length - 1], list, text: list.join(', ') };
  }

  function getMySubjects() {
    const u = NP.state?.session?.user || {};
    const fromPccm = [...new Set((ECO.myAssignments || []).map((a) => normalizeSubjectName(a.subject_name) || a.subject_name).filter(Boolean))];
    if (fromPccm.length) return fromPccm;
    const sp = normalizeSubjectName(u.subject_specialty) || u.subject_specialty || 'Vật lí';
    return [sp];
  }

  function getMyPrimarySubject() {
    return getMySubjects()[0] || 'Vật lí';
  }

  function getMyPccmClassCodes() {
    return [...new Set((ECO.myAssignments || []).map((a) => String(a.class_code || '').toUpperCase().trim()).filter(Boolean))].sort();
  }

  function getFlag(flagName, defVal = true) {
    const f = ECO.settings?.feature_flags;
    if (!f || typeof f !== 'object' || f[flagName] === undefined) return defVal;
    return !!f[flagName];
  }

  function updateFeedbackBadgeUI() {
    const cnt = Number(ECO.pendingFeedbackCount || 0);
    const navB = document.getElementById('nav-stu-fb-badge');
    if (navB) { navB.textContent = String(cnt); navB.style.display = cnt > 0 ? 'inline-flex' : 'none'; }
  }

  async function loadBootstrap(force = false) {
    if (!NP.state?.session?.token) return null;
    if (ECO.loaded && !force) return ECO;
    try {
      const res = await NP.rpc('rpc_ecosystem_get_bootstrap', { p_token: NP.state.session.token }, 10000);
      if (res && res.ok) {
        if (res.settings) ECO.settings = Object.assign({}, ECO.settings, res.settings);
        if (Array.isArray(res.subject_catalog) && res.subject_catalog.length) ECO.subjectCatalog = res.subject_catalog;
        if (res.role === 'teacher') {
          ECO.myAssignments = Array.isArray(res.my_assignments) ? res.my_assignments : [];
          ECO.pendingFeedbackCount = Number(res.pending_feedback_count || 0);
          updateFeedbackBadgeUI();
        } else if (res.role === 'student') {
          ECO.classAssignments = Array.isArray(res.class_assignments) ? res.class_assignments : [];
          ECO.myFeedbacks = Array.isArray(res.my_feedbacks) ? res.my_feedbacks : [];
        }
        ECO.loaded = true;
        saveCache();
      }
      return ECO;
    } catch (e) {
      // Nếu chưa chạy SQL V6.8 thì vẫn giữ nguyên mặc định, không làm gián đoạn ứng dụng!
      return ECO;
    }
  }

  // Tự động đồng bộ các lớp giáo viên được phân công trong PCCM từ Danh bạ 1.045 HS
  async function autoSyncTeacherClassesFromPccm() {
    if (!getFlag('auto_sync_pccm', true)) return 0;
    const pccmCodes = getMyPccmClassCodes();
    if (!pccmCodes.length) return 0;
    const curSet = new Set((NP.state.classes || []).map((c) => String(c.code || '').toUpperCase().trim()));
    const missing = pccmCodes.filter((cd) => !curSet.has(cd));
    if (!missing.length) return 0;
    try {
      for (let i = 0; i < missing.length; i += 4) {
        await NP.rpc('rpc_teacher_sync_classes_from_roster', {
          p_token: NP.state.session.token,
          p_class_codes: missing.slice(i, i + 4)
        }, 16000);
      }
      if (NP.reloadStudents) await NP.reloadStudents();
      NP.toast(`Đã tự động đồng bộ ${missing.length} lớp (${missing.join(', ')}) theo Bảng Phân công Chuyên môn!`, 'success');
      return missing.length;
    } catch (e) {
      return 0;
    }
  }

  // ===================================================================
  // BỘ ĐỌC BẢNG PHÂN CÔNG CHUYÊN MÔN (PCCM) ĐA TẦNG (EXCEL/WORD/PDF/ẢNH)
  // ===================================================================
  function fixOcrClassGlitches(raw) {
    return String(raw || '').normalize('NFC').toUpperCase()
      .replace(/\bI([0-2][A-E]\d)\b/g, '1$1')
      .replace(/\b1O([A-E]\d)\b/g, '10$1')
      .replace(/\b(1[0-2][A-E])I\b/g, '$11')
      .replace(/\b(1[0-2][A-E])L\b/g, '$11')
      .replace(/\b1[0-2]\s+([A-E])\s*(\d)/g, (m, p1, p2) => m.slice(0, 2) + p1 + p2);
  }

  function extractClassCodesFromText(raw) {
    const s = fixOcrClassGlitches(raw);
    const out = [];
    const matches = s.matchAll(/\b(1[0-2]\s*[A-E]\s*\d{1,2})\b/g);
    for (const m of matches) {
      const clean = m[1].replace(/\s+/g, '');
      if (!out.includes(clean)) out.push(clean);
    }
    return out;
  }

  const KNOWN_OCR_NAME_FIXES = {
    'dau duc huu': 'Đậu Đức Hữu', 'ho si tho': 'Hồ Sĩ Thọ', 'nguyen thi vinh': 'Nguyễn Thị Vinh',
    'pham thi thao': 'Phạm Thị Thao', 'ho thi thuy': 'Hồ Thị Thủy', 'thach thi to thuy': 'Thạch Thị Tố Thùy',
    'chu thi tiem': 'Chu Thị Tiềm', 'trinh van the': 'Trịnh Văn Thể', 'phan thuy kim ngan': 'Phan Thùy Kim Ngân'
  };
  function restoreCanonicalTeacherName(rawName) {
    const cleaned = cleanTeacherCellName(rawName);
    if (!cleaned) return '';
    const n = normVi(cleaned);
    if (KNOWN_OCR_NAME_FIXES[n]) return KNOWN_OCR_NAME_FIXES[n];
    const dict = Array.isArray(NP.ExamOps?.state?.data?.teacher_dictionary) ? NP.ExamOps.state.data.teacher_dictionary : [];
    const exact = dict.find((d) => normVi(d.full_name) === n && /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(d.full_name || ''));
    if (exact) return NP.ExamOps?.toTitleCaseVi ? NP.ExamOps.toTitleCaseVi(exact.full_name) : exact.full_name;
    return cleaned;
  }
  function parseMultiSubjectTeachingText(raw, fallbackSubj) {
    let s = fixOcrClassGlitches(String(raw || '').normalize('NFC').replace(/\bILOA\b|\bHOD\b/gi, 'Hóa'));
    s = s.replace(/\b(?:TT|TP|PBM|HT|P\.?\s*HT|P\.?\s*BTĐ|BT\.?\s*ĐTN)?[\s-]*CN\s*1[0-2][A-E]\d\b.*$/i, '');
    s = s.replace(/\bND\s*GDDP\b.*$/i, '');
    const subRegex = /(To[áa]n(?:\s*h[ọo]c)?|Tin(?:\s*h[ọo]c)?|V[ậa]t\s*l[iíy]|L[iíy]|H[óo]a(?:\s*h[ọo]c)?|Sinh(?:\s*h[ọo]c)?|Ng[ữư]\s*v[ăa]n|V[ăa]n|L[ịi]ch\s*s[ửu]|S[ửu]|Đ[ịi]a(?:\s*l[iíy])?|GDKT\s*&\s*PL|GDKT|GDQP(?:\s*&?\s*AN)?|GDTC|GD(?=\s*1[0-2])|CNCN|CNNN|C[ôo]ng\s*ngh[ệe]|Ti[ếe]ng\s*Anh|Anh)\b/gi;
    const hits = [...s.matchAll(subRegex)].map((m) => ({ idx: m.index, len: m[0].length, sub: normalizeSubjectName(m[1]) })).filter((h) => !!h.sub);
    const pairs = [];
    if (hits.length) {
      for (let i = 0; i < hits.length; i++) {
        const start = hits[i].idx + hits[i].len;
        const end = (i + 1 < hits.length) ? hits[i + 1].idx : s.length;
        extractClassCodesFromText(s.slice(start, end)).forEach((cls) => pairs.push({ subject: hits[i].sub, class_code: cls }));
      }
    } else if (fallbackSubj) {
      extractClassCodesFromText(s).forEach((cls) => pairs.push({ subject: fallbackSubj, class_code: cls }));
    }
    return pairs;
  }

  function cleanTeacherCellName(raw) {
    let s = String(raw || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!s || /^[-–—.xX0]+$/.test(s)) return '';
    // Bỏ tiền tố "Thầy ", "Cô ", "GV: "
    s = s.replace(/^(?:th[ầa]y|c[ôo]|gv\.?|gi[áa]o\s*vi[êe]n)\s*[:.]?\s*/i, '').trim();
    // Bỏ ghi chú tiết trong ngoặc VD "(12t)", "(4 tiết)"
    s = s.replace(/\(\s*\d+\s*(?:t|ti[ếe]t)?\s*\)/gi, '').trim();
    if (s.length < 2 || /^\d+$/.test(s)) return '';
    return s;
  }

  // Phân tích mảng 2D (từ Excel/Word/PDF) — tự nhận diện cả 2 kiểu bảng phổ biến!
  function parsePccmMatrixRows(rows) {
    const cleanRows = (rows || [])
      .map((r) => (r || []).map((c) => String(c == null ? '' : c).normalize('NFC').replace(/\s+/g, ' ').trim()))
      .filter((r) => r.some(Boolean));
    if (!cleanRows.length) return [];

    const outMap = new Map();
    const putRow = (cls, sub, tname, phone, isHr) => {
      const c = String(cls || '').toUpperCase().replace(/\s+/g, '');
      const s = normalizeSubjectName(sub);
      const t = restoreCanonicalTeacherName(tname);
      if (!c || !s || !t) return;
      const key = `${c}||${s}`;
      const prev = outMap.get(key);
      outMap.set(key, {
        class_code: c,
        subject_name: s,
        teacher_name: t,
        teacher_phone: phone || prev?.teacher_phone || '',
        is_homeroom: !!(isHr || prev?.is_homeroom)
      });
    };

    // --- PHÁT HIỆN KIỂU 2A: MA TRẬN LỚP (HÀNG) × MÔN (CỘT) ---
    let matrixHdrRow = -1, subjCols = [], clsColIdx = 0, hrColIdx = -1;
    for (let r = 0; r < Math.min(28, cleanRows.length); r++) {
      const row = cleanRows[r];
      const foundSubs = [];
      let cIdx = -1, hIdx = -1;
      for (let c = 0; c < row.length; c++) {
        const cell = row[c], n = normVi(cell);
        if (!cell) continue;
        if (/^(lop|chi doan|ten lop)$/.test(n)) { cIdx = c; continue; }
        if (/^(gvcn|chu nhiem|gv chu nhiem)$/.test(n)) { hIdx = c; continue; }
        const sub = normalizeSubjectName(cell);
        if (sub) foundSubs.push({ col: c, sub });
      }
      if (foundSubs.length >= 3) {
        matrixHdrRow = r;
        subjCols = foundSubs;
        clsColIdx = cIdx >= 0 ? cIdx : 0;
        hrColIdx = hIdx;
        break;
      }
    }

    if (matrixHdrRow >= 0) {
      for (let r = matrixHdrRow + 1; r < cleanRows.length; r++) {
        const row = cleanRows[r];
        const clsList = extractClassCodesFromText(row[clsColIdx] || row[0] || '');
        if (!clsList.length) continue;
        const cls = clsList[0];
        const hrName = hrColIdx >= 0 ? cleanTeacherCellName(row[hrColIdx] || '') : '';
        const hrNorm = hrName ? normVi(hrName) : '';
        subjCols.forEach(({ col, sub }) => {
          const tn = cleanTeacherCellName(row[col] || '');
          if (!tn) return;
          const isHr = !!(hrNorm && (normVi(tn) === hrNorm || normVi(tn).includes(hrNorm) || hrNorm.includes(normVi(tn))));
          putRow(cls, sub, tn, '', isHr);
        });
      }
      if (outMap.size > 0) return [...outMap.values()];
    }

    // --- PHÁT HIỆN KIỂU 1: DANH SÁCH THEO GIÁO VIÊN (Họ tên GV | Môn | Lớp dạy | GVCN | SĐT) ---
    let listHdrRow = -1;
    let colName = -1, colSub = -1, colClasses = -1, colHr = -1, colPhone = -1;
    for (let r = 0; r < Math.min(28, cleanRows.length); r++) {
      const row = cleanRows[r];
      let cn = -1, cs = -1, cc = -1, ch = -1, cp = -1;
      for (let c = 0; c < row.length; c++) {
        const n = normVi(row[c]);
        if (!n) continue;
        if (/(ho va ten|ho ten|giao vien|ten gv|cb gv)/.test(n) && cn === -1) cn = c;
        else if (/(mon day|bo mon|chuyen mon|mon hoc|^mon$)/.test(n) && cs === -1) cs = c;
        else if (/(lop day|lop giang day|phan cong lop|cac lop|^lop$)/.test(n) && cc === -1) cc = c;
        else if (/(gvcn|chu nhiem)/.test(n) && ch === -1) ch = c;
        else if (/(sdt|dien thoai|zalo|phone)/.test(n) && cp === -1) cp = c;
      }
      if (cn >= 0 && (cs >= 0 || cc >= 0)) {
        listHdrRow = r;
        colName = cn; colSub = cs; colClasses = cc; colHr = ch; colPhone = cp;
        break;
      }
    }

    if (listHdrRow >= 0) {
      let activeSubjFromBanner = '';
      for (let r = listHdrRow + 1; r < cleanRows.length; r++) {
        const row = cleanRows[r];
        const joined = row.join(' ');
        // Kiểm tra dòng tiêu đề Tổ bộ môn (VD: "TỔ VẬT LÍ - CÔNG NGHỆ")
        if (row.filter(Boolean).length <= 2 && /t[ổo]\s+/i.test(joined)) {
          const maybeSub = normalizeSubjectName(joined.replace(/t[ổo]\s*/i, ''));
          if (maybeSub) activeSubjFromBanner = maybeSub;
          continue;
        }
        const tName = cleanTeacherCellName(row[colName] || '');
        if (!tName) continue;
        const tPhone = colPhone >= 0 ? String(row[colPhone] || '').replace(/[^\d+]/g, '') : '';
        const hrClasses = colHr >= 0 ? extractClassCodesFromText(row[colHr] || '') : [];
        let subName = colSub >= 0 ? normalizeSubjectName(row[colSub] || '') : '';
        if (!subName) subName = activeSubjFromBanner;

        // Gom lớp từ cột Lớp dạy (hoặc quét toàn bộ các cột còn lại trong dòng nếu chia theo Khối 10 / 11 / 12!)
        let clsList = colClasses >= 0 ? extractClassCodesFromText(row[colClasses] || '') : [];
        if (!clsList.length) {
          for (let c = 0; c < row.length; c++) {
            if (c === colName || c === colSub || c === colPhone || c === colHr) continue;
            extractClassCodesFromText(row[c]).forEach((x) => { if (!clsList.includes(x)) clsList.push(x); });
          }
        }
        if (!clsList.length && hrClasses.length) clsList = [...hrClasses];
        if (!subName) continue;
        clsList.forEach((cls) => putRow(cls, subName, tName, tPhone, hrClasses.includes(cls)));
      }
      if (outMap.size > 0) return [...outMap.values()];
    }

    // --- PHÁT HIỆN KIỂU 2B: MA TRẬN NGANG MÔN (HÀNG) × LỚP (CỘT: 10A1 | 10B1 ... | 12D2) ---
    let clsHdrRow = -1, clsCols = [], subColIdx = 0;
    for (let r = 0; r < Math.min(28, cleanRows.length); r++) {
      const row = cleanRows[r];
      const fCls = [];
      for (let c = 0; c < row.length; c++) {
        const list = extractClassCodesFromText(row[c]);
        if (list.length === 1 && row[c].length <= 10) fCls.push({ col: c, cls: list[0] });
      }
      if (fCls.length >= 3) {
        clsHdrRow = r;
        clsCols = fCls;
        subColIdx = fCls[0].col > 0 ? fCls[0].col - 1 : 0;
        break;
      }
    }
    if (clsHdrRow >= 0) {
      for (let r = clsHdrRow + 1; r < cleanRows.length; r++) {
        const row = cleanRows[r];
        const sub = normalizeSubjectName(row[subColIdx] || row[0] || '');
        if (!sub) continue;
        clsCols.forEach(({ col, cls }) => {
          const tn = cleanTeacherCellName(row[col] || '');
          if (tn) putRow(cls, sub, tn, '', false);
        });
      }
    }

    // --- PHÁT HIỆN KIỂU 3 (CHUẨN PCCM PDF/EXCEL TRƯỜNG THPT CHU VĂN AN A):
    //     STT | Họ tên | Chức vụ (HT/P.HT/TT/TP/P.BTĐ/BTĐ/GV) | Giảng dạy ("Lý 12B1, 12B2, CNCN 12C2, 12C3") | ... | CN10A1
    if (outMap.size === 0) {
      let curSectionSub = '';
      for (let r = 0; r < cleanRows.length; r++) {
        const joined = cleanRows[r].filter(Boolean).join(' ');
        if (!joined || /t[ổo]ng\s*(m[ôo]n|s[ốo]\s*ti[ếe]t)/i.test(joined)) continue;
        const mSec = joined.match(/m[ôo]n\s+([A-Za-zÀ-ỹ&\-\s]{2,25})/i);
        if (mSec && !extractClassCodesFromText(joined).length) {
          const maybe = normalizeSubjectName(mSec[1].split(/[-/]/)[0]);
          if (maybe) curSectionSub = maybe;
          continue;
        }
        // Dòng bắt đầu bằng STT (1..99) + Họ tên (>= 2 từ Tiếng Việt)
        const mRow = joined.match(/^\s*(\d{1,2})[.\s]+([A-ZÀ-Ỹ][a-zà-ỹA-ZÀ-Ỹ]+(?:\s+[A-ZÀ-Ỹ][a-zà-ỹA-ZÀ-Ỹ]+){1,4})\s+(?:HT|P\.?\s*HT|TT|TP|P\.?\s*BTĐ|BTĐ|GV)\b(.*)$/i);
        if (mRow) {
          const tName = restoreCanonicalTeacherName(mRow[2]);
          const rest = mRow[3] || '';
          const mCn = fixOcrClassGlitches(rest).match(/CN\s*(1[0-2][A-E]\d)/i);
          const hrCls = mCn ? mCn[1].toUpperCase() : '';
          const pairs = parseMultiSubjectTeachingText(rest, curSectionSub);
          pairs.forEach((p) => putRow(p.class_code, p.subject, tName, '', hrCls === p.class_code));
        }
      }
    }

    return [...outMap.values()];
  }

  function extractDocxTablesWithMerges(xmlDoc) {
    const body = xmlDoc.getElementsByTagNameNS('*', 'body')[0];
    const allRows = [];
    const readTbl = (tblNode) => {
      const grid = [];
      const trList = Array.from(tblNode.childNodes || []).filter((n) => (n.localName || '').toLowerCase() === 'tr');
      for (let r = 0; r < trList.length; r++) {
        const rowArr = [];
        let colIdx = 0;
        const tcList = Array.from(trList[r].childNodes || []).filter((n) => (n.localName || '').toLowerCase() === 'tc');
        for (let c = 0; c < tcList.length; c++) {
          const tc = tcList[c];
          let span = 1, vMerge = null;
          const tcPr = Array.from(tc.childNodes || []).find((n) => (n.localName || '').toLowerCase() === 'tcpr');
          if (tcPr) {
            for (const pr of Array.from(tcPr.childNodes || [])) {
              const pn = (pr.localName || '').toLowerCase();
              if (pn === 'gridspan') {
                const v = parseInt(pr.getAttribute('w:val') || pr.getAttribute('val') || '1', 10);
                if (v > 1) span = v;
              } else if (pn === 'vmerge') {
                const v = (pr.getAttribute('w:val') || pr.getAttribute('val') || '').toLowerCase();
                vMerge = (v === 'restart') ? 'restart' : 'continue';
              }
            }
          }
          const pNodes = Array.from(tc.childNodes || []).filter((n) => (n.localName || '').toLowerCase() === 'p');
          let txt = pNodes.length
            ? pNodes.map((pn) => (pn.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ')
            : (tc.textContent || '').replace(/\s+/g, ' ').trim();
          txt = txt.normalize('NFC').trim();
          for (let s = 0; s < span; s++) {
            let val = txt;
            if (vMerge === 'continue' && !val && r > 0 && grid[r - 1] && grid[r - 1][colIdx]) val = grid[r - 1][colIdx];
            rowArr[colIdx++] = val;
          }
        }
        if (rowArr.some(Boolean)) grid.push(rowArr);
      }
      return grid;
    };
    const walk = (node) => {
      if (!node) return;
      for (const ch of Array.from(node.childNodes || [])) {
        const ln = (ch.localName || '').toLowerCase();
        if (ln === 'tbl') readTbl(ch).forEach((rw) => allRows.push(rw));
        else if (ln === 'p') {
          const txbxs = ch.getElementsByTagNameNS ? Array.from(ch.getElementsByTagNameNS('*', 'txbxContent')) : [];
          if (txbxs.length) txbxs.forEach(walk);
          else {
            const t = (ch.textContent || '').replace(/\s+/g, ' ').trim();
            if (t) allRows.push([t]);
          }
        } else if (ln === 'sdt' || ln === 'sdtcontent') walk(ch);
      }
    };
    walk(body);
    return allRows;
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

  async function parsePccmFromFile(file) {
    const name = (file.name || '').toLowerCase();
    if (/\.(jpg|jpeg|png|webp|bmp|heic)$/i.test(name) || (file.type && file.type.startsWith('image/'))) {
      return { rows: [], rawText: '', isImage: true };
    }
    let allParsed = [];
    let rawText = '';

    if (/\.xlsx?$|\.csv$/i.test(name)) {
      if (typeof window.XLSX === 'undefined') throw new Error('Thư viện đọc Excel đang tải, thử lại sau 2 giây.');
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const parts = [];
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
        parts.push(rows.map((r) => (r || []).filter(Boolean).join(' | ')).filter(Boolean).join('\n'));
        allParsed.push(...parsePccmMatrixRows(rows));
      });
      rawText = parts.join('\n');
    } else if (/\.docx$/i.test(name)) {
      if (typeof window.JSZip === 'undefined') throw new Error('Thư viện đọc Word đang tải.');
      const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
      const docEntry = zip.file('word/document.xml');
      if (!docEntry) throw new Error('Tệp Word (.docx) không hợp lệ.');
      const xmlDoc = new DOMParser().parseFromString(await docEntry.async('string'), 'application/xml');
      const rows = extractDocxTablesWithMerges(xmlDoc);
      rawText = rows.map((r) => r.filter(Boolean).join(' | ')).join('\n');
      allParsed = parsePccmMatrixRows(rows);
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
          const y = it.transform[5], x = it.transform[4];
          const w = Math.max(4, Number(it.width) || (str.length * 5));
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
            if (prev && (it.x - prev.xEnd) <= 8) {
              prev.text += ' ' + it.text;
              prev.xEnd = Math.max(prev.xEnd, it.xEnd);
            } else merged.push({ x: it.x, xEnd: it.xEnd, text: it.text });
          }
          if (merged.length) rows.push(merged.map((m) => m.text));
        }
      }
      rawText = rows.map((r) => r.join(' | ')).join('\n');
      allParsed = parsePccmMatrixRows(rows);
    } else {
      throw new Error('Hỗ trợ Excel (.xlsx/.xls/.csv), Word (.docx), PDF (.pdf) và Ảnh chụp (.jpg/.png).');
    }

    // Khử trùng lặp theo (class_code, subject_name)
    const uniq = new Map();
    allParsed.forEach((r) => uniq.set(`${r.class_code}||${r.subject_name}`, r));
    return { rows: [...uniq.values()], rawText, isImage: false };
  }

  async function parsePccmWithAI(file, rawTextHint = '') {
    if (navigator.onLine === false) throw new Error('Cần có mạng Internet để dùng AI đọc bảng Phân công Chuyên môn.');
    const cfg = await NP.rpc('rpc_essay_get_ai_config', { p_token: NP.state.session.token }, 10000);
    if (!cfg || !cfg.gateway_url) throw new Error('Chưa kết nối Cổng Google Apps Script (V6.8). Hãy dán Link Web App trong mục Tài khoản & Drive.');

    const name = (file.name || '').toLowerCase();
    const images = [];
    const toJpeg = (imgFile) => new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => {
        const im = new Image();
        im.onload = () => {
          const sc = Math.min(1, 1500 / Math.max(im.width, im.height));
          const c = document.createElement('canvas');
          c.width = Math.max(120, Math.round(im.width * sc));
          c.height = Math.max(120, Math.round(im.height * sc));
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
        action: 'parse_pccm',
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
      throw new Error('Cổng Google Apps Script chưa cập nhật bản V6.8 (hãy dán đè tệp V68_GoogleAppsScript_Drive_Va_AI_NguVan.gs và triển khai Phiên bản mới).');
    }
    if (!json || !json.ok) throw new Error(json?.error || 'AI không đọc được bảng phân công chuyên môn.');
    const uniq = new Map();
    (json.rows || []).forEach((r) => {
      const cls = String(r.class_code || '').toUpperCase().replace(/\s+/g, '');
      const sub = normalizeSubjectName(r.subject_name) || String(r.subject_name || '').trim();
      const tn = cleanTeacherCellName(r.teacher_name);
      if (cls && sub && tn) {
        uniq.set(`${cls}||${sub}`, {
          class_code: cls, subject_name: sub, teacher_name: tn,
          teacher_phone: String(r.teacher_phone || '').replace(/[^\d+]/g, ''),
          is_homeroom: !!r.is_homeroom
        });
      }
    });
    return [...uniq.values()];
  }

  function downloadSamplePccmExcel() {
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
    const wb = window.XLSX.utils.book_new();
    const sheet1 = [
      ['STT', 'Họ và tên Giáo viên', 'Môn dạy', 'Các lớp giảng dạy', 'GVCN lớp', 'Số điện thoại'],
      [1, 'Đặng Ngọc Phú', 'Vật lí', '12A1, 12B1, 12C2', '12B1', '09xxxxxxxx'],
      [2, 'Phạm Thị Thúy Hằng', 'Toán học', '12A1, 12A2, 12B1', '12A1', ''],
      [3, 'Nguyễn Thị Ngọc Hiếu', 'Hóa học', '12A2, 12B1, 12B2', '12A2', ''],
      [4, 'Lê Thị Phương', 'GDKT & PL', '12A1, 12B1, 12C1, 12D1', '', '']
    ];
    const sheet2 = [
      ['Lớp', 'GVCN', 'Toán học', 'Vật lí', 'Hóa học', 'Sinh học', 'GDKT & PL', 'Ngữ văn', 'Tiếng Anh'],
      ['12A1', 'Phạm Thị Thúy Hằng', 'Phạm Thị Thúy Hằng', 'Đặng Ngọc Phú', 'Nguyễn Thị Ngọc Hiếu', 'Trần Quang Tuyến', 'Lê Thị Phương', 'Nguyễn Thị Hằng', 'Nguyễn Thị Khoa'],
      ['12B1', 'Đặng Ngọc Phú', 'Phạm Thị Thúy Hằng', 'Đặng Ngọc Phú', 'Nguyễn Thị Ngọc Hiếu', 'Trần Quang Tuyến', 'Lê Thị Phương', 'Nguyễn Thị Hằng', 'Nguyễn Thị Khoa']
    ];
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(sheet1), 'Mau_TheoGiaoVien');
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(sheet2), 'Mau_MaTranLopMon');
    window.XLSX.writeFile(wb, 'Mau_PhanCongChuyenMon_THPT_ChuVanAnA.xlsx');
    NP.toast('Đã tải file Excel mẫu PCCM (gồm cả 2 kiểu bảng)!', 'success');
  }

  // ===================================================================
  // TRUNG TÂM QUẢN TRỊ HỆ SINH THÁI (ADMIN CONTROL CENTER — 4 PHÂN KHU)
  // ===================================================================
  async function renderAdminConsole(container, renderLegacyTeachersFn) {
    const tab = ECO.adminSubTab || 'teachers';
    const pendGv = Number(NP.state?.pendingTeacherCount || 0);

    container.innerHTML = `
      <div class="v68-adm-shell">
        <div class="v68-adm-head">
          <div>
            <div class="v68-adm-title">${NP.icon('crown', 'ico-sm')} Trung tâm Quản trị Hệ sinh thái</div>
            <div class="v68-adm-sub">${NP.esc(ECO.settings.school_name || 'Trường THPT Chu Văn An A')} · Năm học <strong>${NP.esc(ECO.settings.school_year || '2026 - 2027')}</strong> (${NP.esc(ECO.settings.semester || 'HKI')})</div>
          </div>
          <span class="badge badge-teal">Super Admin</span>
        </div>
        <div class="v68-adm-tabs v69-cols-6">
          <button type="button" class="v68-adm-tab ${tab === 'teachers' ? 'active' : ''}" data-atab="teachers">
            ${NP.icon('users', 'ico-sm')}<span>Giáo viên</span>${pendGv ? `<span class="v68-tab-dot">${pendGv}</span>` : ''}
          </button>
          <button type="button" class="v68-adm-tab ${tab === 'pccm' ? 'active' : ''}" data-atab="pccm">
            ${NP.icon('fileText', 'ico-sm')}<span>Phân công CM</span>
          </button>
          <button type="button" class="v68-adm-tab ${tab === 'timetable' ? 'active' : ''}" data-atab="timetable">
            ${NP.icon('calendar', 'ico-sm')}<span>Thời khóa biểu</span>
          </button>
          <button type="button" class="v68-adm-tab ${tab === 'conduct' ? 'active' : ''}" data-atab="conduct">
            ${NP.icon('award', 'ico-sm')}<span>Thi đua Đoàn</span>
          </button>
          <button type="button" class="v68-adm-tab ${tab === 'examops' ? 'active' : ''}" data-atab="examops">
            ${NP.icon('flag', 'ico-sm')}<span>Khảo thí &amp; Mốc</span>
          </button>
          <button type="button" class="v68-adm-tab ${tab === 'codes' ? 'active' : ''}" data-atab="codes">
            ${NP.icon('key', 'ico-sm')}<span>Mã môn</span>
          </button>
          <button type="button" class="v68-adm-tab ${tab === 'calendar' ? 'active' : ''}" data-atab="calendar">
            ${NP.icon('clock', 'ico-sm')}<span>Lịch công tác</span>
          </button>
          <button type="button" class="v68-adm-tab ${tab === 'timeline' ? 'active' : ''}" data-atab="timeline">
            ${NP.icon('fileText', 'ico-sm')}<span>Dòng thời gian</span>
          </button>
          <button type="button" class="v68-adm-tab ${tab === 'adoption' ? 'active' : ''}" data-atab="adoption">
            ${NP.icon('shield', 'ico-sm')}<span>Thống kê ĐN</span>
          </button>
          <button type="button" class="v68-adm-tab ${tab === 'data_hub' ? 'active' : ''}" data-atab="data_hub">
            ${NP.icon('download', 'ico-sm')}<span>Xuất / Nhập</span>
          </button>
          <button type="button" class="v68-adm-tab ${tab === 'saas' ? 'active' : ''}" data-atab="saas">
            ${NP.icon('share', 'ico-sm')}<span>Đối tác SaaS</span>
          </button>
          <button type="button" class="v68-adm-tab ${tab === 'settings' ? 'active' : ''}" data-atab="settings">
            ${NP.icon('settings', 'ico-sm')}<span>Cấu hình</span>
          </button>
        </div>
      </div>
      <div id="v68-adm-body"></div>`;

    container.querySelectorAll('[data-atab]').forEach((b) => {
      b.onclick = () => {
        ECO.adminSubTab = b.dataset.atab;
        renderAdminConsole(container, renderLegacyTeachersFn);
      };
    });

    const body = document.getElementById('v68-adm-body');
    if (tab === 'teachers') {
      if (typeof renderLegacyTeachersFn === 'function') await renderLegacyTeachersFn(body);
    } else if (tab === 'pccm') {
      await renderAdminPccmTab(body);
    } else if (tab === 'timetable') {
      if (NP.TkbConduct?.renderAdminTimetableTab) await NP.TkbConduct.renderAdminTimetableTab(body);
    } else if (tab === 'conduct') {
      if (NP.ConductAnalytics?.renderAdminConductPro) await NP.ConductAnalytics.renderAdminConductPro(body); else if (NP.TkbConduct?.renderAdminConductTab) await NP.TkbConduct.renderAdminConductTab(body);
    } else if (tab === 'examops') {
      if (NP.ExamOps?.renderAdminExamOpsTab) await NP.ExamOps.renderAdminExamOpsTab(body);
    } else if (tab === 'adoption') {
      if (NP.AdoptionAnalytics?.render) await NP.AdoptionAnalytics.render(body, true);
    } else if (tab === 'calendar') {
      if (NP.CalendarTimeline?.renderAdminCalendarTab) await NP.CalendarTimeline.renderAdminCalendarTab(body);
    } else if (tab === 'timeline') {
      if (NP.CalendarTimeline?.renderAuditTimelineView) await NP.CalendarTimeline.renderAuditTimelineView(body);
    } else if (tab === 'data_hub') {
      if (NP.DataSaas?.renderDataExchangeHub) await NP.DataSaas.renderDataExchangeHub(body);
    } else if (tab === 'saas') {
      if (NP.DataSaas?.renderPartnerSaasConsole) await NP.DataSaas.renderPartnerSaasConsole(body);
    } else if (tab === 'codes') {
      renderAdminSubjectCodesTab(body);
    } else {
      renderAdminSettingsTab(body);
    }
  }

  // --- ADMIN TAB 2: PHÂN CÔNG CHUYÊN MÔN ĐA TẦNG ---
  async function renderAdminPccmTab(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Bảng Phân công Chuyên môn...</p></div></div>`;
    try {
      ECO.pccmCache = await NP.rpc('rpc_admin_get_pccm', { p_token: NP.state.session.token }, 12000);
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt bảng Phân công Chuyên môn trên Supabase') : { kind: 'other', title: 'Chưa tải được bảng Phân công Chuyên môn', detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:26px 14px;">
        <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
        <h3>${NP.esc(ce.title)}</h3>
        <p style="max-width:460px; margin:6px auto 12px;">${NP.esc(ce.detail)}</p>
        ${ce.kind === 'session'
          ? `<button type="button" class="btn btn-primary btn-sm" id="btn-pccm-relogin">${NP.icon('play', 'ico-sm')} Đăng nhập lại ngay</button>`
          : `<button type="button" class="btn btn-soft btn-sm" id="btn-pccm-retry">${NP.icon('refresh', 'ico-sm')} Thử lại</button>`}
      </div></div>`;
      const br = document.getElementById('btn-pccm-retry'); if (br) br.onclick = () => renderAdminPccmTab(container);
      const bl = document.getElementById('btn-pccm-relogin'); if (bl) bl.onclick = () => NP.logout?.();
      return;
    }

    const d = ECO.pccmCache || { rows: [], teachers: [], school_year: ECO.settings.school_year, semester: ECO.settings.semester };
    const rows = d.rows || [];
    const teachers = d.teachers || [];
    const classes = [...new Set(rows.map((r) => r.class_code))].sort();
    const subjects = [...new Set(rows.map((r) => r.subject_name))].sort((a, b) => a.localeCompare(b, 'vi'));
    const boundCnt = rows.filter((r) => !!r.teacher_id).length;

    const q = normVi(ECO.pccmSearch);
    const filtered = rows.filter((r) => {
      if (ECO.pccmFilterCls !== 'all' && r.class_code !== ECO.pccmFilterCls) return false;
      if (ECO.pccmFilterSub !== 'all' && r.subject_name !== ECO.pccmFilterSub) return false;
      if (q && !normVi(`${r.class_code} ${r.subject_name} ${r.teacher_name_raw} ${r.bound_teacher_name || ''}`).includes(q)) return false;
      return true;
    });

    container.innerHTML = `
      <div class="v66-kpi-row" style="margin-bottom:10px;">
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('fileText', 'ico-sm')}</span><strong class="v66-kpi-num">${rows.length}</strong></div>
          <div class="v66-kpi-lbl">Lượt phân công</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('check', 'ico-sm')}</span><strong class="v66-kpi-num">${boundCnt}</strong></div>
          <div class="v66-kpi-lbl">Đã gắn TK giáo viên</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('users', 'ico-sm')}</span><strong class="v66-kpi-num">${classes.length}</strong></div>
          <div class="v66-kpi-lbl">Lớp đã phân công</div>
        </div>
      </div>

      <div class="card" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Nạp Bảng Phân công Chuyên môn (${NP.esc(d.school_year)} · ${NP.esc(d.semester)})</strong>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn btn-soft btn-sm" id="btn-pccm-sample">${NP.icon('download', 'ico-sm')} Excel mẫu</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-pccm-autobind" title="Tự khớp tên GV trong bảng PCCM với tài khoản GV đã đăng ký">${NP.icon('refresh', 'ico-sm')} Tự khớp GV</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-pccm-test-ai">${NP.icon('shield', 'ico-sm')} Kiểm tra AI</button>
          </div>
        </div>
        <div class="card-body" style="padding:10px 12px;">
          <!-- V7.1 Pro: Khung Kéo-Thả PCCM trực tiếp ngay trong trang (không bật popup!) -->
          <div class="v71-inline-up" style="margin-bottom:12px;">
            <div class="v65-dz v71-dz-compact" id="pccm-inline-dz" tabindex="0" role="button">
              <input id="pccm-inline-inp" type="file" accept=".xlsx,.xls,.docx,.pdf,.csv,image/*" style="display:none;" />
              <div class="v65-dz-title">${NP.icon('upload', 'ico-sm')} Kéo thả file Phân công Chuyên môn (Excel, Word, PDF, Ảnh chụp) vào đây</div>
              <div class="v65-dz-sub">Tự sửa lỗi OCR PDF scan, tách nhiều môn trong 1 ô &amp; nhận diện GVCN • Hoặc dùng nút <strong>Tạo PCCM từ TKB</strong> ở tab Thời khóa biểu</div>
              <div class="v65-dz-file" id="pccm-inline-file" style="display:none;"></div>
            </div>
            <div id="pccm-inline-pv" style="margin-top:8px;"></div>
          </div>
          <div style="display:flex; gap:7px; flex-wrap:wrap; margin-bottom:10px;">
            <input id="pccm-search-inp" class="form-control" style="flex:1; min-width:150px; height:34px; font-size:12.5px;" placeholder="Tìm tên GV, lớp, môn..." value="${NP.esc(ECO.pccmSearch)}" />
            <select id="pccm-flt-cls" class="form-control" style="width:auto; min-width:105px; height:34px; font-size:12.5px;">
              <option value="all">Tất cả lớp (${classes.length})</option>
              ${classes.map((c) => `<option value="${NP.esc(c)}" ${ECO.pccmFilterCls === c ? 'selected' : ''}>Lớp ${NP.esc(c)}</option>`).join('')}
            </select>
            <select id="pccm-flt-sub" class="form-control" style="width:auto; min-width:120px; height:34px; font-size:12.5px;">
              <option value="all">Tất cả môn (${subjects.length})</option>
              ${subjects.map((s) => `<option value="${NP.esc(s)}" ${ECO.pccmFilterSub === s ? 'selected' : ''}>${NP.esc(s)}</option>`).join('')}
            </select>
          </div>

          ${!filtered.length ? `
            <div class="empty-state" style="padding:22px 10px;">
              <p style="font-size:13px; color:var(--text-muted);">${rows.length ? 'Không có dòng phân công nào khớp bộ lọc.' : 'Chưa nạp Bảng Phân công Chuyên môn. Bấm <strong>Nạp File / Ảnh PCCM</strong> để tải Excel, Word, PDF hoặc ảnh chụp bảng phân công.'}</p>
            </div>
          ` : `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Lớp</th><th>Môn học</th><th>Tên GV trong PCCM</th><th>Tài khoản gắn kết</th></tr></thead>
                <tbody>
                  ${filtered.slice(0, 120).map((r) => `
                    <tr>
                      <td><strong class="code-mono">${NP.esc(r.class_code)}</strong>${r.is_homeroom ? ' <span class="badge badge-warm" style="font-size:9.5px;">GVCN</span>' : ''}</td>
                      <td><span class="badge badge-teal">${NP.esc(r.subject_name)}</span></td>
                      <td><div style="display:flex; align-items:center; gap:5px;"><strong>${NP.esc(r.teacher_name_raw)}</strong><button type="button" class="btn-icon" data-edit-pccm="${r.id}" title="Chạm sửa trực tiếp tên GV / môn / GVCN" style="width:24px; height:24px; padding:0;">${NP.icon('edit', 'ico-sm')}</button></div>${r.teacher_phone ? `<div style="font-size:11px; color:var(--text-muted);">${NP.esc(r.teacher_phone)}</div>` : ''}</td>
                      <td>
                        <select class="form-control" data-bind-row="${r.id}" style="height:30px; padding:2px 6px; font-size:12px; min-width:155px; border-color:${r.teacher_id ? '#10B981' : '#F59E0B'};">
                          <option value="">-- Chưa gắn tài khoản --</option>
                          ${teachers.map((t) => `<option value="${t.id}" ${t.id === r.teacher_id ? 'selected' : ''}>${NP.esc(t.full_name)} (${NP.esc(t.subject_specialty || 'GV')})</option>`).join('')}
                        </select>
                      </td>
                    </tr>`).join('')}
                </tbody>
              </table>
              ${filtered.length > 120 ? `<div style="padding:8px; font-size:11.8px; color:var(--text-muted); text-align:center;">Đang hiển thị 120/${filtered.length} dòng đầu tiên — dùng bộ lọc Lớp hoặc Môn để xem chi tiết.</div>` : ''}
            </div>
          `}
        </div>
      </div>`;

    document.getElementById('btn-pccm-sample').onclick = downloadSamplePccmExcel;
    const bPccmAiTest = document.getElementById('btn-pccm-test-ai');
    if (bPccmAiTest && NP.ExamOps?.testVaultConnection) bPccmAiTest.onclick = NP.ExamOps.testVaultConnection;

    (() => {
      const dz = document.getElementById('pccm-inline-dz'), inp = document.getElementById('pccm-inline-inp');
      const dzF = document.getElementById('pccm-inline-file'), pv = document.getElementById('pccm-inline-pv');
      if (!dz || !inp) return;
      let parsedRows = [], lastFile = null, lastRaw = '', srcLbl = 'Offline <0,5s';

      const runAi = async () => {
        if (!lastFile) return;
        pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>AI (Gemini 3.5 Flash-Lite) đang đọc Bảng PCCM từ <strong>${NP.esc(lastFile.name)}</strong>...</div></div>`;
        try {
          parsedRows = await parsePccmWithAI(lastFile, lastRaw);
          srcLbl = 'AI Vision V7.1';
          renderPv();
        } catch (err) { pv.innerHTML = `<div class="info-banner danger"><strong>Lỗi đọc AI:</strong> ${NP.esc(err.message)}</div>`; }
      };

      const renderPv = () => {
        if (!parsedRows.length) {
          pv.innerHTML = `<div class="info-banner warm" style="align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
            <div>File PDF scan có lớp chữ bị mờ — bấm nút bên phải để AI Vision đọc trực tiếp bằng hình ảnh nét cao.</div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-pccmi-ai">Đọc PCCM bằng AI (Miễn phí)</button>
          </div>`;
          document.getElementById('btn-pccmi-ai').onclick = runAi;
          return;
        }
        const clsSet = [...new Set(parsedRows.map((x) => x.class_code))];
        const gvSet = [...new Set(parsedRows.map((x) => x.teacher_name))];
        pv.innerHTML = `
          <div class="info-banner success" style="margin-bottom:8px; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;">
            <div>✓ Đã đọc <strong>${parsedRows.length} phân công</strong> (${clsSet.length} lớp · ${gvSet.length} GV) • ${NP.esc(srcLbl)}</div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-pccmi-ai-re">↻ Đọc AI</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-pccmi-save">${NP.icon('check', 'ico-sm')} Lưu &amp; Tự khớp GV</button>
            </div>
          </div>
          <div class="table-wrap" style="max-height:175px; overflow-y:auto; border:1px solid var(--border); border-radius:10px;">
            <table class="data-table"><thead><tr><th>Lớp</th><th>Môn học</th><th>Họ tên Giáo viên</th><th>GVCN</th></tr></thead><tbody>
              ${parsedRows.slice(0, 50).map((r) => `<tr><td class="code-mono"><strong>${NP.esc(r.class_code)}</strong></td><td>${NP.esc(r.subject_name)}</td><td><strong>${NP.esc(r.teacher_name)}</strong></td><td>${r.is_homeroom ? '✓ GVCN' : ''}</td></tr>`).join('')}
            </tbody></table>
          </div>`;
        document.getElementById('btn-pccmi-ai-re').onclick = runAi;
        document.getElementById('btn-pccmi-save').onclick = async () => {
          const btn = document.getElementById('btn-pccmi-save');
          btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
          try {
            const res = await NP.rpc('rpc_admin_save_pccm', {
              p_token: NP.state.session.token,
              p_school_year: ECO.settings.school_year || '2026 - 2027',
              p_semester: ECO.settings.semester || 'HKI',
              p_mode: 'merge', p_rows: parsedRows
            }, 22000);
            NP.toast(res.message || `Đã lưu ${parsedRows.length} phân công chuyên môn!`, 'success');
            NP.CalendarTimeline?.logAudit?.('pccm', 'teacher', `Cập nhật Bảng Phân công Chuyên môn (${ECO.settings.semester || 'HKI'})`, `Đã nạp & tự khớp ${parsedRows.length} phân công giảng dạy cho ${clsSet.length} lớp (${gvSet.length} GV).`, { count: parsedRows.length, classes: clsSet.length, teachers: gvSet.length });
            await loadBootstrap(true);
            renderAdminPccmTab(container);
          } catch (err) { NP.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Lưu & Tự khớp GV'; }
        };
      };

      const handle = async (f) => {
        if (!f) return;
        lastFile = f; lastRaw = ''; parsedRows = [];
        dz.classList.add('has-file'); dzF.style.display = 'inline-flex';
        dzF.innerHTML = `<span class="badge badge-teal">PCCM</span><strong>${NP.esc(f.name)}</strong><span class="v65-dz-chg">Đổi tệp</span>`;
        pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>Đang đọc bảng phân công từ <strong>${NP.esc(f.name)}</strong>...</div></div>`;
        try {
          const res = await parsePccmFromFile(f);
          lastRaw = res.rawText || '';
          if (res.isImage) return runAi();
          parsedRows = res.rows || [];
          srcLbl = 'Offline <0,5s';
          renderPv();
        } catch (err) { pv.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`; }
      };

      dz.onclick = () => inp.click();
      inp.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handle(f); };
      ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); }));
      ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); }));
      dz.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) handle(f); });
    })();
    document.getElementById('btn-pccm-autobind').onclick = async () => {
      try {
        const r = await NP.rpc('rpc_admin_auto_bind_pccm', { p_token: NP.state.session.token });
        NP.toast(`Đã tự động khớp thêm ${r.bound_count || 0} phân công với tài khoản GV!`, 'success');
        await loadBootstrap(true);
        renderAdminPccmTab(container);
      } catch (err) { NP.toast(err.message, 'error'); }
    };

    const sInp = document.getElementById('pccm-search-inp');
    sInp.oninput = () => { ECO.pccmSearch = sInp.value; renderAdminPccmTab(container); };
    document.getElementById('pccm-flt-cls').onchange = (e) => { ECO.pccmFilterCls = e.target.value; renderAdminPccmTab(container); };
    document.getElementById('pccm-flt-sub').onchange = (e) => { ECO.pccmFilterSub = e.target.value; renderAdminPccmTab(container); };

    container.querySelectorAll('[data-edit-pccm]').forEach((b) => { b.onclick = () => { const rowObj = rows.find((x) => x.id === b.dataset.editPccm); if (rowObj && NP.SpotlightV75?.openInlineEditPccmModal) NP.SpotlightV75.openInlineEditPccmModal(rowObj, () => renderAdminPccmTab(container)); }; });
    container.querySelectorAll('[data-bind-row]').forEach((sel) => {
      sel.onchange = async () => {
        try {
          await NP.rpc('rpc_admin_bind_pccm_row', {
            p_token: NP.state.session.token,
            p_row_id: sel.dataset.bindRow,
            p_teacher_id: sel.value || null
          });
          sel.style.borderColor = sel.value ? '#10B981' : '#F59E0B';
          NP.toast('Đã cập nhật liên kết giáo viên!', 'success');
          loadBootstrap(true).catch(() => {});
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });
  }

  function openPccmImportModal(onSaved) {
    let parsedRows = [];
    let lastFile = null;
    let lastRawText = '';
    let srcLabel = 'Offline <0,5s';

    NP.openModal({
      title: 'Nạp Bảng Phân công Chuyên môn Đa Tầng',
      icon: 'upload',
      size: 'lg',
      bodyHtml: `
        <div class="v65-dz" id="pccm-dropzone" tabindex="0" role="button">
          <input id="pccm-file-inp" type="file" accept=".xlsx,.xls,.docx,.pdf,.csv,image/*" style="display:none;" />
          <div class="v65-dz-ico">${NP.icon('upload', 'ico-lg')}</div>
          <div class="v65-dz-title">Kéo thả file PCCM vào đây hoặc bấm để chọn</div>
          <div class="v65-dz-sub">Hỗ trợ mọi kiểu bảng (theo Giáo viên hoặc Ma trận 25 Lớp × Môn): <strong>Excel</strong>, <strong>Word</strong>, <strong>PDF</strong> &amp; <strong>Ảnh chụp Zalo</strong> • Dán nhanh ảnh bằng <strong>Ctrl+V / Cmd+V</strong></div>
          <div class="v65-dz-file" id="pccm-dz-file" style="display:none;"></div>
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin:10px 0;">
          <div style="display:flex; gap:12px; flex-wrap:wrap;">
            <label style="display:inline-flex; align-items:center; gap:5px; font-size:12.5px; font-weight:700; cursor:pointer;"><input type="radio" name="pccm-mode" value="merge" checked /> Gộp bổ sung vào PCCM hiện có</label>
            <label style="display:inline-flex; align-items:center; gap:5px; font-size:12.5px; font-weight:700; cursor:pointer;"><input type="radio" name="pccm-mode" value="replace" /> Thay thế toàn bộ PCCM học kì này</label>
          </div>
          <button type="button" class="btn btn-soft btn-sm" id="btn-pccm-dl-s">${NP.icon('download', 'ico-sm')} Tải Excel mẫu</button>
        </div>
        <div id="pccm-preview"></div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button><button type="button" class="btn btn-primary btn-sm" id="btn-pccm-save" disabled>${NP.icon('check', 'ico-sm')} Lưu &amp; Tự khớp Giáo viên</button>`
    });

    document.getElementById('btn-pccm-dl-s').onclick = downloadSamplePccmExcel;
    const dz = document.getElementById('pccm-dropzone');
    const inp = document.getElementById('pccm-file-inp');
    const dzF = document.getElementById('pccm-dz-file');
    const pv = document.getElementById('pccm-preview');
    const saveBtn = document.getElementById('btn-pccm-save');

    const runAi = async () => {
      if (!lastFile) return;
      saveBtn.disabled = true;
      pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>AI (Gemini 3.5 Flash-Lite) đang đọc Bảng Phân công Chuyên môn từ <strong>${NP.esc(lastFile.name)}</strong> (~5–10 giây)...</div></div>`;
      try {
        parsedRows = await parsePccmWithAI(lastFile, lastRawText);
        srcLabel = 'AI Vision (3.5 Flash-Lite)';
        renderPv();
      } catch (err) {
        pv.innerHTML = `<div class="info-banner danger"><div><strong>Lỗi đọc AI:</strong> ${NP.esc(err.message)}</div></div>`;
      }
    };

    const renderPv = () => {
      if (!parsedRows.length) {
        saveBtn.disabled = true;
        pv.innerHTML = `<div class="info-banner warm" style="align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <div>Chưa tách được dòng phân công nào bằng bộ đọc Offline (có thể file là PDF scan hoặc bố cục đặc biệt).</div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-pccm-ai-go">${NP.icon('play', 'ico-sm')} Đọc PCCM bằng AI (Miễn phí)</button>
        </div>`;
        const ba = document.getElementById('btn-pccm-ai-go');
        if (ba) ba.onclick = runAi;
        return;
      }
      const clsSet = [...new Set(parsedRows.map((x) => x.class_code))];
      const subSet = [...new Set(parsedRows.map((x) => x.subject_name))];
      const gvSet = [...new Set(parsedRows.map((x) => x.teacher_name))];
      pv.innerHTML = `
        <div class="info-banner success" style="margin-bottom:8px; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;">
          <div>✓ Đã đọc <strong>${parsedRows.length} phân công</strong> (${clsSet.length} lớp · ${subSet.length} môn · ${gvSet.length} giáo viên) • Nguồn: <strong>${NP.esc(srcLabel)}</strong></div>
          <button type="button" class="btn btn-outline btn-sm" id="btn-pccm-ai-re" style="font-size:11.5px; padding:4px 8px;">↻ Đọc lại bằng AI</button>
        </div>
        <div class="table-wrap" style="max-height:210px; overflow-y:auto; border:1px solid var(--border); border-radius:10px;">
          <table class="data-table">
            <thead><tr><th>Lớp</th><th>Môn học</th><th>Giáo viên</th><th>GVCN</th></tr></thead>
            <tbody>
              ${parsedRows.slice(0, 60).map((r) => `<tr><td class="code-mono"><strong>${NP.esc(r.class_code)}</strong></td><td>${NP.esc(r.subject_name)}</td><td>${NP.esc(r.teacher_name)}</td><td>${r.is_homeroom ? '✓ GVCN' : ''}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>`;
      saveBtn.disabled = false;
      const bRe = document.getElementById('btn-pccm-ai-re');
      if (bRe) bRe.onclick = runAi;
    };

    const handleFile = async (f) => {
      if (!f) return;
      lastFile = f; lastRawText = ''; parsedRows = [];
      dz.classList.add('has-file');
      dzF.style.display = 'inline-flex';
      dzF.innerHTML = `<span class="badge badge-teal">PCCM</span><strong>${NP.esc(f.name)}</strong><span class="v65-dz-chg">Đổi tệp</span>`;
      pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>Đang đọc bảng phân công từ <strong>${NP.esc(f.name)}</strong>...</div></div>`;
      saveBtn.disabled = true;
      try {
        const res = await parsePccmFromFile(f);
        lastRawText = res.rawText || '';
        if (res.isImage) return runAi();
        parsedRows = res.rows || [];
        srcLabel = 'Offline <0,5s';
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
      if (!document.getElementById('pccm-dropzone')) { window.removeEventListener('paste', onPaste); return; }
      const items = e.clipboardData?.items || [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type?.startsWith('image/')) {
          const bl = items[i].getAsFile();
          if (bl) { e.preventDefault(); handleFile(new File([bl], `Anh_PCCM_${Date.now()}.png`, { type: bl.type || 'image/png' })); break; }
        }
      }
    };
    window.addEventListener('paste', onPaste);

    saveBtn.onclick = async () => {
      if (!parsedRows.length) return;
      const mode = document.querySelector('input[name="pccm-mode"]:checked')?.value || 'merge';
      saveBtn.disabled = true; saveBtn.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
      try {
        const res = await NP.rpc('rpc_admin_save_pccm', {
          p_token: NP.state.session.token,
          p_school_year: ECO.settings.school_year || '2026 - 2027',
          p_semester: ECO.settings.semester || 'HKI',
          p_mode: mode,
          p_rows: parsedRows
        }, 20000);
        window.removeEventListener('paste', onPaste);
        NP.closeModal();
        NP.toast(res.message || `Đã lưu ${parsedRows.length} phân công chuyên môn!`, 'success');
        await loadBootstrap(true);
        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        NP.toast(err.message, 'error');
        saveBtn.disabled = false; saveBtn.textContent = 'Lưu & Tự khớp Giáo viên';
      }
    };
  }

  // --- ADMIN TAB 3: BẢNG MÃ MÔN 2 CHỮ SỐ CHUẨN BỘ GD&ĐT ---
  function renderAdminSubjectCodesTab(container) {
    const list = ECO.subjectCatalog.length ? ECO.subjectCatalog : DEFAULT_SUBJECT_CATALOG;
    container.innerHTML = `
      <div class="card">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <div>
            <strong>Bảng quy ước Đầu mã đề 2 chữ số theo Môn (Bộ GD&amp;ĐT)</strong>
            <div style="font-size:11.8px; color:var(--text-sub); margin-top:2px;">Khi giáo viên mở Chấm OMR hoặc Đảo đề, hệ thống tự điền đúng dải mã theo môn (VD: Vật lí <strong>0201–0204</strong>, GDKT&amp;PL <strong>0501–0504</strong>).</div>
          </div>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn btn-outline btn-sm" id="btn-sc-reset">Mặc định Bộ GD</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-sc-save">${NP.icon('save', 'ico-sm')} Lưu bảng mã</button>
          </div>
        </div>
        <div class="card-body" style="padding:10px 12px;">
          <div class="v68-code-grid">
            ${list.map((c, idx) => `
              <div class="v68-code-row">
                <span class="v67-sb-dot" style="background:${NP.esc(c.color_hex || '#07A4B5')}; width:26px; height:26px; font-size:10.5px;">${NP.esc(c.short_code || 'MH')}</span>
                <div style="flex:1; min-width:0;">
                  <div style="font-size:13px; font-weight:800; color:var(--text-main);">${NP.esc(c.subject_name)}</div>
                  <div style="font-size:11px; color:var(--text-muted);" id="sc-pv-${idx}">Dải mẫu: <span class="code-mono">${NP.esc(c.code_prefix)}01 → ${NP.esc(c.code_prefix)}04</span></div>
                </div>
                <input type="text" class="form-control code-mono" data-sc-idx="${idx}" value="${NP.esc(c.code_prefix)}" maxlength="2" inputmode="numeric" style="width:54px; height:32px; text-align:center; font-weight:900; padding:2px;" />
              </div>`).join('')}
          </div>
        </div>
      </div>`;

    container.querySelectorAll('[data-sc-idx]').forEach((inp) => {
      inp.oninput = () => {
        const v = inp.value.replace(/\D/g, '').slice(0, 2);
        inp.value = v;
        const p = v.padStart(2, '0');
        const pv = document.getElementById(`sc-pv-${inp.dataset.scIdx}`);
        if (pv) pv.innerHTML = `Dải mẫu: <span class="code-mono">${p}01 → ${p}04</span>`;
      };
    });

    document.getElementById('btn-sc-reset').onclick = () => {
      ECO.subjectCatalog = DEFAULT_SUBJECT_CATALOG.map((x) => Object.assign({}, x));
      renderAdminSubjectCodesTab(container);
      NP.toast('Đã khôi phục bộ đầu mã mặc định — bấm Lưu bảng mã để áp dụng toàn trường.', 'info');
    };

    document.getElementById('btn-sc-save').onclick = async () => {
      const btn = document.getElementById('btn-sc-save');
      const nextItems = list.map((c, idx) => {
        const raw = document.querySelector(`[data-sc-idx="${idx}"]`)?.value || c.code_prefix;
        const pref = raw.replace(/\D/g, '').padStart(2, '0').slice(0, 2);
        return Object.assign({}, c, { code_prefix: pref });
      });
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
      try {
        const res = await NP.rpc('rpc_admin_save_subject_catalog', { p_token: NP.state.session.token, p_items: nextItems });
        ECO.subjectCatalog = nextItems;
        saveCache();
        NP.toast(res.message || 'Đã lưu bảng mã môn thành công!', 'success');
      } catch (err) {
        NP.toast(err.message, 'error');
      } finally {
        btn.disabled = false; btn.innerHTML = `${NP.icon('save', 'ico-sm')} Lưu bảng mã`;
      }
    };
  }

  // --- ADMIN TAB 4: CẤU HÌNH HỆ SINH THÁI & CÔNG TẮC TÍNH NĂNG (FEATURE FLAGS) ---
  function renderAdminSettingsTab(container) {
    const s = ECO.settings || {};
    const f = s.feature_flags || {};
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <strong>Cấu hình Hệ sinh thái, Thông báo Toàn trường &amp; Công tắc Tính năng</strong>
        </div>
        <div class="card-body">
          <div class="form-grid-3">
            <div class="form-group"><label class="form-label">Tên trường hiển thị</label><input id="ec-sname" class="form-control" value="${NP.esc(s.school_name || 'Trường THPT Chu Văn An A')}" /></div>
            <div class="form-group"><label class="form-label">Năm học</label><input id="ec-year" class="form-control" value="${NP.esc(s.school_year || '2026 - 2027')}" /></div>
            <div class="form-group"><label class="form-label">Học kì hiện hành</label>
              <select id="ec-sem" class="form-control">
                <option value="HKI" ${(s.semester || 'HKI') === 'HKI' ? 'selected' : ''}>Học kì I (HKI)</option>
                <option value="HKII" ${s.semester === 'HKII' ? 'selected' : ''}>Học kì II (HKII)</option>
                <option value="CA_NAM" ${s.semester === 'CA_NAM' ? 'selected' : ''}>Cả năm học</option>
              </select>
            </div>
          </div>

          <div class="form-group">
            <label style="display:inline-flex; align-items:center; gap:7px; font-weight:800; font-size:13px; cursor:pointer; margin-bottom:6px;">
              <input type="checkbox" id="ec-ann-on" ${s.announcement_active ? 'checked' : ''} /> Hiển thị Thông báo ghim toàn trường (trên Cổng 1.045 Học sinh)
            </label>
            <textarea id="ec-ann-txt" class="form-control" rows="2" placeholder="VD: Lịch kiểm tra Cuối HKI bắt đầu từ ngày 05/01/2027. Các em nhớ kiểm tra đúng SBD 8 chữ số!">${NP.esc(s.announcement_text || '')}</textarea>
          </div>

          <div style="padding:10px 12px; border-radius:12px; background:var(--bg-main); border:1px solid var(--border); margin-bottom:12px;">
            <div style="font-size:12.5px; font-weight:800; color:var(--primary-hover); margin-bottom:8px;">Đồng hồ Đếm ngược Kỳ thi nổi bật (tự chia riêng theo Khối lớp):</div>
            <div class="form-grid-2">
              <div class="form-group"><label class="form-label">Khối 12 — Tiêu đề kỳ thi</label><input id="ec-cd-title" class="form-control" value="${NP.esc(s.countdown_title || '')}" placeholder="VD: Kỳ thi Tốt nghiệp THPT 2027" /></div>
              <div class="form-group"><label class="form-label">Khối 12 — Ngày thi</label><input id="ec-cd-date" class="form-control" type="date" value="${NP.esc(s.countdown_date || '')}" /></div>
            </div>
            <div class="form-grid-2">
              <div class="form-group" style="margin-bottom:0;"><label class="form-label">Khối 10 &amp; 11 — Tiêu đề kiểm tra (Giữa kì / Cuối kì)</label><input id="ec-cd1011-title" class="form-control" value="${NP.esc(s.countdown_1011_title || '')}" placeholder="VD: Kiểm tra Giữa học kì II — 2027" /></div>
              <div class="form-group" style="margin-bottom:0;"><label class="form-label">Khối 10 &amp; 11 — Ngày kiểm tra</label><input id="ec-cd1011-date" class="form-control" type="date" value="${NP.esc(s.countdown_1011_date || '')}" /></div>
            </div>
          </div>

          <div style="padding:10px 12px; border-radius:12px; background:var(--bg-main); border:1px solid var(--border); margin-bottom:12px;">
            <div style="font-size:12.5px; font-weight:800; color:var(--primary-hover); margin-bottom:8px;">Công tắc bật / tắt tính năng toàn trường (không cần sửa mã nguồn):</div>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:8px; font-size:12.5px;">
              <label style="display:flex; align-items:center; gap:7px; cursor:pointer;"><input type="checkbox" id="ec-fl-fb" ${f.score_feedback !== false ? 'checked' : ''} /> Cho phép HS gửi Phản hồi điểm đến GVBM</label>
              <label style="display:flex; align-items:center; gap:7px; cursor:pointer;"><input type="checkbox" id="ec-fl-calc" ${f.target_calc !== false ? 'checked' : ''} /> Bật Công cụ tính điểm mục tiêu TT22</label>
              <label style="display:flex; align-items:center; gap:7px; cursor:pointer;"><input type="checkbox" id="ec-fl-pccm" ${f.auto_sync_pccm !== false ? 'checked' : ''} /> Tự động đồng bộ lớp dạy theo PCCM khi GV đăng nhập</label>
              <label style="display:flex; align-items:center; gap:7px; cursor:pointer;"><input type="checkbox" id="ec-fl-cd" ${f.show_countdown !== false ? 'checked' : ''} /> Hiện đồng hồ đếm ngược kỳ thi trên Cổng HS</label>
              <label style="display:flex; align-items:center; gap:7px; cursor:pointer;"><input type="checkbox" id="ec-fl-tt" ${f.timetable !== false ? 'checked' : ''} /> Bật Thời khóa biểu 25 lớp trên Cổng Học sinh</label>
              <label style="display:flex; align-items:center; gap:7px; cursor:pointer;"><input type="checkbox" id="ec-fl-cd2" ${f.conduct_hub !== false ? 'checked' : ''} /> Bật Thi đua Chi đoàn &amp; Khiếu nại trên Cổng Học sinh</label>
            </div>
          </div>

          <div style="padding:10px 12px; border-radius:12px; background:var(--bg-main); border:1px solid var(--border); margin-bottom:12px;">
            <div style="font-size:12.5px; font-weight:800; color:var(--primary-hover); margin-bottom:8px;">Lịch Khung 35 Tuần Năm học &amp; Cổng Thi đua Chi đoàn gốc (V8.0):</div>
            <div class="form-grid-2">
              <div class="form-group" style="margin-bottom:0;"><label class="form-label">Thứ 2 của Tuần 1 năm học (chuẩn vnEdu: 07/09/2026)</label><input id="ec-w1-date" class="form-control" type="date" value="${NP.esc(String(s.week1_start_date || '2026-09-07').slice(0, 10))}" /></div>
              <div class="form-group" style="margin-bottom:0;"><label class="form-label">Đường link trang Thi đua Chi đoàn gốc (mở từ nút SVG trên đồ thị)</label><input id="ec-doan-url" class="form-control" type="url" value="${NP.esc(s.doan_portal_url || 'https://script.google.com/macros/s/AKfycbyva-bKyTZne9bCjjFqT-T00N4spYTqDqEH5iaoF4eSOXVxoqWOa8iILPC-Zi76u4ZCxg/exec')}" placeholder="https://..." /></div>
            </div>
          </div>

          <button type="button" class="btn btn-primary btn-sm" id="btn-ec-save">${NP.icon('save', 'ico-sm')} Lưu &amp; Áp dụng toàn trường</button>
        </div>
      </div>
      <div id="v75-custom-fields-slot"></div>`;

    if (NP.SpotlightV75?.renderCustomFieldsManagerCard) NP.SpotlightV75.renderCustomFieldsManagerCard(document.getElementById('v75-custom-fields-slot'));
    document.getElementById('btn-ec-save').onclick = async () => {
      const btn = document.getElementById('btn-ec-save');
      const payload = {
        school_name: document.getElementById('ec-sname').value.trim() || 'Trường THPT Chu Văn An A',
        school_year: document.getElementById('ec-year').value.trim() || '2026 - 2027',
        semester: document.getElementById('ec-sem').value || 'HKI',
        announcement_active: !!document.getElementById('ec-ann-on').checked,
        announcement_text: document.getElementById('ec-ann-txt').value.trim(),
        countdown_title: document.getElementById('ec-cd-title').value.trim(),
        countdown_date: document.getElementById('ec-cd-date').value || '',
        countdown_1011_title: (document.getElementById('ec-cd1011-title')?.value || '').trim(),
        countdown_1011_date: document.getElementById('ec-cd1011-date')?.value || '',
        feature_flags: {
          score_feedback: !!document.getElementById('ec-fl-fb').checked,
          target_calc: !!document.getElementById('ec-fl-calc').checked,
          subject_grid: true,
          auto_sync_pccm: !!document.getElementById('ec-fl-pccm').checked,
          show_countdown: !!document.getElementById('ec-fl-cd').checked,
          timetable: !!document.getElementById('ec-fl-tt')?.checked,
          conduct_hub: !!document.getElementById('ec-fl-cd2')?.checked
        }
      };
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
      try {
        const res = await NP.rpc('rpc_admin_save_system_settings', { p_token: NP.state.session.token, p_payload: payload });
        ECO.settings = Object.assign({}, ECO.settings, payload);
        saveCache();
        await NP.rpc('rpc_admin_save_v80_school_extras', {
          p_token: NP.state.session.token,
          p_week1_start_date: document.getElementById('ec-w1-date')?.value || null,
          p_doan_portal_url: document.getElementById('ec-doan-url')?.value?.trim() ?? ''
        }, 8000).catch(() => {});
        NP.toast(res.message || 'Đã lưu cấu hình Hệ sinh thái!', 'success');
      } catch (err) {
        NP.toast(err.message, 'error');
      } finally {
        btn.disabled = false; btn.innerHTML = `${NP.icon('save', 'ico-sm')} Lưu &amp; Áp dụng toàn trường`;
      }
    };
  }

  // ===================================================================
  // HỘP THƯ PHẢN HỒI ĐIỂM SỐ — PHÍA HỌC SINH & PHÍA GIÁO VIÊN BỘ MÔN
  // ===================================================================
  function openStudentFeedbackModal(opts = {}) {
    if (!getFlag('score_feedback', true)) {
      return NP.toast('Nhà trường đang tạm khóa tính năng gửi phản hồi điểm số.', 'info');
    }
    const subj = normalizeSubjectName(opts.subject_name) || opts.subject_name || 'Vật lí';
    const assign = (ECO.classAssignments || []).find((a) => normVi(a.subject_name) === normVi(subj));
    const targetTeacherName = opts.teacher_name || assign?.teacher_name || 'Giáo viên bộ môn';
    const targetTeacherId = opts.teacher_id || assign?.teacher_id || '';
    const titleVal = opts.assessment_title || `Trao đổi điểm môn ${subj}`;
    const scoreDisp = opts.score_display || '';

    NP.openModal({
      title: `Phản hồi điểm số — Môn ${subj}`,
      icon: 'edit',
      bodyHtml: `
        <div class="info-banner teal" style="margin-bottom:10px; font-size:12.5px;">
          ${NP.icon('user', 'ico-sm')}
          <div>Người nhận: <strong>Thầy/Cô ${NP.esc(targetTeacherName)}</strong> (GVBM ${NP.esc(subj)} · Lớp ${NP.esc(NP.state?.session?.user?.class_code || '')})</div>
        </div>
        <div class="form-group">
          <label class="form-label">Đợt kiểm tra / Nội dung liên quan</label>
          <input id="sfb-title" class="form-control" value="${NP.esc(titleVal)}" ${opts.lockTitle ? 'readonly' : ''} />
        </div>
        ${scoreDisp ? `<div style="font-size:12px; color:var(--text-sub); margin:-4px 0 8px;">Điểm hiện tại: <strong>${NP.esc(scoreDisp)}</strong>${opts.exam_code ? ` · Mã đề: <strong class="code-mono">${NP.esc(opts.exam_code)}</strong>` : ''}</div>` : ''}
        <div class="form-group">
          <label class="form-label">Lời nhắn gửi Thầy/Cô (ngắn gọn, lễ phép, tối đa 500 ký tự) *</label>
          <textarea id="sfb-msg" class="form-control" rows="4" maxlength="500" placeholder="VD: Thưa thầy/cô, ở câu 8 Phần I em có tô đáp án B nhưng trên phiếu máy đọc bị mờ, nhờ thầy/cô xem giúp em ạ."></textarea>
        </div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button type="button" class="btn btn-primary btn-sm" id="btn-sfb-send">${NP.icon('check', 'ico-sm')} Gửi Thầy/Cô</button>`
    });

    document.getElementById('btn-sfb-send').onclick = async () => {
      const msg = (document.getElementById('sfb-msg')?.value || '').trim();
      const title = (document.getElementById('sfb-title')?.value || '').trim();
      if (msg.length < 5) return NP.toast('Em hãy ghi rõ câu hỏi (tối thiểu 5 ký tự) nhé.', 'warn');
      const btn = document.getElementById('btn-sfb-send');
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang gửi...`;
      try {
        const res = await NP.rpc('rpc_student_submit_score_feedback', {
          p_token: NP.state.session.token,
          p_payload: {
            subject_name: subj,
            teacher_id: targetTeacherId || null,
            teacher_name: targetTeacherName,
            assessment_kind: opts.assessment_kind || 'omr',
            assessment_id: opts.assessment_id || '',
            assessment_title: title,
            exam_code: opts.exam_code || '',
            score_display: scoreDisp,
            student_message: msg
          }
        });
        NP.closeModal();
        NP.toast(res.message || 'Đã gửi phản hồi thành công!', 'success');
        await loadBootstrap(true);
        if (typeof opts.onSent === 'function') opts.onSent();
      } catch (err) {
        NP.toast(err.message, 'error');
        btn.disabled = false; btn.innerHTML = `${NP.icon('check', 'ico-sm')} Gửi Thầy/Cô`;
      }
    };
  }

  function renderStudentFeedbackListHtml(subjectName) {
    const nSub = normVi(subjectName);
    const list = (ECO.myFeedbacks || []).filter((f) => !subjectName || normVi(f.subject_name) === nSub);
    if (!list.length) {
      return `<div class="empty-state" style="padding:18px 10px;"><p style="font-size:12.5px; color:var(--text-muted);">Em chưa gửi phản hồi điểm số nào cho môn ${NP.esc(subjectName || 'này')}. Nếu có thắc mắc về bài chấm, hãy bấm nút <strong>Gửi thắc mắc cho GVBM</strong> ở trên nhé.</p></div>`;
    }
    const stMap = {
      pending: { cls: 'badge-warm', txt: 'Đang chờ GVBM xem' },
      reviewed_keep: { cls: 'badge-teal', txt: 'Đã rà soát · Giữ nguyên điểm' },
      reviewed_adjusted: { cls: 'badge-success', txt: 'Đã điều chỉnh lại điểm' }
    };
    return `<div style="display:flex; flex-direction:column; gap:8px;">
      ${list.map((f) => {
        const st = stMap[f.status] || stMap.pending;
        return `<div class="v68-fb-card">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; margin-bottom:5px;">
            <strong style="font-size:13px; color:var(--text-main);">${NP.esc(f.assessment_title)}</strong>
            <span class="badge ${st.cls}" style="font-size:10.5px;">${st.txt}</span>
          </div>
          <div style="font-size:11.5px; color:var(--text-muted); margin-bottom:5px;">Gửi Thầy/Cô <strong>${NP.esc(f.teacher_name || 'GVBM')}</strong>${f.score_display ? ` · Điểm: <strong>${NP.esc(f.score_display)}</strong>` : ''} · ${NP.fmtDateTime(f.created_at)}</div>
          <div class="v68-fb-q">“${NP.esc(f.student_message)}”</div>
          ${f.teacher_reply ? `<div class="v68-fb-a"><strong>Phản hồi của Thầy/Cô:</strong> ${NP.esc(f.teacher_reply)}</div>` : ''}
        </div>`;
      }).join('')}
    </div>`;
  }

  async function renderTeacherFeedbackInbox(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải hộp thư phản hồi điểm từ học sinh...</p></div></div>`;
    let items = [];
    try {
      const res = await NP.rpc('rpc_teacher_list_score_feedback', { p_token: NP.state.session.token, p_status: 'all' }, 12000);
      items = res.items || [];
      ECO.pendingFeedbackCount = items.filter((x) => x.status === 'pending').length;
      updateFeedbackBadgeUI();
    } catch (err) {
      container.innerHTML = `<div class="card"><div class="empty-state">
        <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
        <h3>Chưa kích hoạt Hộp thư Phản hồi Điểm</h3>
        <p style="max-width:440px; margin:6px auto 12px;">${NP.esc(err.message || 'Hãy chạy tệp SQL V6.8 trên Supabase SQL Editor.')}</p>
      </div></div>`;
      return;
    }

    const pendCnt = items.filter((x) => x.status === 'pending').length;
    const repCnt = items.length - pendCnt;
    const list = ECO.fbFilter === 'pending'
      ? items.filter((x) => x.status === 'pending')
      : (ECO.fbFilter === 'replied' ? items.filter((x) => x.status !== 'pending') : items);

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Phản hồi điểm số từ Học sinh</h1>
          <p class="page-sub">Chỉ hiển thị câu hỏi được định tuyến đúng tới lớp &amp; môn thầy/cô phụ trách theo PCCM.</p>
        </div>
        <div class="toolbar-right">
          <button type="button" class="btn btn-outline btn-sm" id="btn-tfb-ref">${NP.icon('refresh', 'ico-sm')} Làm mới</button>
        </div>
      </div>

      <div class="v67-sw-tabs" style="max-width:440px;">
        <button type="button" class="v67-sw-tab ${ECO.fbFilter === 'pending' ? 'active' : ''}" data-fb-flt="pending">Chờ xử lý (${pendCnt})</button>
        <button type="button" class="v67-sw-tab ${ECO.fbFilter === 'replied' ? 'active' : ''}" data-fb-flt="replied">Đã trả lời (${repCnt})</button>
        <button type="button" class="v67-sw-tab ${ECO.fbFilter === 'all' ? 'active' : ''}" data-fb-flt="all">Tất cả (${items.length})</button>
      </div>

      ${!list.length ? `
        <div class="card"><div class="empty-state" style="padding:28px 14px;">
          <div class="empty-ico">${NP.icon('check', 'ico-lg')}</div>
          <h3>${ECO.fbFilter === 'pending' ? 'Không còn phản hồi nào chờ xử lý' : 'Chưa có phản hồi điểm số nào'}</h3>
          <p style="font-size:13px;">Khi học sinh lớp thầy/cô dạy bấm <strong>Phản hồi điểm GVBM</strong> trên Cổng Học sinh, tin nhắn sẽ tự động xuất hiện ngay tại đây.</p>
        </div></div>
      ` : `
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${list.map((f, idx) => `
            <div class="card">
              <div class="card-body" style="padding:12px 14px;">
                <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                  <div>
                    <span class="badge badge-teal">${NP.esc(f.class_code)}</span>
                    <span class="badge badge-gray">${NP.esc(f.subject_name)}</span>
                    <strong style="font-size:14px; margin-left:4px;">${NP.esc(f.student_name)}</strong>
                    <span class="code-mono" style="font-size:11.5px; color:var(--text-muted); margin-left:4px;">(${NP.esc(f.student_vnedu)})</span>
                  </div>
                  <span class="badge ${f.status === 'pending' ? 'badge-warm' : (f.status === 'reviewed_adjusted' ? 'badge-success' : 'badge-teal')}">
                    ${f.status === 'pending' ? 'Chờ xử lý' : (f.status === 'reviewed_adjusted' ? 'Đã điều chỉnh điểm' : 'Giữ nguyên điểm')}
                  </span>
                </div>
                <div style="font-size:12.5px; color:var(--text-sub); margin-bottom:6px;">
                  Bài: <strong>${NP.esc(f.assessment_title)}</strong>${f.exam_code ? ` · Mã đề <strong class="code-mono">${NP.esc(f.exam_code)}</strong>` : ''}${f.score_display ? ` · Điểm hiện tại: <strong>${NP.esc(f.score_display)}</strong>` : ''} · ${NP.fmtDateTime(f.created_at)}
                </div>
                <div class="v68-fb-q" style="margin-bottom:8px;">“${NP.esc(f.student_message)}”</div>
                ${f.teacher_reply ? `<div class="v68-fb-a" style="margin-bottom:8px;"><strong>Đã trả lời:</strong> ${NP.esc(f.teacher_reply)}</div>` : ''}
                <div style="display:flex; gap:7px; flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary btn-sm" data-tfb-reply="${idx}">${NP.icon('edit', 'ico-sm')} ${f.status === 'pending' ? 'Trả lời học sinh' : 'Cập nhật trả lời'}</button>
                </div>
              </div>
            </div>`).join('')}
        </div>
      `}`;

    document.getElementById('btn-tfb-ref').onclick = () => renderTeacherFeedbackInbox(container);
    container.querySelectorAll('[data-fb-flt]').forEach((b) => {
      b.onclick = () => { ECO.fbFilter = b.dataset.fbFlt; renderTeacherFeedbackInbox(container); };
    });
    container.querySelectorAll('[data-tfb-reply]').forEach((b) => {
      b.onclick = () => {
        const f = list[Number(b.dataset.tfbReply)];
        if (!f) return;
        NP.openModal({
          title: `Trả lời ${f.student_name} (${f.class_code})`,
          icon: 'edit',
          bodyHtml: `
            <div class="v68-fb-q" style="margin-bottom:10px;"><strong>Học sinh hỏi (${NP.esc(f.assessment_title)}):</strong><br/>“${NP.esc(f.student_message)}”</div>
            <div class="form-group">
              <label class="form-label">Kết luận rà soát</label>
              <select id="tfb-st" class="form-control">
                <option value="reviewed_keep" ${f.status === 'reviewed_keep' ? 'selected' : ''}>Đã rà soát — Giữ nguyên điểm số</option>
                <option value="reviewed_adjusted" ${f.status === 'reviewed_adjusted' ? 'selected' : ''}>Đã rà soát — Đã điều chỉnh lại điểm</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Lời giải thích / Động viên gửi học sinh</label>
              <textarea id="tfb-rep" class="form-control" rows="3" placeholder="VD: Thầy đã kiểm tra lại phiếu gốc của em, câu 8 đáp án đúng là C nên điểm 7,5 giữ nguyên nhé.">${NP.esc(f.teacher_reply || '')}</textarea>
            </div>`,
          footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button><button type="button" class="btn btn-primary btn-sm" id="btn-tfb-save">${NP.icon('check', 'ico-sm')} Gửi phản hồi</button>`
        });
        document.getElementById('btn-tfb-save').onclick = async () => {
          const btn = document.getElementById('btn-tfb-save');
          btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang gửi...`;
          try {
            const res = await NP.rpc('rpc_teacher_reply_score_feedback', {
              p_token: NP.state.session.token,
              p_feedback_id: f.id,
              p_status: document.getElementById('tfb-st').value,
              p_reply: document.getElementById('tfb-rep').value.trim() || 'Thầy/Cô đã kiểm tra bài làm của em.'
            });
            NP.closeModal();
            NP.toast(res.message || 'Đã gửi phản hồi!', 'success');
            renderTeacherFeedbackInbox(container);
          } catch (err) {
            NP.toast(err.message, 'error');
            btn.disabled = false; btn.textContent = 'Gửi phản hồi';
          }
        };
      };
    });
  }

  NP.Ecosystem = {
    version: 'V8.0',
    state: ECO,
    loadBootstrap,
    autoSyncTeacherClassesFromPccm,
    normalizeSubjectName,
    getSubjectPrefix,
    getDefaultCodeRange,
    getMySubjects,
    getMyPrimarySubject,
    getMyPccmClassCodes,
    getFlag,
    parsePccmMatrixRows,
    renderAdminConsole,
    openStudentFeedbackModal,
    renderStudentFeedbackListHtml,
    renderTeacherFeedbackInbox,
    clearCache: () => {
      ECO.loaded = false;
      ECO.myAssignments = [];
      ECO.classAssignments = [];
      ECO.myFeedbacks = [];
      ECO.pendingFeedbackCount = 0;
    }
  };
})();
