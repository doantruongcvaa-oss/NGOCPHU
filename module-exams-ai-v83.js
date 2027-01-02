// =====================================================================
// NGỌC PHÚ PHYSICS — V8.3 Pro: module-exams-ai-v83.js
// 1. Bỏ hẳn khung dư thừa "Cách 2: Dán Bảng đáp án nhanh" trong Soạn đề Kiểm tra
// 2. Nâng cấp Cách 1 thành Bộ đọc Đề Đa Tầng Mọi Định Dạng (Word · PDF · Excel · Ảnh · AI)
// 3. AI Tự tạo Đáp án & Lời giải chi tiết cho đề chưa có đáp án + AI Soạn Đề 4 Phần 2D
// 4. Nút tải Đề + Đáp án + Lời giải (PDF A4 / Word .doc) cho cả Giáo viên & Học sinh sau khi nộp!
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const THINK_KEY = 'np_ai_thinking_level';
  function getThinkLv() { try { const v = localStorage.getItem(THINK_KEY); if (v === 'low' || v === 'medium' || v === 'high') return v; } catch (e) {} return 'medium'; }
  function setThinkLv(v) { try { localStorage.setItem(THINK_KEY, v); } catch (e) {} }
  function buildThinkingBarHtml(groupId) {
    const cur = getThinkLv();
    return `<div class="v85-think-bar" data-think-grp="${groupId}">
      <span class="v85-think-lbl">${NP.icon('sparkles', 'ico-xs')} Mức suy luận AI:</span>
      <div class="v85-think-pills">
        <button type="button" class="v85-tpill ${cur === 'low' ? 'active' : ''}" data-tlv="low" title="Nhanh 2–5s · Đọc bảng &amp; trích xuất">Thấp</button>
        <button type="button" class="v85-tpill ${cur === 'medium' ? 'active' : ''}" data-tlv="medium" title="Cân bằng 5–12s · Tạo đề &amp; chấm bài chuẩn">Trung bình</button>
        <button type="button" class="v85-tpill ${cur === 'high' ? 'active' : ''}" data-tlv="high" title="Suy nghĩ sâu tối đa · Tự chia lô giải câu khó">Cao</button>
      </div>
    </div>`;
  }

  const EX83 = { lastExtractedQuestions: [], lastExtractedTitle: '' };
  function fmtVn(n) { return (n === null || n === undefined || isNaN(Number(n))) ? '—' : String(Math.round(Number(n) * 100) / 100).replace('.', ','); }

  async function extractAnyExamFile(file) {
    const nm = (file.name || '').toLowerCase();
    const isImg = (file.type && file.type.startsWith('image/')) || /\.(jpg|jpeg|png|webp|bmp)$/i.test(nm);
    if (isImg) {
      const dataUrl = await new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => {
          const im = new Image();
          im.onload = () => {
            const sc = Math.min(1, 1600 / Math.max(im.width, im.height));
            const c = document.createElement('canvas'); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc);
            const ctx = c.getContext('2d'); ctx.fillStyle = '#FFF'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(im, 0, 0, c.width, c.height);
            res(c.toDataURL('image/jpeg', 0.85));
          };
          im.onerror = rej; im.src = fr.result;
        };
        fr.onerror = rej; fr.readAsDataURL(file);
      });
      return { rawText: '', images: [dataUrl] };
    }
    if (/\.docx$/i.test(nm) && typeof window.JSZip !== 'undefined') {
      const z = await window.JSZip.loadAsync(await file.arrayBuffer());
      const docXml = await z.file('word/document.xml')?.async('string');
      const txt = String(docXml || '').replace(/<\/w:p>/g, '\n').replace(/<\/w:tc>/g, ' | ').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim();
      return { rawText: txt, images: [] };
    }
    if (/\.(xlsx|xls|csv)$/i.test(nm) && typeof window.XLSX !== 'undefined') {
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const lines = [];
      wb.SheetNames.forEach((sn) => {
        const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false, defval: '' });
        rows.forEach((r) => { const s = (r || []).filter(Boolean).join(' | '); if (s) lines.push(s); });
      });
      return { rawText: lines.join('\n'), images: [] };
    }
    if (/\.pdf$/i.test(nm)) {
      try {
        if (typeof window.pdfjsLib === 'undefined') {
          await new Promise((res, rej) => {
            const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
            s.onload = res; s.onerror = rej; document.head.appendChild(s);
          });
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        }
        const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
        const txtParts = [], imgs = [];
        for (let pi = 1; pi <= Math.min(6, pdf.numPages); pi++) {
          const page = await pdf.getPage(pi);
          const tc = await page.getTextContent();
          const pTxt = (tc.items || []).map((x) => x.str).join(' ').trim();
          if (pTxt) txtParts.push(`[Trang ${pi}]\n${pTxt}`);
          if (pi <= 4 && pTxt.length < 180) {
            const vp = page.getViewport({ scale: 1.45 });
            const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
            await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
            imgs.push(c.toDataURL('image/jpeg', 0.84));
          }
        }
        return { rawText: txtParts.join('\n\n'), images: imgs };
      } catch (e) {}
    }
    return { rawText: await file.text().catch(() => ''), images: [] };
  }

  function mapAiQuestionsToExamPayload(aiQuestions) {
    return (aiQuestions || []).map((q, idx) => {
      const qt = String(q.q_type || q.type || 'mcq').toLowerCase();
      const sec = q.section || q.part || (qt === 'mcq' ? 'I' : (qt === 'true_false' ? 'II' : (qt === 'short_answer' ? 'III' : 'IV')));
      let opts = q.options || [];
      if (qt === 'mcq' && opts && !Array.isArray(opts)) opts = Object.entries(opts).map(([id, text]) => ({ id: id.toUpperCase(), text: String(text || '') }));
      if (qt === 'true_false' && !Array.isArray(opts)) opts = Object.entries(q.statements || opts || {}).map(([id, text]) => ({ id: id.toLowerCase(), text: String(text || '') }));
      const correctObj = qt === 'true_false' ? (q.tf || {}) : (qt === 'short_answer' ? { accepted: [String(q.correct || '')] } : { correct: String(q.correct || '').toUpperCase() });
      const contentHtml = String(q.content || q.prompt || '') + (q.svg_2d ? `<div style="margin:8px 0; text-align:center;">${String(q.svg_2d).replace(/<script[\s\S]*?<\/script>/gi, '')}</div>` : '');
      return {
        section_order: sec === 'I' ? 1 : (sec === 'II' ? 2 : (sec === 'III' ? 3 : 4)),
        display_order: idx + 1, q_type: qt,
        points: Number(q.points) || (qt === 'mcq' ? 0.25 : (qt === 'true_false' ? 1.0 : (qt === 'short_answer' ? 0.5 : 2.0))),
        content_md: contentHtml, options: opts, correct_answer: correctObj, explanation_md: String(q.explanation || '')
      };
    });
  }

  function buildPrintableExamHtml(title, questions, includeSolutions = true) {
    return `<div style="font-size:11.5pt; line-height:1.5;">
      ${(questions || []).map((q, i) => {
        const qt = String(q.q_type || q.type || 'mcq').toLowerCase();
        const opts = Array.isArray(q.options) ? q.options : Object.entries(q.options || q.statements || {}).map(([id, text]) => ({ id, text }));
        const ansText = qt === 'true_false'
          ? Object.entries(q.tf || q.correct_answer || {}).map(([k, v]) => `${k.toUpperCase()}: ${v === true || v === 'true' ? 'Đúng' : 'Sai'}`).join(' · ')
          : (q.correct || q.correct_answer?.correct || (q.correct_answer?.accepted || []).join(' / ') || '');
        const expText = q.explanation || q.explanation_md || '';
        return `<div style="margin-bottom:10px; page-break-inside:avoid;">
          <div><strong>Câu ${i + 1} (${fmtVn(q.points)}đ):</strong> ${q.content_md || NP.esc(q.content || q.prompt || '')}</div>
          ${opts.length ? `<div style="margin:4px 0 4px 16px;">${opts.map((o) => `<div><strong>${NP.esc(o.id)}.</strong> ${NP.esc(o.text)}</div>`).join('')}</div>` : ''}
          ${includeSolutions && (ansText || expText) ? `<div style="margin:4px 0 0 12px; padding:5px 8px; background:#F0FDF4; border-left:3px solid #10B981; font-size:10.5pt;">
            ${ansText ? `<div><strong>✓ Đáp án đúng:</strong> ${NP.esc(ansText)}</div>` : ''}
            ${expText ? `<div><strong>Lời giải chi tiết:</strong> ${NP.esc(expText)}</div>` : ''}
          </div>` : ''}
        </div>`;
      }).join('')}
    </div>`;
  }

  async function saveExtractedQuestionsAsExamDraft(title, subject, questions) {
    const mapped = mapAiQuestionsToExamPayload(questions);
    const now = new Date(), ends = new Date(now.getTime() + 7 * 86400000);
    return NP.rpc('rpc_teacher_save_exam', {
      p_token: NP.state.session.token,
      p_payload: {
        title: title || `Đề kiểm tra ${subject} (AI V8.3)`, subject: subject || 'Vật lí', duration_minutes: 45,
        starts_at: now.toISOString(), ends_at: ends.toISOString(),
        shuffle_questions: true, shuffle_options: true, score_policy: 'after_submit', answer_policy: 'after_submit',
        is_published: false, questions: mapped
      }
    }, 24000);
  }

  function enhanceExamCreatorDom() {
    const main = document.getElementById('teacher-main');
    if (!main || NP.state?.teacherTab !== 'exams') return;

    // 1. Bỏ hoàn toàn khung "Cách 2: Dán Bảng đáp án nhanh"
    main.querySelectorAll('.card').forEach((card) => {
      const txt = (card.querySelector('.card-header, h3, strong')?.textContent || '').trim();
      if (/Cách\s*2\s*:\s*Dán\s*Bảng\s*đáp\s*án/i.test(txt)) { card.style.display = 'none'; card.dataset.v83Removed = '1'; }
    });

    const way1Card = [...main.querySelectorAll('.card')].find((c) => /Cách\s*1\s*:/i.test(c.textContent || ''));
    if (!way1Card || document.getElementById('v83-exam-ai-studio')) return;

    const u = NP.state?.session?.user || {};
    const mySubj = String(u.subject_specialty || 'Vật lí').split(/[,;]+/)[0].trim() || 'Vật lí';

    const studio = document.createElement('div');
    studio.id = 'v83-exam-ai-studio';
    studio.className = 'card v76-inline-form-card';
    studio.style.marginTop = '12px';
    studio.innerHTML = `
      <div class="card-header" style="gap:8px; flex-wrap:wrap;">
        <strong class="v832-in">${NP.icon('sparkles', 'ico-xs')} Đọc Đề Đa Tầng Mọi Định Dạng (Word · PDF · Excel · Ảnh Scan) &amp; AI Tự Tạo Đáp Án + Lời Giải</strong>
        ${buildThinkingBarHtml('exam_studio')}
      </div>
      <div class="card-body">
        <div class="v65-dz v71-dz-compact" id="v83-ex-dz" tabindex="0" role="button" style="margin-bottom:10px;">
          <input id="v83-ex-inp" type="file" accept=".docx,.doc,.pdf,.xls,.xlsx,.csv,.txt,image/*" style="display:none;" />
          <div class="v65-dz-title">${NP.icon('upload', 'ico-sm')} Kéo thả hoặc chọn MỌI TỆP ĐỀ THI (Word, PDF, Excel, Ảnh chụp, mọi kiểu trình bày)</div>
          <div class="v65-dz-sub">Đọc đa tầng trích xuất đủ 4 phần (Nhiều lựa chọn · Đúng/Sai · Trả lời ngắn · Tự luận) &amp; tự giải đáp án khi đề chưa có đáp án!</div>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
          <label style="display:inline-flex; align-items:center; gap:6px; font-size:12.5px; cursor:pointer; font-weight:700;">
            <input type="checkbox" id="v83-ex-autosolve" checked /> ${NP.icon('sparkles', 'ico-xs')} Nếu đề chưa có đáp án: <strong>AI tự giải đáp án &amp; viết hướng dẫn giải chi tiết</strong>
          </label>
          <button type="button" class="btn btn-soft btn-sm" id="btn-v83-open-aigen">${NP.icon('sparkles', 'ico-xs')} AI Soạn Đề mới 4 Phần + Hình 2D SVG</button>
        </div>
        <div id="v83-ex-aigen-box" style="display:none; padding:10px 12px; border-radius:12px; background:var(--bg-main); border:1px solid var(--border-strong); margin-bottom:10px;">
          <div style="font-size:12.5px; font-weight:900; color:var(--primary-hover); margin-bottom:6px;">AI Soạn Đề Kiểm tra chuẩn CT GDPT 2018 (Chuyên gia ${NP.esc(mySubj)}):</div>
          <textarea id="v83-ex-prompt" class="form-control" rows="2" placeholder="VD: Đề kiểm tra 15 phút Vật lí 12 Chương Khí lí tưởng, có câu thực tế và 1 đồ thị 2D SVG..."></textarea>
          <div class="v81-matrix-grid" style="margin:8px 0;">
            <div class="v81-mcard"><strong>P.I Trắc nghiệm</strong><div class="v81-mrow"><label>Câu<input id="e83-c1" type="number" value="8"/></label><label>Điểm<input id="e83-p1" type="number" step="0.25" value="0.5"/></label></div></div>
            <div class="v81-mcard"><strong>P.II Đúng/Sai</strong><div class="v81-mrow"><label>Câu<input id="e83-c2" type="number" value="2"/></label><label>Điểm<input id="e83-p2" type="number" step="0.25" value="1"/></label></div></div>
            <div class="v81-mcard"><strong>P.III Trả lời ngắn</strong><div class="v81-mrow"><label>Câu<input id="e83-c3" type="number" value="4"/></label><label>Điểm<input id="e83-p3" type="number" step="0.25" value="0.5"/></label></div></div>
            <div class="v81-mcard"><strong>P.IV Tự luận</strong><div class="v81-mrow"><label>Câu<input id="e83-c4" type="number" value="1"/></label><label>Điểm<input id="e83-p4" type="number" step="0.5" value="2"/></label></div></div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-v83-run-aigen">${NP.icon('sparkles', 'ico-xs')} AI Tạo Đề + Đáp án + Lời giải ngay</button>
        </div>
        <div id="v83-ex-status"></div>
        <div id="v83-ex-preview"></div>
      </div>`;

    way1Card.insertAdjacentElement('afterend', studio);
    const stBox = document.getElementById('v83-ex-status'), pvBox = document.getElementById('v83-ex-preview');
    studio.querySelectorAll('[data-tlv]').forEach((tb) => {
      tb.onclick = () => {
        setThinkLv(tb.dataset.tlv);
        document.querySelectorAll('[data-tlv]').forEach((x) => x.classList.toggle('active', x.dataset.tlv === tb.dataset.tlv));
        NP.toast('Đã đặt mức suy luận AI: ' + (tb.dataset.tlv === 'high' ? 'Cao (Chuyên sâu)' : (tb.dataset.tlv === 'low' ? 'Thấp (Nhanh)' : 'Trung bình (Cân bằng)')), 'info');
      };
    });

    const renderExtractedPreview = () => {
      const qs = EX83.lastExtractedQuestions || [];
      if (!qs.length) { pvBox.innerHTML = ''; return; }
      const missingAns = qs.filter((q) => !q.correct && !q.tf).length;
      pvBox.innerHTML = `
        <div class="info-banner success" style="margin-bottom:8px; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
          <div>✓ Đã trích xuất <strong>${qs.length} câu hỏi</strong>${missingAns ? ` (còn ${missingAns} câu thiếu đáp án)` : ' (Đủ 100% đáp án &amp; lời giải chi tiết!)'}</div>
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            ${missingAns ? `<button type="button" class="btn btn-soft btn-sm" id="btn-v83-solve-now">${NP.icon('sparkles', 'ico-xs')} AI Tự giải ${missingAns} câu</button>` : ''}
            <button type="button" class="btn btn-outline btn-sm" id="btn-v83-ex-pdf">${NP.icon('printer', 'ico-sm')} PDF</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-v83-ex-doc">${NP.icon('fileText', 'ico-sm')} Word</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-v83-save-draft">${NP.icon('check', 'ico-sm')} Lưu vào Kho Đề</button>
          </div>
        </div>
        <div style="max-height:240px; overflow-y:auto; display:flex; flex-direction:column; gap:6px;">
          ${qs.slice(0, 30).map((q, i) => `
            <div class="v81-q-preview" style="padding:8px 10px;">
              <div style="font-size:12.6px;"><strong>Câu ${i + 1} [${NP.esc(q.q_type || q.type || 'mcq')} · ${fmtVn(q.points)}đ]:</strong> ${NP.esc(String(q.content || q.prompt || '').slice(0, 180))}</div>
              ${(q.correct || q.tf) ? `<div style="font-size:11.6px; color:#059669; font-weight:800; margin-top:3px;">✓ Đáp án: ${q.tf ? Object.entries(q.tf).map(([k, v]) => `${k}:${v ? 'Đ' : 'S'}`).join(' · ') : NP.esc(q.correct)}</div>` : `<div style="font-size:11.4px; color:#D97706;">${NP.icon('alert', 'ico-xs')} Chưa có đáp án</div>`}
              ${q.explanation ? `<div style="font-size:11.4px; color:var(--text-sub); margin-top:2px;">Lời giải: ${NP.esc(String(q.explanation).slice(0, 180))}</div>` : ''}
            </div>`).join('')}
        </div>`;

      const bSolve = document.getElementById('btn-v83-solve-now');
      if (bSolve) bSolve.onclick = async () => {
        const tlv = getThinkLv();
        bSolve.disabled = true;
        try {
          const cfg = await NP.rpc('rpc_essay_get_ai_config', { p_token: NP.state.session.token }, 10000);
          const batchSize = tlv === 'high' ? 8 : 16;
          const totalB = Math.max(1, Math.ceil(qs.length / batchSize));
          for (let bi = 0; bi < totalB; bi++) {
            bSolve.innerHTML = `<span class="spinner-sm"></span> AI (${tlv}) giải lô ${bi + 1}/${totalB}...`;
            const startIdx = bi * batchSize;
            const subQs = qs.slice(startIdx, startIdx + batchSize).map((q, idx) => Object.assign({}, q, { index: startIdx + idx }));
            const resp = await fetch(cfg.gateway_url, {
              method: 'POST', mode: 'cors', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({ action: 'solve_exam_answers_gdpt2018', secret: cfg.gateway_secret, geminiApiKey: cfg.effective_gemini_key || '', subject: mySubj, thinkingLevel: tlv, questions: subQs })
            });
            const j = await resp.json();
            if (!j || !j.ok) throw new Error(j?.error || 'AI chưa giải được đáp án (kiểm tra đã cập nhật GAS V8.5 chưa).');
            (j.solutions || []).forEach((s, si) => {
              const target = qs[s.index != null ? Number(s.index) : (startIdx + si)];
              if (!target) return;
              if (s.correct) target.correct = s.correct;
              if (s.tf) target.tf = s.tf;
              if (s.explanation) target.explanation = s.explanation;
            });
          }
          NP.toast('AI đã giải xong đáp án & lời giải chi tiết!', 'success');
          renderExtractedPreview();
        } catch (err) { NP.toast(err.message, 'error'); bSolve.disabled = false; bSolve.innerHTML = `${NP.icon('sparkles', 'ico-xs')} AI Tự giải đáp án`; }
      };

      document.getElementById('btn-v83-ex-pdf').onclick = () => NP.UniversalExporter?.exportPdfA4({
        filename: 'DeKiemTra_Va_LoiGiai', title: EX83.lastExtractedTitle || `ĐỀ KIỂM TRA MÔN ${mySubj.toUpperCase()}`,
        subtitle: 'Kèm Đáp án & Hướng dẫn giải chi tiết (NGỌC PHÚ PHYSICS V8.3)', bodyHtml: buildPrintableExamHtml(EX83.lastExtractedTitle, qs, true)
      });
      document.getElementById('btn-v83-ex-doc').onclick = () => NP.UniversalExporter?.exportWordDoc({
        filename: 'DeKiemTra_Va_LoiGiai', title: EX83.lastExtractedTitle || `ĐỀ KIỂM TRA MÔN ${mySubj.toUpperCase()}`,
        subtitle: 'Kèm Đáp án & Hướng dẫn giải chi tiết', bodyHtml: buildPrintableExamHtml(EX83.lastExtractedTitle, qs, true)
      });
      document.getElementById('btn-v83-save-draft').onclick = async () => {
        const b = document.getElementById('btn-v83-save-draft');
        b.disabled = true; b.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
        try {
          await saveExtractedQuestionsAsExamDraft(EX83.lastExtractedTitle, mySubj, qs);
          EX83.lastExtractedQuestions = [];
          NP.toast('Đã lưu đề thi (đủ đáp án & lời giải) vào Kho Kiểm tra trực tuyến!', 'success');
          NP.state.teacherTab = 'exams'; NP.renderTeacherShell?.();
        } catch (err) { NP.toast(err.message, 'error'); b.disabled = false; b.textContent = 'Lưu vào Kho Đề'; }
      };
    };

    const runMultiTierUpload = async (f) => {
      if (!f) return;
      stBox.innerHTML = `<div class="info-banner teal"><span class="spinner-sm"></span> Đang đọc <strong>${NP.esc(f.name)}</strong> qua động cơ đa tầng + AI V8.3...</div>`;
      try {
        const [ext, cfg] = await Promise.all([
          extractAnyExamFile(f),
          NP.rpc('rpc_essay_get_ai_config', { p_token: NP.state.session.token }, 10000)
        ]);
        if (!cfg || !cfg.gateway_url) throw new Error('Chưa kết nối Cổng Apps Script V8.3 (cấu hình tại Tài khoản & Drive).');
        const autoSolve = !!document.getElementById('v83-ex-autosolve')?.checked;
        const resp = await fetch(cfg.gateway_url, {
          method: 'POST', mode: 'cors', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'extract_exam_multiformat', secret: cfg.gateway_secret, geminiApiKey: cfg.effective_gemini_key || '',
            subject: mySubj, autoSolve, thinkingLevel: getThinkLv(), rawText: ext.rawText || '', images: ext.images || []
          })
        });
        const j = await resp.json().catch(() => null);
        if (!j || !j.ok || !j.extracted) throw new Error(j?.error || 'AI không đọc được tài liệu (hãy cập nhật Apps Script V8.3).');
        EX83.lastExtractedTitle = j.extracted.title || f.name.replace(/\.[^.]+$/, '');
        EX83.lastExtractedQuestions = j.extracted.questions || [];
        stBox.innerHTML = '';
        NP.toast(`Trích xuất thành công ${EX83.lastExtractedQuestions.length} câu hỏi từ "${f.name}"!`, 'success');
        renderExtractedPreview();
      } catch (err) { stBox.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`; }
    };

    const dz = document.getElementById('v83-ex-dz'), inp = document.getElementById('v83-ex-inp');
    dz.onclick = () => inp.click();
    inp.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) runMultiTierUpload(f); };
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); }));
    dz.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) runMultiTierUpload(f); });

    document.getElementById('btn-v83-open-aigen').onclick = () => {
      const box = document.getElementById('v83-ex-aigen-box');
      if (box) box.style.display = box.style.display === 'none' ? 'block' : 'none';
    };
    document.getElementById('btn-v83-run-aigen').onclick = async () => {
      const pr = document.getElementById('v83-ex-prompt').value.trim();
      if (!pr) return NP.toast('Nhập chủ đề / yêu cầu để AI soạn đề.', 'warn');
      stBox.innerHTML = `<div class="info-banner teal"><span class="spinner-sm"></span> AI chuyên gia ${NP.esc(mySubj)} đang soạn đề 4 phần + hình 2D SVG + đáp án...</div>`;
      try {
        const cfg = await NP.rpc('rpc_essay_get_ai_config', { p_token: NP.state.session.token }, 10000);
        const resp = await fetch(cfg.gateway_url, {
          method: 'POST', mode: 'cors', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'generate_homework_gdpt2018', secret: cfg.gateway_secret, geminiApiKey: cfg.effective_gemini_key || '',
            subject: mySubj, prompt: pr, thinkingLevel: getThinkLv(),
            cntMcq: Number(document.getElementById('e83-c1').value) || 0, ptsMcq: Number(document.getElementById('e83-p1').value) || 0.5,
            cntTf: Number(document.getElementById('e83-c2').value) || 0, ptsTf: Number(document.getElementById('e83-p2').value) || 1,
            cntShort: Number(document.getElementById('e83-c3').value) || 0, ptsShort: Number(document.getElementById('e83-p3').value) || 0.5,
            cntEssay: Number(document.getElementById('e83-c4').value) || 0, ptsEssay: Number(document.getElementById('e83-p4').value) || 2,
            includeSvg2D: true, realWorld: true
          })
        });
        const j = await resp.json();
        if (!j || !j.ok || !j.generated) throw new Error(j?.error || 'AI không tạo được đề.');
        const ak = j.generated.answer_key || {};
        EX83.lastExtractedTitle = j.generated.title || `Đề kiểm tra ${mySubj}`;
        EX83.lastExtractedQuestions = (j.generated.questions || []).map((q) => {
          const k = ak[q.id] || {};
          return Object.assign({}, q, { q_type: q.type, content: q.prompt, correct: k.correct || '', tf: k.tf || null, explanation: k.explanation || '' });
        });
        stBox.innerHTML = '';
        NP.toast(`AI đã soạn xong đề ${EX83.lastExtractedQuestions.length} câu kèm đáp án & lời giải!`, 'success');
        renderExtractedPreview();
      } catch (err) { stBox.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`; }
    };
  }

  function enhanceStudentExamReviewDom() {
    const revBack = document.getElementById('btn-rev-back');
    if (!revBack || document.getElementById('v83-stu-rev-expbar')) return;
    const hdr = revBack.closest('.page-header') || revBack.parentElement;
    if (!hdr) return;

    const bar = document.createElement('div');
    bar.id = 'v83-stu-rev-expbar'; bar.className = 'v80-exp-strip'; bar.style.margin = '8px 0 12px';
    bar.innerHTML = `
      <button type="button" class="btn btn-primary btn-sm" id="btn-v83-srev-pdf">${NP.icon('printer', 'ico-sm')} Tải Đề &amp; Lời giải (PDF A4)</button>
      <button type="button" class="btn btn-soft btn-sm" id="btn-v83-srev-doc">${NP.icon('fileText', 'ico-sm')} Tải file Word (.doc)</button>`;
    hdr.insertAdjacentElement('afterend', bar);

    const captureReviewHtml = () => {
      const main = document.getElementById('student-main');
      if (!main) return '';
      const clone = main.cloneNode(true);
      clone.querySelectorAll('button, .no-print, #v83-stu-rev-expbar').forEach((el) => el.remove());
      return clone.innerHTML;
    };
    const title = (document.querySelector('#student-main .page-title')?.textContent || 'Bài kiểm tra & Hướng dẫn giải').trim();
    document.getElementById('btn-v83-srev-pdf').onclick = () => NP.UniversalExporter?.exportPdfA4({ filename: 'BaiThi_Va_LoiGiai_HS', title, subtitle: 'Đáp án & Hướng dẫn giải chi tiết', bodyHtml: captureReviewHtml() });
    document.getElementById('btn-v83-srev-doc').onclick = () => NP.UniversalExporter?.exportWordDoc({ filename: 'BaiThi_Va_LoiGiai_HS', title, subtitle: 'Đáp án & Hướng dẫn giải chi tiết', bodyHtml: captureReviewHtml() });
  }

  let _t83 = null;
  const runHooks = () => {
    clearTimeout(_t83);
    _t83 = setTimeout(() => { try { enhanceExamCreatorDom(); enhanceStudentExamReviewDom(); } catch (e) {} }, 120);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', runHooks);
  else runHooks();
  const root = document.getElementById('app') || document.body;
  if (root) {
    new MutationObserver(() => {
      if (NP.state?.teacherTab === 'exams' || document.getElementById('btn-rev-back')) runHooks();
    }).observe(root, { childList: true, subtree: true });
  }

  NP.ExamsAiV83 = { version: 'V8.5', state: EX83, enhanceExamCreatorDom, enhanceStudentExamReviewDom };
})();
