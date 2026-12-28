// =====================================================================
// NGỌC PHÚ PHYSICS v4.6 Pro: roster-hybrid.js
// Danh bạ toàn trường + Bộ đệm Offline (~76 KB) cho đa giáo viên:
// 1. Sửa triệt để lỗi trống cột SBD khi xuất Excel:
//    - Bộ đọc PDF thông minh đa bố cục (chuẩn hóa NFC, hỗ trợ cột Giới
//      tính, ngày sinh 1-2 chữ số, lớp 10A1..12C12, SBD 6-8 số)
//    - Tự đối chiếu & ghép SBD 4 tầng ngay trên trình duyệt (bỏ dấu,
//      không lệch NFC/NFD macOS) rồi cập nhật thẳng theo mã vnEdu lên
//      Supabase & bộ đệm Offline
// 2. Nạp file Excel .xls/.xlsx an toàn 100% (defval: '', chống sparse)
// 3. Xuất file Excel tổng hợp toàn trường tự giãn độ rộng cột đẹp mắt
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const CACHE_KEY = 'np_school_roster_cache_v4';
  const PDFJS_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  const RSTATE = {
    school_code: 'CVAA_DN',
    school_name: NP.CONFIG.SCHOOL_NAME || 'TRƯỜNG THPT CHU VĂN AN A',
    academic_year: '2026-2027',
    roster_version: 0,
    updated_at: null,
    students: [],
    bySbd8: new Map(),
    byVnedu8: new Map(),
    byVneduFull: new Map(),
    byNameDob: new Map(),
    byNameCls: new Map(),
    byNameOnly: new Map(),
    classesMap: new Map(),
    syncPromise: null
  };

  function digitsOnly(s) {
    return String(s == null ? '' : s).replace(/\D/g, '');
  }

  function last8(s) {
    const d = digitsOnly(s);
    if (!d) return '';
    return d.length >= 8 ? d.slice(-8) : d.padStart(8, '0');
  }

  function nfc(s) {
    try { return String(s == null ? '' : s).normalize('NFC'); }
    catch (e) { return String(s == null ? '' : s); }
  }

  function compactName(s) {
    return NP.removeAccents(nfc(s)).replace(/[^a-z0-9]/g, '');
  }

  function normDob(s) {
    if (s == null || s === '') return '';
    if (typeof s === 'number' && s > 20000 && s < 60000) {
      const utc = new Date(Math.round((s - 25569) * 86400 * 1000));
      if (!isNaN(utc.getTime())) {
        const dd = String(utc.getUTCDate()).padStart(2, '0');
        const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
        return `${dd}/${mm}/${utc.getUTCFullYear()}`;
      }
    }
    const raw = nfc(s).trim();
    if (/^\d{5}$/.test(raw)) {
      const num = Number(raw);
      if (num > 20000 && num < 60000) return normDob(num);
    }
    const m = raw.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
    if (!m) return raw;
    const dd = m[1].padStart(2, '0');
    const mm = m[2].padStart(2, '0');
    const yy = m[3].length === 2 ? ('20' + m[3]) : m[3];
    return `${dd}/${mm}/${yy}`;
  }

  function unpackRow(arr) {
    if (!Array.isArray(arr)) return arr;
    const ho = nfc(arr[6] || '').trim();
    const ten = nfc(arr[7] || '').trim();
    const vnedu = digitsOnly(arr[3]);
    return {
      roster_id: arr[0] || null,
      order_index: Number(arr[1]) || 1,
      class_code: nfc(arr[2] || '').trim().toUpperCase(),
      vnedu_code: vnedu,
      vnedu_last8: arr[4] ? String(arr[4]) : last8(vnedu),
      exam_sbd: digitsOnly(arr[5]),
      last_name: ho,
      first_name: ten,
      full_name: `${ho} ${ten}`.trim(),
      dob_text: normDob(arr[8]),
      exam_room: nfc(arr[9] || '').trim(),
      status_note: nfc(arr[10] || '').trim()
    };
  }

  function packRow(st) {
    return [
      st.roster_id || st.id || null,
      Number(st.order_index) || 1,
      st.class_code || '',
      st.vnedu_code || '',
      st.vnedu_last8 || last8(st.vnedu_code),
      st.exam_sbd || '',
      st.last_name || '',
      st.first_name || '',
      st.dob_text || '',
      st.exam_room || '',
      st.status_note || st.student_note || ''
    ];
  }

  function rebuildIndexes() {
    RSTATE.bySbd8.clear();
    RSTATE.byVnedu8.clear();
    RSTATE.byVneduFull.clear();
    RSTATE.byNameDob.clear();
    RSTATE.byNameCls.clear();
    RSTATE.byNameOnly.clear();
    RSTATE.classesMap.clear();

    const addMap = (map, key, obj) => {
      if (!key) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(obj);
    };

    for (const st of RSTATE.students) {
      const cName = compactName(st.full_name || `${st.last_name} ${st.first_name}`);
      if (st.exam_sbd && st.exam_sbd.length >= 6) addMap(RSTATE.bySbd8, last8(st.exam_sbd), st);
      if (st.vnedu_last8) addMap(RSTATE.byVnedu8, st.vnedu_last8, st);
      if (st.vnedu_code) RSTATE.byVneduFull.set(st.vnedu_code, st);
      if (cName && st.dob_text) addMap(RSTATE.byNameDob, `${cName}|${normDob(st.dob_text)}`, st);
      if (cName && st.class_code) addMap(RSTATE.byNameCls, `${cName}|${st.class_code}`, st);
      if (cName) addMap(RSTATE.byNameOnly, cName, st);

      if (st.class_code) {
        if (!RSTATE.classesMap.has(st.class_code)) {
          const gm = st.class_code.match(/^(\d{2})/);
          RSTATE.classesMap.set(st.class_code, {
            class_code: st.class_code,
            grade: gm ? Number(gm[1]) : 12,
            student_count: 0,
            sbd_count: 0
          });
        }
        const ci = RSTATE.classesMap.get(st.class_code);
        ci.student_count++;
        if (st.exam_sbd && st.exam_sbd.length >= 6) ci.sbd_count++;
      }
    }
  }

  function loadCacheFromStorage() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return false;
      const obj = JSON.parse(raw);
      if (!obj || !Array.isArray(obj.rows)) return false;
      RSTATE.school_code = obj.school_code || 'CVAA_DN';
      RSTATE.school_name = obj.school_name || NP.CONFIG.SCHOOL_NAME;
      RSTATE.academic_year = obj.academic_year || '2026-2027';
      RSTATE.roster_version = Number(obj.roster_version) || 0;
      RSTATE.updated_at = obj.updated_at || null;
      RSTATE.students = obj.rows.map(unpackRow);
      rebuildIndexes();
      return true;
    } catch (e) { return false; }
  }

  function saveCacheToStorage() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({
        school_code: RSTATE.school_code,
        school_name: RSTATE.school_name,
        academic_year: RSTATE.academic_year,
        roster_version: RSTATE.roster_version,
        updated_at: new Date().toISOString(),
        rows: RSTATE.students.map(packRow)
      }));
      return true;
    } catch (e) { return false; }
  }

  loadCacheFromStorage();

  // ===================================================================
  // 1. ĐỒNG BỘ MÔ HÌNH LAI VỚI SUPABASE (0 KB KHI KHÔNG ĐỔI VERSION)
  // ===================================================================
  async function syncFromCloud(force = false) {
    const token = NP.state?.session?.token;
    if (!token || NP.state?.session?.role !== 'teacher') return getSummary();
    if (RSTATE.syncPromise && !force) return RSTATE.syncPromise;

    RSTATE.syncPromise = (async () => {
      try {
        const res = await NP.rpc('rpc_school_roster_download', {
          p_token: token,
          p_client_version: force ? 0 : (RSTATE.roster_version || 0)
        });
        if (res && res.up_to_date) return getSummary();
        if (res && Array.isArray(res.rows)) {
          RSTATE.school_code = res.school_code || RSTATE.school_code;
          RSTATE.school_name = res.school_name || RSTATE.school_name;
          RSTATE.academic_year = res.academic_year || RSTATE.academic_year;
          RSTATE.roster_version = Number(res.roster_version) || 1;
          RSTATE.students = res.rows.map(unpackRow);
          rebuildIndexes();
          saveCacheToStorage();
        }
      } catch (e) {} finally { RSTATE.syncPromise = null; }
      return getSummary();
    })();

    return RSTATE.syncPromise;
  }

  function getCombinedStudentsForOmr() {
    const out = [], seenVn = new Set();
    const myStudents = (NP.state?.students || []).filter((s) => !s.is_archived);

    for (const s of myStudents) {
      const v = digitsOnly(s.vnedu_code);
      const ref = v ? RSTATE.byVneduFull.get(v) : null;
      const sbd = digitsOnly(s.exam_sbd) || (ref ? ref.exam_sbd : '');
      out.push({
        id: s.id, roster_id: ref ? ref.roster_id : null,
        class_id: s.class_id, class_code: s.class_code, order_index: s.order_index,
        vnedu_code: v, vnedu_last8: last8(v), exam_sbd: sbd,
        last_name: s.last_name, first_name: s.first_name, full_name: s.full_name,
        dob_text: s.dob_text, exam_room: s.exam_room || (ref ? ref.exam_room : ''),
        status_note: s.student_note || (ref ? ref.status_note : ''), is_my_student: true
      });
      if (v) seenVn.add(v);
    }

    for (const rs of RSTATE.students) {
      if (rs.vnedu_code && seenVn.has(rs.vnedu_code)) continue;
      out.push({
        id: null, roster_id: rs.roster_id, class_id: null,
        class_code: rs.class_code, order_index: rs.order_index,
        vnedu_code: rs.vnedu_code, vnedu_last8: rs.vnedu_last8, exam_sbd: rs.exam_sbd,
        last_name: rs.last_name, first_name: rs.first_name, full_name: rs.full_name,
        dob_text: rs.dob_text, exam_room: rs.exam_room, status_note: rs.status_note,
        is_my_student: false
      });
    }
    return out;
  }

  // ===================================================================
  // 2. TRA CỨU ĐỊNH DANH KÉP O(1) (AUTO | SBD 8 SỐ | VNEDU 8 SỐ)
  // ===================================================================
  function matchCode(codeRaw, patternRaw = '', mode = 'auto', preferredClassCodes = null, extraList = null) {
    const clean = digitsOnly(codeRaw);
    const pat = String(patternRaw || '').replace(/[^0-9?]/g, '');
    if (clean.length < 4 && (pat.match(/[0-9]/g) || []).length < 6) {
      return { matched: null, matchedMode: '', confidence: 'none', ambiguous: false, suggestions: [] };
    }
    const pool = Array.isArray(extraList) && extraList.length ? extraList : getCombinedStudentsForOmr();
    if (!pool.length) return { matched: null, matchedMode: '', confidence: 'none', ambiguous: false, suggestions: [] };

    const prefSet = Array.isArray(preferredClassCodes) && preferredClassCodes.length
      ? new Set(preferredClassCodes.map((x) => String(x || '').toUpperCase())) : null;
    const isPref = (st) => !prefSet || prefSet.has(String(st.class_code || '').toUpperCase()) || prefSet.has(String(st.class_id || '').toUpperCase());

    const checkExact = (field, tag) => {
      const hits = pool.filter((st) => {
        const val = field === 'sbd' ? digitsOnly(st.exam_sbd) : (st.vnedu_last8 || last8(st.vnedu_code));
        if (!val || val.length < 6) return false;
        return clean.length === 8 ? val === clean : val.endsWith(clean);
      });
      if (hits.length === 1) return { matched: hits[0], matchedMode: tag, confidence: 'exact', ambiguous: false, suggestions: [] };
      if (hits.length > 1) {
        const inP = hits.filter(isPref);
        if (inP.length === 1) return { matched: inP[0], matchedMode: tag, confidence: 'exact_class', ambiguous: false, suggestions: [] };
        return { matched: null, matchedMode: tag, confidence: 'duplicate', ambiguous: true, suggestions: (inP.length ? inP : hits).slice(0, 4) };
      }
      return null;
    };

    if (mode === 'sbd' || mode === 'auto') { const r = checkExact('sbd', 'sbd'); if (r) return r; }
    if (mode === 'vnedu' || mode === 'auto') { const r = checkExact('vnedu', 'vnedu'); if (r) return r; }

    const target8 = pat.length === 8 ? pat : clean.padStart(8, '?');
    if ((target8.match(/[0-9]/g) || []).length < 6) return { matched: null, matchedMode: '', confidence: 'none', ambiguous: false, suggestions: [] };

    const fuzzy = [];
    const evalF = (st, code8, tag) => {
      if (!code8 || code8.length !== 8) return;
      let mis = 0, miss = 0;
      for (let i = 0; i < 8; i++) {
        if (target8[i] === '?') miss++;
        else if (target8[i] !== code8[i]) mis++;
      }
      const dist = mis + miss;
      if (dist <= 2 && mis <= 1) fuzzy.push({ student: st, tag, dist, pref: isPref(st) ? 0 : 1 });
    };

    for (const st of pool) {
      if (mode === 'sbd' || mode === 'auto') evalF(st, st.exam_sbd ? last8(st.exam_sbd) : '', 'sbd');
      if (mode === 'vnedu' || mode === 'auto') evalF(st, st.vnedu_last8 || last8(st.vnedu_code), 'vnedu');
    }

    fuzzy.sort((a, b) => a.dist - b.dist || a.pref - b.pref);
    const dedup = [], seen = new Set();
    for (const f of fuzzy) {
      const k = f.student.vnedu_code || f.student.exam_sbd || f.student.full_name;
      if (!seen.has(k)) { seen.add(k); dedup.push(f); }
    }
    if (dedup.length === 1 && dedup[0].dist === 1 && dedup[0].pref === 0) {
      return { matched: dedup[0].student, matchedMode: dedup[0].tag, confidence: 'fuzzy_auto', ambiguous: false, suggestions: [dedup[0].student] };
    }
    if (dedup.length > 0) {
      return { matched: null, matchedMode: dedup[0].tag, confidence: 'fuzzy_review', ambiguous: true, suggestions: dedup.slice(0, 4).map((x) => x.student) };
    }
    return { matched: null, matchedMode: '', confidence: 'none', ambiguous: false, suggestions: [] };
  }

  // ===================================================================
  // 3. ĐỌC EXCEL (.XLS/.XLSX) AN TOÀN 100% — KHÔNG BAO GIỜ LỖI SPARSE
  // ===================================================================
  async function parseExcelRosterFile(file) {
    if (typeof window.XLSX === 'undefined') {
      throw new Error('Thư viện đọc Excel đang tải, thử lại sau 2 giây.');
    }
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const sheets = [];
    let hasAnySbd = false;

    wb.SheetNames.forEach((snRaw) => {
      const sn = nfc(snRaw || '').trim();
      if (!sn) return;
      if (/^ToanTruong/i.test(sn) && wb.SheetNames.length > 2) return;

      const ws = wb.Sheets[snRaw];
      if (!ws) return;
      const rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
      let gvcn = '';
      let colMap = null;
      const list = [];

      for (let ri = 0; ri < rows.length; ri++) {
        const r = rows[ri];
        if (!Array.isArray(r) || !r.length) continue;

        const cells = Array.from(r, (c) => nfc(c == null ? '' : c).trim());
        for (let ci = 0; ci < cells.length; ci++) {
          const t = cells[ci] || '';
          if (t && t.toUpperCase().includes('GIÁO VIÊN CHỦ NHIỆM')) {
            gvcn = t.split(':').slice(1).join(':').trim();
          }
        }

        const joinedNorm = NP.removeAccents(cells.join(' | '));
        if (!colMap && joinedNorm.includes('stt') && (
          joinedNorm.includes('ma ') || joinedNorm.includes('vnedu') ||
          joinedNorm.includes('so bao danh') || joinedNorm.includes('sbd') ||
          joinedNorm.includes('ho va ten') || joinedNorm.includes('ho dem')
        )) {
          colMap = { stt: -1, vnedu: -1, sbd: -1, ho: -1, ten: -1, full: -1, dob: -1, cls: -1, room: -1, note: -1 };
          cells.forEach((c, ci) => {
            const nc = NP.removeAccents(c || '');
            if (!nc) return;
            if (nc === 'stt' || nc === 'tt') colMap.stt = ci;
            else if ((nc.includes('ma') && (nc.includes('vnedu') || nc.includes('hoc sinh') || nc.includes('hs'))) && !nc.includes('8 so')) colMap.vnedu = ci;
            else if (nc.includes('so bao danh') || nc === 'sbd' || nc.startsWith('sbd ')) colMap.sbd = ci;
            else if (nc.includes('ho dem') || nc.includes('ho va ten dem') || nc === 'ho') colMap.ho = ci;
            else if (nc === 'ten') colMap.ten = ci;
            else if (nc.includes('ho va ten') || nc.includes('ho ten')) colMap.full = ci;
            else if (nc.includes('ngay sinh') || nc === 'ns') colMap.dob = ci;
            else if (nc === 'lop' || nc.startsWith('lop ')) colMap.cls = ci;
            else if (nc.includes('phong')) colMap.room = ci;
            else if (nc.includes('ghi chu')) colMap.note = ci;
          });
          continue;
        }

        let stt, vnedu = '', sbd = '', ho = '', ten = '', full = '', dob = '', cls = sn.toUpperCase(), room = '', note = '';
        if (colMap) {
          stt = parseInt(cells[colMap.stt >= 0 ? colMap.stt : 0] || '', 10);
          vnedu = colMap.vnedu >= 0 ? digitsOnly(cells[colMap.vnedu]) : '';
          sbd = colMap.sbd >= 0 ? digitsOnly(cells[colMap.sbd]) : '';
          ho = colMap.ho >= 0 ? (cells[colMap.ho] || '') : '';
          ten = colMap.ten >= 0 ? (cells[colMap.ten] || '') : '';
          full = colMap.full >= 0 ? (cells[colMap.full] || '') : '';
          dob = colMap.dob >= 0 ? normDob(cells[colMap.dob]) : '';
          if (colMap.cls >= 0 && cells[colMap.cls]) cls = String(cells[colMap.cls]).toUpperCase();
          room = colMap.room >= 0 ? (cells[colMap.room] || '') : '';
          note = colMap.note >= 0 ? (cells[colMap.note] || '') : '';
          if (ho && !ten && colMap.ho >= 0 && colMap.ten < 0 && cells[colMap.ho + 1] && !/\d/.test(cells[colMap.ho + 1])) {
            ten = cells[colMap.ho + 1];
          }
          if (!ten && full) {
            const nextIdx = colMap.full + 1;
            const nextCell = nextIdx < cells.length ? cells[nextIdx] : '';
            const isSplitNameCol =
              colMap.ho < 0 && colMap.ten < 0 &&
              nextIdx !== colMap.dob && nextIdx !== colMap.sbd &&
              nextIdx !== colMap.vnedu && nextIdx !== colMap.cls &&
              nextCell && !/\d/.test(nextCell) && nextCell.length <= 24;
            if (isSplitNameCol) {
              ho = full;
              ten = nextCell;
            } else {
              const sp = full.split(/\s+/).filter(Boolean);
              ten = sp.pop() || '';
              ho = sp.join(' ');
            }
          }
          if (!ten && ho) {
            const sp = ho.split(/\s+/).filter(Boolean);
            if (sp.length >= 2) { ten = sp.pop() || ''; ho = sp.join(' '); }
          }
        } else {
          stt = parseInt(cells[0] || '', 10);
          vnedu = digitsOnly(cells[1]);
          ho = cells[2] || '';
          ten = cells[3] || '';
          dob = normDob(cells[4] || '');
        }

        if (!isNaN(stt) && stt > 0 && (vnedu.length >= 6 || sbd.length >= 6) && (ten || full)) {
          if (sbd.length >= 6) hasAnySbd = true;
          list.push({
            order_index: stt,
            class_code: cls,
            vnedu_code: vnedu,
            exam_sbd: sbd,
            last_name: ho,
            first_name: ten,
            full_name: `${ho} ${ten}`.trim(),
            dob_text: dob,
            homeroom_teacher: gvcn,
            exam_room: room,
            status_note: note
          });
        }
      }

      if (list.length) {
        sheets.push({ code: sn.toUpperCase(), homeroom_teacher: gvcn, students: list });
      }
    });

    return { sheets, hasAnySbd, total: sheets.reduce((s, x) => s + x.students.length, 0) };
  }

  // ===================================================================
  // 4. ĐỌC PDF PHÒNG THI ĐA BỐ CỤC + GHÉP SBD 4 TẦNG NGAY TRÊN TRÌNH DUYỆT
  // ===================================================================
  let pdfjsPromise = null;
  function ensurePdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfjsPromise) return pdfjsPromise;
    pdfjsPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = PDFJS_CDN;
      s.onload = () => {
        if (window.pdfjsLib) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
          resolve(window.pdfjsLib);
        } else reject(new Error('Không khởi tạo được bộ đọc PDF.'));
      };
      s.onerror = () => reject(new Error('Không tải được thư viện đọc PDF.'));
      document.head.appendChild(s);
    });
    return pdfjsPromise;
  }

  function parseStudentLineFromPdf(rawLine, curRoom) {
    const line = nfc(rawLine).replace(/\s+/g, ' ').trim();
    if (!line || line.length < 12) return null;

    const dobMatch = line.match(/\b(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4})\b/);
    if (!dobMatch) return null;
    const dob = normDob(dobMatch[1]);
    const dobIdx = dobMatch.index;

    const beforeDob = line.slice(0, dobIdx).trim();
    const afterDob = line.slice(dobIdx + dobMatch[0].length).trim();

    let sbd = '', vnedu = '';
    const numMatches = [...beforeDob.matchAll(/\b(\d{6,12})\b/g)];
    if (!numMatches.length) return null;

    let sbdEndIdx = 0;
    for (const nm of numMatches) {
      const tok = nm[1];
      if (tok.length >= 9 && !vnedu) vnedu = tok;
      else if (tok.length >= 6 && tok.length <= 8 && !sbd) {
        sbd = (tok.length === 7 && /^2000/.test(tok)) ? ('1' + tok) : tok;
        sbdEndIdx = nm.index + tok.length;
      }
    }
    if (!sbd) return null;

    let namePart = beforeDob.slice(sbdEndIdx).trim();
    namePart = namePart.replace(/^[|\s]+/, '').replace(/\b\d{9,12}\b/g, ' ');
    namePart = namePart.replace(/\b(nam|nữ|nu)\b$/i, '').trim();
    namePart = namePart.replace(/\s+/g, ' ').trim();
    if (namePart.length < 3) return null;

    const clsM = afterDob.match(/\b(1[012][A-ZĐ]\d{1,2})\b/i) || beforeDob.match(/\b(1[012][A-ZĐ]\d{1,2})\b/i);
    const cls = clsM ? clsM[1].toUpperCase() : '';
    const note = /nghỉ\s*học|bỏ\s*học|vắng/i.test(afterDob) ? 'NGHỈ HỌC' : '';

    return {
      exam_sbd: sbd,
      vnedu_code: vnedu,
      full_name: namePart,
      dob_text: dob,
      class_code: cls,
      exam_room: curRoom || '',
      status_note: note
    };
  }

  async function parsePdfSbdFiles(fileList, onProgress) {
    const pdfjs = await ensurePdfJs();
    const files = Array.from(fileList || []);
    const records = [], seenSbd = new Set();

    for (let fi = 0; fi < files.length; fi++) {
      const f = files[fi];
      if (onProgress) onProgress(`Đang đọc PDF (${fi + 1}/${files.length}): ${f.name}...`);
      const pdf = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise;

      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        const buckets = [];
        for (const it of content.items || []) {
          const str = nfc(it.str || '').trim();
          if (!str) continue;
          const y = it.transform[5], x = it.transform[4];
          let b = buckets.find((k) => Math.abs(k.y - y) <= 3.6);
          if (!b) { b = { y, items: [] }; buckets.push(b); }
          b.items.push({ x, str });
        }
        buckets.sort((a, b) => b.y - a.y);

        let room = '';
        for (const b of buckets) {
          b.items.sort((a, c) => a.x - c.x);
          const line = b.items.map((x) => x.str).join(' ').replace(/\s+/g, ' ').trim();
          const rm = line.match(/Ph[òo]ng\s*(?:thi|s[ốo]|kt)?\s*[:.\-]?\s*(\d{1,3})\b/i);
          if (rm && line.length < 60) { room = rm[1].padStart(2, '0'); continue; }

          const rec = parseStudentLineFromPdf(line, room);
          if (rec && !seenSbd.has(rec.exam_sbd)) {
            seenSbd.add(rec.exam_sbd);
            records.push(rec);
          }
        }
      }
    }
    return records;
  }

  function mergePdfRecordsIntoLocalRoster(pdfRecs) {
    rebuildIndexes();
    const enrichedForCloud = [];
    const unmatchedForFallback = [];
    let matchedCount = 0;

    for (const rec of pdfRecs) {
      let target = null;
      const cName = compactName(rec.full_name);
      const nDob = normDob(rec.dob_text);
      const cls = String(rec.class_code || '').toUpperCase();
      const sbdGrade = /^(10|11|12)/.test(rec.exam_sbd) ? rec.exam_sbd.slice(0, 2) : '';

      if (rec.vnedu_code && RSTATE.byVneduFull.has(rec.vnedu_code)) {
        target = RSTATE.byVneduFull.get(rec.vnedu_code);
      }
      if (!target && cName && nDob) {
        const hits = RSTATE.byNameDob.get(`${cName}|${nDob}`) || [];
        if (hits.length === 1) target = hits[0];
        else if (hits.length > 1) {
          target = hits.find((h) => cls && h.class_code === cls) ||
                   hits.find((h) => sbdGrade && h.class_code.startsWith(sbdGrade)) ||
                   hits[0];
        }
      }
      if (!target && cName && cls) {
        const hits = RSTATE.byNameCls.get(`${cName}|${cls}`) || [];
        if (hits.length === 1) target = hits[0];
      }
      if (!target && cName) {
        const hits = RSTATE.byNameOnly.get(cName) || [];
        const inGrade = sbdGrade ? hits.filter((h) => h.class_code.startsWith(sbdGrade)) : hits;
        if (inGrade.length === 1) target = inGrade[0];
      }

      if (target) {
        target.exam_sbd = rec.exam_sbd;
        if (rec.exam_room) target.exam_room = rec.exam_room;
        if (rec.status_note) target.status_note = rec.status_note;
        matchedCount++;
        enrichedForCloud.push({
          order_index: target.order_index,
          class_code: target.class_code,
          vnedu_code: target.vnedu_code,
          exam_sbd: target.exam_sbd,
          last_name: target.last_name,
          first_name: target.first_name,
          full_name: target.full_name,
          dob_text: target.dob_text,
          exam_room: target.exam_room || '',
          status_note: target.status_note || ''
        });
      } else {
        unmatchedForFallback.push(rec);
      }
    }

    if (matchedCount > 0) {
      rebuildIndexes();
      saveCacheToStorage();
    }
    return { matchedCount, enrichedForCloud, unmatchedForFallback };
  }

  // ===================================================================
  // 5. XUẤT EXCEL TỔNG HỢP TOÀN TRƯỜNG (ĐỦ SBD 8 SỐ + GIÃN CỘT ĐẸP)
  // ===================================================================
  function autoWidthSheet(ws, rowsObj) {
    if (!ws || !rowsObj.length) return;
    const keys = Object.keys(rowsObj[0]);
    ws['!cols'] = keys.map((k) => {
      let maxLen = k.length + 2;
      for (let i = 0; i < Math.min(rowsObj.length, 300); i++) {
        const v = String(rowsObj[i][k] ?? '');
        if (v.length + 2 > maxLen) maxLen = v.length + 2;
      }
      return { wch: Math.min(34, Math.max(8, maxLen)) };
    });
  }

  function exportSchoolRosterExcel() {
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
    const list = RSTATE.students.length ? RSTATE.students : getCombinedStudentsForOmr();
    if (!list.length) return NP.toast('Chưa có danh sách học sinh toàn trường.', 'warn');

    const wb = window.XLSX.utils.book_new();
    const sortedAll = [...list].sort((a, b) =>
      String(a.class_code || '').localeCompare(String(b.class_code || '')) || ((a.order_index || 999) - (b.order_index || 999))
    );

    const toRow = (s) => ({
      'STT': s.order_index,
      'Mã học sinh (vnEdu)': s.vnedu_code || '',
      '8 số cuối vnEdu': s.vnedu_last8 || last8(s.vnedu_code),
      'Số báo danh (8 số)': s.exam_sbd || '',
      'Họ và tên đệm': s.last_name || '',
      'Tên': s.first_name || '',
      'Họ và tên': s.full_name || '',
      'Ngày sinh': s.dob_text || '',
      'Lớp': s.class_code || '',
      'Phòng thi': s.exam_room || '',
      'Ghi chú': s.status_note || ''
    });

    const allRows = sortedAll.map(toRow);
    const wsAll = window.XLSX.utils.json_to_sheet(allRows);
    autoWidthSheet(wsAll, allRows);
    window.XLSX.utils.book_append_sheet(wb, wsAll, 'ToanTruong');

    const byCls = new Map();
    sortedAll.forEach((s) => {
      const c = s.class_code || 'Khac';
      if (!byCls.has(c)) byCls.set(c, []);
      byCls.get(c).push(s);
    });
    [...byCls.keys()].sort().forEach((c) => {
      const cRows = byCls.get(c).map(toRow);
      const wsC = window.XLSX.utils.json_to_sheet(cRows);
      autoWidthSheet(wsC, cRows);
      window.XLSX.utils.book_append_sheet(wb, wsC, c.slice(0, 31));
    });

    const sbdCount = sortedAll.filter((x) => x.exam_sbd && x.exam_sbd.length >= 6).length;
    const fname = `DanhBa_ToanTruong_${sortedAll.length}HS_vnEdu_SBD.xlsx`;
    window.XLSX.writeFile(wb, fname);
    NP.toast(`Đã xuất ${sortedAll.length} HS (${byCls.size} lớp • ${sbdCount} có SBD)!`, sbdCount ? 'success' : 'warn');
  }

  function exportOfflineJson() {
    const list = RSTATE.students.length ? RSTATE.students : getCombinedStudentsForOmr();
    if (!list.length) return NP.toast('Chưa có dữ liệu học sinh.', 'warn');
    const pack = {
      format: 'NP_ROSTER_V4',
      school_code: RSTATE.school_code,
      school_name: RSTATE.school_name,
      academic_year: RSTATE.academic_year,
      roster_version: RSTATE.roster_version || 1,
      exported_at: new Date().toISOString(),
      rows: list.map(packRow)
    };
    const blob = new Blob([JSON.stringify(pack)], { type: 'application/json;charset=utf-8' });
    const fname = `DanhBaOffline_${RSTATE.school_code}_${list.length}HS.json`;
    if (NP.CV1239?.shareOrDownloadFile) {
      NP.CV1239.shareOrDownloadFile(blob, fname, 'Gói danh bạ Offline');
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = fname; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
    NP.toast(`Đã xuất gói Offline (${list.length} HS • ${(blob.size / 1024).toFixed(1)} KB)!`, 'success');
  }

  async function importOfflineJsonFile(file) {
    const obj = JSON.parse(await file.text());
    if (!obj || !Array.isArray(obj.rows) || !obj.rows.length) {
      throw new Error('File không đúng định dạng gói Offline (.json).');
    }
    RSTATE.school_code = obj.school_code || RSTATE.school_code;
    RSTATE.school_name = obj.school_name || RSTATE.school_name;
    RSTATE.academic_year = obj.academic_year || RSTATE.academic_year;
    RSTATE.roster_version = Number(obj.roster_version) || (RSTATE.roster_version + 1);
    RSTATE.students = obj.rows.map(unpackRow);
    rebuildIndexes();
    saveCacheToStorage();
    return RSTATE.students.length;
  }

  function getSummary() {
    const withSbd = RSTATE.students.filter((s) => s.exam_sbd && s.exam_sbd.length >= 6).length;
    return {
      school_code: RSTATE.school_code,
      school_name: RSTATE.school_name,
      roster_version: RSTATE.roster_version,
      total_students: RSTATE.students.length,
      with_sbd_count: withSbd,
      classes: [...RSTATE.classesMap.values()].sort((a, b) => a.class_code.localeCompare(b.class_code))
    };
  }

  // ===================================================================
  // 6. HỘP THOẠI DANH BẠ TOÀN TRƯỜNG (NGẮN GỌN, ĐỒNG BỘ 1 CHẠM)
  // ===================================================================
  async function openSchoolRosterModal(onAfterSync) {
    NP.openModal({
      title: 'Danh bạ toàn trường',
      icon: 'users',
      size: 'lg',
      bodyHtml: `<div style="text-align:center; padding:24px;"><div class="spinner-ring" style="margin:0 auto 10px;"></div><div style="font-size:13px; color:var(--text-sub);">Đang tải danh bạ...</div></div>`
    });

    await syncFromCloud(false);
    let meta = null;
    try { meta = await NP.rpc('rpc_school_roster_meta', { p_token: NP.state.session.token }); } catch (e) {}

    const sum = getSummary();
    const classes = (meta && Array.isArray(meta.classes) && meta.classes.length) ? meta.classes : sum.classes;
    const totalSt = Math.max(meta ? (meta.total_students || 0) : 0, sum.total_students);
    const withSbd = Math.max(meta ? (meta.with_sbd_count || 0) : 0, sum.with_sbd_count);
    const myClassCodes = new Set((NP.state.classes || []).map((c) => String(c.code).toUpperCase()));

    NP.openModal({
      title: 'Danh bạ toàn trường',
      icon: 'users',
      size: 'lg',
      bodyHtml: `
        <div class="info-banner teal" style="margin-bottom:10px;">
          ${NP.icon('cloudCheck', 'ico-sm')}
          <div>
            <strong>${NP.esc(meta?.school_name || sum.school_name)}</strong> • <strong>${totalSt} học sinh</strong> (${classes.length} lớp) • Có SBD: <strong>${withSbd}/${totalSt}</strong><br/>
            Đệm Offline trên máy: <strong>${sum.total_students} HS</strong> (${sum.with_sbd_count} SBD).
          </div>
        </div>

        <div class="role-tabs" style="grid-template-columns:repeat(3,1fr); margin-bottom:12px;">
          <button type="button" class="role-tab active" data-rtab="pick">1. Chọn lớp dạy</button>
          <button type="button" class="role-tab" data-rtab="upload">2. Nạp Excel / PDF</button>
          <button type="button" class="role-tab" data-rtab="offline">3. Xuất &amp; Offline</button>
        </div>

        <div id="rtab-pick">
          ${!classes.length ? `
            <div class="info-banner warm">Chưa có danh bạ trường. Mở tab <strong>2. Nạp Excel / PDF</strong> để nạp 1 lần dùng chung.</div>
          ` : `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
              <strong style="font-size:13px;">Chọn lớp cần đồng bộ:</strong>
              <div style="display:flex; gap:5px; flex-wrap:wrap;">
                <button type="button" class="btn btn-outline btn-sm" data-rgrade="10">Khối 10</button>
                <button type="button" class="btn btn-outline btn-sm" data-rgrade="11">Khối 11</button>
                <button type="button" class="btn btn-outline btn-sm" data-rgrade="12">Khối 12</button>
                <button type="button" class="btn btn-outline btn-sm" id="btn-r-all">Tất cả</button>
              </div>
            </div>
            <div class="sheet-pick-grid" id="r-cls-grid">
              ${classes.map((c) => {
                const picked = myClassCodes.has(String(c.class_code).toUpperCase());
                const locCls = RSTATE.classesMap.get(String(c.class_code).toUpperCase());
                const sbdShow = Math.max(c.sbd_count || 0, locCls ? locCls.sbd_count : 0);
                return `<label class="sheet-pick-item ${picked ? 'selected' : ''}">
                  <input type="checkbox" class="r-cls-chk" value="${NP.esc(c.class_code)}" data-grade="${c.grade || 12}" ${picked ? 'checked' : ''} />
                  <div>
                    <strong>Lớp ${NP.esc(c.class_code)}</strong>
                    <div style="font-size:11.5px; color:var(--text-sub);">${c.student_count} HS • SBD: ${sbdShow}</div>
                  </div>
                </label>`;
              }).join('')}
            </div>
            <div style="margin-top:12px; display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap;">
              <button type="button" class="btn btn-soft btn-sm" id="btn-r-refresh-cache">${NP.icon('refresh', 'ico-sm')} Đồng bộ Offline</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-r-sync-my">${NP.icon('check', 'ico-sm')} Lấy các lớp đã chọn</button>
            </div>
          `}
        </div>

        <div id="rtab-upload" style="display:none;">
          <div class="form-group">
            <label class="form-label">Bước 1: Nạp file Excel danh sách học sinh (<code>.xls</code> / <code>.xlsx</code>)</label>
            <input id="r-inp-xls" class="form-control" type="file" accept=".xls,.xlsx" />
          </div>
          <div class="form-group">
            <label class="form-label">Bước 2: Nạp các file PDF phòng kiểm tra để ghép SBD 8 số</label>
            <input id="r-inp-pdf" class="form-control" type="file" accept=".pdf" multiple />
            <p class="form-hint">Chọn cùng lúc nhiều file PDF (Khối 10, 11, 12). Hệ thống tự chuẩn hóa tiếng Việt &amp; ghép SBD theo Họ tên + Ngày sinh.</p>
          </div>
          <div id="r-upload-status" style="font-size:12.5px; font-weight:700; color:var(--primary-hover);"></div>
        </div>

        <div id="rtab-offline" style="display:none;">
          <div style="display:flex; flex-direction:column; gap:8px; margin-bottom:10px;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-r-exp-xlsx">${NP.icon('download', 'ico-sm')} Tải Excel tổng hợp toàn trường (${totalSt} HS • ${withSbd} SBD)</button>
            <button type="button" class="btn btn-soft btn-sm" id="btn-r-exp-json">${NP.icon('share', 'ico-sm')} Xuất / Gửi gói chấm Offline (.json)</button>
            <label class="btn btn-outline btn-sm" style="cursor:pointer; justify-content:center;">
              ${NP.icon('upload', 'ico-sm')} Nạp gói Offline (.json) vào máy này
              <input id="r-inp-json" type="file" accept=".json" style="display:none;" />
            </label>
          </div>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });

    document.querySelectorAll('[data-rtab]').forEach((b) => {
      b.onclick = () => {
        const t = b.dataset.rtab;
        document.querySelectorAll('[data-rtab]').forEach((x) => x.classList.toggle('active', x.dataset.rtab === t));
        ['pick', 'upload', 'offline'].forEach((k) => {
          const pane = document.getElementById(`rtab-${k}`);
          if (pane) pane.style.display = k === t ? '' : 'none';
        });
      };
    });

    const syncClsStyle = () => document.querySelectorAll('.r-cls-chk').forEach((c) => c.closest('label').classList.toggle('selected', c.checked));
    document.querySelectorAll('.r-cls-chk').forEach((c) => { c.onchange = syncClsStyle; });
    document.querySelectorAll('[data-rgrade]').forEach((b) => {
      b.onclick = () => { document.querySelectorAll(`.r-cls-chk[data-grade="${b.dataset.rgrade}"]`).forEach((c) => { c.checked = true; }); syncClsStyle(); };
    });
    const allB = document.getElementById('btn-r-all');
    if (allB) allB.onclick = () => {
      const chks = [...document.querySelectorAll('.r-cls-chk')];
      const allOn = chks.every((c) => c.checked);
      chks.forEach((c) => { c.checked = !allOn; });
      syncClsStyle();
    };

    const refBtn = document.getElementById('btn-r-refresh-cache');
    if (refBtn) refBtn.onclick = async () => {
      refBtn.disabled = true;
      const s = await syncFromCloud(true);
      NP.toast(`Đã đồng bộ Offline ${s.total_students} HS (${s.with_sbd_count} SBD)!`, 'success');
      openSchoolRosterModal(onAfterSync);
    };

    const syncMyBtn = document.getElementById('btn-r-sync-my');
    if (syncMyBtn) syncMyBtn.onclick = async () => {
      const picked = [...document.querySelectorAll('.r-cls-chk:checked')].map((c) => c.value);
      if (!picked.length) return NP.toast('Chọn ít nhất 1 lớp.', 'warn');
      syncMyBtn.disabled = true;
      syncMyBtn.innerHTML = `<span class="spinner-sm"></span> Đang đồng bộ...`;
      try {
        const res = await NP.rpc('rpc_teacher_sync_classes_from_roster', {
          p_token: NP.state.session.token, p_class_codes: picked
        });
        await syncFromCloud(false);
        NP.closeModal();
        NP.toast(`Đã lấy ${res.synced_count} học sinh từ ${picked.length} lớp!`, 'success');
        if (typeof onAfterSync === 'function') await onAfterSync();
      } catch (err) {
        NP.toast(err.message, 'error');
        syncMyBtn.disabled = false; syncMyBtn.textContent = 'Lấy các lớp đã chọn';
      }
    };

    const xlsInp = document.getElementById('r-inp-xls');
    if (xlsInp) xlsInp.onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const stEl = document.getElementById('r-upload-status');
      stEl.textContent = 'Đang đọc file Excel...';
      try {
        const parsed = await parseExcelRosterFile(f);
        if (!parsed.total) throw new Error('Không tìm thấy danh sách học sinh hợp lệ trong file Excel.');
        const allSt = parsed.sheets.flatMap((sh) => sh.students);
        let done = 0;
        for (let i = 0; i < allSt.length; i += 200) {
          stEl.textContent = `Đang lưu (${Math.min(i + 200, allSt.length)}/${allSt.length} HS)...`;
          const res = await NP.rpc('rpc_school_roster_upsert_bulk', {
            p_token: NP.state.session.token, p_students: allSt.slice(i, i + 200), p_sbd_only: false
          });
          done += res.updated_count || 0;
        }
        await syncFromCloud(true);
        NP.toast(`Đã nạp ${done} học sinh vào Danh bạ toàn trường!`, 'success');
        if (typeof onAfterSync === 'function') await onAfterSync();
        openSchoolRosterModal(onAfterSync);
      } catch (err) { stEl.textContent = ''; NP.toast(err.message, 'error'); }
    };

    const pdfInp = document.getElementById('r-inp-pdf');
    if (pdfInp) pdfInp.onchange = async (e) => {
      const files = e.target.files; if (!files || !files.length) return;
      const stEl = document.getElementById('r-upload-status');
      try {
        if (!RSTATE.students.length) {
          stEl.textContent = 'Đang tải danh bạ trường để đối chiếu...';
          await syncFromCloud(true);
        }
        const recs = await parsePdfSbdFiles(files, (msg) => { stEl.textContent = msg; });
        if (!recs.length) throw new Error('Không tìm thấy dòng SBD 8 số nào trong file PDF vừa chọn.');

        const merged = mergePdfRecordsIntoLocalRoster(recs);
        stEl.textContent = `Đọc được ${recs.length} SBD • Đã khớp ${merged.matchedCount} HS. Đang lưu máy chủ...`;

        let cloudSaved = 0;
        for (let i = 0; i < merged.enrichedForCloud.length; i += 200) {
          stEl.textContent = `Đang lưu SBD (${Math.min(i + 200, merged.enrichedForCloud.length)}/${merged.enrichedForCloud.length})...`;
          const res = await NP.rpc('rpc_school_roster_upsert_bulk', {
            p_token: NP.state.session.token,
            p_students: merged.enrichedForCloud.slice(i, i + 200),
            p_sbd_only: false
          });
          cloudSaved += res.updated_count || 0;
        }
        for (let i = 0; i < merged.unmatchedForFallback.length; i += 200) {
          const res = await NP.rpc('rpc_school_roster_upsert_bulk', {
            p_token: NP.state.session.token,
            p_students: merged.unmatchedForFallback.slice(i, i + 200),
            p_sbd_only: true
          }).catch(() => ({ updated_count: 0 }));
          cloudSaved += res.updated_count || 0;
        }

        await syncFromCloud(true);
        const myCodes = (NP.state.classes || []).map((c) => c.code).filter(Boolean);
        if (myCodes.length) {
          await NP.rpc('rpc_teacher_sync_classes_from_roster', {
            p_token: NP.state.session.token, p_class_codes: myCodes
          }).catch(() => {});
        }
        NP.toast(`Đã ghép thành công ${Math.max(merged.matchedCount, cloudSaved)}/${recs.length} SBD 8 số!`, 'success');
        if (typeof onAfterSync === 'function') await onAfterSync();
        openSchoolRosterModal(onAfterSync);
      } catch (err) { stEl.textContent = ''; NP.toast(err.message, 'error'); }
    };

    const expXlsxBtn = document.getElementById('btn-r-exp-xlsx');
    if (expXlsxBtn) expXlsxBtn.onclick = exportSchoolRosterExcel;
    const expJsonBtn = document.getElementById('btn-r-exp-json');
    if (expJsonBtn) expJsonBtn.onclick = exportOfflineJson;
    const jsonInp = document.getElementById('r-inp-json');
    if (jsonInp) jsonInp.onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const cnt = await importOfflineJsonFile(f);
        NP.toast(`Đã nạp ${cnt} học sinh vào bộ đệm Offline!`, 'success');
        openSchoolRosterModal(onAfterSync);
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  NP.Roster = {
    version: '4.6',
    state: RSTATE,
    syncFromCloud,
    getSummary,
    getCombinedStudentsForOmr,
    matchCode,
    parseExcelRosterFile,
    parsePdfSbdFiles,
    mergePdfRecordsIntoLocalRoster,
    exportSchoolRosterExcel,
    exportOfflineJson,
    importOfflineJsonFile,
    openSchoolRosterModal,
    last8,
    compactName
  };
})();
