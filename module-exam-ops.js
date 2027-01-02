// =====================================================================
// NGỌC PHÚ PHYSICS — V7.1 Pro: module-exam-ops.js
// Trung tâm Khảo thí, Coi kiểm tra, Mốc quan trọng GV, Sơ đồ Phòng thi
// Tương tác Trường THPT Chu Văn An A & Hồ sơ THÔNG TIN HS / THÔNG TIN GV
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const EO_CACHE_KEY = 'np_exam_ops_v71';

  const EO = {
    loaded: false,
    data: {
      schedules: [],
      my_proctors: [],
      all_proctors: [],
      room_ranges: [],
      milestones: [],
      teacher_dictionary: [],
      homeroom_teacher: '',
      class_code: '',
      exam_sbd: ''
    },
    adminSubTab: 'schedule', // 'schedule' | 'proctor' | 'milestones' | 'map'
    mapMode: 'morning',      // 'morning' (K11 & K12) | 'afternoon' (K10)
    mapZoom: 1,
    mapSelectedKey: '',      // e.g. '12:P8' or '11:P3' or '10:P12'
    schGradeFilter: 'all',
    gvInfoSubTab: 'overview' // 'overview' | 'proctor' | 'schedule' | 'map'
  };

  function normVi(s) {
    return (NP.removeAccents ? NP.removeAccents(String(s || '')) : String(s || ''))
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function toTitleCaseVi(s) {
    const t = String(s || '').normalize('NFC').trim().replace(/\s+/g, ' ');
    if (!t) return '';
    const letters = (t.match(/[A-Za-zÀ-ỹ]/g) || []).length;
    const uppers = (t.match(/[A-ZÀ-Ỹ]/g) || []).length;
    if (letters > 0 && uppers / letters < 0.72) return t;
    return t.toLowerCase().split(' ').map((w) => w ? (w.charAt(0).toUpperCase() + w.slice(1)) : '').join(' ');
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function getVnNow() {
    const d = new Date();
    return {
      dateObj: d,
      iso: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
      hour: d.getHours(),
      isEvening: d.getHours() >= 17
    };
  }

  function addDaysIso(baseIso, delta) {
    const p = String(baseIso || '').split('-').map(Number);
    const d = new Date(p[0], (p[1] || 1) - 1, (p[2] || 1) + delta);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function fmtIsoDateVn(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(iso || '');
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function getDayNameFromIso(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    const g = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay();
    return ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'][g] || '';
  }

  function daysUntil(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const now = new Date();
    const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const tgt0 = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
    return Math.round((tgt0 - today0) / 86400000);
  }

  function parseAnyDateToIso(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
    if (m) return `${m[3]}-${pad2(m[2])}-${pad2(m[1])}`;
    const m2 = s.match(/(\d{1,2})[./-](\d{1,2})\b/);
    if (m2) return `${new Date().getFullYear()}-${pad2(m2[2])}-${pad2(m2[1])}`;
    return '';
  }

  function hydrateCache() {
    try {
      const raw = localStorage.getItem(EO_CACHE_KEY);
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') EO.data = Object.assign({}, EO.data, obj);
      }
    } catch (e) {}
  }
  hydrateCache();

  async function loadHub(force = false) {
    if (!NP.state?.session?.token) return EO.data;
    if (EO.loaded && !force) return EO.data;
    try {
      const res = await NP.rpc('rpc_get_exam_ops_hub', { p_token: NP.state.session.token }, 12000);
      if (res && res.ok) {
        EO.data = Object.assign({}, EO.data, res);
        EO.loaded = true;
        try { localStorage.setItem(EO_CACHE_KEY, JSON.stringify(EO.data)); } catch (e) {}
      }
    } catch (e) {}
    return EO.data;
  }

  // Từ điển Họ tên Giáo viên đầy đủ toàn trường (dùng chung cho TKB, PCCM, Coi thi!)
  function resolveFullTeacherName(shortRaw, contextClass = '', contextSubj = '') {
    const raw = String(shortRaw || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!raw) return '';
    const dict = Array.isArray(EO.data?.teacher_dictionary) ? EO.data.teacher_dictionary : [];
    const pccm = Array.isArray(NP.Ecosystem?.state?.pccmCache?.rows) ? NP.Ecosystem.state.pccmCache.rows : [];
    const cond = Array.isArray(NP.TkbConduct?.state?.conductAdminData?.standings) ? NP.TkbConduct.state.conductAdminData.standings : [];

    // Gộp danh sách ứng viên duy nhất với họ tên đầy đủ (>= 2 từ)
    const pool = [];
    const seen = new Set();
    const pushCand = (name, subj, cls) => {
      const clean = toTitleCaseVi(name);
      if (!clean || clean.split(' ').length < 2) return;
      const k = `${normVi(clean)}|${normVi(subj)}|${String(cls || '').toUpperCase()}`;
      if (seen.has(k)) return;
      seen.add(k);
      pool.push({ full: clean, norm: normVi(clean), subjNorm: normVi(subj), cls: String(cls || '').toUpperCase() });
    };
    dict.forEach((d) => pushCand(d.full_name, d.subject_name, d.homeroom_class));
    pccm.forEach((r) => pushCand(r.bound_teacher_name || r.teacher_name_raw, r.subject_name, r.class_code));
    cond.forEach((s) => pushCand(s.homeroom_teacher, '', s.class_code));

    // Xử lý ký hiệu phân biệt trong file TKB như "Vân(L)", "Tân(QP)", "Thao(Đ)", "M Hùng", "C Thu", "Hằng A"
    const cleaned = raw.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
    const qNorm = normVi(cleaned);
    if (!qNorm) return raw;
    const qParts = qNorm.split(' ').filter(Boolean);
    const qLast = qParts[qParts.length - 1];
    const cCls = String(contextClass || '').toUpperCase().trim();
    const cSub = normVi(contextSubj || '');

    // 1. Khớp chính xác họ tên đầy đủ
    const exact = pool.find((p) => p.norm === qNorm);
    if (exact) return exact.full;

    // 2. Nếu có chữ phân biệt phía trước như "M Hùng" -> kiểm tra chữ cái đệm + tên cuối
    const matchName = (p) => {
      const parts = p.norm.split(' ');
      const last = parts[parts.length - 1];
      if (qParts.length === 1) return last === qLast;
      if (qParts.length === 2 && qParts[0].length === 1) {
        // VD "M Hùng" khớp "Đinh Như Mạnh Hùng", "C Thu" khớp "Hồ Thị Thu" / "Hoài Thu"
        return last === qLast && parts.slice(0, -1).some((w) => w.startsWith(qParts[0]));
      }
      return p.norm.endsWith(' ' + qNorm) || p.norm.includes(qNorm);
    };

    const hits = pool.filter(matchName);
    if (!hits.length) return toTitleCaseVi(cleaned);
    if (hits.length === 1) return hits[0].full;

    // Ưu tiên khớp đúng Lớp (GVCN / PCCM)
    if (cCls) {
      const byCls = hits.filter((h) => h.cls === cCls);
      if (byCls.length) return byCls[0].full;
    }
    // Ưu tiên khớp đúng Môn
    if (cSub) {
      const bySub = hits.filter((h) => h.subjNorm && (h.subjNorm === cSub || h.subjNorm.includes(cSub) || cSub.includes(h.subjNorm)));
      if (bySub.length) return bySub[0].full;
    }
    return hits[0].full;
  }

  // ===================================================================
  // 1. SƠ ĐỒ PHÒNG THI TƯƠNG TÁC CHUẨN KIẾN TRÚC TRƯỜNG THPT CHU VĂN AN A
  //    (Thiết kế lại vector SVG sắc nét từ 2 bản vẽ gốc K10 & K11,12)
  // ===================================================================
  const CAMPUS_BLUEPRINT = {
    morning: {
      title: 'Sơ đồ Phòng kiểm tra Ca Sáng · Khối 11 & Khối 12',
      subtitle: 'Khối 12 (P1–P14, màu Ngọc lam) · Khối 11 (P1–P12, màu Xanh chàm) · Chạm phòng bất kỳ để xem chỉ đường',
      rooms: [
        // Dãy Bắc - Tầng 1 (K12: P6..P10)
        { key: '12:P6',  grade: 12, code: 'P6',  x: 248, y: 74,  w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng 1',   guide: 'Từ Cổng vào đi thẳng vào sân trường, lên Tầng 1 dãy bên trái (sát Căn tin), phòng đầu tiên.' },
        { key: '12:P7',  grade: 12, code: 'P7',  x: 342, y: 74,  w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng 1',   guide: 'Từ Cổng vào đi thẳng vào sân trường, lên Tầng 1 dãy bên trái, phòng thứ 2 từ Căn tin.' },
        { key: '12:P8',  grade: 12, code: 'P8',  x: 436, y: 74,  w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng 1',   guide: 'Từ Cổng vào đi thẳng vào sân trường, lên Tầng 1 dãy bên trái, phòng ở giữa (thứ 3).' },
        { key: '12:P9',  grade: 12, code: 'P9',  x: 530, y: 74,  w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng 1',   guide: 'Từ Cổng vào đi thẳng vào sân trường, lên Tầng 1 dãy bên trái, phòng thứ 4.' },
        { key: '12:P10', grade: 12, code: 'P10', x: 624, y: 74,  w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng 1',   guide: 'Từ Cổng vào đi thẳng vào sân trường, lên Tầng 1 dãy bên trái, phòng cuối dãy (gần WC).' },
        // Dãy Bắc - Tầng trệt (K12: P1..P5)
        { key: '12:P1',  grade: 12, code: 'P1',  x: 248, y: 128, w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng trệt', guide: 'Từ Cổng vào đi thẳng vào sân trường, rẽ trái vào Tầng trệt sát Căn tin, phòng đầu tiên.' },
        { key: '12:P2',  grade: 12, code: 'P2',  x: 342, y: 128, w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng trệt', guide: 'Từ Cổng vào đi thẳng vào sân trường, rẽ trái vào Tầng trệt dãy Căn tin, phòng thứ 2.' },
        { key: '12:P3',  grade: 12, code: 'P3',  x: 436, y: 128, w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng trệt', guide: 'Từ Cổng vào đi thẳng vào sân trường, rẽ trái vào Tầng trệt dãy Căn tin, phòng ở giữa (thứ 3).' },
        { key: '12:P4',  grade: 12, code: 'P4',  x: 530, y: 128, w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng trệt', guide: 'Từ Cổng vào đi thẳng vào sân trường, rẽ trái vào Tầng trệt dãy Căn tin, phòng thứ 4 (trên Phòng ĐTN).' },
        { key: '12:P5',  grade: 12, code: 'P5',  x: 624, y: 128, w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng trệt', guide: 'Từ Cổng vào đi thẳng vào sân trường, rẽ trái vào Tầng trệt, phòng cuối dãy gần WC học sinh.' },
        // Dãy Đông - Tầng trệt (trái) & Tầng 1 (phải), giáp Sân vận động
        { key: '12:P14', grade: 12, code: 'P14', x: 702, y: 214, w: 66, h: 66, wing: 'Dãy Đông (Giáp Sân vận động)', floor: 'Tầng trệt', guide: 'Từ Cổng vào đi thẳng cuối sân trường (Dãy giáp Sân vận động), Tầng trệt, phòng trên cùng (gần CLB Bóng bàn).' },
        { key: '11:P12', grade: 11, code: 'P12', x: 702, y: 286, w: 66, h: 66, wing: 'Dãy Đông (Giáp Sân vận động)', floor: 'Tầng trệt', guide: 'Từ Cổng vào đi thẳng cuối sân trường (Dãy giáp Sân vận động), Tầng trệt, phòng ở giữa.' },
        { key: '11:P11', grade: 11, code: 'P11', x: 702, y: 358, w: 66, h: 66, wing: 'Dãy Đông (Giáp Sân vận động)', floor: 'Tầng trệt', guide: 'Từ Cổng vào đi thẳng cuối sân trường (Dãy giáp Sân vận động), Tầng trệt, phòng dưới cùng.' },
        { key: '12:P11', grade: 12, code: 'P11', x: 774, y: 214, w: 66, h: 66, wing: 'Dãy Đông (Giáp Sân vận động)', floor: 'Tầng 1',   guide: 'Từ Cổng vào đi thẳng cuối sân trường (Dãy giáp Sân vận động), lên Tầng 1, phòng đầu tiên.' },
        { key: '12:P12', grade: 12, code: 'P12', x: 774, y: 286, w: 66, h: 66, wing: 'Dãy Đông (Giáp Sân vận động)', floor: 'Tầng 1',   guide: 'Từ Cổng vào đi thẳng cuối sân trường (Dãy giáp Sân vận động), lên Tầng 1, phòng ở giữa.' },
        { key: '12:P13', grade: 12, code: 'P13', x: 774, y: 358, w: 66, h: 66, wing: 'Dãy Đông (Giáp Sân vận động)', floor: 'Tầng 1',   guide: 'Từ Cổng vào đi thẳng cuối sân trường (Dãy giáp Sân vận động), lên Tầng 1, phòng cuối cùng.' },
        // Dãy Nam - Tầng 1 (K11: P6..P10)
        { key: '11:P6',  grade: 11, code: 'P6',  x: 248, y: 458, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng 1',   guide: 'Từ Cổng vào rẽ phải qua Dãy Hiệu bộ, lên Tầng 1, phòng đầu tiên.' },
        { key: '11:P7',  grade: 11, code: 'P7',  x: 334, y: 458, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng 1',   guide: 'Từ Cổng vào rẽ phải qua Dãy Hiệu bộ, lên Tầng 1, phòng thứ 2.' },
        { key: '11:P8',  grade: 11, code: 'P8',  x: 420, y: 458, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng 1',   guide: 'Từ Cổng vào rẽ phải qua Dãy Hiệu bộ, lên Tầng 1, phòng ở giữa (thứ 3).' },
        { key: '11:P9',  grade: 11, code: 'P9',  x: 506, y: 458, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng 1',   guide: 'Từ Cổng vào rẽ phải qua Dãy Hiệu bộ, lên Tầng 1, phòng thứ 4.' },
        { key: '11:P10', grade: 11, code: 'P10', x: 592, y: 458, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng 1',   guide: 'Từ Cổng vào rẽ phải qua Dãy Hiệu bộ, lên Tầng 1, phòng thứ 5 (sát Phòng LAB).' },
        // Dãy Nam - Tầng trệt (K11: P1..P5)
        { key: '11:P1',  grade: 11, code: 'P1',  x: 248, y: 512, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng trệt', guide: 'Từ Cổng vào rẽ phải ngay Dãy Hiệu bộ, Tầng trệt, phòng đầu tiên.' },
        { key: '11:P2',  grade: 11, code: 'P2',  x: 334, y: 512, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng trệt', guide: 'Từ Cổng vào rẽ phải qua Dãy Hiệu bộ, Tầng trệt, phòng thứ 2.' },
        { key: '11:P3',  grade: 11, code: 'P3',  x: 420, y: 512, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng trệt', guide: 'Từ Cổng vào rẽ phải qua Dãy Hiệu bộ, Tầng trệt, phòng ở giữa (thứ 3).' },
        { key: '11:P4',  grade: 11, code: 'P4',  x: 506, y: 512, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng trệt', guide: 'Từ Cổng vào rẽ phải qua Dãy Hiệu bộ, Tầng trệt, phòng thứ 4.' },
        { key: '11:P5',  grade: 11, code: 'P5',  x: 592, y: 512, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng trệt', guide: 'Từ Cổng vào rẽ phải qua Dãy Hiệu bộ, Tầng trệt, phòng thứ 5 (sát Phòng Máy tính).' }
      ]
    },
    afternoon: {
      title: 'Sơ đồ Phòng kiểm tra Ca Chiều · Khối 10',
      subtitle: 'Khối 10 gồm 15 phòng (P1–P10 Dãy Bắc · P11–P15 Tầng trệt Dãy Nam) · Ô mờ (×) không tổ chức thi',
      rooms: [
        // Dãy Bắc - Tầng 1 (K10: P6..P10)
        { key: '10:P6',  grade: 10, code: 'P6',  x: 248, y: 74,  w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng 1',   guide: 'Từ Cổng vào đi thẳng vào sân, rẽ trái lên Tầng 1 dãy Căn tin, phòng đầu tiên.' },
        { key: '10:P7',  grade: 10, code: 'P7',  x: 342, y: 74,  w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng 1',   guide: 'Từ Cổng vào đi thẳng vào sân, rẽ trái lên Tầng 1 dãy Căn tin, phòng thứ 2.' },
        { key: '10:P8',  grade: 10, code: 'P8',  x: 436, y: 74,  w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng 1',   guide: 'Từ Cổng vào đi thẳng vào sân, rẽ trái lên Tầng 1 dãy Căn tin, phòng ở giữa (thứ 3).' },
        { key: '10:P9',  grade: 10, code: 'P9',  x: 530, y: 74,  w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng 1',   guide: 'Từ Cổng vào đi thẳng vào sân, rẽ trái lên Tầng 1 dãy Căn tin, phòng thứ 4.' },
        { key: '10:P10', grade: 10, code: 'P10', x: 624, y: 74,  w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng 1',   guide: 'Từ Cổng vào đi thẳng vào sân, rẽ trái lên Tầng 1 dãy Căn tin, phòng cuối gần WC.' },
        // Dãy Bắc - Tầng trệt (K10: P1..P5)
        { key: '10:P1',  grade: 10, code: 'P1',  x: 248, y: 128, w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng trệt', guide: 'Từ Cổng vào đi thẳng vào sân, rẽ trái Tầng trệt sát Căn tin, phòng đầu tiên.' },
        { key: '10:P2',  grade: 10, code: 'P2',  x: 342, y: 128, w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng trệt', guide: 'Từ Cổng vào đi thẳng vào sân, rẽ trái Tầng trệt dãy Căn tin, phòng thứ 2.' },
        { key: '10:P3',  grade: 10, code: 'P3',  x: 436, y: 128, w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng trệt', guide: 'Từ Cổng vào đi thẳng vào sân, rẽ trái Tầng trệt dãy Căn tin, phòng thứ 3.' },
        { key: '10:P4',  grade: 10, code: 'P4',  x: 530, y: 128, w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng trệt', guide: 'Từ Cổng vào đi thẳng vào sân, rẽ trái Tầng trệt dãy Căn tin, phòng thứ 4.' },
        { key: '10:P5',  grade: 10, code: 'P5',  x: 624, y: 128, w: 88, h: 48, wing: 'Dãy Bắc (Cạnh Căn tin)', floor: 'Tầng trệt', guide: 'Từ Cổng vào đi thẳng vào sân, rẽ trái Tầng trệt, phòng cuối gần WC.' },
        // Dãy Đông (Không dùng ca chiều)
        { key: '0:E1', grade: 0, code: '×', x: 702, y: 214, w: 66, h: 66, unused: true },
        { key: '0:E2', grade: 0, code: '×', x: 702, y: 286, w: 66, h: 66, unused: true },
        { key: '0:E3', grade: 0, code: '×', x: 702, y: 358, w: 66, h: 66, unused: true },
        { key: '0:E4', grade: 0, code: '×', x: 774, y: 214, w: 66, h: 66, unused: true },
        { key: '0:E5', grade: 0, code: '×', x: 774, y: 286, w: 66, h: 66, unused: true },
        { key: '0:E6', grade: 0, code: '×', x: 774, y: 358, w: 66, h: 66, unused: true },
        // Dãy Nam - Tầng 1 (Không dùng ca chiều)
        { key: '0:S1', grade: 0, code: '×', x: 248, y: 458, w: 80, h: 48, unused: true },
        { key: '0:S2', grade: 0, code: '×', x: 334, y: 458, w: 80, h: 48, unused: true },
        { key: '0:S3', grade: 0, code: '×', x: 420, y: 458, w: 80, h: 48, unused: true },
        { key: '0:S4', grade: 0, code: '×', x: 506, y: 458, w: 80, h: 48, unused: true },
        { key: '0:S5', grade: 0, code: '×', x: 592, y: 458, w: 80, h: 48, unused: true },
        // Dãy Nam - Tầng trệt (K10: P11..P15)
        { key: '10:P11', grade: 10, code: 'P11', x: 248, y: 512, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng trệt', guide: 'Từ Cổng vào rẽ phải qua Dãy Hiệu bộ, Tầng trệt, phòng đầu tiên.' },
        { key: '10:P12', grade: 10, code: 'P12', x: 334, y: 512, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng trệt', guide: 'Từ Cổng vào rẽ phải qua Dãy Hiệu bộ, Tầng trệt, phòng thứ 2.' },
        { key: '10:P13', grade: 10, code: 'P13', x: 420, y: 512, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng trệt', guide: 'Từ Cổng vào rẽ phải qua Dãy Hiệu bộ, Tầng trệt, phòng ở giữa (thứ 3).' },
        { key: '10:P14', grade: 10, code: 'P14', x: 506, y: 512, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng trệt', guide: 'Từ Cổng vào rẽ phải qua Dãy Hiệu bộ, Tầng trệt, phòng thứ 4.' },
        { key: '10:P15', grade: 10, code: 'P15', x: 592, y: 512, w: 80, h: 48, wing: 'Dãy Nam (Cạnh Hiệu bộ)', floor: 'Tầng trệt', guide: 'Từ Cổng vào rẽ phải qua Dãy Hiệu bộ, Tầng trệt, phòng cuối dãy (sát Phòng Máy tính).' }
      ]
    }
  };

  function findStudentAssignedRoom(grade, sbd) {
    const cleanSbd = String(sbd || '').replace(/\D/g, '');
    if (!cleanSbd) return null;
    const ranges = (EO.data?.room_ranges || []).filter((r) => Number(r.grade) === Number(grade));
    const nSbd = parseInt(cleanSbd, 10);
    for (const r of ranges) {
      const f = parseInt(String(r.sbd_from || '').replace(/\D/g, ''), 10);
      const t = parseInt(String(r.sbd_to || '').replace(/\D/g, ''), 10);
      if (!isNaN(f) && !isNaN(t) && nSbd >= f && nSbd <= t) return r;
    }
    return null;
  }

  function renderInteractiveCampusMap(container, opts = {}) {
    if (!container) return;
    if (opts.mode) EO.mapMode = opts.mode;
    if (opts.highlightKey) EO.mapSelectedKey = opts.highlightKey;
    const bp = CAMPUS_BLUEPRINT[EO.mapMode] || CAMPUS_BLUEPRINT.morning;
    const ranges = EO.data?.room_ranges || [];
    const rangeMap = new Map();
    ranges.forEach((r) => rangeMap.set(`${r.grade}:${String(r.room_code || '').toUpperCase().replace(/\s+/g, '')}`, r));

    const activeRooms = bp.rooms.filter((r) => !r.unused);
    const selRoom = activeRooms.find((r) => r.key === EO.mapSelectedKey) || null;
    const selRange = selRoom ? rangeMap.get(selRoom.key) : null;

    const gradeFill = (g, isSel) => {
      if (isSel) return { bg: '#F59E0B', stroke: '#B45309', txt: '#FFFFFF', sub: '#FEF3C7' };
      if (g === 12) return { bg: '#E0F7FA', stroke: '#07A4B5', txt: '#0F4C5C', sub: '#0891B2' };
      if (g === 11) return { bg: '#EEF2FF', stroke: '#4F46E5', txt: '#312E81', sub: '#4338CA' };
      if (g === 10) return { bg: '#ECFDF5', stroke: '#059669', txt: '#065F46', sub: '#047857' };
      return { bg: '#F1F5F9', stroke: '#CBD5E1', txt: '#94A3B8', sub: '#94A3B8' };
    };

    const roomsSvg = bp.rooms.map((rm) => {
      if (rm.unused) {
        return `<g opacity="0.55">
          <rect x="${rm.x}" y="${rm.y}" width="${rm.w}" height="${rm.h}" rx="8" fill="#F1F5F9" stroke="#CBD5E1" stroke-dasharray="4 3" stroke-width="1.2"/>
          <text x="${rm.x + rm.w / 2}" y="${rm.y + rm.h / 2 + 5}" text-anchor="middle" font-size="14" font-weight="700" fill="#94A3B8">×</text>
        </g>`;
      }
      const isSel = rm.key === EO.mapSelectedKey;
      const st = gradeFill(rm.grade, isSel);
      const rg = rangeMap.get(rm.key);
      return `
        <g class="v71-svg-room ${isSel ? 'is-selected' : ''}" data-map-key="${rm.key}" style="cursor:pointer;">
          ${isSel ? `<rect x="${rm.x - 4}" y="${rm.y - 4}" width="${rm.w + 8}" height="${rm.h + 8}" rx="11" fill="none" stroke="#F59E0B" stroke-width="3" opacity="0.85"><animate attributeName="opacity" values="0.95;0.25;0.95" dur="1.4s" repeatCount="indefinite"/></rect>` : ''}
          <rect x="${rm.x}" y="${rm.y}" width="${rm.w}" height="${rm.h}" rx="8" fill="${st.bg}" stroke="${st.stroke}" stroke-width="${isSel ? 2.6 : 1.6}"/>
          <text x="${rm.x + rm.w / 2}" y="${rm.y + (rm.h > 55 ? 29 : 22)}" text-anchor="middle" font-size="14.5" font-weight="900" fill="${st.txt}">${rm.code}</text>
          <text x="${rm.x + rm.w / 2}" y="${rm.y + (rm.h > 55 ? 47 : 38)}" text-anchor="middle" font-size="10.2" font-weight="800" fill="${st.sub}">K${rm.grade}${rg && rg.sbd_from ? ' · SBD' : ''}</text>
        </g>`;
    }).join('');

    const svgHtml = `
      <svg viewBox="0 0 960 590" class="v71-campus-svg" style="width:${Math.round(100 * EO.mapZoom)}%; min-width:640px; height:auto; display:block;">
        <defs>
          <linearGradient id="v71YardGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#F8FAFC"/>
            <stop offset="100%" stop-color="#EFF6FF"/>
          </linearGradient>
          <linearGradient id="v71FieldGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#DCFCE7"/>
            <stop offset="100%" stop-color="#BBF7D0"/>
          </linearGradient>
          <marker id="v71Arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#059669"/>
          </marker>
        </defs>

        <!-- Nền tổng thể khuôn viên -->
        <rect x="8" y="8" width="944" height="574" rx="20" fill="url(#v71YardGrad)" stroke="#CBD5E1" stroke-width="1.5"/>

        <!-- Tiêu đề trên bản đồ -->
        <text x="480" y="34" text-anchor="middle" font-size="15.5" font-weight="900" fill="#0F2942">TRƯỜNG THPT CHU VĂN AN A · ${EO.mapMode === 'morning' ? 'SƠ ĐỒ PHÒNG THI CA SÁNG (KHỐI 11 &amp; 12)' : 'SƠ ĐỒ PHÒNG THI CA CHIỀU (KHỐI 10)'}</text>
        <text x="480" y="52" text-anchor="middle" font-size="11" font-weight="700" fill="#64748B">Chạm vào bất kỳ phòng nào trên sơ đồ để xem tầng, vị trí dãy và chỉ đường từ Cổng vào</text>

        <!-- Dãy Bắc: Căn tin + WC + Phòng ĐTN + CLB Bóng bàn -->
        <rect x="148" y="74" width="92" height="102" rx="10" fill="#FEF3C7" stroke="#F59E0B" stroke-width="1.4"/>
        <text x="194" y="129" text-anchor="middle" font-size="12.5" font-weight="800" fill="#92400E">CĂN TIN</text>

        <rect x="720" y="74" width="60" height="48" rx="6" fill="#F1F5F9" stroke="#CBD5E1"/>
        <text x="750" y="102" text-anchor="middle" font-size="10.5" font-weight="800" fill="#475569">Tầng 1</text>
        <rect x="720" y="128" width="60" height="48" rx="6" fill="#F1F5F9" stroke="#CBD5E1"/>
        <text x="750" y="156" text-anchor="middle" font-size="10.5" font-weight="800" fill="#475569">Tầng trệt</text>

        <rect x="788" y="74" width="76" height="102" rx="10" fill="#E2E8F0" stroke="#94A3B8" stroke-width="1.2"/>
        <text x="826" y="118" text-anchor="middle" font-size="11.5" font-weight="800" fill="#334155">WC</text>
        <text x="826" y="135" text-anchor="middle" font-size="10.5" font-weight="700" fill="#475569">Học sinh</text>

        <rect x="492" y="186" width="84" height="32" rx="7" fill="#E0F2FE" stroke="#38BDF8"/>
        <text x="534" y="206" text-anchor="middle" font-size="10.5" font-weight="800" fill="#0369A1">Phòng ĐTN</text>
        <rect x="582" y="186" width="110" height="32" rx="7" fill="#F0FDF4" stroke="#4ADE80"/>
        <text x="637" y="206" text-anchor="middle" font-size="10.5" font-weight="800" fill="#15803D">CLB Bóng bàn</text>

        <!-- Dãy Tây: Phòng Truyền thống + Hội trường A + Cổng vào + Dãy Hiệu bộ -->
        <rect x="26" y="188" width="114" height="84" rx="10" fill="#F8FAFC" stroke="#94A3B8" stroke-width="1.3"/>
        <text x="83" y="226" text-anchor="middle" font-size="11.5" font-weight="800" fill="#334155">Phòng</text>
        <text x="83" y="242" text-anchor="middle" font-size="11.5" font-weight="800" fill="#334155">Truyền thống</text>

        <rect x="26" y="280" width="114" height="96" rx="10" fill="#EDE9FE" stroke="#8B5CF6" stroke-width="1.4"/>
        <text x="83" y="325" text-anchor="middle" font-size="12" font-weight="900" fill="#5B21B6">HỘI TRƯỜNG</text>
        <text x="83" y="344" text-anchor="middle" font-size="14" font-weight="900" fill="#5B21B6">A</text>

        <!-- Cổng vào + Mũi tên xanh vào sân -->
        <rect x="26" y="392" width="114" height="44" rx="10" fill="#DCFCE7" stroke="#10B981" stroke-width="2"/>
        <text x="83" y="418" text-anchor="middle" font-size="12.5" font-weight="900" fill="#065F46">CỔNG VÀO</text>
        <line x1="142" y1="414" x2="218" y2="414" stroke="#059669" stroke-width="3" stroke-dasharray="6 4" marker-end="url(#v71Arrow)"/>

        <rect x="26" y="458" width="144" height="102" rx="12" fill="#FFF7ED" stroke="#F97316" stroke-width="1.6"/>
        <text x="98" y="505" text-anchor="middle" font-size="13" font-weight="900" fill="#9A3412">DÃY HIỆU BỘ</text>
        <text x="98" y="524" text-anchor="middle" font-size="10.5" font-weight="700" fill="#C2410C">Hội đồng coi thi</text>

        <!-- Sân trường trung tâm -->
        <rect x="234" y="238" width="440" height="190" rx="18" fill="#FFFFFF" fill-opacity="0.72" stroke="#E2E8F0" stroke-dasharray="5 4"/>
        <text x="454" y="324" text-anchor="middle" font-size="16" font-weight="900" fill="#94A3B8" letter-spacing="2">SÂN TRƯỜNG TRUNG TÂM</text>
        <text x="454" y="346" text-anchor="middle" font-size="11.5" font-weight="700" fill="#94A3B8">THPT CHU VĂN AN A · CHƠN THÀNH · ĐỒNG NAI</text>

        <!-- Nhãn tầng Dãy Đông -->
        <text x="735" y="439" text-anchor="middle" font-size="10" font-weight="800" fill="#475569">Tầng trệt</text>
        <text x="807" y="439" text-anchor="middle" font-size="10" font-weight="800" fill="#475569">Tầng 1</text>

        <!-- Sân vận động bên phải -->
        <rect x="854" y="196" width="84" height="244" rx="14" fill="url(#v71FieldGrad)" stroke="#22C55E" stroke-width="1.5"/>
        <text x="896" y="305" text-anchor="middle" font-size="12" font-weight="900" fill="#15803D">SÂN</text>
        <text x="896" y="323" text-anchor="middle" font-size="12" font-weight="900" fill="#15803D">VẬN</text>
        <text x="896" y="341" text-anchor="middle" font-size="12" font-weight="900" fill="#15803D">ĐỘNG</text>

        <!-- Nhãn tầng Dãy Nam -->
        <rect x="180" y="458" width="60" height="48" rx="6" fill="#F1F5F9" stroke="#CBD5E1"/>
        <text x="210" y="486" text-anchor="middle" font-size="10.5" font-weight="800" fill="#475569">Tầng 1</text>
        <rect x="180" y="512" width="60" height="48" rx="6" fill="#F1F5F9" stroke="#CBD5E1"/>
        <text x="210" y="540" text-anchor="middle" font-size="10.5" font-weight="800" fill="#475569">Tầng trệt</text>

        <!-- Các Phòng bộ môn Dãy Nam (Tầng 1 & Tầng trệt) -->
        <rect x="682" y="458" width="78" height="48" rx="7" fill="#F1F5F9" stroke="#94A3B8"/>
        <text x="721" y="486" text-anchor="middle" font-size="10.5" font-weight="800" fill="#334155">P. LAB</text>
        <rect x="766" y="458" width="82" height="48" rx="7" fill="#F1F5F9" stroke="#94A3B8"/>
        <text x="807" y="480" text-anchor="middle" font-size="10" font-weight="800" fill="#334155">Phòng</text>
        <text x="807" y="494" text-anchor="middle" font-size="10" font-weight="800" fill="#0891B2">BM LÝ</text>
        <rect x="854" y="458" width="84" height="48" rx="7" fill="#F1F5F9" stroke="#94A3B8"/>
        <text x="896" y="480" text-anchor="middle" font-size="10" font-weight="800" fill="#334155">Phòng</text>
        <text x="896" y="494" text-anchor="middle" font-size="10" font-weight="800" fill="#059669">BM SINH</text>

        <rect x="682" y="512" width="78" height="48" rx="7" fill="#F1F5F9" stroke="#94A3B8"/>
        <text x="721" y="534" text-anchor="middle" font-size="10" font-weight="800" fill="#334155">Phòng</text>
        <text x="721" y="548" text-anchor="middle" font-size="10" font-weight="800" fill="#334155">Máy tính</text>
        <rect x="766" y="512" width="82" height="48" rx="7" fill="#F1F5F9" stroke="#94A3B8"/>
        <text x="807" y="534" text-anchor="middle" font-size="10" font-weight="800" fill="#334155">Phòng</text>
        <text x="807" y="548" text-anchor="middle" font-size="10" font-weight="800" fill="#334155">Thiết bị</text>
        <rect x="854" y="512" width="84" height="48" rx="7" fill="#F1F5F9" stroke="#94A3B8"/>
        <text x="896" y="534" text-anchor="middle" font-size="10" font-weight="800" fill="#334155">Phòng</text>
        <text x="896" y="548" text-anchor="middle" font-size="10" font-weight="800" fill="#7C3AED">BM HÓA</text>

        <!-- TOÀN BỘ PHÒNG KIỂM TRA TƯƠNG TÁC -->
        ${roomsSvg}
      </svg>`;

    container.innerHTML = `
      <div class="v71-map-wrap">
        <div class="v71-map-bar">
          <div class="v67-layout-toggle">
            <button type="button" class="v67-lt-btn ${EO.mapMode === 'morning' ? 'active' : ''}" data-map-mode="morning">Ca Sáng (K11 &amp; K12)</button>
            <button type="button" class="v67-lt-btn ${EO.mapMode === 'afternoon' ? 'active' : ''}" data-map-mode="afternoon">Ca Chiều (Khối 10)</button>
          </div>
          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
            <select id="v71-map-pick" class="form-control" style="width:auto; min-width:140px; height:32px; font-size:12px; font-weight:700; padding:2px 8px;">
              <option value="">-- Tìm nhanh phòng thi --</option>
              ${activeRooms.map((r) => `<option value="${r.key}" ${r.key === EO.mapSelectedKey ? 'selected' : ''}>${r.code} (Khối ${r.grade}) · ${r.floor}</option>`).join('')}
            </select>
            <div class="v71-zoom-grp">
              <button type="button" class="btn btn-outline btn-sm" id="v71-z-out" title="Thu nhỏ" style="padding:3px 8px;">−</button>
              <button type="button" class="btn btn-outline btn-sm" id="v71-z-rst" title="Vừa khung" style="padding:3px 8px; font-size:11px;">${Math.round(EO.mapZoom * 100)}%</button>
              <button type="button" class="btn btn-outline btn-sm" id="v71-z-in" title="Phóng to" style="padding:3px 8px;">+</button>
            </div>
          </div>
        </div>

        ${selRoom ? `
          <div class="v71-room-callout">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <span class="badge badge-warm" style="font-size:12.5px; font-weight:900;">Phòng ${selRoom.code} · Khối ${selRoom.grade}</span>
                <strong style="font-size:13px; color:var(--text-main);">${NP.esc(selRoom.wing)} · ${NP.esc(selRoom.floor)}</strong>
              </div>
              ${selRange && selRange.sbd_from ? `<span class="badge badge-teal code-mono">SBD: ${NP.esc(selRange.sbd_from)} → ${NP.esc(selRange.sbd_to)}</span>` : ''}
            </div>
            <div style="font-size:12.3px; color:var(--text-sub); margin-top:5px;">
              <strong>Chỉ đường từ Cổng vào:</strong> ${NP.esc(selRoom.guide)}
            </div>
          </div>` : ''}

        <div class="v71-map-canvas">${svgHtml}</div>

        <div class="v71-map-legend">
          ${EO.mapMode === 'morning' ? `
            <span><i style="background:#07A4B5;"></i> Phòng Khối 12 (P1–P14)</span>
            <span><i style="background:#4F46E5;"></i> Phòng Khối 11 (P1–P12)</span>
          ` : `
            <span><i style="background:#059669;"></i> Phòng Khối 10 (P1–P15)</span>
          `}
          <span><i style="background:#F59E0B;"></i> Phòng đang chọn / Phòng của bạn</span>
          <span><i style="background:#F97316;"></i> Dãy Hiệu bộ (Hội đồng)</span>
        </div>
      </div>`;

    container.querySelectorAll('[data-map-mode]').forEach((b) => {
      b.onclick = () => { EO.mapMode = b.dataset.mapMode; EO.mapSelectedKey = ''; renderInteractiveCampusMap(container); };
    });
    const pick = container.querySelector('#v71-map-pick');
    if (pick) pick.onchange = () => { EO.mapSelectedKey = pick.value; renderInteractiveCampusMap(container); };
    container.querySelectorAll('[data-map-key]').forEach((g) => {
      g.onclick = () => { EO.mapSelectedKey = g.dataset.mapKey; renderInteractiveCampusMap(container); };
    });
    const bOut = container.querySelector('#v71-z-out');
    const bRst = container.querySelector('#v71-z-rst');
    const bIn  = container.querySelector('#v71-z-in');
    if (bOut) bOut.onclick = () => { EO.mapZoom = Math.max(0.85, Math.round((EO.mapZoom - 0.2) * 100) / 100); renderInteractiveCampusMap(container); };
    if (bRst) bRst.onclick = () => { EO.mapZoom = 1; renderInteractiveCampusMap(container); };
    if (bIn)  bIn.onclick  = () => { EO.mapZoom = Math.min(2.0, Math.round((EO.mapZoom + 0.2) * 100) / 100); renderInteractiveCampusMap(container); };
  }

  // ===================================================================
  // 2. BỘ ĐỌC LỊCH KIỂM TRA & PHÂN CÔNG COI THI ĐA TẦNG (OFFLINE + AI)
  // ===================================================================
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
      s.onerror = () => rej(new Error('Không tải được thư viện PDF.'));
      document.head.appendChild(s);
    });
  }

  function detectSessionByTime(timeText, fallbackSes) {
    const m = String(timeText || '').match(/(\d{1,2})\s*(?:h|giờ|:)/i);
    if (m) return parseInt(m[1], 10) >= 12 ? 'Chiều' : 'Sáng';
    return fallbackSes || 'Sáng';
  }

  function parseExamScheduleTableRows(rows) {
    const out = [];
    let curGrade = 12, curSes = 'Sáng', curDate = '', curDay = '', lastDur = '45 phút', lastRel = '', lastWork = '';
    const normSub = (s) => {
      let t = String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
      if (!t) return '';
      if (/công\s*nghệ\s*cn/i.test(t) && /nn/i.test(t)) return 'Công nghệ (CN & NN)';
      if (NP.Ecosystem?.normalizeSubjectName) {
        const hit = NP.Ecosystem.normalizeSubjectName(t);
        if (hit) return hit;
      }
      return t;
    };

    for (const rawRow of (rows || [])) {
      const cells = (rawRow || []).map((c) => String(c == null ? '' : c).normalize('NFC').replace(/\s+/g, ' ').trim());
      const joined = cells.filter(Boolean).join(' ');
      if (!joined) continue;

      const mG = joined.match(/kh[ốo]i\s*(10|11|12)/i);
      if (mG && /l[ịi]ch\s*ki[ểe]m\s*tra|l[ịi]ch\s*thi/i.test(joined)) {
        curGrade = parseInt(mG[1], 10);
        curSes = /chi[ềe]u/i.test(joined) ? 'Chiều' : 'Sáng';
        curDate = ''; curDay = '';
        continue;
      }
      if (/^(ng[àa]y|stt)\b/i.test(cells[0] || '') && /th[ờo]i\s*gian/i.test(joined)) continue;
      if (/hi[ệe]u\s*tr[ưởu]ng|ch[ơo]n\s*th[àa]nh|theo\s*đ[ềe]\s*chung/i.test(joined)) continue;

      // Tách ngày nếu có trong dòng
      const mDt = joined.match(/(\d{1,2}[./-]\d{1,2}[./-]\d{4})/);
      if (mDt) {
        curDate = parseAnyDateToIso(mDt[1]);
        const mTh = joined.match(/Th[ứu]\s*[2-7]/i);
        curDay = mTh ? mTh[0] : getDayNameFromIso(curDate);
      }

      // Tìm thời lượng, giờ phát đề, giờ tính giờ
      const mDur = joined.match(/(\d{2,3})\s*ph[úu]t/i);
      if (mDur) lastDur = `${mDur[1]} phút`;
      const mWork = joined.match(/(?:T[ừu]\s*)?(\d{1,2}\s*(?:h|gi[ờo])\s*\d{2}\s*[–-]\s*\d{1,2}\s*(?:h|gi[ờo])\s*\d{2})/i);
      const times = [...joined.matchAll(/(\d{1,2}\s*(?:h|gi[ờo])\s*\d{2}(?:\s*ph[úu]t)?)/gi)].map((x) => x[1].replace(/\s*gi[ờo]\s*/i, 'h').replace(/\s*ph[úu]t/i, '').replace(/\s+/g, ''));
      if (mWork) {
        lastWork = mWork[1].replace(/\s*gi[ờo]\s*/i, 'h').replace(/\s+/g, ' ');
        if (times.length && !lastWork.startsWith(times[0])) lastRel = times[0];
      } else if (times.length >= 2) {
        lastRel = times[0];
        lastWork = times[1];
      } else if (times.length === 1) {
        lastRel = times[0];
      }

      // Tìm tên môn trong các ô (hỗ trợ cả ô chứa nhiều môn tách dòng hoặc cột riêng)
      const subMatches = joined.match(/(?:Công nghệ\s*CN\s*và\s*Công nghệ\s*NN|Công nghệ\s*CN|Công nghệ\s*NN|Ngữ văn|Toán học|Toán|Tiếng Anh|Vật l[ýí]|Địa l[ýí]|H[óo]a học|GDKT\s*&\s*PL|Tin học|Lịch sử|Sinh học)/gi);
      if (subMatches && curDate) {
        const ses = detectSessionByTime(lastRel || lastWork, curSes);
        const uniqSub = [...new Set(subMatches.map(normSub).filter(Boolean))];
        uniqSub.forEach((sub) => {
          out.push({
            grade: curGrade,
            session_part: ses,
            exam_date: curDate,
            day_label: curDay || getDayNameFromIso(curDate),
            subject_name: sub,
            duration_text: lastDur,
            release_time: lastRel,
            work_time: lastWork,
            note: ''
          });
        });
      }
    }

    // Khử trùng lặp theo (grade, exam_date, subject_name)
    const uniq = new Map();
    out.forEach((x) => uniq.set(`${x.grade}|${x.exam_date}|${normVi(x.subject_name)}`, x));
    return [...uniq.values()];
  }

  async function extractPdfStructuredLines(file) {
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
        let b = buckets.find((k) => Math.abs(k.y - y) <= 5.0);
        if (!b) { b = { y, items: [] }; buckets.push(b); }
        b.items.push({ x, xEnd: x + w, text: str });
      }
      buckets.sort((a, b) => b.y - a.y);
      for (const b of buckets) {
        b.items.sort((a, c) => a.x - c.x);
        const merged = [];
        for (const it of b.items) {
          const prev = merged[merged.length - 1];
          if (prev && (it.x - prev.xEnd) <= 9) { prev.text += ' ' + it.text; prev.xEnd = Math.max(prev.xEnd, it.xEnd); }
          else merged.push({ x: it.x, xEnd: it.xEnd, text: it.text });
        }
        if (merged.length) rows.push(merged.map((m) => m.text));
      }
    }
    return rows;
  }

  async function parseExamScheduleFromFile(file) {
    const name = (file.name || '').toLowerCase();
    if (/\.(jpg|jpeg|png|webp|bmp)$/i.test(name) || (file.type && file.type.startsWith('image/'))) {
      return { rows: [], rawText: '', isImage: true };
    }
    let tableRows = [];
    if (/\.xlsx?$|\.csv$/i.test(name)) {
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
      wb.SheetNames.forEach((sn) => {
        const ws = wb.Sheets[sn]; if (!ws) return;
        const rs = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
        tableRows.push(...rs);
      });
    } else if (/\.docx$/i.test(name)) {
      const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
      const docEntry = zip.file('word/document.xml');
      const xmlDoc = new DOMParser().parseFromString(await docEntry.async('string'), 'application/xml');
      const trs = Array.from(xmlDoc.getElementsByTagNameNS('*', 'tr'));
      trs.forEach((tr) => {
        const tcs = Array.from(tr.childNodes || []).filter((n) => (n.localName || '').toLowerCase() === 'tc');
        const rw = tcs.map((tc) => (tc.textContent || '').replace(/\s+/g, ' ').trim());
        if (rw.some(Boolean)) tableRows.push(rw);
      });
    } else if (/\.pdf$/i.test(name)) {
      tableRows = await extractPdfStructuredLines(file);
    }
    const rawText = tableRows.map((r) => (r || []).filter(Boolean).join(' | ')).join('\n');
    const parsed = parseExamScheduleTableRows(tableRows);
    return { rows: parsed, rawText, isImage: false };
  }

  function parseProctorTableRows(rows) {
    const clean = (rows || []).map((r) => (r || []).map((c) => String(c == null ? '' : c).normalize('NFC').replace(/\s+/g, ' ').trim())).filter((r) => r.some(Boolean));
    const out = [];
    if (!clean.length) return out;

    // 1. Kiểu phẳng: Ngày | Buổi | Khối | Môn | Giờ phát | Phòng | Giám thị 1 | Giám thị 2 | Giám sát
    let hdr = -1, cDate = -1, cSes = -1, cGrade = -1, cSub = -1, cTime = -1, cRoom = -1, cGv1 = -1, cGv2 = -1, cRole = -1;
    for (let r = 0; r < Math.min(12, clean.length); r++) {
      const rw = clean[r];
      let dt = -1, se = -1, gr = -1, sb = -1, tm = -1, rm = -1, g1 = -1, g2 = -1, rl = -1;
      for (let c = 0; c < rw.length; c++) {
        const n = normVi(rw[c]);
        if (!n) continue;
        if (n.includes('ngay') && dt < 0) dt = c;
        else if (n === 'buoi' && se < 0) se = c;
        else if (n === 'khoi' && gr < 0) gr = c;
        else if ((n === 'mon' || n.includes('mon thi') || n.includes('mon kt')) && sb < 0) sb = c;
        else if ((n.includes('gio') || n.includes('ca thi')) && tm < 0) tm = c;
        else if (n.includes('phong') && rm < 0) rm = c;
        else if (/(giam thi 1|gt1|gt 1|cbct 1|giao vien|ho ten|coi thi)/.test(n) && g1 < 0) g1 = c;
        else if (/(giam thi 2|gt2|gt 2|cbct 2)/.test(n) && g2 < 0) g2 = c;
        else if (/(vai tro|nhiem vu|chuc vu)/.test(n) && rl < 0) rl = c;
      }
      if ((g1 >= 0 && (dt >= 0 || rm >= 0))) {
        hdr = r; cDate = dt; cSes = se; cGrade = gr; cSub = sb; cTime = tm; cRoom = rm; cGv1 = g1; cGv2 = g2; cRole = rl;
        break;
      }
    }

    if (hdr >= 0) {
      let curDate = '', curSes = 'Sáng', curGrade = 12, curSub = '', curTime = '';
      for (let r = hdr + 1; r < clean.length; r++) {
        const rw = clean[r];
        if (cDate >= 0 && rw[cDate]) { const d = parseAnyDateToIso(rw[cDate]); if (d) curDate = d; }
        if (cSes >= 0 && rw[cSes]) curSes = /chi/i.test(rw[cSes]) ? 'Chiều' : 'Sáng';
        if (cGrade >= 0 && rw[cGrade]) { const m = rw[cGrade].match(/10|11|12/); if (m) curGrade = Number(m[0]); }
        if (cSub >= 0 && rw[cSub]) curSub = rw[cSub];
        if (cTime >= 0 && rw[cTime]) curTime = rw[cTime];
        const room = cRoom >= 0 ? String(rw[cRoom] || '').toUpperCase().replace(/^PH[ÒO]NG\s*/i, 'P').replace(/\s+/g, '') : '';
        const ses = detectSessionByTime(curTime, curSes);
        const pushGv = (rawName, defRole) => {
          const cleanName = String(rawName || '').trim();
          if (!cleanName || cleanName.length < 2 || /^[-–—x0]+$/i.test(cleanName)) return;
          const full = resolveFullTeacherName(cleanName, '', curSub);
          out.push({
            exam_date: curDate || getVnNow().iso,
            session_part: ses,
            grade: curGrade,
            subject_name: curSub,
            release_time: curTime,
            work_time: '',
            room_code: /^\d+$/.test(room) ? `P${room}` : room,
            teacher_name: full,
            duty_role: (cRole >= 0 && rw[cRole]) ? rw[cRole] : defRole,
            note: ''
          });
        };
        if (cGv1 >= 0) pushGv(rw[cGv1], cGv2 >= 0 ? 'Giám thị 1' : 'Coi kiểm tra');
        if (cGv2 >= 0) pushGv(rw[cGv2], 'Giám thị 2');
      }
      if (out.length) return out;
    }

    // 2. Kiểu ma trận: Phòng | 28/12 Sáng | 28/12 Chiều | 29/12 Sáng ...
    let mHdr = -1, dateCols = [], rCol = 0;
    for (let r = 0; r < Math.min(10, clean.length); r++) {
      const rw = clean[r];
      const fCols = [];
      for (let c = 0; c < rw.length; c++) {
        const iso = parseAnyDateToIso(rw[c]);
        if (iso) fCols.push({ col: c, date: iso, ses: /chi/i.test(rw[c]) ? 'Chiều' : 'Sáng', raw: rw[c] });
      }
      if (fCols.length >= 2) { mHdr = r; dateCols = fCols; rCol = fCols[0].col > 0 ? fCols[0].col - 1 : 0; break; }
    }
    if (mHdr >= 0) {
      for (let r = mHdr + 1; r < clean.length; r++) {
        const rw = clean[r];
        const rmRaw = String(rw[rCol] || '').trim();
        const mRm = rmRaw.match(/(P\s*\d{1,2}|\b\d{1,2}\b)/i);
        if (!mRm) continue;
        const rmCode = mRm[1].toUpperCase().replace(/\s+/g, '');
        const room = /^\d+$/.test(rmCode) ? `P${rmCode}` : rmCode;
        dateCols.forEach((dc) => {
          const cell = rw[dc.col] || '';
          if (!cell) return;
          cell.split(/[,;/\n+]+/).map((x) => x.trim()).filter(Boolean).forEach((nm, idx) => {
            if (nm.length < 2) return;
            out.push({
              exam_date: dc.date, session_part: dc.ses, grade: dc.ses === 'Chiều' ? 10 : 12,
              subject_name: '', release_time: dc.ses === 'Chiều' ? '13h40' : '7h25', work_time: '',
              room_code: room, teacher_name: resolveFullTeacherName(nm), duty_role: idx === 0 ? 'Giám thị 1' : 'Giám thị 2', note: ''
            });
          });
        });
      }
    }
    return out;
  }

  async function parseProctorFromFile(file) {
    const name = (file.name || '').toLowerCase();
    if (/\.(jpg|jpeg|png|webp|bmp)$/i.test(name) || (file.type && file.type.startsWith('image/'))) {
      return { rows: [], rawText: '', isImage: true };
    }
    let tableRows = [];
    if (/\.xlsx?$|\.csv$/i.test(name)) {
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
      wb.SheetNames.forEach((sn) => {
        const ws = wb.Sheets[sn]; if (!ws) return;
        tableRows.push(...window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' }));
      });
    } else if (/\.docx$/i.test(name)) {
      const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
      const docEntry = zip.file('word/document.xml');
      const xmlDoc = new DOMParser().parseFromString(await docEntry.async('string'), 'application/xml');
      Array.from(xmlDoc.getElementsByTagNameNS('*', 'tr')).forEach((tr) => {
        const rw = Array.from(tr.childNodes || []).filter((n) => (n.localName || '').toLowerCase() === 'tc').map((tc) => (tc.textContent || '').replace(/\s+/g, ' ').trim());
        if (rw.some(Boolean)) tableRows.push(rw);
      });
    } else if (/\.pdf$/i.test(name)) {
      tableRows = await extractPdfStructuredLines(file);
    }
    const rawText = tableRows.map((r) => (r || []).filter(Boolean).join(' | ')).join('\n');
    return { rows: parseProctorTableRows(tableRows), rawText, isImage: false };
  }

  async function callVaultAiParser(actionName, file, rawTextHint = '') {
    if (navigator.onLine === false) throw new Error('Cần có mạng Internet để dùng AI đọc tài liệu.');
    const cfg = await NP.rpc('rpc_essay_get_ai_config', { p_token: NP.state.session.token }, 10000);
    if (!cfg || !cfg.gateway_url) throw new Error('Chưa kết nối Google Apps Script. Vào Tài khoản & Drive để dán Link Web App & Khóa bí mật.');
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
        action: actionName,
        secret: cfg.gateway_secret,
        geminiApiKey: cfg.effective_gemini_key || '',
        model: 'gemini-3.5-flash-lite',
        rawText: rawTextHint || '',
        images
      })
    });
    const txt = await resp.text();
    let json = null;
    try { json = JSON.parse(txt); } catch (e) { throw new Error('Cổng Apps Script chưa cập nhật bản V7.1 (hãy dán đè V71_GoogleAppsScript_Drive_Va_AI_NguVan.gs và triển khai Phiên bản mới).'); }
    if (!json || !json.ok) throw new Error(json?.error || 'AI không đọc được tài liệu.');
    return json.rows || [];
  }

  async function testVaultConnection() {
    try {
      const cfg = await NP.rpc('rpc_essay_get_ai_config', { p_token: NP.state.session.token }, 10000);
      if (!cfg || !cfg.gateway_url) return NP.toast('Chưa dán Link Web App Google Apps Script trong mục Tài khoản & Drive.', 'warn');
      const resp = await fetch(cfg.gateway_url, {
        method: 'POST', mode: 'cors', redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'test_vault_connection', secret: cfg.gateway_secret, geminiApiKey: cfg.effective_gemini_key || '' })
      });
      const json = await resp.json().catch(() => null);
      if (json && json.ok) NP.toast(json.message || 'Khóa Drive Vault & AI khớp 100%!', 'success');
      else NP.toast(json?.error || 'Khóa bí mật VAULT_SECRET chưa khớp với Apps Script (hoặc chưa triển khai Phiên bản mới).', 'error');
    } catch (err) {
      NP.toast(err.message || 'Không kết nối được Google Apps Script.', 'error');
    }
  }

  // ===================================================================
  // 3. WIDGET CẢNH BÁO COI THI TỐI NAY/NGÀY MAI & MỐC QUAN TRỌNG GIÁO VIÊN
  // ===================================================================
  function buildTeacherProctorAlertHtml() {
    const list = EO.data?.my_proctors || [];
    if (!list.length) return '';
    const now = getVnNow();
    const tmrIso = addDaysIso(now.iso, 1);
    const todayShifts = list.filter((p) => String(p.exam_date).slice(0, 10) === now.iso);
    const tmrShifts = list.filter((p) => String(p.exam_date).slice(0, 10) === tmrIso);

    // Buổi tối (>=17h): ưu tiên phát sáng rực rỡ lịch coi NGÀY MAI! Ban ngày: ưu tiên HÔM NAY rồi NGÀY MAI!
    const focusShifts = (now.isEvening && tmrShifts.length)
      ? { mode: 'tomorrow', label: 'NHẮC LỊCH COI KIỂM TRA NGÀY MAI — KHÔNG NHẦM LỊCH DẠY!', dateIso: tmrIso, items: tmrShifts }
      : (todayShifts.length
        ? { mode: 'today', label: 'LỊCH COI KIỂM TRA HÔM NAY — LƯU Ý GIỜ PHÁT ĐỀ!', dateIso: now.iso, items: todayShifts }
        : (tmrShifts.length ? { mode: 'tomorrow', label: 'LỊCH COI KIỂM TRA NGÀY MAI', dateIso: tmrIso, items: tmrShifts } : null));

    if (!focusShifts) return '';
    return `
      <div class="v71-proctor-alert ${focusShifts.mode === 'tomorrow' ? 'is-tmr' : 'is-today'}">
        <div class="v71-pa-beam" aria-hidden="true"></div>
        <div class="v71-pa-head">
          <span class="v71-pa-badge">${NP.icon('bell', 'ico-sm')} ${focusShifts.label}</span>
          <strong style="font-size:12.5px;">${getDayNameFromIso(focusShifts.dateIso)} · ${fmtIsoDateVn(focusShifts.dateIso)}</strong>
        </div>
        <div class="v71-pa-list">
          ${focusShifts.items.map((p) => `
            <div class="v71-pa-item">
              <div style="flex:1; min-width:0;">
                <div style="font-size:13.5px; font-weight:900;">Phòng ${NP.esc(p.room_code || '—')}${p.grade ? ` (Khối ${p.grade})` : ''} · Buổi ${NP.esc(p.session_part)}${p.subject_name ? ` · Môn ${NP.esc(p.subject_name)}` : ''}</div>
                <div style="font-size:11.8px; opacity:0.92;">Vai trò: <strong>${NP.esc(p.duty_role || 'Coi kiểm tra')}</strong>${p.release_time ? ` · Giờ phát đề: <strong>${NP.esc(p.release_time)}</strong>` : ''}${p.work_time ? ` (${NP.esc(p.work_time)})` : ''}</div>
              </div>
              <button type="button" class="btn btn-sm v71-pa-mapbtn" data-jump-room="${p.grade || (p.session_part === 'Chiều' ? 10 : 12)}:${NP.esc(p.room_code || '')}" data-jump-ses="${p.session_part === 'Chiều' ? 'afternoon' : 'morning'}">Xem sơ đồ ›</button>
            </div>`).join('')}
        </div>
      </div>`;
  }

  function buildTeacherMilestonesWidgetHtml(maxItems = 5) {
    const all = (EO.data?.milestones || []).map((m) => Object.assign({}, m, { _days: daysUntil(m.milestone_date) }));
    const upcoming = all.filter((m) => m._days === null || m._days >= -2).slice(0, maxItems);
    if (!upcoming.length) return '';
    return `
      <div class="card v71-ms-card" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong style="display:inline-flex; align-items:center; gap:6px;">${NP.icon('bell', 'ico-sm')} Các mốc thời gian quan trọng của Giáo viên</strong>
          <span class="badge badge-warm">${upcoming.length} mốc sắp tới</span>
        </div>
        <div class="card-body" style="padding:10px 12px; display:flex; flex-direction:column; gap:7px;">
          ${upcoming.map((m) => {
            const d = m._days;
            const isSoon = d !== null && d >= 0 && d <= 3;
            const tagTxt = d === 0 ? 'HÔM NAY!' : (d === 1 ? 'NGÀY MAI!' : (d < 0 ? `Đã qua ${Math.abs(d)} ngày` : `Còn ${d} ngày`));
            const tagCls = (d === 0 || d === 1 || m.priority === 'urgent') ? 'badge-danger' : (isSoon || m.priority === 'important' ? 'badge-warm' : 'badge-teal');
            return `<div class="v71-ms-row ${isSoon ? 'is-soon' : ''}">
              <div class="v71-ms-datebox">
                <strong>${fmtIsoDateVn(m.milestone_date).slice(0, 5)}</strong>
                <span>${NP.esc(m.week_label || getDayNameFromIso(m.milestone_date))}</span>
              </div>
              <div style="flex:1; min-width:0;">
                <div style="font-size:13.2px; font-weight:800; color:var(--text-main);">${NP.esc(m.title)}</div>
                ${m.note ? `<div style="font-size:11.6px; color:var(--text-sub); margin-top:2px;">${NP.esc(m.note)}</div>` : ''}
              </div>
              <span class="badge ${tagCls}" style="white-space:nowrap;">${tagTxt}</span>
            </div>`;
          }).join('')}
        </div>
      </div>`;
  }

  function bindProctorMapJumpButtons(root) {
    if (!root) return;
    root.querySelectorAll('[data-jump-room]').forEach((b) => {
      b.onclick = () => {
        EO.mapMode = b.dataset.jumpSes || 'morning';
        EO.mapSelectedKey = b.dataset.jumpRoom || '';
        EO.gvInfoSubTab = 'map';
        if (NP.state.session?.role === 'teacher') {
          NP.state.teacherTab = 'teacher_info';
          NP.renderTeacherShell();
        }
      };
    });
  }

  // ===================================================================
  // 4. ADMIN TAB: KHẢO THÍ, LỊCH THI, COI THI, MỐC GV & SƠ ĐỒ (INLINE 100%)
  // ===================================================================
  async function renderAdminExamOpsTab(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Trung tâm Khảo thí &amp; Mốc thời gian...</p></div></div>`;
    await loadHub(true);

    const schedules = EO.data.schedules || [];
    const proctors = EO.data.all_proctors || [];
    const milestones = EO.data.milestones || [];
    const sub = EO.adminSubTab || 'schedule';

    container.innerHTML = `
      <div class="v66-kpi-row" style="margin-bottom:10px;">
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('calendar', 'ico-sm')}</span><strong class="v66-kpi-num">${schedules.length}</strong></div>
          <div class="v66-kpi-lbl">Ca kiểm tra 3 khối</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('users', 'ico-sm')}</span><strong class="v66-kpi-num">${proctors.length}</strong></div>
          <div class="v66-kpi-lbl">Lượt GV coi kiểm tra</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('bell', 'ico-sm')}</span><strong class="v66-kpi-num">${milestones.length}</strong></div>
          <div class="v66-kpi-lbl">Mốc thông báo GV</div>
        </div>
      </div>

      <div class="v67-sw-tabs v73-cols-5" style="margin-bottom:12px;">
        <button type="button" class="v67-sw-tab ${sub === 'schedule' ? 'active' : ''}" data-eo-sub="schedule">Lịch thi (${schedules.length})</button>
        <button type="button" class="v67-sw-tab ${sub === 'multiroom' ? 'active' : ''}" data-eo-sub="multiroom">Phân phòng</button>
        <button type="button" class="v67-sw-tab ${sub === 'proctor' ? 'active' : ''}" data-eo-sub="proctor">Coi thi (${proctors.length})</button>
        <button type="button" class="v67-sw-tab ${sub === 'milestones' ? 'active' : ''}" data-eo-sub="milestones">Mốc GV (${milestones.length})</button>
        <button type="button" class="v67-sw-tab ${sub === 'map' ? 'active' : ''}" data-eo-sub="map">Sơ đồ</button>
      </div>
      <div id="v71-eo-adm-body"></div>`;

    container.querySelectorAll('[data-eo-sub]').forEach((b) => {
      b.onclick = () => { EO.adminSubTab = b.dataset.eoSub; renderAdminExamOpsTab(container); };
    });

    const body = document.getElementById('v71-eo-adm-body');
    if (sub === 'schedule') renderAdminScheduleInline(body, () => renderAdminExamOpsTab(container));
    else if (sub === 'multiroom') NP.StudentPillars?.renderAdminMultiRoomInline?.(body);
    else if (sub === 'proctor') renderAdminProctorInline(body, () => renderAdminExamOpsTab(container));
    else if (sub === 'milestones') renderAdminMilestonesInline(body, () => renderAdminExamOpsTab(container));
    else renderAdminMapAndRanges(body);
  }

  function renderAdminScheduleInline(body, onReload) {
    let staged = [], lastFile = null, lastRaw = '';
    const existing = EO.data.schedules || [];
    body.innerHTML = `
      <div class="card" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Nạp Lịch Kiểm tra 3 Khối (Kéo thả trực tiếp trong trang)</strong>
          <button type="button" class="btn btn-outline btn-sm" id="btn-eo-test-ai">${NP.icon('shield', 'ico-sm')} Kiểm tra khóa AI</button>
        </div>
        <div class="card-body">
          <div class="form-group" style="margin-bottom:8px;">
            <label class="form-label">Tên kỳ kiểm tra</label>
            <input id="eo-sch-title" class="form-control" value="Kiểm tra Cuối Học kì I · 2026–2027" />
          </div>
          <div class="v65-dz" id="eo-sch-dz" tabindex="0" role="button">
            <input id="eo-sch-inp" type="file" accept=".pdf,.xlsx,.xls,.docx,.csv,image/*" style="display:none;" />
            <div class="v65-dz-ico">${NP.icon('upload', 'ico-lg')}</div>
            <div class="v65-dz-title">Kéo thả file Lịch Kiểm tra (PDF / Excel / Word / Ảnh) vào đây</div>
            <div class="v65-dz-sub">Tự tách đúng Khối 10 (Chiều), Khối 11 &amp; 12 (Sáng), tự bung ca gộp môn &amp; tự sửa giờ buổi chiều • Dán ảnh <strong>Ctrl+V</strong></div>
            <div class="v65-dz-file" id="eo-sch-file" style="display:none;"></div>
          </div>
          <div id="eo-sch-pv" style="margin-top:10px;"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><strong>Lịch kiểm tra đang phát hành (${existing.length} ca thi)</strong></div>
        <div class="card-body" style="padding:8px;">
          ${!existing.length ? `<div class="empty-state" style="padding:20px;"><p style="font-size:13px; color:var(--text-muted);">Chưa phát hành lịch kiểm tra nào.</p></div>` : buildExamScheduleTableHtml(existing, true)}
        </div>
      </div>`;

    document.getElementById('btn-eo-test-ai').onclick = testVaultConnection;
    const dz = document.getElementById('eo-sch-dz'), inp = document.getElementById('eo-sch-inp');
    const dzF = document.getElementById('eo-sch-file'), pv = document.getElementById('eo-sch-pv');

    const renderStaged = (srcLabel) => {
      if (!staged.length) {
        pv.innerHTML = `<div class="info-banner warm" style="align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <div>Chưa tách được lịch thi bằng bộ đọc Offline. Bấm nút bên phải để AI đọc trực tiếp.</div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-sch-ai">Đọc Lịch thi bằng AI</button>
        </div>`;
        document.getElementById('btn-sch-ai').onclick = runAi;
        return;
      }
      pv.innerHTML = `
        <div class="info-banner success" style="margin-bottom:8px; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <div>✓ Đã đọc <strong>${staged.length} ca kiểm tra</strong> (K12: ${staged.filter((x)=>x.grade==12).length} · K11: ${staged.filter((x)=>x.grade==11).length} · K10: ${staged.filter((x)=>x.grade==10).length}) • ${NP.esc(srcLabel)}</div>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn btn-outline btn-sm" id="btn-sch-ai-re">↻ Đọc AI</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-sch-pub">${NP.icon('check', 'ico-sm')} Phát hành ngay</button>
          </div>
        </div>
        <div style="max-height:220px; overflow-y:auto; border:1px solid var(--border); border-radius:10px;">${buildExamScheduleTableHtml(staged, true)}</div>`;
      document.getElementById('btn-sch-ai-re').onclick = runAi;
      document.getElementById('btn-sch-pub').onclick = async () => {
        const btn = document.getElementById('btn-sch-pub');
        btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang phát hành...`;
        try {
          const r = await NP.rpc('rpc_admin_save_exam_schedule', {
            p_token: NP.state.session.token,
            p_exam_title: document.getElementById('eo-sch-title').value.trim(),
            p_mode: 'replace',
            p_rows: staged
          }, 18000);
          NP.toast(r.message || 'Đã phát hành Lịch kiểm tra!', 'success'); NP.CalendarTimeline?.logAudit?.('exam_schedule', 'all', 'Phát hành Lịch kiểm tra: ' + (document.getElementById('eo-sch-title')?.value?.trim() || '3 Khối'), 'Đã cập nhật ' + staged.length + ' ca kiểm tra cho các khối 10, 11, 12.', { total_slots: staged.length });
          onReload();
        } catch (err) { NP.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Phát hành ngay'; }
      };
    };

    const runAi = async () => {
      if (!lastFile) return;
      pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>AI đang đọc Lịch Kiểm tra từ <strong>${NP.esc(lastFile.name)}</strong>...</div></div>`;
      try {
        staged = await callVaultAiParser('parse_exam_schedule', lastFile, lastRaw);
        renderStaged('AI Vision V7.1');
      } catch (err) { pv.innerHTML = `<div class="info-banner danger"><strong>Lỗi đọc AI:</strong> ${NP.esc(err.message)}</div>`; }
    };

    const handle = async (f) => {
      if (!f) return;
      lastFile = f; lastRaw = ''; staged = [];
      dz.classList.add('has-file'); dzF.style.display = 'inline-flex';
      dzF.innerHTML = `<span class="badge badge-teal">LỊCH THI</span><strong>${NP.esc(f.name)}</strong><span class="v65-dz-chg">Đổi tệp</span>`;
      pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>Đang bóc tách Lịch kiểm tra...</div></div>`;
      try {
        const res = await parseExamScheduleFromFile(f);
        lastRaw = res.rawText || '';
        if (res.isImage) return runAi();
        staged = res.rows || [];
        renderStaged('Offline <0,4s');
      } catch (err) { pv.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`; }
    };

    dz.onclick = () => inp.click();
    inp.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handle(f); };
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); }));
    dz.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) handle(f); });
  }

  function renderAdminProctorInline(body, onReload) {
    let staged = [], lastFile = null, lastRaw = '';
    const existing = EO.data.all_proctors || [];
    body.innerHTML = `
      <div class="card" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Nạp Phân công Giáo viên Coi kiểm tra (Inline)</strong>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn btn-soft btn-sm" id="btn-pr-sample">${NP.icon('download', 'ico-sm')} Excel mẫu</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-pr-add1">${NP.icon('plus', 'ico-sm')} Thêm lẻ 1 ca</button>
          </div>
        </div>
        <div class="card-body">
          <div class="v65-dz" id="eo-pr-dz" tabindex="0" role="button">
            <input id="eo-pr-inp" type="file" accept=".xlsx,.xls,.docx,.pdf,.csv,image/*" style="display:none;" />
            <div class="v65-dz-ico">${NP.icon('upload', 'ico-lg')}</div>
            <div class="v65-dz-title">Kéo thả file Phân công Coi kiểm tra (Excel / Word / PDF / Ảnh) vào đây</div>
            <div class="v65-dz-sub">Tự khớp Họ tên đầy đủ giáo viên → Gửi cảnh báo sáng rực vào tối hôm trước để GV tuyệt đối không nhầm lịch coi &amp; lịch dạy!</div>
            <div class="v65-dz-file" id="eo-pr-file" style="display:none;"></div>
          </div>
          <div id="eo-pr-pv" style="margin-top:10px;"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><strong>Danh sách phân công coi thi hiện tại (${existing.length} lượt)</strong></div>
        <div class="card-body" style="padding:8px;">
          ${!existing.length ? `<div class="empty-state" style="padding:20px;"><p style="font-size:13px; color:var(--text-muted);">Chưa nạp bảng phân công giáo viên coi kiểm tra.</p></div>` : `
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Ngày</th><th>Buổi</th><th>Phòng</th><th>Môn / Giờ phát</th><th>Giáo viên coi thi</th><th>Vai trò</th></tr></thead>
              <tbody>
                ${existing.slice(0, 120).map((p) => `<tr>
                  <td style="white-space:nowrap;"><strong>${fmtIsoDateVn(p.exam_date)}</strong><div style="font-size:10.5px; color:var(--text-muted);">${getDayNameFromIso(p.exam_date)}</div></td>
                  <td><span class="badge ${p.session_part === 'Chiều' ? 'badge-warm' : 'badge-teal'}">${NP.esc(p.session_part)}</span></td>
                  <td><strong class="code-mono">${NP.esc(p.room_code || '—')}</strong>${p.grade ? ` (K${p.grade})` : ''}</td>
                  <td>${NP.esc(p.subject_name || '—')}${p.release_time ? `<div style="font-size:11px; color:var(--primary-hover);">Phát đề: ${NP.esc(p.release_time)}</div>` : ''}</td>
                  <td><strong>${NP.esc(p.teacher_name_raw)}</strong>${p.teacher_id ? ' <span style="color:#10B981;" title="Đã khớp tài khoản GV">✓</span>' : ''}</td>
                  <td><span class="badge badge-gray">${NP.esc(p.duty_role || 'Coi thi')}</span></td>
                </tr>`).join('')}
              </tbody>
            </table></div>`}
        </div>
      </div>`;

    document.getElementById('btn-pr-sample').onclick = () => {
      if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
      const wb = window.XLSX.utils.book_new();
      const rows = [
        ['Ngày', 'Buổi', 'Khối', 'Môn thi', 'Giờ phát đề', 'Phòng', 'Giám thị 1', 'Giám thị 2'],
        ['28/12/2026', 'Sáng', 12, 'Tiếng Anh', '7h25', 'P1', 'Đặng Ngọc Phú', 'Lê Thị Sim'],
        ['28/12/2026', 'Sáng', 12, 'Vật lí / Địa lí', '8h55', 'P2', 'Nguyễn Thị Ngọc Hiếu', 'Phạm Xuân Dũng'],
        ['28/12/2026', 'Chiều', 10, 'Ngữ văn', '13h40', 'P11', 'Nguyễn Thị Vân', 'Trần Văn Trình']
      ];
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(rows), 'PhanCongCoiThi');
      window.XLSX.writeFile(wb, 'Mau_PhanCong_CoiKiemTra_CVAA.xlsx');
      NP.toast('Đã tải file Excel mẫu Phân công Coi kiểm tra!', 'success');
    };

    document.getElementById('btn-pr-add1').onclick = () => {
      const todayIso = getVnNow().iso;
      NP.openModal({
        title: 'Thêm nhanh 1 lượt phân công coi thi', icon: 'users', size: 'sm',
        bodyHtml: `
          <div class="form-grid-2">
            <div class="form-group"><label class="form-label">Ngày coi thi *</label><input id="pr1-dt" class="form-control" type="date" value="${todayIso}" /></div>
            <div class="form-group"><label class="form-label">Buổi</label><select id="pr1-ses" class="form-control"><option value="Sáng">Sáng (K11 &amp; K12)</option><option value="Chiều">Chiều (Khối 10)</option></select></div>
          </div>
          <div class="form-grid-2">
            <div class="form-group"><label class="form-label">Khối</label><select id="pr1-gr" class="form-control"><option value="12">Khối 12</option><option value="11">Khối 11</option><option value="10">Khối 10</option></select></div>
            <div class="form-group"><label class="form-label">Phòng thi *</label><input id="pr1-rm" class="form-control code-mono" placeholder="VD: P3" /></div>
          </div>
          <div class="form-group"><label class="form-label">Họ tên Giáo viên coi thi *</label><input id="pr1-gv" class="form-control" placeholder="VD: Đặng Ngọc Phú" /></div>
          <div class="form-grid-2">
            <div class="form-group"><label class="form-label">Môn / Ca thi</label><input id="pr1-sub" class="form-control" placeholder="VD: Vật lí" /></div>
            <div class="form-group"><label class="form-label">Giờ phát đề</label><input id="pr1-rel" class="form-control" value="7h25" /></div>
          </div>`,
        footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button type="button" class="btn btn-primary btn-sm" id="btn-pr1-save">Lưu ca coi thi</button>`
      });
      document.getElementById('btn-pr1-save').onclick = async () => {
        const gv = document.getElementById('pr1-gv').value.trim();
        const dt = document.getElementById('pr1-dt').value;
        if (!gv || !dt) return NP.toast('Nhập đủ Ngày và Tên giáo viên.', 'warn');
        try {
          await NP.rpc('rpc_admin_save_proctor_assignments', {
            p_token: NP.state.session.token, p_exam_title: 'Phân công coi kiểm tra', p_mode: 'merge',
            p_rows: [{
              exam_date: dt, session_part: document.getElementById('pr1-ses').value,
              grade: Number(document.getElementById('pr1-gr').value),
              room_code: document.getElementById('pr1-rm').value.trim().toUpperCase(),
              teacher_name: resolveFullTeacherName(gv),
              subject_name: document.getElementById('pr1-sub').value.trim(),
              release_time: document.getElementById('pr1-rel').value.trim(),
              duty_role: 'Coi kiểm tra'
            }]
          });
          NP.closeModal(); NP.toast('Đã thêm ca coi kiểm tra!', 'success'); onReload();
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    };

    const dz = document.getElementById('eo-pr-dz'), inp = document.getElementById('eo-pr-inp');
    const dzF = document.getElementById('eo-pr-file'), pv = document.getElementById('eo-pr-pv');

    const renderStaged = (srcLabel) => {
      if (!staged.length) {
        pv.innerHTML = `<div class="info-banner warm" style="align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <div>Chưa tách được lịch coi thi bằng bộ đọc Offline. Bấm nút bên phải để AI đọc bảng phân công.</div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-pr-ai">Đọc Coi thi bằng AI</button>
        </div>`;
        document.getElementById('btn-pr-ai').onclick = runAi;
        return;
      }
      pv.innerHTML = `
        <div class="info-banner success" style="margin-bottom:8px; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <div>✓ Đã đọc <strong>${staged.length} lượt giáo viên coi thi</strong> • ${NP.esc(srcLabel)}</div>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn btn-outline btn-sm" id="btn-pr-ai-re">↻ Đọc AI</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-pr-pub">${NP.icon('check', 'ico-sm')} Lưu &amp; Thông báo GV</button>
          </div>
        </div>
        <div class="table-wrap" style="max-height:200px; overflow-y:auto; border:1px solid var(--border); border-radius:10px;">
          <table class="data-table"><thead><tr><th>Ngày</th><th>Buổi</th><th>Phòng</th><th>Giáo viên</th><th>Vai trò</th></tr></thead><tbody>
            ${staged.slice(0, 60).map((p) => `<tr><td>${fmtIsoDateVn(p.exam_date)}</td><td>${NP.esc(p.session_part)}</td><td class="code-mono"><strong>${NP.esc(p.room_code)}</strong></td><td><strong>${NP.esc(p.teacher_name)}</strong></td><td>${NP.esc(p.duty_role)}</td></tr>`).join('')}
          </tbody></table>
        </div>`;
      document.getElementById('btn-pr-ai-re').onclick = runAi;
      document.getElementById('btn-pr-pub').onclick = async () => {
        const btn = document.getElementById('btn-pr-pub');
        btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
        try {
          const r = await NP.rpc('rpc_admin_save_proctor_assignments', {
            p_token: NP.state.session.token, p_exam_title: 'Phân công coi kiểm tra', p_mode: 'replace', p_rows: staged
          }, 20000);
          NP.toast(r.message || 'Đã lưu phân công coi kiểm tra!', 'success'); NP.CalendarTimeline?.logAudit?.('proctor', 'teacher', 'Cập nhật Phân công Giáo viên Coi kiểm tra', 'Đã lưu ' + staged.length + ' lượt giám thị coi kiểm tra theo phòng.', { total_shifts: staged.length });
          onReload();
        } catch (err) { NP.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Lưu & Thông báo GV'; }
      };
    };

    const runAi = async () => {
      if (!lastFile) return;
      pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>AI đang bóc tách bảng Phân công Coi kiểm tra...</div></div>`;
      try {
        const rawRows = await callVaultAiParser('parse_proctor_assignments', lastFile, lastRaw);
        staged = rawRows.map((x) => Object.assign({}, x, { teacher_name: resolveFullTeacherName(x.teacher_name, '', x.subject_name) }));
        renderStaged('AI Vision V7.1');
      } catch (err) { pv.innerHTML = `<div class="info-banner danger"><strong>Lỗi đọc AI:</strong> ${NP.esc(err.message)}</div>`; }
    };

    const handle = async (f) => {
      if (!f) return;
      lastFile = f; lastRaw = ''; staged = [];
      dz.classList.add('has-file'); dzF.style.display = 'inline-flex';
      dzF.innerHTML = `<span class="badge badge-teal">COI THI</span><strong>${NP.esc(f.name)}</strong><span class="v65-dz-chg">Đổi tệp</span>`;
      pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>Đang đọc bảng phân công coi thi...</div></div>`;
      try {
        const res = await parseProctorFromFile(f);
        lastRaw = res.rawText || '';
        if (res.isImage) return runAi();
        staged = res.rows || [];
        renderStaged('Offline <0,4s');
      } catch (err) { pv.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`; }
    };

    dz.onclick = () => inp.click();
    inp.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handle(f); };
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); }));
    dz.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) handle(f); });
  }

  function renderAdminMilestonesInline(body, onReload) {
    const list = EO.data.milestones || [];
    const todayIso = getVnNow().iso;
    body.innerHTML = `
      <div class="card" style="margin-bottom:12px;">
        <div class="card-header"><strong>Thêm Mốc Thời Gian Quan Trọng (Thông báo tới tất cả Giáo viên)</strong></div>
        <div class="card-body">
          <div class="form-grid-3">
            <div class="form-group" style="grid-column:span 2;"><label class="form-label">Nội dung mốc thời gian *</label><input id="ms-title" class="form-control" placeholder="VD: Hết hạn nhập điểm lên vnEdu / Kiểm tra sổ điểm, hồ sơ chuyên môn" /></div>
            <div class="form-group"><label class="form-label">Ngày thực hiện *</label><input id="ms-date" class="form-control" type="date" value="${todayIso}" /></div>
          </div>
          <div class="form-grid-3">
            <div class="form-group"><label class="form-label">Tuần học</label><input id="ms-week" class="form-control" placeholder="VD: Tuần 12, Tuần 20..." /></div>
            <div class="form-group"><label class="form-label">Mức độ ưu tiên</label>
              <select id="ms-prio" class="form-control">
                <option value="urgent">Khẩn cấp / Hạn chót (Đỏ)</option>
                <option value="important" selected>Quan trọng (Cam)</option>
                <option value="normal">Thông báo thường (Xanh)</option>
              </select>
            </div>
            <div class="form-group"><label class="form-label">Ghi chú thêm</label><input id="ms-note" class="form-control" placeholder="VD: Các tổ trưởng ký duyệt trước 17h" /></div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-ms-add">${NP.icon('plus', 'ico-sm')} Đăng mốc thông báo cho toàn thể GV</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><strong>Các mốc đang hiển thị trên Cổng Giáo viên (${list.length})</strong></div>
        <div class="card-body" style="padding:10px 12px; display:flex; flex-direction:column; gap:8px;">
          ${!list.length ? `<div class="empty-state" style="padding:18px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có mốc thời gian nào. Thêm các mốc kiểm tra hồ sơ, hạn nhập điểm vnEdu ở khung trên.</p></div>` : list.map((m) => `
            <div class="v71-ms-row">
              <div class="v71-ms-datebox"><strong>${fmtIsoDateVn(m.milestone_date)}</strong><span>${NP.esc(m.week_label || '')}</span></div>
              <div style="flex:1; min-width:0;">
                <div style="font-size:13.5px; font-weight:800;">${NP.esc(m.title)}</div>
                ${m.note ? `<div style="font-size:11.8px; color:var(--text-sub);">${NP.esc(m.note)}</div>` : ''}
              </div>
              <button type="button" class="btn-icon danger" data-del-ms="${m.id}" title="Xóa mốc">${NP.icon('trash', 'ico-sm')}</button>
            </div>`).join('')}
        </div>
      </div>`;

    document.getElementById('btn-ms-add').onclick = async () => {
      const title = document.getElementById('ms-title').value.trim();
      const dt = document.getElementById('ms-date').value;
      if (!title || !dt) return NP.toast('Nhập đủ Nội dung và Ngày thực hiện.', 'warn');
      try {
        const r = await NP.rpc('rpc_admin_save_teacher_milestone', {
          p_token: NP.state.session.token,
          p_payload: {
            title, milestone_date: dt,
            week_label: document.getElementById('ms-week').value.trim(),
            priority: document.getElementById('ms-prio').value,
            note: document.getElementById('ms-note').value.trim(),
            is_pinned: document.getElementById('ms-prio').value === 'urgent'
          }
        });
        NP.toast(r.message || 'Đã thêm mốc thông báo!', 'success');
        onReload();
      } catch (err) { NP.toast(err.message, 'error'); }
    };

    body.querySelectorAll('[data-del-ms]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Xóa mốc thông báo này?')) return;
        try {
          await NP.rpc('rpc_admin_delete_teacher_milestone', { p_token: NP.state.session.token, p_id: b.dataset.delMs });
          NP.toast('Đã xóa mốc thông báo.', 'success');
          onReload();
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });
  }

  function renderAdminMapAndRanges(body) {
    body.innerHTML = `<div class="card"><div class="card-body" style="padding:10px 12px;" id="v71-adm-map-slot"></div></div>`;
    renderInteractiveCampusMap(document.getElementById('v71-adm-map-slot'));
  }

  function buildExamScheduleTableHtml(list, showGrade = true) {
    const now = getVnNow();
    const tmrIso = addDaysIso(now.iso, 1);
    return `<div class="table-wrap"><table class="data-table">
      <thead><tr>${showGrade ? '<th>Khối</th>' : ''}<th>Ngày thi</th><th>Buổi</th><th>Môn kiểm tra</th><th>Thời lượng</th><th>Phát đề</th><th>Tính giờ làm bài</th></tr></thead>
      <tbody>
        ${list.map((x) => {
          const dIso = String(x.exam_date || '').slice(0, 10);
          const isToday = dIso === now.iso;
          const isTmr = dIso === tmrIso;
          const rowCls = isToday ? 'v71-sch-today' : (isTmr ? 'v71-sch-tmr' : '');
          return `<tr class="${rowCls}">
            ${showGrade ? `<td><span class="badge ${x.grade == 12 ? 'badge-teal' : (x.grade == 11 ? 'badge-gray' : 'badge-success')}">K${x.grade}</span></td>` : ''}
            <td style="white-space:nowrap;">
              <strong>${fmtIsoDateVn(dIso)}</strong>
              <div style="font-size:10.8px; color:var(--text-muted);">${NP.esc(x.day_label || getDayNameFromIso(dIso))}${isToday ? ' · <strong style="color:#DC2626;">HÔM NAY</strong>' : (isTmr ? ' · <strong style="color:#D97706;">NGÀY MAI</strong>' : '')}</div>
            </td>
            <td><span class="badge ${x.session_part === 'Chiều' ? 'badge-warm' : 'badge-teal'}">${NP.esc(x.session_part)}</span></td>
            <td><strong>${NP.esc(x.subject_name)}</strong></td>
            <td>${NP.esc(x.duration_text || '45 phút')}</td>
            <td class="code-mono" style="font-weight:800; color:#DC2626;">${NP.esc(x.release_time || '—')}</td>
            <td class="code-mono">${NP.esc(x.work_time || '—')}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table></div>`;
  }

  // ===================================================================
  // 5. DANH MỤC "THÔNG TIN HỌC SINH" (DIGITAL ID + SBD + LỊCH THI + SƠ ĐỒ)
  // ===================================================================
  async function renderStudentInfoHub(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Hồ sơ Học sinh, Lịch kiểm tra &amp; Sơ đồ phòng thi...</p></div></div>`;
    await loadHub(true);
    const u = NP.state?.session?.user || {};
    const cls = u.class_code || EO.data.class_code || '';
    const grade = /^12/.test(cls) ? 12 : (/^11/.test(cls) ? 11 : (/^10/.test(cls) ? 10 : 12));
    const sbd = u.exam_sbd || EO.data.exam_sbd || '';
    const gvcn = toTitleCaseVi(EO.data.homeroom_teacher || '');
    const mySch = (EO.data.schedules || []).filter((x) => Number(x.grade) === grade);
    const myRoom = findStudentAssignedRoom(grade, sbd);
    const subjects = NP.Modules?.studentHub?.getSubjectCardsData ? NP.Modules.studentHub.getSubjectCardsData() : [];

    container.innerHTML = `
      <!-- Thẻ Căn cước Học sinh Điện tử -->
      <div class="v71-id-card">
        <div class="v71-id-top">
          <div class="v71-id-ava">${NP.initials(u.full_name || 'HS')}</div>
          <div style="flex:1; min-width:0;">
            <div style="font-size:11px; font-weight:800; letter-spacing:0.06em; opacity:0.86;">THẺ THÔNG TIN HỌC SINH · THPT CHU VĂN AN A</div>
            <div style="font-size:18px; font-weight:900; line-height:1.25; margin-top:2px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;"><span>${NP.esc(u.full_name || '')}</span>${NP.ConductAnalytics?.getStudentOfficer?.()?.role_title ? `<span class="badge badge-warm v72-officer-pill" style="font-size:10.5px;">${NP.icon('star', 'ico-xs')} ${NP.esc(NP.ConductAnalytics.getStudentOfficer().role_title)}</span>` : ''}</div>
            <div style="font-size:12.5px; opacity:0.92; margin-top:3px;">Lớp <strong>${NP.esc(cls)}</strong>${u.order_index ? ` · STT <strong>${u.order_index}</strong>` : ''}${gvcn ? ` · GVCN: <strong>${NP.esc(gvcn)}</strong>` : ''}</div>
          </div>
        </div>
        <div class="v71-id-codes">
          <div class="v71-id-cbox">
            <span>MÃ HỌC SINH vnEdu (10 SỐ)</span>
            <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
              <strong class="code-mono">${NP.esc(u.vnedu_code || '—')}</strong>
              <button type="button" class="v71-copy-mini" id="btn-copy-vnedu" title="Sao chép Mã vnEdu">${NP.icon('copy', 'ico-sm')}</button>
            </div>
          </div>
          <div class="v71-id-cbox is-sbd">
            <span>SỐ BÁO DANH TÔ PHIẾU (8 SỐ)</span>
            <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
              <strong class="code-mono">${NP.esc(sbd || 'Chưa cấp SBD')}</strong>
              ${sbd ? `<button type="button" class="v71-copy-mini" id="btn-copy-sbd" title="Sao chép SBD">${NP.icon('copy', 'ico-sm')}</button>` : ''}
            </div>
          </div>
        </div>
        ${myRoom ? `<div class="v71-id-room">${NP.icon('mapPin', 'ico-xs')} Phòng kiểm tra của em: <strong>Phòng ${NP.esc(myRoom.room_code)} (Khối ${grade} · Ca ${NP.esc(myRoom.session_part)})</strong></div>` : ''}
        <div style="margin-top:9px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; padding-top:8px; border-top:1px dashed rgba(255,255,255,0.28);">
          <span style="font-size:11.8px; opacity:0.94;">Môn thi TN tự chọn: <strong>${Array.isArray(u.extra_fields?.grad_subjects) && u.extra_fields.grad_subjects.length ? NP.esc(u.extra_fields.grad_subjects.join(', ')) : 'Chưa cập nhật'}</strong></span>
          <button type="button" class="btn btn-sm" id="btn-v80-stu-self-edit" style="background:rgba(255,255,255,0.22); color:#FFF; border:1px solid rgba(255,255,255,0.45); font-size:11.5px; padding:4px 10px;">${NP.icon('edit', 'ico-sm')} Cập nhật thông tin / Môn thi TN</button>
        </div>
      </div>

      <!-- Lịch kiểm tra của riêng Khối em -->
      <div class="card" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Lịch kiểm tra Khối ${grade} (${grade === 10 ? 'Buổi Chiều' : 'Buổi Sáng'})</strong>
          <span class="badge badge-teal">${mySch.length} môn</span>
        </div>
        <div class="card-body" style="padding:8px;">
          ${!mySch.length ? `<div class="empty-state" style="padding:20px;"><p style="font-size:13px; color:var(--text-muted);">Nhà trường chưa phát hành lịch kiểm tra cho Khối ${grade}.</p></div>` : buildExamScheduleTableHtml(mySch, false)}
        </div>
      </div>

      <!-- Sơ đồ Phòng kiểm tra Tương tác -->
      <div class="card" style="margin-bottom:12px;">
        <div class="card-header"><strong>Sơ đồ Phòng kiểm tra · Trường THPT Chu Văn An A</strong></div>
        <div class="card-body" style="padding:10px 12px;" id="v71-stu-map-slot"></div>
      </div>

      <!-- Danh sách Môn học & Họ tên đầy đủ GVBM -->
      <div class="card">
        <div class="card-header"><strong>Giáo viên bộ môn giảng dạy lớp ${NP.esc(cls)} (${subjects.length} môn)</strong></div>
        <div class="card-body" style="padding:8px;">
          ${!subjects.length ? `<div class="empty-state" style="padding:18px;"><p style="font-size:13px; color:var(--text-muted);">Đang đồng bộ danh sách giáo viên bộ môn...</p></div>` : `
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Môn học</th><th>Giáo viên bộ môn</th></tr></thead>
              <tbody>
                ${subjects.map((s) => `<tr><td><span class="badge badge-teal">${NP.esc(s.subject)}</span></td><td><strong>${NP.esc(toTitleCaseVi(s.teacherText))}</strong></td></tr>`).join('')}
              </tbody>
            </table></div>`}
        </div>
      </div>`;

    const bSelfEd = document.getElementById('btn-v80-stu-self-edit');
    if (bSelfEd) bSelfEd.onclick = () => NP.Profile360?.openStudentSelfUpdateModal?.(() => renderStudentInfoHub(container));
    const bVn = document.getElementById('btn-copy-vnedu');
    if (bVn) bVn.onclick = async () => { try { await navigator.clipboard.writeText(u.vnedu_code || ''); NP.toast('Đã sao chép Mã vnEdu!', 'success'); } catch (e) {} };
    const bSb = document.getElementById('btn-copy-sbd');
    if (bSb) bSb.onclick = async () => { try { await navigator.clipboard.writeText(sbd); NP.toast('Đã sao chép Số báo danh 8 số!', 'success'); } catch (e) {} };

    renderInteractiveCampusMap(document.getElementById('v71-stu-map-slot'), {
      mode: grade === 10 ? 'afternoon' : 'morning',
      highlightKey: myRoom ? `${grade}:${String(myRoom.room_code).toUpperCase()}` : ''
    });
  }

  // ===================================================================
  // 6. DANH MỤC "THÔNG TIN GIÁO VIÊN" (LỚP DẠY + TKB + COI THI + MỐC + SƠ ĐỒ)
  // ===================================================================
  async function renderTeacherInfoHub(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Hồ sơ Công tác, Lịch coi kiểm tra &amp; Sơ đồ...</p></div></div>`;
    await loadHub(true);
    const u = NP.state?.session?.user || {};
    const myAssign = NP.Ecosystem?.state?.myAssignments || [];
    const myClasses = NP.Ecosystem?.getMyPccmClassCodes ? NP.Ecosystem.getMyPccmClassCodes() : (NP.state.classes || []).map((c) => c.code);
    const mySubjs = NP.Ecosystem?.getMySubjects ? NP.Ecosystem.getMySubjects() : [u.subject_specialty || 'Vật lí'];
    const hrAssign = myAssign.find((a) => a.is_homeroom);
    const hrCls = hrAssign?.class_code || u.homeroom_class_code || '';
    const pref = NP.Ecosystem?.getSubjectPrefix ? NP.Ecosystem.getSubjectPrefix(mySubjs[0]) : '02';
    const myProctors = EO.data.my_proctors || [];
    const schedules = EO.data.schedules || [];
    const ecoSet = NP.Ecosystem?.state?.settings || {};
    const sub = EO.gvInfoSubTab || 'overview';

    // Thẻ đếm ngược ngắn gọn cho Giáo viên (Giữa/Cuối kì & Tốt nghiệp THPT)
    const buildGvCdChip = (title, dt) => {
      const d = daysUntil(dt);
      if (!title || d === null || d < 0) return '';
      return `<div class="v71-gv-cd">
        <div><div style="font-size:11.8px; font-weight:800; color:var(--text-main);">${NP.esc(title)}</div><div style="font-size:10.8px; color:var(--text-sub);">Ngày ${fmtIsoDateVn(dt)}</div></div>
        <div class="v71-gv-cddays"><strong>${d}</strong><span>ngày</span></div>
      </div>`;
    };
    const cdHtml = [
      buildGvCdChip(ecoSet.countdown_1011_title || '', ecoSet.countdown_1011_date || ''),
      buildGvCdChip(ecoSet.countdown_title || '', ecoSet.countdown_date || '')
    ].filter(Boolean).join('');

    container.innerHTML = `
      ${buildTeacherProctorAlertHtml()}

      <div class="v71-id-card is-teacher">
        <div class="v71-id-top">
          <div class="v71-id-ava">${NP.initials(u.full_name || 'GV')}</div>
          <div style="flex:1; min-width:0;">
            <div style="font-size:11px; font-weight:800; letter-spacing:0.06em; opacity:0.86;">HỒ SƠ CÔNG TÁC GIÁO VIÊN · THPT CHU VĂN AN A</div>
            <div style="font-size:18px; font-weight:900; line-height:1.25; margin-top:2px;">${NP.esc(u.full_name || '')}</div>
            <div style="font-size:12.5px; opacity:0.92; margin-top:3px;">Môn: <strong>${NP.esc(mySubjs.join(', '))}</strong> · Đầu mã Bộ GD: <span class="v80-gd-code-pill">${pref}01–${pref}04</span>${hrCls ? ` · GVCN: <strong>${NP.esc(hrCls)}</strong>` : ''}</div>
          </div>
        </div>
        <div class="v71-gv-classes">
          <span style="font-size:11px; font-weight:800; opacity:0.88;">CÁC LỚP PHỤ TRÁCH (${myClasses.length}):</span>
          ${myClasses.length ? myClasses.map((c) => `<span class="v71-cls-pill">${NP.esc(c)}</span>`).join('') : '<span style="font-size:12px; opacity:0.85;">Chưa gắn phân công lớp (Admin nạp PCCM để tự động đồng bộ)</span>'}
        </div>
      </div>

      ${cdHtml ? `<div class="v71-gv-cd-grid">${cdHtml}</div>` : ''}

      <div class="v67-sw-tabs v68-cols-4" style="margin-bottom:12px;">
        <button type="button" class="v67-sw-tab ${sub === 'overview' ? 'active' : ''}" data-gvi-sub="overview">Tổng quan &amp; Mốc</button>
        <button type="button" class="v67-sw-tab ${sub === 'proctor' ? 'active' : ''}" data-gvi-sub="proctor">Lịch coi (${myProctors.length})</button>
        <button type="button" class="v67-sw-tab ${sub === 'schedule' ? 'active' : ''}" data-gvi-sub="schedule">Lịch thi (${schedules.length})</button>
        <button type="button" class="v67-sw-tab ${sub === 'map' ? 'active' : ''}" data-gvi-sub="map">Sơ đồ phòng</button>
      </div>

      <div id="v71-gvi-body"></div>`;

    bindProctorMapJumpButtons(container);
    container.querySelectorAll('[data-gvi-sub]').forEach((b) => {
      b.onclick = () => { EO.gvInfoSubTab = b.dataset.gviSub; renderTeacherInfoHub(container); };
    });

    const body = document.getElementById('v71-gvi-body');
    if (sub === 'overview') {
      body.innerHTML = `
        ${buildTeacherMilestonesWidgetHtml(10) || `<div class="card" style="margin-bottom:12px;"><div class="card-body" style="font-size:13px; color:var(--text-muted);">Hiện chưa có mốc thời gian quan trọng mới nào.</div></div>`}
        <div id="v71-gvi-tkb-slot"></div>`;
      if (NP.TkbConduct?.renderTeacherScheduleView) {
        await NP.TkbConduct.renderTeacherScheduleView(document.getElementById('v71-gvi-tkb-slot'));
      }
    } else if (sub === 'proctor') {
      const now = getVnNow();
      const tmrIso = addDaysIso(now.iso, 1);
      body.innerHTML = `
        <div class="card">
          <div class="card-header"><strong>Lịch phân công coi kiểm tra của thầy/cô (${myProctors.length} ca)</strong></div>
          <div class="card-body" style="padding:10px 12px;">
            ${!myProctors.length ? `<div class="empty-state" style="padding:22px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có lịch phân công coi kiểm tra nào gắn với tài khoản của thầy/cô.</p></div>` : `
              <div style="display:flex; flex-direction:column; gap:8px;">
                ${myProctors.map((p) => {
                  const dIso = String(p.exam_date || '').slice(0, 10);
                  const isToday = dIso === now.iso, isTmr = dIso === tmrIso;
                  return `<div class="v71-proctor-row ${isToday ? 'is-today' : (isTmr ? 'is-tmr' : '')}">
                    <div class="v71-ms-datebox"><strong>${fmtIsoDateVn(dIso).slice(0, 5)}</strong><span>${getDayNameFromIso(dIso)}</span></div>
                    <div style="flex:1; min-width:0;">
                      <div style="font-size:13.5px; font-weight:900;">Phòng ${NP.esc(p.room_code || '—')}${p.grade ? ` (Khối ${p.grade})` : ''} · Buổi ${NP.esc(p.session_part)}${isToday ? ' <span class="badge badge-danger" style="font-size:10px;">HÔM NAY</span>' : (isTmr ? ' <span class="badge badge-warm" style="font-size:10px;">NGÀY MAI</span>' : '')}</div>
                      <div style="font-size:12px; color:var(--text-sub); margin-top:2px;">${p.subject_name ? `Môn: <strong>${NP.esc(p.subject_name)}</strong> · ` : ''}Vai trò: <strong>${NP.esc(p.duty_role || 'Coi kiểm tra')}</strong>${p.release_time ? ` · Phát đề: <strong style="color:#DC2626;">${NP.esc(p.release_time)}</strong>` : ''}</div>
                    </div>
                    <button type="button" class="btn btn-soft btn-sm" data-jump-room="${p.grade || (p.session_part === 'Chiều' ? 10 : 12)}:${NP.esc(p.room_code || '')}" data-jump-ses="${p.session_part === 'Chiều' ? 'afternoon' : 'morning'}">Sơ đồ ›</button>
                  </div>`;
                }).join('')}
              </div>`}
          </div>
        </div>`;
      bindProctorMapJumpButtons(body);
    } else if (sub === 'schedule') {
      body.innerHTML = `
        <div class="card">
          <div class="card-header"><strong>Lịch kiểm tra toàn trường (3 Khối · 10, 11, 12)</strong></div>
          <div class="card-body" style="padding:8px;">
            ${!schedules.length ? `<div class="empty-state" style="padding:22px;"><p style="font-size:13px; color:var(--text-muted);">Nhà trường chưa phát hành lịch kiểm tra.</p></div>` : buildExamScheduleTableHtml(schedules, true)}
          </div>
        </div>`;
    } else {
      body.innerHTML = `<div class="card"><div class="card-body" style="padding:10px 12px;" id="v71-gvi-map-slot"></div></div>`;
      renderInteractiveCampusMap(document.getElementById('v71-gvi-map-slot'));
    }
  }

  NP.ExamOps = {
    version: 'V8.0',
    state: EO,
    loadHub,
    resolveFullTeacherName,
    toTitleCaseVi,
    testVaultConnection,
    renderInteractiveCampusMap,
    renderAdminExamOpsTab,
    renderStudentInfoHub,
    renderTeacherInfoHub,
    buildTeacherProctorAlertHtml,
    buildTeacherMilestonesWidgetHtml,
    bindProctorMapJumpButtons,
    clearCache: () => { EO.loaded = false; EO.mapSelectedKey = ''; }
  };
})();
