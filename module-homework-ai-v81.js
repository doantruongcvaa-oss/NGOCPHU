// =====================================================================
// NGỌC PHÚ PHYSICS — V8.1 Pro: module-homework-ai-v81.js
// SIÊU PHÂN HỆ BÀI TẬP THẾ HỆ MỚI:
// 1. Trình Soạn thảo Rich Formula Editor rộng rãi (B/I/U, màu, cỡ chữ,
//    bảng công thức, bảng ký tự Hy Lạp ω, Ω, α, Δ, λ...) + Upload đề Drive
// 2. AI Ra Đề 4 Phần (tối đa 10đ) chuẩn CT GDPT 2018 + Hình vẽ 2D SVG + Đáp án ẩn
// 3. Thanh tiến độ 4 màu (Sớm/Đúng/Trễ/Chưa) + Quy tắc Cộng/Trừ TX 2 tầng (GV & Admin)
// 4. AI Chấm bài Đa môn chuyên sâu + Vẽ Bút Đỏ trực tiếp trên ảnh/PDF + Chấm hàng loạt
// 5. Báo cáo STT vnEdu + Ghi chú Tâm lý Trường học Hạnh phúc + Xuất PDF/Word/Excel/Zalo/Meta
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const THINK_KEY = 'np_ai_thinking_level';
  function getThinkLv() { try { const v = localStorage.getItem(THINK_KEY); if (v === 'low' || v === 'medium' || v === 'high') return v; } catch (e) {} return 'medium'; }
  function setThinkLv(v) { try { localStorage.setItem(THINK_KEY, v); } catch (e) {} }
  function buildThinkingBarHtml() {
    const cur = getThinkLv();
    return `<div class="v85-think-bar">
      <span class="v85-think-lbl">${NP.icon('sparkles', 'ico-xs')} Mức suy luận AI:</span>
      <div class="v85-think-pills">
        <button type="button" class="v85-tpill ${cur === 'low' ? 'active' : ''}" data-tlv="low" title="Nhanh 2–5s">Thấp</button>
        <button type="button" class="v85-tpill ${cur === 'medium' ? 'active' : ''}" data-tlv="medium" title="Cân bằng 5–12s">Trung bình</button>
        <button type="button" class="v85-tpill ${cur === 'high' ? 'active' : ''}" data-tlv="high" title="Suy nghĩ sâu tối đa">Cao</button>
      </div>
    </div>`;
  }
  function bindThinkingPills(root) {
    (root || document).querySelectorAll('[data-tlv]').forEach((tb) => {
      tb.onclick = () => {
        setThinkLv(tb.dataset.tlv);
        document.querySelectorAll('[data-tlv]').forEach((x) => x.classList.toggle('active', x.dataset.tlv === tb.dataset.tlv));
        NP.toast('Đã đặt mức suy luận AI: ' + (tb.dataset.tlv === 'high' ? 'Cao (Chuyên sâu)' : (tb.dataset.tlv === 'low' ? 'Thấp (Nhanh)' : 'Trung bình (Cân bằng)')), 'info');
      };
    });
  }

  const H81 = {
    subTab: 'grade',          // 'grade' | 'assign' | 'ai_gen' | 'policy'
    activeTaskId: null,
    filterCls: '',
    filterTiming: 'all',      // 'all' | 'early' | 'on_time' | 'late' | 'missing'
    // Composer state
    draftTitle: '',
    draftDueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    draftDueTime: '21:00',
    draftSubjects: [],
    draftClasses: [],
    draftRichHtml: '',
    draftAttachment: null,    // { driveId, fileName, mimeType, vaultOwnerId }
    draftQuestions: [],       // [{ id, part, type, points, prompt, svg_2d, options, statements, unit_hint }]
    draftAnswerKey: {},       // { [qid]: { correct, tf, explanation } }
    // AI generator state
    aiPrompt: '',
    aiMcqCnt: 6, aiMcqPts: 0.5,
    aiTfCnt: 2,  aiTfPts: 1.0,
    aiShCnt: 4,  aiShPts: 0.5,
    aiEsCnt: 1,  aiEsPts: 3.0,
    aiSvg2d: true,
    aiRealWorld: true,
    // Batch grading stop flag
    batchAbort: false
  };

  const GREEK_SCIENCE_CHARS = [
    'α', 'β', 'γ', 'Δ', 'δ', 'ε', 'θ', 'λ', 'μ', 'π', 'ρ', 'σ', 'φ', 'ω', 'Ω',
    '∞', '±', '×', '÷', '≤', '≥', '≠', '≈', '→', '⇌', '°C', '²', '³', '⁻¹', '√'
  ];

  const FORMULA_SNIPPETS = [
    { lbl: 'Phân số', html: '<span class="v81-frac"><sup>a</sup>/<sub>b</sub></span>&nbsp;' },
    { lbl: 'Căn √', html: '√(<span>x</span>)&nbsp;' },
    { lbl: 'Mũ x²', html: 'x<sup>2</sup>&nbsp;' },
    { lbl: 'Chỉ số x₁', html: 'x<sub>1</sub>&nbsp;' },
    { lbl: 'Vectơ F⃗', html: '<span style="text-decoration:overline;">F</span>&nbsp;' },
    { lbl: 'Độ biến thiên Δ', html: 'Δt = t<sub>2</sub> − t<sub>1</sub>&nbsp;' },
    { lbl: 'Tích phân ∫', html: '∫<sub>a</sub><sup>b</sup> f(x)dx&nbsp;' },
    { lbl: 'Phản ứng ⇌', html: '&nbsp;⇌&nbsp;' }
  ];

  const HAPPY_PSYCH_PRESETS = [
    { icon: 'award', tag: 'Tuyên dương xuất sắc', txt: 'Thầy/Cô rất tự hào về bài làm xuất sắc và tinh thần tự giác của em! Tư duy trình bày rõ ràng, khoa học — tiếp tục phát huy và hỗ trợ bạn cùng bàn nhé!' },
    { icon: 'star', tag: 'Khen nộp sớm', txt: 'Khen ngợi tinh thần chủ động nộp bài rất sớm của em! Em đã rèn được thói quen học tập kỷ luật; hãy xem nhanh 1–2 ghi chú mực đỏ để hoàn hảo hơn nữa.' },
    { icon: 'heart', tag: 'Động viên nộp trễ', txt: 'Thầy/Cô ghi nhận em đã nỗ lực hoàn thành bài dù có chút trễ hạn. Lần tới em hãy chia nhỏ 15 phút mỗi tối để nộp sớm và tích lũy điểm cộng Thường xuyên nhé!' },
    { icon: 'users', tag: 'Mời trao đổi gỡ khó', txt: 'Bài này có vài phần hơi thử thách — không sao cả, quan trọng là em dám bắt đầu! Hãy nhắn thầy/cô hoặc trao đổi 5 phút giờ ra chơi để cùng gỡ vướng phần kiến thức này nhé.' }
  ];

  function fmtVn(n) { return (n === null || n === undefined || isNaN(Number(n))) ? '—' : String(Math.round(Number(n) * 100) / 100).replace('.', ','); }
  function fmtDateVn(iso) { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || ''); }
  function fmtDateTimeVn(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    } catch (e) { return String(iso); }
  }
  function timingLabel(st) {
    if (st === 'early') return { txt: 'Nộp sớm', badge: 'badge-success', color: '#10B981' };
    if (st === 'late') return { txt: 'Nộp trễ', badge: 'badge-warm', color: '#EA580C' };
    if (st === 'missing') return { txt: 'Chưa nộp', badge: 'badge-danger', color: '#EF4444' };
    return { txt: 'Đúng hạn', badge: 'badge-teal', color: '#0284C7' };
  }

  function sanitizeSvg2d(svgRaw) {
    const s = String(svgRaw || '').trim();
    if (!s || !s.toLowerCase().includes('<svg')) return '';
    return s.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/on\w+\s*=\s*["'][^"']*["']/gi, '');
  }

  function computeTxSuggestion(row, policy) {
    const pol = policy || {};
    const sub = row.submission;
    if (!sub) {
      const mp = Number(pol.missing_penalty_points || 0);
      return mp > 0 ? { val: -mp, label: `-${fmtVn(mp)}đ (Chưa nộp)` } : { val: 0, label: 'Chưa nộp (Nhắc nhở)' };
    }
    if (sub.tx_adjustment != null && Number(sub.tx_adjustment) !== 0) {
      const v = Number(sub.tx_adjustment);
      return { val: v, label: `${v > 0 ? '+' : ''}${fmtVn(v)}đ TX` };
    }
    const st = sub.timing_status || 'on_time';
    if (st === 'early') {
      const eb = Number(pol.early_bonus_points || 1);
      if (pol.early_mode === 'immediate') return { val: eb, label: `+${fmtVn(eb)}đ (Nộp sớm)` };
      const need = Math.max(1, Number(pol.early_streak_needed || 3));
      const cur = Number(row.early_total || 1);
      if (cur >= need && cur % need === 0) return { val: eb, label: `+${fmtVn(eb)}đ (Đạt mốc ${cur} lần sớm!)` };
      return { val: 0, label: `Tích lũy sớm ${cur}/${need}` };
    }
    if (st === 'late') {
      const lp = Number(pol.late_penalty_points || 1);
      if (pol.late_mode === 'immediate') return { val: -lp, label: `-${fmtVn(lp)}đ (Nộp trễ)` };
      const need = Math.max(1, Number(pol.late_streak_needed || 2));
      const cur = Number(row.late_total || 1);
      if (cur >= need && cur % need === 0) return { val: -lp, label: `-${fmtVn(lp)}đ (Chạm mốc ${cur} lần trễ)` };
      return { val: 0, label: `Cảnh báo trễ ${cur}/${need}` };
    }
    return { val: 0, label: 'Đúng hạn' };
  }

  function buildAutoPsychNote(row, pctVal) {
    const sub = row.submission;
    if (sub?.psych_note) return sub.psych_note;
    if (!sub) return `Em ${row.full_name} chưa kịp nộp bài — thầy/cô rất sẵn lòng hỗ trợ nếu em gặp khó khăn, hãy hoàn thành bổ sung nhé!`;
    const st = sub.timing_status || 'on_time';
    const pct = pctVal != null ? Number(pctVal) : (sub.score != null ? Number(sub.score) * 10 : null);
    if (st === 'early' && (pct === null || pct >= 85)) return 'Xuất sắc! Tinh thần tự giác nộp sớm và kết quả rất cao, đáng tuyên dương trước lớp!';
    if (st === 'early') return 'Khen ngợi em nộp bài rất sớm! Giữ vững thói quen học tập chủ động này nhé.';
    if (st === 'late') return 'Ghi nhận nỗ lực hoàn thành bài của em dù có trễ hạn. Lần sau cố gắng nộp sớm để nhận điểm cộng TX nhé!';
    if (pct !== null && pct >= 80) return 'Làm bài rất tốt và đúng hạn! Em nắm chắc yêu cầu cần đạt của bài học.';
    if (pct !== null && pct < 50) return 'Bài này hơi thử thách — hãy xem lại các ghi chú mực đỏ và trao đổi thêm với thầy/cô để bứt phá nhé!';
    return 'Cảm ơn em đã nộp bài đúng hạn, tiếp tục phát huy ở các bài luyện tập kế tiếp!';
  }

  async function compressOrReadFile(file) {
    const isImg = (file.type && file.type.startsWith('image/')) || /\.(jpg|jpeg|png|webp|bmp)$/i.test(file.name || '');
    if (isImg) {
      return new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => {
          const im = new Image();
          im.onload = () => {
            const sc = Math.min(1, 1600 / Math.max(im.width, im.height));
            const c = document.createElement('canvas');
            c.width = Math.max(120, Math.round(im.width * sc));
            c.height = Math.max(120, Math.round(im.height * sc));
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(im, 0, 0, c.width, c.height);
            const dataUrl = c.toDataURL('image/jpeg', 0.84);
            resolve({ base64Data: dataUrl, mimeType: 'image/jpeg', fileName: (file.name || 'anh.jpg').replace(/\.[^.]+$/, '') + '.jpg', size: Math.round(dataUrl.length * 0.75) });
          };
          im.onerror = () => reject(new Error('Không đọc được ảnh.'));
          im.src = fr.result;
        };
        fr.onerror = () => reject(new Error('Lỗi đọc tệp ảnh.'));
        fr.readAsDataURL(file);
      });
    }
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve({ base64Data: fr.result, mimeType: file.type || 'application/octet-stream', fileName: file.name || 'tailieu', size: file.size || 0 });
      fr.onerror = () => reject(new Error('Lỗi đọc tệp đính kèm.'));
      fr.readAsDataURL(file);
    });
  }

  async function renderPdfDataUrlFirstPageToJpeg(pdfDataUrl) {
    try {
      if (typeof window.pdfjsLib === 'undefined') {
        await new Promise((res, rej) => {
          const s = document.createElement('script');
          s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
          s.onload = res; s.onerror = rej; document.head.appendChild(s);
        });
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }
      const b64 = String(pdfDataUrl).split('base64,')[1] || '';
      const bin = atob(b64), arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      const pdf = await window.pdfjsLib.getDocument({ data: arr }).promise;
      const page = await pdf.getPage(1);
      const vp = page.getViewport({ scale: 1.5 });
      const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      return c.toDataURL('image/jpeg', 0.86);
    } catch (e) { return ''; }
  }

  // ===================================================================
  // 1. VẼ LỚP PHỦ BÚT ĐỎ TRỰC TIẾP LÊN CANVAS ẢNH BÀI LÀM HỌC SINH
  //    (Check đỏ ✓ · Dấu X đỏ ✗ · Gạch chân đỏ + Hộp chú thích đáp án đúng!)
  // ===================================================================
  function drawRedPenCanvas(canvas, img, annotations) {
    if (!canvas || !img) return;
    const w = img.naturalWidth || img.width || 800;
    const h = img.naturalHeight || img.height || 1000;
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const list = Array.isArray(annotations) ? annotations : [];
    const baseFont = Math.max(15, Math.round(w * 0.022));
    const lw = Math.max(3, Math.round(w * 0.0045));

    list.forEach((ann) => {
      const box = Array.isArray(ann.box) && ann.box.length === 4 ? ann.box : [150, 100, 210, 850];
      const y1 = (Number(box[0]) / 1000) * h;
      const x1 = (Number(box[1]) / 1000) * w;
      const y2 = (Number(box[2]) / 1000) * h;
      const x2 = (Number(box[3]) / 1000) * w;
      const cy = (y1 + y2) / 2;
      const typ = String(ann.type || 'check').toLowerCase();

      ctx.save();
      ctx.strokeStyle = '#DC2626';
      ctx.fillStyle = '#DC2626';
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (typ === 'check') {
        const sx = Math.max(18, x1 - baseFont * 1.1);
        const sz = baseFont * 1.1;
        ctx.beginPath();
        ctx.moveTo(sx, cy);
        ctx.lineTo(sx + sz * 0.38, cy + sz * 0.42);
        ctx.lineTo(sx + sz * 1.05, cy - sz * 0.48);
        ctx.stroke();
      } else if (typ === 'cross') {
        const sx = Math.max(18, x1 - baseFont * 1.1);
        const sz = baseFont * 0.85;
        ctx.beginPath();
        ctx.moveTo(sx, cy - sz * 0.5); ctx.lineTo(sx + sz, cy + sz * 0.5);
        ctx.moveTo(sx + sz, cy - sz * 0.5); ctx.lineTo(sx, cy + sz * 0.5);
        ctx.stroke();
        // Gạch chân mảnh dưới vùng sai
        ctx.beginPath();
        ctx.moveTo(x1, y2); ctx.lineTo(x2, y2);
        ctx.stroke();
      } else {
        // underline (gạch chân đỏ nét lượn/đậm ngay dưới dòng sai!)
        ctx.beginPath();
        ctx.moveTo(x1, y2); ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Viết chú thích đáp án đúng / kiến thức chuẩn bằng MỰC ĐỎ ngay sát dòng sửa!
      const note = String(ann.red_note || ann.label || '').trim();
      if (note) {
        ctx.font = `bold ${baseFont}px "Noto Sans", Arial, sans-serif`;
        const padX = 8, padY = 5;
        const maxTw = Math.min(w * 0.72, ctx.measureText(note).width + padX * 2);
        const bx = Math.min(w - maxTw - 10, Math.max(10, x1));
        const by = Math.min(h - baseFont - 16, y2 + 4);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.strokeStyle = '#DC2626';
        ctx.lineWidth = Math.max(1.5, lw * 0.5);
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(bx, by, maxTw, baseFont + padY * 2, 6) : ctx.rect(bx, by, maxTw, baseFont + padY * 2);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#B91C1C';
        ctx.fillText(note, bx + padX, by + baseFont + 1, maxTw - padX * 2);
      }
      ctx.restore();
    });
  }

  // ===================================================================
  // 2. XEM TỆP ĐỀ ĐÍNH KÈM CỦA GIÁO VIÊN (PDF / WORD / ẢNH)
  // ===================================================================
  async function openTaskAttachmentViewer(task) {
    NP.openModal({
      title: `Đề bài đính kèm · ${task.attachment_file_name || task.title}`,
      icon: 'fileText', size: 'lg',
      bodyHtml: `<div id="v81-att-slot" style="text-align:center; padding:30px;"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang mở tệp đề bài an toàn từ Google Drive...</p></div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });
    const slot = document.getElementById('v81-att-slot');
    try {
      const tk = await NP.rpc('rpc_issue_task_attachment_view_ticket', { p_token: NP.state.session.token, p_task_id: task.id }, 12000);
      const resp = await fetch(tk.proxy_url, { method: 'GET', mode: 'cors', redirect: 'follow' });
      const j = await resp.json();
      if (!slot) return;
      if (!j || !j.ok || !j.dataUrl) throw new Error(j?.error || 'Không tải được tệp đề bài.');
      const isImg = (j.mimeType || '').startsWith('image/');
      const isPdf = (j.mimeType || '').includes('pdf');
      slot.innerHTML = `
        <div style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
          <strong style="font-size:13px;">${NP.esc(j.fileName || task.attachment_file_name)}</strong>
          <a href="${j.dataUrl}" download="${NP.esc(j.fileName || 'DeBaiTap')}" class="btn btn-primary btn-sm">${NP.icon('download', 'ico-sm')} Tải về máy</a>
        </div>
        ${isImg ? `<img src="${j.dataUrl}" style="max-width:100%; max-height:66vh; border-radius:10px; border:1px solid var(--border);" />`
          : (isPdf ? `<iframe src="${j.dataUrl}" style="width:100%; height:64vh; border:1px solid var(--border); border-radius:10px;"></iframe>`
            : `<div class="info-banner teal">Tệp định dạng <strong>${NP.esc(j.mimeType)}</strong> — bấm nút <strong>Tải về máy</strong> ở góc trên để mở bằng Word/Excel!</div>`)}`;
    } catch (err) {
      if (slot) slot.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`;
    }
  }

  // ===================================================================
  // 3. PHÒNG CHẤM BÀI BÚT ĐỎ (AI ĐA MÔN + VẼ BÚT ĐỎ TAY + TÂM LÝ HẠNH PHÚC)
  // ===================================================================
  async function openRedPenGradingModal(sub, taskObj, allowGrade = false, onSaved = null) {
    const anns = JSON.parse(JSON.stringify(Array.isArray(sub.annotations_json) ? sub.annotations_json : []));
    let penTool = 'view'; // 'view' | 'check' | 'cross' | 'underline'
    let loadedImg = null;
    let imgDataUrl = '';
    let breakdown = Array.isArray(sub.question_breakdown_json) ? sub.question_breakdown_json : [];

    NP.openModal({
      title: `${allowGrade ? 'Chấm bài & Bút đỏ' : 'Bài làm đã chấm'} · ${sub.student_name || ''} (${sub.class_code || ''})`,
      icon: 'edit', size: 'xl',
      bodyHtml: `
        <div class="v81-grade-split">
          <div class="v81-grade-left">
            ${allowGrade ? `
              <div class="v81-pen-bar">
                <button type="button" class="v81-pen-btn active" data-ptool="view">${NP.icon('eye', 'ico-xs')} Xem</button>
                <button type="button" class="v81-pen-btn" data-ptool="check">✓ Đúng đỏ</button>
                <button type="button" class="v81-pen-btn" data-ptool="cross">✗ Sai đỏ</button>
                <button type="button" class="v81-pen-btn" data-ptool="underline">— Gạch sửa</button>
                <button type="button" class="v81-pen-btn" id="btn-pen-undo">↩ Hoàn tác</button>
              </div>` : ''}
            <div class="v81-canvas-stage" id="v81-stage">
              ${sub.drive_file_id
                ? `<div style="padding:26px; text-align:center;"><div class="spinner-ring" style="margin:0 auto 8px;"></div><div style="font-size:12.5px; color:var(--text-sub);">Đang tải bài làm &amp; lớp phủ mực đỏ...</div></div>`
                : `<div style="padding:14px;"><strong>Bài làm trực tuyến của học sinh:</strong><div id="v81-text-ans-box" style="margin-top:8px; font-size:12.8px; line-height:1.5;"></div></div>`}
            </div>
          </div>

          <div class="v81-grade-right">
            ${allowGrade ? `
              <div style="margin-bottom:8px;">${buildThinkingBarHtml()}</div>
              <button type="button" class="btn btn-primary btn-block" id="btn-v81-ai-grade-one" style="margin-bottom:10px;">
                ${NP.icon('sparkles', 'ico-xs')} Chấm bài bằng AI Đa môn (${NP.esc(sub.subject_name || taskObj?.subject_name || 'Chuyên sâu')}) + Bút đỏ
              </button>` : ''}

            <div class="form-grid-3" style="margin-bottom:8px;">
              <div class="form-group" style="margin:0;"><label class="form-label">Điểm số</label><input id="g81-score" class="form-control" type="number" step="0.25" min="0" max="10" value="${sub.score != null ? sub.score : (sub.auto_score != null ? sub.auto_score : '')}" ${allowGrade ? '' : 'readonly'} /></div>
              <div class="form-group" style="margin:0;"><label class="form-label">Tỷ lệ đúng (%)</label><input id="g81-pct" class="form-control" type="number" step="1" min="0" max="100" value="${sub.pct_correct != null ? sub.pct_correct : ''}" ${allowGrade ? '' : 'readonly'} /></div>
              <div class="form-group" style="margin:0;"><label class="form-label">Cộng / Trừ TX</label><input id="g81-tx" class="form-control" type="number" step="0.5" min="-5" max="5" value="${sub.tx_adjustment != null ? sub.tx_adjustment : 0}" ${allowGrade ? '' : 'readonly'} /></div>
            </div>

            <div class="form-group" style="margin-bottom:8px;">
              <label class="form-label">Nhận xét chuyên môn (đúng/sai câu nào, công thức &amp; đơn vị)</label>
              <textarea id="g81-cmt" class="form-control" rows="2" ${allowGrade ? '' : 'readonly'}>${NP.esc(sub.teacher_comment || '')}</textarea>
            </div>

            <div class="form-group" style="margin-bottom:8px;">
              <label class="form-label">${NP.icon('heart', 'ico-xs')} Ghi chú Tâm lý Giáo dục (Trường học Hạnh phúc — gửi tài khoản HS)</label>
              ${allowGrade ? `<div style="display:flex; gap:4px; flex-wrap:wrap; margin-bottom:5px;">
                ${HAPPY_PSYCH_PRESETS.map((p, i) => `<button type="button" class="v75-spot-chip" data-psy-i="${i}" style="font-size:10.5px;">${NP.icon(p.icon || 'heart', 'ico-xs')} ${NP.esc(p.tag)}</button>`).join('')}
              </div>` : ''}
              <textarea id="g81-psych" class="form-control" rows="2" ${allowGrade ? '' : 'readonly'}>${NP.esc(sub.psych_note || '')}</textarea>
            </div>

            <div id="g81-bd-box"></div>
          </div>
        </div>`,
      footerHtml: allowGrade
        ? `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button><button type="button" class="btn btn-primary btn-sm" id="btn-g81-save">${NP.icon('save', 'ico-sm')} Lưu bài chấm &amp; Thông báo HS</button>`
        : `<button type="button" class="btn btn-primary btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });

    const renderBreakdownBox = () => {
      const box = document.getElementById('g81-bd-box');
      if (!box) return;
      if (!breakdown.length) { box.innerHTML = ''; return; }
      box.innerHTML = `
        <div style="font-size:11.8px; font-weight:900; color:var(--primary-hover); margin-bottom:4px;">Chi tiết đúng / sai từng câu (${breakdown.length} câu):</div>
        <div style="max-height:165px; overflow-y:auto; display:flex; flex-direction:column; gap:5px;">
          ${breakdown.map((b) => `
            <div style="padding:6px 8px; border-radius:8px; background:var(--bg-main); border-left:3px solid ${b.is_correct ? '#10B981' : '#EF4444'}; font-size:11.6px;">
              <div style="display:flex; justify-content:space-between;"><strong>${NP.esc(b.q_id || '')}</strong><span class="badge ${b.is_correct ? 'badge-success' : 'badge-danger'}" style="font-size:10px;">${b.earned != null ? `${fmtVn(b.earned)}/${fmtVn(b.max_points)}đ` : 'Chờ chấm'}</span></div>
              ${b.correction ? `<div style="color:#B91C1C; font-weight:700; margin-top:2px;">${NP.icon('edit', 'ico-xs')} ${NP.esc(b.correction)}</div>` : ''}
            </div>`).join('')}
        </div>`;
    };
    renderBreakdownBox();

    // Render interactive text answers if any
    const txtBox = document.getElementById('v81-text-ans-box');
    if (txtBox) {
      const ans = sub.answers_json || {};
      const qs = Array.isArray(taskObj?.questions_json) ? taskObj.questions_json : [];
      txtBox.innerHTML = qs.length
        ? qs.map((q) => {
            const a = ans[q.id] || {};
            const ansStr = q.type === 'mcq' ? `Chọn: <strong>${NP.esc(a.choice || 'Chưa chọn')}</strong>`
              : (q.type === 'true_false' ? ['a', 'b', 'c', 'd'].map((k) => `${k}: <b>${a[k] === 'true' ? 'Đ' : (a[k] === 'false' ? 'S' : '—')}</b>`).join(' · ')
              : `Trả lời: <strong>${NP.esc(a.text || 'Trống')}</strong>`);
            return `<div style="padding:8px; border-radius:9px; background:var(--bg-main); margin-bottom:6px; border:1px solid var(--border);"><div><strong>${NP.esc(q.prompt || q.id)}</strong></div><div style="color:var(--primary-hover); margin-top:3px;">${ansStr}</div></div>`;
          }).join('')
        : `<div style="color:var(--text-muted);">${NP.esc(sub.student_note || 'Không có nội dung chữ đính kèm.')}</div>`;
    }

    // Load Drive file onto Red-Pen Canvas
    const stage = document.getElementById('v81-stage');
    if (sub.drive_file_id && stage) {
      try {
        const tk = await NP.rpc('rpc_issue_homework_view_ticket', { p_token: NP.state.session.token, p_submission_id: sub.id }, 12000);
        const resp = await fetch(tk.proxy_url, { method: 'GET', mode: 'cors', redirect: 'follow' });
        const j = await resp.json();
        if (!j || !j.ok || !j.dataUrl) throw new Error(j?.error || 'Không tải được file bài làm.');
        let viewUrl = j.dataUrl;
        if ((j.mimeType || '').includes('pdf')) {
          const pdfImg = await renderPdfDataUrlFirstPageToJpeg(j.dataUrl);
          if (pdfImg) viewUrl = pdfImg;
        }
        if ((j.mimeType || '').startsWith('image/') || viewUrl.startsWith('data:image/')) {
          imgDataUrl = viewUrl;
          stage.innerHTML = `<canvas id="v81-red-canvas" class="v81-red-canvas"></canvas><div style="margin-top:6px; text-align:right;"><a href="${j.dataUrl}" download="${NP.esc(j.fileName || 'BaiLam')}" class="btn btn-outline btn-sm" style="font-size:11px;">Tải file gốc</a></div>`;
          const canvas = document.getElementById('v81-red-canvas');
          const im = new Image();
          im.onload = () => {
            loadedImg = im;
            drawRedPenCanvas(canvas, loadedImg, anns);
          };
          im.src = imgDataUrl;

          if (allowGrade && canvas) {
            canvas.onclick = (ev) => {
              if (penTool === 'view' || !loadedImg) return;
              const rect = canvas.getBoundingClientRect();
              const nx = Math.round(((ev.clientX - rect.left) / rect.width) * 1000);
              const ny = Math.round(((ev.clientY - rect.top) / rect.height) * 1000);
              let note = penTool === 'check' ? '✓ Đúng' : prompt('Nhập chú thích mực đỏ (đáp án đúng / kiến thức sửa):', penTool === 'cross' ? '✗ Sai công thức — Đúng: ...' : '✎ Chú ý đơn vị: ...');
              if (note === null) return;
              anns.push({ page: 0, type: penTool, box: [Math.max(10, ny - 22), Math.max(10, nx - 80), Math.min(990, ny + 22), Math.min(990, nx + 180)], red_note: note });
              drawRedPenCanvas(canvas, loadedImg, anns);
            };
          }
        } else {
          stage.innerHTML = `<div style="padding:20px; text-align:center;"><div class="info-banner teal">Tệp <strong>${NP.esc(j.fileName)}</strong> (${NP.esc(j.mimeType)})</div><a href="${j.dataUrl}" download="${NP.esc(j.fileName || 'BaiLam')}" class="btn btn-primary btn-sm" style="margin-top:8px;">Tải về xem trực tiếp</a></div>`;
        }
      } catch (err) {
        if (stage) stage.innerHTML = `<div class="info-banner danger" style="margin:10px;">${NP.esc(err.message)}</div>`;
      }
    }

    if (!allowGrade) return;

    document.querySelectorAll('[data-ptool]').forEach((b) => {
      b.onclick = () => {
        penTool = b.dataset.ptool;
        document.querySelectorAll('[data-ptool]').forEach((x) => x.classList.toggle('active', x === b));
      };
    });
    const bUndo = document.getElementById('btn-pen-undo');
    if (bUndo) bUndo.onclick = () => {
      if (anns.length) { anns.pop(); drawRedPenCanvas(document.getElementById('v81-red-canvas'), loadedImg, anns); }
    };
    document.querySelectorAll('[data-psy-i]').forEach((b) => {
      b.onclick = () => { const el = document.getElementById('g81-psych'); if (el) el.value = HAPPY_PSYCH_PRESETS[Number(b.dataset.psyI)].txt; };
    });

    // Nút Chấm AI 1 bài đa môn + vẽ bút đỏ ngay lên Canvas!
    bindThinkingPills(document.getElementById('modal-root'));
    document.getElementById('btn-v81-ai-grade-one').onclick = async () => {
      const btn = document.getElementById('btn-v81-ai-grade-one');
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> AI đang đọc chữ viết tay, công thức &amp; đơn vị...`;
      try {
        const res = await runAiGradeOnSubmission(sub, taskObj, imgDataUrl);
        if (res.score != null) document.getElementById('g81-score').value = res.score;
        if (res.pct_correct != null) document.getElementById('g81-pct').value = res.pct_correct;
        if (res.summary_comment) document.getElementById('g81-cmt').value = res.summary_comment;
        if (res.psych_note) document.getElementById('g81-psych').value = res.psych_note;
        if (Array.isArray(res.breakdown)) { breakdown = res.breakdown; renderBreakdownBox(); }
        if (Array.isArray(res.annotations) && res.annotations.length) {
          anns.length = 0; res.annotations.forEach((a) => anns.push(a));
          drawRedPenCanvas(document.getElementById('v81-red-canvas'), loadedImg, anns);
        }
        NP.toast(`AI đã chấm xong: ${fmtVn(res.score)}đ (${fmtVn(res.pct_correct)}%) & vẽ ${anns.length} ghi chú bút đỏ!`, 'success');
      } catch (err) {
        NP.toast(err.message, 'error');
      } finally {
        btn.disabled = false; btn.innerHTML = `${NP.icon('sparkles', 'ico-xs')} Chấm bài bằng AI Đa môn (${NP.esc(sub.subject_name || 'Chuyên sâu')}) + Bút đỏ`;
      }
    };

    document.getElementById('btn-g81-save').onclick = async () => {
      const btn = document.getElementById('btn-g81-save');
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
      try {
        const r = await NP.rpc('rpc_hw81_save_ai_or_manual_grade', {
          p_token: NP.state.session.token,
          p_submission_id: sub.id,
          p_payload: {
            score: document.getElementById('g81-score').value,
            pct_correct: document.getElementById('g81-pct').value,
            tx_adjustment: document.getElementById('g81-tx').value,
            teacher_comment: document.getElementById('g81-cmt').value.trim(),
            psych_note: document.getElementById('g81-psych').value.trim(),
            question_breakdown_json: breakdown,
            annotations_json: anns,
            notify_student: true
          }
        });
        NP.closeModal();
        NP.toast(r.message || 'Đã lưu bài chấm & thông báo học sinh!', 'success');
        if (typeof onSaved === 'function') onSaved();
      } catch (err) {
        NP.toast(err.message, 'error');
        btn.disabled = false; btn.textContent = 'Lưu bài chấm & Thông báo HS';
      }
    };
  }

  async function runAiGradeOnSubmission(sub, taskObj, preloadedImgUrl = '') {
    const cfg = await NP.rpc('rpc_essay_get_ai_config', { p_token: NP.state.session.token }, 10000);
    if (!cfg || !cfg.gateway_url) throw new Error('Chưa kết nối Cổng Google Apps Script (hãy cập nhật GAS V8.1 và gắn link tại Tài khoản & Drive).');

    let imgUrl = preloadedImgUrl;
    if (!imgUrl && sub.drive_file_id) {
      const tk = await NP.rpc('rpc_issue_homework_view_ticket', { p_token: NP.state.session.token, p_submission_id: sub.id }, 12000);
      const r = await fetch(tk.proxy_url, { method: 'GET', mode: 'cors', redirect: 'follow' });
      const j = await r.json();
      if (j && j.ok && j.dataUrl) {
        imgUrl = (j.mimeType || '').includes('pdf') ? (await renderPdfDataUrlFirstPageToJpeg(j.dataUrl)) : j.dataUrl;
      }
    }
    const stuTxt = Object.entries(sub.answers_json || {}).map(([k, v]) => `${k}: ${v.text || v.choice || JSON.stringify(v)}`).join('\n');
    const resp = await fetch(cfg.gateway_url, {
      method: 'POST', mode: 'cors', redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'grade_homework_multimodal',
        thinkingLevel: getThinkLv(),
        secret: cfg.gateway_secret,
        geminiApiKey: cfg.effective_gemini_key || '',
        subject: sub.subject_name || taskObj?.subject_name || NP.state?.session?.user?.subject_specialty || 'Vật lí',
        taskTitle: taskObj?.title || sub.task_title || '',
        taskPrompt: (taskObj?.description || '') + '\n' + (taskObj?.questions_json || []).map((q) => q.prompt).join('\n'),
        answerKey: taskObj?.answer_key_json || {},
        maxScore: Number(taskObj?.total_points || 10),
        studentTextAnswer: stuTxt,
        images: imgUrl ? [imgUrl] : []
      })
    });
    const j = await resp.json().catch(() => null);
    if (!j || !j.ok || !j.graded) throw new Error(j?.error || 'AI chưa chấm được bài này (kiểm tra đã cập nhật GAS V8.1 và khóa Gemini API chưa).');
    return j.graded;
  }

  // ===================================================================
  // 4. PHÍA GIÁO VIÊN: STUDIO GIAO BÀI TẬP, AI TẠO ĐỀ 2D, CHẤM HÀNG LOẠT & QUY TẮC TX
  // ===================================================================
  async function renderTeacherHomeworkConsole(container) {
    if (!container) return;
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Siêu Phân hệ Bài tập V8.1 Pro...</p></div></div>`;

    let data = null;
    try {
      data = await NP.rpc('rpc_hw81_get_teacher_console', {
        p_token: NP.state.session.token,
        p_task_id: H81.activeTaskId || null,
        p_class_code: H81.filterCls || null
      }, 14000);
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt SQL V8.1 Siêu Bài Tập') : { title: 'Lỗi tải Bài tập V8.1', detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:26px;"><h3>${NP.esc(ce.title)}</h3><p style="margin:6px auto 12px; max-width:460px;">${NP.esc(ce.detail)}</p><button type="button" class="btn btn-soft btn-sm" id="btn-h81-rt">Thử lại</button></div></div>`;
      const b = document.getElementById('btn-h81-rt'); if (b) b.onclick = () => renderTeacherHomeworkConsole(container);
      return;
    }

    const u = NP.state?.session?.user || {};
    const mySubjs = [...new Set(String(u.subject_specialty || 'Vật lí').split(/[,;]+/).map((x) => NP.SmartPicker?.canonicalSubject?.(x) || x.trim()).filter(Boolean))];
    const myClasses = [...new Set((NP.state?.classes || []).map((c) => String(c.code || '').toUpperCase()).filter(Boolean))].sort();
    if (!H81.draftSubjects.length) H81.draftSubjects = mySubjs.length ? [mySubjs[0]] : ['Vật lí'];
    if (!H81.draftClasses.length && myClasses.length) H81.draftClasses = myClasses.slice(0, 6);

    const tasks = data.tasks || [];
    const activeId = data.active_task_id || (tasks[0]?.id || null);
    H81.activeTaskId = activeId;
    const activeTask = tasks.find((t) => t.id === activeId) || null;
    const rosterRows = data.roster_rows || [];
    const policy = data.policy || {};

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Bài tập HS (Drive) · AI Ra Đề 2D &amp; Chấm Bút Đỏ</h1>
          <p class="page-sub">Soạn thảo công thức &amp; tạo đề GDPT 2018 bằng AI, chấm ảnh bút đỏ hàng loạt, tính điểm cộng/trừ TX &amp; báo cáo tâm lý Trường học Hạnh phúc.</p>
        </div>
        <button type="button" class="btn btn-outline btn-sm" id="btn-h81-ref">${NP.icon('refresh', 'ico-sm')}</button>
      </div>

      <div class="v67-sw-tabs v68-cols-4" style="margin-bottom:12px;">
        <button type="button" class="v67-sw-tab ${H81.subTab === 'grade' ? 'active' : ''}" data-h81-tab="grade">${NP.icon('sheet', 'ico-xs')} Chấm &amp; Báo cáo (${tasks.length})</button>
        <button type="button" class="v67-sw-tab ${H81.subTab === 'assign' ? 'active' : ''}" data-h81-tab="assign">${NP.icon('edit', 'ico-xs')} Giao bài (Soạn/File)</button>
        <button type="button" class="v67-sw-tab ${H81.subTab === 'ai_gen' ? 'active' : ''}" data-h81-tab="ai_gen">${NP.icon('sparkles', 'ico-xs')} AI Tạo Đề 2D</button>
        <button type="button" class="v67-sw-tab ${H81.subTab === 'policy' ? 'active' : ''}" data-h81-tab="policy">${NP.icon('settings', 'ico-xs')} Quy tắc TX</button>
      </div>

      <div id="v81-hw-body"></div>`;

    document.getElementById('btn-h81-ref').onclick = () => renderTeacherHomeworkConsole(container);
    container.querySelectorAll('[data-h81-tab]').forEach((b) => {
      b.onclick = () => { H81.subTab = b.dataset.h81Tab; renderTeacherHomeworkConsole(container); };
    });

    const body = document.getElementById('v81-hw-body');
    if (H81.subTab === 'grade') renderGradeAndReportSubTab(body, tasks, activeTask, rosterRows, policy, () => renderTeacherHomeworkConsole(container));
    else if (H81.subTab === 'assign') renderRichComposerSubTab(body, mySubjs, myClasses, () => { H81.subTab = 'grade'; renderTeacherHomeworkConsole(container); });
    else if (H81.subTab === 'ai_gen') renderAiGeneratorSubTab(body, mySubjs, myClasses, () => { H81.subTab = 'grade'; renderTeacherHomeworkConsole(container); });
    else renderTxPolicySubTab(body, data.is_admin);
  }

  // --- SUBTAB 1: THANH TIẾN ĐỘ 4 MÀU + BẢNG STT vnEdu + CHẤM HÀNG LOẠT + XUẤT BÁO CÁO HẠNH PHÚC ---
  function renderGradeAndReportSubTab(body, tasks, activeTask, rosterRows, policy, onReload) {
    if (!tasks.length) {
      body.innerHTML = `<div class="card"><div class="empty-state" style="padding:28px;">
        <div class="empty-ico">${NP.icon('upload', 'ico-lg')}</div>
        <h3>Chưa có bài tập nào được giao</h3>
        <p style="font-size:13px; color:var(--text-muted); margin-bottom:12px;">Bấm <strong>Giao bài (Soạn/File)</strong> hoặc <strong>AI Tạo Đề 2D</strong> để tạo bài tập luyện tập đầu tiên cho học sinh!</p>
        <button type="button" class="btn btn-primary btn-sm" id="btn-h81-go-ai">${NP.icon('sparkles', 'ico-xs')} Dùng AI tạo đề chuẩn GDPT 2018 ngay ›</button>
      </div></div>`;
      document.getElementById('btn-h81-go-ai').onclick = () => { H81.subTab = 'ai_gen'; onReload(); };
      return;
    }

    const totalR = Math.max(1, rosterRows.length);
    const cntEarly = rosterRows.filter((r) => r.submission?.timing_status === 'early').length;
    const cntOn = rosterRows.filter((r) => r.submission && (!r.submission.timing_status || r.submission.timing_status === 'on_time')).length;
    const cntLate = rosterRows.filter((r) => r.submission?.timing_status === 'late').length;
    const cntMiss = rosterRows.filter((r) => !r.submission).length;

    const fltRows = rosterRows.filter((r) => {
      if (H81.filterTiming === 'early') return r.submission?.timing_status === 'early';
      if (H81.filterTiming === 'on_time') return r.submission && (!r.submission.timing_status || r.submission.timing_status === 'on_time');
      if (H81.filterTiming === 'late') return r.submission?.timing_status === 'late';
      if (H81.filterTiming === 'missing') return !r.submission;
      return true;
    });

    const pEarly = (cntEarly / totalR) * 100, pOn = (cntOn / totalR) * 100, pLate = (cntLate / totalR) * 100, pMiss = (cntMiss / totalR) * 100;
    const clsList = [...new Set(rosterRows.map((r) => r.class_code).filter(Boolean))].sort();

    body.innerHTML = `
      <div class="card" style="margin-bottom:12px;">
        <div class="card-body" style="padding:10px 12px;">
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:10px;">
            <select id="h81-tk-pick" class="form-control" style="flex:1; min-width:220px; height:36px; font-weight:800;">
              ${tasks.map((t) => `<option value="${t.id}" ${t.id === activeTask?.id ? 'selected' : ''}>${NP.esc(t.title)} (${NP.esc(t.subject_name)} · ${t.cnt_total_sub || 0} bài)</option>`).join('')}
            </select>
            ${clsList.length > 1 ? `<select id="h81-cls-flt" class="form-control" style="width:auto; height:36px; font-weight:800;"><option value="">Tất cả lớp</option>${clsList.map((c) => `<option value="${NP.esc(c)}" ${H81.filterCls === c ? 'selected' : ''}>Lớp ${NP.esc(c)}</option>`).join('')}</select>` : ''}
            ${activeTask ? `<button type="button" class="btn ${activeTask.answers_published ? 'btn-soft' : 'btn-outline'} btn-sm" id="btn-h81-pub-ans">${activeTask.answers_published ? `${NP.icon('unlock', 'ico-xs')} Đã mở Đáp án` : `${NP.icon('lock', 'ico-xs')} Công bố Đáp án`}</button>` : ''}
            ${activeTask ? `<button type="button" class="btn-icon danger" id="btn-h81-del-tk" title="Xóa bài tập này">${NP.icon('trash', 'ico-sm')}</button>` : ''}
          </div>

          <!-- THANH TIẾN ĐỘ NỘP BÀI 4 MÀU SẮC -->
          <div class="v81-prog4-bar" title="Tiến độ nộp bài 4 màu sắc">
            <div style="width:${pEarly.toFixed(1)}%; background:#10B981;" title="Nộp sớm: ${cntEarly}"></div>
            <div style="width:${pOn.toFixed(1)}%; background:#0284C7;" title="Đúng hạn: ${cntOn}"></div>
            <div style="width:${pLate.toFixed(1)}%; background:#EA580C;" title="Nộp trễ: ${cntLate}"></div>
            <div style="width:${pMiss.toFixed(1)}%; background:#E2E8F0;" title="Chưa nộp: ${cntMiss}"></div>
          </div>

          <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:8px; align-items:center;">
            <button type="button" class="v75-spot-chip ${H81.filterTiming === 'all' ? 'v76-chip-on' : ''}" data-tflt="all">Tất cả (${rosterRows.length})</button>
            <button type="button" class="v75-spot-chip ${H81.filterTiming === 'early' ? 'v76-chip-on' : ''}" data-tflt="early"><span class="v832-dot is-green"></span> Nộp sớm (${cntEarly})</button>
            <button type="button" class="v75-spot-chip ${H81.filterTiming === 'on_time' ? 'v76-chip-on' : ''}" data-tflt="on_time"><span class="v832-dot is-blue"></span> Đúng hạn (${cntOn})</button>
            <button type="button" class="v75-spot-chip ${H81.filterTiming === 'late' ? 'v76-chip-on' : ''}" data-tflt="late"><span class="v832-dot is-orange"></span> Nộp trễ (${cntLate})</button>
            <button type="button" class="v75-spot-chip ${H81.filterTiming === 'missing' ? 'v76-chip-on' : ''}" data-tflt="missing"><span class="v832-dot is-red"></span> Chưa nộp (${cntMiss})</button>
          </div>
        </div>
      </div>

      <!-- Thanh Chấm Hàng Loạt & Xuất Báo cáo Đa định dạng -->
      <div class="v80-exp-strip" style="margin-bottom:10px;">
        <button type="button" class="btn btn-primary btn-sm" id="btn-h81-batch-ai">${NP.icon('zap', 'ico-xs')} Chấm AI Hàng loạt cả lớp</button>
        <button type="button" class="btn btn-soft btn-sm" id="btn-h81-pdf">${NP.icon('printer', 'ico-sm')} PDF A4</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-h81-doc">${NP.icon('fileText', 'ico-sm')} Word</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-h81-xls">${NP.icon('download', 'ico-sm')} Excel (STT vnEdu)</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-h81-zalo">${NP.icon('copy', 'ico-sm')} Zalo lớp</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-h81-share">${NP.icon('share', 'ico-sm')} Chia sẻ Meta/Zalo</button>
      </div>
      <div id="v81-batch-status"></div>

      <!-- Bảng Danh sách Học sinh theo đúng STT vnEdu -->
      <div class="card">
        <div class="card-header">
          <strong>Bảng Thống kê Nộp bài chuẩn STT vnEdu (${fltRows.length}/${rosterRows.length} HS)</strong>
          ${activeTask?.due_at ? `<span class="badge badge-warm">Hạn: ${fmtDateTimeVn(activeTask.due_at)}</span>` : ''}
        </div>
        <div class="card-body" style="padding:8px;">
          <div class="table-wrap"><table class="data-table">
            <thead><tr><th style="width:42px;">STT</th><th>Học sinh / Lớp</th><th>Trạng thái</th><th style="text-align:center;">Điểm / %</th><th>Cộng/Trừ TX</th><th>Ghi chú Tâm lý &amp; Nhận xét</th><th style="text-align:right;">Chấm</th></tr></thead>
            <tbody>
              ${fltRows.map((r, idx) => {
                const sub = r.submission;
                const tm = timingLabel(sub ? (sub.timing_status || 'on_time') : 'missing');
                const tx = computeTxSuggestion(r, policy);
                const psy = buildAutoPsychNote(r, sub?.pct_correct);
                return `<tr>
                  <td style="text-align:center; font-weight:800;">${r.order_index || (idx + 1)}</td>
                  <td><strong>${NP.esc(r.full_name)}</strong><div class="code-mono" style="font-size:10.5px; color:var(--text-muted);">${NP.esc(r.class_code)} · ${NP.esc(r.vnedu_code)}</div></td>
                  <td>
                    <span class="badge ${tm.badge}" style="font-size:10.5px;">${tm.txt}</span>
                    ${sub ? `<div style="font-size:10.5px; color:var(--text-muted); margin-top:2px;">${fmtDateTimeVn(sub.submitted_at)}</div>` : ''}
                  </td>
                  <td style="text-align:center; white-space:nowrap;">
                    ${sub ? `<strong>${fmtVn(sub.score != null ? sub.score : sub.auto_score)}</strong>${sub.pct_correct != null ? `<div style="font-size:10.5px; color:#059669; font-weight:800;">${fmtVn(sub.pct_correct)}%</div>` : ''}` : '—'}
                  </td>
                  <td><span class="badge ${tx.val > 0 ? 'badge-success' : (tx.val < 0 ? 'badge-danger' : 'badge-gray')}" style="font-size:10.2px;">${NP.esc(tx.label)}</span></td>
                  <td style="font-size:11.6px; max-width:240px;">${NP.esc(psy)}</td>
                  <td style="text-align:right;">
                    ${sub ? `<button type="button" class="btn btn-soft btn-sm" data-h81-grade="${sub.id}" style="font-size:11.2px; padding:4px 8px;">${NP.icon('penTool', 'ico-xs')} Bút đỏ</button>` : '<span style="font-size:11px; color:var(--text-muted);">—</span>'}
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table></div>
        </div>
      </div>`;

    document.getElementById('h81-tk-pick').onchange = (e) => { H81.activeTaskId = e.target.value; onReload(); };
    const cFlt = document.getElementById('h81-cls-flt');
    if (cFlt) cFlt.onchange = (e) => { H81.filterCls = e.target.value; onReload(); };
    body.querySelectorAll('[data-tflt]').forEach((b) => { b.onclick = () => { H81.filterTiming = b.dataset.tflt; renderGradeAndReportSubTab(body, tasks, activeTask, rosterRows, policy, onReload); }; });

    const bPub = document.getElementById('btn-h81-pub-ans');
    if (bPub && activeTask) bPub.onclick = async () => {
      try {
        const r = await NP.rpc('rpc_hw81_toggle_publish_answers', { p_token: NP.state.session.token, p_task_id: activeTask.id, p_published: !activeTask.answers_published });
        NP.toast(r.message, 'success'); onReload();
      } catch (err) { NP.toast(err.message, 'error'); }
    };
    const bDel = document.getElementById('btn-h81-del-tk');
    if (bDel && activeTask) bDel.onclick = async () => {
      if (!confirm(`Xóa bài tập "${activeTask.title}"?`)) return;
      try { await NP.rpc('rpc_teacher_delete_homework_task', { p_token: NP.state.session.token, p_task_id: activeTask.id }); H81.activeTaskId = null; NP.toast('Đã xóa bài tập.', 'success'); onReload(); }
      catch (err) { NP.toast(err.message, 'error'); }
    };

    body.querySelectorAll('[data-h81-grade]').forEach((b) => {
      b.onclick = () => {
        const row = rosterRows.find((r) => r.submission?.id === b.dataset.h81Grade);
        if (row?.submission) openRedPenGradingModal(row.submission, activeTask, true, onReload);
      };
    });

    // CHẤM AI HÀNG LOẠT CẢ LỚP (tuần tự, có tiến trình & nút Dừng!)
    document.getElementById('btn-h81-batch-ai').onclick = async () => {
      const toGrade = rosterRows.filter((r) => r.submission && (r.submission.score == null || r.submission.status !== 'reviewed') && (r.submission.drive_file_id || Object.keys(r.submission.answers_json || {}).length > 0));
      if (!toGrade.length) return NP.toast('Tất cả bài nộp có ảnh/chữ đều đã được chấm rồi!', 'info');
      if (!confirm(`Chấm AI tự động hàng loạt + vẽ bút đỏ cho ${toGrade.length} bài chưa chấm?`)) return;
      H81.batchAbort = false;
      const stBox = document.getElementById('v81-batch-status');
      let done = 0, okCnt = 0;
      for (const row of toGrade) {
        if (H81.batchAbort) break;
        stBox.innerHTML = `<div class="info-banner teal" style="margin-bottom:10px; justify-content:space-between; align-items:center;">
          <div><span class="spinner-sm"></span> Đang chấm AI (${done + 1}/${toGrade.length}): <strong>${NP.esc(row.full_name)}</strong> (${NP.esc(row.class_code)})...</div>
          <button type="button" class="btn btn-outline btn-sm" id="btn-h81-stop">Dừng lại</button>
        </div>`;
        const bStp = document.getElementById('btn-h81-stop'); if (bStp) bStp.onclick = () => { H81.batchAbort = true; };
        try {
          const g = await runAiGradeOnSubmission(row.submission, activeTask, '');
          const tx = computeTxSuggestion(row, policy);
          await NP.rpc('rpc_hw81_save_ai_or_manual_grade', {
            p_token: NP.state.session.token, p_submission_id: row.submission.id,
            p_payload: {
              score: g.score, pct_correct: g.pct_correct, tx_adjustment: tx.val,
              teacher_comment: g.summary_comment || '', psych_note: g.psych_note || '',
              question_breakdown_json: g.breakdown || [], annotations_json: g.annotations || [], notify_student: true
            }
          });
          okCnt++;
        } catch (e) {}
        done++;
      }
      stBox.innerHTML = '';
      NP.toast(`Hoàn tất chấm AI hàng loạt: ${okCnt}/${done} bài đã chấm bút đỏ & gửi thông báo HS!`, 'success');
      onReload();
    };

    // XUẤT BÁO CÁO ĐA ĐỊNH DẠNG (PDF A4 · WORD · EXCEL STT vnEdu · ZALO · CHIA SẺ META)
    const buildReportHtml = () => `
      <p><strong>Bài tập:</strong> ${NP.esc(activeTask?.title || '')} · <strong>Môn:</strong> ${NP.esc(activeTask?.subject_name || '')} · <strong>Hạn nộp:</strong> ${fmtDateTimeVn(activeTask?.due_at)}</p>
      <p><strong>Tổng hợp:</strong> Nộp sớm: <b>${cntEarly}</b> · Đúng hạn: <b>${cntOn}</b> · Nộp trễ: <b>${cntLate}</b> · Chưa nộp: <b>${cntMiss}</b></p>
      <table><thead><tr><th>STT</th><th>Mã vnEdu</th><th>Họ và tên</th><th>Lớp</th><th>Trạng thái</th><th>Điểm / %</th><th>Cộng/Trừ TX</th><th>Nhận xét &amp; Động viên (Trường học Hạnh phúc)</th></tr></thead><tbody>
        ${rosterRows.map((r, i) => {
          const sub = r.submission, tm = timingLabel(sub ? (sub.timing_status || 'on_time') : 'missing');
          const tx = computeTxSuggestion(r, policy), psy = buildAutoPsychNote(r, sub?.pct_correct);
          return `<tr><td style="text-align:center;">${r.order_index || (i + 1)}</td><td>${NP.esc(r.vnedu_code)}</td><td><b>${NP.esc(r.full_name)}</b></td><td style="text-align:center;">${NP.esc(r.class_code)}</td><td style="text-align:center;">${tm.txt}</td><td style="text-align:center;">${sub ? `${fmtVn(sub.score != null ? sub.score : sub.auto_score)}${sub.pct_correct != null ? ` (${fmtVn(sub.pct_correct)}%)` : ''}` : '—'}</td><td style="text-align:center;">${NP.esc(tx.label)}</td><td>${NP.esc(psy)}</td></tr>`;
        }).join('')}
      </tbody></table>`;

    const buildZaloText = () => {
      const lines = [
        `📚 BÁO CÁO NỘP BÀI TẬP: ${activeTask?.title || ''}`,
        `📌 Môn: ${activeTask?.subject_name || ''} · 🟢 Sớm: ${cntEarly} · 🔵 Đúng hạn: ${cntOn} · 🟠 Trễ: ${cntLate} · 🔴 Chưa nộp: ${cntMiss}`
      ];
      const praised = rosterRows.filter((r) => r.submission?.timing_status === 'early' || Number(r.submission?.score) >= 8.5).slice(0, 10);
      if (praised.length) {
        lines.push('', '🌟 TUYÊN DƯƠNG (Nộp sớm / Điểm cao):');
        praised.forEach((r) => lines.push(`• ${r.full_name} (${r.class_code}) — ${computeTxSuggestion(r, policy).label}`));
      }
      const miss = rosterRows.filter((r) => !r.submission);
      if (miss.length) {
        lines.push('', `💛 NHẮC NHỞ ĐỘNG VIÊN HOÀN THÀNH BỔ SUNG (${miss.length} em):`);
        miss.slice(0, 15).forEach((r, i) => lines.push(`${i + 1}. ${r.full_name} (${r.class_code})`));
      }
      return lines.join('\n');
    };

    document.getElementById('btn-h81-pdf').onclick = () => NP.UniversalExporter?.exportPdfA4({ filename: `BaoCao_BaiTap_${H81.filterCls || 'Lop'}`, title: 'BÁO CÁO THỐNG KÊ BÀI TẬP & ĐỀ XUẤT ĐIỂM THƯỜNG XUYÊN', subtitle: activeTask?.title || '', orientation: 'landscape', bodyHtml: buildReportHtml() });
    document.getElementById('btn-h81-doc').onclick = () => NP.UniversalExporter?.exportWordDoc({ filename: `BaoCao_BaiTap_${H81.filterCls || 'Lop'}`, title: 'BÁO CÁO THỐNG KÊ BÀI TẬP & ĐỀ XUẤT ĐIỂM THƯỜNG XUYÊN', subtitle: activeTask?.title || '', bodyHtml: buildReportHtml() });
    document.getElementById('btn-h81-xls').onclick = () => NP.UniversalExporter?.exportExcel({
      filename: `ThongKe_BaiTap_STT_vnEdu`,
      sheets: [{
        name: 'ThongKe_NopBai',
        rows: rosterRows.map((r, i) => {
          const sub = r.submission, tm = timingLabel(sub ? (sub.timing_status || 'on_time') : 'missing');
          const tx = computeTxSuggestion(r, policy);
          return {
            'STT vnEdu': r.order_index || (i + 1), 'Mã vnEdu': r.vnedu_code, 'Họ và tên': r.full_name, 'Lớp': r.class_code,
            'Trạng thái': tm.txt, 'Thời điểm nộp': sub ? fmtDateTimeVn(sub.submitted_at) : '',
            'Điểm': sub ? (sub.score != null ? sub.score : sub.auto_score) : '',
            'Tỷ lệ đúng (%)': sub?.pct_correct ?? '', 'Đề xuất Cộng/Trừ TX': tx.label,
            'Nhận xét chuyên môn': sub?.teacher_comment || '', 'Ghi chú Tâm lý (Trường học Hạnh phúc)': buildAutoPsychNote(r, sub?.pct_correct)
          };
        })
      }]
    });
    document.getElementById('btn-h81-zalo').onclick = () => NP.UniversalExporter?.copyZalo(buildZaloText());
    document.getElementById('btn-h81-share').onclick = () => NP.UniversalExporter?.shareNative({ title: `Báo cáo Bài tập: ${activeTask?.title || ''}`, text: buildZaloText() });
  }

  // --- SUBTAB 2: TRÌNH SOẠN THẢO RICH FORMULA EDITOR + UPLOAD FILE ĐỀ DRIVE ---
  function renderRichComposerSubTab(body, mySubjs, myClasses, onPublished) {
    body.innerHTML = `
      <div class="card">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Soạn thảo &amp; Giao Bài tập (Hỗ trợ Công thức, Ký tự Hy Lạp &amp; Tệp PDF/Word/Ảnh)</strong>
          <button type="button" class="btn btn-soft btn-sm" id="btn-h81-to-exams">${NP.icon('fileText', 'ico-sm')} Sang Kiểm tra Trực tuyến ›</button>
        </div>
        <div class="card-body">
          <div class="form-grid-3">
            <div class="form-group" style="grid-column:span 2;"><label class="form-label">Tiêu đề bài tập *</label><input id="c81-title" class="form-control" value="${NP.esc(H81.draftTitle)}" placeholder="VD: Bài tập Chương 2 — Khí lí tưởng &amp; Ứng dụng thực tế" /></div>
            <div class="form-group"><label class="form-label">Hạn nộp (Ngày &amp; Giờ)</label>
              <div style="display:flex; gap:5px;"><input id="c81-dd" class="form-control" type="date" value="${NP.esc(H81.draftDueDate)}" style="flex:1;" /><input id="c81-dt" class="form-control" type="time" value="${NP.esc(H81.draftDueTime)}" style="width:105px;" /></div>
            </div>
          </div>

          <div class="form-grid-2">
            <div class="form-group"><label class="form-label">Môn học (tích chọn 1 hoặc nhiều môn)</label><div id="c81-sub-ms"></div></div>
            <div class="form-group"><label class="form-label">Giao cho các lớp (tích chọn 1 hoặc nhiều lớp)</label><div id="c81-cls-ms"></div></div>
          </div>

          <!-- RICH FORMULA EDITOR TOOLBAR -->
          <div class="form-group">
            <label class="form-label">Nội dung đề bài / Hướng dẫn (Khung soạn thảo rộng — hỗ trợ công thức &amp; ký tự khoa học)</label>
            <div class="v81-rich-bar">
              <button type="button" class="v81-rb" data-cmd="bold"><b>B</b></button>
              <button type="button" class="v81-rb" data-cmd="italic"><i>I</i></button>
              <button type="button" class="v81-rb" data-cmd="underline"><u>U</u></button>
              <select class="v81-rb-sel" id="c81-fsize" title="Cỡ chữ">
                <option value="3">Cỡ vừa</option><option value="4">Lớn (16px)</option><option value="5">Rất lớn (20px)</option><option value="2">Nhỏ</option>
              </select>
              <span class="v81-rb-sep"></span>
              ${['#0F172A', '#DC2626', '#2563EB', '#059669', '#EA580C', '#7C3AED'].map((col) => `<button type="button" class="v81-col-dot" data-fcol="${col}" style="background:${col};" title="Đổi màu chữ"></button>`).join('')}
              <span class="v81-rb-sep"></span>
              ${FORMULA_SNIPPETS.map((f, i) => `<button type="button" class="v81-rb-f" data-fsnip="${i}">${NP.esc(f.lbl)}</button>`).join('')}
            </div>
            <div class="v81-greek-bar">
              ${GREEK_SCIENCE_CHARS.map((ch) => `<button type="button" class="v81-gch" data-gch="${NP.esc(ch)}">${NP.esc(ch)}</button>`).join('')}
            </div>
            <div id="c81-editor" class="v81-rich-editor" contenteditable="true" data-placeholder="Gõ nội dung bài tập, chèn công thức, ký tự Hy Lạp α, β, ω, Ω, Δ hoặc dán đề bài vào đây...">${H81.draftRichHtml}</div>
          </div>

          <!-- KHUNG UPLOAD TỆP ĐỀ BÀI (PDF / WORD / ẢNH) ĐẨY LÊN DRIVE -->
          <div class="form-group">
            <label class="form-label">Đính kèm tệp Đề bài tập (PDF / Word / Ảnh — học sinh xem &amp; tải trực tiếp)</label>
            <div class="v65-dz v71-dz-compact" id="c81-att-dz" tabindex="0" role="button">
              <input id="c81-att-inp" type="file" accept=".pdf,.doc,.docx,image/*,.xls,.xlsx,.ppt,.pptx" style="display:none;" />
              <div class="v65-dz-title">${NP.icon('upload', 'ico-sm')} Kéo thả hoặc chạm để tải Đề bài (PDF, Word, Ảnh) lên Google Drive</div>
              <div class="v65-dz-file" id="c81-att-pill" style="display:${H81.draftAttachment ? 'inline-flex' : 'none'};">${H81.draftAttachment ? `<span class="badge badge-success">✓ Đã tải</span><strong>${NP.esc(H81.draftAttachment.fileName)}</strong>` : ''}</div>
            </div>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <button type="button" class="btn btn-primary" id="btn-c81-publish">${NP.icon('check', 'ico-sm')} Phát hành bài tập ngay</button>
            <button type="button" class="btn btn-soft btn-sm" id="btn-c81-add-ai">${NP.icon('sparkles', 'ico-xs')} Hoặc chuyển sang AI Tạo Đề 4 Phần + Hình 2D ›</button>
          </div>
        </div>
      </div>`;

    if (NP.SmartPicker?.mountMultiSelect) {
      NP.SmartPicker.mountMultiSelect(document.getElementById('c81-sub-ms'), { items: [...new Set([...mySubjs, ...NP.SmartPicker.SUBJECT_LIST_14])], selected: H81.draftSubjects, onChange: (v) => { H81.draftSubjects = v; } });
      NP.SmartPicker.mountMultiSelect(document.getElementById('c81-cls-ms'), { items: myClasses.length ? myClasses : ['12B1', '12B2', '12C2', '12C3'], selected: H81.draftClasses, onChange: (v) => { H81.draftClasses = v; } });
    }

    const ed = document.getElementById('c81-editor');
    body.querySelectorAll('[data-cmd]').forEach((b) => { b.onmousedown = (e) => { e.preventDefault(); document.execCommand(b.dataset.cmd, false, null); ed.focus(); }; });
    document.getElementById('c81-fsize').onchange = (e) => { document.execCommand('fontSize', false, e.target.value); ed.focus(); };
    body.querySelectorAll('[data-fcol]').forEach((b) => { b.onmousedown = (e) => { e.preventDefault(); document.execCommand('foreColor', false, b.dataset.fcol); ed.focus(); }; });
    body.querySelectorAll('[data-fsnip]').forEach((b) => { b.onmousedown = (e) => { e.preventDefault(); ed.focus(); document.execCommand('insertHTML', false, FORMULA_SNIPPETS[Number(b.dataset.fsnip)].html); }; });
    body.querySelectorAll('[data-gch]').forEach((b) => { b.onmousedown = (e) => { e.preventDefault(); ed.focus(); document.execCommand('insertText', false, b.dataset.gch); }; });

    document.getElementById('btn-h81-to-exams').onclick = () => { NP.state.returnToHomework = true; NP.state.teacherTab = 'exams'; NP.renderTeacherShell?.(); };
    document.getElementById('btn-c81-add-ai').onclick = () => { H81.draftTitle = document.getElementById('c81-title').value.trim(); H81.draftRichHtml = ed.innerHTML; H81.subTab = 'ai_gen'; renderTeacherHomeworkConsole(document.getElementById('teacher-main')); };

    // Upload teacher attachment file to Drive
    const dz = document.getElementById('c81-att-dz'), inp = document.getElementById('c81-att-inp'), pill = document.getElementById('c81-att-pill');
    const doUploadAtt = async (f) => {
      if (!f) return;
      pill.style.display = 'inline-flex'; pill.innerHTML = `<span class="spinner-sm"></span> Đang tải "${NP.esc(f.name)}" lên Drive...`;
      try {
        const [prep, tk] = await Promise.all([
          compressOrReadFile(f),
          NP.rpc('rpc_teacher_prepare_task_attachment_upload', { p_token: NP.state.session.token, p_subject_name: H81.draftSubjects[0] || 'Chung' }, 12000)
        ]);
        const resp = await fetch(tk.upload_url, {
          method: 'POST', mode: 'cors', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'upload_homework_file', signerKey: tk.signer_key, exp: tk.exp, sig: tk.sig, folderPath: tk.folder_path, fileName: prep.fileName, mimeType: prep.mimeType, base64Data: prep.base64Data })
        });
        const j = await resp.json();
        if (!j || !j.ok || !j.fileId) throw new Error(j?.error || 'Không tải được tệp lên Drive.');
        H81.draftAttachment = { driveId: j.fileId, fileName: j.fileName || prep.fileName, mimeType: prep.mimeType, vaultOwnerId: tk.vault_owner_teacher_id };
        pill.innerHTML = `<span class="badge badge-success">✓ Đã tải Drive</span><strong>${NP.esc(H81.draftAttachment.fileName)}</strong>`;
        NP.toast('Đã tải tệp đề bài lên Google Drive!', 'success');
      } catch (err) { pill.innerHTML = `<span class="badge badge-danger">${NP.esc(err.message)}</span>`; }
    };
    dz.onclick = () => inp.click();
    inp.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) doUploadAtt(f); };
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); }));
    dz.addEventListener('drop', (e) => doUploadAtt(e.dataTransfer?.files?.[0]));

    document.getElementById('btn-c81-publish').onclick = async () => {
      const title = document.getElementById('c81-title').value.trim();
      if (!title) return NP.toast('Vui lòng nhập Tiêu đề bài tập.', 'warn');
      const dd = document.getElementById('c81-dd').value, dt = document.getElementById('c81-dt').value || '21:00';
      const dueAt = dd ? `${dd}T${dt}:00+07:00` : null;
      try {
        const r = await NP.rpc('rpc_hw81_save_task', {
          p_token: NP.state.session.token,
          p_payload: {
            title, subject_name: H81.draftSubjects.join(', ') || 'Vật lí', class_codes: H81.draftClasses,
            due_date: dd, due_at: dueAt, description: ed.innerText.trim().slice(0, 500),
            rich_content_html: ed.innerHTML,
            attachment_drive_id: H81.draftAttachment?.driveId || '',
            attachment_file_name: H81.draftAttachment?.fileName || '',
            attachment_mime_type: H81.draftAttachment?.mimeType || '',
            attachment_vault_owner_id: H81.draftAttachment?.vaultOwnerId || null,
            task_mode: H81.draftQuestions.length ? 'hybrid' : 'file',
            questions_json: H81.draftQuestions, answer_key_json: H81.draftAnswerKey, total_points: 10.0
          }
        });
        H81.draftTitle = ''; H81.draftRichHtml = ''; H81.draftAttachment = null; H81.draftQuestions = []; H81.draftAnswerKey = {};
        if (r.id) H81.activeTaskId = r.id;
        NP.toast(r.message || 'Đã phát hành bài tập!', 'success');
        onPublished();
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  // --- SUBTAB 3: TRỢ LÝ AI TẠO ĐỀ 4 PHẦN (TỐI ĐA 10Đ) CHUẨN GDPT 2018 + HÌNH 2D SVG ---
  function renderAiGeneratorSubTab(body, mySubjs, myClasses, onPublished) {
    const calcTotalPts = () => Math.round((H81.aiMcqCnt * H81.aiMcqPts + H81.aiTfCnt * H81.aiTfPts + H81.aiShCnt * H81.aiShPts + H81.aiEsCnt * H81.aiEsPts) * 100) / 100;
    const totPts = calcTotalPts();
    const activeSub = H81.draftSubjects[0] || mySubjs[0] || 'Vật lí';

    body.innerHTML = `
      <div class="card" style="margin-bottom:12px; border:1.5px solid var(--primary);">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong class="v832-in">${NP.icon('sparkles', 'ico-xs')} Trợ lý AI Ra Đề Chuẩn CT GDPT 2018 — Chuyên gia Môn ${NP.esc(activeSub)}</strong>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">${buildThinkingBarHtml()}<span class="badge ${totPts > 10 ? 'badge-danger' : 'badge-success'}" id="ai81-tot-badge">Tổng điểm: ${fmtVn(totPts)} / 10,0 đ</span></div>
        </div>
        <div class="card-body">
          <div class="form-grid-2">
            <div class="form-group"><label class="form-label">Môn học AI hóa thân chuyên gia</label><div id="ai81-sub-ms"></div></div>
            <div class="form-group"><label class="form-label">Giao cho các lớp</label><div id="ai81-cls-ms"></div></div>
          </div>

          <div class="form-group">
            <label class="form-label">Nhập yêu cầu / Chủ đề / Yêu cầu cần đạt (GDPT 2018) cho AI *</label>
            <textarea id="ai81-prompt" class="form-control" rows="3" placeholder="VD: Soạn bài tập thực tế về Định luật Ôm cho toàn mạch / Khí lí tưởng gắn bài toán bình khí nén lốp xe, có đồ thị 2D SVG minh họa...">${NP.esc(H81.aiPrompt)}</textarea>
          </div>

          <div class="v81-matrix-grid">
            <div class="v81-mcard"><strong>Phần I · Nhiều lựa chọn</strong><div class="v81-mrow"><label>Số câu <input id="ai-c1" type="number" min="0" max="40" value="${H81.aiMcqCnt}"/></label><label>Điểm/câu <input id="ai-p1" type="number" step="0.25" min="0" max="5" value="${H81.aiMcqPts}"/></label></div></div>
            <div class="v81-mcard"><strong>Phần II · Đúng / Sai (4 ý)</strong><div class="v81-mrow"><label>Số câu <input id="ai-c2" type="number" min="0" max="10" value="${H81.aiTfCnt}"/></label><label>Điểm/câu <input id="ai-p2" type="number" step="0.25" min="0" max="5" value="${H81.aiTfPts}"/></label></div></div>
            <div class="v81-mcard"><strong>Phần III · Trả lời ngắn</strong><div class="v81-mrow"><label>Số câu <input id="ai-c3" type="number" min="0" max="15" value="${H81.aiShCnt}"/></label><label>Điểm/câu <input id="ai-p3" type="number" step="0.25" min="0" max="5" value="${H81.aiShPts}"/></label></div></div>
            <div class="v81-mcard"><strong>Phần IV · Tự luận</strong><div class="v81-mrow"><label>Số câu <input id="ai-c4" type="number" min="0" max="6" value="${H81.aiEsCnt}"/></label><label>Điểm/câu <input id="ai-p4" type="number" step="0.5" min="0" max="10" value="${H81.aiEsPts}"/></label></div></div>
          </div>

          <div style="display:flex; gap:14px; flex-wrap:wrap; margin:10px 0; font-size:12.5px;">
            <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="ai-svg2d" ${H81.aiSvg2d ? 'checked' : ''} /> ${NP.icon('compass', 'ico-xs')} Tạo hình vẽ 2D Vector SVG minh họa câu hỏi</label>
            <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="ai-real" ${H81.aiRealWorld ? 'checked' : ''} /> ${NP.icon('globe', 'ico-xs')} Gắn tình huống thực tế &amp; số liệu khoa học</label>
          </div>

          <button type="button" class="btn btn-primary" id="btn-ai81-gen">${NP.icon('sparkles', 'ico-xs')} AI Tạo Đề + Hình 2D + Đáp án chi tiết ngay</button>
        </div>
      </div>

      <!-- Khung Xem trước & Chỉnh sửa Đề 4 phần + Đáp án Mật -->
      ${H81.draftQuestions.length ? `
        <div class="card">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong>Xem trước Đề Tương tác (${H81.draftQuestions.length} câu · Đáp án &amp; Lời giải sẽ ẨN tuyệt đối với HS)</strong>
            <div style="display:flex; gap:6px; align-items:center;">
              <input id="ai81-dd" class="form-control" type="date" value="${NP.esc(H81.draftDueDate)}" style="height:32px; width:140px;" />
              <button type="button" class="btn btn-primary btn-sm" id="btn-ai81-pub">${NP.icon('check', 'ico-sm')} Giao đề này cho HS ngay</button>
            </div>
          </div>
          <div class="card-body" style="padding:10px 12px; display:flex; flex-direction:column; gap:10px;">
            <input id="ai81-title" class="form-control" value="${NP.esc(H81.draftTitle)}" style="font-weight:900; font-size:14.5px;" />
            ${H81.draftQuestions.map((q, idx) => {
              const ak = H81.draftAnswerKey[q.id] || {};
              const svg = sanitizeSvg2d(q.svg_2d);
              return `<div class="v81-q-preview">
                <div style="display:flex; justify-content:space-between; gap:8px;">
                  <span class="badge badge-teal">Phần ${NP.esc(q.part || 'I')} · ${NP.esc(q.type)} · ${fmtVn(q.points)}đ</span>
                  <button type="button" class="btn-icon danger" data-rm-q="${idx}" style="width:24px; height:24px;">${NP.icon('trash', 'ico-sm')}</button>
                </div>
                <div style="font-size:13.5px; font-weight:800; margin-top:5px;">${NP.esc(q.prompt)}</div>
                ${svg ? `<div class="v81-svg2d-box">${svg}</div>` : ''}
                ${q.options ? `<div class="v81-opt-grid">${Object.entries(q.options).map(([k, v]) => `<div><strong>${k}.</strong> ${NP.esc(v)}</div>`).join('')}</div>` : ''}
                ${q.statements ? `<div style="margin-top:5px; font-size:12.4px;">${Object.entries(q.statements).map(([k, v]) => `<div><strong>${k})</strong> ${NP.esc(v)}</div>`).join('')}</div>` : ''}
                <div class="v81-secret-key">
                  ${NP.icon('lock', 'ico-xs')} <strong>Đáp án mật (GV xem):</strong> ${q.type === 'true_false' ? Object.entries(ak.tf || {}).map(([k, v]) => `${k}:${v === 'true' ? 'Đ' : 'S'}`).join(' · ') : NP.esc(ak.correct || '—')}
                  ${ak.explanation ? `<div style="margin-top:3px; font-weight:500;">Lời giải: ${NP.esc(ak.explanation)}</div>` : ''}
                </div>
              </div>`;
            }).join('')}
          </div>
        </div>` : ''}`;

    if (NP.SmartPicker?.mountMultiSelect) {
      NP.SmartPicker.mountMultiSelect(document.getElementById('ai81-sub-ms'), { items: [...new Set([...mySubjs, ...NP.SmartPicker.SUBJECT_LIST_14])], selected: H81.draftSubjects, onChange: (v) => { H81.draftSubjects = v; } });
      NP.SmartPicker.mountMultiSelect(document.getElementById('ai81-cls-ms'), { items: myClasses.length ? myClasses : ['12B1', '12B2', '12C2', '12C3'], selected: H81.draftClasses, onChange: (v) => { H81.draftClasses = v; } });
    }

    const syncPts = () => {
      H81.aiMcqCnt = Number(document.getElementById('ai-c1').value) || 0; H81.aiMcqPts = Number(document.getElementById('ai-p1').value) || 0;
      H81.aiTfCnt  = Number(document.getElementById('ai-c2').value) || 0; H81.aiTfPts  = Number(document.getElementById('ai-p2').value) || 0;
      H81.aiShCnt  = Number(document.getElementById('ai-c3').value) || 0; H81.aiShPts  = Number(document.getElementById('ai-p3').value) || 0;
      H81.aiEsCnt  = Number(document.getElementById('ai-c4').value) || 0; H81.aiEsPts  = Number(document.getElementById('ai-p4').value) || 0;
      const tot = calcTotalPts(), bdg = document.getElementById('ai81-tot-badge');
      if (bdg) { bdg.textContent = `Tổng điểm: ${fmtVn(tot)} / 10,0 đ`; bdg.className = `badge ${tot > 10 ? 'badge-danger' : 'badge-success'}`; }
    };
    ['ai-c1','ai-p1','ai-c2','ai-p2','ai-c3','ai-p3','ai-c4','ai-p4'].forEach((id) => { const el = document.getElementById(id); if (el) el.oninput = syncPts; });

    bindThinkingPills(body);
    document.getElementById('btn-ai81-gen').onclick = async () => {
      syncPts();
      const tot = calcTotalPts();
      if (tot <= 0 || tot > 10.01) return NP.toast('Tổng điểm cấu hình phải lớn hơn 0 và tối đa 10,0 điểm!', 'warn');
      H81.aiPrompt = document.getElementById('ai81-prompt').value.trim();
      H81.aiSvg2d = !!document.getElementById('ai-svg2d').checked;
      H81.aiRealWorld = !!document.getElementById('ai-real').checked;
      if (!H81.aiPrompt) return NP.toast('Nhập chủ đề / yêu cầu cần đạt để AI soạn đề.', 'warn');

      const btn = document.getElementById('btn-ai81-gen');
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> AI chuyên gia đang soạn đề + hình vẽ 2D SVG + đáp án...`;
      try {
        const cfg = await NP.rpc('rpc_essay_get_ai_config', { p_token: NP.state.session.token }, 10000);
        if (!cfg || !cfg.gateway_url) throw new Error('Chưa kết nối Cổng Apps Script V8.1 (cấu hình trong Tài khoản & Drive).');
        const resp = await fetch(cfg.gateway_url, {
          method: 'POST', mode: 'cors', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'generate_homework_gdpt2018',
            thinkingLevel: getThinkLv(),
            secret: cfg.gateway_secret, geminiApiKey: cfg.effective_gemini_key || '',
            subject: H81.draftSubjects[0] || mySubjs[0] || 'Vật lí',
            gradeHint: H81.draftClasses.join(', ') || 'THPT',
            prompt: H81.aiPrompt,
            cntMcq: H81.aiMcqCnt, ptsMcq: H81.aiMcqPts, cntTf: H81.aiTfCnt, ptsTf: H81.aiTfPts,
            cntShort: H81.aiShCnt, ptsShort: H81.aiShPts, cntEssay: H81.aiEsCnt, ptsEssay: H81.aiEsPts,
            includeSvg2D: H81.aiSvg2d, realWorld: H81.aiRealWorld
          })
        });
        const j = await resp.json().catch(() => null);
        if (!j || !j.ok || !j.generated) throw new Error(j?.error || 'AI không trả về đề hợp lệ (hãy cập nhật GAS V8.1).');
        H81.draftTitle = j.generated.title || `Bài tập ${H81.draftSubjects[0] || 'Vật lí'}`;
        H81.draftQuestions = Array.isArray(j.generated.questions) ? j.generated.questions : [];
        H81.draftAnswerKey = j.generated.answer_key || {};
        NP.toast(`AI đã soạn xong ${H81.draftQuestions.length} câu hỏi chuẩn GDPT 2018 kèm đáp án mật!`, 'success');
        renderAiGeneratorSubTab(body, mySubjs, myClasses, onPublished);
      } catch (err) {
        NP.toast(err.message, 'error');
        btn.disabled = false; btn.innerHTML = `${NP.icon('sparkles', 'ico-xs')} AI Tạo Đề + Hình 2D + Đáp án chi tiết ngay`;
      }
    };

    body.querySelectorAll('[data-rm-q]').forEach((b) => {
      b.onclick = () => { H81.draftQuestions.splice(Number(b.dataset.rmQ), 1); renderAiGeneratorSubTab(body, mySubjs, myClasses, onPublished); };
    });
    const bPub = document.getElementById('btn-ai81-pub');
    if (bPub) bPub.onclick = async () => {
      const title = document.getElementById('ai81-title').value.trim();
      const dd = document.getElementById('ai81-dd').value;
      try {
        const r = await NP.rpc('rpc_hw81_save_task', {
          p_token: NP.state.session.token,
          p_payload: {
            title, subject_name: H81.draftSubjects.join(', ') || 'Vật lí', class_codes: H81.draftClasses,
            due_date: dd, due_at: dd ? `${dd}T21:00:00+07:00` : null,
            description: H81.aiPrompt, task_mode: 'interactive',
            questions_json: H81.draftQuestions, answer_key_json: H81.draftAnswerKey, total_points: calcTotalPts()
          }
        });
        H81.draftQuestions = []; H81.draftAnswerKey = {}; H81.draftTitle = '';
        if (r.id) H81.activeTaskId = r.id;
        NP.toast(r.message || 'Đã giao đề tương tác tới học sinh!', 'success');
        onPublished();
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  // --- SUBTAB 4: CẤU HÌNH QUY TẮC CỘNG / TRỪ ĐIỂM THƯỜNG XUYÊN (2 TẦNG: GV & ADMIN) ---
  async function renderTxPolicySubTab(body, isAdmin) {
    body.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto;"></div></div></div>`;
    let res = null;
    try { res = await NP.rpc('rpc_hw81_get_tx_policy', { p_token: NP.state.session.token }, 10000); }
    catch (err) { body.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`; return; }

    const p = res.effective || {};
    body.innerHTML = `
      <div class="card">
        <div class="card-header"><strong class="v832-in">${NP.icon('settings', 'ico-xs')} Chính sách Cộng / Trừ điểm Thường xuyên (ĐĐGtx) khi Nộp bài tập</strong></div>
        <div class="card-body">
          <div class="info-banner teal" style="margin-bottom:12px; font-size:12.4px;">
            Mỗi thầy/cô có thể tự điều chỉnh độ linh hoạt riêng cho môn mình dạy (tức thì theo từng bài hoặc tích lũy 2–3 lần nộp sớm/trễ mới cộng/trừ điểm TX).
          </div>
          <div class="form-grid-3">
            <div class="form-group"><label class="form-label">Tính là "Nộp sớm" nếu trước hạn (giờ)</label><input id="pol-eh" class="form-control" type="number" min="1" max="168" value="${p.early_hours_threshold || 12}" /></div>
            <div class="form-group"><label class="form-label">Chế độ thưởng Nộp sớm</label>
              <select id="pol-em" class="form-control"><option value="cumulative" ${p.early_mode !== 'immediate' ? 'selected' : ''}>Tích lũy đủ M lần sớm mới cộng</option><option value="immediate" ${p.early_mode === 'immediate' ? 'selected' : ''}>Cộng ngay từng bài nộp sớm</option></select>
            </div>
            <div class="form-group"><label class="form-label">Điểm cộng / Số lần sớm (M)</label>
              <div style="display:flex; gap:6px;"><input id="pol-eb" class="form-control" type="number" step="0.5" value="${p.early_bonus_points ?? 1}" title="Điểm cộng"/><input id="pol-es" class="form-control" type="number" min="1" value="${p.early_streak_needed || 3}" title="Số lần sớm"/></div>
            </div>
          </div>
          <div class="form-grid-3">
            <div class="form-group"><label class="form-label">Chế độ xử lý Nộp trễ</label>
              <select id="pol-lm" class="form-control"><option value="cumulative" ${p.late_mode !== 'immediate' ? 'selected' : ''}>Tích lũy N lần trễ mới trừ</option><option value="immediate" ${p.late_mode === 'immediate' ? 'selected' : ''}>Trừ ngay từng bài nộp trễ</option></select>
            </div>
            <div class="form-group"><label class="form-label">Điểm trừ / Số lần trễ (N)</label>
              <div style="display:flex; gap:6px;"><input id="pol-lp" class="form-control" type="number" step="0.5" value="${p.late_penalty_points ?? 1}" title="Điểm trừ"/><input id="pol-ls" class="form-control" type="number" min="1" value="${p.late_streak_needed || 2}" title="Số lần trễ"/></div>
            </div>
            <div class="form-group"><label class="form-label">Điểm trừ nếu Chưa nộp (0 = chỉ nhắc)</label><input id="pol-mp" class="form-control" type="number" step="0.5" min="0" value="${p.missing_penalty_points ?? 0}" /></div>
          </div>
          <label style="display:flex; align-items:center; gap:7px; font-size:13px; cursor:pointer; margin-bottom:12px;">
            <input type="checkbox" id="pol-al" ${p.allow_late_submission !== false ? 'checked' : ''} /> <strong>Cho phép học sinh nộp trễ</strong> (vẫn lưu bài &amp; ghi nhận trạng thái trễ để khuyến khích hoàn thành)
          </label>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-pol-save-me">${NP.icon('save', 'ico-sm')} Lưu quy tắc riêng của tôi</button>
            ${isAdmin ? `<button type="button" class="btn btn-soft btn-sm" id="btn-pol-save-sch">${NP.icon('crown', 'ico-sm')} Đặt làm chuẩn mặc định Toàn trường</button>` : ''}
          </div>
        </div>
      </div>`;

    const doSave = async (scope) => {
      try {
        const r = await NP.rpc('rpc_hw81_save_tx_policy', {
          p_token: NP.state.session.token, p_scope: scope,
          p_payload: {
            early_hours_threshold: Number(document.getElementById('pol-eh').value) || 12,
            early_mode: document.getElementById('pol-em').value,
            early_bonus_points: Number(document.getElementById('pol-eb').value) || 0,
            early_streak_needed: Number(document.getElementById('pol-es').value) || 3,
            late_mode: document.getElementById('pol-lm').value,
            late_penalty_points: Number(document.getElementById('pol-lp').value) || 0,
            late_streak_needed: Number(document.getElementById('pol-ls').value) || 2,
            missing_penalty_points: Number(document.getElementById('pol-mp').value) || 0,
            allow_late_submission: !!document.getElementById('pol-al').checked
          }
        });
        NP.toast(r.message, 'success');
      } catch (err) { NP.toast(err.message, 'error'); }
    };
    document.getElementById('btn-pol-save-me').onclick = () => doSave('teacher');
    const bSch = document.getElementById('btn-pol-save-sch'); if (bSch) bSch.onclick = () => doSave('school');
  }

  // ===================================================================
  // 5. PHÍA HỌC SINH: LÀM BÀI TẬP TƯƠNG TÁC 4 PHẦN + 3 NÚT NỘP DI ĐỘNG + XEM BÚT ĐỎ
  // ===================================================================
  async function renderStudentHomeworkTab(container, subjectName) {
    if (!container) return;
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Bài tập môn ${NP.esc(subjectName)}...</p></div></div>`;
    let data = { tasks: [], submissions: [], my_stats: {} };
    try {
      data = await NP.rpc('rpc_hw81_get_student_hub', { p_token: NP.state.session.token, p_subject_name: subjectName }, 12000);
    } catch (err) {
      container.innerHTML = `<div class="card"><div class="empty-state"><p>${NP.esc(err.message)}</p></div></div>`;
      return;
    }

    const tasks = data.tasks || [], subs = data.submissions || [], st = data.my_stats || {};

    container.innerHTML = `
      <div class="info-banner teal" style="margin-bottom:10px; justify-content:space-between; flex-wrap:wrap; gap:6px;">
        <div><strong>Thành tích nộp bài của em:</strong> <span class="v832-dot is-green"></span> Nộp sớm: <strong>${st.early || 0}</strong> · <span class="v832-dot is-blue"></span> Đúng hạn: <strong>${st.on_time || 0}</strong> · <span class="v832-dot is-orange"></span> Trễ: <strong>${st.late || 0}</strong></div>
        <span style="font-size:11.5px;">Nộp sớm tích lũy điểm cộng ĐĐGtx!</span>
      </div>

      ${!tasks.length ? `<div class="card"><div class="empty-state" style="padding:24px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có bài tập mới nào cho môn <strong>${NP.esc(subjectName)}</strong>.</p></div></div>` : `
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${tasks.map((tk) => {
            const mySub = subs.find((s) => s.task_id === tk.id);
            const hasQs = Array.isArray(tk.questions_json) && tk.questions_json.length > 0;
            const pastDue = tk.due_at && new Date(tk.due_at) < new Date();
            const tm = mySub ? timingLabel(mySub.timing_status || 'on_time') : null;
            return `<div class="card ${mySub ? 'v78-contest-card is-done' : ''}">
              <div class="card-body" style="padding:12px 14px;">
                <div style="display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap; margin-bottom:5px;">
                  <div style="display:flex; gap:5px; flex-wrap:wrap;">
                    <span class="badge ${pastDue ? 'badge-warm' : 'badge-teal'}">${tk.due_at ? `Hạn: ${fmtDateTimeVn(tk.due_at)}` : 'Bài tập luyện tập'}</span>
                    ${hasQs ? `<span class="badge badge-gray">${tk.questions_json.length} câu tương tác</span>` : ''}
                  </div>
                  ${mySub ? `<span class="badge ${tm.badge}">✓ ${tm.txt}${mySub.score != null ? ` · ${fmtVn(mySub.score)}đ` : ''}</span>` : `<span class="badge badge-danger">${pastDue ? 'Quá hạn (Vẫn nộp được)' : 'Chưa nộp'}</span>`}
                </div>
                <div style="font-size:15px; font-weight:900;">${NP.esc(tk.title)}</div>
                ${tk.rich_content_html ? `<div class="v81-stu-rich">${tk.rich_content_html}</div>` : (tk.description ? `<div style="font-size:12.6px; color:var(--text-sub); margin-top:4px;">${NP.esc(tk.description)}</div>` : '')}
                ${mySub?.psych_note ? `<div class="v81-psych-pill">${NP.icon('heart', 'ico-xs')} <strong>Lời nhắn của Thầy/Cô:</strong> ${NP.esc(mySub.psych_note)}${Number(mySub.tx_adjustment) !== 0 ? ` <strong>(${Number(mySub.tx_adjustment) > 0 ? '+' : ''}${fmtVn(mySub.tx_adjustment)}đ TX)</strong>` : ''}</div>` : ''}

                <div style="display:flex; gap:7px; flex-wrap:wrap; margin-top:10px;">
                  ${tk.has_attachment ? `<button type="button" class="btn btn-outline btn-sm" data-s81-att="${tk.id}">${NP.icon('fileText', 'ico-xs')} Xem đề đính kèm</button>` : ''}
                  <button type="button" class="btn btn-primary btn-sm" data-s81-do="${tk.id}">
                    ${hasQs ? (NP.icon('edit', 'ico-xs') + (mySub ? ' Xem / Làm lại bài' : ' Làm bài &amp; Nộp ngay')) : (NP.icon('camera', 'ico-xs') + (mySub ? ' Nộp bổ sung' : ' Chụp ảnh / Tải bài nộp'))}
                  </button>
                  ${mySub && (mySub.drive_file_id || (mySub.annotations_json || []).length) ? `<button type="button" class="btn btn-soft btn-sm" data-s81-red="${mySub.id}">${NP.icon('penTool', 'ico-xs')} Xem bài chấm bút đỏ</button>` : ''}
                  ${mySub && tk.answers_published && tk.answer_key_json ? `<button type="button" class="btn btn-soft btn-sm" data-s81-key="${tk.id}">${NP.icon('bookOpen', 'ico-xs')} Đáp án &amp; Lời giải</button>` : ''}
                </div>
              </div>
            </div>`;
          }).join('')}
        </div>`}`;

    container.querySelectorAll('[data-s81-att]').forEach((b) => { b.onclick = () => { const tk = tasks.find((x) => x.id === b.dataset.s81Att); if (tk) openTaskAttachmentViewer(tk); }; });
    container.querySelectorAll('[data-s81-do]').forEach((b) => { b.onclick = () => { const tk = tasks.find((x) => x.id === b.dataset.s81Do); if (tk) openStudentSolveModal(tk, subs.find((s) => s.task_id === tk.id), () => renderStudentHomeworkTab(container, subjectName)); }; });
    container.querySelectorAll('[data-s81-red]').forEach((b) => { b.onclick = () => { const sub = subs.find((x) => x.id === b.dataset.s81Red); const tk = tasks.find((x) => x.id === sub?.task_id); if (sub) openRedPenGradingModal(sub, tk, false); }; });
    container.querySelectorAll('[data-s81-key]').forEach((b) => {
      b.onclick = () => {
        const tk = tasks.find((x) => x.id === b.dataset.s81Key);
        if (!tk || !tk.answer_key_json) return;
        NP.openModal({
          title: `Đáp án & Lời giải chi tiết · ${tk.title}`, icon: 'check', size: 'lg',
          bodyHtml: (tk.questions_json || []).map((q) => {
            const ak = tk.answer_key_json[q.id] || {};
            return `<div class="v81-q-preview" style="margin-bottom:8px;">
              <div><strong>${NP.esc(q.prompt)}</strong></div>
              <div style="color:#059669; font-weight:800; margin-top:4px;">✓ Đáp án đúng: ${q.type === 'true_false' ? Object.entries(ak.tf || {}).map(([k, v]) => `${k}:${v === 'true' ? 'Đúng' : 'Sai'}`).join(' · ') : NP.esc(ak.correct || '—')}</div>
              ${ak.explanation ? `<div style="font-size:12.4px; color:var(--text-sub); margin-top:3px;">Lời giải: ${NP.esc(ak.explanation)}</div>` : ''}
            </div>`;
          }).join(''),
          footerHtml: `<button type="button" class="btn btn-primary btn-sm" onclick="window.NP.closeModal()">Đã hiểu</button>`
        });
      };
    });
  }

  function openStudentSolveModal(tk, oldSub, onDone) {
    const qs = Array.isArray(tk.questions_json) ? tk.questions_json : [];
    const ans = JSON.parse(JSON.stringify(oldSub?.answers_json || {}));
    let pickedFile = null;

    NP.openModal({
      title: `Làm & Nộp bài · ${tk.title}`, icon: 'edit', size: 'lg',
      bodyHtml: `
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${qs.map((q, qi) => {
            const cur = ans[q.id] || {};
            const svg = sanitizeSvg2d(q.svg_2d);
            return `<div class="v81-q-preview">
              <div style="font-size:13.8px; font-weight:800; line-height:1.4;">${NP.esc(q.prompt)} <span class="badge badge-gray" style="font-size:10px;">${fmtVn(q.points)}đ</span></div>
              ${svg ? `<div class="v81-svg2d-box">${svg}</div>` : ''}
              ${q.type === 'mcq' && q.options ? `
                <div class="v81-mcq-opts" data-qid="${NP.esc(q.id)}">
                  ${Object.entries(q.options).map(([k, v]) => `<button type="button" class="v81-mcq-btn ${cur.choice === k ? 'active' : ''}" data-choice="${k}"><strong>${k}</strong><span>${NP.esc(v)}</span></button>`).join('')}
                </div>` : ''}
              ${q.type === 'true_false' && q.statements ? `
                <div style="display:flex; flex-direction:column; gap:6px; margin-top:7px;" data-tf-qid="${NP.esc(q.id)}">
                  ${Object.entries(q.statements).map(([k, v]) => `
                    <div class="v81-tf-row">
                      <div style="flex:1; font-size:12.6px;"><strong>${k})</strong> ${NP.esc(v)}</div>
                      <div style="display:flex; gap:4px;">
                        <button type="button" class="v81-tf-btn ${cur[k] === 'true' ? 'active' : ''}" data-tfk="${k}" data-tfv="true">Đúng</button>
                        <button type="button" class="v81-tf-btn ${cur[k] === 'false' ? 'active' : ''}" data-tfk="${k}" data-tfv="false">Sai</button>
                      </div>
                    </div>`).join('')}
                </div>` : ''}
              ${q.type === 'short_answer' ? `<input class="form-control v81-sh-inp" data-sh-qid="${NP.esc(q.id)}" value="${NP.esc(cur.text || '')}" placeholder="Nhập đáp số${q.unit_hint ? ` (${q.unit_hint})` : ''}..." style="margin-top:6px;" />` : ''}
              ${q.type === 'essay' ? `<textarea class="form-control v81-es-inp" data-es-qid="${NP.esc(q.id)}" rows="3" placeholder="Gõ lời giải tự luận (hoặc chụp ảnh vở bên dưới)..." style="margin-top:6px;">${NP.esc(cur.text || '')}</textarea>` : ''}
            </div>`;
          }).join('')}

          <div class="card" style="background:var(--bg-main);">
            <div class="card-body" style="padding:10px;">
              <div style="font-size:12.5px; font-weight:800; margin-bottom:7px;">${NP.icon('paperclip', 'ico-xs')} Đính kèm ảnh chụp vở / PDF / Word / Tệp mọi định dạng (tối ưu điện thoại):</div>
              <div class="v80-mob-upload-bar">
                <button type="button" class="btn btn-primary btn-sm" id="btn-m81-cam">${NP.icon('camera', 'ico-sm')} Chụp ảnh vở</button>
                <button type="button" class="btn btn-soft btn-sm" id="btn-m81-gal">${NP.icon('upload', 'ico-sm')} Chọn ảnh Thư viện</button>
                <button type="button" class="btn btn-outline btn-sm" id="btn-m81-any">${NP.icon('fileText', 'ico-sm')} Tệp mọi định dạng</button>
                <input id="m81-cam" type="file" accept="image/*" capture="environment" style="display:none;" />
                <input id="m81-gal" type="file" accept="image/*" style="display:none;" />
                <input id="m81-any" type="file" accept="*/*" style="display:none;" />
              </div>
              <div id="m81-fpill" style="font-size:12px; color:#059669; font-weight:800;"></div>
              <input id="m81-note" class="form-control" style="margin-top:6px;" value="${NP.esc(oldSub?.student_note || '')}" placeholder="Lời nhắn gửi Thầy/Cô (tùy chọn)..." />
            </div>
          </div>
          <div id="m81-st"></div>
        </div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button><button type="button" class="btn btn-primary btn-sm" id="btn-m81-submit">${NP.icon('check', 'ico-sm')} Nộp bài ngay</button>`
    });

    document.querySelectorAll('.v81-mcq-opts').forEach((grp) => {
      const qid = grp.dataset.qid;
      grp.querySelectorAll('[data-choice]').forEach((b) => {
        b.onclick = () => {
          ans[qid] = { choice: b.dataset.choice };
          grp.querySelectorAll('[data-choice]').forEach((x) => x.classList.toggle('active', x === b));
        };
      });
    });
    document.querySelectorAll('[data-tf-qid]').forEach((grp) => {
      const qid = grp.dataset.tfQid;
      grp.querySelectorAll('[data-tfk]').forEach((b) => {
        b.onclick = () => {
          if (!ans[qid]) ans[qid] = {};
          ans[qid][b.dataset.tfk] = b.dataset.tfv;
          grp.querySelectorAll(`[data-tfk="${b.dataset.tfk}"]`).forEach((x) => x.classList.toggle('active', x === b));
        };
      });
    });

    const pickF = (f) => { if (!f) return; pickedFile = f; document.getElementById('m81-fpill').textContent = `✓ Đã chọn tệp: ${f.name}`; };
    document.getElementById('btn-m81-cam').onclick = () => document.getElementById('m81-cam').click();
    document.getElementById('btn-m81-gal').onclick = () => document.getElementById('m81-gal').click();
    document.getElementById('btn-m81-any').onclick = () => document.getElementById('m81-any').click();
    ['m81-cam', 'm81-gal', 'm81-any'].forEach((id) => { document.getElementById(id).onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; pickF(f); }; });

    document.getElementById('btn-m81-submit').onclick = async () => {
      document.querySelectorAll('.v81-sh-inp').forEach((el) => { ans[el.dataset.shQid] = { text: el.value.trim() }; });
      document.querySelectorAll('.v81-es-inp').forEach((el) => { ans[el.dataset.esQid] = { text: el.value.trim() }; });

      const btn = document.getElementById('btn-m81-submit'), stBox = document.getElementById('m81-st');
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang nộp &amp; chấm tự động...`;
      try {
        let driveId = '', fName = '', fMime = '', fSize = 0, vOwner = null;
        if (pickedFile) {
          stBox.innerHTML = `<div class="info-banner teal">Đang nén &amp; đẩy bài lên Google Drive Private...</div>`;
          const [prep, upTk] = await Promise.all([
            compressOrReadFile(pickedFile),
            NP.rpc('rpc_student_prepare_homework_upload', { p_token: NP.state.session.token, p_subject_name: tk.subject_name, p_task_id: tk.id }, 12000)
          ]);
          const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
          const upResp = await fetch(upTk.upload_url, {
            method: 'POST', mode: 'cors', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'upload_homework_file', studentVnedu: upTk.student_vnedu, exp: upTk.exp, sig: upTk.sig, folderPath: upTk.folder_path, fileName: `${upTk.class_code}_${upTk.student_vnedu}_${stamp}_${prep.fileName}`, mimeType: prep.mimeType, base64Data: prep.base64Data })
          });
          const j = await upResp.json();
          if (!j || !j.ok || !j.fileId) throw new Error(j?.error || 'Lỗi tải file lên Google Drive.');
          driveId = j.fileId; fName = j.fileName || prep.fileName; fMime = prep.mimeType; fSize = prep.size; vOwner = upTk.vault_owner_teacher_id;
        }
        const res = await NP.rpc('rpc_hw81_student_submit', {
          p_token: NP.state.session.token,
          p_payload: {
            task_id: tk.id, subject_name: tk.subject_name, teacher_id: tk.teacher_id, teacher_name: tk.teacher_name,
            answers_json: ans, drive_file_id: driveId, file_name: fName, mime_type: fMime, file_size_bytes: fSize,
            vault_owner_teacher_id: vOwner, student_note: document.getElementById('m81-note').value.trim()
          }
        }, 16000);
        NP.closeModal();
        NP.toast(res.message || 'Đã nộp bài tập thành công!', 'success');
        if (typeof onDone === 'function') onDone();
      } catch (err) {
        stBox.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`;
        btn.disabled = false; btn.textContent = 'Nộp bài ngay';
      }
    };
  }

  // Nâng cấp trực tiếp NP.HomeworkVnedu để toàn hệ thống tự dùng Siêu Phân hệ V8.1 Pro!
  if (NP.HomeworkVnedu) {
    NP.HomeworkVnedu.renderTeacherHomeworkConsole = renderTeacherHomeworkConsole;
    NP.HomeworkVnedu.renderStudentHomeworkTab = renderStudentHomeworkTab;
    NP.HomeworkVnedu.openHomeworkFileViewer = (sub, allowRev, onRev) => openRedPenGradingModal(sub, null, allowRev, onRev);
  }
  NP.HomeworkProV81 = {
    version: 'V8.5', state: H81,
    renderTeacherHomeworkConsole, renderStudentHomeworkTab,
    openRedPenGradingModal, openTaskAttachmentViewer
  };
})();
