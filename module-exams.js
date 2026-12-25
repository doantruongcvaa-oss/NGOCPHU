// =====================================================================
// HỆ THỐNG KIỂM TRA TRỰC TUYẾN NGỌC PHÚ — BƯỚC 2B.2 (module-exams.js)
// Kho đề thi, Trình biên tập chuẩn Bộ GD&ĐT 2018, Cấu hình phòng thi
// & Chia sẻ Link + Mã QR (Tự động nạp docx-parser.js, không cần sửa HTML)
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  // Tự động nạp tệp docx-parser.js nếu chưa có trong trang
  let parserPromise = null;
  function ensureDocxParser() {
    if (NP.DocxParser) return Promise.resolve(NP.DocxParser);
    if (parserPromise) return parserPromise;
    parserPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'docx-parser.js';
      s.onload = () => (NP.DocxParser ? resolve(NP.DocxParser) : reject(new Error('Không khởi tạo được bộ đọc Word (docx-parser.js).')));
      s.onerror = () => reject(new Error('Không tìm thấy tệp docx-parser.js trên GitHub. Thầy kiểm tra lại tên tệp Bước 2B.1 nhé.'));
      document.head.appendChild(s);
    });
    return parserPromise;
  }
  ensureDocxParser().catch(() => {});

  const MOD = {
    view: 'list',        // 'list' | 'editor'
    editorTab: 'import', // 'import' | 'questions' | 'settings'
    exams: [],
    currentExam: null,
    questions: [],
    warnings: [],
    search: '',
    container: null
  };

  function defaultExamObj() {
    const allClassIds = (NP.state.classes || []).map((c) => c.id);
    return {
      id: null,
      title: '',
      description: '',
      short_code: '',
      subject: 'Vật lý',
      grade: 12,
      purpose: 'Kiểm tra thường xuyên',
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
      true_false_scale: { mode: 'progressive', '1': 10, '2': 25, '3': 50, '4': 100 },
      anti_cheat_config: {
        monitor_enabled: true,
        require_fullscreen: true,
        watermark: true,
        single_session: true,
        computer_lab_auto_logout: false
      },
      display_config: {
        header_note: '',
        pre_exam_notice_enabled: false,
        pre_exam_notice: '',
        hide_leaderboard: false,
        reset_numbering_per_section: true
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
    if (NP.DocxParser && NP.DocxParser.hasValidKey) return NP.DocxParser.hasValidKey(q);
    if (q.q_type === 'essay') return true;
    if (q.q_type === 'mcq') return !!(q.correct_answer && q.correct_answer.correct);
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

  async function loadExamList() {
    const res = await NP.rpc('rpc_teacher_list_exams', { p_token: NP.state.session.token });
    MOD.exams = res.exams || [];
  }

  // ===================================================================
  // 1. ĐIỂM VÀO CHÍNH CỦA MÔ-ĐUN KHO ĐỀ (NP.Modules.exams.render)
  // ===================================================================
  async function render(container) {
    MOD.container = container;
    if (MOD.view === 'editor' && MOD.currentExam) {
      await ensureDocxParser().catch((e) => NP.toast(e.message, 'warn'));
      renderExamEditor(container);
      return;
    }

    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 12px;"></div><p>Đang tải kho đề thi...</p></div></div>`;
    try {
      await Promise.all([loadExamList(), ensureDocxParser().catch(() => {})]);
      renderExamList(container);
    } catch (err) {
      NP.toast(err.message, 'error');
    }
  }

  // ===================================================================
  // 2. MÀN HÌNH DANH SÁCH KHO ĐỀ THI
  // ===================================================================
  function renderExamList(container) {
    const pubCount = MOD.exams.filter((e) => e.status === 'published').length;
    const totalSub = MOD.exams.reduce((acc, e) => acc + Number(e.submitted_count || 0), 0);

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Kho đề &amp; Soạn đề chuẩn Bộ GD&amp;ĐT 2018</h1>
          <p class="page-sub">Đưa nguyên đề Word (.docx) lên, tự nhận đáp án gạch chân hoặc bảng đáp án, xuất bản link gửi 4 lớp.</p>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-primary" id="btn-create-new-exam">${NP.icon('plus', 'ico-sm')} Tạo đề thi mới</button>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-ico teal">${NP.icon('fileText', 'ico-lg')}</div>
          <div><div class="stat-num">${MOD.exams.length}</div><div class="stat-label">Tổng số đề trong kho</div></div>
        </div>
        <div class="stat-card">
          <div class="stat-ico success">${NP.icon('check', 'ico-lg')}</div>
          <div><div class="stat-num">${pubCount}</div><div class="stat-label">Đề đang xuất bản</div></div>
        </div>
        <div class="stat-card">
          <div class="stat-ico warm">${NP.icon('users', 'ico-lg')}</div>
          <div><div class="stat-num">${totalSub}</div><div class="stat-label">Tổng lượt học sinh nộp bài</div></div>
        </div>
      </div>

      <div class="toolbar">
        <div class="input-with-icon search-box">
          <span class="left-ico">${NP.icon('search', 'ico-sm')}</span>
          <input id="exam-search-inp" class="form-control has-left" type="text" value="${NP.esc(MOD.search)}" placeholder="Tìm theo tên đề thi hoặc mã đề..." />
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

    document.getElementById('btn-create-new-exam').onclick = startNew;
    document.getElementById('btn-reload-exams').onclick = () => render(container);
    document.getElementById('exam-search-inp').oninput = (e) => {
      MOD.search = e.target.value;
      renderExamCards(container, startNew);
    };

    renderExamCards(container, startNew);
  }

  function renderExamCards(container, startNew) {
    const grid = document.getElementById('exam-list-grid');
    if (!grid) return;

    const q = NP.removeAccents(MOD.search.trim());
    const list = MOD.exams.filter((e) => !q || NP.removeAccents(`${e.title} ${e.short_code} ${e.subject}`).includes(q));

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="card"><div class="empty-state">
          <div class="empty-ico">${NP.icon('upload', 'ico-lg')}</div>
          <h3>${MOD.exams.length === 0 ? 'Chưa có đề thi nào trong kho' : 'Không tìm thấy đề thi phù hợp'}</h3>
          <p>Thầy bấm <strong>Tạo đề thi mới</strong> để tải lên file Word (.docx) hoàn thiện (gạch chân đáp án hoặc dán bảng đáp án) và phát link cho 4 lớp 12B1, 12B2, 12C2, 12C3.</p>
          <button class="btn btn-primary" id="btn-empty-new-exam">${NP.icon('plus', 'ico-sm')} Tạo đề thi mới</button>
        </div></div>
      `;
      const btn = document.getElementById('btn-empty-new-exam');
      if (btn) btn.onclick = startNew;
      return;
    }

    grid.innerHTML = `
      <div class="exam-card-grid">
        ${list.map((ex) => {
          const isPub = ex.status === 'published';
          const clsText = ex.access_scope === 'all_students'
            ? 'Tất cả học sinh'
            : (ex.target_class_codes && ex.target_class_codes.length ? ex.target_class_codes.join(', ') : 'Chưa chọn lớp');
          const ptsFmt = Number(ex.total_points || 0).toFixed(2).replace(/\.00$/, '');
          return `
            <div class="exam-card">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                <span class="badge ${isPub ? 'badge-success' : 'badge-warm'}">${isPub ? 'Đã xuất bản' : 'Bản nháp'}</span>
                <span class="code-mono" style="font-size:12px; color:var(--text-muted);">Mã: ${NP.esc(ex.short_code)}</span>
              </div>
              <div>
                <h3 style="font-size:15.5px; font-weight:800; margin-bottom:4px;">${NP.esc(ex.title)}</h3>
                <div style="font-size:12.5px; color:var(--text-sub);">
                  ${NP.esc(ex.subject)} • Khối ${ex.grade} • <strong>${ex.question_count} câu</strong> (${ptsFmt} điểm) • ${ex.duration_minutes > 0 ? ex.duration_minutes + ' phút' : 'Không giới hạn'}
                </div>
              </div>
              <div style="font-size:12px; color:var(--text-sub); background:var(--bg-main); padding:8px 10px; border-radius:8px; border:1px solid var(--border);">
                <div>Giao lớp: <strong>${NP.esc(clsText)}</strong></div>
                <div>Mở: ${NP.fmtDateTime(ex.starts_at)} • Khóa: ${NP.fmtDateTime(ex.ends_at)}</div>
                <div>Đã nộp: <strong>${ex.submitted_count}</strong> bài ${ex.in_progress_count > 0 ? `• <span style="color:var(--primary-hover); font-weight:700;">${ex.in_progress_count} đang thi</span>` : ''}</div>
              </div>
              <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:auto; padding-top:4px;">
                <button class="btn btn-soft btn-sm" data-ex-edit="${ex.id}">${NP.icon('edit', 'ico-sm')} Sửa / Cấu hình</button>
                ${isPub ? `<button class="btn btn-primary btn-sm" data-ex-share="${ex.id}">${NP.icon('qr', 'ico-sm')} Link &amp; QR</button>` : ''}
                <button class="btn btn-outline btn-sm" data-ex-monitor="${ex.id}">${NP.icon('chart', 'ico-sm')} Điểm</button>
                <button class="btn-icon danger" style="margin-left:auto;" data-ex-del="${ex.id}" title="Xóa đề thi">${NP.icon('trash', 'ico-sm')}</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    grid.querySelectorAll('[data-ex-edit]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          const res = await NP.rpc('rpc_teacher_get_exam_detail', {
            p_token: NP.state.session.token,
            p_exam_id: btn.dataset.exEdit
          });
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
        } catch (err) {
          NP.toast(err.message, 'error');
        }
      };
    });

    grid.querySelectorAll('[data-ex-share]').forEach((btn) => {
      btn.onclick = () => {
        const ex = MOD.exams.find((x) => x.id === btn.dataset.exShare);
        if (ex) openShareExamModal(ex);
      };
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
        if (!ex) return;
        if (!confirm(`Xóa vĩnh viễn đề "${ex.title}" và toàn bộ bài làm của học sinh trong đề này?`)) return;
        try {
          await NP.rpc('rpc_teacher_delete_exam', { p_token: NP.state.session.token, p_exam_id: ex.id });
          NP.toast('Đã xóa đề thi.', 'success');
          render(container);
        } catch (err) {
          NP.toast(err.message, 'error');
        }
      };
    });
  }

  // Modal Chia sẻ Link & Mã QR đề thi
  function openShareExamModal(ex) {
    const url = getShareUrl(ex.short_code);
    NP.openModal({
      title: `Link & Mã QR đề thi: ${ex.title}`,
      icon: 'qr',
      bodyHtml: `
        <div class="info-banner teal">
          ${NP.icon('clock', 'ico-sm')}
          <div>
            Gửi đường link hoặc mã QR này vào nhóm Zalo lớp. Nếu chưa tới giờ mở đề, học sinh sẽ vào <strong>Phòng chờ đếm ngược</strong>; khi hết giờ hệ thống tự khóa đề.
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Đường link gửi học sinh</label>
          <div style="display:flex; gap:8px;">
            <input id="share-url-inp" class="form-control code-mono" type="text" value="${NP.esc(url)}" readonly />
            <button class="btn btn-primary" id="btn-copy-share-url">${NP.icon('check', 'ico-sm')} Sao chép</button>
          </div>
          <p class="form-hint">Hoặc học sinh nhập mã đề ngắn: <strong class="code-mono">${NP.esc(ex.short_code)}</strong></p>
        </div>
        <div style="text-align:center; padding:14px; background:var(--bg-main); border-radius:12px; border:1px solid var(--border);">
          <div id="np-qr-box" style="display:inline-block; padding:12px; background:#fff; border-radius:10px; border:1px solid var(--border);"></div>
          <div style="margin-top:10px;">
            <button class="btn btn-soft btn-sm" id="btn-dl-qr">${NP.icon('download', 'ico-sm')} Tải ảnh mã QR về máy</button>
          </div>
        </div>
      `,
      footerHtml: `<button class="btn btn-outline" onclick="window.NP.closeModal()">Đóng</button>`
    });

    const qrBox = document.getElementById('np-qr-box');
    if (typeof window.QRCode !== 'undefined') {
      new window.QRCode(qrBox, { text: url, width: 185, height: 185, colorDark: '#18223A', colorLight: '#ffffff' });
    } else {
      qrBox.innerHTML = '<span style="font-size:12px;">Thư viện QR đang tải...</span>';
    }

    document.getElementById('btn-copy-share-url').onclick = async () => {
      try {
        await navigator.clipboard.writeText(url);
        NP.toast('Đã sao chép link đề thi! Thầy dán ngay vào nhóm Zalo lớp.', 'success');
      } catch (e) {
        document.getElementById('share-url-inp').select();
        document.execCommand('copy');
        NP.toast('Đã sao chép link đề thi!', 'success');
      }
    };

    document.getElementById('btn-dl-qr').onclick = () => {
      const canvas = qrBox.querySelector('canvas');
      const img = qrBox.querySelector('img');
      const dataUrl = canvas ? canvas.toDataURL('image/png') : (img ? img.src : null);
      if (!dataUrl) return;
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `QR_${ex.short_code}.png`;
      a.click();
    };
  }

  // ===================================================================
  // 3. TRÌNH BIÊN TẬP & CẤU HÌNH ĐỀ THI 3 TAB
  // ===================================================================
  function renderExamEditor(container) {
    const ex = MOD.currentExam;
    const missingCount = MOD.questions.filter((q) => !hasValidKey(q)).length;
    const totalPts = MOD.questions.reduce((s, q) => s + Number(q.points || 0), 0);

    container.innerHTML = `
      <div class="page-header">
        <div>
          <button class="btn btn-outline btn-sm" id="btn-back-exam-list" style="margin-bottom:8px;">← Quay lại Kho đề</button>
          <h1 class="page-title">${ex.id ? `Biên tập: ${NP.esc(ex.title)}` : 'Tạo đề kiểm tra mới (Chuẩn 2018)'}</h1>
          <p class="page-sub">
            Hiện có <strong>${MOD.questions.length} câu hỏi</strong> • Tổng điểm: <strong>${totalPts.toFixed(2)}</strong>
            ${missingCount > 0 ? `• <span style="color:var(--danger); font-weight:700;">Còn ${missingCount} câu chưa có đáp án đúng</span>` : '• <span style="color:var(--success); font-weight:700;">Đủ 100% đáp án</span>'}
          </p>
        </div>
        <div class="toolbar-right">
          ${ex.id ? `<button class="btn btn-soft btn-sm" id="btn-regrade-cur">${NP.icon('refresh', 'ico-sm')} Chấm lại hàng loạt</button>` : ''}
          <button class="btn btn-outline" id="btn-save-draft">Lưu nháp</button>
          <button class="btn btn-primary" id="btn-publish-exam">${NP.icon('check', 'ico-sm')} Xuất bản đề thi</button>
        </div>
      </div>

      <div class="class-pills">
        <button class="class-pill ${MOD.editorTab === 'import' ? 'active' : ''}" data-etab="import">
          1. Nhập đề Word &amp; Bảng đáp án
        </button>
        <button class="class-pill ${MOD.editorTab === 'questions' ? 'active' : ''}" data-etab="questions">
          2. Biên tập &amp; Xem trước (${MOD.questions.length} câu)
          ${missingCount > 0 ? `<span class="pill-count" style="background:var(--danger); color:#fff;">! ${missingCount}</span>` : ''}
        </button>
        <button class="class-pill ${MOD.editorTab === 'settings' ? 'active' : ''}" data-etab="settings">
          3. Cấu hình Phòng thi &amp; Thang điểm
        </button>
      </div>

      <div id="editor-tab-body"></div>
    `;

    document.getElementById('btn-back-exam-list').onclick = () => {
      MOD.view = 'list';
      render(container);
    };

    container.querySelectorAll('[data-etab]').forEach((b) => {
      b.onclick = () => {
        if (MOD.editorTab === 'settings') collectSettingsForm();
        MOD.editorTab = b.dataset.etab;
        renderExamEditor(container);
      };
    });

    document.getElementById('btn-save-draft').onclick = () => saveCurrentExam('draft');
    document.getElementById('btn-publish-exam').onclick = () => saveCurrentExam('published');

    const regradeBtn = document.getElementById('btn-regrade-cur');
    if (regradeBtn) {
      regradeBtn.onclick = async () => {
        if (!confirm('Chấm lại điểm cho toàn bộ học sinh đã nộp đề này theo đáp án vừa chỉnh sửa?')) return;
        try {
          const res = await NP.rpc('rpc_teacher_regrade_exam', { p_token: NP.state.session.token, p_exam_id: ex.id });
          NP.toast(`Đã chấm lại thành công ${res.regraded_count} bài làm!`, 'success');
        } catch (err) {
          NP.toast(err.message, 'error');
        }
      };
    }

    const body = document.getElementById('editor-tab-body');
    if (MOD.editorTab === 'import') renderImportTab(body);
    else if (MOD.editorTab === 'questions') renderQuestionsTab(body);
    else renderSettingsTab(body);
  }

  // --- TAB 1: NHẬP FILE WORD (.DOCX) + BẢNG ĐÁP ÁN NHANH ---
  function renderImportTab(body) {
    body.innerHTML = `
      <div class="form-grid-2" style="align-items:start;">
        <div class="card">
          <div class="card-header"><strong>Cách 1: Tải trực tiếp file Word (.docx) hoàn thiện</strong></div>
          <div class="card-body">
            <div class="info-banner teal">
              ${NP.icon('fileText', 'ico-sm')}
              <div>
                Tự động đọc <strong>PHẦN I, II, III</strong>, công thức Word Equation (OMML), hình vẽ, bảng biểu và tự nhận đáp án bằng <strong>gạch chân nhãn (A., a))</strong>, dấu <code>*</code>, dòng <code>Đáp án:</code> hoặc bảng đáp án sau <code>---HẾT---</code>.
              </div>
            </div>

            <label class="dropzone" for="docx-upload-inp" style="display:block; margin-bottom:14px;">
              <div style="color:var(--primary); margin-bottom:8px;">${NP.icon('upload', 'ico-lg')}</div>
              <div style="font-weight:700; margin-bottom:4px;">Bấm chọn file đề Word (.docx) từ máy tính</div>
              <div style="font-size:12.5px; color:var(--text-sub);">Tự tải hình ảnh đề thi lên máy chủ Singapore &amp; chuyển công thức sang KaTeX</div>
              <input id="docx-upload-inp" type="file" accept=".docx" style="display:none;" />
            </label>

            <div id="docx-status-box" style="display:none; margin-bottom:12px;"></div>

            <div class="info-banner warm" style="margin-bottom:0;">
              ${NP.icon('alert', 'ico-sm')}
              <div><strong>Mẹo cho file có MathType cũ (.wmf):</strong> Nếu đề Word dùng MathType kiểu cũ, trước khi tải lên thầy mở file trong Word → chọn thẻ <strong>MathType → Toggle TeX</strong> (5 giây) để chuyển toàn bộ công thức sang LaTeX <code>$...$</code>, hiển thị sắc nét 100%!</div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><strong>Cách 2: Dán Bảng đáp án nhanh (Khỏi cần gạch chân)</strong></div>
          <div class="card-body">
            <p style="font-size:13px; color:var(--text-sub); margin-bottom:12px;">
              Nếu thầy tải lên file đề sạch (chưa gạch chân đáp án), chỉ cần dán đáp án vào 3 ô dưới đây rồi bấm <strong>Áp dụng bảng đáp án</strong>:
            </p>
            <div class="form-group">
              <label class="form-label">Đáp án Phần I (Trắc nghiệm ABCD)</label>
              <input id="quick-key-p1" class="form-control code-mono" type="text" placeholder="VD: 1D 2D 3B 4B 5D... hoặc DDBBDCC..." />
              <p class="form-hint">Gõ liền chuỗi chữ cái (VD: <code>ABCD...</code>) hoặc kèm số câu (VD: <code>1A 2B 3C</code>).</p>
            </div>
            <div class="form-group">
              <label class="form-label">Đáp án Phần II (Đúng/Sai — mỗi câu 4 chữ Đ/S)</label>
              <input id="quick-key-p2" class="form-control code-mono" type="text" placeholder="VD: 1:ĐSĐĐ  2:SSĐĐ  3:ĐSĐĐ  4:SĐSS" />
            </div>
            <div class="form-group">
              <label class="form-label">Đáp án Phần III (Trả lời ngắn ≤4 ký tự, cách nhau bởi dấu |)</label>
              <input id="quick-key-p3" class="form-control code-mono" type="text" placeholder="VD: 281 | 0,21 | 121 | 4 | 0,1 | -1,5" />
            </div>
            <button class="btn btn-soft btn-block" id="btn-apply-quick-keys">
              ${NP.icon('check', 'ico-sm')} Áp dụng bảng đáp án vào ${MOD.questions.length} câu hiện có
            </button>
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:16px;">
        <div class="card-header">
          <strong>Hoặc dán nhanh văn bản đề thi (Hỗ trợ ký hiệu * và LaTeX $...$)</strong>
          <button class="btn btn-primary btn-sm" id="btn-parse-raw-text">${NP.icon('play', 'ico-sm')} Phân tích văn bản thành đề thi</button>
        </div>
        <div class="card-body">
          <textarea id="raw-exam-textarea" class="form-control" rows="7" placeholder="PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.&#10;Câu 1. [NB] Nhiệt độ $5^\circ\text{C}$ trong thang nhiệt độ K là&#10;A. 5 K.   *B. 278 K.   C. 268 K.   D. 41 K.&#10;Lời giải: $T = t + 273 = 278\text{ K}$."></textarea>
        </div>
      </div>
    `;

    document.getElementById('docx-upload-inp').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const box = document.getElementById('docx-status-box');
      box.style.display = 'block';
      box.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div id="docx-prog-txt">Đang khởi động bộ đọc Word...</div></div>`;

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
        if (res.wmfCount > 0) {
          MOD.warnings.unshift(`Phát hiện ${res.wmfCount} công thức MathType dạng ảnh cũ (.wmf) không hiển thị trực tiếp trên trình duyệt. Thầy hãy mở file Word → MathType → Toggle TeX rồi tải lại để công thức hiện sắc nét 100%, hoặc sửa nhanh tại Tab 2.`);
        }
        NP.toast(`Đã bóc tách thành công ${parsed.questions.length} câu hỏi và ${res.imageCount} hình ảnh!`, 'success');
        MOD.editorTab = 'questions';
        renderExamEditor(MOD.container);
      } catch (err) {
        box.innerHTML = `<div class="info-banner danger">${NP.icon('alert', 'ico-sm')}<div>${NP.esc(err.message)}</div></div>`;
      }
    };

    document.getElementById('btn-parse-raw-text').onclick = async () => {
      const txt = document.getElementById('raw-exam-textarea').value.trim();
      if (!txt) return NP.toast('Thầy hãy dán nội dung đề thi vào khung trước.', 'warn');
      try {
        const parser = await ensureDocxParser();
        const parsed = parser.parseExamText(txt);
        if (parsed.questions.length === 0) return NP.toast('Không tìm thấy câu hỏi nào (hãy đảm bảo mỗi câu bắt đầu bằng "Câu 1.").', 'error');
        MOD.questions = parsed.questions;
        MOD.warnings = parsed.warnings;
        NP.toast(`Đã phân tích thành công ${parsed.questions.length} câu hỏi!`, 'success');
        MOD.editorTab = 'questions';
        renderExamEditor(MOD.container);
      } catch (err) {
        NP.toast(err.message, 'error');
      }
    };

    document.getElementById('btn-apply-quick-keys').onclick = async () => {
      if (MOD.questions.length === 0) return NP.toast('Hãy tải file Word hoặc dán đề trước khi áp bảng đáp án.', 'warn');
      try {
        const parser = await ensureDocxParser();
        const updated = parser.applyQuickKeys(
          MOD.questions,
          document.getElementById('quick-key-p1').value.trim(),
          document.getElementById('quick-key-p2').value.trim(),
          document.getElementById('quick-key-p3').value.trim()
        );
        NP.toast(`Đã áp dụng bảng đáp án cho ${updated} câu hỏi!`, 'success');
        MOD.editorTab = 'questions';
        renderExamEditor(MOD.container);
      } catch (err) {
        NP.toast(err.message, 'error');
      }
    };
  }

  // --- TAB 2: BIÊN TẬP & XEM TRƯỚC CHUẨN ĐỀ THI BỘ GD&ĐT 2018 ---
  function renderQuestionsTab(body) {
    const warningsHtml = MOD.warnings.length > 0
      ? `<div class="info-banner warm">${NP.icon('alert')}<div><strong>Lưu ý sau khi đọc file:</strong><ul style="margin:4px 0 0 18px;">${MOD.warnings.map((w) => `<li>${NP.esc(w)}</li>`).join('')}</ul></div></div>`
      : '';

    let lastSec = null;
    const secSeq = { 1: 0, 2: 0, 3: 0, 4: 0 };

    const qHtml = MOD.questions.length === 0
      ? `<div class="empty-state"><h3>Chưa có câu hỏi nào</h3><p>Quay lại Tab 1 để tải file Word (.docx) hoặc bấm nút <strong>Thêm câu hỏi</strong> bên trên.</p></div>`
      : MOD.questions.map((q, idx) => {
          let secBanner = '';
          if (q.section_number !== lastSec) {
            lastSec = q.section_number;
            secBanner = `<div class="exam-section-title">${NP.esc(q.section_title || `PHẦN ${q.section_number}`)}</div>`;
          }
          secSeq[q.section_number] = (secSeq[q.section_number] || 0) + 1;
          const numShow = MOD.currentExam.display_config?.reset_numbering_per_section ? secSeq[q.section_number] : (idx + 1);
          const okKey = hasValidKey(q);

          let optionsHtml = '';
          if (q.q_type === 'mcq' || q.q_type === 'multi_select') {
            const curAns = q.q_type === 'mcq' ? [q.correct_answer?.correct] : (q.correct_answer?.correct || []);
            optionsHtml = `
              <div class="mcq-grid ${mcqCols(q.options)}">
                ${(q.options || []).map((o) => {
                  const isAns = curAns.includes(o.id);
                  return `
                    <button type="button" class="mcq-opt ${isAns ? 'is-correct' : ''}" data-pick-mcq="${idx}" data-opt="${NP.esc(o.id)}" title="Bấm để chọn làm đáp án đúng">
                      <span class="mcq-opt-label">${NP.esc(o.id)}.</span>
                      <div class="q-content" style="flex:1;">${renderHtml(o.text)}</div>
                    </button>
                  `;
                }).join('')}
              </div>
            `;
          } else if (q.q_type === 'true_false') {
            optionsHtml = `
              <div class="tf-list">
                ${(q.options || []).map((o) => {
                  const val = q.correct_answer ? q.correct_answer[o.id] : undefined;
                  return `
                    <div class="tf-row">
                      <div class="tf-text-wrap">
                        <span class="tf-opt-label">${NP.esc(o.id)})</span>
                        <div class="q-content" style="flex:1;">${renderHtml(o.text)}</div>
                      </div>
                      <div class="tf-btn-group">
                        <button type="button" class="tf-btn ${val === true ? 'correct-mark' : ''}" data-pick-tf="${idx}" data-opt="${NP.esc(o.id)}" data-val="true">Đúng</button>
                        <button type="button" class="tf-btn ${val === false ? 'active-false' : ''}" data-pick-tf="${idx}" data-opt="${NP.esc(o.id)}" data-val="false">Sai</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            `;
          } else if (q.q_type === 'short_answer') {
            const valStr = (q.correct_answer?.accepted || []).join(' | ');
            const firstAns = (q.correct_answer?.accepted || [''])[0] || '';
            const chars = firstAns.slice(0, 4).split('');
            optionsHtml = `
              <div class="short-answer-wrap">
                <div>
                  <label style="font-size:12px; font-weight:700; color:var(--text-sub); display:block; margin-bottom:4px;">Đáp án trả lời ngắn (≤4 ký tự, tự nhận dấu phẩy &amp; dấu chấm):</label>
                  <input class="form-control code-mono" style="width:230px;" type="text" data-short-ans="${idx}" value="${NP.esc(valStr)}" placeholder="VD: -1,5 hoặc 281" />
                </div>
                <div class="short-answer-boxes" title="Mô phỏng 4 ô phiếu thi 2018">
                  ${[0, 1, 2, 3].map((ci) => `<div class="short-char-box ${chars[ci] ? 'filled' : ''}">${NP.esc(chars[ci] || '')}</div>`).join('')}
                </div>
              </div>
            `;
          }

          return `
            ${secBanner}
            <div class="q-block ${okKey ? '' : 'q-missing-key'}">
              <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; padding-bottom:8px; border-bottom:1px dashed var(--border);">
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                  <span class="q-num-label">Câu ${numShow}.</span>
                  ${!okKey ? `<span class="badge badge-danger">Chưa chọn đáp án đúng</span>` : ''}
                  ${q.is_voided ? `<span class="badge badge-warm">Đã hủy câu (cộng điểm cả lớp)</span>` : ''}
                  <select class="form-control" style="width:auto; padding:4px 8px; font-size:12px;" data-q-level="${idx}">
                    <option value="nhan_biet" ${q.cognitive_level === 'nhan_biet' ? 'selected' : ''}>Nhận biết</option>
                    <option value="thong_hieu" ${q.cognitive_level === 'thong_hieu' ? 'selected' : ''}>Thông hiểu</option>
                    <option value="van_dung" ${q.cognitive_level === 'van_dung' ? 'selected' : ''}>Vận dụng</option>
                    <option value="van_dung_cao" ${q.cognitive_level === 'van_dung_cao' ? 'selected' : ''}>Vận dụng cao</option>
                  </select>
                </div>
                <div style="display:flex; align-items:center; gap:6px;">
                  <label style="font-size:12px; color:var(--text-sub);">Điểm:</label>
                  <input type="number" step="0.05" min="0" class="form-control" style="width:74px; padding:4px 8px; font-size:12.5px; text-align:center;" data-q-pts="${idx}" value="${q.points}" />
                  <button type="button" class="btn-icon ${q.is_pinned ? 'warn' : ''}" data-q-pin="${idx}" title="Ghim cố định vị trí khi trộn đề">${NP.icon('lock', 'ico-sm')}</button>
                  <button type="button" class="btn-icon" data-q-edit="${idx}" title="Sửa nội dung, chèn ảnh &amp; lời giải">${NP.icon('edit', 'ico-sm')}</button>
                  <button type="button" class="btn-icon danger" data-q-del="${idx}" title="Xóa câu hỏi">${NP.icon('trash', 'ico-sm')}</button>
                </div>
              </div>

              <div class="q-stem q-content">${renderHtml(q.content_md)}</div>
              ${optionsHtml}

              ${q.explanation_md ? `
                <details style="margin-top:10px; font-size:13px; color:var(--text-sub); background:var(--bg-main); padding:8px 12px; border-radius:8px;">
                  <summary style="cursor:pointer; font-weight:700; color:var(--primary-hover);">Lời giải gợi ý</summary>
                  <div class="q-content" style="margin-top:6px;">${renderHtml(q.explanation_md)}</div>
                </details>
              ` : ''}
            </div>
          `;
        }).join('');

    body.innerHTML = `
      ${warningsHtml}
      <div class="toolbar">
        <div class="toolbar-left">
          <button class="btn btn-soft btn-sm" id="btn-auto-score-2018">${NP.icon('settings', 'ico-sm')} Chia điểm chuẩn 2018 (0.25 / 1.0 / cân đối)</button>
          <button class="btn btn-outline btn-sm" id="btn-auto-score-equal">Chia đều tròn 10 điểm</button>
          <button class="btn btn-outline btn-sm" id="btn-add-manual-q">${NP.icon('plus', 'ico-sm')} Thêm câu hỏi</button>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-primary btn-sm" id="btn-goto-settings">Sang bước 3: Cấu hình phòng thi →</button>
        </div>
      </div>
      <div class="exam-paper" id="editor-exam-paper">${qHtml}</div>
    `;

    NP.renderMath(document.getElementById('editor-exam-paper'));

    document.getElementById('btn-auto-score-2018').onclick = () => {
      const p1 = MOD.questions.filter((q) => q.q_type === 'mcq' || q.q_type === 'multi_select');
      const p2 = MOD.questions.filter((q) => q.q_type === 'true_false');
      const p3 = MOD.questions.filter((q) => q.q_type === 'short_answer' || q.q_type === 'essay');
      p1.forEach((q) => { q.points = 0.25; });
      p2.forEach((q) => { q.points = 1.0; });
      const remain = Math.max(0, 10 - (p1.length * 0.25 + p2.length * 1.0));
      if (p3.length > 0) {
        const each = remain > 0 ? Math.round((remain / p3.length) * 100) / 100 : 0.5;
        p3.forEach((q) => { q.points = each; });
      }
      NP.toast('Đã chia điểm tự động theo chuẩn Bộ GD&ĐT 2018!', 'success');
      renderExamEditor(MOD.container);
    };

    document.getElementById('btn-auto-score-equal').onclick = () => {
      if (MOD.questions.length === 0) return;
      const each = Math.round((10 / MOD.questions.length) * 100) / 100;
      MOD.questions.forEach((q) => { q.points = each; });
      NP.toast(`Đã chia đều ${each} điểm/câu.`, 'success');
      renderExamEditor(MOD.container);
    };

    document.getElementById('btn-add-manual-q').onclick = () => openQuestionEditModal(null);
    document.getElementById('btn-goto-settings').onclick = () => { MOD.editorTab = 'settings'; renderExamEditor(MOD.container); };

    body.querySelectorAll('[data-pick-mcq]').forEach((btn) => {
      btn.onclick = () => {
        const q = MOD.questions[Number(btn.dataset.pickMcq)];
        const opt = btn.dataset.opt;
        if (q.q_type === 'mcq') {
          q.correct_answer = { correct: opt };
        } else {
          const cur = new Set(q.correct_answer?.correct || []);
          if (cur.has(opt)) cur.delete(opt); else cur.add(opt);
          q.correct_answer = { correct: [...cur].sort(), scoring_mode: q.correct_answer?.scoring_mode || 'all_or_nothing' };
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

    body.querySelectorAll('[data-q-level]').forEach((sel) => {
      sel.onchange = () => { MOD.questions[Number(sel.dataset.qLevel)].cognitive_level = sel.value; };
    });
    body.querySelectorAll('[data-q-pts]').forEach((inp) => {
      inp.onchange = () => {
        MOD.questions[Number(inp.dataset.qPts)].points = Number(inp.value) || 0;
        renderExamEditor(MOD.container);
      };
    });
    body.querySelectorAll('[data-q-pin]').forEach((btn) => {
      btn.onclick = () => {
        const q = MOD.questions[Number(btn.dataset.qPin)];
        q.is_pinned = !q.is_pinned;
        NP.toast(q.is_pinned ? 'Đã ghim cố định vị trí câu hỏi này.' : 'Đã bỏ ghim vị trí.', 'info');
        renderExamEditor(MOD.container);
      };
    });
    body.querySelectorAll('[data-q-edit]').forEach((btn) => {
      btn.onclick = () => openQuestionEditModal(Number(btn.dataset.qEdit));
    });
    body.querySelectorAll('[data-q-del]').forEach((btn) => {
      btn.onclick = () => {
        if (!confirm('Xóa câu hỏi này khỏi đề thi?')) return;
        MOD.questions.splice(Number(btn.dataset.qDel), 1);
        renderExamEditor(MOD.container);
      };
    });
  }

  // Modal Sửa / Thêm thủ công 1 câu hỏi (Chèn ảnh, công thức LaTeX, hủy câu lỗi)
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

    NP.openModal({
      title: isNew ? 'Thêm câu hỏi mới' : `Chỉnh sửa câu hỏi #${qIdx + 1}`,
      icon: 'edit',
      size: 'lg',
      bodyHtml: `
        <div class="form-grid-3">
          <div class="form-group">
            <label class="form-label">Phần thi</label>
            <select id="qe-sec" class="form-control">
              <option value="1" ${q.section_number == 1 ? 'selected' : ''}>PHẦN I (Trắc nghiệm)</option>
              <option value="2" ${q.section_number == 2 ? 'selected' : ''}>PHẦN II (Đúng/Sai)</option>
              <option value="3" ${q.section_number == 3 ? 'selected' : ''}>PHẦN III (Trả lời ngắn)</option>
              <option value="4" ${q.section_number == 4 ? 'selected' : ''}>PHẦN IV (Tự luận)</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Dạng câu hỏi</label>
            <select id="qe-type" class="form-control">
              <option value="mcq" ${q.q_type === 'mcq' ? 'selected' : ''}>Trắc nghiệm 1 đáp án</option>
              <option value="true_false" ${q.q_type === 'true_false' ? 'selected' : ''}>Đúng / Sai (4 ý)</option>
              <option value="short_answer" ${q.q_type === 'short_answer' ? 'selected' : ''}>Trả lời ngắn (≤4 ký tự)</option>
              <option value="multi_select" ${q.q_type === 'multi_select' ? 'selected' : ''}>Nhiều đáp án đúng</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Điểm câu</label>
            <input id="qe-pts" class="form-control" type="number" step="0.05" value="${q.points}" />
          </div>
        </div>

        <div class="form-group">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <label class="form-label" style="margin:0;">Nội dung câu hỏi (dùng $...$ cho công thức Toán/Lý)</label>
            <label class="btn btn-soft btn-sm" style="cursor:pointer;">
              ${NP.icon('upload', 'ico-sm')} Chèn ảnh
              <input type="file" id="qe-img-upload" accept="image/*" style="display:none;" />
            </label>
          </div>
          <textarea id="qe-content" class="form-control" rows="4">${NP.esc(q.content_md)}</textarea>
        </div>

        <div id="qe-opts-wrap"></div>

        <div class="form-group">
          <label class="form-label">Lời giải gợi ý (Hiển thị sau khi thi nếu chính sách cho phép)</label>
          <textarea id="qe-expl" class="form-control" rows="3">${NP.esc(q.explanation_md || '')}</textarea>
        </div>

        <label class="switch-row">
          <div>
            <strong>Hủy câu lỗi (Cộng tối đa điểm cho toàn lớp)</strong>
            <div style="font-size:12px; color:var(--text-sub);">Dùng khi phát hiện đề sai sau khi học sinh đã thi, sau đó bấm Chấm lại hàng loạt.</div>
          </div>
          <input type="checkbox" id="qe-voided" ${q.is_voided ? 'checked' : ''} />
        </label>
      `,
      footerHtml: `
        <button class="btn btn-outline" onclick="window.NP.closeModal()">Hủy</button>
        <button class="btn btn-primary" id="qe-save">${NP.icon('check', 'ico-sm')} Lưu câu hỏi</button>
      `
    });

    const renderOptsEditor = () => {
      const t = document.getElementById('qe-type').value;
      const wrap = document.getElementById('qe-opts-wrap');
      if (t === 'short_answer') {
        wrap.innerHTML = `
          <div class="form-group">
            <label class="form-label">Đáp án chấp nhận (≤4 ký tự, nhiều cách viết ngăn cách bởi |)</label>
            <input id="qe-short-val" class="form-control code-mono" value="${NP.esc((q.correct_answer?.accepted || []).join(' | '))}" placeholder="VD: -1,5 | -1.5" />
          </div>
        `;
      } else {
        const labels = t === 'true_false' ? ['a', 'b', 'c', 'd'] : ['A', 'B', 'C', 'D'];
        wrap.innerHTML = `
          <div class="form-group">
            <label class="form-label">Các phương án ${t === 'true_false' ? 'a) b) c) d)' : 'A. B. C. D.'}</label>
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${labels.map((lb) => {
                const cur = (q.options || []).find((x) => x.id.toLowerCase() === lb.toLowerCase()) || { id: lb, text: '' };
                return `
                  <div style="display:flex; gap:8px; align-items:center;">
                    <strong style="width:24px;">${lb}${t === 'true_false' ? ')' : '.'}</strong>
                    <input class="form-control qe-opt-inp" data-lb="${lb}" value="${NP.esc(cur.text || '')}" placeholder="Nhập nội dung phương án ${lb}..." />
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }
    };
    renderOptsEditor();
    document.getElementById('qe-type').onchange = renderOptsEditor;

    document.getElementById('qe-img-upload').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        NP.toast('Đang tải ảnh lên máy chủ...', 'info');
        const parser = await ensureDocxParser();
        const url = await parser.uploadImage(f, f.name.split('.').pop());
        const ta = document.getElementById('qe-content');
        ta.value += `\n<img src="${url}" alt="Hình minh họa" />\n`;
        NP.toast('Đã chèn ảnh vào câu hỏi!', 'success');
      } catch (err) {
        NP.toast(err.message, 'error');
      }
    };

    document.getElementById('qe-save').onclick = () => {
      const t = document.getElementById('qe-type').value;
      const sec = Number(document.getElementById('qe-sec').value);
      const secTitles = {
        1: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.',
        2: 'PHẦN II. Câu trắc nghiệm đúng sai.',
        3: 'PHẦN III. Câu trắc nghiệm trả lời ngắn.',
        4: 'PHẦN IV. Tự luận.'
      };
      if (q.section_number !== sec) q.section_title = secTitles[sec];
      q.section_number = sec;
      q.section_title = q.section_title || secTitles[sec];
      q.q_type = t;
      q.points = Number(document.getElementById('qe-pts').value) || 0.25;
      q.content_md = document.getElementById('qe-content').value.trim();
      q.explanation_md = document.getElementById('qe-expl').value.trim();
      q.is_voided = document.getElementById('qe-voided').checked;

      if (t === 'short_answer') {
        q.options = [];
        const raw = (document.getElementById('qe-short-val')?.value || '').trim();
        q.correct_answer = { accepted: raw ? raw.split('|').map((x) => x.trim()).filter(Boolean) : [] };
      } else {
        q.options = [...document.querySelectorAll('.qe-opt-inp')].map((inp) => ({
          id: inp.dataset.lb,
          text: inp.value.trim(),
          lock_pos: false,
          order_group: 0
        }));
        if (t !== origType) {
          q.correct_answer = t === 'mcq' ? { correct: '' } : t === 'multi_select' ? { correct: [], scoring_mode: 'all_or_nothing' } : {};
        }
      }

      if (isNew) MOD.questions.push(q);
      else MOD.questions[qIdx] = q;
      NP.closeModal();
      renderExamEditor(MOD.container);
    };
  }

  // --- TAB 3: CẤU HÌNH PHÒNG THI, THANG ĐIỂM & CHỐNG GIAN LẬN ---
  function renderSettingsTab(body) {
    const ex = MOD.currentExam;
    const tf = ex.true_false_scale || { mode: 'progressive', '1': 10, '2': 25, '3': 50, '4': 100 };
    const ac = ex.anti_cheat_config || {};
    const dc = ex.display_config || {};
    const selectedSet = new Set(ex.target_class_ids || []);

    body.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:16px;">
        <div class="card">
          <div class="card-header">
            <strong>1. Mẫu cấu hình nhanh &amp; Thông tin đề thi</strong>
            <div style="display:flex; gap:8px;">
              <button type="button" class="btn btn-soft btn-sm" id="preset-exam-strict">Mẫu: Kiểm tra nghiêm túc</button>
              <button type="button" class="btn btn-outline btn-sm" id="preset-exam-practice">Mẫu: Luyện tập tự do</button>
            </div>
          </div>
          <div class="card-body">
            <div class="form-group">
              <label class="form-label">Tên đề kiểm tra *</label>
              <input id="cfg-title" class="form-control" value="${NP.esc(ex.title)}" placeholder="VD: Kiểm tra Chương 1 - Vật lý 12 (Lần 1)" />
            </div>
            <div class="form-grid-3">
              <div class="form-group">
                <label class="form-label">Môn học</label>
                <input id="cfg-subject" class="form-control" value="${NP.esc(ex.subject)}" />
              </div>
              <div class="form-group">
                <label class="form-label">Khối lớp</label>
                <select id="cfg-grade" class="form-control">
                  <option value="12" ${ex.grade == 12 ? 'selected' : ''}>Khối 12</option>
                  <option value="11" ${ex.grade == 11 ? 'selected' : ''}>Khối 11</option>
                  <option value="10" ${ex.grade == 10 ? 'selected' : ''}>Khối 10</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Mục đích</label>
                <input id="cfg-purpose" class="form-control" value="${NP.esc(ex.purpose || '')}" placeholder="Kiểm tra giữa kỳ, Ôn tập..." />
              </div>
            </div>

            <div class="form-grid-4">
              <div class="form-group">
                <label class="form-label">Thời lượng (phút)</label>
                <input id="cfg-duration" class="form-control" type="number" min="0" value="${ex.duration_minutes}" />
                <p class="form-hint">0 = không giới hạn</p>
              </div>
              <div class="form-group">
                <label class="form-label">Giờ mở đề (Bắt đầu)</label>
                <input id="cfg-starts" class="form-control" type="datetime-local" value="${toLocalInputDT(ex.starts_at)}" />
              </div>
              <div class="form-group">
                <label class="form-label">Giờ khóa đề (Kết thúc)</label>
                <input id="cfg-ends" class="form-control" type="datetime-local" value="${toLocalInputDT(ex.ends_at)}" />
              </div>
              <div class="form-group">
                <label class="form-label">Chế độ hết giờ khóa đề</label>
                <select id="cfg-close-policy" class="form-control">
                  <option value="hard_close" ${ex.close_time_policy === 'hard_close' ? 'selected' : ''}>Đóng cứng (Thu bài đúng giờ khóa)</option>
                  <option value="soft_close" ${ex.close_time_policy === 'soft_close' ? 'selected' : ''}>Đủ thời lượng (Miễn vào trước giờ khóa)</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><strong>2. Giao đề theo lớp &amp; Giới hạn lượt làm</strong></div>
          <div class="card-body">
            <div class="form-grid-3">
              <div class="form-group">
                <label class="form-label">Đối tượng được phép thi</label>
                <select id="cfg-scope" class="form-control">
                  <option value="by_class" ${ex.access_scope === 'by_class' ? 'selected' : ''}>Chỉ các lớp được tick chọn</option>
                  <option value="all_students" ${ex.access_scope === 'all_students' ? 'selected' : ''}>Tất cả học sinh trong hệ thống</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Số lượt làm tối đa</label>
                <input id="cfg-attempts" class="form-control" type="number" min="0" value="${ex.max_attempts}" />
                <p class="form-hint">0 = không giới hạn (luyện tập)</p>
              </div>
              <div class="form-group">
                <label class="form-label">Mật khẩu đề thi (tùy chọn)</label>
                <input id="cfg-ex-pw" class="form-control" value="${NP.esc(ex.exam_password || '')}" placeholder="Để trống nếu không đặt" />
              </div>
            </div>

            <div class="form-group" id="cfg-class-picker-box" style="${ex.access_scope === 'all_students' ? 'display:none;' : ''}">
              <label class="form-label">Chọn các lớp được giao bài kiểm tra:</label>
              <div class="class-pills" style="margin-bottom:0;">
                ${(NP.state.classes || []).map((c) => `
                  <label class="class-pill ${selectedSet.has(c.id) ? 'active' : ''}" style="cursor:pointer;">
                    <input type="checkbox" class="cfg-cls-chk" value="${c.id}" ${selectedSet.has(c.id) ? 'checked' : ''} style="display:none;" />
                    Lớp ${NP.esc(c.code)} <span class="pill-count">${c.active_count} em</span>
                  </label>
                `).join('')}
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <strong>3. Thang điểm Đúng/Sai &amp; Trộn đề chuẩn 2018</strong>
            <div style="display:flex; gap:8px;">
              <button type="button" class="btn btn-soft btn-sm" id="tf-scale-2018">Chuẩn Bộ GD&amp;ĐT (10-25-50-100%)</button>
              <button type="button" class="btn btn-outline btn-sm" id="tf-scale-equal">Chia đều (25-50-75-100%)</button>
            </div>
          </div>
          <div class="card-body">
            <div class="form-grid-4" style="margin-bottom:14px;">
              <div class="form-group"><label class="form-label">Đúng 1 ý (%)</label><input id="cfg-tf1" class="form-control" type="number" value="${tf['1'] ?? 10}" /></div>
              <div class="form-group"><label class="form-label">Đúng 2 ý (%)</label><input id="cfg-tf2" class="form-control" type="number" value="${tf['2'] ?? 25}" /></div>
              <div class="form-group"><label class="form-label">Đúng 3 ý (%)</label><input id="cfg-tf3" class="form-control" type="number" value="${tf['3'] ?? 50}" /></div>
              <div class="form-group"><label class="form-label">Đúng 4 ý (%)</label><input id="cfg-tf4" class="form-control" type="number" value="${tf['4'] ?? 100}" /></div>
            </div>
            <div class="form-grid-2">
              <label class="switch-row"><span><strong>Trộn câu hỏi trong từng phần</strong> (Giữ cố định Phần I, II, III)</span><input type="checkbox" id="cfg-shuf-q" ${ex.shuffle_questions ? 'checked' : ''} /></label>
              <label class="switch-row"><span><strong>Trộn thứ tự đáp án</strong> (Tôn trọng khóa # và nhóm [1,2])</span><input type="checkbox" id="cfg-shuf-o" ${ex.shuffle_options ? 'checked' : ''} /></label>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><strong>4. Công bố Điểm, Đáp án &amp; Chống gian lận</strong></div>
          <div class="card-body">
            <div class="form-grid-3">
              <div class="form-group">
                <label class="form-label">Cho học sinh xem điểm</label>
                <select id="cfg-score-pol" class="form-control">
                  <option value="after_submit" ${ex.score_policy === 'after_submit' ? 'selected' : ''}>Biết điểm ngay sau khi nộp bài</option>
                  <option value="after_all_or_close" ${ex.score_policy === 'after_all_or_close' ? 'selected' : ''}>Chờ tất cả thi xong / hết giờ khóa đề</option>
                  <option value="manual" ${ex.score_policy === 'manual' ? 'selected' : ''}>Chờ thầy bấm nút Công bố thủ công</option>
                  <option value="never" ${ex.score_policy === 'never' ? 'selected' : ''}>Không hiển thị điểm</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Cho xem đáp án &amp; lời giải gợi ý</label>
                <select id="cfg-ans-pol" class="form-control">
                  <option value="after_submit" ${ex.answer_policy === 'after_submit' ? 'selected' : ''}>Xem ngay sau khi nộp bài</option>
                  <option value="after_all_or_close" ${ex.answer_policy === 'after_all_or_close' ? 'selected' : ''}>Chờ tất cả thi xong / hết giờ khóa đề</option>
                  <option value="min_score" ${ex.answer_policy === 'min_score' ? 'selected' : ''}>Chỉ mở khi đạt số điểm tối thiểu</option>
                  <option value="manual" ${ex.answer_policy === 'manual' ? 'selected' : ''}>Chờ thầy bấm Công bố thủ công</option>
                  <option value="never" ${ex.answer_policy === 'never' ? 'selected' : ''}>Không cho xem đáp án</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Ngưỡng điểm mở đáp án (nếu chọn)</label>
                <input id="cfg-min-score" class="form-control" type="number" step="0.5" min="0" max="10" value="${ex.min_score_to_reveal ?? ''}" placeholder="VD: 5.0" />
              </div>
            </div>

            <div class="form-grid-2" style="margin-bottom:14px;">
              <label class="switch-row"><span><strong>Ẩn đáp án của câu làm sai</strong> (Chỉ báo sai để HS tự làm lại)</span><input type="checkbox" id="cfg-hide-wrong" ${ex.hide_wrong_answer_key ? 'checked' : ''} /></label>
              <label class="switch-row"><span><strong>Giám sát chống gian lận 4 chỉ số</strong> (Thoát màn hình, tab, focus, AI)</span><input type="checkbox" id="cfg-ac-mon" ${ac.monitor_enabled !== false ? 'checked' : ''} /></label>
              <label class="switch-row"><span><strong>Bắt buộc toàn màn hình &amp; Watermark Mã vnEdu</strong></span><input type="checkbox" id="cfg-ac-fs" ${ac.require_fullscreen !== false ? 'checked' : ''} /></label>
              <label class="switch-row"><span><strong>Chế độ thi phòng máy</strong> (Tự đăng xuất ngay sau khi nộp bài)</span><input type="checkbox" id="cfg-ac-lab" ${ac.computer_lab_auto_logout ? 'checked' : ''} /></label>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Ghi chú đầu đề thi (Hiển thị trên đầu trang làm bài)</label>
              <input id="cfg-header-note" class="form-control" value="${NP.esc(dc.header_note || '')}" placeholder="VD: Các em làm bài nghiêm túc, không sử dụng tài liệu hay AI. Phần III tự động nhận dấu chấm và dấu phẩy." />
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('cfg-scope').onchange = (e) => {
      document.getElementById('cfg-class-picker-box').style.display = e.target.value === 'all_students' ? 'none' : '';
    };

    body.querySelectorAll('.cfg-cls-chk').forEach((chk) => {
      chk.onchange = () => chk.closest('label').classList.toggle('active', chk.checked);
    });

    document.getElementById('tf-scale-2018').onclick = () => {
      document.getElementById('cfg-tf1').value = 10;
      document.getElementById('cfg-tf2').value = 25;
      document.getElementById('cfg-tf3').value = 50;
      document.getElementById('cfg-tf4').value = 100;
    };
    document.getElementById('tf-scale-equal').onclick = () => {
      document.getElementById('cfg-tf1').value = 25;
      document.getElementById('cfg-tf2').value = 50;
      document.getElementById('cfg-tf3').value = 75;
      document.getElementById('cfg-tf4').value = 100;
    };

    document.getElementById('preset-exam-strict').onclick = () => {
      document.getElementById('cfg-attempts').value = 1;
      document.getElementById('cfg-shuf-q').checked = true;
      document.getElementById('cfg-shuf-o').checked = true;
      document.getElementById('cfg-score-pol').value = 'after_all_or_close';
      document.getElementById('cfg-ans-pol').value = 'after_all_or_close';
      document.getElementById('cfg-ac-mon').checked = true;
      document.getElementById('cfg-ac-fs').checked = true;
      NP.toast('Đã áp dụng mẫu Kiểm tra nghiêm túc!', 'info');
    };
    document.getElementById('preset-exam-practice').onclick = () => {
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
    ex.subject = document.getElementById('cfg-subject').value.trim() || 'Vật lý';
    ex.grade = Number(document.getElementById('cfg-grade').value) || 12;
    ex.purpose = document.getElementById('cfg-purpose').value.trim();
    ex.duration_minutes = Number(document.getElementById('cfg-duration').value) || 0;
    ex.starts_at = fromLocalInputDT(document.getElementById('cfg-starts').value);
    ex.ends_at = fromLocalInputDT(document.getElementById('cfg-ends').value);
    ex.close_time_policy = document.getElementById('cfg-close-policy').value;
    ex.access_scope = document.getElementById('cfg-scope').value;
    ex.max_attempts = Number(document.getElementById('cfg-attempts').value) || 0;
    ex.exam_password = document.getElementById('cfg-ex-pw').value.trim();
    ex.target_class_ids = [...document.querySelectorAll('.cfg-cls-chk:checked')].map((c) => c.value);
    ex.shuffle_questions = document.getElementById('cfg-shuf-q').checked;
    ex.shuffle_options = document.getElementById('cfg-shuf-o').checked;
    ex.score_policy = document.getElementById('cfg-score-pol').value;
    ex.answer_policy = document.getElementById('cfg-ans-pol').value;
    ex.min_score_to_reveal = document.getElementById('cfg-min-score').value || null;
    ex.hide_wrong_answer_key = document.getElementById('cfg-hide-wrong').checked;
    ex.true_false_scale = {
      mode: 'custom',
      '1': Number(document.getElementById('cfg-tf1').value) || 0,
      '2': Number(document.getElementById('cfg-tf2').value) || 0,
      '3': Number(document.getElementById('cfg-tf3').value) || 0,
      '4': Number(document.getElementById('cfg-tf4').value) || 100
    };
    ex.anti_cheat_config = {
      monitor_enabled: document.getElementById('cfg-ac-mon').checked,
      require_fullscreen: document.getElementById('cfg-ac-fs').checked,
      watermark: document.getElementById('cfg-ac-fs').checked,
      single_session: true,
      computer_lab_auto_logout: document.getElementById('cfg-ac-lab').checked
    };
    ex.display_config = Object.assign({}, ex.display_config, {
      header_note: document.getElementById('cfg-header-note').value.trim(),
      reset_numbering_per_section: true
    });
  }

  async function saveCurrentExam(status) {
    if (MOD.editorTab === 'settings') collectSettingsForm();
    const ex = MOD.currentExam;

    if (!ex.title) {
      MOD.editorTab = 'settings';
      renderExamEditor(MOD.container);
      return NP.toast('Thầy vui lòng nhập Tên đề kiểm tra trước khi lưu.', 'warn');
    }
    if (MOD.questions.length === 0) {
      return NP.toast('Đề thi chưa có câu hỏi nào.', 'warn');
    }
    if (status === 'published') {
      const missing = MOD.questions.filter((q) => !hasValidKey(q)).length;
      if (missing > 0) {
        if (!confirm(`Còn ${missing} câu hỏi chưa có đáp án đúng. Thầy có chắc muốn xuất bản ngay không?`)) {
          MOD.editorTab = 'questions';
          renderExamEditor(MOD.container);
          return;
        }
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

  NP.Modules.exams = { render };
})();
