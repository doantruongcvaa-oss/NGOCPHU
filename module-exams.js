// =====================================================================
// THẦY PHÚ VẬT LÝ — ĐỢT 3.2: module-exams.js (V3)
// - Kho đề & Trình biên tập chuẩn Công văn 7991 (linh hoạt 4 phần I–IV)
// - Tải file Word mẫu (.docx thật) + Kéo thả .docx tự bóc tách đáp án & lời giải
// - Xem trước & Sửa đáp án chi tiết song song Code | Công thức (KaTeX live)
// - Chia điểm nhanh tự động P1/P3/P4 + Lưu & áp dụng thang % Phần II (Đúng/Sai)
// - Cấu hình chế độ 1 câu/màn hình, ngưỡng tự thu bài & Liên kết Google Drive
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  let parserPromise = null;
  function ensureDocxParser() {
    if (NP.DocxParser) return Promise.resolve(NP.DocxParser);
    if (parserPromise) return parserPromise;
    parserPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'docx-parser.js?v=5.1';
      s.onload = () => (NP.DocxParser ? resolve(NP.DocxParser) : reject(new Error('Không khởi tạo được docx-parser.js.')));
      s.onerror = () => reject(new Error('Chưa tìm thấy docx-parser.js trên GitHub.'));
      document.head.appendChild(s);
    });
    return parserPromise;
  }
  ensureDocxParser().catch(() => {});

  const MOD = {
    view: 'list',
    editorTab: 'import',
    exams: [],
    currentExam: null,
    questions: [],
    warnings: [],
    search: '',
    showAllExplanations: true,
    container: null
  };

  function getDefaultTfScale() {
    const uScale = NP.state?.session?.user?.default_tf_scale;
    if (uScale && typeof uScale === 'object' && uScale['4'] !== undefined) {
      return Object.assign({ mode: 'custom', '1': 10, '2': 25, '3': 50, '4': 100 }, uScale);
    }
    return { mode: 'progressive', '1': 10, '2': 25, '3': 50, '4': 100 };
  }

  function defaultExamObj() {
    const u = NP.state?.session?.user || {};
    const allClassIds = (NP.state.classes || []).map((c) => c.id);
    return {
      id: null,
      title: '',
      description: '',
      short_code: '',
      subject: u.subject_specialty || 'Vật lí',
      grade: 12,
      purpose: 'Kiểm tra thường xuyên lần 1',
      status: 'draft',
      duration_minutes: 45,
      starts_at: '',
      ends_at: '',
      grace_period_seconds: 30,
      close_time_policy: 'hard_close',
      max_attempts: 1,
      access_scope: 'by_class',
      target_class_ids: allClassIds,
      exam_password: '',
      shuffle_questions: true,
      shuffle_options: true,
      keep_sections_fixed: true,
      score_policy: 'after_submit',
      answer_policy: 'after_all_or_close',
      min_score_to_reveal: '',
      hide_wrong_answer_key: false,
      exam_mode: 'full_paper',
      max_violations_auto_submit: 0,
      structure_config: { parts: ['I', 'II', 'III'], p1_total: 4.5, p2_total: 4.0, p3_total: 1.5, p4_total: 0 },
      essay_key_drive_url: u.google_drive_folder_url || '',
      export_sheet_url: '',
      true_false_scale: getDefaultTfScale(),
      anti_cheat_config: {
        monitor_enabled: true,
        require_fullscreen: true,
        watermark: true,
        single_session: true,
        computer_lab_auto_logout: false
      },
      display_config: {
        header_note: '',
        reset_numbering_per_section: true,
        show_physics_constants: true
      }
    };
  }

  function toLocalInputDT(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function fromLocalInputDT(val) {
    if (!val) return null;
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }

  function getShareUrl(shortCode) {
    const base = window.location.href.split('#')[0].split('?')[0];
    return `${base}#/thi/${shortCode}`;
  }

  function hasValidKey(q) {
    if (NP.DocxParser?.hasValidKey) return NP.DocxParser.hasValidKey(q);
    if (q.q_type === 'essay') return true;
    if (q.q_type === 'mcq') return !!(q.correct_answer?.correct);
    if (q.q_type === 'multi_select') return Array.isArray(q.correct_answer?.correct) && q.correct_answer.correct.length > 0;
    if (q.q_type === 'true_false') return Object.keys(q.correct_answer || {}).length >= (q.options || []).length && (q.options || []).length > 0;
    if (q.q_type === 'short_answer') return Array.isArray(q.correct_answer?.accepted) && q.correct_answer.accepted.length > 0;
    return false;
  }

  function renderHtml(md) {
    return NP.renderContentHtml ? NP.renderContentHtml(md) : NP.esc(md || '').replace(/\n/g, '<br/>');
  }

  function mcqCols(opts) {
    return NP.detectMcqCols ? NP.detectMcqCols(opts) : 'cols-2';
  }

  function handleDownloadSamplePdf() {
    const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Mẫu đề thi chuẩn CV 7991 — Ngọc Phú Physics</title>
    <style>
      @page { size: A4; margin: 16mm 18mm; }
      body { font-family: "Times New Roman", serif; font-size: 13pt; line-height: 1.48; color: #0f172a; margin: 0; }
      .hdr { display: flex; justify-content: space-between; border-bottom: 2px solid #0f4c5c; padding-bottom: 8px; margin-bottom: 12px; }
      .hdr h2 { margin: 0; font-size: 14pt; text-transform: uppercase; color: #0f4c5c; }
      .sec { font-weight: bold; color: #0f4c5c; margin: 12px 0 6px; text-transform: uppercase; font-size: 12.5pt; }
      .q { margin: 6px 0; }
      .opts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px 10px; margin: 3px 0 6px 14px; }
      .note { background: #f0fdfa; border: 1px solid #99f6e4; border-left: 4px solid #07a4b5; padding: 8px 10px; font-size: 11.5pt; margin-bottom: 12px; }
      table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 11.5pt; }
      th, td { border: 1px solid #475569; padding: 5px 8px; vertical-align: top; }
      th { background: #e2f2f5; text-align: center; }
    </style></head><body>
      <div class="hdr">
        <div><strong>TRƯỜNG THPT CHU VĂN AN A</strong><br/>MẪU ĐỀ KIỂM TRA CHUẨN CV 7991</div>
        <div style="text-align:right;"><h2>NGỌC PHÚ PHYSICS</h2><span>Mẫu nhập đề Word (.docx) → Hệ thống</span></div>
      </div>
      <div class="note"><strong>Quy tắc vàng để hệ thống tự bóc tách 100%:</strong> Soạn đề sạch bằng Word (<code>.docx</code>) gồm 3 phần (Phần I, Phần II, Phần III) và đặt <strong>Bảng Đáp án &amp; Lời giải 3 cột</strong> ở cuối tài liệu như mẫu bên dưới.</div>
      <div class="sec">PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn</div>
      <div class="q"><strong>Câu 1.</strong> Đơn vị đo cường độ dòng điện trong hệ SI là:</div>
      <div class="opts"><div>A. Vôn (V).</div><div>B. Ampe (A).</div><div>C. Ôm (Ω).</div><div>D. Oát (W).</div></div>
      <div class="q"><strong>Câu 2.</strong> Công thức tính công của lực điện khi điện tích q dịch chuyển trong điện trường đều E là:</div>
      <div class="opts"><div>A. A = qEd.</div><div>B. A = qE/d.</div><div>C. A = Ed/q.</div><div>D. A = q/Ed.</div></div>
      <div class="sec">PHẦN II. Câu trắc nghiệm đúng sai</div>
      <div class="q"><strong>Câu 1.</strong> Xét một chất điểm dao động điều hòa với phương trình x = 4cos(2πt) (cm):<br/>
        a) Biên độ dao động của chất điểm là 4 cm.<br/>
        b) Chu kì dao động của chất điểm là 2 s.<br/>
        c) Tần số dao động bằng 1 Hz.<br/>
        d) Tại t = 0 chất điểm đang ở vị trí biên dương.
      </div>
      <div class="sec">PHẦN III. Câu trắc nghiệm trả lời ngắn</div>
      <div class="q"><strong>Câu 1.</strong> Một vật rơi tự do từ độ cao 20 m (g = 10 m/s²). Thời gian rơi của vật bằng bao nhiêu giây?</div>
      <div class="sec">BẢNG ĐÁP ÁN &amp; HƯỚNG DẪN GIẢI (3 CỘT CHUẨN)</div>
      <table>
        <thead><tr><th style="width:16%;">Câu</th><th style="width:20%;">Đáp án</th><th>Hướng dẫn giải chi tiết</th></tr></thead>
        <tbody>
          <tr><td style="text-align:center;">Phần I - Câu 1</td><td style="text-align:center;"><strong>B</strong></td><td>Trong hệ đo lường quốc tế SI, cường độ dòng điện có đơn vị là Ampe (A).</td></tr>
          <tr><td style="text-align:center;">Phần I - Câu 2</td><td style="text-align:center;"><strong>A</strong></td><td>Công của lực điện trường đều được tính theo công thức A = qEd.</td></tr>
          <tr><td style="text-align:center;">Phần II - Câu 1</td><td style="text-align:center;"><strong>Đ - S - Đ - Đ</strong></td><td>a) A = 4 cm (Đ); b) T = 2π/2π = 1 s (S); c) f = 1/T = 1 Hz (Đ); d) x(0) = +4 cm (Đ).</td></tr>
          <tr><td style="text-align:center;">Phần III - Câu 1</td><td style="text-align:center;"><strong>2</strong></td><td>Áp dụng t = √(2h/g) = √(40/10) = 2 (s).</td></tr>
        </tbody>
      </table>
    </body></html>`;
    if (window.NP_V35_UI?.printCleanHtml) {
      window.NP_V35_UI.printCleanHtml(html, 'MauDeThi_CV7991_NgocPhu');
    } else {
      const w = window.open('', '_blank');
      if (w) { w.document.write(html); w.document.close(); setTimeout(() => w.print(), 300); }
    }
    NP.toast('Đã mở bản mẫu PDF chuẩn CV 7991 — chọn "Lưu thành PDF" hoặc in trực tiếp!', 'success');
  }

  function openSampleFormatPicker() {
    NP.openModal({
      title: 'Tải file đề mẫu chuẩn',
      icon: 'download',
      size: 'sm',
      bodyHtml: `
        <div style="font-size:13px; color:var(--text-sub); margin-bottom:12px; line-height:1.45;">
          Chọn định dạng file mẫu đề kiểm tra chuẩn <strong>Công văn 7991</strong> (đủ Phần I, II, III và bảng đáp án 3 cột):
        </div>
        <div style="display:flex; flex-direction:column; gap:8px;">
          <button type="button" class="btn btn-primary btn-block" id="btn-smp-pick-docx" style="justify-content:flex-start;">
            ${NP.icon('fileText', 'ico-sm')} <span><strong>File Word mẫu (.docx)</strong> — Mở bằng Word soạn đề &amp; nạp trực tiếp</span>
          </button>
          <button type="button" class="btn btn-soft btn-block" id="btn-smp-pick-pdf" style="justify-content:flex-start;">
            ${NP.icon('printer', 'ico-sm')} <span><strong>File PDF mẫu (.pdf)</strong> — Xem nhanh / Lưu PDF hướng dẫn quy cách</span>
          </button>
        </div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });
    document.getElementById('btn-smp-pick-docx').onclick = () => { NP.closeModal(); handleDownloadSampleDocx(); };
    document.getElementById('btn-smp-pick-pdf').onclick = () => { NP.closeModal(); handleDownloadSamplePdf(); };
  }

  async function handleDownloadSampleDocx() {
    try {
      const parser = await ensureDocxParser();
      await parser.downloadSampleDocx();
      NP.toast('Đã tải file Word mẫu chuẩn (.docx)! Mở bằng Word để soạn theo mẫu.', 'success');
    } catch (err) {
      NP.toast(err.message, 'error');
    }
  }

  async function loadExamList() {
    const res = await NP.rpc('rpc_teacher_list_exams', { p_token: NP.state.session.token });
    MOD.exams = res.exams || [];
  }

  // ===================================================================
  // 1. ĐIỂM VÀO CHÍNH & DANH SÁCH KHO ĐỀ
  // ===================================================================
  async function render(container) {
    MOD.container = container;
    if (MOD.view === 'editor' && MOD.currentExam) {
      await ensureDocxParser().catch((e) => NP.toast(e.message, 'warn'));
      renderExamEditor(container);
      return;
    }
    NP.setGhostFooterActions('');
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 12px;"></div><p>Đang tải kho đề thi...</p></div></div>`;
    try {
      await Promise.all([loadExamList(), ensureDocxParser().catch(() => {})]);
      renderExamList(container);
    } catch (err) {
      NP.toast(err.message, 'error');
    }
  }

  function renderExamList(container) {
    const pubCount = MOD.exams.filter((e) => e.status === 'published').length;
    const totalSub = MOD.exams.reduce((acc, e) => acc + Number(e.submitted_count || 0), 0);

    container.innerHTML = `
      <div class="v53-hero-banner">
        <div class="v53-hb-main">
          <div class="v53-hb-ico">${NP.icon('fileText', 'ico-lg')}</div>
          <div>
            <h1 class="v53-hb-title">Kho đề &amp; Kiểm tra trực tuyến</h1>
            <p class="v53-hb-sub">Nạp đề Word (.docx) sạch + bảng đáp án 3 cột • Tự động nhận công thức, ảnh &amp; lời giải chi tiết.</p>
          </div>
        </div>
        <div class="v53-hb-acts">
          <button type="button" class="btn btn-soft btn-sm" id="btn-dl-sample-list">${NP.icon('download', 'ico-sm')} Tải file mẫu</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-create-new-exam">${NP.icon('plus', 'ico-sm')} Tạo đề thi mới</button>
        </div>
      </div>

      <div class="v53-inline-stats">
        <div class="v53-is-card">
          <div class="v53-is-top">
            <span class="v53-is-ico teal">${NP.icon('fileText', 'ico-sm')}</span>
            <strong class="v53-is-num">${MOD.exams.length}</strong>
          </div>
          <div class="v53-is-lbl">Tổng số đề trong kho</div>
        </div>
        <div class="v53-is-card">
          <div class="v53-is-top">
            <span class="v53-is-ico success">${NP.icon('check', 'ico-sm')}</span>
            <strong class="v53-is-num">${pubCount}</strong>
          </div>
          <div class="v53-is-lbl">Đề đang xuất bản</div>
        </div>
        <div class="v53-is-card">
          <div class="v53-is-top">
            <span class="v53-is-ico warm">${NP.icon('users', 'ico-sm')}</span>
            <strong class="v53-is-num">${totalSub}</strong>
          </div>
          <div class="v53-is-lbl">Lượt học sinh nộp bài</div>
        </div>
      </div>

      <div class="toolbar">
        <div class="input-with-icon search-box">
          <span class="left-ico">${NP.icon('search', 'ico-sm')}</span>
          <input id="exam-search-inp" class="form-control has-left" value="${NP.esc(MOD.search)}" placeholder="Tìm tên đề thi, môn hoặc mã đề..." />
        </div>
        <button class="btn btn-outline btn-sm" id="btn-reload-exams">${NP.icon('refresh', 'ico-sm')} Làm mới</button>
      </div>

      <div id="exam-list-grid"></div>
    `;

    const startNew = () => {
      MOD.currentExam = defaultExamObj();
      MOD.questions = [];
      MOD.warnings = [];
      MOD.editorTab = 'import';
      MOD.view = 'editor';
      renderExamEditor(container);
    };

    document.getElementById('btn-dl-sample-list').onclick = openSampleFormatPicker;
    document.getElementById('btn-create-new-exam').onclick = startNew;
    document.getElementById('btn-reload-exams').onclick = () => render(container);
    document.getElementById('exam-search-inp').oninput = (e) => {
      MOD.search = e.target.value;
      renderExamCards(container, startNew);
    };

    NP.setGhostFooterActions(`
      <button type="button" class="btn btn-primary btn-sm" id="ghost-new-ex">${NP.icon('plus', 'ico-sm')} Tạo đề mới</button>
      <button type="button" class="btn btn-soft btn-sm" id="ghost-dl-smp">${NP.icon('download', 'ico-sm')} Tải file mẫu</button>
    `);
    document.getElementById('ghost-new-ex').onclick = startNew;
    document.getElementById('ghost-dl-smp').onclick = openSampleFormatPicker;

    renderExamCards(container, startNew);
  }

  function renderExamCards(container, startNew) {
    const grid = document.getElementById('exam-list-grid');
    if (!grid) return;
    const q = NP.removeAccents(MOD.search.trim());
    const list = MOD.exams.filter((e) => !q || NP.removeAccents(`${e.title} ${e.short_code} ${e.subject} ${e.purpose || ''}`).includes(q));

    if (!list.length) {
      grid.innerHTML = `<div class="card"><div class="empty-state">
        <div class="empty-ico">${NP.icon('upload', 'ico-lg')}</div>
        <h3>${MOD.exams.length === 0 ? 'Chưa có đề thi nào' : 'Không tìm thấy đề phù hợp'}</h3>
        <p>Tải <strong>File mẫu (.docx)</strong> có sẵn 3 phần I–II–III + bảng đáp án giải thích 3 cột để soạn, rồi kéo thả lên hệ thống.</p>
        <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
          <button class="btn btn-soft" id="btn-empty-sample">${NP.icon('download', 'ico-sm')} Tải file mẫu</button>
          <button class="btn btn-primary" id="btn-empty-new">${NP.icon('plus', 'ico-sm')} Tạo đề thi mới</button>
        </div>
      </div></div>`;
      const s = document.getElementById('btn-empty-sample'); if (s) s.onclick = handleDownloadSampleDocx;
      const n = document.getElementById('btn-empty-new'); if (n) n.onclick = startNew;
      return;
    }

    grid.innerHTML = `<div class="exam-card-grid">${list.map((ex) => {
      const isPub = ex.status === 'published';
      const clsText = ex.access_scope === 'all_students' ? 'Tất cả học sinh' : (ex.target_class_codes?.length ? ex.target_class_codes.join(', ') : 'Chưa chọn lớp');
      const ptsFmt = Number(ex.total_points || 0).toFixed(2).replace(/\.00$/, '');
      return `<div class="exam-card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            <span class="badge ${isPub ? 'badge-success' : 'badge-warm'}">${isPub ? 'Đã xuất bản' : 'Bản nháp'}</span>
            ${ex.exam_mode === 'one_by_one_locked' ? `<span class="badge badge-teal">1 câu/màn hình</span>` : ''}
          </div>
          <span class="code-mono" style="font-size:12px; color:var(--text-muted);">Mã: ${NP.esc(ex.short_code)}</span>
        </div>
        <div>
          <h3 style="font-size:15.5px; font-weight:800; margin-bottom:4px;">${NP.esc(ex.title)}</h3>
          <div style="font-size:12.5px; color:var(--text-sub);">${NP.esc(ex.subject)} • Khối ${ex.grade} • <strong>${ex.question_count} câu</strong> (${ptsFmt}đ) • ${ex.duration_minutes > 0 ? ex.duration_minutes + ' phút' : 'Tự do'}</div>
        </div>
        <div style="font-size:12px; color:var(--text-sub); background:var(--bg-main); padding:8px 10px; border-radius:9px; border:1px solid var(--border);">
          <div>Giao lớp: <strong>${NP.esc(clsText)}</strong></div>
          <div>Mở: ${NP.fmtDateTime(ex.starts_at)} • Khóa: ${NP.fmtDateTime(ex.ends_at)}</div>
          <div>Đã nộp: <strong>${ex.submitted_count}</strong> bài ${ex.in_progress_count > 0 ? `• <span style="color:var(--primary-hover); font-weight:700;"><span class="live-dot"></span> ${ex.in_progress_count} đang thi</span>` : ''}</div>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:auto; padding-top:4px;">
          <button class="btn btn-soft btn-sm" data-ex-edit="${ex.id}">${NP.icon('edit', 'ico-sm')} Sửa</button>
          ${isPub ? `<button class="btn btn-primary btn-sm" data-ex-share="${ex.id}">${NP.icon('qr', 'ico-sm')} Link &amp; QR</button>` : ''}
          <button class="btn btn-outline btn-sm" data-ex-monitor="${ex.id}">${NP.icon('chart', 'ico-sm')} Điểm</button>
          <button class="btn-icon danger" style="margin-left:auto;" data-ex-del="${ex.id}" title="Xóa đề">${NP.icon('trash', 'ico-sm')}</button>
        </div>
      </div>`;
    }).join('')}</div>`;

    grid.querySelectorAll('[data-ex-edit]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          const res = await NP.rpc('rpc_teacher_get_exam_detail', { p_token: NP.state.session.token, p_exam_id: btn.dataset.exEdit });
          MOD.currentExam = Object.assign(defaultExamObj(), res.exam);
          MOD.questions = (res.questions || []).map((q) => ({
            ...q,
            options: Array.isArray(q.options) ? q.options : [],
            correct_answer: q.correct_answer || {}
          }));
          MOD.warnings = [];
          MOD.editorTab = 'questions';
          MOD.view = 'editor';
          renderExamEditor(container);
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });

    grid.querySelectorAll('[data-ex-share]').forEach((btn) => {
      btn.onclick = () => { const ex = MOD.exams.find((x) => x.id === btn.dataset.exShare); if (ex) openShareExamModal(ex); };
    });

    grid.querySelectorAll('[data-ex-monitor]').forEach((btn) => {
      btn.onclick = () => {
        NP.state.selectedMonitorExamId = btn.dataset.exMonitor;
        NP.state.teacherTab = 'monitor';
        NP.renderTeacherShell();
      };
    });

    grid.querySelectorAll('[data-ex-del]').forEach((btn) => {
      btn.onclick = async () => {
        const ex = MOD.exams.find((x) => x.id === btn.dataset.exDel);
        if (!ex || !confirm(`Xóa vĩnh viễn đề "${ex.title}" và toàn bộ bài làm của học sinh?`)) return;
        try {
          await NP.rpc('rpc_teacher_delete_exam', { p_token: NP.state.session.token, p_exam_id: ex.id });
          NP.toast('Đã xóa đề thi.', 'success');
          render(container);
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });
  }

  function openShareExamModal(ex) {
    const url = getShareUrl(ex.short_code);
    NP.openModal({
      title: `Link & Mã QR: ${ex.title}`, icon: 'qr',
      bodyHtml: `
        <div class="info-banner teal">${NP.icon('clock', 'ico-sm')}<div>Gửi link hoặc mã QR này vào nhóm lớp. Chưa tới giờ mở học sinh vào Phòng chờ đếm ngược; hết giờ tự động khóa đề.</div></div>
        <div class="form-group">
          <label class="form-label">Đường link gửi học sinh</label>
          <div style="display:flex; gap:8px;">
            <input id="share-url-inp" class="form-control code-mono" value="${NP.esc(url)}" readonly />
            <button class="btn btn-primary" id="btn-copy-share-url">${NP.icon('check', 'ico-sm')} Copy</button>
          </div>
          <p class="form-hint">Mã đề ngắn: <strong class="code-mono">${NP.esc(ex.short_code)}</strong></p>
        </div>
        <div style="text-align:center; padding:14px; background:var(--bg-main); border-radius:12px; border:1px solid var(--border);">
          <div id="np-qr-box" style="display:inline-block; padding:10px; background:#fff; border-radius:10px; border:1px solid var(--border);"></div>
          <div style="margin-top:10px;"><button class="btn btn-soft btn-sm" id="btn-dl-qr">${NP.icon('download', 'ico-sm')} Tải ảnh mã QR</button></div>
        </div>`,
      footerHtml: `<button class="btn btn-primary btn-sm" id="btn-open-tv-projector">${NP.icon('play', 'ico-sm')} Chiếu TV phòng thi</button><button class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });
    const qrBox = document.getElementById('np-qr-box');
    if (typeof window.QRCode !== 'undefined') new window.QRCode(qrBox, { text: url, width: 185, height: 185, colorDark: '#18223A', colorLight: '#ffffff' });
    document.getElementById('btn-copy-share-url').onclick = async () => {
      try { await navigator.clipboard.writeText(url); } catch (e) { document.getElementById('share-url-inp').select(); document.execCommand('copy'); }
      NP.toast('Đã sao chép đường link đề thi!', 'success');
    };
    document.getElementById('btn-dl-qr').onclick = () => {
      const c = qrBox.querySelector('canvas'), im = qrBox.querySelector('img');
      const d = c ? c.toDataURL('image/png') : (im ? im.src : null);
      if (!d) return;
      const a = document.createElement('a'); a.href = d; a.download = `QR_${ex.short_code}.png`; a.click();
    };
    const tvBtn = document.getElementById('btn-open-tv-projector');
    if (tvBtn) tvBtn.onclick = () => { NP.closeModal(); openClassroomProjector(ex); };
  }

  function openClassroomProjector(ex) {
    const old = document.getElementById('v46-tv-projector');
    if (old) old.remove();
    const url = getShareUrl(ex.short_code);
    const ov = document.createElement('div');
    ov.id = 'v46-tv-projector';
    ov.style.cssText = 'position:fixed;inset:0;z-index:480;background:radial-gradient(circle at 20% 20%,#0E4A66 0%,#091C30 60%,#050E1A 100%);color:#fff;display:flex;flex-direction:column;justify-content:space-between;padding:24px 28px;overflow:auto;';
    ov.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="width:50px;height:50px;border-radius:50%;overflow:hidden;border:2px solid rgba(245,200,96,0.7);">${NP.icon('logo')}</div>
          <div>
            <div style="font-size:13px;opacity:.8;letter-spacing:.08em;font-weight:700;">${NP.esc(NP.CONFIG.SCHOOL_NAME)}</div>
            <div style="font-size:22px;font-weight:900;">${NP.esc(ex.title)}</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span id="tv-live-clock" style="font-size:24px;font-weight:900;font-variant-numeric:tabular-nums;padding:6px 16px;border-radius:999px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.22);">--:--:--</span>
          <button type="button" id="tv-close-btn" class="btn btn-outline btn-sm" style="background:rgba(255,255,255,.15);color:#fff;border-color:rgba(255,255,255,.35);">Thoát chiếu (ESC)</button>
        </div>
      </div>

      <div style="display:flex;align-items:center;justify-content:center;gap:42px;flex-wrap:wrap;margin:auto 0;padding:18px 0;">
        <div style="background:#fff;padding:18px;border-radius:22px;box-shadow:0 24px 60px rgba(0,0,0,.45);text-align:center;">
          <div id="tv-big-qr" style="width:280px;height:280px;display:flex;align-items:center;justify-content:center;"></div>
          <div style="margin-top:10px;color:#0F2A3F;font-size:13.5px;font-weight:800;">Quét mã QR bằng Camera hoặc Zalo để vào thi</div>
        </div>
        <div style="max-width:440px;display:flex;flex-direction:column;gap:14px;">
          <div style="font-size:14px;opacity:.82;text-transform:uppercase;letter-spacing:.08em;font-weight:700;">Mã đề thi trực tuyến</div>
          <div style="font-size:52px;font-weight:900;letter-spacing:.12em;color:#FDE047;line-height:1;font-family:ui-monospace,monospace;">${NP.esc(ex.short_code)}</div>
          <div style="font-size:15px;opacity:.92;">Môn: <strong>${NP.esc(ex.subject || 'Vật lí')}</strong> • Khối <strong>${ex.grade || 12}</strong> • Thời gian: <strong>${ex.duration_minutes > 0 ? ex.duration_minutes + ' phút' : 'Tự do'}</strong></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:6px;">
            <div style="padding:14px 16px;border-radius:16px;background:rgba(34,211,238,.14);border:1px solid rgba(34,211,238,.38);">
              <div style="font-size:12px;opacity:.85;">Đang làm bài</div>
              <div id="tv-cnt-doing" style="font-size:34px;font-weight:900;color:#67E8F9;">${ex.in_progress_count || 0}</div>
            </div>
            <div style="padding:14px 16px;border-radius:16px;background:rgba(16,185,129,.16);border:1px solid rgba(52,211,153,.42);">
              <div style="font-size:12px;opacity:.85;">Đã nộp bài</div>
              <div id="tv-cnt-done" style="font-size:34px;font-weight:900;color:#6EE7B7;">${ex.submitted_count || 0}</div>
            </div>
          </div>
          <div style="font-size:12.5px;opacity:.75;">Mật khẩu mặc định học sinh: 8 số ngày sinh (ddmmyyyy) • Tự cập nhật số bài mỗi 12 giây</div>
        </div>
      </div>

      <div style="text-align:center;font-size:12.5px;opacity:.68;">${NP.esc(url)}</div>
    `;
    document.body.appendChild(ov);
    try { if (ov.requestFullscreen) ov.requestFullscreen().catch(() => {}); } catch (e) {}
    if (typeof window.QRCode !== 'undefined') {
      new window.QRCode(ov.querySelector('#tv-big-qr'), { text: url, width: 270, height: 270, colorDark: '#0F2A3F', colorLight: '#ffffff' });
    }
    const clkEl = ov.querySelector('#tv-live-clock');
    const tickClk = () => { if (clkEl) clkEl.textContent = new Date().toLocaleTimeString('vi-VN'); };
    tickClk();
    const clkTimer = setInterval(tickClk, 1000);
    const pollStats = async () => {
      try {
        const res = await NP.rpc('rpc_teacher_list_exams', { p_token: NP.state.session.token });
        const fresh = (res.exams || []).find((x) => x.id === ex.id);
        if (fresh) {
          const d1 = ov.querySelector('#tv-cnt-doing'), d2 = ov.querySelector('#tv-cnt-done');
          if (d1) d1.textContent = fresh.in_progress_count || 0;
          if (d2) d2.textContent = fresh.submitted_count || 0;
        }
      } catch (e) {}
    };
    pollStats();
    const pollTimer = setInterval(pollStats, 12000);
    const closeTv = () => {
      clearInterval(clkTimer); clearInterval(pollTimer);
      document.removeEventListener('keydown', onEsc);
      try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) {}
      ov.remove();
    };
    const onEsc = (e) => { if (e.key === 'Escape') closeTv(); };
    document.addEventListener('keydown', onEsc);
    ov.querySelector('#tv-close-btn').onclick = closeTv;
  }

  // ===================================================================
  // 2. TRÌNH BIÊN TẬP ĐỀ THI V3 (3 TAB + THANH HÀNH ĐỘNG NỔI 2 GIÂY)
  // ===================================================================
  function renderExamEditor(container) {
    const ex = MOD.currentExam;
    const missingCount = MOD.questions.filter((q) => !hasValidKey(q)).length;
    const totalPts = MOD.questions.reduce((s, q) => s + Number(q.points || 0), 0);

    container.innerHTML = `
      <div class="page-header">
        <div>
          <button class="btn btn-outline btn-sm" id="btn-back-exam-list" style="margin-bottom:8px;">← Kho đề</button>
          <h1 class="page-title">${ex.id ? `Biên tập: ${NP.esc(ex.title)}` : 'Soạn đề kiểm tra mới'}</h1>
          <p class="page-sub">
            <strong>${MOD.questions.length} câu hỏi</strong> • Tổng điểm: <strong>${totalPts.toFixed(2)}</strong>
            ${missingCount > 0 ? `• <span style="color:var(--danger); font-weight:800;">Thiếu ${missingCount} đáp án</span>` : '• <span style="color:var(--success); font-weight:800;">Đủ 100% đáp án</span>'}
          </p>
        </div>
        <div class="toolbar-right">
          ${ex.id ? `<button class="btn btn-soft btn-sm" id="btn-regrade-cur">${NP.icon('refresh', 'ico-sm')} Chấm lại hàng loạt</button>` : ''}
          <button class="btn btn-outline btn-sm" id="btn-preview-stu">${NP.icon('eye', 'ico-sm')} Xem thử</button>
          <button class="btn btn-outline btn-sm" id="btn-save-draft">Lưu nháp</button>
          <button class="btn btn-primary btn-sm" id="btn-publish-exam">${NP.icon('check', 'ico-sm')} Xuất bản đề</button>
        </div>
      </div>

      <div class="class-pills">
        <button class="class-pill ${MOD.editorTab === 'import' ? 'active' : ''}" data-etab="import">1. Kéo thả Word &amp; Bảng đáp án</button>
        <button class="class-pill ${MOD.editorTab === 'questions' ? 'active' : ''}" data-etab="questions">
          2. Biên tập, Lời giải &amp; Thang điểm (${MOD.questions.length})
          ${missingCount > 0 ? `<span class="pill-count" style="background:var(--danger); color:#fff;">! ${missingCount}</span>` : ''}
        </button>
        <button class="class-pill ${MOD.editorTab === 'settings' ? 'active' : ''}" data-etab="settings">3. Cấu hình Phòng thi &amp; Drive</button>
      </div>

      <div id="editor-tab-body"></div>
    `;

    // Thanh nổi chân trang 2 giây khi giáo viên cuộn trang soạn đề dài
    NP.setGhostFooterActions(`
      <button type="button" class="btn btn-outline btn-sm" style="color:#fff; background:transparent; border-color:rgba(255,255,255,0.35);" id="ghost-ed-draft">Lưu nháp</button>
      <button type="button" class="btn btn-primary btn-sm" id="ghost-ed-pub">${NP.icon('check', 'ico-sm')} Xuất bản đề</button>
      <button type="button" class="btn btn-soft btn-sm" id="ghost-ed-preview">${NP.icon('eye', 'ico-sm')} Xem thử</button>
    `);
    document.getElementById('ghost-ed-draft').onclick = () => saveCurrentExam('draft');
    document.getElementById('ghost-ed-pub').onclick = () => saveCurrentExam('published');
    document.getElementById('ghost-ed-preview').onclick = openTeacherPreviewModal;

    document.getElementById('btn-back-exam-list').onclick = () => { MOD.view = 'list'; render(container); };
    container.querySelectorAll('[data-etab]').forEach((b) => {
      b.onclick = () => {
        if (MOD.editorTab === 'settings') collectSettingsForm();
        MOD.editorTab = b.dataset.etab;
        renderExamEditor(container);
      };
    });
    document.getElementById('btn-preview-stu').onclick = openTeacherPreviewModal;
    document.getElementById('btn-save-draft').onclick = () => saveCurrentExam('draft');
    document.getElementById('btn-publish-exam').onclick = () => saveCurrentExam('published');

    const regradeBtn = document.getElementById('btn-regrade-cur');
    if (regradeBtn) {
      regradeBtn.onclick = async () => {
        if (!confirm('Chấm lại toàn bộ bài đã nộp theo đáp án và thang điểm vừa chỉnh sửa?')) return;
        try {
          const res = await NP.rpc('rpc_teacher_regrade_exam', { p_token: NP.state.session.token, p_exam_id: ex.id });
          NP.toast(`Đã chấm lại thành công ${res.regraded_count} bài làm!`, 'success');
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    }

    const body = document.getElementById('editor-tab-body');
    if (MOD.editorTab === 'import') renderImportTab(body);
    else if (MOD.editorTab === 'questions') renderQuestionsTab(body);
    else renderSettingsTab(body);
  }

  // --- TAB 1: KÉO THẢ WORD (.DOCX) + FILE MẪU THẬT + BẢNG ĐÁP ÁN NHANH ---
  async function processUploadedDocxFile(file) {
    const box = document.getElementById('docx-status-box');
    if (box) {
      box.style.display = 'block';
      box.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div id="docx-prog-txt">Đang đọc file Word (.docx)...</div></div>`;
    }
    try {
      const parser = await ensureDocxParser();
      const res = await parser.parseDocxFile(file, (msg) => {
        const t = document.getElementById('docx-prog-txt');
        if (t) t.textContent = msg;
      });
      const parsed = parser.parseExamText(res.rawText);
      if (!MOD.currentExam.title) MOD.currentExam.title = file.name.replace(/\.docx$/i, '');
      MOD.questions = parsed.questions;
      MOD.warnings = parsed.warnings;
      const presentParts = [];
      if (MOD.questions.some((q) => q.section_number === 1)) presentParts.push('I');
      if (MOD.questions.some((q) => q.section_number === 2)) presentParts.push('II');
      if (MOD.questions.some((q) => q.section_number === 3)) presentParts.push('III');
      if (MOD.questions.some((q) => q.section_number === 4)) presentParts.push('IV');
      if (presentParts.length) {
        MOD.currentExam.structure_config = Object.assign({}, MOD.currentExam.structure_config, { parts: presentParts });
      }
      if (res.wmfCount > 0) {
        MOD.warnings.unshift(`Phát hiện ${res.wmfCount} công thức MathType ảnh cũ (.wmf). Mở Word → MathType → Toggle TeX trước khi tải để công thức sắc nét 100%.`);
      }
      const explCnt = MOD.questions.filter((q) => (q.explanation_md || '').trim().length > 0).length;
      NP.toast(`Đã bóc tách ${parsed.questions.length} câu hỏi, ${res.imageCount} hình ảnh và ${explCnt} hướng dẫn giải!`, 'success');
      MOD.editorTab = 'questions';
      renderExamEditor(MOD.container);
    } catch (err) {
      if (box) box.innerHTML = `<div class="info-banner danger">${NP.icon('alert', 'ico-sm')}<div>${NP.esc(err.message)}</div></div>`;
    }
  }

  function renderImportTab(body) {
    body.innerHTML = `
      <div class="form-grid-2" style="align-items:start;">
        <div class="card">
          <div class="card-header">
            <strong>Cách 1: Kéo thả file Word (.docx) đề sạch + Bảng đáp án</strong>
            <button type="button" class="btn btn-soft btn-sm" id="btn-dl-sample-tab">${NP.icon('download', 'ico-sm')} File mẫu (.docx)</button>
          </div>
          <div class="card-body">
            <div class="info-banner teal">
              ${NP.icon('fileText', 'ico-sm')}
              <div>Soạn đề sạch theo đúng <strong>File mẫu (.docx)</strong> (gồm Phần I, II, III, IV tùy chọn + <strong>Bảng đáp án &amp; Hướng dẫn giải 3 cột</strong> ở cuối file). Kéo thả file vào đây là hệ thống tự nhận đủ câu hỏi, ảnh, công thức, đáp án và lời giải chi tiết!</div>
            </div>
            <label class="dropzone" id="docx-dropzone" for="docx-upload-inp" style="display:block; margin-bottom:12px;">
              <div style="color:var(--primary); margin-bottom:8px;">${NP.icon('upload', 'ico-lg')}</div>
              <div style="font-weight:800; font-size:15px; margin-bottom:4px;">Kéo thả file Word (.docx) vào đây hoặc bấm chọn</div>
              <div style="font-size:12.5px; color:var(--text-sub);">Tự động nhận cả bảng đáp án A–D, hình vẽ trong bảng và bảng lời giải 3 cột</div>
              <input id="docx-upload-inp" type="file" accept=".docx" style="display:none;" />
            </label>
            <div id="docx-status-box" style="display:none;"></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><strong>Cách 2: Dán Bảng đáp án nhanh (cho file đề sạch chưa có bảng cuối)</strong></div>
          <div class="card-body">
            <div class="form-group">
              <label class="form-label">Đáp án Phần I (Trắc nghiệm ABCD)</label>
              <input id="quick-key-p1" class="form-control code-mono" placeholder="VD: 1B 2A 3C 4D... hoặc BACD..." />
            </div>
            <div class="form-group">
              <label class="form-label">Đáp án Phần II (Đúng/Sai — 4 chữ Đ/S liền sau dấu :)</label>
              <input id="quick-key-p2" class="form-control code-mono" placeholder="VD: 1:ĐĐSĐ 2:ĐSĐĐ 3:ĐĐSĐ 4:SĐĐĐ" />
            </div>
            <div class="form-group">
              <label class="form-label">Đáp án Phần III (Trả lời ngắn, cách nhau bởi |)</label>
              <input id="quick-key-p3" class="form-control code-mono" placeholder="VD: 43,3 | 906 | 9,9 | 44 | 523 | 5,09" />
            </div>
            <button class="btn btn-soft btn-block" id="btn-apply-quick-keys">
              ${NP.icon('check', 'ico-sm')} Áp dụng bảng đáp án vào ${MOD.questions.length} câu hiện có
            </button>
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:16px;">
        <div class="card-header">
          <strong>Cách 3: Dán nhanh văn bản đề thi (Hỗ trợ LaTeX $...$)</strong>
          <button class="btn btn-primary btn-sm" id="btn-parse-raw-text">${NP.icon('play', 'ico-sm')} Phân tích văn bản</button>
        </div>
        <div class="card-body">
          <textarea id="raw-exam-textarea" class="form-control" rows="6" placeholder="Dán nội dung đề thi (PHẦN I, PHẦN II, PHẦN III, PHẦN IV + ---HẾT--- + Bảng đáp án) vào đây..."></textarea>
        </div>
      </div>
    `;

    document.getElementById('btn-dl-sample-tab').onclick = handleDownloadSampleDocx;

    const dz = document.getElementById('docx-dropzone');
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); dz.classList.add('drag-over'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); dz.classList.remove('drag-over'); }));
    dz.addEventListener('drop', (e) => {
      const f = e.dataTransfer?.files?.[0];
      if (!f) return;
      if (!/\.docx$/i.test(f.name)) return NP.toast('Vui lòng kéo thả file định dạng .docx.', 'warn');
      processUploadedDocxFile(f);
    });
    document.getElementById('docx-upload-inp').onchange = (e) => { const f = e.target.files[0]; if (f) processUploadedDocxFile(f); };

    document.getElementById('btn-parse-raw-text').onclick = async () => {
      const txt = document.getElementById('raw-exam-textarea').value.trim();
      if (!txt) return NP.toast('Vui lòng dán nội dung đề thi.', 'warn');
      const parser = await ensureDocxParser();
      const parsed = parser.parseExamText(txt);
      if (!parsed.questions.length) return NP.toast('Không tìm thấy câu hỏi nào (bắt đầu bằng "Câu 1.").', 'error');
      MOD.questions = parsed.questions;
      MOD.warnings = parsed.warnings;
      NP.toast(`Đã phân tích ${parsed.questions.length} câu hỏi!`, 'success');
      MOD.editorTab = 'questions';
      renderExamEditor(MOD.container);
    };

    document.getElementById('btn-apply-quick-keys').onclick = async () => {
      if (!MOD.questions.length) return NP.toast('Hãy tải đề trước khi áp bảng đáp án.', 'warn');
      const parser = await ensureDocxParser();
      const updated = parser.applyQuickKeys(
        MOD.questions,
        document.getElementById('quick-key-p1').value.trim(),
        document.getElementById('quick-key-p2').value.trim(),
        document.getElementById('quick-key-p3').value.trim()
      );
      NP.toast(`Đã áp dụng bảng đáp án cho ${updated} câu!`, 'success');
      MOD.editorTab = 'questions';
      renderExamEditor(MOD.container);
    };
  }

  // --- TAB 2: BIÊN TẬP, XEM TRƯỚC LỜI GIẢI CHI TIẾT & CHIA ĐIỂM CV 7991 ---
  function renderQuestionsTab(body) {
    const ex = MOD.currentExam;
    const sc = ex.structure_config || { parts: ['I', 'II', 'III'], p1_total: 4.5, p2_total: 4.0, p3_total: 1.5, p4_total: 0 };
    const tf = ex.true_false_scale || getDefaultTfScale();

    const cntSec = (n) => MOD.questions.filter((q) => q.section_number === n).length;
    const sumSec = (n) => MOD.questions.filter((q) => q.section_number === n).reduce((s, q) => s + Number(q.points || 0), 0);

    const warningsHtml = MOD.warnings.length
      ? `<div class="info-banner warm">${NP.icon('alert', 'ico-sm')}<div><strong>Lưu ý đọc file:</strong><ul style="margin:4px 0 0 18px;">${MOD.warnings.map((w) => `<li>${NP.esc(w)}</li>`).join('')}</ul></div></div>`
      : '';

    let lastSec = null;
    const secSeq = { 1: 0, 2: 0, 3: 0, 4: 0 };

    const qHtml = !MOD.questions.length
      ? `<div class="empty-state"><h3>Chưa có câu hỏi nào</h3><p>Quay lại Tab 1 kéo thả file Word (.docx) hoặc bấm nút <strong>Thêm câu hỏi</strong>.</p></div>`
      : MOD.questions.map((q, idx) => {
          let secBanner = '';
          if (q.section_number !== lastSec) {
            lastSec = q.section_number;
            secBanner = `<div class="exam-section-title">${NP.esc(q.section_title || `PHẦN ${q.section_number}`)}</div>`;
          }
          secSeq[q.section_number] = (secSeq[q.section_number] || 0) + 1;
          const numShow = ex.display_config?.reset_numbering_per_section !== false ? secSeq[q.section_number] : (idx + 1);
          const okKey = hasValidKey(q);

          let optionsHtml = '';
          if (q.q_type === 'mcq' || q.q_type === 'multi_select') {
            const curAns = q.q_type === 'mcq' ? [q.correct_answer?.correct] : (q.correct_answer?.correct || []);
            optionsHtml = `<div class="mcq-grid ${mcqCols(q.options)}">${(q.options || []).map((o) => `
              <button type="button" class="mcq-opt ${curAns.includes(o.id) ? 'is-correct' : ''}" data-pick-mcq="${idx}" data-opt="${NP.esc(o.id)}" title="Bấm để đặt đáp án đúng">
                <span class="mcq-opt-label">${NP.esc(o.id)}.</span>
                <div class="q-content" style="flex:1;">${renderHtml(o.text)}</div>
              </button>`).join('')}</div>`;
          } else if (q.q_type === 'true_false') {
            optionsHtml = `<div class="tf-list">${(q.options || []).map((o) => {
              const val = q.correct_answer ? q.correct_answer[o.id] : undefined;
              return `<div class="tf-row">
                <div class="tf-text-wrap"><span class="tf-opt-label">${NP.esc(o.id)})</span><div class="q-content" style="flex:1;">${renderHtml(o.text)}</div></div>
                <div class="tf-btn-group">
                  <button type="button" class="tf-btn ${val === true ? 'correct-mark' : ''}" data-pick-tf="${idx}" data-opt="${NP.esc(o.id)}" data-val="true">Đúng</button>
                  <button type="button" class="tf-btn ${val === false ? 'active-false' : ''}" data-pick-tf="${idx}" data-opt="${NP.esc(o.id)}" data-val="false">Sai</button>
                </div>
              </div>`;
            }).join('')}</div>`;
          } else if (q.q_type === 'short_answer') {
            const valStr = (q.correct_answer?.accepted || []).join(' | ');
            const chars = ((q.correct_answer?.accepted || [''])[0] || '').slice(0, 4).split('');
            optionsHtml = `<div class="short-answer-wrap">
              <div><label style="font-size:12px; font-weight:700; color:var(--text-sub); display:block; margin-bottom:4px;">Đáp án trả lời ngắn (≤4 ký tự):</label><input class="form-control code-mono" style="width:220px;" data-short-ans="${idx}" value="${NP.esc(valStr)}" placeholder="VD: 43,3" /></div>
              <div class="short-answer-boxes">${[0,1,2,3].map((ci) => `<div class="short-char-box ${chars[ci] ? 'filled' : ''}">${NP.esc(chars[ci] || '')}</div>`).join('')}</div>
            </div>`;
          } else {
            optionsHtml = `<div style="margin-top:8px;"><span class="badge badge-teal">Câu Tự luận (GV chấm tay hoặc gửi đáp án qua Google Drive)</span></div>`;
          }

          const explPreview = MOD.showAllExplanations
            ? `<div style="margin-top:10px; padding:10px 13px; border-radius:10px; background:var(--bg-soft-light); border:1px solid var(--bg-soft); font-size:13.5px;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;">
                  <strong style="color:var(--primary-hover);">Đáp án &amp; Hướng dẫn giải chi tiết:</strong>
                  <button type="button" class="btn btn-outline btn-sm" style="padding:3px 9px; font-size:11.5px;" data-q-edit="${idx}">Sửa Code / Công thức</button>
                </div>
                <div class="q-content">${q.explanation_md ? renderHtml(q.explanation_md) : '<span style="color:var(--text-muted); font-style:italic;">Chưa nhập lời giải chi tiết cho câu này. Bấm "Sửa Code / Công thức" để bổ sung.</span>'}</div>
              </div>`
            : '';

          return `${secBanner}
            <div class="q-block ${okKey ? '' : 'q-missing-key'}">
              <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; padding-bottom:8px; border-bottom:1px dashed var(--border);">
                <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
                  <span class="q-num-label">Câu ${numShow}.</span>
                  ${!okKey ? `<span class="badge badge-danger">Chưa chọn đáp án</span>` : ''}
                  ${q.is_voided ? `<span class="badge badge-warm">Đã hủy câu</span>` : ''}
                  <select class="form-control" style="width:auto; padding:4px 8px; font-size:12px;" data-q-level="${idx}">
                    <option value="nhan_biet" ${q.cognitive_level === 'nhan_biet' ? 'selected' : ''}>Biết</option>
                    <option value="thong_hieu" ${q.cognitive_level === 'thong_hieu' ? 'selected' : ''}>Hiểu</option>
                    <option value="van_dung" ${q.cognitive_level === 'van_dung' ? 'selected' : ''}>Vận dụng</option>
                    <option value="van_dung_cao" ${q.cognitive_level === 'van_dung_cao' ? 'selected' : ''}>Vận dụng cao</option>
                  </select>
                </div>
                <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                  <span style="font-size:12px; color:var(--text-sub);">Điểm:</span>
                  <input type="number" step="0.05" min="0" class="form-control" style="width:72px; padding:4px 6px; font-size:12.5px; text-align:center;" data-q-pts="${idx}" value="${q.points}" />
                  <button type="button" class="btn-icon ${q.is_pinned ? 'warn' : ''}" data-q-pin="${idx}" title="Ghim cố định vị trí">${NP.icon('lock', 'ico-sm')}</button>
                  <button type="button" class="btn-icon" data-q-edit="${idx}" title="Sửa Code &amp; Xem Công thức">${NP.icon('edit', 'ico-sm')}</button>
                  <button type="button" class="btn-icon danger" data-q-del="${idx}" title="Xóa câu">${NP.icon('trash', 'ico-sm')}</button>
                </div>
              </div>
              <div class="q-stem q-content">${renderHtml(q.content_md)}</div>
              ${optionsHtml}
              ${explPreview}
            </div>`;
        }).join('');

    body.innerHTML = `
      ${warningsHtml}
      <div class="form-grid-2" style="margin-bottom:14px;">
        <div class="card">
          <div class="card-header" style="padding:12px 15px;">
            <strong>Chia nhanh thang điểm 4 phần (CV 7991)</strong>
            <div style="display:flex; gap:5px; flex-wrap:wrap;">
              <button type="button" class="btn btn-soft btn-sm" id="preset-pts-7991">CV 7991 (3–2–2–3)</button>
              <button type="button" class="btn btn-outline btn-sm" id="preset-pts-tn">TN THPT (4.5–4–1.5)</button>
            </div>
          </div>
          <div class="card-body" style="padding:13px 15px;">
            <div class="form-grid-4" style="margin-bottom:10px;">
              <div><label class="form-label" style="font-size:11.5px;">Quỹ P.I (${cntSec(1)}c)</label><input id="pool-p1" class="form-control" type="number" step="0.25" value="${sc.p1_total ?? sumSec(1).toFixed(2)}" /></div>
              <div><label class="form-label" style="font-size:11.5px;">Quỹ P.II (${cntSec(2)}c)</label><input id="pool-p2" class="form-control" type="number" step="0.25" value="${sc.p2_total ?? sumSec(2).toFixed(2)}" /></div>
              <div><label class="form-label" style="font-size:11.5px;">Quỹ P.III (${cntSec(3)}c)</label><input id="pool-p3" class="form-control" type="number" step="0.25" value="${sc.p3_total ?? sumSec(3).toFixed(2)}" /></div>
              <div><label class="form-label" style="font-size:11.5px;">Quỹ P.IV (${cntSec(4)}c)</label><input id="pool-p4" class="form-control" type="number" step="0.25" value="${sc.p4_total ?? sumSec(4).toFixed(2)}" /></div>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <span style="font-size:12px; color:var(--text-sub);">Đang tính: P1=<strong>${sumSec(1).toFixed(2)}</strong> • P2=<strong>${sumSec(2).toFixed(2)}</strong> • P3=<strong>${sumSec(3).toFixed(2)}</strong> • P4=<strong>${sumSec(4).toFixed(2)}</strong></span>
              <button type="button" class="btn btn-primary btn-sm" id="btn-apply-pool-pts">${NP.icon('check', 'ico-sm')} Chia đều theo quỹ điểm</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header" style="padding:12px 15px;">
            <strong>Thang điểm % Phần II (Đúng / Sai)</strong>
            <div style="display:flex; gap:5px; flex-wrap:wrap;">
              <button type="button" class="btn btn-soft btn-sm" id="tf-btn-2018">10-25-50-100%</button>
              <button type="button" class="btn btn-outline btn-sm" id="tf-btn-eq">25-50-75-100%</button>
            </div>
          </div>
          <div class="card-body" style="padding:13px 15px;">
            <div class="form-grid-4" style="margin-bottom:10px;">
              <div><label class="form-label" style="font-size:11.5px;">1 ý (%)</label><input id="ed-tf1" class="form-control" type="number" min="0" max="100" value="${tf['1'] ?? 10}" /></div>
              <div><label class="form-label" style="font-size:11.5px;">2 ý (%)</label><input id="ed-tf2" class="form-control" type="number" min="0" max="100" value="${tf['2'] ?? 25}" /></div>
              <div><label class="form-label" style="font-size:11.5px;">3 ý (%)</label><input id="ed-tf3" class="form-control" type="number" min="0" max="100" value="${tf['3'] ?? 50}" /></div>
              <div><label class="form-label" style="font-size:11.5px;">4 ý (%)</label><input id="ed-tf4" class="form-control" type="number" min="0" max="100" value="${tf['4'] ?? 100}" /></div>
            </div>
            <button type="button" class="btn btn-soft btn-sm btn-block" id="btn-save-tf-preset">
              ${NP.icon('check', 'ico-sm')} Lưu kiểu chia % Phần II &amp; Áp dụng cho đề này
            </button>
          </div>
        </div>
      </div>

      <div class="toolbar">
        <div class="toolbar-left">
          <label class="switch-row" style="padding:6px 12px;">
            <span style="font-size:13px; font-weight:700;">Xem trước Lời giải chi tiết</span>
            <input type="checkbox" id="chk-show-expl" ${MOD.showAllExplanations ? 'checked' : ''} />
          </label>
          <button class="btn btn-outline btn-sm" id="btn-add-manual-q">${NP.icon('plus', 'ico-sm')} Thêm câu hỏi</button>
        </div>
        <button class="btn btn-primary btn-sm" id="btn-goto-settings">Sang bước 3: Cấu hình phòng thi →</button>
      </div>

      <div class="exam-paper" id="editor-exam-paper">${qHtml}</div>
    `;

    NP.renderMath(document.getElementById('editor-exam-paper'));

    const applyPool = () => {
      const pools = {
        1: Number(document.getElementById('pool-p1').value) || 0,
        2: Number(document.getElementById('pool-p2').value) || 0,
        3: Number(document.getElementById('pool-p3').value) || 0,
        4: Number(document.getElementById('pool-p4').value) || 0
      };
      ex.structure_config = Object.assign({}, ex.structure_config, {
        p1_total: pools[1], p2_total: pools[2], p3_total: pools[3], p4_total: pools[4]
      });
      [1, 2, 3, 4].forEach((sec) => {
        const qs = MOD.questions.filter((q) => q.section_number === sec);
        if (qs.length > 0 && pools[sec] > 0) {
          const each = Math.round((pools[sec] / qs.length) * 1000) / 1000;
          qs.forEach((q) => { q.points = Number(each.toFixed(2)); });
        }
      });
      NP.toast('Đã chia đều điểm tự động cho toàn bộ các phần!', 'success');
      renderExamEditor(MOD.container);
    };

    document.getElementById('btn-apply-pool-pts').onclick = applyPool;
    document.getElementById('preset-pts-7991').onclick = () => {
      document.getElementById('pool-p1').value = 3;
      document.getElementById('pool-p2').value = 2;
      document.getElementById('pool-p3').value = 2;
      document.getElementById('pool-p4').value = 3;
      applyPool();
    };
    document.getElementById('preset-pts-tn').onclick = () => {
      document.getElementById('pool-p1').value = 4.5;
      document.getElementById('pool-p2').value = 4.0;
      document.getElementById('pool-p3').value = 1.5;
      document.getElementById('pool-p4').value = 0;
      applyPool();
    };

    document.getElementById('tf-btn-2018').onclick = () => {
      document.getElementById('ed-tf1').value = 10; document.getElementById('ed-tf2').value = 25;
      document.getElementById('ed-tf3').value = 50; document.getElementById('ed-tf4').value = 100;
    };
    document.getElementById('tf-btn-eq').onclick = () => {
      document.getElementById('ed-tf1').value = 25; document.getElementById('ed-tf2').value = 50;
      document.getElementById('ed-tf3').value = 75; document.getElementById('ed-tf4').value = 100;
    };
    document.getElementById('btn-save-tf-preset').onclick = async () => {
      const scale = {
        mode: 'custom',
        '1': Number(document.getElementById('ed-tf1').value) || 0,
        '2': Number(document.getElementById('ed-tf2').value) || 0,
        '3': Number(document.getElementById('ed-tf3').value) || 0,
        '4': Number(document.getElementById('ed-tf4').value) || 100
      };
      ex.true_false_scale = scale;
      try {
        await NP.rpc('rpc_teacher_update_profile', {
          p_token: NP.state.session.token,
          p_payload: { default_tf_scale: scale }
        });
        NP.state.session.user.default_tf_scale = scale;
        NP.setSession(NP.state.session);
        NP.toast(`Đã lưu thang % Phần II (${scale['1']}-${scale['2']}-${scale['3']}-${scale['4']}%) và áp dụng cho đề này!`, 'success');
      } catch (err) {
        NP.toast('Đã áp dụng cho đề này (lưu mặc định lỗi: ' + err.message + ')', 'warn');
      }
    };

    document.getElementById('chk-show-expl').onchange = (e) => {
      MOD.showAllExplanations = e.target.checked;
      renderExamEditor(MOD.container);
    };
    document.getElementById('btn-add-manual-q').onclick = () => openQuestionEditModal(null);
    document.getElementById('btn-goto-settings').onclick = () => { MOD.editorTab = 'settings'; renderExamEditor(MOD.container); };

    body.querySelectorAll('[data-pick-mcq]').forEach((btn) => {
      btn.onclick = () => {
        const q = MOD.questions[Number(btn.dataset.pickMcq)], opt = btn.dataset.opt;
        if (q.q_type === 'mcq') q.correct_answer = { correct: opt };
        else {
          const cur = new Set(q.correct_answer?.correct || []);
          if (cur.has(opt)) cur.delete(opt); else cur.add(opt);
          q.correct_answer = { correct: [...cur].sort(), scoring_mode: 'all_or_nothing' };
        }
        renderExamEditor(MOD.container);
      };
    });
    body.querySelectorAll('[data-pick-tf]').forEach((btn) => {
      btn.onclick = () => {
        const q = MOD.questions[Number(btn.dataset.pickTf)];
        q.correct_answer = q.correct_answer || {};
        q.correct_answer[btn.dataset.opt] = (btn.dataset.val === 'true');
        renderExamEditor(MOD.container);
      };
    });
    body.querySelectorAll('[data-short-ans]').forEach((inp) => {
      inp.onchange = () => {
        const q = MOD.questions[Number(inp.dataset.shortAns)];
        q.correct_answer = { accepted: inp.value.split('|').map((x) => x.trim()).filter(Boolean) };
        renderExamEditor(MOD.container);
      };
    });
    body.querySelectorAll('[data-q-level]').forEach((sel) => { sel.onchange = () => { MOD.questions[Number(sel.dataset.qLevel)].cognitive_level = sel.value; }; });
    body.querySelectorAll('[data-q-pts]').forEach((inp) => {
      inp.onchange = () => { MOD.questions[Number(inp.dataset.qPts)].points = Number(inp.value) || 0; renderExamEditor(MOD.container); };
    });
    body.querySelectorAll('[data-q-pin]').forEach((btn) => {
      btn.onclick = () => { const q = MOD.questions[Number(btn.dataset.qPin)]; q.is_pinned = !q.is_pinned; renderExamEditor(MOD.container); };
    });
    body.querySelectorAll('[data-q-edit]').forEach((btn) => { btn.onclick = () => openQuestionEditModal(Number(btn.dataset.qEdit)); });
    body.querySelectorAll('[data-q-del]').forEach((btn) => {
      btn.onclick = () => { if (confirm('Xóa câu hỏi này?')) { MOD.questions.splice(Number(btn.dataset.qDel), 1); renderExamEditor(MOD.container); } };
    });
  }

  // ===================================================================
  // 3. MODAL SỬA CÂU HỎI & LỜI GIẢI SONG SONG CODE | CÔNG THỨC (LIVE KATEX)
  // ===================================================================
  function openQuestionEditModal(qIdx) {
    const isNew = qIdx === null;
    const origType = isNew ? 'mcq' : MOD.questions[qIdx].q_type;
    const q = isNew ? {
      id: null, section_number: 1, section_title: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.',
      display_order: MOD.questions.length + 1, points: 0.25, is_pinned: false, is_voided: false,
      q_type: 'mcq', cognitive_level: 'nhan_biet', topic: '', content_md: '',
      options: [{ id: 'A', text: '' }, { id: 'B', text: '' }, { id: 'C', text: '' }, { id: 'D', text: '' }],
      correct_answer: { correct: 'A' }, explanation_md: ''
    } : JSON.parse(JSON.stringify(MOD.questions[qIdx]));

    const mathChips = [
      { lb: 'Phân số', tex: '$\\frac{a}{b}$' },
      { lb: 'Căn √', tex: '$\\sqrt{x}$' },
      { lb: 'Số mũ', tex: '$10^{-23}$' },
      { lb: 'Chỉ số dưới', tex: '$p_1 V_1$' },
      { lb: 'Độ °C', tex: '$^\\circ\\text{C}$' },
      { lb: 'ΔU', tex: '$\\Delta U$' },
      { lb: 'Vectơ', tex: '$\\vec{F}$' },
      { lb: 'v² TB', tex: '$\\overline{v^2}$' }
    ];

    NP.openModal({
      title: isNew ? 'Thêm câu hỏi mới' : `Chỉnh sửa Câu #${qIdx + 1} (Code ↔ Công thức trực tiếp)`,
      icon: 'edit',
      size: 'xl',
      bodyHtml: `
        <div class="form-grid-3">
          <div class="form-group"><label class="form-label">Phần thi (CV 7991)</label>
            <select id="qe-sec" class="form-control">
              <option value="1" ${q.section_number == 1 ? 'selected' : ''}>PHẦN I (Nhiều lựa chọn)</option>
              <option value="2" ${q.section_number == 2 ? 'selected' : ''}>PHẦN II (Đúng / Sai)</option>
              <option value="3" ${q.section_number == 3 ? 'selected' : ''}>PHẦN III (Trả lời ngắn)</option>
              <option value="4" ${q.section_number == 4 ? 'selected' : ''}>PHẦN IV (Tự luận)</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">Dạng câu hỏi</label>
            <select id="qe-type" class="form-control">
              <option value="mcq" ${q.q_type === 'mcq' ? 'selected' : ''}>Trắc nghiệm 1 đáp án</option>
              <option value="true_false" ${q.q_type === 'true_false' ? 'selected' : ''}>Đúng / Sai (4 ý)</option>
              <option value="short_answer" ${q.q_type === 'short_answer' ? 'selected' : ''}>Trả lời ngắn (≤4 ký tự)</option>
              <option value="essay" ${q.q_type === 'essay' ? 'selected' : ''}>Tự luận</option>
              <option value="multi_select" ${q.q_type === 'multi_select' ? 'selected' : ''}>Nhiều đáp án đúng</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">Điểm câu</label><input id="qe-pts" class="form-control" type="number" step="0.05" value="${q.points}" /></div>
        </div>

        <div class="form-group">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:6px;">
            <label class="form-label" style="margin:0;">Nội dung câu hỏi (Trái: Code LaTeX | Phải: Hiển thị công thức)</label>
            <label class="btn btn-soft btn-sm" style="cursor:pointer;">
              ${NP.icon('upload', 'ico-sm')} Chèn ảnh
              <input type="file" id="qe-img-upload" accept="image/*" style="display:none;" />
            </label>
          </div>
          <div class="math-toolbar" data-target="qe-content">
            ${mathChips.map((c) => `<button type="button" class="math-chip" data-tex="${NP.esc(c.tex)}">${c.lb}</button>`).join('')}
          </div>
          <div class="split-editor">
            <textarea id="qe-content" class="form-control code-mono" rows="4" style="font-size:13px;">${NP.esc(q.content_md)}</textarea>
            <div class="split-preview-box q-content" id="qe-content-preview"></div>
          </div>
        </div>

        <div id="qe-opts-wrap"></div>

        <div class="form-group">
          <label class="form-label">Đáp án &amp; Hướng dẫn giải chi tiết (Trái: Code | Phải: Xem công thức trực tiếp)</label>
          <div class="math-toolbar" data-target="qe-expl">
            ${mathChips.map((c) => `<button type="button" class="math-chip" data-tex="${NP.esc(c.tex)}">${c.lb}</button>`).join('')}
          </div>
          <div class="split-editor">
            <textarea id="qe-expl" class="form-control code-mono" rows="4" style="font-size:13px;" placeholder="Nhập hướng dẫn giải (dùng $...$ cho công thức)...">${NP.esc(q.explanation_md || '')}</textarea>
            <div class="split-preview-box q-content" id="qe-expl-preview"></div>
          </div>
        </div>

        <label class="switch-row">
          <div><strong>Hủy câu lỗi (Cộng điểm tối đa cho cả lớp)</strong><div style="font-size:12px; color:var(--text-sub);">Sau khi lưu, bấm "Chấm lại hàng loạt" để cập nhật điểm cho học sinh đã nộp.</div></div>
          <input type="checkbox" id="qe-voided" ${q.is_voided ? 'checked' : ''} />
        </label>
      `,
      footerHtml: `<button class="btn btn-outline" onclick="window.NP.closeModal()">Hủy</button><button class="btn btn-primary" id="qe-save">${NP.icon('check', 'ico-sm')} Lưu câu hỏi</button>`
    });

    const syncPreview = (taId, pvId) => {
      const ta = document.getElementById(taId), pv = document.getElementById(pvId);
      if (!ta || !pv) return;
      pv.innerHTML = renderHtml(ta.value) || '<span style="color:var(--text-muted); font-size:12.5px;">Xem trước công thức tại đây...</span>';
      NP.renderMath(pv);
    };

    syncPreview('qe-content', 'qe-content-preview');
    syncPreview('qe-expl', 'qe-expl-preview');
    document.getElementById('qe-content').oninput = () => syncPreview('qe-content', 'qe-content-preview');
    document.getElementById('qe-expl').oninput = () => syncPreview('qe-expl', 'qe-expl-preview');

    document.querySelectorAll('.math-toolbar').forEach((bar) => {
      const ta = document.getElementById(bar.dataset.target);
      const pvId = bar.dataset.target + '-preview';
      bar.querySelectorAll('.math-chip').forEach((chip) => {
        chip.onclick = () => {
          const start = ta.selectionStart || ta.value.length;
          const end = ta.selectionEnd || ta.value.length;
          const tex = chip.dataset.tex;
          ta.value = ta.value.slice(0, start) + tex + ta.value.slice(end);
          ta.focus();
          ta.setSelectionRange(start + tex.length, start + tex.length);
          syncPreview(bar.dataset.target, pvId);
        };
      });
    });

    const renderOpts = () => {
      const t = document.getElementById('qe-type').value;
      const wrap = document.getElementById('qe-opts-wrap');
      if (t === 'essay') { wrap.innerHTML = ''; return; }
      if (t === 'short_answer') {
        wrap.innerHTML = `<div class="form-group"><label class="form-label">Đáp án chấp nhận (≤4 ký tự, cách nhau bởi |)</label><input id="qe-short-val" class="form-control code-mono" value="${NP.esc((q.correct_answer?.accepted || []).join(' | '))}" placeholder="VD: 43,3 | 43.3" /></div>`;
      } else {
        const lbs = t === 'true_false' ? ['a', 'b', 'c', 'd'] : ['A', 'B', 'C', 'D'];
        wrap.innerHTML = `<div class="form-group"><label class="form-label">Các phương án ${t === 'true_false' ? 'a) b) c) d)' : 'A. B. C. D.'}</label>
          ${lbs.map((lb) => {
            const cur = (q.options || []).find((x) => x.id.toLowerCase() === lb.toLowerCase()) || { id: lb, text: '' };
            return `<div style="display:flex; gap:8px; align-items:center; margin-bottom:7px;"><strong style="width:24px;">${lb}${t === 'true_false' ? ')' : '.'}</strong><input class="form-control qe-opt-inp" data-lb="${lb}" value="${NP.esc(cur.text || '')}" /></div>`;
          }).join('')}</div>`;
      }
    };
    renderOpts();
    document.getElementById('qe-type').onchange = renderOpts;

    document.getElementById('qe-img-upload').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        NP.toast('Đang tải ảnh lên máy chủ...', 'info');
        const parser = await ensureDocxParser();
        const url = await parser.uploadImage(f, f.name.split('.').pop());
        const ta = document.getElementById('qe-content');
        ta.value += `\n<img src="${url}" alt="Hình minh họa" />\n`;
        syncPreview('qe-content', 'qe-content-preview');
        NP.toast('Đã chèn ảnh!', 'success');
      } catch (err) { NP.toast(err.message, 'error'); }
    };

    document.getElementById('qe-save').onclick = () => {
      const t = document.getElementById('qe-type').value;
      const sec = Number(document.getElementById('qe-sec').value);
      const titles = {
        1: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.',
        2: 'PHẦN II. Câu trắc nghiệm đúng sai.',
        3: 'PHẦN III. Câu trắc nghiệm trả lời ngắn.',
        4: 'PHẦN IV. Tự luận.'
      };
      if (q.section_number !== sec) q.section_title = titles[sec];
      q.section_number = sec;
      q.section_title = q.section_title || titles[sec];
      q.q_type = t;
      q.points = Number(document.getElementById('qe-pts').value) || 0.25;
      q.content_md = document.getElementById('qe-content').value.trim();
      q.explanation_md = document.getElementById('qe-expl').value.trim();
      q.is_voided = document.getElementById('qe-voided').checked;

      if (t === 'essay') {
        q.options = []; q.correct_answer = {};
      } else if (t === 'short_answer') {
        q.options = [];
        const raw = (document.getElementById('qe-short-val')?.value || '').trim();
        q.correct_answer = { accepted: raw ? raw.split('|').map((x) => x.trim()).filter(Boolean) : [] };
      } else {
        q.options = [...document.querySelectorAll('.qe-opt-inp')].map((inp) => ({ id: inp.dataset.lb, text: inp.value.trim(), lock_pos: false, order_group: 0 }));
        if (t !== origType) q.correct_answer = t === 'mcq' ? { correct: '' } : t === 'multi_select' ? { correct: [], scoring_mode: 'all_or_nothing' } : {};
      }

      if (isNew) MOD.questions.push(q); else MOD.questions[qIdx] = q;
      NP.closeModal();
      renderExamEditor(MOD.container);
    };
  }

  // Modal Xem thử đề như học sinh (không tạo rác dữ liệu)
  function openTeacherPreviewModal() {
    if (!MOD.questions.length) return NP.toast('Đề chưa có câu hỏi để xem thử.', 'warn');
    let lastSec = null;
    const seq = { 1: 0, 2: 0, 3: 0, 4: 0 };
    const html = MOD.questions.map((q) => {
      let b = '';
      if (q.section_number !== lastSec) { lastSec = q.section_number; b = `<div class="exam-section-title">${NP.esc(q.section_title || `PHẦN ${q.section_number}`)}</div>`; }
      seq[q.section_number]++;
      let ctrl = '';
      if (q.q_type === 'mcq' || q.q_type === 'multi_select') {
        ctrl = `<div class="mcq-grid ${mcqCols(q.options)}">${(q.options || []).map((o) => `<div class="mcq-opt"><span class="mcq-opt-label">${NP.esc(o.id)}.</span><div class="q-content">${renderHtml(o.text)}</div></div>`).join('')}</div>`;
      } else if (q.q_type === 'true_false') {
        ctrl = `<div class="tf-list">${(q.options || []).map((o) => `<div class="tf-row"><div class="tf-text-wrap"><span class="tf-opt-label">${NP.esc(o.id)})</span><div class="q-content">${renderHtml(o.text)}</div></div><div class="tf-btn-group"><span class="tf-btn">Đúng</span><span class="tf-btn">Sai</span></div></div>`).join('')}</div>`;
      } else if (q.q_type === 'short_answer') {
        ctrl = `<div class="short-answer-boxes">${[0,1,2,3].map(() => `<div class="short-char-box"></div>`).join('')}</div>`;
      }
      return `${b}<div class="q-block"><div class="q-stem q-content"><span class="q-num-label">Câu ${seq[q.section_number]}.</span>${renderHtml(q.content_md)}</div>${ctrl}</div>`;
    }).join('');

    NP.openModal({
      title: `Xem thử giao diện học sinh: ${MOD.currentExam.title || 'Đề chưa đặt tên'}`,
      icon: 'eye', size: 'xl',
      bodyHtml: `<div id="teacher-preview-wrap">${html}</div>`,
      footerHtml: `<button class="btn btn-primary" onclick="window.NP.closeModal()">Đóng xem thử</button>`
    });
    NP.renderMath(document.getElementById('teacher-preview-wrap'));
  }

  // --- TAB 3: CẤU HÌNH PHÒNG THI, CHẾ ĐỘ 1 CÂU/MÀN HÌNH, CV 7991 & GOOGLE DRIVE ---
  function renderSettingsTab(body) {
    const ex = MOD.currentExam;
    const ac = ex.anti_cheat_config || {};
    const dc = ex.display_config || {};
    const sc = ex.structure_config || { parts: ['I', 'II', 'III'] };
    const activeParts = new Set(sc.parts || ['I', 'II', 'III']);
    const selClasses = new Set(ex.target_class_ids || []);

    body.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:16px;">
        <div class="card">
          <div class="card-header">
            <strong>1. Thông tin Kỳ kiểm tra &amp; Cấu trúc CV 7991</strong>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-soft btn-sm" id="preset-strict-1way">Mẫu: 15p Chống trao đổi (1 câu/màn)</button>
              <button type="button" class="btn btn-outline btn-sm" id="preset-strict-full">Mẫu: Kiểm tra 45p chuẩn</button>
              <button type="button" class="btn btn-outline btn-sm" id="preset-free">Mẫu: Luyện tập</button>
            </div>
          </div>
          <div class="card-body">
            <div class="form-group">
              <label class="form-label">Tên đề kiểm tra *</label>
              <input id="cfg-title" class="form-control" value="${NP.esc(ex.title)}" placeholder="VD: Kiểm tra cuối học kì I — Vật lí 12" />
            </div>
            <div class="form-grid-3">
              <div class="form-group">
                <label class="form-label">Môn học (Chọn nhanh hoặc tự gõ)</label>
                <input id="cfg-subject" class="form-control" list="cfg-sub-list" value="${NP.esc(ex.subject)}" />
                <datalist id="cfg-sub-list">${NP.PRESETS.SUBJECTS.map((s) => `<option value="${NP.esc(s)}"></option>`).join('')}</datalist>
              </div>
              <div class="form-group">
                <label class="form-label">Kỳ kiểm tra (Chọn hoặc tự gõ)</label>
                <input id="cfg-purpose" class="form-control" list="cfg-purp-list" value="${NP.esc(ex.purpose || '')}" />
                <datalist id="cfg-purp-list">${NP.PRESETS.PURPOSES.map((p) => `<option value="${NP.esc(p)}"></option>`).join('')}</datalist>
              </div>
              <div class="form-group">
                <label class="form-label">Khối lớp</label>
                <select id="cfg-grade" class="form-control">
                  <option value="12" ${ex.grade == 12 ? 'selected' : ''}>Khối 12</option>
                  <option value="11" ${ex.grade == 11 ? 'selected' : ''}>Khối 11</option>
                  <option value="10" ${ex.grade == 10 ? 'selected' : ''}>Khối 10</option>
                </select>
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Các phần có trong đề thi (Linh hoạt theo môn &amp; CV 7991):</label>
              <div class="class-pills" style="margin-bottom:0;">
                ${[
                  { k: 'I', lb: 'Phần I: Nhiều lựa chọn (ABCD)' },
                  { k: 'II', lb: 'Phần II: Đúng / Sai' },
                  { k: 'III', lb: 'Phần III: Trả lời ngắn' },
                  { k: 'IV', lb: 'Phần IV: Tự luận' }
                ].map((pt) => `
                  <label class="class-pill ${activeParts.has(pt.k) ? 'active' : ''}" style="cursor:pointer;">
                    <input type="checkbox" class="cfg-part-chk" value="${pt.k}" ${activeParts.has(pt.k) ? 'checked' : ''} style="display:none;" />
                    ${pt.lb}
                  </label>
                `).join('')}
              </div>
            </div>

            <div class="form-grid-4">
              <div class="form-group">
                <label class="form-label">Thời lượng (phút)</label>
                <input id="cfg-duration" class="form-control" type="number" min="0" list="cfg-dur-list" value="${ex.duration_minutes}" />
                <datalist id="cfg-dur-list">${NP.PRESETS.DURATIONS.map((d) => `<option value="${d}"></option>`).join('')}</datalist>
              </div>
              <div class="form-group"><label class="form-label">Giờ mở đề</label><input id="cfg-starts" class="form-control" type="datetime-local" value="${toLocalInputDT(ex.starts_at)}" /></div>
              <div class="form-group"><label class="form-label">Giờ khóa đề</label><input id="cfg-ends" class="form-control" type="datetime-local" value="${toLocalInputDT(ex.ends_at)}" /></div>
              <div class="form-group"><label class="form-label">Khi đến giờ khóa đề</label>
                <select id="cfg-close-policy" class="form-control">
                  <option value="hard_close" ${ex.close_time_policy === 'hard_close' ? 'selected' : ''}>Đóng cứng (Thu bài đúng giờ khóa)</option>
                  <option value="soft_close" ${ex.close_time_policy === 'soft_close' ? 'selected' : ''}>Đủ thời lượng (Miễn vào trước giờ khóa)</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><strong>2. Chế độ Phòng thi, Chống gian lận &amp; Lớp được giao</strong></div>
          <div class="card-body">
            <div class="form-grid-3">
              <div class="form-group">
                <label class="form-label">Chế độ hiển thị phòng thi</label>
                <select id="cfg-exam-mode" class="form-control">
                  <option value="full_paper" ${ex.exam_mode !== 'one_by_one_locked' ? 'selected' : ''}>Toàn bộ đề (Cho phép quay lại &amp; gắn cờ)</option>
                  <option value="one_by_one_locked" ${ex.exam_mode === 'one_by_one_locked' ? 'selected' : ''}>Từng câu 1 chiều (Chọn &amp; Xác nhận mới qua câu kế, không quay lại)</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Ngưỡng vi phạm tự động thu bài</label>
                <select id="cfg-max-viol" class="form-control">
                  <option value="0" ${Number(ex.max_violations_auto_submit || 0) === 0 ? 'selected' : ''}>Không tự thu (Chỉ ghi nhật ký 4 chỉ số)</option>
                  <option value="1" ${Number(ex.max_violations_auto_submit) === 1 ? 'selected' : ''}>Thoát / Đổi tab 1 lần → Tự chốt nộp &amp; khóa lượt</option>
                  <option value="2" ${Number(ex.max_violations_auto_submit) === 2 ? 'selected' : ''}>Vi phạm 2 lần → Tự chốt nộp &amp; khóa lượt</option>
                  <option value="3" ${Number(ex.max_violations_auto_submit) === 3 ? 'selected' : ''}>Vi phạm 3 lần → Tự chốt nộp &amp; khóa lượt</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Số lượt thi / Mật khẩu đề</label>
                <div style="display:flex; gap:6px;">
                  <input id="cfg-attempts" class="form-control" type="number" min="0" value="${ex.max_attempts}" style="width:82px;" title="0 = không giới hạn" />
                  <input id="cfg-ex-pw" class="form-control" value="${NP.esc(ex.exam_password || '')}" placeholder="Mật khẩu đề (tùy chọn)" />
                </div>
              </div>
            </div>

            <div class="form-group">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
                <label class="form-label" style="margin:0;">Giao đề cho lớp:</label>
                <select id="cfg-scope" class="form-control" style="width:auto; padding:5px 10px; font-size:12.5px;">
                  <option value="by_class" ${ex.access_scope === 'by_class' ? 'selected' : ''}>Chỉ các lớp được chọn</option>
                  <option value="all_students" ${ex.access_scope === 'all_students' ? 'selected' : ''}>Tất cả học sinh của tôi</option>
                </select>
              </div>
              <div class="class-pills" id="cfg-class-picker-box" style="margin-bottom:0; ${ex.access_scope === 'all_students' ? 'display:none;' : ''}">
                ${(NP.state.classes || []).map((c) => `
                  <label class="class-pill ${selClasses.has(c.id) ? 'active' : ''}" style="cursor:pointer;">
                    <input type="checkbox" class="cfg-cls-chk" value="${c.id}" ${selClasses.has(c.id) ? 'checked' : ''} style="display:none;" />
                    Lớp ${NP.esc(c.code)} <span class="pill-count">${c.active_count}</span>
                  </label>`).join('')}
              </div>
            </div>

            <div class="form-grid-2" style="margin-top:12px;">
              <label class="switch-row"><span><strong>Trộn câu hỏi</strong> (Giữ cố định từng phần)</span><input type="checkbox" id="cfg-shuf-q" ${ex.shuffle_questions ? 'checked' : ''} /></label>
              <label class="switch-row"><span><strong>Trộn phương án</strong> (Tôn trọng khóa #)</span><input type="checkbox" id="cfg-shuf-o" ${ex.shuffle_options ? 'checked' : ''} /></label>
              <label class="switch-row"><span><strong>Giám sát 4 chỉ số &amp; Watermark Mã vnEdu</strong></span><input type="checkbox" id="cfg-ac-mon" ${ac.monitor_enabled !== false ? 'checked' : ''} /></label>
              <label class="switch-row"><span><strong>Bắt buộc toàn màn hình khi thi</strong></span><input type="checkbox" id="cfg-ac-fs" ${ac.require_fullscreen !== false ? 'checked' : ''} /></label>
              <label class="switch-row"><span><strong>Hiện nút Bảng Hằng số Vật lí tra nhanh</strong></span><input type="checkbox" id="cfg-phys-const" ${dc.show_physics_constants !== false ? 'checked' : ''} /></label>
              <label class="switch-row"><span><strong>Chế độ phòng máy</strong> (Tự đăng xuất sau khi nộp)</span><input type="checkbox" id="cfg-ac-lab" ${ac.computer_lab_auto_logout ? 'checked' : ''} /></label>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><strong>3. Công bố Điểm/Lời giải &amp; Liên kết Google Drive</strong></div>
          <div class="card-body">
            <div class="form-grid-3">
              <div class="form-group"><label class="form-label">Cho học sinh xem điểm</label>
                <select id="cfg-score-pol" class="form-control">
                  <option value="after_submit" ${ex.score_policy === 'after_submit' ? 'selected' : ''}>Ngay sau khi nộp bài</option>
                  <option value="after_all_or_close" ${ex.score_policy === 'after_all_or_close' ? 'selected' : ''}>Sau khi tất cả thi xong / hết giờ khóa</option>
                  <option value="manual" ${ex.score_policy === 'manual' ? 'selected' : ''}>Chờ GV bấm Công bố thủ công</option>
                  <option value="never" ${ex.score_policy === 'never' ? 'selected' : ''}>Không hiển thị điểm</option>
                </select>
              </div>
              <div class="form-group"><label class="form-label">Cho xem đáp án &amp; lời giải chi tiết</label>
                <select id="cfg-ans-pol" class="form-control">
                  <option value="after_submit" ${ex.answer_policy === 'after_submit' ? 'selected' : ''}>Ngay sau khi nộp bài</option>
                  <option value="after_all_or_close" ${ex.answer_policy === 'after_all_or_close' ? 'selected' : ''}>Sau khi tất cả thi xong / hết giờ khóa</option>
                  <option value="min_score" ${ex.answer_policy === 'min_score' ? 'selected' : ''}>Chỉ mở khi đạt điểm tối thiểu</option>
                  <option value="manual" ${ex.answer_policy === 'manual' ? 'selected' : ''}>Chờ GV bấm Công bố thủ công</option>
                  <option value="never" ${ex.answer_policy === 'never' ? 'selected' : ''}>Không cho xem đáp án</option>
                </select>
              </div>
              <div class="form-group"><label class="form-label">Ngưỡng điểm mở lời giải (nếu chọn)</label><input id="cfg-min-score" class="form-control" type="number" step="0.5" min="0" max="10" value="${ex.min_score_to_reveal ?? ''}" placeholder="VD: 5.0" /></div>
            </div>

            <div class="form-grid-2">
              <div class="form-group">
                <label class="form-label">${NP.icon('drive', 'ico-sm')} Link Google Drive Đáp án Tự luận / Hướng dẫn chấm</label>
                <input id="cfg-drive-key" class="form-control" type="url" value="${NP.esc(ex.essay_key_drive_url || '')}" placeholder="https://drive.google.com/file/d/... (nhẹ máy chủ)" />
                <p class="form-hint">Tự động hiện nút mở đáp án chi tiết cho học sinh khi đến giờ công bố.</p>
              </div>
              <div class="form-group">
                <label class="form-label">Ghi chú đầu đề thi</label>
                <input id="cfg-header-note" class="form-control" value="${NP.esc(dc.header_note || '')}" placeholder="VD: Cho biết T(K) = t(°C) + 273; R = 8,31 J/(mol·K)..." />
              </div>
            </div>

            <label class="switch-row">
              <span><strong>Ẩn đáp án đúng của câu làm sai</strong> (Chỉ báo sai để HS tự rà lại kiến thức)</span>
              <input type="checkbox" id="cfg-hide-wrong" ${ex.hide_wrong_answer_key ? 'checked' : ''} />
            </label>
          </div>
        </div>
      </div>
    `;

    body.querySelectorAll('.cfg-part-chk, .cfg-cls-chk').forEach((c) => { c.onchange = () => c.closest('label').classList.toggle('active', c.checked); });
    document.getElementById('cfg-scope').onchange = (e) => { document.getElementById('cfg-class-picker-box').style.display = e.target.value === 'all_students' ? 'none' : ''; };

    document.getElementById('preset-strict-1way').onclick = () => {
      document.getElementById('cfg-duration').value = 15;
      document.getElementById('cfg-exam-mode').value = 'one_by_one_locked';
      document.getElementById('cfg-max-viol').value = '1';
      document.getElementById('cfg-attempts').value = 1;
      document.getElementById('cfg-score-pol').value = 'after_all_or_close';
      document.getElementById('cfg-ans-pol').value = 'after_all_or_close';
      NP.toast('Đã áp dụng mẫu 15 phút: 1 câu/màn hình khóa tiến + tự thu bài khi thoát!', 'info');
    };
    document.getElementById('preset-strict-full').onclick = () => {
      document.getElementById('cfg-duration').value = 45;
      document.getElementById('cfg-exam-mode').value = 'full_paper';
      document.getElementById('cfg-max-viol').value = '3';
      document.getElementById('cfg-attempts').value = 1;
      document.getElementById('cfg-score-pol').value = 'after_all_or_close';
      document.getElementById('cfg-ans-pol').value = 'after_all_or_close';
      NP.toast('Đã áp dụng mẫu Kiểm tra 45 phút chuẩn!', 'info');
    };
    document.getElementById('preset-free').onclick = () => {
      document.getElementById('cfg-exam-mode').value = 'full_paper';
      document.getElementById('cfg-max-viol').value = '0';
      document.getElementById('cfg-attempts').value = 0;
      document.getElementById('cfg-score-pol').value = 'after_submit';
      document.getElementById('cfg-ans-pol').value = 'after_submit';
      document.getElementById('cfg-ac-mon').checked = false;
      document.getElementById('cfg-ac-fs').checked = false;
      NP.toast('Đã áp dụng mẫu Luyện tập tự do!', 'info');
    };
  }

  function collectSettingsForm() {
    const titleEl = document.getElementById('cfg-title');
    if (!titleEl) return;
    const ex = MOD.currentExam;
    ex.title = titleEl.value.trim();
    ex.subject = document.getElementById('cfg-subject').value.trim() || 'Vật lí';
    ex.purpose = document.getElementById('cfg-purpose').value.trim();
    ex.grade = Number(document.getElementById('cfg-grade').value) || 12;
    ex.duration_minutes = Number(document.getElementById('cfg-duration').value) || 0;
    ex.starts_at = fromLocalInputDT(document.getElementById('cfg-starts').value);
    ex.ends_at = fromLocalInputDT(document.getElementById('cfg-ends').value);
    ex.close_time_policy = document.getElementById('cfg-close-policy').value;
    ex.exam_mode = document.getElementById('cfg-exam-mode').value;
    ex.max_violations_auto_submit = Number(document.getElementById('cfg-max-viol').value) || 0;
    ex.max_attempts = Number(document.getElementById('cfg-attempts').value) || 0;
    ex.exam_password = document.getElementById('cfg-ex-pw').value.trim();
    ex.access_scope = document.getElementById('cfg-scope').value;
    ex.target_class_ids = [...document.querySelectorAll('.cfg-cls-chk:checked')].map((c) => c.value);
    ex.structure_config = Object.assign({}, ex.structure_config, {
      parts: [...document.querySelectorAll('.cfg-part-chk:checked')].map((c) => c.value)
    });
    ex.shuffle_questions = document.getElementById('cfg-shuf-q').checked;
    ex.shuffle_options = document.getElementById('cfg-shuf-o').checked;
    ex.score_policy = document.getElementById('cfg-score-pol').value;
    ex.answer_policy = document.getElementById('cfg-ans-pol').value;
    ex.min_score_to_reveal = document.getElementById('cfg-min-score').value || null;
    ex.hide_wrong_answer_key = document.getElementById('cfg-hide-wrong').checked;
    ex.essay_key_drive_url = document.getElementById('cfg-drive-key').value.trim();
    const mon = document.getElementById('cfg-ac-mon').checked;
    const fs = document.getElementById('cfg-ac-fs').checked;
    ex.anti_cheat_config = {
      monitor_enabled: mon,
      require_fullscreen: fs,
      watermark: mon,
      single_session: true,
      computer_lab_auto_logout: document.getElementById('cfg-ac-lab').checked
    };
    ex.display_config = {
      header_note: document.getElementById('cfg-header-note').value.trim(),
      reset_numbering_per_section: true,
      show_physics_constants: document.getElementById('cfg-phys-const').checked
    };
  }

  async function saveCurrentExam(status) {
    if (MOD.editorTab === 'settings') collectSettingsForm();
    const ex = MOD.currentExam;
    if (!ex.title) {
      MOD.editorTab = 'settings';
      renderExamEditor(MOD.container);
      return NP.toast('Thầy vui lòng nhập Tên đề kiểm tra trước khi lưu.', 'warn');
    }
    if (!MOD.questions.length) return NP.toast('Đề thi chưa có câu hỏi nào.', 'warn');
    if (status === 'published') {
      const missing = MOD.questions.filter((q) => !hasValidKey(q)).length;
      if (missing > 0 && !confirm(`Còn ${missing} câu hỏi chưa có đáp án đúng. Vẫn xuất bản ngay?`)) {
        MOD.editorTab = 'questions';
        renderExamEditor(MOD.container);
        return;
      }
    }

    ex.status = status;
    const payloadQuestions = MOD.questions.map((q, i) => ({
      id: q.id || null,
      section_number: q.section_number,
      section_title: q.section_title,
      display_order: i + 1,
      points: Number(q.points) || 0,
      is_pinned: !!q.is_pinned,
      is_voided: !!q.is_voided,
      q_type: q.q_type,
      cognitive_level: q.cognitive_level || 'nhan_biet',
      topic: q.topic || '',
      content_md: q.content_md || '',
      options: q.options || [],
      correct_answer: q.correct_answer || {},
      explanation_md: q.explanation_md || ''
    }));

    try {
      const res = await NP.rpc('rpc_teacher_save_exam', {
        p_token: NP.state.session.token,
        p_exam: ex,
        p_questions: payloadQuestions
      });
      ex.id = res.exam_id;
      ex.short_code = res.short_code;
      NP.toast(status === 'published' ? 'Đã xuất bản đề thi thành công!' : 'Đã lưu nháp đề thi.', 'success');
      if (status === 'published') {
        await loadExamList();
        MOD.view = 'list';
        renderExamList(MOD.container);
        openShareExamModal({ id: ex.id, title: ex.title, short_code: ex.short_code });
      }
    } catch (err) {
      NP.toast(err.message, 'error');
    }
  }

  function startCreateNewExam() {
    MOD.currentExam = defaultExamObj();
    MOD.questions = [];
    MOD.warnings = [];
    MOD.editorTab = 'import';
    MOD.view = 'editor';
    if (MOD.container && NP.state?.teacherTab === 'exams') renderExamEditor(MOD.container);
    else { NP.state.teacherTab = 'exams'; NP.renderTeacherShell(); }
  }
  NP.Modules.exams = { render, startCreateNewExam };
})();
