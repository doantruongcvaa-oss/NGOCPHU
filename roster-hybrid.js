// =====================================================================
// NGỌC PHÚ PHYSICS v4.0 — BƯỚC 2.2: roster-hybrid.js
// MÔ HÌNH LAI DANH BẠ HỌC SINH (Đám mây dùng chung + Bộ đệm Offline ~76 KB)
// - Tự đồng bộ nhẹ qua roster_version (0 KB khi không đổi)
// - Tra cứu tức thì 0 ms trong RAM theo 3 chế độ:
//   'auto' (Tự động SBD 8 số + 8 số cuối vnEdu) | 'sbd' | 'vnedu'
// - Đọc trực tiếp cả file Excel (.xls/.xlsx) lẫn PDF phòng thi ký số (.pdf)
// - Xuất / Nhập gói danh bạ Offline (.json ~76 KB) dùng khi không có mạng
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
    classesMap: new Map(),
    syncPromise: null
  };

  // ===================================================================
  // 1. CHUẨN HÓA KHÓA & ĐÁNH CHỈ MỤC O(1) TRONG RAM
  // ===================================================================
  function digitsOnly(s) {
    return String(s ?? '').replace(/\D/g, '');
  }

  function last8(s) {
    const d = digitsOnly(s);
    if (!d) return '';
    return d.length >= 8 ? d.slice(-8) : d.padStart(8, '0');
  }

  function compactName(s) {
    return NP.removeAccents(String(s || '')).replace(/[^a-z0-9]/g, '');
  }

  function normDob(s) {
    const raw = String(s || '').trim();
    const m = raw.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if (!m) return raw;
    const dd = m[1].padStart(2, '0');
    const mm = m[2].padStart(2, '0');
    const yy = m[3].length === 2 ? ('20' + m[3]) : m[3];
    return `${dd}/${mm}/${yy}`;
  }

  function unpackRow(arr) {
    if (!Array.isArray(arr)) return arr;
    // [id, stt, cls, vnedu, last8, sbd, ho, ten, dob, room, note]
    const ho = String(arr[6] || '').trim();
    const ten = String(arr[7] || '').trim();
    const vnedu = digitsOnly(arr[3]);
    return {
      roster_id: arr[0] || null,
      order_index: Number(arr[1]) || 1,
      class_code: String(arr[2] || '').trim().toUpperCase(),
      vnedu_code: vnedu,
      vnedu_last8: arr[4] ? String(arr[4]) : last8(vnedu),
      exam_sbd: digitsOnly(arr[5]),
      last_name: ho,
      first_name: ten,
      full_name: `${ho} ${ten}`.trim(),
      dob_text: normDob(arr[8]),
      exam_room: String(arr[9] || '').trim(),
      status_note: String(arr[10] || '').trim()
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
    RSTATE.classesMap.clear();

    const addToMap = (map, key, obj) => {
      if (!key) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(obj);
    };

    for (const st of RSTATE.students) {
      if (st.exam_sbd && st.exam_sbd.length >= 6) {
        addToMap(RSTATE.bySbd8, last8(st.exam_sbd), st);
      }
      if (st.vnedu_last8) {
        addToMap(RSTATE.byVnedu8, st.vnedu_last8, st);
      }
      if (st.vnedu_code) {
        RSTATE.byVneduFull.set(st.vnedu_code, st);
      }
      const ndKey = `${compactName(st.full_name)}|${st.dob_text}`;
      if (st.full_name && st.dob_text) {
        addToMap(RSTATE.byNameDob, ndKey, st);
      }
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
    } catch (e) {
      return false;
    }
  }

  function saveCacheToStorage() {
    try {
      const payload = {
        school_code: RSTATE.school_code,
        school_name: RSTATE.school_name,
        academic_year: RSTATE.academic_year,
        roster_version: RSTATE.roster_version,
        updated_at: new Date().toISOString(),
        rows: RSTATE.students.map(packRow)
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
      return true;
    } catch (e) {
      return false;
    }
  }

  // Nạp ngay từ bộ nhớ cục bộ khi mở trang (0 ms, hoạt động cả khi Offline)
  loadCacheFromStorage();

  // ===================================================================
  // 2. ĐỒNG BỘ MÔ HÌNH LAI VỚI SUPABASE (CHỈ TẢI KHI ĐỔI VERSION)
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
        if (res && res.up_to_date) {
          return getSummary();
        }
        if (res && Array.isArray(res.rows)) {
          RSTATE.school_code = res.school_code || RSTATE.school_code;
          RSTATE.school_name = res.school_name || RSTATE.school_name;
          RSTATE.academic_year = res.academic_year || RSTATE.academic_year;
          RSTATE.roster_version = Number(res.roster_version) || 1;
          RSTATE.students = res.rows.map(unpackRow);
          rebuildIndexes();
          saveCacheToStorage();
        }
      } catch (e) {
        // Mất mạng hoặc chưa chạy SQL 2.1 -> vẫn dùng bình thường bộ đệm cục bộ
      } finally {
        RSTATE.syncPromise = null;
      }
      return getSummary();
    })();

    return RSTATE.syncPromise;
  }

  // Hợp nhất danh sách cá nhân GV (NP.state.students) + Danh bạ toàn trường cho OMR
  function getCombinedStudentsForOmr() {
    const out = [];
    const seenVnedu = new Set();
    const myStudents = (NP.state?.students || []).filter((s) => !s.is_archived);

    for (const s of myStudents) {
      const v = digitsOnly(s.vnedu_code);
      const rosterRef = v ? RSTATE.byVneduFull.get(v) : null;
      const sbd = digitsOnly(s.exam_sbd) || (rosterRef ? rosterRef.exam_sbd : '');
      out.push({
        id: s.id,
        roster_id: rosterRef ? rosterRef.roster_id : null,
        class_id: s.class_id,
        class_code: s.class_code,
        order_index: s.order_index,
        vnedu_code: v,
        vnedu_last8: last8(v),
        exam_sbd: sbd,
        last_name: s.last_name,
        first_name: s.first_name,
        full_name: s.full_name,
        dob_text: s.dob_text,
        exam_room: s.exam_room || (rosterRef ? rosterRef.exam_room : ''),
        status_note: s.student_note || (rosterRef ? rosterRef.status_note : ''),
        is_my_student: true
      });
      if (v) seenVnedu.add(v);
    }

    for (const rs of RSTATE.students) {
      if (rs.vnedu_code && seenVnedu.has(rs.vnedu_code)) continue;
      out.push({
        id: null,
        roster_id: rs.roster_id,
        class_id: null,
        class_code: rs.class_code,
        order_index: rs.order_index,
        vnedu_code: rs.vnedu_code,
        vnedu_last8: rs.vnedu_last8,
        exam_sbd: rs.exam_sbd,
        last_name: rs.last_name,
        first_name: rs.first_name,
        full_name: rs.full_name,
        dob_text: rs.dob_text,
        exam_room: rs.exam_room,
        status_note: rs.status_note,
        is_my_student: false
      });
    }
    return out;
  }

  // ===================================================================
  // 3. ĐỐI CHIẾU ĐỊNH DANH KÉP TỐC ĐỘ 0 MS (AUTO | SBD 8 SỐ | VNEDU 8 SỐ)
  // ===================================================================
  function matchCode(codeRaw, patternRaw = '', mode = 'auto', preferredClassCodes = null, extraList = null) {
    const clean = digitsOnly(codeRaw);
    const pat = String(patternRaw || '').replace(/[^0-9?]/g, '');
    if (clean.length < 4 && (pat.match(/[0-9]/g) || []).length < 6) {
      return { matched: null, matchedMode: '', confidence: 'none', ambiguous: false, suggestions: [] };
    }

    const pool = Array.isArray(extraList) && extraList.length ? extraList : getCombinedStudentsForOmr();
    if (!pool.length) {
      return { matched: null, matchedMode: '', confidence: 'none', ambiguous: false, suggestions: [] };
    }

    const prefSet = Array.isArray(preferredClassCodes) && preferredClassCodes.length
      ? new Set(preferredClassCodes.map((x) => String(x).toUpperCase()))
      : null;
    const isPref = (st) => !prefSet || prefSet.has(String(st.class_code || '').toUpperCase()) || prefSet.has(String(st.class_id || '').toUpperCase());

    const checkExact = (field, modeTag) => {
      const hits = pool.filter((st) => {
        const val = field === 'sbd' ? digitsOnly(st.exam_sbd) : (st.vnedu_last8 || last8(st.vnedu_code));
        if (!val || val.length < 6) return false;
        return clean.length === 8 ? val === clean : val.endsWith(clean);
      });
      if (hits.length === 1) {
        return { matched: hits[0], matchedMode: modeTag, confidence: 'exact', ambiguous: false, suggestions: [] };
      }
      if (hits.length > 1) {
        const inPref = hits.filter(isPref);
        if (inPref.length === 1) {
          return { matched: inPref[0], matchedMode: modeTag, confidence: 'exact_class', ambiguous: false, suggestions: [] };
        }
        return { matched: null, matchedMode: modeTag, confidence: 'duplicate', ambiguous: true, suggestions: (inPref.length ? inPref : hits).slice(0, 4) };
      }
      return null;
    };

    // 1. Khớp chính xác theo chế độ chọn
    if (mode === 'sbd' || mode === 'auto') {
      const rSbd = checkExact('sbd', 'sbd');
      if (rSbd) return rSbd;
    }
    if (mode === 'vnedu' || mode === 'auto') {
      const rVn = checkExact('vnedu', 'vnedu');
      if (rVn) return rVn;
    }

    // 2. Khớp mờ an toàn (lệch tối đa 1 số hoặc thiếu 1-2 ô mờ) để gợi ý chọn nhanh
    const target8 = pat.length === 8 ? pat : clean.padStart(8, '?');
    if ((target8.match(/[0-9]/g) || []).length < 6) {
      return { matched: null, matchedMode: '', confidence: 'none', ambiguous: false, suggestions: [] };
    }

    const fuzzy = [];
    const evalField = (st, code8, tag) => {
      if (!code8 || code8.length !== 8) return;
      let mismatch = 0, missing = 0;
      for (let i = 0; i < 8; i++) {
        if (target8[i] === '?') missing++;
        else if (target8[i] !== code8[i]) mismatch++;
      }
      const dist = mismatch + missing;
      if (dist <= 2 && mismatch <= 1) {
        fuzzy.push({ student: st, tag, dist, pref: isPref(st) ? 0 : 1 });
      }
    };

    for (const st of pool) {
      if (mode === 'sbd' || mode === 'auto') evalField(st, st.exam_sbd ? last8(st.exam_sbd) : '', 'sbd');
      if (mode === 'vnedu' || mode === 'auto') evalField(st, st.vnedu_last8 || last8(st.vnedu_code), 'vnedu');
    }

    fuzzy.sort((a, b) => a.dist - b.dist || a.pref - b.pref);
    const dedup = [];
    const seen = new Set();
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
  // 4. BỘ ĐỌC EXCEL (VNEDU + SBD) & BỘ ĐỌC FILE PDF PHÒNG THI KÝ SỐ
  // ===================================================================
  async function parseExcelRosterFile(file) {
    if (typeof window.XLSX === 'undefined') {
      throw new Error('Thư viện đọc Excel đang tải, thầy thử lại sau 2 giây.');
    }
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const sheets = [];
    let hasAnySbd = false;

    wb.SheetNames.forEach((sn) => {
      if (/^ToanTruong/i.test(sn) && wb.SheetNames.length > 2) return;
      const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false });
      let gvcn = '';
      let colMap = null;
      const list = [];

      for (const r of rows) {
        if (!Array.isArray(r) || !r.length) continue;
        const cells = r.map((c) => String(c ?? '').trim());
        for (const t of cells) {
          if (t.toUpperCase().includes('GIÁO VIÊN CHỦ NHIỆM')) {
            gvcn = t.split(':').slice(1).join(':').trim();
          }
        }

        const joinedNorm = NP.removeAccents(cells.join(' | '));
        if (!colMap && joinedNorm.includes('stt') && (joinedNorm.includes('ma ') || joinedNorm.includes('vnedu') || joinedNorm.includes('so bao danh') || joinedNorm.includes('sbd'))) {
          colMap = { stt: -1, vnedu: -1, sbd: -1, ho: -1, ten: -1, full: -1, dob: -1, cls: -1, room: -1, note: -1 };
          cells.forEach((c, ci) => {
            const nc = NP.removeAccents(c);
            if (nc === 'stt') colMap.stt = ci;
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

        let stt, vnedu = '', sbd = '', ho = '', ten = '', full = '', dob = '', cls = sn.trim().toUpperCase(), room = '', note = '';
        if (colMap) {
          stt = parseInt(cells[colMap.stt >= 0 ? colMap.stt : 0] || '', 10);
          vnedu = colMap.vnedu >= 0 ? digitsOnly(cells[colMap.vnedu]) : '';
          sbd = colMap.sbd >= 0 ? digitsOnly(cells[colMap.sbd]) : '';
          ho = colMap.ho >= 0 ? (cells[colMap.ho] || '') : '';
          ten = colMap.ten >= 0 ? (cells[colMap.ten] || '') : '';
          full = colMap.full >= 0 ? (cells[colMap.full] || '') : '';
          dob = colMap.dob >= 0 ? normDob(cells[colMap.dob]) : '';
          if (colMap.cls >= 0 && cells[colMap.cls]) cls = cells[colMap.cls].toUpperCase();
          room = colMap.room >= 0 ? (cells[colMap.room] || '') : '';
          note = colMap.note >= 0 ? (cells[colMap.note] || '') : '';
          if (!ten && full) {
            const sp = full.split(/\s+/).filter(Boolean);
            ten = sp.pop() || '';
            ho = sp.join(' ');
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
        sheets.push({ code: sn.trim().toUpperCase(), homeroom_teacher: gvcn, students: list });
      }
    });

    return { sheets, hasAnySbd, total: sheets.reduce((s, x) => s + x.students.length, 0) };
  }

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
      s.onerror = () => reject(new Error('Không tải được thư viện đọc PDF (kiểm tra mạng).'));
      document.head.appendChild(s);
    });
    return pdfjsPromise;
  }

  async function parsePdfSbdFiles(fileList, onProgress) {
    const pdfjs = await ensurePdfJs();
    const files = Array.from(fileList || []);
    const records = [];
    const seenSbd = new Set();

    for (let fi = 0; fi < files.length; fi++) {
      const f = files[fi];
      if (onProgress) onProgress(`Đang đọc PDF (${fi + 1}/${files.length}): ${f.name}...`);
      const pdf = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise;

      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        const lineBuckets = [];
        for (const it of content.items || []) {
          const str = String(it.str || '').trim();
          if (!str) continue;
          const y = Math.round(it.transform[5] / 3) * 3;
          const x = it.transform[4];
          let bucket = lineBuckets.find((b) => Math.abs(b.y - y) <= 4);
          if (!bucket) { bucket = { y, items: [] }; lineBuckets.push(bucket); }
          bucket.items.push({ x, str });
        }
        lineBuckets.sort((a, b) => b.y - a.y);

        let room = '';
        for (const b of lineBuckets) {
          b.items.sort((a, c) => a.x - c.x);
          const line = b.items.map((x) => x.str).join(' ').replace(/\s+/g, ' ').trim();
          const rm = line.match(/Phòng\s*số\s*:?\s*(\d+)/i);
          if (rm) { room = rm[1].padStart(2, '0'); continue; }

          const m = line.match(/^\d{1,2}\s+(\d{8})\s+(.+?)\s+(\d{2}\/\d{2}\/\d{4})\s+(1[012][A-Z]\d)\s*(.*)$/i);
          if (m && !seenSbd.has(m[1])) {
            seenSbd.add(m[1]);
            const noteRaw = (m[5] || '').trim();
            records.push({
              exam_sbd: m[1],
              full_name: m[2].replace(/\s+/g, ' ').trim(),
              dob_text: normDob(m[3]),
              class_code: m[4].toUpperCase(),
              exam_room: room,
              status_note: /nghỉ\s*học/i.test(noteRaw) ? 'NGHỈ HỌC' : ''
            });
          }
        }
      }
    }
    return records;
  }

  // ===================================================================
  // 5. XUẤT / NHẬP GÓI DANH BẠ OFFLINE SIÊU NHẸ (.JSON ~76 KB)
  // ===================================================================
  function exportOfflineJson() {
    const list = RSTATE.students.length ? RSTATE.students : getCombinedStudentsForOmr();
    if (!list.length) return NP.toast('Chưa có dữ liệu học sinh để xuất gói Offline.', 'warn');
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
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DanhBaOffline_${RSTATE.school_code}_${list.length}HS.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    NP.toast(`Đã tải gói Danh bạ Offline (${list.length} HS • ${(blob.size / 1024).toFixed(1)} KB)!`, 'success');
  }

  async function importOfflineJsonFile(file) {
    const obj = JSON.parse(await file.text());
    if (!obj || !Array.isArray(obj.rows) || !obj.rows.length) {
      throw new Error('File không đúng chuẩn gói Danh bạ Offline (NP_ROSTER_V4).');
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
  // 6. HỘP THOẠI TRUNG TÂM DANH BẠ TRƯỜNG LAI (ĐỒNG BỘ 1 CHẠM + NẠP SBD)
  // ===================================================================
  async function openSchoolRosterModal(onAfterSync) {
    NP.openModal({
      title: 'Danh bạ Trường dùng chung (vnEdu + SBD 8 số)',
      icon: 'users',
      size: 'lg',
      bodyHtml: `<div style="text-align:center; padding:26px;"><div class="spinner-ring" style="margin:0 auto 10px;"></div><div style="font-size:13px; color:var(--text-sub);">Đang kiểm tra Danh bạ Trường trên đám mây...</div></div>`
    });

    await syncFromCloud(false);
    let meta = null;
    try {
      meta = await NP.rpc('rpc_school_roster_meta', { p_token: NP.state.session.token });
    } catch (e) {}

    const sum = getSummary();
    const classes = (meta && Array.isArray(meta.classes) && meta.classes.length) ? meta.classes : sum.classes;
    const totalSt = meta ? meta.total_students : sum.total_students;
    const withSbd = meta ? meta.with_sbd_count : sum.with_sbd_count;
    const ver = meta ? meta.roster_version : sum.roster_version;
    const myClassCodes = new Set((NP.state.classes || []).map((c) => String(c.code).toUpperCase()));

    NP.openModal({
      title: 'Trung tâm Danh bạ Trường — Mô hình Lai (vnEdu & SBD 8 số)',
      icon: 'users',
      size: 'lg',
      bodyHtml: `
        <div class="info-banner teal" style="margin-bottom:10px;">
          ${NP.icon('cloudCheck', 'ico-sm')}
          <div>
            <strong>${NP.esc(meta?.school_name || sum.school_name)}</strong> (Mã: <span class="code-mono">${NP.esc(meta?.school_code || sum.school_code)}</span> • v${ver})<br/>
            Hiện có <strong>${totalSt} học sinh</strong> (${classes.length} lớp) • Đã gắn SBD 8 số: <strong>${withSbd}/${totalSt}</strong> • Bộ đệm máy: <strong>${sum.total_students} HS</strong> (chấm Camera không cần mạng).
          </div>
        </div>

        <div class="role-tabs" style="grid-template-columns:repeat(3,1fr); margin-bottom:12px;">
          <button type="button" class="role-tab active" data-rtab="pick">1. Chọn lớp dạy</button>
          <button type="button" class="role-tab" data-rtab="upload">2. Nạp Excel / PDF SBD</button>
          <button type="button" class="role-tab" data-rtab="offline">3. Gói Offline (.json)</button>
        </div>

        <!-- TAB 1: CHỌN LỚP TỪ DANH BẠ TRƯỜNG -->
        <div id="rtab-pick">
          ${!classes.length ? `
            <div class="info-banner warm">Danh bạ Trường trên đám mây chưa có dữ liệu. Chuyển sang tab <strong>2. Nạp Excel / PDF SBD</strong> để tải file tổng hợp toàn trường lên 1 lần dùng chung!</div>
          ` : `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
              <strong style="font-size:13px;">Tick chọn lớp giảng dạy để đồng bộ 1 chạm:</strong>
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
                return `<label class="sheet-pick-item ${picked ? 'selected' : ''}">
                  <input type="checkbox" class="r-cls-chk" value="${NP.esc(c.class_code)}" data-grade="${c.grade || 12}" ${picked ? 'checked' : ''} />
                  <div>
                    <strong>Lớp ${NP.esc(c.class_code)}</strong>
                    <div style="font-size:11.5px; color:var(--text-sub);">${c.student_count} HS • SBD: ${c.sbd_count || 0}</div>
                  </div>
                </label>`;
              }).join('')}
            </div>
            <div style="margin-top:12px; display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap;">
              <button type="button" class="btn btn-soft btn-sm" id="btn-r-refresh-cache">${NP.icon('refresh', 'ico-sm')} Cập nhật đệm Offline</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-r-sync-my">${NP.icon('check', 'ico-sm')} Đồng bộ các lớp đã chọn về lớp tôi</button>
            </div>
          `}
        </div>

        <!-- TAB 2: NẠP EXCEL VNEDU HOẶC PDF PHÒNG THI SBD 8 SỐ -->
        <div id="rtab-upload" style="display:none;">
          <div class="form-group">
            <label class="form-label">A. Nạp Excel toàn trường (file vnEdu <code>.xls</code> hoặc file Tổng hợp có cả mã vnEdu + SBD 8 số)</label>
            <input id="r-inp-xls" class="form-control" type="file" accept=".xls,.xlsx" />
            <p class="form-hint">Lưu lên Danh bạ Trường dùng chung 1 lần duy nhất — mọi giáo viên cùng trường tự đồng bộ.</p>
          </div>
          <div class="form-group">
            <label class="form-label">B. Hoặc kéo thả thẳng các file PDF danh sách phòng kiểm tra (có SBD 8 chữ số)</label>
            <input id="r-inp-pdf" class="form-control" type="file" accept=".pdf" multiple />
            <p class="form-hint">Tự đọc SBD 8 số &amp; Phòng thi từ PDF ký số, tự ghép theo <strong>Họ tên + Ngày sinh</strong> và <strong>giữ nguyên lớp theo mã vnEdu</strong>.</p>
          </div>
          <div id="r-upload-status" style="font-size:12.5px; font-weight:700; color:var(--primary-hover);"></div>
        </div>

        <!-- TAB 3: GÓI OFFLINE NHẸ (~76 KB) -->
        <div id="rtab-offline" style="display:none;">
          <div class="info-banner warm" style="margin-bottom:10px;">
            ${NP.icon('shield', 'ico-sm')}
            <div>Toàn bộ danh bạ trường (~1.045 học sinh đủ Mã vnEdu + SBD 8 số) chỉ nặng khoảng <strong>76 KB</strong>. Thầy có thể xuất 1 file <code>.json</code> gửi Zalo cho đồng nghiệp nạp vào máy dùng chấm Camera hoàn toàn không cần mạng!</div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-r-exp-json">${NP.icon('download', 'ico-sm')} Xuất gói Danh bạ Offline (.json)</button>
            <label class="btn btn-soft btn-sm" style="cursor:pointer;">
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

    const syncClsStyle = () => {
      document.querySelectorAll('.r-cls-chk').forEach((c) => c.closest('label').classList.toggle('selected', c.checked));
    };
    document.querySelectorAll('.r-cls-chk').forEach((c) => { c.onchange = syncClsStyle; });
    document.querySelectorAll('[data-rgrade]').forEach((b) => {
      b.onclick = () => {
        const g = b.dataset.rgrade;
        document.querySelectorAll(`.r-cls-chk[data-grade="${g}"]`).forEach((c) => { c.checked = true; });
        syncClsStyle();
      };
    });
    const allB = document.getElementById('btn-r-all');
    if (allB) allB.onclick = () => {
      const chks = [...document.querySelectorAll('.r-cls-chk')];
      const allOn = chks.every((c) => c.checked);
      chks.forEach((c) => { c.checked = !allOn; });
      syncClsStyle();
    };

    const refCacheBtn = document.getElementById('btn-r-refresh-cache');
    if (refCacheBtn) refCacheBtn.onclick = async () => {
      refCacheBtn.disabled = true;
      const s = await syncFromCloud(true);
      NP.toast(`Đã cập nhật bộ đệm Offline: ${s.total_students} HS (${s.with_sbd_count} có SBD 8 số)!`, 'success');
      openSchoolRosterModal(onAfterSync);
    };

    const syncMyBtn = document.getElementById('btn-r-sync-my');
    if (syncMyBtn) syncMyBtn.onclick = async () => {
      const picked = [...document.querySelectorAll('.r-cls-chk:checked')].map((c) => c.value);
      if (!picked.length) return NP.toast('Thầy chọn ít nhất 1 lớp.', 'warn');
      syncMyBtn.disabled = true;
      syncMyBtn.innerHTML = `<span class="spinner-sm"></span> Đang đồng bộ ${picked.length} lớp...`;
      try {
        const res = await NP.rpc('rpc_teacher_sync_classes_from_roster', {
          p_token: NP.state.session.token,
          p_class_codes: picked
        });
        await syncFromCloud(false);
        NP.closeModal();
        NP.toast(`Đã đồng bộ ${res.synced_count} học sinh từ ${picked.length} lớp!`, 'success');
        if (typeof onAfterSync === 'function') await onAfterSync();
      } catch (err) {
        NP.toast(err.message, 'error');
        syncMyBtn.disabled = false;
        syncMyBtn.textContent = 'Đồng bộ các lớp đã chọn về lớp tôi';
      }
    };

    const xlsInp = document.getElementById('r-inp-xls');
    if (xlsInp) xlsInp.onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const stEl = document.getElementById('r-upload-status');
      stEl.textContent = 'Đang đọc file Excel danh bạ trường...';
      try {
        const parsed = await parseExcelRosterFile(f);
        if (!parsed.total) throw new Error('Không tìm thấy dữ liệu học sinh hợp lệ trong file Excel.');
        const allSt = parsed.sheets.flatMap((sh) => sh.students);
        let done = 0;
        const CHUNK = 200;
        for (let i = 0; i < allSt.length; i += CHUNK) {
          stEl.textContent = `Đang đẩy lên Danh bạ Trường (${Math.min(i + CHUNK, allSt.length)}/${allSt.length} HS)...`;
          const res = await NP.rpc('rpc_school_roster_upsert_bulk', {
            p_token: NP.state.session.token,
            p_students: allSt.slice(i, i + CHUNK),
            p_sbd_only: false
          });
          done += res.updated_count || 0;
        }
        await syncFromCloud(true);
        NP.toast(`Đã nạp ${done} học sinh vào Danh bạ Trường dùng chung!`, 'success');
        if (typeof onAfterSync === 'function') await onAfterSync();
        openSchoolRosterModal(onAfterSync);
      } catch (err) {
        stEl.textContent = '';
        NP.toast(err.message, 'error');
      }
    };

    const pdfInp = document.getElementById('r-inp-pdf');
    if (pdfInp) pdfInp.onchange = async (e) => {
      const files = e.target.files;
      if (!files || !files.length) return;
      const stEl = document.getElementById('r-upload-status');
      try {
        const recs = await parsePdfSbdFiles(files, (msg) => { stEl.textContent = msg; });
        if (!recs.length) throw new Error('Không đọc được dòng SBD 8 chữ số nào từ file PDF.');
        let matchedCnt = 0;
        const CHUNK = 200;
        for (let i = 0; i < recs.length; i += CHUNK) {
          stEl.textContent = `Đang ghép SBD 8 số vào Danh bạ Trường (${Math.min(i + CHUNK, recs.length)}/${recs.length})...`;
          const res = await NP.rpc('rpc_school_roster_upsert_bulk', {
            p_token: NP.state.session.token,
            p_students: recs.slice(i, i + CHUNK),
            p_sbd_only: true
          });
          matchedCnt += res.updated_count || 0;
        }
        await syncFromCloud(true);
        NP.toast(`Đã đọc ${recs.length} SBD từ PDF và ghép thành công ${matchedCnt} học sinh!`, 'success');
        if (typeof onAfterSync === 'function') await onAfterSync();
        openSchoolRosterModal(onAfterSync);
      } catch (err) {
        stEl.textContent = '';
        NP.toast(err.message, 'error');
      }
    };

    const expBtn = document.getElementById('btn-r-exp-json');
    if (expBtn) expBtn.onclick = exportOfflineJson;
    const jsonInp = document.getElementById('r-inp-json');
    if (jsonInp) jsonInp.onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const cnt = await importOfflineJsonFile(f);
        NP.toast(`Đã nạp thành công ${cnt} học sinh vào bộ đệm Offline của máy này!`, 'success');
        openSchoolRosterModal(onAfterSync);
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  NP.Roster = {
    version: '4.0',
    state: RSTATE,
    syncFromCloud,
    getSummary,
    getCombinedStudentsForOmr,
    matchCode,
    parseExcelRosterFile,
    parsePdfSbdFiles,
    exportOfflineJson,
    importOfflineJsonFile,
    openSchoolRosterModal,
    last8,
    compactName
  };
})();
