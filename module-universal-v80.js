// =====================================================================
// NGỌC PHÚ PHYSICS — V8.0 Pro: module-universal-v80.js
// 1. NP.UniversalExporter: Xuất & Chia sẻ Đa định dạng (PDF A4 · Word · Excel · Zalo · Share)
// 2. NP.SmartPicker: Bộ gợi ý Thông minh Tiếng Việt chuẩn Google & Multi-Select Checkbox
// 3. NP.Profile360: Hồ sơ Chi tiết 360° GV / HS, Chuyển lớp & Tự cập nhật Môn thi TN
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const SUBJECT_LIST_14 = [
    'Toán học', 'Vật lí', 'Hóa học', 'Sinh học', 'Ngữ văn', 'Tiếng Anh',
    'Lịch sử', 'Địa lí', 'GDKT & PL', 'Tin học',
    'Công nghệ (Công nghiệp)', 'Công nghệ (Nông nghiệp)',
    'Giáo dục thể chất', 'Giáo dục QP & AN'
  ];

  const GRAD_ELECTIVE_SUBJECTS = [
    'Vật lí', 'Hóa học', 'Sinh học', 'Lịch sử', 'Địa lí', 'GDKT & PL',
    'Tin học', 'Công nghệ (Công nghiệp)', 'Công nghệ (Nông nghiệp)', 'Tiếng Anh'
  ];

  const SUBJECT_SYNONYMS = {
    'toan': 'Toán học', 'toan hoc': 'Toán học',
    'ly': 'Vật lí', 'li': 'Vật lí', 'vat ly': 'Vật lí', 'vat li': 'Vật lí', 'vl': 'Vật lí',
    'hoa': 'Hóa học', 'hoa hoc': 'Hóa học',
    'sinh': 'Sinh học', 'sinh hoc': 'Sinh học',
    'van': 'Ngữ văn', 'ngu van': 'Ngữ văn',
    'anh': 'Tiếng Anh', 'tieng anh': 'Tiếng Anh', 'ngoai ngu': 'Tiếng Anh', 'ta': 'Tiếng Anh',
    'su': 'Lịch sử', 'lich su': 'Lịch sử', 'ls': 'Lịch sử',
    'dia': 'Địa lí', 'dia ly': 'Địa lí', 'dia li': 'Địa lí', 'dl': 'Địa lí',
    'gdkt': 'GDKT & PL', 'ktpl': 'GDKT & PL', 'gdcd': 'GDKT & PL', 'gdkt pl': 'GDKT & PL',
    'tin': 'Tin học', 'tin hoc': 'Tin học',
    'cncn': 'Công nghệ (Công nghiệp)', 'cn': 'Công nghệ (Công nghiệp)', 'cong nghe cn': 'Công nghệ (Công nghiệp)',
    'cnnn': 'Công nghệ (Nông nghiệp)', 'cong nghe nn': 'Công nghệ (Nông nghiệp)',
    'gdtc': 'Giáo dục thể chất', 'the duc': 'Giáo dục thể chất', 'td': 'Giáo dục thể chất',
    'gdqp': 'Giáo dục QP & AN', 'qp': 'Giáo dục QP & AN', 'quoc phong': 'Giáo dục QP & AN'
  };

  function normVi(s) {
    return (NP.removeAccents ? NP.removeAccents(String(s || '')) : String(s || ''))
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function canonicalSubject(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const n = normVi(s);
    if (SUBJECT_SYNONYMS[n]) return SUBJECT_SYNONYMS[n];
    const hit = SUBJECT_LIST_14.find((x) => normVi(x) === n);
    return hit || s;
  }

  function viRelevanceScore(targetRaw, queryRaw, boostSelf = false) {
    const tRaw = String(targetRaw || '').toLowerCase().trim();
    const qRaw = String(queryRaw || '').toLowerCase().trim();
    const t = normVi(tRaw), q = normVi(qRaw);
    if (!t || !q) return 0;

    const synCanon = SUBJECT_SYNONYMS[q];
    if (synCanon && normVi(synCanon) === t) return 190;

    const words = t.split(' ').filter(Boolean);
    const given = words[words.length - 1] || '';
    const rawWords = tRaw.split(/\s+/).filter(Boolean);
    const givenRaw = rawWords[rawWords.length - 1] || '';
    const initials = words.map((w) => w[0] || '').join('');

    let sc = 0;
    if (t === q) sc = 200;
    else if (given === q) sc = 140;
    else if (given.startsWith(q)) sc = 105;
    else if (q.length >= 2 && initials.startsWith(q)) sc = 95;
    else if (t.startsWith(q)) sc = 80;
    else if ((' ' + t).includes(' ' + q)) sc = 60;
    else if (given.includes(q)) sc = 45;
    else if (t.includes(q)) sc = 25;
    else return 0;

    if (givenRaw === qRaw) sc += 55;
    else if (tRaw.includes(qRaw)) sc += 30;
    if (boostSelf) sc += 160;
    return sc;
  }

  function rankVietnameseItems(items, query, getLabel, getSelfFlag = null) {
    const q = String(query || '').trim();
    if (!q) return items;
    return items
      .map((it) => {
        const lbl = typeof getLabel === 'function' ? getLabel(it) : String(it);
        const isSelf = typeof getSelfFlag === 'function' ? !!getSelfFlag(it) : false;
        return { it, sc: viRelevanceScore(lbl, q, isSelf) };
      })
      .filter((x) => x.sc > 0)
      .sort((a, b) => b.sc - a.sc || String(typeof getLabel === 'function' ? getLabel(a.it) : a.it).localeCompare(String(typeof getLabel === 'function' ? getLabel(b.it) : b.it), 'vi'))
      .map((x) => x.it);
  }

  function buildLegalDocShellHtml({ title, subtitle, metaHtml = '', bodyHtml = '', orientation = 'portrait' }) {
    const br = NP.DataSaas?.state?.branding || {};
    const school = br.school_name || NP.Ecosystem?.state?.settings?.school_name || 'TRƯỜNG THPT CHU VĂN AN A';
    const addr = br.school_address || 'P. Chơn Thành, TP. Đồng Nai';
    const today = new Date();
    const dateLine = `Chơn Thành, ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}`;
    return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8" /><title>${NP.esc(title || 'Báo cáo NGỌC PHÚ PHYSICS')}</title>
      <style>
        @page { size: A4 ${orientation}; margin: 14mm 14mm 14mm 14mm; }
        * { box-sizing: border-box; }
        body { font-family: "Times New Roman", "Noto Serif", serif; color: #0F172A; font-size: 12pt; line-height: 1.42; margin: 0; padding: 0; }
        .doc-hdr { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 12px; border-bottom: 1.5px solid #0F4C5C; padding-bottom: 8px; }
        .doc-hdr-l, .doc-hdr-r { text-align: center; width: 48%; }
        .doc-hdr strong { display: block; font-size: 11.5pt; text-transform: uppercase; }
        .doc-hdr small { font-size: 10pt; font-style: italic; color: #334155; }
        h1 { text-align: center; font-size: 14.5pt; text-transform: uppercase; margin: 10px 0 4px; color: #0F172A; }
        .sub { text-align: center; font-size: 11pt; font-style: italic; color: #334155; margin-bottom: 10px; }
        .meta { background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 6px; padding: 8px 10px; margin-bottom: 10px; font-size: 10.8pt; }
        table { width: 100%; border-collapse: collapse; margin: 8px 0 12px; font-size: 10.5pt; }
        th, td { border: 1px solid #64748B; padding: 5px 6px; text-align: left; vertical-align: top; }
        th { background: #E2E8F0; font-weight: bold; text-align: center; }
        .doc-ftr { margin-top: 14px; padding-top: 6px; border-top: 1px dashed #94A3B8; font-size: 9pt; color: #475569; display: flex; justify-content: space-between; }
      </style></head><body>
      <div class="doc-hdr">
        <div class="doc-hdr-l"><span>SỞ GD&amp;ĐT TP. ĐỒNG NAI</span><strong>${NP.esc(school)}</strong><small>${NP.esc(addr)}</small></div>
        <div class="doc-hdr-r"><strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong><strong style="text-transform:none; text-decoration:underline;">Độc lập - Tự do - Hạnh phúc</strong><small>${dateLine}</small></div>
      </div>
      <h1>${NP.esc(title || 'BÁO CÁO TỔNG HỢP')}</h1>
      ${subtitle ? `<div class="sub">${NP.esc(subtitle)}</div>` : ''}
      ${metaHtml ? `<div class="meta">${metaHtml}</div>` : ''}
      ${bodyHtml}
      <div class="doc-ftr">
        <span>Xuất từ NGỌC PHÚ PHYSICS Pro V8.0 • ${NP.esc(school)}, ${NP.esc(addr)}</span>
        <span>© 2026–2027 Đặng Ngọc Phú • ĐT/Zalo: 0979.545.416</span>
      </div>
      </body></html>`;
  }

  function exportPdfA4(opts) {
    const html = buildLegalDocShellHtml(opts);
    const w = window.open('', '_blank', 'width=940,height=780');
    if (!w) {
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `${opts.filename || 'BaoCao_CVAA'}.html`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      return NP.toast('Đã tải bản in A4 (.html) — mở tệp và chọn In / Lưu PDF!', 'info');
    }
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 380);
  }

  function exportWordDoc(opts) {
    const html = buildLegalDocShellHtml(opts);
    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `${(opts.filename || 'BaoCao_CVAA').replace(/\.(doc|docx)$/i, '')}.doc`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    NP.toast('Đã xuất tệp Word (.doc) chuẩn văn bản hành chính!', 'success');
  }

  function exportExcel({ filename = 'BaoCao_CVAA', sheets = [] }) {
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải, thử lại sau 2 giây.', 'warn');
    const wb = window.XLSX.utils.book_new();
    sheets.forEach((sh) => {
      const ws = Array.isArray(sh.aoa)
        ? window.XLSX.utils.aoa_to_sheet(sh.aoa)
        : window.XLSX.utils.json_to_sheet((sh.rows && sh.rows.length) ? sh.rows : [{ 'Ghi chú': 'Chưa có dữ liệu' }]);
      window.XLSX.utils.book_append_sheet(wb, ws, String(sh.name || 'DuLieu').slice(0, 31));
    });
    window.XLSX.writeFile(wb, `${filename.replace(/\.xlsx$/i, '')}.xlsx`);
    NP.toast('Đã xuất tệp Excel (.xlsx) thành công!', 'success');
  }

  async function copyZalo(text) {
    try {
      await navigator.clipboard.writeText(String(text || ''));
      NP.toast('Đã sao chép nội dung chuẩn Zalo — dán trực tiếp vào nhóm lớp ngay!', 'success');
      return true;
    } catch (e) {
      NP.toast('Không thể sao chép tự động trên trình duyệt này.', 'warn');
      return false;
    }
  }

  async function shareNative({ title = 'NGỌC PHÚ PHYSICS', text = '', fileBlob = null, fileName = '' }) {
    try {
      if (navigator.share) {
        const shareData = { title, text };
        if (fileBlob && fileName && navigator.canShare) {
          const f = new File([fileBlob], fileName, { type: fileBlob.type || 'application/octet-stream' });
          if (navigator.canShare({ files: [f] })) shareData.files = [f];
        }
        await navigator.share(shareData);
        return true;
      }
    } catch (e) { if (e && e.name === 'AbortError') return false; }
    if (text) return copyZalo(text);
    NP.toast('Dùng nút PDF / Word / Zalo bên cạnh để chia sẻ ngay nhé!', 'info');
    return false;
  }

  function attachAutocomplete(inputEl, getOptionsFn, onPick = null) {
    if (!inputEl || inputEl.dataset.v80AcReady === '1') return;
    inputEl.dataset.v80AcReady = '1';
    const parent = inputEl.parentElement;
    if (parent && getComputedStyle(parent).position === 'static') parent.style.position = 'relative';

    const menu = document.createElement('div');
    menu.className = 'v80-ac-menu';
    menu.style.display = 'none';
    parent.appendChild(menu);

    const renderList = () => {
      const opts = (typeof getOptionsFn === 'function' ? getOptionsFn() : (getOptionsFn || [])) || [];
      const q = inputEl.value.trim();
      const ranked = q ? rankVietnameseItems(opts, q, (x) => (typeof x === 'string' ? x : (x.label || x.value))) : opts;
      const show = ranked.slice(0, 8);
      if (!show.length) { menu.style.display = 'none'; return; }
      menu.innerHTML = show.map((it, idx) => {
        const lbl = typeof it === 'string' ? it : (it.label || it.value);
        const sub = typeof it === 'object' && it.sub ? it.sub : '';
        return `<button type="button" class="v80-ac-item" data-ac-i="${idx}"><strong>${NP.esc(lbl)}</strong>${sub ? `<span>${NP.esc(sub)}</span>` : ''}</button>`;
      }).join('');
      menu.style.display = 'block';
      menu.querySelectorAll('[data-ac-i]').forEach((b) => {
        b.onmousedown = (e) => {
          e.preventDefault();
          const picked = show[Number(b.dataset.acI)];
          const val = typeof picked === 'string' ? picked : (picked.value || picked.label);
          inputEl.value = val;
          menu.style.display = 'none';
          inputEl.dispatchEvent(new Event('change', { bubbles: true }));
          if (typeof onPick === 'function') onPick(picked);
        };
      });
    };

    inputEl.addEventListener('focus', renderList);
    inputEl.addEventListener('input', renderList);
    inputEl.addEventListener('blur', () => setTimeout(() => { menu.style.display = 'none'; }, 160));
  }

  function mountMultiSelect(hostEl, { items = [], selected = [], placeholder = 'Chọn hoặc gõ để lọc...', onChange = null }) {
    if (!hostEl) return { getValues: () => [], setValues: () => {} };
    const cleanItems = [...new Set((items || []).map((x) => String(x || '').trim()).filter(Boolean))];
    let picked = [...new Set((selected || []).map((x) => String(x || '').trim()).filter(Boolean))];
    let isOpen = false;
    let query = '';

    const render = () => {
      const filtered = query ? rankVietnameseItems(cleanItems, query, (x) => x) : cleanItems;
      hostEl.innerHTML = `
        <div class="v80-ms-wrap">
          <div class="v80-ms-box" data-ms-toggle="1">
            ${picked.map((v) => `<span class="v80-ms-chip">${NP.esc(v)}<button type="button" data-ms-rm="${NP.esc(v)}" aria-label="Bỏ ${NP.esc(v)}">×</button></span>`).join('')}
            <input type="text" class="v80-ms-inp" placeholder="${picked.length ? 'Thêm...' : NP.esc(placeholder)}" value="${NP.esc(query)}" autocomplete="off" />
          </div>
          ${isOpen ? `
            <div class="v80-ms-drop">
              <div class="v80-ms-drop-top">
                <span>Đã chọn <strong>${picked.length}</strong>/${cleanItems.length}</span>
                <div style="display:flex; gap:6px;">
                  <button type="button" class="v80-ms-link" data-ms-all="1">Chọn hết</button>
                  <button type="button" class="v80-ms-link" data-ms-clr="1">Bỏ hết</button>
                  <button type="button" class="v80-ms-link" data-ms-done="1">Xong ✓</button>
                </div>
              </div>
              <div class="v80-ms-list">
                ${!filtered.length ? `<div style="padding:8px; font-size:12px; color:var(--text-muted); text-align:center;">Không khớp “${NP.esc(query)}”</div>` : filtered.map((it) => {
                  const chk = picked.includes(it);
                  return `<label class="v80-ms-opt ${chk ? 'is-on' : ''}"><input type="checkbox" data-ms-chk="${NP.esc(it)}" ${chk ? 'checked' : ''} /><span>${NP.esc(it)}</span></label>`;
                }).join('')}
              </div>
            </div>` : ''}
        </div>`;

      const inp = hostEl.querySelector('.v80-ms-inp');
      if (inp) {
        inp.onfocus = () => { if (!isOpen) { isOpen = true; render(); setTimeout(() => hostEl.querySelector('.v80-ms-inp')?.focus(), 10); } };
        inp.oninput = () => { query = inp.value; isOpen = true; render(); const nInp = hostEl.querySelector('.v80-ms-inp'); if (nInp) { nInp.focus(); nInp.setSelectionRange(query.length, query.length); } };
      }
      hostEl.querySelectorAll('[data-ms-rm]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); picked = picked.filter((x) => x !== b.dataset.msRm); render(); if (onChange) onChange([...picked]); };
      });
      hostEl.querySelectorAll('[data-ms-chk]').forEach((cb) => {
        cb.onchange = () => {
          const val = cb.dataset.msChk;
          if (cb.checked) { if (!picked.includes(val)) picked.push(val); }
          else picked = picked.filter((x) => x !== val);
          render();
          if (onChange) onChange([...picked]);
        };
      });
      const bAll = hostEl.querySelector('[data-ms-all]'); if (bAll) bAll.onclick = () => { picked = [...cleanItems]; render(); if (onChange) onChange([...picked]); };
      const bClr = hostEl.querySelector('[data-ms-clr]'); if (bClr) bClr.onclick = () => { picked = []; render(); if (onChange) onChange([...picked]); };
      const bDone = hostEl.querySelector('[data-ms-done]'); if (bDone) bDone.onclick = () => { isOpen = false; query = ''; render(); };
    };

    document.addEventListener('click', (ev) => { if (isOpen && !hostEl.contains(ev.target)) { isOpen = false; query = ''; render(); } });
    render();
    return {
      getValues: () => [...picked],
      setValues: (arr) => { picked = [...new Set((arr || []).map((x) => String(x || '').trim()).filter(Boolean))]; render(); }
    };
  }

  async function openStudent360Modal(vneduCode, basicObj = null, onChanged = null) {
    NP.openModal({
      title: `Hồ sơ Học sinh 360°${basicObj?.full_name ? ` · ${basicObj.full_name}` : ''}`,
      icon: 'user', size: 'lg',
      bodyHtml: `<div style="text-align:center; padding:28px;"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Hồ sơ Học tập &amp; Rèn luyện 360°...</p></div>`
    });
    try {
      const r = await NP.rpc('rpc_get_person_profile_360', { p_token: NP.state.session.token, p_person_type: 'student', p_identifier: String(vneduCode || '') }, 12000);
      const p = r.profile || {}, ex = p.extra_fields || {}, grades = r.grades || [], logs = r.conduct_logs || [];
      const gradSubs = Array.isArray(ex.grad_subjects) ? ex.grad_subjects : [];

      NP.openModal({
        title: `Hồ sơ Học sinh 360° · ${p.full_name || vneduCode}`, icon: 'user', size: 'lg',
        bodyHtml: `
          <div class="v80-p360-hero">
            <div class="v71-id-ava">${NP.initials(p.full_name || 'HS')}</div>
            <div style="flex:1; min-width:180px;">
              <div style="font-size:16.5px; font-weight:900;">${NP.esc(p.full_name || '')} <span class="badge badge-warm code-mono" style="font-size:11.5px;">Lớp ${NP.esc(p.class_code || '—')}</span></div>
              <div style="font-size:12.2px; opacity:0.92; margin-top:3px;">Mã vnEdu: <strong class="code-mono">${NP.esc(p.vnedu_code || '')}</strong>${p.exam_sbd ? ` · SBD: <strong class="code-mono">${NP.esc(p.exam_sbd)}</strong>` : ''}${p.order_index ? ` · STT ${p.order_index}` : ''}</div>
              <div style="font-size:12px; opacity:0.88; margin-top:3px;">${ex.dob ? `Ngày sinh: <strong>${NP.esc(ex.dob)}</strong>` : ''}${ex.cccd ? ` · CCCD ${NP.icon('lock', 'ico-xs')}: <strong class="code-mono">${NP.esc(ex.cccd)}</strong>` : ''}${ex.parent_phone ? ` · SĐT PH: <strong>${NP.esc(ex.parent_phone)}</strong>` : ''}</div>
              ${gradSubs.length ? `<div style="margin-top:5px; font-size:11.8px;">Môn thi TN tự chọn: <strong>${NP.esc(gradSubs.join(', '))}</strong></div>` : ''}
            </div>
          </div>

          <div style="display:flex; gap:6px; flex-wrap:wrap; margin:10px 0 12px;">
            ${r.can_edit ? `<button type="button" class="btn btn-primary btn-sm" id="btn-p360-edit-stu">${NP.icon('edit', 'ico-sm')} Sửa thông tin &amp; CCCD</button>` : ''}
            ${r.can_transfer ? `<button type="button" class="btn btn-soft btn-sm" id="btn-p360-transfer">${NP.icon('shuffle', 'ico-sm')} Chuyển lớp</button>` : ''}
            <button type="button" class="btn btn-outline btn-sm" id="btn-p360-pdf">${NP.icon('printer', 'ico-sm')} In PDF Hồ sơ</button>
          </div>

          <div class="form-grid-2">
            <div class="card"><div class="card-header"><strong>Điểm các môn vnEdu (${grades.length})</strong></div>
              <div class="card-body" style="padding:8px; max-height:220px; overflow-y:auto;">
                ${!grades.length ? `<div style="font-size:12.2px; color:var(--text-muted); padding:10px;">Chưa có bảng điểm môn nào.</div>` : `
                  <table class="data-table"><thead><tr><th>Môn</th><th>HK</th><th>ĐTB</th><th>TT22</th></tr></thead><tbody>
                    ${grades.map((g) => `<tr><td><strong>${NP.esc(g.subject_name)}</strong></td><td>${NP.esc(g.semester)}</td><td><strong>${g.grade_mode === 'comment' ? NP.esc(g.avg_text || 'Đ') : (g.avg_score ?? '—')}</strong></td><td><span class="badge badge-teal" style="font-size:10px;">${NP.esc(g.tt22_level || '')}</span></td></tr>`).join('')}
                  </tbody></table>`}
              </div>
            </div>
            <div class="card"><div class="card-header"><strong>Rèn luyện &amp; Thi đua gần nhất (${logs.length})</strong></div>
              <div class="card-body" style="padding:8px; max-height:220px; overflow-y:auto;">
                ${!logs.length ? `<div style="font-size:12.2px; color:var(--text-muted); padding:10px;">Chưa có ghi nhận cộng/trừ nào.</div>` : logs.map((l) => `
                  <div style="padding:6px 8px; border-radius:8px; background:var(--bg-main); margin-bottom:5px; font-size:12px;">
                    <div style="display:flex; justify-content:space-between;"><strong>${NP.esc(l.week_label || l.log_date || '')}</strong><span class="badge ${Number(l.points) >= 0 ? 'badge-success' : 'badge-danger'}" style="font-size:10px;">${Number(l.points) > 0 ? '+' : ''}${l.points}</span></div>
                    <div style="color:var(--text-sub); margin-top:2px;">${NP.esc(l.description || '')}</div>
                  </div>`).join('')}
              </div>
            </div>
          </div>`,
        footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
      });

      const bEd = document.getElementById('btn-p360-edit-stu');
      if (bEd) bEd.onclick = () => NP.SpotlightV75?.openInlineEditStudentModal?.(p, () => { openStudent360Modal(p.vnedu_code, p, onChanged); if (onChanged) onChanged(); });
      const bTr = document.getElementById('btn-p360-transfer');
      if (bTr) bTr.onclick = async () => {
        const nextCls = prompt(`Nhập mã lớp mới cần chuyển cho em ${p.full_name} (hiện tại: ${p.class_code}):`, p.class_code || '12B2');
        if (!nextCls || nextCls.trim().toUpperCase() === p.class_code) return;
        try {
          const tr = await NP.rpc('rpc_admin_transfer_student_class', { p_token: NP.state.session.token, p_vnedu_code: p.vnedu_code, p_new_class_code: nextCls.trim().toUpperCase() });
          NP.toast(tr.message || 'Đã chuyển lớp thành công!', 'success');
          openStudent360Modal(p.vnedu_code, Object.assign({}, p, { class_code: tr.new_class_code }), onChanged);
          if (onChanged) onChanged();
        } catch (err) { NP.toast(err.message, 'error'); }
      };
      document.getElementById('btn-p360-pdf').onclick = () => {
        exportPdfA4({
          filename: `HoSo360_${p.class_code}_${p.vnedu_code}`,
          title: 'HỒ SƠ HỌC TẬP & RÈN LUYỆN HỌC SINH',
          subtitle: `${p.full_name} · Lớp ${p.class_code} · Mã vnEdu: ${p.vnedu_code}`,
          bodyHtml: `<p><strong>Họ và tên:</strong> ${NP.esc(p.full_name)} | <strong>Lớp:</strong> ${NP.esc(p.class_code)} | <strong>SBD:</strong> ${NP.esc(p.exam_sbd || '—')} | <strong>Ngày sinh:</strong> ${NP.esc(ex.dob || '—')}</p>
            <h3>1. Kết quả các môn học</h3><table><thead><tr><th>Môn học</th><th>Học kì</th><th>ĐTB / Nhận xét</th><th>Xếp loại TT22</th></tr></thead><tbody>
              ${grades.length ? grades.map((g) => `<tr><td>${NP.esc(g.subject_name)}</td><td style="text-align:center;">${NP.esc(g.semester)}</td><td style="text-align:center;"><b>${g.grade_mode === 'comment' ? NP.esc(g.avg_text || 'Đ') : (g.avg_score ?? '—')}</b></td><td style="text-align:center;">${NP.esc(g.tt22_level || '')}</td></tr>`).join('') : '<tr><td colspan="4" style="text-align:center;">Chưa có bảng điểm</td></tr>'}
            </tbody></table>
            <h3>2. Nhật ký Rèn luyện &amp; Thi đua</h3><table><thead><tr><th>Tuần / Ngày</th><th>Nội dung</th><th>Điểm</th></tr></thead><tbody>
              ${logs.length ? logs.map((l) => `<tr><td>${NP.esc(l.week_label || l.log_date || '')}</td><td>${NP.esc(l.description || '')}</td><td style="text-align:center;"><b>${l.points}</b></td></tr>`).join('') : '<tr><td colspan="3" style="text-align:center;">Chưa có ghi nhận cộng/trừ</td></tr>'}
            </tbody></table>`
        });
      };
    } catch (err) {
      NP.openModal({ title: 'Không mở được Hồ sơ 360°', icon: 'alert', size: 'sm', bodyHtml: `<div class="info-banner danger">${NP.esc(err.message)}</div>` });
    }
  }

  async function openTeacher360Modal(teacherId, basicObj = null, onChanged = null) {
    NP.openModal({
      title: `Hồ sơ Giáo viên 360°${basicObj?.full_name ? ` · ${basicObj.full_name}` : ''}`,
      icon: 'user', size: 'lg',
      bodyHtml: `<div style="text-align:center; padding:28px;"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Hồ sơ Công tác Giáo viên 360°...</p></div>`
    });
    try {
      const r = await NP.rpc('rpc_get_person_profile_360', { p_token: NP.state.session.token, p_person_type: 'teacher', p_identifier: String(teacherId || '') }, 12000);
      const p = r.profile || {}, ex = p.extra_fields || {}, assigns = r.assignments || [];

      NP.openModal({
        title: `Hồ sơ Giáo viên 360° · ${p.full_name || ''}`, icon: 'user', size: 'lg',
        bodyHtml: `
          <div class="v80-p360-hero">
            <div class="v71-id-ava">${NP.initials(p.full_name || 'GV')}</div>
            <div style="flex:1; min-width:180px;">
              <div style="font-size:16.5px; font-weight:900;">${NP.esc(p.full_name || '')} ${p.homeroom_class_code ? `<span class="badge badge-warm">GVCN ${NP.esc(p.homeroom_class_code)}</span>` : ''}</div>
              <div style="font-size:12.5px; opacity:0.92; margin-top:3px;">Môn giảng dạy: <strong>${NP.esc(p.subject_specialty || '—')}</strong>${ex.position_title ? ` · Chức vụ: <strong>${NP.esc(ex.position_title)}</strong>` : ''}</div>
              <div style="font-size:12px; opacity:0.88; margin-top:3px;">${p.phone ? `ĐT/Zalo: <strong>${NP.esc(p.phone)}</strong>` : ''}${ex.dob ? ` · Ngày sinh: <strong>${NP.esc(ex.dob)}</strong>` : ''}${ex.cccd ? ` · CCCD ${NP.icon('lock', 'ico-xs')}: <strong class="code-mono">${NP.esc(ex.cccd)}</strong>` : ''}</div>
            </div>
          </div>

          <div style="display:flex; gap:6px; flex-wrap:wrap; margin:10px 0 12px;">
            ${r.is_admin ? `<button type="button" class="btn btn-primary btn-sm" id="btn-p360-edit-gv">${NP.icon('edit', 'ico-sm')} Sửa thông tin &amp; CCCD</button>` : ''}
            <button type="button" class="btn btn-soft btn-sm" id="btn-p360-view-tt">${NP.icon('calendar', 'ico-sm')} Xem Thời khóa biểu GV này</button>
          </div>

          <div class="card">
            <div class="card-header"><strong>Phân công Giảng dạy (${assigns.length} lớp/môn)</strong></div>
            <div class="card-body" style="padding:8px;">
              ${!assigns.length ? `<div style="font-size:12.5px; color:var(--text-muted); padding:10px;">Chưa có phân công chuyên môn gắn với giáo viên này.</div>` : `
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                  ${assigns.map((a) => `<span class="badge ${a.is_homeroom ? 'badge-warm' : 'badge-teal'}" style="font-size:11.8px; padding:4px 9px;">${NP.esc(a.class_code)} · ${NP.esc(a.subject_name)}${a.is_homeroom ? ' (GVCN)' : ''}</span>`).join('')}
                </div>`}
            </div>
          </div>`,
        footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
      });

      const bEd = document.getElementById('btn-p360-edit-gv');
      if (bEd) bEd.onclick = () => NP.SpotlightV75?.openInlineEditTeacherModal?.(p, () => { openTeacher360Modal(p.id, p, onChanged); if (onChanged) onChanged(); });
      document.getElementById('btn-p360-view-tt').onclick = () => {
        NP.closeModal();
        if (NP.TimetableSub?.state) { NP.TimetableSub.state.selectedTeacher = p.full_name; NP.TimetableSub.state.hubTab = 'teachers'; }
        NP.state.teacherTab = 'school_timetable';
        NP.renderTeacherShell?.();
      };
    } catch (err) {
      NP.openModal({ title: 'Không mở được Hồ sơ GV 360°', icon: 'alert', size: 'sm', bodyHtml: `<div class="info-banner danger">${NP.esc(err.message)}</div>` });
    }
  }

  function openStudentSelfUpdateModal(onChanged = null) {
    const u = NP.state?.session?.user || {}, ex = u.extra_fields || {};
    const curGrad = Array.isArray(ex.grad_subjects) ? ex.grad_subjects : [];

    NP.openModal({
      title: 'Cập nhật Thông tin & Môn thi Tốt nghiệp của em', icon: 'edit',
      bodyHtml: `
        <div class="form-grid-2">
          <div class="form-group"><label class="form-label">Ngày tháng năm sinh</label><input id="v80-su-dob" class="form-control" value="${NP.esc(ex.dob || '')}" placeholder="VD: 26/05/2009" /></div>
          <div class="form-group"><label class="form-label">SĐT Phụ huynh liên hệ</label><input id="v80-su-ph" class="form-control" type="tel" value="${NP.esc(ex.parent_phone || '')}" placeholder="09xxxxxxxx" /></div>
        </div>
        <div class="form-group">
          <label class="form-label">Tổ hợp Môn thi Tốt nghiệp THPT tự chọn (ngoài Toán &amp; Ngữ văn — chọn 2 môn)</label>
          <div id="v80-su-grad-ms"></div>
        </div>
        <div class="info-banner teal" style="font-size:12px;">Nếu em có thay đổi chuyển lớp chính khóa, hãy báo GVCN hoặc Admin trường cập nhật trực tiếp trong Hồ sơ 360° để giữ nguyên toàn bộ bảng điểm cũ nhé!</div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button type="button" class="btn btn-primary btn-sm" id="btn-v80-su-save">${NP.icon('save', 'ico-sm')} Lưu cập nhật</button>`
    });

    const ms = mountMultiSelect(document.getElementById('v80-su-grad-ms'), { items: GRAD_ELECTIVE_SUBJECTS, selected: curGrad, placeholder: 'Chọn 2 môn thi tốt nghiệp tự chọn...' });

    document.getElementById('btn-v80-su-save').onclick = async () => {
      try {
        const res = await NP.rpc('rpc_student_update_own_profile', {
          p_token: NP.state.session.token,
          p_payload: { dob: document.getElementById('v80-su-dob').value.trim(), parent_phone: document.getElementById('v80-su-ph').value.trim(), grad_subjects: ms.getValues() }
        });
        u.extra_fields = Object.assign({}, ex, res.extra_fields || {});
        NP.setSession?.(NP.state.session);
        NP.closeModal(); NP.toast(res.message || 'Đã cập nhật thông tin cá nhân!', 'success');
        if (onChanged) onChanged();
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  NP.UniversalExporter = { version: 'V8.0', exportPdfA4, exportWordDoc, exportExcel, copyZalo, shareNative };
  NP.SmartPicker = { version: 'V8.0', SUBJECT_LIST_14, GRAD_ELECTIVE_SUBJECTS, canonicalSubject, viRelevanceScore, rankVietnameseItems, attachAutocomplete, mountMultiSelect };
  NP.Profile360 = { version: 'V8.0', openStudent360Modal, openTeacher360Modal, openStudentSelfUpdateModal };
})();
