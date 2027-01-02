// =====================================================================
// NGỌC PHÚ PHYSICS — V8.6 Pro: module-v86-overhaul.js
// LÕI TỐI ƯU HÓA GIAO DIỆN QUỐC TẾ, NGÀY SINH ĐA ĐỊNH DẠNG & VUỐT XEM PHIẾU OMR:
// 1. Cổng Nạp Ngày sinh (ddmmyyyy) Mọi định dạng (Excel/CSV/Word/PDF/Ảnh + AI Vision)
// 2. Trình xem phiếu OMR vuốt trái/phải liên tục ([‹] 1/38 [›] + Tự lưu ngầm Auto-save)
//    + Thanh chọn hàng loạt 1 hàng SVG + Dải cảnh báo 7 ngày gọn 38px
// 3. Chuẩn hóa pháp chế ngôn ngữ (Kiểm tra/Đánh giá · Vật lí) & Cắt chữ thừa
// 4. Gộp phân môn CĐHT về đúng Môn học chính (GDPT 2018) & Ẩn bộ đếm 0 thừa
// 5. Dịch sạch Tiếng Việt & Ẩn UUID trong Dòng thời gian · Thẻ HS không rớt chữ A
// 6. Tối ưu Form Dạy thay 2 hàng di động · Hồ sơ 360° Nề nếp tốt · Hợp nhất nút Đồng bộ Đoàn
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const SVG86 = {
    chevL: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;"><polyline points="15 18 9 12 15 6"/></svg>`,
    chevR: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;"><polyline points="9 18 15 12 9 6"/></svg>`,
    checkAll: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`,
    share: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`
  };

  function pad2(n) { return String(n).padStart(2, '0'); }

  // =====================================================================
  // 1. BỘ CHUẨN HÓA NGÀY SINH ĐA ĐỊNH DẠNG (dd/mm/yyyy & ddmmyyyy)
  // =====================================================================
  function parseDobFlexible(raw) {
    if (raw === null || raw === undefined || raw === '') return null;
    // Số serial ngày của Excel (VD: 40825 -> 09/10/2011)
    if (typeof raw === 'number' && raw > 25000 && raw < 55000) {
      const dt = new Date(Math.round((raw - 25569) * 86400 * 1000));
      if (!isNaN(dt.getTime())) {
        const d = pad2(dt.getUTCDate()), m = pad2(dt.getUTCMonth() + 1), y = String(dt.getUTCFullYear());
        return { dob_text: `${d}/${m}/${y}`, dob_pin: `${d}${m}${y}` };
      }
    }
    const s = String(raw).trim();
    if (!s) return null;
    // ISO YYYY-MM-DD
    let m = s.match(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})/);
    if (m) {
      const y = parseInt(m[1], 10), mo = parseInt(m[2], 10), da = parseInt(m[3], 10);
      if (y >= 1995 && y <= 2022 && mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
        return { dob_text: `${pad2(da)}/${pad2(mo)}/${y}`, dob_pin: `${pad2(da)}${pad2(mo)}${y}` };
      }
    }
    // VN DD/MM/YYYY hoặc D/M/YYYY
    m = s.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
    if (m) {
      const da = parseInt(m[1], 10), mo = parseInt(m[2], 10), y = parseInt(m[3], 10);
      if (y >= 1995 && y <= 2022 && mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
        return { dob_text: `${pad2(da)}/${pad2(mo)}/${y}`, dob_pin: `${pad2(da)}${pad2(mo)}${y}` };
      }
    }
    // 8 chữ số liền ddmmyyyy
    const digits = s.replace(/\D/g, '');
    if (digits.length === 8) {
      const da = parseInt(digits.slice(0, 2), 10), mo = parseInt(digits.slice(2, 4), 10), y = parseInt(digits.slice(4, 8), 10);
      if (y >= 1995 && y <= 2022 && mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
        return { dob_text: `${pad2(da)}/${pad2(mo)}/${y}`, dob_pin: `${pad2(da)}${pad2(mo)}${y}` };
      }
    }
    return null;
  }

  function normClassCode(raw) {
    const s = String(raw || '').replace(/\s+/g, '').toUpperCase();
    return /^1[0-2][A-E]\d{1,2}$/.test(s) ? s : '';
  }

  function parseDobRowsFromMatrix(rows, sheetNameHint = '') {
    const out = [];
    const clsFromSheet = normClassCode(sheetNameHint);
    let hdrIdx = -1, cVn = -1, cSbd = -1, cHo = -1, cTen = -1, cName = -1, cCls = -1, cDob = -1;

    for (let r = 0; r < Math.min(12, rows.length); r++) {
      const cells = (rows[r] || []).map((x) => NP.removeAccents(String(x || '')).toLowerCase().trim());
      const joined = cells.join(' ');
      if (/ngay\s*sinh|sinh\s*ngay|\bdob\b/.test(joined) && /(ho\s*va\s*ten|ten\s*hs|ho\s*ten|ma\s*hs|vnedu)/.test(joined)) {
        hdrIdx = r;
        cells.forEach((txt, ci) => {
          if (cVn < 0 && /(ma\s*hs|vnedu|ma\s*dinh\s*danh|ma\s*hoc\s*sinh)/.test(txt)) cVn = ci;
          else if (cSbd < 0 && /(so\s*bao\s*danh|\bsbd\b)/.test(txt)) cSbd = ci;
          else if (cDob < 0 && /(ngay\s*sinh|sinh\s*ngay|\bdob\b|\bns\b)/.test(txt)) cDob = ci;
          else if (cCls < 0 && /(^lop$|chi\s*doan|lop\s*hoc)/.test(txt)) cCls = ci;
          else if (cName < 0 && /(ho\s*va\s*ten|ho\s*ten|ten\s*hs|ten\s*hoc\s*sinh)/.test(txt)) cName = ci;
          else if (cHo < 0 && /(^ho$|ho\s*dem|ho\s*va\s*ten\s*dem)/.test(txt)) cHo = ci;
          else if (cTen < 0 && /^ten$/.test(txt)) cTen = ci;
        });
        break;
      }
    }

    const startR = hdrIdx >= 0 ? (hdrIdx + 1) : 0;
    for (let r = startR; r < rows.length; r++) {
      const row = rows[r] || [];
      if (!row.length) continue;
      let dob = cDob >= 0 ? parseDobFlexible(row[cDob]) : null;
      let dobColFound = cDob;
      if (!dob) {
        for (let ci = 0; ci < row.length; ci++) {
          const p = parseDobFlexible(row[ci]);
          if (p) { dob = p; dobColFound = ci; break; }
        }
      }
      if (!dob) continue;

      let vn = cVn >= 0 ? String(row[cVn] ?? '').replace(/\.0$/, '').replace(/\D/g, '') : '';
      let sbd = cSbd >= 0 ? String(row[cSbd] ?? '').replace(/\.0$/, '').replace(/\D/g, '') : '';
      let cls = cCls >= 0 ? normClassCode(row[cCls]) : clsFromSheet;
      let fullName = '';
      if (cName >= 0) fullName = String(row[cName] || '').trim();
      else if (cHo >= 0 && cTen >= 0) fullName = `${String(row[cHo] || '').trim()} ${String(row[cTen] || '').trim()}`.trim();

      // Tự động dò bổ sung nếu thiếu cột tiêu đề
      row.forEach((cell, ci) => {
        if (ci === dobColFound) return;
        const s = String(cell ?? '').replace(/\.0$/, '').trim();
        if (!s) return;
        if (!vn && /^\d{10}$/.test(s)) vn = s;
        else if (!sbd && /^\d{8}$/.test(s) && !parseDobFlexible(s)) sbd = s;
        else if (!cls && normClassCode(s)) cls = normClassCode(s);
        else if (!fullName && /[a-zA-ZÀ-ỹ]{2,}\s+[a-zA-ZÀ-ỹ]{2,}/.test(s) && !/\d/.test(s) && s.length < 48) fullName = s;
      });

      if (vn || sbd || fullName) {
        out.push({ vnedu_code: vn, exam_sbd: sbd, full_name: fullName, class_code: cls, dob_text: dob.dob_text, dob_pin: dob.dob_pin });
      }
    }
    return out;
  }

  async function extractDobsFromAnyFile(file) {
    const fn = String(file.name || '').toLowerCase();
    // 1. Excel / CSV (tức thì < 0.3s trên máy)
    if (/\.(xlsx|xls|csv)$/i.test(fn) && window.XLSX) {
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: 'array' });
      let all = [];
      wb.SheetNames.forEach((sn) => {
        const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' });
        all = all.concat(parseDobRowsFromMatrix(rows, sn));
      });
      if (all.length) return { source: 'Bộ đọc Excel/CSV tức thì', rows: all };
    }
    // 2. Word .docx (đọc bảng XML trực tiếp bằng JSZip)
    if (/\.docx$/i.test(fn) && window.JSZip) {
      const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
      const docXml = await zip.file('word/document.xml')?.async('string');
      if (docXml) {
        const doc = new DOMParser().parseFromString(docXml, 'application/xml');
        const matrix = [];
        doc.querySelectorAll('tr').forEach((tr) => {
          const cells = [...tr.querySelectorAll('tc')].map((tc) => [...tc.querySelectorAll('t')].map((t) => t.textContent).join('').trim());
          if (cells.some(Boolean)) matrix.push(cells);
        });
        const found = parseDobRowsFromMatrix(matrix, fn);
        if (found.length) return { source: 'Bộ đọc Word (.docx) tức thì', rows: found };
      }
    }
    // 3. Fallback AI Vision (Ảnh chụp Zalo / PDF scan / tài liệu bất kỳ)
    const cfg = await NP.rpc('rpc_essay_get_ai_config', { p_token: NP.state.session.token }, 10000);
    if (!cfg?.gateway_url || !cfg?.gateway_secret) throw new Error('Chưa kết nối Cổng AI Apps Script để đọc ảnh/PDF.');
    const images = [];
    let rawText = '';
    if (/^image\//.test(file.type) || /\.(png|jpg|jpeg|webp)$/i.test(fn)) {
      const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
      images.push(dataUrl);
    } else if (/\.pdf$/i.test(fn) && window.pdfjsLib) {
      const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
      for (let p = 1; p <= Math.min(6, pdf.numPages); p++) {
        const page = await pdf.getPage(p);
        const tc = await page.getTextContent();
        rawText += tc.items.map((it) => it.str).join(' ') + '\n';
        const vp = page.getViewport({ scale: 1.5 });
        const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        images.push(c.toDataURL('image/jpeg', 0.82));
      }
    } else {
      rawText = await file.text().catch(() => '');
    }
    const resp = await fetch(cfg.gateway_url, {
      method: 'POST', mode: 'cors', redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'parse_student_dobs', secret: cfg.gateway_secret, geminiApiKey: cfg.effective_gemini_key || '', thinkingLevel: 'low', rawText, images })
    });
    const j = await resp.json().catch(() => null);
    if (!j || !j.ok) throw new Error(j?.error || 'AI chưa đọc được ngày sinh từ tệp này (hãy cập nhật GAS V8.6).');
    const normRows = (j.rows || []).map((r) => {
      const p = parseDobFlexible(r.dob_text || r.dob_pin || r.dob);
      if (!p) return null;
      return {
        vnedu_code: String(r.vnedu_code || '').replace(/\D/g, ''),
        exam_sbd: String(r.exam_sbd || '').replace(/\D/g, ''),
        full_name: String(r.full_name || '').trim(),
        class_code: normClassCode(r.class_code || ''),
        dob_text: p.dob_text, dob_pin: p.dob_pin
      };
    }).filter(Boolean);
    return { source: 'AI Vision Gemini 3.8', rows: normRows };
  }

  function openSmartDobImporterModal(onSaved) {
    let staged = [];
    NP.openModal({
      title: 'Nạp Ngày sinh Học sinh (ddmmyyyy)', icon: 'calendar', size: 'lg',
      bodyHtml: `
        <div id="v86-dob-dz" class="dropzone" style="padding:20px 14px; text-align:center; cursor:pointer; border:2px dashed var(--primary); border-radius:14px; background:var(--bg-soft-light); margin-bottom:10px;">
          <input type="file" id="v86-dob-file" accept=".xlsx,.xls,.csv,.docx,.pdf,image/*" style="display:none;" />
          <div style="margin-bottom:6px; color:var(--primary);">${NP.icon('upload', 'ico-lg')}</div>
          <div style="font-size:13.5px; font-weight:800;">Kéo thả hoặc chọn tệp danh sách Học sinh</div>
          <div style="font-size:11.8px; color:var(--text-sub); margin-top:3px;">Hỗ trợ Excel (.xlsx/.xls) · CSV · Word (.docx) · PDF · Ảnh chụp — Tự chuẩn hóa dd/mm/yyyy &amp; ddmmyyyy</div>
        </div>
        <label style="display:flex; align-items:center; gap:8px; font-size:12.5px; font-weight:700; margin-bottom:10px; cursor:pointer;">
          <input type="checkbox" id="v86-dob-reset-pin" /> Đồng bộ luôn PIN mặc định (8 số ddmmyyyy) cho học sinh chưa tự đổi mật khẩu
        </label>
        <div id="v86-dob-preview"></div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button><button type="button" class="btn btn-primary btn-sm" id="btn-v86-dob-save" disabled>${NP.icon('check', 'ico-xs')} Lưu vào Danh bạ Trường</button>`
    });

    const dz = document.getElementById('v86-dob-dz'), inp = document.getElementById('v86-dob-file');
    const pv = document.getElementById('v86-dob-preview'), saveBtn = document.getElementById('btn-v86-dob-save');

    const handleFile = async (f) => {
      if (!f) return;
      pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm"></span><div>Đang đọc thông minh tệp <strong>${NP.esc(f.name)}</strong>...</div></div>`;
      saveBtn.disabled = true;
      try {
        const res = await extractDobsFromAnyFile(f);
        staged = res.rows || [];
        if (!staged.length) throw new Error('Không tìm thấy cột Ngày sinh hợp lệ trong tệp này.');
        saveBtn.disabled = false;
        pv.innerHTML = `
          <div class="info-banner success" style="margin-bottom:8px;">${NP.icon('check', 'ico-sm')}<div>Đã đọc <strong>${staged.length} học sinh</strong> qua <em>${NP.esc(res.source)}</em> — Tự khớp 3 cấp (Mã vnEdu → SBD → Lớp + Họ tên).</div></div>
          <div class="table-wrap" style="max-height:260px; overflow-y:auto;"><table class="data-table">
            <thead><tr><th>Lớp</th><th>Mã vnEdu</th><th>Họ và tên</th><th>Ngày sinh</th><th>PIN 8 số</th></tr></thead>
            <tbody>
              ${staged.slice(0, 60).map((r) => `<tr>
                <td class="code-mono"><strong>${NP.esc(r.class_code || '—')}</strong></td>
                <td class="code-mono" style="font-size:11.5px;">${NP.esc(r.vnedu_code || r.exam_sbd || '—')}</td>
                <td>${NP.esc(r.full_name || '—')}</td>
                <td class="code-mono"><strong>${NP.esc(r.dob_text)}</strong></td>
                <td class="code-mono" style="color:var(--primary-hover);">${NP.esc(r.dob_pin)}</td>
              </tr>`).join('')}
            </tbody>
          </table></div>
          ${staged.length > 60 ? `<div style="font-size:11.5px; color:var(--text-muted); margin-top:5px;">Đang xem trước 60 / ${staged.length} dòng.</div>` : ''}`;
      } catch (err) {
        pv.innerHTML = `<div class="info-banner danger">${NP.icon('alert', 'ico-sm')}<div>${NP.esc(err.message)}</div></div>`;
      }
    };

    dz.onclick = () => inp.click();
    inp.onchange = (e) => handleFile(e.target.files?.[0]);
    dz.ondragover = (e) => { e.preventDefault(); dz.style.borderColor = 'var(--primary-hover)'; };
    dz.ondrop = (e) => { e.preventDefault(); handleFile(e.dataTransfer?.files?.[0]); };

    saveBtn.onclick = async () => {
      if (!staged.length) return;
      saveBtn.disabled = true; saveBtn.innerHTML = `<span class="spinner-sm"></span> Đang cập nhật ${staged.length} HS...`;
      try {
        const resetPin = !!document.getElementById('v86-dob-reset-pin')?.checked;
        const CHUNK = 250;
        let totRoster = 0, totStu = 0, totPin = 0;
        for (let i = 0; i < staged.length; i += CHUNK) {
          const r = await NP.rpc('rpc_admin_bulk_update_student_dobs', {
            p_token: NP.state.session.token,
            p_items: staged.slice(i, i + CHUNK),
            p_reset_default_pin: resetPin
          }, 25000);
          totRoster += Number(r?.roster_updated || 0);
          totStu += Number(r?.students_updated || 0);
          totPin += Number(r?.pin_updated || 0);
        }
        NP.closeModal();
        NP.toast(`Đã cập nhật Ngày sinh: ${totRoster} HS Danh bạ · ${totStu} tài khoản HS${totPin ? ` · ${totPin} PIN mặc định` : ''}!`, 'success');
        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        NP.toast(err.message, 'error');
        saveBtn.disabled = false; saveBtn.innerHTML = `${NP.icon('check', 'ico-xs')} Lưu vào Danh bạ Trường`;
      }
    };
  }

  // =====================================================================
  // 2. TRÌNH XEM PHIẾU OMR LIÊN TỤC (VUỐT TRÁI/PHẢI + [‹] 1/N [›] + TỰ LƯU NGẦM!)
  // =====================================================================
  const OMR_NAV = { rows: [], idx: -1, dirty: false, busy: false };

  function collectVisibleOmrListItems() {
    // Dò danh sách thẻ/dòng bài đã chấm OMR đang hiển thị ngoài màn hình
    const list = [...document.querySelectorAll('[data-omr-res-id], [data-rid], .omr-res-item, .omr-result-row')].filter((el) => el.offsetParent !== null);
    if (list.length) return list;
    // Fallback: tìm các dòng chứa "SBD:" & "Mã đề:" trong khu vực chính
    return [...document.querySelectorAll('#teacher-main .card, #teacher-main [role="button"], #teacher-main .omr-card')].filter((el) => {
      if (el.offsetParent === null) return false;
      const t = el.textContent || '';
      return t.includes('SBD:') && t.includes('Mã đề:') && t.length < 260;
    });
  }

  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!target || target.closest('#modal-root')) return;
    if (target.closest('input[type="checkbox"], button')) return;
    const items = collectVisibleOmrListItems();
    if (!items.length) return;
    const hit = items.find((el) => el === target || el.contains(target));
    if (hit) {
      OMR_NAV.rows = items;
      OMR_NAV.idx = items.indexOf(hit);
      OMR_NAV.dirty = false;
    }
  }, true);

  function enhanceOmrDetailModalSwipe() {
    const box = document.querySelector('#modal-root .modal-box');
    if (!box || box.dataset.v86SwipeDone) return;
    const body = box.querySelector('.modal-body');
    const hdr = box.querySelector('.modal-header');
    const closeBtn = box.querySelector('#np-modal-close');
    if (!body || !hdr || !closeBtn) return;

    // Nhận diện đúng Modal Xem bài chấm OMR (chứa "Gắn tên Học sinh" hoặc "Điểm P.IV Tự luận" + nút "Tính lại & Lưu")
    const txt = box.textContent || '';
    const isOmrDetail = txt.includes('Gắn tên Học sinh') && (txt.includes('Điểm P.IV') || txt.includes('Tính lại & Lưu'));
    if (!isOmrDetail) return;

    box.dataset.v86SwipeDone = '1';
    OMR_NAV.dirty = false;
    if (!OMR_NAV.rows.length) OMR_NAV.rows = collectVisibleOmrListItems();
    if (OMR_NAV.idx < 0 || OMR_NAV.idx >= OMR_NAV.rows.length) return;

    // Theo dõi sửa tay (Điểm P.IV, Mã đề, Gắn tên) để tự động lưu khi vuốt!
    box.addEventListener('input', () => { OMR_NAV.dirty = true; });
    box.addEventListener('change', () => { OMR_NAV.dirty = true; });

    const nav = document.createElement('div');
    nav.className = 'v86-omr-nav-pill';
    nav.innerHTML = `
      <button type="button" class="v86-omr-nav-btn" id="v86-omr-prev" title="Bài trước (Vuốt phải / Phím ←)" ${OMR_NAV.idx <= 0 ? 'disabled' : ''}>${SVG86.chevL}</button>
      <span class="v86-omr-nav-cnt">${OMR_NAV.idx + 1}/${OMR_NAV.rows.length}</span>
      <button type="button" class="v86-omr-nav-btn" id="v86-omr-next" title="Bài tiếp theo (Vuốt trái / Phím →)" ${OMR_NAV.idx >= OMR_NAV.rows.length - 1 ? 'disabled' : ''}>${SVG86.chevR}</button>`;
    hdr.insertBefore(nav, closeBtn);

    const navigateBy = async (delta) => {
      if (OMR_NAV.busy) return;
      const nextIdx = OMR_NAV.idx + delta;
      if (nextIdx < 0 || nextIdx >= OMR_NAV.rows.length) {
        NP.toast(delta > 0 ? 'Đã đến bài cuối cùng trong danh sách!' : 'Đang ở bài đầu tiên!', 'info');
        return;
      }
      OMR_NAV.busy = true;
      try {
        if (OMR_NAV.dirty) {
          const saveBtn = [...box.querySelectorAll('button')].find((b) => /tính lại|lưu/i.test(b.textContent || ''));
          if (saveBtn && !saveBtn.disabled) {
            saveBtn.click();
            NP.toast(`Đã tự lưu bài #${OMR_NAV.idx + 1}`, 'success');
            await new Promise((r) => setTimeout(r, 420));
          }
        }
        // Làm mới lại tham chiếu DOM danh sách nếu vừa re-render sau khi lưu
        const freshRows = collectVisibleOmrListItems();
        if (freshRows.length) OMR_NAV.rows = freshRows;
        const targetEl = OMR_NAV.rows[nextIdx];
        if (targetEl) {
          OMR_NAV.idx = nextIdx;
          OMR_NAV.dirty = false;
          NP.closeModal();
          setTimeout(() => { targetEl.click(); OMR_NAV.busy = false; }, 60);
          return;
        }
      } catch (e) {}
      OMR_NAV.busy = false;
    };

    nav.querySelector('#v86-omr-prev').onclick = (e) => { e.stopPropagation(); navigateBy(-1); };
    nav.querySelector('#v86-omr-next').onclick = (e) => { e.stopPropagation(); navigateBy(1); };

    // Cử chỉ vuốt ngang cảm ứng có bộ lọc góc (không cản trở cuộn dọc nhập điểm!)
    let sx = 0, sy = 0, tracking = false;
    body.addEventListener('touchstart', (ev) => {
      if (!ev.touches || ev.touches.length !== 1) return;
      sx = ev.touches[0].clientX; sy = ev.touches[0].clientY; tracking = true;
    }, { passive: true });
    body.addEventListener('touchend', (ev) => {
      if (!tracking || !ev.changedTouches || !ev.changedTouches.length) return;
      tracking = false;
      const dx = ev.changedTouches[0].clientX - sx;
      const dy = ev.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(dy) * 1.65) {
        navigateBy(dx < 0 ? 1 : -1);
      }
    }, { passive: true });

    // Phím mũi tên ← / → trên máy tính
    if (!window.__NP_V86_OMR_KEY__) {
      window.__NP_V86_OMR_KEY__ = true;
      document.addEventListener('keydown', (ev) => {
        if (!document.getElementById('v86-omr-prev')) return;
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (ev.key === 'ArrowLeft') { ev.preventDefault(); document.getElementById('v86-omr-prev')?.click(); }
        else if (ev.key === 'ArrowRight') { ev.preventDefault(); document.getElementById('v86-omr-next')?.click(); }
      });
    }
  }

  // =====================================================================
  // 3. CHUẨN HÓA NGÔN NGỮ PHÁP CHẾ + CẮT CHỮ THỪA + GỘP CĐHT + DỌN TIMELINE + OMR COMPACT
  // =====================================================================
  const TERM_REPLACEMENTS = [
    [/Hệ thống khảo thí trực tuyến/g, 'Hệ sinh thái Quản trị Học tập & Đánh giá'],
    [/Bài kiểm tra Trực tuyến\s*\((\d+)\s*đề\s*[–-]\s*nhấp vào để vào phòng (?:thi|kiểm tra)\)/gi, 'Bài kiểm tra Trực tuyến ($1)'],
    [/\s*\(Chuẩn mã màu môn học\)/gi, ''],
    [/\s*\(hỗ trợ 1 ngày\s*[→\-]\s*3 tuần\)/gi, ''],
    [/Lời nhắn đồng hành từ Thầy\/Cô\s*[·•]\s*Gợi ý đồng hành học tập/gi, 'Nhận xét & Gợi ý học tập'],
    [/\bNGÀY THI\b/g, 'NGÀY KT'],
    [/\bPhòng thi\b/g, 'Phòng KT'],
    [/\bThi Online\b/g, 'Trực tuyến'],
    [/\bLịch thi\b/g, 'Lịch KT'],
    [/\bCoi thi\b/g, 'Coi kiểm tra'],
    [/\bVào phòng thi\b/g, 'Làm bài'],
    [/\bbài thi\b/g, 'bài kiểm tra'],
    [/\bBài thi\b/g, 'Bài kiểm tra'],
    [/\bđề thi\b/g, 'đề kiểm tra'],
    [/\bĐề thi\b/g, 'Đề kiểm tra'],
    [/\bVật lý\b/g, 'Vật lí'],
    [/·\s*0 phiếu OMR\s*·\s*0 đề trực tuyến/g, '']
  ];

  const TIMELINE_KEY_MAP = {
    class_code: 'Lớp', cancelled_count: 'Số tiết khôi phục', classes: 'Số lớp',
    logs: 'Lượt ghi nhận', date: 'Ngày', subject: 'Môn học', week: 'Tuần',
    teacher: 'Giáo viên', count: 'Số lượng', status: 'Trạng thái', reason: 'Lý do'
  };

  function runDomEnhancementsV86() {
    if (document.getElementById('exam-room-paper')) return; // Tuyệt đối không chạm vào đề trong phòng kiểm tra!

    // A. Trình vuốt xem bài OMR
    enhanceOmrDetailModalSwipe();

    // B. Thu gọn thanh chọn hàng loạt OMR về 1 hàng Vector SVG
    document.querySelectorAll('#teacher-main .omr-bulk-bar, #teacher-main [id*="bulk-bar"]').forEach((bar) => {
      if (bar.dataset.v86BulkDone) return;
      const btns = [...bar.querySelectorAll('button')];
      if (btns.length < 3) return;
      bar.dataset.v86BulkDone = '1';
      bar.classList.add('v86-omr-bulk-1row');
      btns.forEach((b) => {
        const t = (b.textContent || '').trim().toUpperCase();
        if (t.includes('TẤT CẢ') || t.includes('BỎ CHỌN')) {
          b.className = 'v86-bk-ico'; b.title = 'Chọn tất cả / Bỏ chọn'; b.innerHTML = SVG86.checkAll;
        } else if (t.includes('PDF') || t.includes('CHIA SẺ')) {
          b.className = 'v86-bk-ico is-pdf'; b.title = 'Xuất / Chia sẻ PDF'; b.innerHTML = `${SVG86.share}<span>PDF</span>`;
        } else if (t.includes('XÓA')) {
          b.className = 'v86-bk-ico is-del'; b.title = 'Xóa các bài đã chọn'; b.innerHTML = SVG86.trash;
        }
      });
    });

    // C. Nén khối cảnh báo 7 ngày OMR thành 1 dải siêu gọn 38px!
    document.querySelectorAll('#teacher-main .card, #teacher-main .info-banner, #teacher-main div').forEach((box) => {
      if (box.dataset.v86C7Done || box.children.length > 5) return;
      const txt = box.textContent || '';
      if (txt.includes('Ảnh trên máy tính tự xóa sau 7 ngày') && txt.includes('Dọn ảnh mây') && box.offsetHeight > 95) {
        box.dataset.v86C7Done = '1';
        const mCnt = txt.match(/Còn\s*\d+\s*ngày\s*[·•]\s*\d+\s*ảnh/i);
        const btns = [...box.querySelectorAll('button')];
        if (mCnt && btns.length >= 2) {
          box.classList.add('v86-omr-7d-compact');
          [...box.children].forEach((ch) => {
            if (!ch.querySelector('button') && !ch.matches('button')) ch.style.display = 'none';
          });
          const lbl = document.createElement('span');
          lbl.style.cssText = 'font-size:12px; font-weight:800; color:var(--text-main); white-space:nowrap;';
          lbl.innerHTML = `${NP.icon('clock', 'ico-xs')} ${NP.esc(mCnt[0])}`;
          lbl.title = 'Ảnh trên máy tính tự xóa sau 7 ngày; bảng điểm & ảnh gốc trên điện thoại chấm vẫn giữ nguyên.';
          box.insertBefore(lbl, box.firstChild);
        }
      }
    });

    // D. Gộp phân môn CĐHT trên Danh sách Môn học của Học sinh (giữ nguyên trên TKB!)
    document.querySelectorAll('#student-main button, #student-main .card, #student-main [data-subj]').forEach((el) => {
      if (el.dataset.v86CdhtDone || el.closest('table, .tkb-grid, .v72-tkb-wrap')) return;
      const strong = el.querySelector('strong, .v72-sub-name, h4, h3');
      if (!strong) return;
      const name = (strong.textContent || '').trim();
      if (/^CĐHT\s+/i.test(name) && el.offsetHeight < 110 && el.offsetHeight > 36) {
        el.dataset.v86CdhtDone = '1';
        el.style.display = 'none';
      }
    });

    // E. Dịch sạch Dòng thời gian (Timeline) & Ẩn mã UUID kỹ thuật!
    document.querySelectorAll('.v76-tl-snap > div').forEach((row) => {
      if (row.dataset.v86TlDone) return;
      row.dataset.v86TlDone = '1';
      const kSpan = row.querySelector('.code-mono');
      if (!kSpan) return;
      const rawKey = (kSpan.textContent || '').replace(/:$/, '').trim();
      if (/_id$|^id$/i.test(rawKey) || /[0-9a-f]{8}-[0-9a-f]{4}-/i.test(row.textContent || '')) {
        row.style.display = 'none';
        return;
      }
      if (TIMELINE_KEY_MAP[rawKey]) {
        kSpan.classList.remove('code-mono');
        kSpan.textContent = TIMELINE_KEY_MAP[rawKey] + ':';
      }
    });

    // F. Thẻ Học sinh: Không rớt chữ "A" ở THPT CHU VĂN AN A + hiển thị Ngày sinh ddmmyyyy!
    document.querySelectorAll('#student-main div').forEach((el) => {
      if (el.dataset.v86IdCardDone || el.children.length > 0) return;
      const t = (el.textContent || '').trim();
      if (t.includes('THẺ THÔNG TIN HỌC SINH') && t.includes('CHU VĂN AN A')) {
        el.dataset.v86IdCardDone = '1';
        el.innerHTML = `<span style="opacity:0.86;">THẺ HỌC SINH</span> · <span class="v86-school-nowrap">THPT CHU VĂN AN A</span>`;
        const dob = NP.state?.session?.user?.dob_text || '';
        if (dob && el.parentElement && !el.parentElement.querySelector('.v86-stu-dob-pill')) {
          const pin8 = dob.replace(/\D/g, '');
          const metaLine = el.parentElement.children[2];
          if (metaLine) {
            const sp = document.createElement('div');
            sp.className = 'v86-stu-dob-pill';
            sp.style.cssText = 'font-size:11.8px; opacity:0.92; margin-top:2px;';
            sp.innerHTML = `Ngày sinh: <strong>${NP.esc(dob)}</strong>${pin8.length === 8 ? ` · <span class="code-mono">${pin8}</span>` : ''}`;
            metaLine.insertAdjacentElement('afterend', sp);
          }
        }
      }
    });

    // G. Hồ sơ Học sinh 360°: Biến trạng thái trống (0) thành Huy hiệu xanh "Nề nếp tốt · 0 vi phạm"
    document.querySelectorAll('#modal-root .modal-body').forEach((mb) => {
      if (mb.dataset.v86P360Done) return;
      if ((mb.textContent || '').includes('Chưa có ghi nhận cộng/trừ nào.')) {
        mb.dataset.v86P360Done = '1';
        mb.querySelectorAll('div, p').forEach((p) => {
          if (p.children.length === 0 && (p.textContent || '').trim() === 'Chưa có ghi nhận cộng/trừ nào.') {
            p.innerHTML = `<span class="badge badge-success">${NP.icon('check', 'ico-xs')} Nề nếp tốt · 0 vi phạm</span>`;
          }
        });
      }
    });

    // H. Form Dạy thay di động cân đối 2 hàng + xóa dấu "· " rớt đầu dòng tên môn!
    document.querySelectorAll('#teacher-main .form-grid-3').forEach((g) => {
      if (g.textContent.includes('Giáo viên xin nghỉ') && g.textContent.includes('Từ ngày')) {
        g.classList.add('v86-sub-form-3');
      }
    });
    document.querySelectorAll('#teacher-main strong, #teacher-main div, #teacher-main span').forEach((el) => {
      if (el.children.length === 0 && /^·\s+[A-ZÀ-Ỹ]/.test((el.textContent || '').trim())) {
        el.textContent = el.textContent.trim().replace(/^·\s+/, '');
      }
    });

    // I. Nút đề "Đã đóng" đổi nhãn "Làm bài >" -> "Xem kết quả >" + Chuẩn hóa ngôn ngữ Kiểm tra/Đánh giá
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const p = node.parentElement;
      if (!p) continue;
      const tag = p.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'CODE' || tag === 'PRE') continue;
      const orig = node.nodeValue;
      if (!orig || orig.length < 3 || orig.length > 260) continue;
      let next = orig;
      for (let i = 0; i < TERM_REPLACEMENTS.length; i++) {
        next = next.replace(TERM_REPLACEMENTS[i][0], TERM_REPLACEMENTS[i][1]);
      }
      if (next !== orig) node.nodeValue = next;
    }

    document.querySelectorAll('#student-main .card, #student-main div').forEach((card) => {
      if (card.dataset.v86ClosedBtn || card.children.length > 6) return;
      const t = card.textContent || '';
      if (t.includes('Đã đóng') && t.includes('Làm bài')) {
        const btn = [...card.querySelectorAll('button, a')].find((b) => (b.textContent || '').trim().startsWith('Làm bài'));
        if (btn) { card.dataset.v86ClosedBtn = '1'; btn.textContent = 'Xem kết quả ›'; }
      }
    });

    // J. Hợp nhất nút Đồng bộ Thi đua trong Trung tâm Quản trị về động cơ V8.6 (12 Sheet + 1.045 Ngày sinh!)
    document.querySelectorAll('#teacher-main button').forEach((b) => {
      if (b.dataset.v86SyncHooked || b.id === 'btn-v85-sync-now') return;
      const t = (b.textContent || '').trim();
      if (/Đồng bộ.*Đoàn|Kéo.*Thi đua/i.test(t) && NP.ConductAnalytics?.runDirectDoanV86Sync) {
        b.dataset.v86SyncHooked = '1';
        b.addEventListener('click', (ev) => {
          ev.preventDefault(); ev.stopImmediatePropagation();
          NP.ConductAnalytics.runDirectDoanV86Sync(b);
        }, true);
      }
    });

    // K. V8.6.2: Thay toàn bộ thanh .v74-svg-bar có chữ % bị kéo dãn (preserveAspectRatio="none")
    //    bằng thanh HTML/CSS Flex đồng nhất 22px, chữ % giữ đúng tỷ lệ 1:1 sắc nét trên mọi màn hình!
    document.querySelectorAll('svg.v74-svg-bar').forEach((svg) => {
      if (svg.dataset.v862Fixed) return;
      const rects = [...svg.querySelectorAll('rect')];
      if (!rects.length) return;
      const vb = (svg.getAttribute('viewBox') || '0 0 100 22').trim().split(/[\s,]+/).map(Number);
      const vbW = (vb[2] > 0) ? vb[2] : 100;

      // Bỏ rect nền (thường là rect đầu tiên full-width màu xám nhạt)
      const segs = rects.map((rc) => {
        const w = parseFloat(rc.getAttribute('width') || '0');
        const x = parseFloat(rc.getAttribute('x') || '0');
        const fill = rc.getAttribute('fill') || '';
        const title = rc.querySelector('title')?.textContent || '';
        return { x, w, pct: (w / vbW) * 100, fill, title };
      }).filter((s) => s.pct > 0.3 && !/^(#e2e8f0|#f1f5f9|var\(--border\)|rgba\(148)/i.test(s.fill.trim()));

      // Lọc trùng nếu có rect nền 100% cùng màu track
      const filtered = segs.length > 1 ? segs.filter((s) => !(s.pct > 99.5 && /e2e8f0|cbd5e1/i.test(s.fill))) : segs;
      if (!filtered.length) return;

      filtered.sort((a, b) => a.x - b.x);
      const bar = document.createElement('div');
      bar.className = 'v862-flex-bar';
      filtered.forEach((s) => {
        const d = document.createElement('div');
        d.className = 'v862-fb-seg';
        d.style.width = s.pct.toFixed(2) + '%';
        d.style.background = s.fill || 'var(--primary)';
        if (s.title) d.title = s.title;
        if (s.pct >= 12) d.textContent = Math.round(s.pct) + '%';
        bar.appendChild(d);
      });

      svg.dataset.v862Fixed = '1';
      svg.style.display = 'none';
      svg.insertAdjacentElement('afterend', bar);
    });

    // L. V8.6.3: Ưu tiên Giáo viên đang đăng nhập trong TKB 54 GV, Dạy thay & Lớp dạy trong TKB 25 Lớp
    if (NP.state?.session?.role === 'teacher' && NP.state?.teacherTab === 'school_timetable') {
      const myName = String(NP.state.session.user?.full_name || '').trim();
      const myNorm = NP.removeAccents(myName).trim();
      const myClasses = new Set((NP.state.classes || []).map((c) => String(c.code || c.name || '').toUpperCase()));
      document.querySelectorAll('#teacher-main select').forEach((sel) => {
        if (sel.dataset.v863TFirst) return;
        const opts = [...sel.options];
        if (!opts.length) return;
        const matchTeacher = myNorm && opts.find((o) => {
          const tn = NP.removeAccents(o.textContent || o.value || '').trim();
          return tn && (tn === myNorm || tn.includes(myNorm));
        });
        if (matchTeacher && opts.length >= 10) {
          sel.dataset.v863TFirst = '1';
          if (sel.value !== matchTeacher.value) {
            sel.value = matchTeacher.value;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
          }
          return;
        }
        const classOpts = opts.filter((o) => /^1[0-2][A-E]\d{1,2}$/i.test(String(o.value || '').trim()));
        if (classOpts.length >= 10 && myClasses.size > 0) {
          sel.dataset.v863TFirst = '1';
          const myOpts = opts.filter((o) => myClasses.has(String(o.value || '').trim().toUpperCase()));
          if (myOpts.length) {
            const firstOpt = sel.firstChild;
            myOpts.forEach((o) => {
              if (!o.textContent.includes('★')) o.textContent = o.textContent + ' ★';
              sel.insertBefore(o, firstOpt);
            });
            if (!myClasses.has(String(sel.value || '').trim().toUpperCase())) {
              sel.value = myOpts[0].value;
              sel.dispatchEvent(new Event('change', { bubbles: true }));
            }
          }
        }
      });
    }


  }

  let _v86Timer = null;
  function scheduleV86Pass() {
    clearTimeout(_v86Timer);
    _v86Timer = setTimeout(runDomEnhancementsV86, 65);
  }

  const obs = new MutationObserver(scheduleV86Pass);
  if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  else document.addEventListener('DOMContentLoaded', () => obs.observe(document.body, { childList: true, subtree: true }));
  setTimeout(runDomEnhancementsV86, 300);

  NP.V86 = {
    version: 'V8.6.3',
    parseDobFlexible,
    openSmartDobImporterModal,
    runDomEnhancementsV86
  };
})();
