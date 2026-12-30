// =====================================================================
// NGỌC PHÚ PHYSICS — V6.0 Pro: module-essay.js
// Phân hệ Độc lập: Chấm Tự luận Ngữ văn AI (Chấm Mở Phát Huy Năng Lực)
// - Nạp Đề & Đáp án từ file PDF / Word (.docx) -> AI bóc tách Ma trận Biểu điểm
// - Chế độ Chấm Mở (công nhận cách diễn đạt khác & ý sáng tạo chuẩn đạo đức/pháp luật)
// - Chụp giấy thi đôi 3 tấm (Trang 1 • Trải đôi Trang 2+3 tự tách • Trang 4) hoặc 4+ trang rời
// - Tự đọc SBD + Họ tên + Ngày sinh từ Phách Trang 1 -> gán học sinh lớp dạy (hoặc tự do)
// - Màn hình Duyệt 10 giây: Ảnh bài có khung điểm trắng + mực đỏ dọc lề + chỉnh -0,25/+0,25
// - Xuất PDF trả bài chuẩn Thanh tra, Xuất Excel vnEdu & Lưu Private lên Google Drive
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const EUI = {
    container: null,
    view: 'list', // 'list' | 'hub' | 'rubric' | 'capture' | 'results'
    sessions: [],
    curSession: null,
    results: [],
    aiCfg: null,
    queue: [],
    captureMode: 'single', // 'single' (4 trang riêng chuẩn nét - mặc định) | 'spread3' (tự tách ảnh ngang trải đôi)
    stagedPages: [], // array of { dataUrl, label }
    filterClass: 'all',
    filterReviewOnly: false,
    search: '',
    camStream: null,
    activeCamDeviceId: '',
    gradeAbortCtrl: null,
    gradeModelOverride: '',
    rubricImagesTmp: []
  };

  function E() { return NP.EssayEngine; }

  function styleBadge(style) {
    if (style === 'strict') return '<span class="badge badge-danger">Nghiêm khắc</span>';
    if (style === 'standard') return '<span class="badge badge-teal">Chuẩn HDC</span>';
    return '<span class="badge badge-success">Chấm Mở • Có lợi HS</span>';
  }

  function defaultEmptyRubric() {
    return {
      title: 'Kiểm tra Ngữ văn',
      grade: 11,
      max_score: 10,
      parts: [
        {
          part_code: 'I', part_name: 'ĐỌC HIỂU', max_points: 4.0,
          questions: [
            { q_id: 'I.1', label: 'Câu 1', prompt: '', max_points: 0.5, criteria: [{ c_id: 'I.1.a', name: 'Ý chính', max_points: 0.5, guide: '' }] },
            { q_id: 'I.2', label: 'Câu 2', prompt: '', max_points: 0.5, criteria: [{ c_id: 'I.2.a', name: 'Ý chính', max_points: 0.5, guide: '' }] },
            { q_id: 'I.3', label: 'Câu 3', prompt: '', max_points: 1.0, criteria: [{ c_id: 'I.3.a', name: 'Nội dung & Nghệ thuật', max_points: 1.0, guide: '' }] },
            { q_id: 'I.4', label: 'Câu 4', prompt: '', max_points: 1.0, criteria: [{ c_id: 'I.4.a', name: 'Cách hiểu vấn đề', max_points: 1.0, guide: '' }] },
            { q_id: 'I.5', label: 'Câu 5', prompt: '', max_points: 1.0, criteria: [{ c_id: 'I.5.a', name: 'Quan điểm & Lý giải', max_points: 1.0, guide: '' }] }
          ]
        },
        {
          part_code: 'II', part_name: 'VIẾT', max_points: 6.0,
          questions: [
            {
              q_id: 'II.1', label: 'Câu 1 (Đoạn NLXH)', prompt: '', max_points: 2.0,
              criteria: [
                { c_id: 'II.1.a', name: 'a. Bố cục & dung lượng', max_points: 0.25, guide: 'Đảm bảo cấu trúc đoạn văn, đúng dung lượng.' },
                { c_id: 'II.1.b', name: 'b. Xác định đúng vấn đề', max_points: 0.25, guide: 'Xác định đúng vấn đề nghị luận.' },
                { c_id: 'II.1.c', name: 'c. Triển khai hệ thống ý', max_points: 1.0, guide: 'Chấp nhận diễn đạt riêng, ý sáng tạo hợp đạo đức & pháp luật.' },
                { c_id: 'II.1.d', name: 'd. Chính tả, ngữ pháp', max_points: 0.25, guide: 'Chuẩn chính tả, ngữ pháp tiếng Việt.' },
                { c_id: 'II.1.e', name: 'e. Sáng tạo', max_points: 0.25, guide: 'Suy nghĩ sâu sắc, cách diễn đạt mới mẻ, liên hệ thực tế tốt.' }
              ]
            },
            {
              q_id: 'II.2', label: 'Câu 2 (Bài NLVH)', prompt: '', max_points: 4.0,
              criteria: [
                { c_id: 'II.2.a', name: 'a. Cấu trúc bài văn', max_points: 0.25, guide: 'Đủ Mở bài, Thân bài, Kết bài.' },
                { c_id: 'II.2.b', name: 'b. Xác định đúng vấn đề', max_points: 0.25, guide: 'Nêu đúng đối tượng/vấn đề cảm nhận.' },
                { c_id: 'II.2.c', name: 'c. Triển khai luận điểm', max_points: 3.0, guide: 'Phân tích nội dung, nghệ thuật, cảm nhận sâu sắc; có ý là có điểm.' },
                { c_id: 'II.2.d', name: 'd. Chính tả, ngữ pháp', max_points: 0.25, guide: 'Diễn đạt mạch lạc, ít lỗi chính tả.' },
                { c_id: 'II.2.e', name: 'e. Sáng tạo', max_points: 0.25, guide: 'Giọng điệu riêng, cảm xúc chân thực, liên hệ sâu.' }
              ]
            }
          ]
        }
      ]
    };
  }

  async function loadAiConfig(force = false) {
    if (EUI.aiCfg && !force) return EUI.aiCfg;
    try {
      EUI.aiCfg = await NP.rpc('rpc_essay_get_ai_config', { p_token: NP.state.session.token }, 10000);
    } catch (e) {
      EUI.aiCfg = { ok: false, error: e.message || 'Chưa chạy SQL V6.0 trên Supabase.' };
    }
    return EUI.aiCfg;
  }

  async function loadSessions() {
    const res = await NP.rpc('rpc_essay_list_sessions', { p_token: NP.state.session.token }, 12000);
    EUI.sessions = res.sessions || [];
    if (EUI.curSession) {
      const fresh = EUI.sessions.find((s) => s.id === EUI.curSession.id);
      if (fresh) EUI.curSession = fresh;
      else { EUI.curSession = null; EUI.view = 'list'; }
    }
    return EUI.sessions;
  }

  async function loadResults(sessionId) {
    if (!sessionId) { EUI.results = []; return []; }
    const res = await NP.rpc('rpc_essay_get_results', {
      p_token: NP.state.session.token,
      p_session_id: sessionId
    }, 12000);
    EUI.results = res.results || [];
    return EUI.results;
  }

  async function refreshQueue(sessionId = null) {
    if (E()?.EssayVault?.listQueue) {
      EUI.queue = await E().EssayVault.listQueue(sessionId || EUI.curSession?.id || null);
    }
    return EUI.queue;
  }

  function stopEssayCam() {
    try {
      if (EUI.camStream) { EUI.camStream.getTracks().forEach((t) => t.stop()); EUI.camStream = null; }
    } catch (e) {}
    const ov = document.getElementById('v60-cam-overlay');
    if (ov) ov.remove();
    const lb = document.getElementById('v61-page-lightbox');
    if (lb) lb.remove();
    document.body.classList.remove('v35-omr-fullscreen');
    document.body.classList.remove('v61-cam-lock');
  }

  // ===================================================================
  // 1. HỘP THOẠI CẤU HÌNH KÊNH AI NGỮ VĂN 2 TẦNG (CHUNG TRƯỜNG + CÁ NHÂN)
  // ===================================================================
  async function openAiSettingsModal() {
    const cfg = await loadAiConfig(true);
    const isAdm = !!cfg.is_admin || NP.state?.session?.user?.teacher_role === 'super_admin';
    const modeTxt = cfg.ai_mode === 'personal' ? 'Đang dùng Khóa AI cá nhân'
      : cfg.ai_mode === 'school' ? 'Đang dùng Khóa AI chung toàn trường'
      : cfg.ai_mode === 'script_builtin' ? 'Đang dùng Khóa AI gắn sẵn trong Apps Script'
      : 'Chưa cấu hình Khóa Gemini AI';

    NP.openModal({
      title: 'Cài đặt AI Chấm Tự luận Ngữ văn (V6.0)',
      icon: 'settings',
      size: 'md',
      bodyHtml: `
        <div class="info-banner ${cfg.gateway_ready && cfg.ai_mode !== 'none' ? 'teal' : 'warm'}" style="margin-bottom:10px; font-size:12.5px;">
          ${NP.icon(cfg.gateway_ready ? 'cloudCheck' : 'alert', 'ico-sm')}
          <div>
            <strong>Trạng thái:</strong> ${NP.esc(modeTxt)} • Mô hình: <code>${NP.esc(cfg.ai_model === 'gemini-2.5-flash' ? 'gemini-3.5-flash-lite' : (cfg.ai_model || 'gemini-3.5-flash-lite'))}</code><br/>
            Cổng Google Apps Script: <strong>${cfg.gateway_ready ? `Đã kết nối (${cfg.gateway_scope === 'school' ? 'Kho Chung trường' : 'Drive cá nhân'})` : 'Chưa kết nối (cần cấu hình trong Hồ sơ & Google Drive)'}</strong>
          </div>
        </div>
        ${isAdm ? `
          <div style="padding:11px 12px; border-radius:12px; border:1.5px solid #07A4B5; background:var(--bg-soft-light); margin-bottom:12px;">
            <div style="font-weight:800; font-size:13px; color:var(--primary-hover); margin-bottom:6px;">${NP.icon('crown', 'ico-sm')} Khóa Gemini AI Chung Toàn Trường (Admin cài 1 lần)</div>
            <p style="font-size:12px; color:var(--text-sub); margin-bottom:8px;">Giáo viên Tổ Ngữ văn sẽ dùng chấm bài ngay mà <strong>không cần tự tạo khóa</strong>. Lấy khóa miễn phí tại <strong>aistudio.google.com/apikey</strong>.</p>
            <label class="switch-row" style="margin-bottom:8px; background:var(--surface); padding:6px 10px; border-radius:8px; border:1px solid var(--border);">
              <span>Bật chia sẻ khóa AI chung cho giáo viên trường</span>
              <input type="checkbox" id="v60-sc-ai-en" ${cfg.school_ai_enabled !== false ? 'checked' : ''} />
            </label>
            <div class="form-group" style="margin-bottom:8px;">
              <label class="form-label">Khóa Gemini AI Chung ${cfg.school_key_masked ? `(hiện tại: ${NP.esc(cfg.school_key_masked)})` : '(chưa nhập)'}</label>
              <input id="v60-sc-ai-key" class="form-control code-mono" type="password" placeholder="Dán khóa AIza... (để trống nếu giữ nguyên khóa cũ)" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label">Mô hình AI đọc chữ viết tay</label>
              <select id="v60-ai-model" class="form-control">
                <option value="gemini-3.5-flash-lite" ${(!cfg.ai_model || cfg.ai_model === 'gemini-3.5-flash-lite' || cfg.ai_model === 'gemini-2.5-flash') ? 'selected' : ''}>Gemini 3.5 Flash-Lite (Mới nhất • Miễn phí • Khuyên dùng)</option>
                <option value="gemini-3.5-flash" ${cfg.ai_model === 'gemini-3.5-flash' ? 'selected' : ''}>Gemini 3.5 Flash (Chuyên sâu Ngữ văn)</option>
                <option value="gemini-3.0-flash" ${cfg.ai_model === 'gemini-3.0-flash' ? 'selected' : ''}>Gemini 3.0 Flash (Dự phòng ổn định)</option>
                <option value="gemini-2.5-pro" ${cfg.ai_model === 'gemini-2.5-pro' ? 'selected' : ''}>Gemini 2.5 Pro (Nếu tài khoản đã mở)</option>
              </select>
            </div>
          </div>
        ` : ''}
        <div style="padding:11px 12px; border-radius:12px; border:1px solid var(--border); background:var(--bg-main);">
          <div style="font-weight:800; font-size:13px; margin-bottom:4px;">Khóa Gemini AI cá nhân (Tùy chọn — tăng tốc riêng khi chấm cuối kỳ)</div>
          <p style="font-size:12px; color:var(--text-sub); margin-bottom:8px;">${cfg.school_ai_ready ? 'Nhà trường đã bật sẵn khóa chung — thầy/cô không cần nhập trừ khi muốn dùng hạn mức riêng.' : 'Dán khóa miễn phí từ aistudio.google.com/apikey để chấm không giới hạn.'}</p>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">Khóa cá nhân ${cfg.personal_key_masked ? `(đang dùng: ${NP.esc(cfg.personal_key_masked)})` : ''}</label>
            <input id="v60-my-ai-key" class="form-control code-mono" type="password" placeholder="Dán AIza... hoặc để trống" />
          </div>
        </div>`,
      footerHtml: `
        <button type="button" class="btn btn-outline btn-sm" id="btn-v60-ping-ai">${NP.icon('cloudCheck', 'ico-sm')} Kiểm tra AI</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-v60-save-ai">${NP.icon('save', 'ico-sm')} Lưu cấu hình</button>`
    });

    document.getElementById('btn-v60-save-ai').onclick = async () => {
      const btn = document.getElementById('btn-v60-save-ai');
      btn.disabled = true;
      try {
        const myK = document.getElementById('v60-my-ai-key')?.value?.trim();
        const scK = document.getElementById('v60-sc-ai-key')?.value?.trim();
        const scEn = isAdm ? !!document.getElementById('v60-sc-ai-en')?.checked : null;
        const mdl = isAdm ? (document.getElementById('v60-ai-model')?.value || 'gemini-3.5-flash-lite') : null;
        const res = await NP.rpc('rpc_essay_save_ai_config', {
          p_token: NP.state.session.token,
          p_personal_key: myK ? myK : null,
          p_school_key: (isAdm && scK) ? scK : null,
          p_school_enabled: scEn,
          p_ai_model: mdl
        }, 10000);
        EUI.aiCfg = res;
        NP.closeModal();
        NP.toast('Đã lưu cấu hình AI Ngữ văn thành công!', 'success');
        renderCurrentView();
      } catch (err) {
        NP.toast(err.message || 'Lỗi lưu cấu hình AI.', 'error');
        btn.disabled = false;
      }
    };

    document.getElementById('btn-v60-ping-ai').onclick = async () => {
      const btn = document.getElementById('btn-v60-ping-ai');
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang kiểm tra...`;
      try {
        const freshCfg = await loadAiConfig(true);
        const overrideK = document.getElementById('v60-my-ai-key')?.value?.trim() || document.getElementById('v60-sc-ai-key')?.value?.trim() || '';
        const pickMdl = document.getElementById('v60-ai-model')?.value || 'gemini-3.5-flash-lite';
        const testCfg = Object.assign({}, freshCfg, { ai_model: pickMdl }, overrideK ? { effective_gemini_key: overrideK } : {});
        const r = await E().postGasAction(testCfg, { action: 'ping_ai' });
        NP.toast(`Kết nối thành công! ${r?.ai?.msg || 'AI Ngữ văn sẵn sàng.'} (${r.model || ''})`, 'success');
      } catch (err) {
        NP.toast('Kiểm tra thất bại: ' + (err.message || err), 'error');
      } finally {
        btn.disabled = false; btn.innerHTML = `${NP.icon('cloudCheck', 'ico-sm')} Kiểm tra AI`;
      }
    };
  }

  // ===================================================================
  // 2. THANH ĐIỀU HƯỚNG & HEADER KỲ CHẤM NGỮ VĂN
  // ===================================================================
  function renderEssayTopBar(activeView) {
    const s = EUI.curSession;
    const aiOk = EUI.aiCfg && EUI.aiCfg.gateway_ready && EUI.aiCfg.ai_mode !== 'none';
    return `
      <div class="v60-cmd-bar">
        <div class="v60-cmd-tabs">
          <button type="button" class="v60-tab ${activeView === 'list' ? 'active' : ''}" data-ev-go="list">${NP.icon('fileText', 'ico-sm')} <span>Kỳ chấm Văn</span></button>
          ${s ? `
            <button type="button" class="v60-tab ${activeView === 'hub' ? 'active' : ''}" data-ev-go="hub">${NP.icon('home', 'ico-sm')} <span>Tổng quan</span></button>
            <button type="button" class="v60-tab ${activeView === 'rubric' ? 'active' : ''}" data-ev-go="rubric">${NP.icon('edit', 'ico-sm')} <span>Đề &amp; Đáp án</span></button>
            <button type="button" class="v60-tab ${activeView === 'capture' ? 'active' : ''}" data-ev-go="capture">${NP.icon('camera', 'ico-sm')} <span>Chụp &amp; Chấm</span></button>
            <button type="button" class="v60-tab ${activeView === 'results' ? 'active' : ''}" data-ev-go="results">${NP.icon('check', 'ico-sm')} <span>Bài chấm (${EUI.results.length})</span></button>
          ` : ''}
        </div>
        <button type="button" class="btn btn-sm ${aiOk ? 'btn-soft' : 'btn-warm'}" id="btn-v60-open-ai" style="flex-shrink:0;">
          ${NP.icon('settings', 'ico-sm')} ${aiOk ? 'AI Sẵn sàng' : 'Cài đặt AI'}
        </button>
      </div>`;
  }

  function bindEssayTopBar(el) {
    el.querySelectorAll('[data-ev-go]').forEach((b) => {
      b.onclick = () => switchSubView(b.dataset.evGo);
    });
    const bAi = document.getElementById('btn-v60-open-ai');
    if (bAi) bAi.onclick = openAiSettingsModal;
  }

  // ===================================================================
  // 3. MÀN HÌNH 1: DANH SÁCH KỲ CHẤM NGỮ VĂN & TẠO KỲ MỚI
  // ===================================================================
  function openCreateSessionModal() {
    NP.openModal({
      title: 'Tạo kỳ chấm Tự luận Ngữ văn mới',
      icon: 'plus',
      size: 'md',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label">Tên kỳ kiểm tra *</label>
          <input id="es-new-title" class="form-control" placeholder="VD: Kiểm tra Cuối HK I — Ngữ văn 11" />
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Khối lớp</label>
            <select id="es-new-grade" class="form-control">
              <option value="10">Khối 10</option>
              <option value="11" selected>Khối 11</option>
              <option value="12">Khối 12</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Bậc làm tròn điểm</label>
            <select id="es-new-step" class="form-control">
              <option value="0.25" selected>Bậc 0,25 điểm (Chuẩn THPT)</option>
              <option value="0.5">Bậc 0,5 điểm</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Chế độ chấm điểm Ngữ văn</label>
          <select id="es-new-style" class="form-control">
            <option value="open" selected>Chấm Mở — Khuyến khích năng lực &amp; Có lợi HS (Khuyên dùng)</option>
            <option value="standard">Chuẩn Hướng dẫn chấm của tổ chuyên môn</option>
            <option value="strict">Nghiêm khắc (Ôn HSG / Thi thử tốt nghiệp)</option>
          </select>
        </div>
        <div class="info-banner teal" style="font-size:12.2px; margin-bottom:0;">
          ${NP.icon('info', 'ico-sm')}
          <div>Sau khi tạo, thầy/cô tải trực tiếp <strong>file PDF hoặc file Word</strong> của Đề &amp; Đáp án để AI tự dựng ma trận biểu điểm trong 5 giây.</div>
        </div>`,
      footerHtml: `
        <button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-es-create-go">${NP.icon('check', 'ico-sm')} Tạo kỳ chấm</button>`
    });

    document.getElementById('btn-es-create-go').onclick = async () => {
      const title = document.getElementById('es-new-title').value.trim();
      if (!title) return NP.toast('Vui lòng nhập tên kỳ kiểm tra.', 'warn');
      const btn = document.getElementById('btn-es-create-go');
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang tạo...`;
      try {
        const res = await NP.rpc('rpc_essay_save_session', {
          p_token: NP.state.session.token,
          p_payload: {
            title,
            subject: 'Ngữ văn',
            grade: Number(document.getElementById('es-new-grade').value) || 11,
            grading_style: document.getElementById('es-new-style').value || 'open',
            rounding_step: Number(document.getElementById('es-new-step').value) || 0.25,
            max_score: 10.0,
            rubric_json: defaultEmptyRubric()
          }
        });
        NP.closeModal();
        await loadSessions();
        EUI.curSession = EUI.sessions.find((x) => x.id === res.id) || EUI.sessions[0];
        EUI.results = [];
        EUI.view = 'rubric';
        NP.toast('Đã tạo kỳ chấm Ngữ văn! Hãy nạp Đề & Đáp án ngay.', 'success');
        renderCurrentView();
      } catch (err) {
        NP.toast(err.message || 'Lỗi tạo kỳ chấm.', 'error');
        btn.disabled = false; btn.innerHTML = `${NP.icon('check', 'ico-sm')} Tạo kỳ chấm`;
      }
    };
  }

  function renderListView(el) {
    const aiOk = EUI.aiCfg && EUI.aiCfg.gateway_ready && EUI.aiCfg.ai_mode !== 'none';
    el.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Chấm Tự luận Ngữ văn (AI Chấm Mở)</h1>
          <p class="page-sub">Đọc chữ viết tay theo ngữ cảnh • Công nhận diễn đạt riêng &amp; ý sáng tạo • Ghi điểm mực đỏ trực tiếp lên bài làm.</p>
        </div>
        <div class="toolbar-right">
          <button type="button" class="btn btn-primary btn-sm" id="btn-es-new">${NP.icon('plus', 'ico-sm')} Tạo kỳ chấm Văn</button>
        </div>
      </div>
      ${renderEssayTopBar('list')}
      ${!aiOk ? `
        <div class="info-banner warm" style="margin-bottom:12px; align-items:center; justify-content:space-between; flex-wrap:wrap;">
          <div style="display:flex; gap:8px; align-items:center; flex:1; min-width:220px;">
            ${NP.icon('alert', 'ico-sm')}
            <div><strong>Cần hoàn tất 1 bước kết nối AI:</strong> Dán khóa Gemini AI miễn phí (từ <code>aistudio.google.com</code>) trong mục <strong>Cài đặt AI</strong> và cập nhật mã <code>V60_GoogleAppsScript_Drive_Va_AI_NguVan.gs</code>.</div>
          </div>
          <button type="button" class="btn btn-warm btn-sm" id="btn-es-setup-ai-now">Cài đặt ngay</button>
        </div>` : ''}
      ${!EUI.sessions.length ? `
        <div class="card"><div class="empty-state">
          <div class="empty-ico">${NP.icon('edit', 'ico-lg')}</div>
          <h3>Chưa có kỳ chấm Tự luận Ngữ văn nào</h3>
          <p style="max-width:460px; margin:6px auto 14px;">Tạo kỳ chấm đầu tiên, nạp file PDF/Word Đề &amp; Đáp án của Tổ Ngữ văn rồi chụp ảnh bài thi viết tay để AI chấm theo hướng mở có lợi cho học sinh.</p>
          <button type="button" class="btn btn-primary btn-sm" id="btn-es-new-empty">${NP.icon('plus', 'ico-sm')} Tạo kỳ chấm Ngữ văn ngay</button>
        </div></div>
      ` : `
        <div class="v60-sess-grid">
          ${EUI.sessions.map((s) => `
            <div class="v60-sess-card" data-open-es="${s.id}">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
                <span class="badge badge-teal">Ngữ văn • Khối ${s.grade}</span>
                ${styleBadge(s.grading_style)}
              </div>
              <h3 class="v60-sess-title">${NP.esc(s.title)}</h3>
              <div class="v60-sess-meta">
                <span><strong>${s.graded_count || 0}</strong> bài đã chấm</span>
                ${s.review_count > 0 ? `<span class="badge badge-warm" style="font-size:10.5px;">⚑ ${s.review_count} cần duyệt</span>` : ''}
                <span style="margin-left:auto;">${NP.fmtDateTime(s.updated_at)}</span>
              </div>
              <div class="v60-sess-acts">
                <button type="button" class="btn btn-primary btn-sm" data-es-quick-cap="${s.id}" style="flex:1;">${NP.icon('camera', 'ico-sm')} Chụp &amp; Chấm</button>
                <button type="button" class="btn btn-soft btn-sm" data-es-open-res="${s.id}">${NP.icon('fileText', 'ico-sm')} Bài chấm</button>
                <button type="button" class="btn-icon danger" data-es-del="${s.id}" title="Xóa kỳ chấm">${NP.icon('trash', 'ico-sm')}</button>
              </div>
            </div>`).join('')}
        </div>`}`;

    bindEssayTopBar(el);
    const bNew = document.getElementById('btn-es-new');
    if (bNew) bNew.onclick = openCreateSessionModal;
    const bNewE = document.getElementById('btn-es-new-empty');
    if (bNewE) bNewE.onclick = openCreateSessionModal;
    const bSetup = document.getElementById('btn-es-setup-ai-now');
    if (bSetup) bSetup.onclick = openAiSettingsModal;

    el.querySelectorAll('[data-open-es]').forEach((card) => {
      card.onclick = async (ev) => {
        if (ev.target.closest('button')) return;
        const s = EUI.sessions.find((x) => x.id === card.dataset.openEs);
        if (!s) return;
        EUI.curSession = s;
        await Promise.all([loadResults(s.id), refreshQueue(s.id)]);
        EUI.view = 'hub';
        renderCurrentView();
      };
    });
    el.querySelectorAll('[data-es-quick-cap]').forEach((b) => {
      b.onclick = async () => {
        const s = EUI.sessions.find((x) => x.id === b.dataset.esQuickCap);
        if (!s) return;
        EUI.curSession = s;
        await Promise.all([loadResults(s.id), refreshQueue(s.id)]);
        EUI.view = 'capture';
        renderCurrentView();
      };
    });
    el.querySelectorAll('[data-es-open-res]').forEach((b) => {
      b.onclick = async () => {
        const s = EUI.sessions.find((x) => x.id === b.dataset.esOpenRes);
        if (!s) return;
        EUI.curSession = s;
        await loadResults(s.id);
        EUI.view = 'results';
        renderCurrentView();
      };
    });
    el.querySelectorAll('[data-es-del]').forEach((b) => {
      b.onclick = async () => {
        const s = EUI.sessions.find((x) => x.id === b.dataset.esDel);
        if (!s || !confirm(`Xóa kỳ chấm "${s.title}" và toàn bộ bài đã chấm bên trong?`)) return;
        try {
          await NP.rpc('rpc_essay_delete_session', { p_token: NP.state.session.token, p_session_id: s.id });
          if (EUI.curSession?.id === s.id) EUI.curSession = null;
          await loadSessions();
          NP.toast('Đã xóa kỳ chấm Ngữ văn.', 'success');
          renderCurrentView();
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });
  }

  // ===================================================================
  // 4. MÀN HÌNH 2: TỔNG QUAN KỲ CHẤM NGỮ VĂN (HUB 4 MỤC GỌN SÁNG)
  // ===================================================================
  function renderHubView(el) {
    const s = EUI.curSession;
    const rubParts = s?.rubric_json?.parts || [];
    const qCnt = rubParts.reduce((a, p) => a + (p.questions?.length || 0), 0);
    const revCnt = EUI.results.filter((r) => r.needs_review && !r.teacher_approved).length;
    const avgSc = EUI.results.length
      ? E().fmtVn2(EUI.results.reduce((a, r) => a + Number(r.total_score || 0), 0) / EUI.results.length)
      : '—';

    el.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${NP.esc(s.title)}</h1>
          <p class="page-sub">Môn Ngữ văn • Khối ${s.grade} • ${styleBadge(s.grading_style)} • Làm tròn bậc ${E().fmtVn(s.rounding_step)}đ</p>
        </div>
      </div>
      ${renderEssayTopBar('hub')}
      <div class="v53-inline-stats">
        <div class="v53-is-card">
          <div class="v53-is-top"><span class="v53-is-ico teal">${NP.icon('fileText', 'ico-sm')}</span><strong class="v53-is-num">${EUI.results.length}</strong></div>
          <div class="v53-is-lbl">Bài văn đã chấm</div>
        </div>
        <div class="v53-is-card">
          <div class="v53-is-top"><span class="v53-is-ico success">${NP.icon('chart', 'ico-sm')}</span><strong class="v53-is-num">${avgSc}</strong></div>
          <div class="v53-is-lbl">Điểm trung bình /10</div>
        </div>
        <div class="v53-is-card">
          <div class="v53-is-top"><span class="v53-is-ico warm">${NP.icon('flag', 'ico-sm')}</span><strong class="v53-is-num">${revCnt}</strong></div>
          <div class="v53-is-lbl">Bài có cờ cần GV duyệt</div>
        </div>
      </div>
      <div class="v53-primary-grid">
        <button type="button" class="v53-tile t-purple" data-es-hub="rubric">
          <div class="v53-tile-top"><span class="v53-tile-ico">${NP.icon('edit', 'ico-lg')}</span><span class="v53-tile-arr">→</span></div>
          <div class="v53-tile-title">1. Đề thi &amp; Dàn ý đáp án</div>
          <div class="v53-tile-desc">${qCnt} câu trong ma trận biểu điểm • Nạp file PDF/Word để AI tự bóc tách</div>
        </button>
        <button type="button" class="v53-tile t-teal" data-es-hub="capture">
          <div class="v53-tile-top"><span class="v53-tile-ico">${NP.icon('camera', 'ico-lg')}</span><span class="v53-tile-arr">→</span></div>
          <div class="v53-tile-title">2. Chụp giấy thi &amp; Chấm AI</div>
          <div class="v53-tile-desc">Trải đôi 3 tấm (tự tách Tr2+3) hoặc chọn ảnh sẵn • Hàng đợi: ${EUI.queue.length} bài</div>
        </button>
        <button type="button" class="v53-tile t-blue" data-es-hub="results">
          <div class="v53-tile-top"><span class="v53-tile-ico">${NP.icon('check', 'ico-lg')}</span><span class="v53-tile-arr">→</span></div>
          <div class="v53-tile-title">3. Duyệt bài &amp; Xuất PDF/Excel</div>
          <div class="v53-tile-desc">Xem bài có khung điểm trắng + mực đỏ dọc lề • Xuất PDF Thanh tra &amp; Excel vnEdu</div>
        </button>
        <button type="button" class="v53-tile t-amber" id="btn-es-hub-export-xls">
          <div class="v53-tile-top"><span class="v53-tile-ico">${NP.icon('download', 'ico-lg')}</span><span class="v53-tile-arr">→</span></div>
          <div class="v53-tile-title">4. Xuất Sổ điểm Excel vnEdu</div>
          <div class="v53-tile-desc">Xuất nhanh bảng điểm chi tiết từng câu Đọc hiểu, Viết &amp; nhận xét Thông tư 22</div>
        </button>
      </div>`;

    bindEssayTopBar(el);
    el.querySelectorAll('[data-es-hub]').forEach((b) => { b.onclick = () => switchSubView(b.dataset.esHub); });
    document.getElementById('btn-es-hub-export-xls').onclick = () => exportEssayExcel();
  }

  // ===================================================================
  // 5. MÀN HÌNH 3: NẠP ĐỀ & ĐÁP ÁN (PDF/WORD) + BIÊN TẬP DÀN Ý CHẤM MỞ
  // ===================================================================
  function renderRubricView(el) {
    const s = EUI.curSession;
    const rub = (s.rubric_json && Array.isArray(s.rubric_json.parts) && s.rubric_json.parts.length)
      ? s.rubric_json : defaultEmptyRubric();

    el.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Đề thi &amp; Dàn ý Chấm Mở — ${NP.esc(s.title)}</h1>
          <p class="page-sub">Nạp trực tiếp file PDF hoặc Word của Tổ Ngữ văn, AI tự bóc tách Ma trận Biểu điểm &amp; tiêu chí chấm mở.</p>
        </div>
        <div class="toolbar-right">
          <button type="button" class="btn btn-primary btn-sm" id="btn-es-save-rubric">${NP.icon('save', 'ico-sm')} Lưu Đề &amp; Dàn ý</button>
        </div>
      </div>
      ${renderEssayTopBar('rubric')}

      <div class="form-grid-2" style="align-items:start;">
        <div class="card">
          <div class="card-header"><strong>Bước 1: Nạp Đề &amp; Hướng dẫn chấm (PDF / Word)</strong></div>
          <div class="card-body">
            <div class="form-grid-2" style="margin-bottom:8px;">
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label">Chế độ chấm Ngữ văn</label>
                <select id="er-style" class="form-control">
                  <option value="open" ${s.grading_style === 'open' ? 'selected' : ''}>Chấm Mở — Khuyến khích năng lực (Mặc định)</option>
                  <option value="standard" ${s.grading_style === 'standard' ? 'selected' : ''}>Chuẩn Hướng dẫn chấm</option>
                  <option value="strict" ${s.grading_style === 'strict' ? 'selected' : ''}>Nghiêm khắc (Ôn HSG / Thi thử TN)</option>
                </select>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label">Bậc làm tròn</label>
                <select id="er-step" class="form-control">
                  <option value="0.25" ${Number(s.rounding_step) !== 0.5 ? 'selected' : ''}>0,25 điểm</option>
                  <option value="0.5" ${Number(s.rounding_step) === 0.5 ? 'selected' : ''}>0,50 điểm</option>
                </select>
              </div>
            </div>

            <div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px; margin-bottom:10px;">
              <label class="btn btn-soft btn-sm" style="cursor:pointer; justify-content:center;">
                ${NP.icon('upload', 'ico-sm')} Nạp file Đề (.pdf / .docx)
                <input type="file" id="er-exam-file" accept=".pdf,.docx,.txt,image/*" style="display:none;" />
              </label>
              <label class="btn btn-soft btn-sm" style="cursor:pointer; justify-content:center;">
                ${NP.icon('upload', 'ico-sm')} Nạp file Đáp án (.pdf / .docx)
                <input type="file" id="er-rub-file" accept=".pdf,.docx,.txt,image/*" style="display:none;" />
              </label>
            </div>

            <div class="form-group">
              <label class="form-label">Nội dung Đề kiểm tra (tự trích từ file hoặc dán trực tiếp)</label>
              <textarea id="er-exam-txt" class="form-control" rows="5" placeholder="Tải file Đề PDF/Word hoặc dán nội dung đề thi tại đây...">${NP.esc(s.exam_text || '')}</textarea>
            </div>
            <div class="form-group">
              <label class="form-label">Nội dung Đáp án &amp; Hướng dẫn chấm</label>
              <textarea id="er-rub-txt" class="form-control" rows="6" placeholder="Tải file Đáp án PDF/Word hoặc dán dàn ý hướng dẫn chấm tại đây...">${NP.esc(s.rubric_text || '')}</textarea>
            </div>

            <button type="button" class="btn btn-primary btn-block" id="btn-er-ai-parse">
              ${NP.icon('play', 'ico-sm')} AI Bóc tách tự động thành Ma trận Biểu điểm
            </button>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <strong>Bước 2: Ma trận Biểu điểm chi tiết (${E().fmtVn(rub.max_score || 10)}đ)</strong>
            <span class="badge badge-teal">${(rub.parts || []).reduce((a, p) => a + (p.questions?.length || 0), 0)} câu</span>
          </div>
          <div class="card-body" id="er-matrix-view">
            ${buildRubricPreviewHtml(rub)}
          </div>
        </div>
      </div>`;

    bindEssayTopBar(el);

    const handleFileUpload = async (inputEl, targetTaId, kindLabel) => {
      const file = inputEl.files && inputEl.files[0];
      if (!file) return;
      NP.toast(`Đang đọc file ${kindLabel} (${file.name})...`, 'info');
      try {
        const res = await E().extractUploadedDocFile(file);
        if (res.text) {
          document.getElementById(targetTaId).value = res.text;
        }
        if (res.images && res.images.length) {
          EUI.rubricImagesTmp = [...EUI.rubricImagesTmp, ...res.images].slice(0, 8);
          NP.toast(`Đã chuyển ${res.images.length} trang ảnh scan của ${kindLabel} để AI đọc trực tiếp!`, 'success');
        } else {
          NP.toast(`Đã đọc xong ${kindLabel} (${res.text.length} ký tự)! Bấm "AI Bóc tách tự động" để dựng biểu điểm.`, 'success');
        }
      } catch (err) {
        NP.toast(err.message || `Không đọc được tệp ${kindLabel}.`, 'error');
      } finally {
        inputEl.value = '';
      }
    };

    document.getElementById('er-exam-file').onchange = (e) => handleFileUpload(e.target, 'er-exam-txt', 'Đề thi');
    document.getElementById('er-rub-file').onchange = (e) => handleFileUpload(e.target, 'er-rub-txt', 'Đáp án');

    document.getElementById('btn-er-ai-parse').onclick = async () => {
      const examText = document.getElementById('er-exam-txt').value.trim();
      const rubricText = document.getElementById('er-rub-txt').value.trim();
      if (!examText && !rubricText && !EUI.rubricImagesTmp.length) {
        return NP.toast('Vui lòng nạp file hoặc dán nội dung Đề / Đáp án trước.', 'warn');
      }
      const cfg = await loadAiConfig(true);
      if (!cfg.gateway_ready) return openAiSettingsModal();
      const btn = document.getElementById('btn-er-ai-parse');
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> AI đang bóc tách Ma trận Ngữ văn...`;
      try {
        const res = await E().postGasAction(cfg, {
          action: 'parse_essay_rubric',
          examText, rubricText,
          images: EUI.rubricImagesTmp
        });
        if (!res.rubric || !Array.isArray(res.rubric.parts)) throw new Error('AI không nhận diện được cấu trúc phần/câu.');
        s.exam_text = examText;
        s.rubric_text = rubricText;
        s.rubric_json = res.rubric;
        s.max_score = Number(res.rubric.max_score) || 10.0;
        EUI.rubricImagesTmp = [];
        document.getElementById('er-matrix-view').innerHTML = buildRubricPreviewHtml(s.rubric_json);
        await saveCurrentSessionData(true);
        NP.toast('AI đã bóc tách xong Ma trận Biểu điểm & tự động lưu!', 'success');
      } catch (err) {
        NP.toast(err.message || 'Lỗi bóc tách biểu điểm.', 'error');
      } finally {
        btn.disabled = false; btn.innerHTML = `${NP.icon('play', 'ico-sm')} AI Bóc tách tự động thành Ma trận Biểu điểm`;
      }
    };

    document.getElementById('btn-es-save-rubric').onclick = () => saveCurrentSessionData(false);
  }

  function buildRubricPreviewHtml(rub) {
    const parts = rub?.parts || [];
    if (!parts.length) return '<div style="font-size:13px; color:var(--text-muted);">Chưa có cấu trúc biểu điểm.</div>';
    return parts.map((pt) => `
      <div class="v60-rub-part">
        <div class="v60-rub-ph">
          <strong>Phần ${NP.esc(pt.part_code || '')}. ${NP.esc(pt.part_name || '')}</strong>
          <span class="badge badge-teal">${E().fmtVn(pt.max_points || 0)} điểm</span>
        </div>
        ${(pt.questions || []).map((q) => `
          <div class="v60-rub-q">
            <div style="display:flex; justify-content:space-between; gap:8px;">
              <strong>${NP.esc(q.label || q.q_id)}</strong>
              <strong style="color:#C81E1E;">${E().fmtVn(q.max_points || 0)}đ</strong>
            </div>
            ${q.prompt ? `<div style="font-size:11.8px; color:var(--text-sub); margin-top:2px;">${NP.esc(q.prompt)}</div>` : ''}
            ${Array.isArray(q.criteria) && q.criteria.length ? `
              <div class="v60-rub-crits">
                ${q.criteria.map((cr) => `
                  <div class="v60-rub-cr">
                    <span>• <strong>${NP.esc(cr.name)}</strong> (${E().fmtVn(cr.max_points)}đ):</span>
                    <span style="color:var(--text-sub);">${NP.esc(cr.guide || '')}</span>
                  </div>`).join('')}
              </div>` : ''}
          </div>`).join('')}
      </div>`).join('');
  }

  async function saveCurrentSessionData(silent = false) {
    const s = EUI.curSession;
    if (!s) return;
    const styleEl = document.getElementById('er-style');
    const stepEl = document.getElementById('er-step');
    const exEl = document.getElementById('er-exam-txt');
    const rbEl = document.getElementById('er-rub-txt');
    if (styleEl) s.grading_style = styleEl.value;
    if (stepEl) s.rounding_step = Number(stepEl.value) || 0.25;
    if (exEl) s.exam_text = exEl.value.trim();
    if (rbEl) s.rubric_text = rbEl.value.trim();

    await NP.rpc('rpc_essay_save_session', {
      p_token: NP.state.session.token,
      p_payload: {
        id: s.id, title: s.title, subject: s.subject, grade: s.grade,
        grading_style: s.grading_style, rounding_step: s.rounding_step,
        max_score: s.max_score || 10,
        exam_text: s.exam_text, rubric_text: s.rubric_text, rubric_json: s.rubric_json
      }
    });
    if (!silent) NP.toast('Đã lưu Đề thi & Dàn ý Chấm Mở!', 'success');
  }

  // ===================================================================
  // 6. MÀN HÌNH 4 (V6.1 PRO): CHỤP CAMERA GÓC RỘNG 0.5x / CAMERA GỐC,
  //    TẢI ẢNH + PDF CAMSCANNER, KÉO THẢ SẮP XẾP TRANG & CHỐNG TREO AI
  // ===================================================================
  function openPageLightbox(idx) {
    const pg = EUI.stagedPages[idx];
    if (!pg) return;
    const old = document.getElementById('v61-page-lightbox');
    if (old) old.remove();
    const lb = document.createElement('div');
    lb.id = 'v61-page-lightbox';
    lb.className = 'v61-lightbox no-print';
    lb.innerHTML = `
      <div class="v61-lb-head">
        <strong>Trang ${idx + 1} / ${EUI.stagedPages.length} ${pg.label ? `• ${NP.esc(pg.label)}` : ''}</strong>
        <div style="display:flex; gap:6px;">
          <button type="button" class="btn btn-outline btn-sm" id="v61-lb-rot" style="color:#fff; border-color:rgba(255,255,255,0.4);">↻ Xoay 90°</button>
          <button type="button" class="btn btn-outline btn-sm" id="v61-lb-split" style="color:#fff; border-color:rgba(255,255,255,0.4);">✂ Tách đôi Trái/Phải</button>
          <button type="button" class="btn btn-primary btn-sm" id="v61-lb-close">Đóng</button>
        </div>
      </div>
      <div class="v61-lb-body"><img src="${pg.dataUrl}" alt="Trang ${idx + 1}" /></div>`;
    document.body.appendChild(lb);
    lb.querySelector('#v61-lb-close').onclick = () => lb.remove();
    lb.onclick = (e) => { if (e.target === lb) lb.remove(); };
    lb.querySelector('#v61-lb-rot').onclick = async () => {
      EUI.stagedPages[idx].dataUrl = await E().rotateDataUrl(EUI.stagedPages[idx].dataUrl, 90);
      lb.remove();
      renderCaptureView(EUI.container);
      openPageLightbox(idx);
    };
    lb.querySelector('#v61-lb-split').onclick = async () => {
      if (!confirm(`Tách đôi Trang ${idx + 1} thành 2 trang riêng (nửa Trái và nửa Phải)?`)) return;
      const [pL, pR] = await E().splitDoubleSpreadDataUrl(EUI.stagedPages[idx].dataUrl, false);
      EUI.stagedPages.splice(idx, 1, { dataUrl: pL, label: 'Tách trái' }, { dataUrl: pR, label: 'Tách phải' });
      lb.remove();
      NP.toast('Đã tách đôi thành 2 trang riêng!', 'success');
      renderCaptureView(EUI.container);
    };
  }

  async function ingestUploadedFiles(files, autoSpreadCheck = false) {
    // Sắp xếp tự nhiên theo tên tệp để giữ đúng thứ tự 1, 2, 3, 4 (không bị đảo trang!)
    const sorted = [...files].sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''), 'vi', { numeric: true, sensitivity: 'base' })
    );
    let added = 0;
    for (let i = 0; i < sorted.length; i++) {
      const f = sorted[i];
      const nm = (f.name || '').toLowerCase();
      if (nm.endsWith('.pdf')) {
        NP.toast(`Đang trích xuất các trang từ PDF "${f.name}"...`, 'info');
        const pdfImgs = await E().extractPdfPagesAsImages(f, 8);
        pdfImgs.forEach((u, pi) => {
          EUI.stagedPages.push({ dataUrl: u, label: `PDF Tr.${pi + 1}` });
          added++;
        });
        continue;
      }
      if (autoSpreadCheck) {
        const rawUrl = await E().fileToEnhancedDataUrl(f, 2200, 0.88, false);
        const isWide = await E().isLikelyDoubleSpread(rawUrl);
        if (isWide) {
          const [pL, pR] = await E().splitDoubleSpreadDataUrl(rawUrl, false);
          EUI.stagedPages.push({ dataUrl: pL, label: 'Tách đôi (Trái)' });
          EUI.stagedPages.push({ dataUrl: pR, label: 'Tách đôi (Phải)' });
          added += 2;
          continue;
        }
        const cleanUrl = await E().processSourceToPageDataUrl(rawUrl, 1600, 0.85, true);
        EUI.stagedPages.push({ dataUrl: cleanUrl, label: f.name ? f.name.replace(/\.[^.]+$/, '').slice(0, 18) : '' });
        added++;
      } else {
        const pgUrl = await E().fileToEnhancedDataUrl(f, 1600, 0.85, true);
        EUI.stagedPages.push({ dataUrl: pgUrl, label: f.name ? f.name.replace(/\.[^.]+$/, '').slice(0, 18) : '' });
        added++;
      }
    }
    return added;
  }

  function renderCaptureView(el) {
    const s = EUI.curSession;
    const isSpread = EUI.captureMode === 'spread3';
    const activeModel = EUI.gradeModelOverride || (EUI.aiCfg?.ai_model === 'gemini-2.5-flash' ? 'gemini-3.5-flash-lite' : (EUI.aiCfg?.ai_model || 'gemini-3.5-flash-lite'));

    el.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Chụp &amp; Chấm bài Ngữ văn — ${NP.esc(s.title)}</h1>
          <p class="page-sub">Camera tràn màn hình hỗ trợ 0.5x &amp; Camera gốc siêu nét • Tải ảnh hoặc PDF CamScanner • Kéo thả xếp đúng thứ tự trang.</p>
        </div>
      </div>
      ${renderEssayTopBar('capture')}

      <div class="card" style="margin-bottom:12px;">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <strong>Bộ trang bài làm (${EUI.stagedPages.length} trang)</strong>
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            <button type="button" class="btn btn-sm ${!isSpread ? 'btn-primary' : 'btn-outline'}" id="btn-cap-m-single" style="font-size:11.5px; padding:4px 9px;">Từng trang chuẩn nét (Khuyên dùng)</button>
            <button type="button" class="btn btn-sm ${isSpread ? 'btn-primary' : 'btn-outline'}" id="btn-cap-m-spread" style="font-size:11.5px; padding:4px 9px;">Tự tách ảnh ngang trải đôi</button>
          </div>
        </div>
        <div class="card-body">
          <div class="v61-input-grid">
            <label class="btn btn-primary v61-cap-cta" style="cursor:pointer;">
              ${NP.icon('camera', 'ico-sm')}
              <span><strong>Chụp Camera gốc (Siêu nét 0.5x/1x)</strong><small>Khuyên dùng trên điện thoại • Lấy nét cực rõ</small></span>
              <input type="file" id="es-native-cam" accept="image/*" capture="environment" style="display:none;" />
            </label>
            <button type="button" class="btn btn-soft v61-cap-cta" id="btn-es-open-cam">
              ${NP.icon('camera', 'ico-sm')}
              <span><strong>Camera trực tiếp (Tràn màn hình)</strong><small>Chụp liên tục nhiều trang • Đổi ống kính 0.5x/1x</small></span>
            </button>
            <label class="btn btn-outline v61-cap-cta" style="cursor:pointer;">
              ${NP.icon('upload', 'ico-sm')}
              <span><strong>Chọn ảnh hoặc PDF CamScanner</strong><small>Giữ nguyên khung ảnh, không cắt chữ</small></span>
              <input type="file" id="es-pick-photos" accept="image/*,.pdf" multiple style="display:none;" />
            </label>
          </div>

          ${EUI.stagedPages.length ? `
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin:12px 0 8px;">
              <div style="font-size:12px; color:var(--text-sub); font-weight:600;">
                💡 <strong>Kéo thả chuột</strong> hoặc bấm <strong>← / →</strong> để xếp đúng thứ tự <em>Trang 1 (Phách) → Trang 2 → Trang 3 → Trang 4</em>. Chạm vào ảnh để phóng to kiểm tra.
              </div>
              <div style="display:flex; align-items:center; gap:6px;">
                <label style="font-size:11.5px; font-weight:700; color:var(--text-sub);">Mô hình AI:</label>
                <select id="v61-grade-model" class="form-control" style="width:auto; padding:3px 8px; font-size:12px; height:30px;">
                  <option value="gemini-3.5-flash-lite" ${activeModel === 'gemini-3.5-flash-lite' ? 'selected' : ''}>Nhanh (3.5 Flash-Lite)</option>
                  <option value="gemini-3.5-flash" ${activeModel === 'gemini-3.5-flash' ? 'selected' : ''}>Chuyên sâu Văn (3.5 Flash)</option>
                </select>
              </div>
            </div>

            <div class="v61-page-grid" id="v61-page-grid">
              ${EUI.stagedPages.map((pg, idx) => `
                <div class="v61-page-card" draggable="true" data-pg-idx="${idx}">
                  <div class="v61-pg-top">
                    <span class="v61-pg-num ${idx === 0 ? 'is-p1' : ''}">Trang ${idx + 1}${idx === 0 ? ' • Phách' : ''}</span>
                    <button type="button" class="v60-pt-del" data-del-stg="${idx}" title="Xóa trang này">×</button>
                  </div>
                  <div class="v61-pg-img-wrap" data-zoom-stg="${idx}" title="Chạm xem phóng to">
                    <img src="${pg.dataUrl}" alt="Trang ${idx + 1}" />
                  </div>
                  <div class="v61-pg-tools">
                    <button type="button" class="v61-tbtn" data-mv-l="${idx}" ${idx === 0 ? 'disabled' : ''} title="Chuyển lên trước">←</button>
                    <button type="button" class="v61-tbtn" data-mv-r="${idx}" ${idx === EUI.stagedPages.length - 1 ? 'disabled' : ''} title="Chuyển ra sau">→</button>
                    <button type="button" class="v61-tbtn" data-rot-stg="${idx}" title="Xoay 90°">↻</button>
                    <button type="button" class="v61-tbtn" data-spl-stg="${idx}" title="Tách đôi trang ngang">✂</button>
                    <button type="button" class="v61-tbtn" data-zoom-stg="${idx}" title="Phóng to">🔍</button>
                  </div>
                </div>`).join('')}
            </div>

            <div id="v61-ai-prog-slot" style="margin-top:12px;"></div>

            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;" id="v61-grade-actions">
              <button type="button" class="btn btn-primary" id="btn-es-grade-now" style="flex:1.6; min-width:210px;">
                ${NP.icon('play', 'ico-sm')} Chấm AI bài này ngay (${EUI.stagedPages.length} trang)
              </button>
              <button type="button" class="btn btn-soft" id="btn-es-enqueue" style="flex:1; min-width:165px;">
                ${NP.icon('clock', 'ico-sm')} Đưa vào Hàng đợi chấm sau
              </button>
              <button type="button" class="btn btn-outline btn-sm" id="btn-es-clear-stg">Xóa chụp lại</button>
            </div>
          ` : `
            <div style="text-align:center; padding:18px 12px; margin-top:10px; border:1.5px dashed var(--border-strong); border-radius:12px; color:var(--text-muted); font-size:13px; line-height:1.55;">
              Chưa có trang bài làm nào.<br/>
              • Trên <strong>điện thoại</strong>: bấm <strong>Chụp Camera gốc</strong> (siêu nét, hỗ trợ 0.5x sẵn) hoặc <strong>Camera trực tiếp</strong>.<br/>
              • Nếu đã quét bằng <strong>CamScanner</strong>: bấm <strong>Chọn ảnh hoặc PDF CamScanner</strong> để nạp trọn 4 trang đúng thứ tự trong 1 chạm!
            </div>`}
        </div>
      </div>

      ${EUI.queue.length ? `
        <div class="card">
          <div class="card-header" style="gap:8px; flex-wrap:wrap;">
            <strong>Hàng đợi chụp Offline / Chấm hàng loạt (${EUI.queue.length} bài)</strong>
            <button type="button" class="btn btn-primary btn-sm" id="btn-es-batch-grade">${NP.icon('play', 'ico-sm')} AI Chấm hàng loạt cả ${EUI.queue.length} bài</button>
          </div>
          <div class="card-body">
            <div id="v60-batch-prog" style="display:none; margin-bottom:10px;"></div>
            <div style="display:flex; flex-direction:column; gap:7px;">
              ${EUI.queue.map((qItem, qi) => `
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 10px; border-radius:10px; border:1px solid var(--border); background:var(--bg-main);">
                  <div style="display:flex; align-items:center; gap:9px;">
                    <img src="${qItem.pages[0]}" style="width:36px; height:48px; object-fit:contain; background:#0F172A; border-radius:5px; border:1px solid var(--border);" />
                    <div>
                      <strong style="font-size:13px;">#${qi + 1}. ${NP.esc(qItem.label)}</strong>
                      <div style="font-size:11.5px; color:var(--text-sub);">${qItem.pages.length} trang viết tay • Chờ chấm AI</div>
                    </div>
                  </div>
                  <div style="display:flex; gap:5px;">
                    <button type="button" class="btn btn-soft btn-sm" data-q-grade="${qItem.id}">Chấm</button>
                    <button type="button" class="btn-icon danger" data-q-del="${qItem.id}">${NP.icon('trash', 'ico-sm')}</button>
                  </div>
                </div>`).join('')}
            </div>
          </div>
        </div>` : ''}`;

    bindEssayTopBar(el);
    document.getElementById('btn-cap-m-spread').onclick = () => { EUI.captureMode = 'spread3'; renderCaptureView(el); };
    document.getElementById('btn-cap-m-single').onclick = () => { EUI.captureMode = 'single'; renderCaptureView(el); };
    document.getElementById('btn-es-open-cam').onclick = () => openEssayCameraOverlay();

    const mdlSel = document.getElementById('v61-grade-model');
    if (mdlSel) mdlSel.onchange = () => { EUI.gradeModelOverride = mdlSel.value; };

    // 1. Chụp Camera gốc của điện thoại (Siêu nét 12MP+, có sẵn 0.5x phần cứng!)
    const natCam = document.getElementById('es-native-cam');
    if (natCam) {
      natCam.onchange = async (ev) => {
        const files = [...(ev.target.files || [])];
        if (!files.length) return;
        NP.toast('Đang tối ưu độ nét trang vừa chụp...', 'info');
        try {
          const cnt = await ingestUploadedFiles(files, EUI.captureMode === 'spread3');
          NP.toast(`Đã thêm ${cnt} trang! (Hiện có ${EUI.stagedPages.length} trang)`, 'success');
          renderCaptureView(el);
        } catch (err) {
          NP.toast(err.message || 'Lỗi xử lý ảnh chụp.', 'error');
        } finally { ev.target.value = ''; }
      };
    }

    // 2. Chọn ảnh hoặc PDF CamScanner từ máy (giữ nguyên khung & sắp theo tên file)
    document.getElementById('es-pick-photos').onchange = async (ev) => {
      const files = [...(ev.target.files || [])];
      if (!files.length) return;
      NP.toast(`Đang nạp ${files.length} tệp bài làm...`, 'info');
      try {
        const cnt = await ingestUploadedFiles(files, EUI.captureMode === 'spread3');
        NP.toast(`Đã nạp xong ${cnt} trang (Tổng ${EUI.stagedPages.length} trang)! Kiểm tra lại thứ tự rồi bấm Chấm AI.`, 'success');
        renderCaptureView(el);
      } catch (err) {
        NP.toast(err.message || 'Lỗi xử lý tệp ảnh/PDF.', 'error');
      } finally { ev.target.value = ''; }
    };

    // 3. Kéo thả sắp xếp thứ tự trang bằng chuột (HTML5 Drag & Drop)
    let dragFromIdx = -1;
    el.querySelectorAll('.v61-page-card').forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        dragFromIdx = Number(card.dataset.pgIdx);
        card.classList.add('is-dragging');
        if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(dragFromIdx)); }
      });
      card.addEventListener('dragend', () => {
        dragFromIdx = -1;
        el.querySelectorAll('.v61-page-card').forEach((c) => c.classList.remove('is-dragging', 'is-drag-over'));
      });
      card.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        card.classList.add('is-drag-over');
      });
      card.addEventListener('dragleave', () => card.classList.remove('is-drag-over'));
      card.addEventListener('drop', (e) => {
        e.preventDefault();
        card.classList.remove('is-drag-over');
        const toIdx = Number(card.dataset.pgIdx);
        const fromIdx = dragFromIdx >= 0 ? dragFromIdx : Number(e.dataTransfer?.getData('text/plain'));
        if (!isNaN(fromIdx) && !isNaN(toIdx) && fromIdx !== toIdx && fromIdx >= 0 && toIdx >= 0) {
          const [moved] = EUI.stagedPages.splice(fromIdx, 1);
          EUI.stagedPages.splice(toIdx, 0, moved);
          renderCaptureView(el);
        }
      });
    });

    // 4. Các nút thao tác 1 chạm từng trang (← / → / Xoay 90° / Tách đôi / Phóng to / Xóa)
    el.querySelectorAll('[data-mv-l]').forEach((b) => {
      b.onclick = () => {
        const i = Number(b.dataset.mvL);
        if (i > 0) { [EUI.stagedPages[i - 1], EUI.stagedPages[i]] = [EUI.stagedPages[i], EUI.stagedPages[i - 1]]; renderCaptureView(el); }
      };
    });
    el.querySelectorAll('[data-mv-r]').forEach((b) => {
      b.onclick = () => {
        const i = Number(b.dataset.mvR);
        if (i < EUI.stagedPages.length - 1) { [EUI.stagedPages[i + 1], EUI.stagedPages[i]] = [EUI.stagedPages[i], EUI.stagedPages[i + 1]]; renderCaptureView(el); }
      };
    });
    el.querySelectorAll('[data-rot-stg]').forEach((b) => {
      b.onclick = async () => {
        const i = Number(b.dataset.rotStg);
        EUI.stagedPages[i].dataUrl = await E().rotateDataUrl(EUI.stagedPages[i].dataUrl, 90);
        renderCaptureView(el);
      };
    });
    el.querySelectorAll('[data-spl-stg]').forEach((b) => {
      b.onclick = async () => {
        const i = Number(b.dataset.splStg);
        if (!confirm(`Tách đôi Trang ${i + 1} thành 2 trang riêng (Trái & Phải)?`)) return;
        const [pL, pR] = await E().splitDoubleSpreadDataUrl(EUI.stagedPages[i].dataUrl, false);
        EUI.stagedPages.splice(i, 1, { dataUrl: pL, label: 'Tách trái' }, { dataUrl: pR, label: 'Tách phải' });
        NP.toast('Đã tách đôi thành 2 trang riêng!', 'success');
        renderCaptureView(el);
      };
    });
    el.querySelectorAll('[data-zoom-stg]').forEach((b) => {
      b.onclick = () => openPageLightbox(Number(b.dataset.zoomStg));
    });
    el.querySelectorAll('[data-del-stg]').forEach((b) => {
      b.onclick = () => {
        EUI.stagedPages.splice(Number(b.dataset.delStg), 1);
        renderCaptureView(el);
      };
    });

    const bClr = document.getElementById('btn-es-clear-stg');
    if (bClr) bClr.onclick = () => { EUI.stagedPages = []; renderCaptureView(el); };

    const bEnq = document.getElementById('btn-es-enqueue');
    if (bEnq) bEnq.onclick = async () => {
      if (!EUI.stagedPages.length) return;
      await E().EssayVault.enqueueOfflinePaper(s.id, EUI.stagedPages.map((p) => p.dataUrl));
      EUI.stagedPages = [];
      await refreshQueue(s.id);
      NP.toast('Đã lưu bài vào Hàng đợi Offline! Thầy/cô chụp tiếp tờ tiếp theo nhé.', 'success');
      renderCaptureView(el);
    };

    // 5. Chấm AI có thanh tiến trình sống + đếm giây + nút Hủy chống treo quay vòng!
    const bGrade = document.getElementById('btn-es-grade-now');
    if (bGrade) bGrade.onclick = async () => {
      const pages = EUI.stagedPages.map((p) => p.dataUrl);
      if (!pages.length) return;
      const slot = document.getElementById('v61-ai-prog-slot');
      if (EUI.gradeAbortCtrl) { try { EUI.gradeAbortCtrl.abort(); } catch (e) {} }
      const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      EUI.gradeAbortCtrl = ctrl;

      bGrade.disabled = true;
      const chosenMdl = EUI.gradeModelOverride || (EUI.aiCfg?.ai_model === 'gemini-2.5-flash' ? 'gemini-3.5-flash-lite' : (EUI.aiCfg?.ai_model || 'gemini-3.5-flash-lite'));
      const isDeepMdl = /flash(?!-lite)|pro/i.test(chosenMdl);
      const maxWaitSec = isDeepMdl ? 150 : 85;
      const t0 = Date.now();
      let stepLabel = 'Bước 1/4: Đang tối ưu dung lượng ảnh gửi nhanh...';
      let pct = 18;
      const paintProg = () => {
        if (!slot) return;
        const sec = Math.floor((Date.now() - t0) / 1000);
        if (sec >= 4 && pct < 52) { stepLabel = 'Bước 2/4: AI đang đọc chữ viết tay từng trang...'; pct = 52; }
        if (sec >= 14 && pct < 78) { stepLabel = 'Bước 3/4: Đang đối chiếu dàn ý chấm mở & kiểm định lỗi...'; pct = 78; }
        if (sec >= 38 && pct < 90) { stepLabel = 'Bước 3/4: Mô hình Chuyên sâu đang hoàn thiện nhận xét Thông tư 22...'; pct = 90; }
        slot.innerHTML = `
          <div class="v61-prog-box">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px;">
              <strong style="font-size:12.8px; color:var(--primary-hover);">${NP.esc(stepLabel)} (${sec}s)</strong>
              <button type="button" class="btn btn-outline btn-sm" id="btn-v61-abort-ai" style="color:#DC2626; border-color:#FCA5A5; padding:3px 10px; font-size:11.5px;">Hủy chấm</button>
            </div>
            <div class="v61-prog-track"><div class="v61-prog-fill" style="width:${pct}%;"></div></div>
            <div style="font-size:11.5px; color:var(--text-sub); margin-top:5px;">Đang gửi ${pages.length} trang tới <code>${NP.esc(chosenMdl)}</code> • Tự ngắt an toàn sau ${maxWaitSec}s nếu mạng treo.</div>
          </div>`;
        const ab = document.getElementById('btn-v61-abort-ai');
        if (ab) ab.onclick = () => { if (ctrl) ctrl.abort(); };
      };
      paintProg();
      const iv = setInterval(paintProg, 1000);

      try {
        const draft = await runAiGradeOnPages(pages, {
          signal: ctrl ? ctrl.signal : undefined,
          onStage: (lbl, p) => { stepLabel = lbl; pct = p; paintProg(); }
        });
        clearInterval(iv);
        EUI.gradeAbortCtrl = null;
        if (slot) slot.innerHTML = '';
        EUI.stagedPages = [];
        openReviewPaperModal(draft, pages, null);
      } catch (err) {
        clearInterval(iv);
        EUI.gradeAbortCtrl = null;
        const msg = err?.message || 'Không chấm được bài này.';
        if (slot) {
          slot.innerHTML = `
            <div class="info-banner danger" style="align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
              <div>${NP.esc(msg)}</div>
              <button type="button" class="btn btn-primary btn-sm" id="btn-v61-retry-now">Thử chấm lại</button>
            </div>`;
          const rb = document.getElementById('btn-v61-retry-now');
          if (rb) rb.onclick = () => bGrade.click();
        }
        NP.toast(msg, 'error');
        bGrade.disabled = false;
      }
    };

    el.querySelectorAll('[data-q-del]').forEach((b) => {
      b.onclick = async () => {
        await E().EssayVault.removeQueueItem(b.dataset.qDel);
        await refreshQueue(s.id);
        renderCaptureView(el);
      };
    });
    el.querySelectorAll('[data-q-grade]').forEach((b) => {
      b.onclick = async () => {
        const qItem = EUI.queue.find((x) => x.id === b.dataset.qGrade);
        if (!qItem) return;
        b.disabled = true; b.innerHTML = `<span class="spinner-sm"></span>`;
        try {
          const draft = await runAiGradeOnPages(qItem.pages);
          openReviewPaperModal(draft, qItem.pages, qItem.id);
        } catch (err) {
          NP.toast(err.message, 'error');
          b.disabled = false; b.textContent = 'Chấm';
        }
      };
    });

    const bBatch = document.getElementById('btn-es-batch-grade');
    if (bBatch) bBatch.onclick = async () => {
      const cfg = await loadAiConfig(true);
      if (!cfg.gateway_ready) return openAiSettingsModal();
      const prog = document.getElementById('v60-batch-prog');
      bBatch.disabled = true; prog.style.display = 'block';
      let ok = 0, fail = 0;
      const snapshot = [...EUI.queue];
      for (let i = 0; i < snapshot.length; i++) {
        const qItem = snapshot[i];
        prog.innerHTML = `<div class="info-banner teal" style="font-size:12.5px;">Đang chấm hàng loạt bài <strong>${i + 1}/${snapshot.length}</strong> (Xong: ${ok}${fail ? ` • Lỗi: ${fail}` : ''})...</div>`;
        try {
          const draft = await runAiGradeOnPages(qItem.pages);
          await persistGradedEssay(draft, qItem.pages, false);
          await E().EssayVault.removeQueueItem(qItem.id);
          ok++;
        } catch (err) {
          fail++;
        }
        if (i < snapshot.length - 1) await new Promise((r) => setTimeout(r, 2500));
      }
      await Promise.all([loadResults(s.id), refreshQueue(s.id)]);
      NP.toast(`Chấm hàng loạt xong: ${ok} bài thành công${fail ? `, ${fail} bài lỗi` : ''}! Hãy duyệt điểm trong mục Bài chấm.`, ok > 0 ? 'success' : 'warn');
      EUI.view = 'results';
      renderCurrentView();
    };
  }

  // Camera tràn màn hình ĐỘC LẬP 100% (CSS riêng .v61-cam-ov) + Đổi ống kính 0.5x/1x + Zoom + Lấy nét chạm!
  async function openEssayCameraOverlay() {
    stopEssayCam();
    const ov = document.createElement('div');
    ov.id = 'v60-cam-overlay';
    ov.className = 'v61-cam-ov no-print';
    document.body.classList.add('v61-cam-lock');

    ov.innerHTML = `
      <div class="v61-cam-hud">
        <div class="v61-cam-top-row">
          <span class="v61-cam-pill" id="v60-cam-step">Chụp Trang ${EUI.stagedPages.length + 1} • Đã có ${EUI.stagedPages.length} trang</span>
          <label class="v61-cam-pill is-act" style="cursor:pointer;">
            📷 Camera gốc
            <input type="file" id="v61-ov-natcam" accept="image/*" capture="environment" style="display:none;" />
          </label>
        </div>
        <div class="v61-cam-lens-row" id="v61-cam-lenses"></div>
      </div>
      <div class="v61-cam-stage" id="v61-cam-stage">
        <video id="v60-cam-vid" class="v61-cam-vid" playsinline autoplay muted></video>
        <div class="v61-cam-guide-box"></div>
        <div class="v61-cam-focus" id="v61-cam-focus"></div>
      </div>
      <div class="v61-cam-zoom-row" id="v61-zoom-wrap" style="display:none;">
        <span>Thu phóng:</span>
        <input type="range" id="v61-zoom-slider" min="1" max="3" step="0.1" value="1" />
        <strong id="v61-zoom-val">1.0x</strong>
      </div>
      <div class="v61-cam-bar">
        <button type="button" class="v61-cam-btn" id="v60-cam-exit">${NP.icon('x')}<span>Đóng</span></button>
        <button type="button" class="v61-cam-btn" id="v60-cam-flash">${NP.icon('alert')}<span>Flash</span></button>
        <div><button type="button" class="v61-cam-snap" id="v60-cam-snap" title="Chụp trang này">${NP.icon('camera', 'ico-lg')}</button></div>
        <button type="button" class="v61-cam-btn" id="v60-cam-undo">${NP.icon('arrowLeft')}<span>Bỏ vừa chụp</span></button>
        <button type="button" class="v61-cam-btn is-done" id="v60-cam-done">${NP.icon('check')}<span>Xong (${EUI.stagedPages.length})</span></button>
      </div>`;
    document.body.appendChild(ov);

    const videoEl = ov.querySelector('#v60-cam-vid');
    const stepEl = ov.querySelector('#v60-cam-step');
    const doneBtn = ov.querySelector('#v60-cam-done');
    const lensBox = ov.querySelector('#v61-cam-lenses');
    const zoomWrap = ov.querySelector('#v61-zoom-wrap');
    const zoomSlider = ov.querySelector('#v61-zoom-slider');
    const zoomVal = ov.querySelector('#v61-zoom-val');
    const focusRing = ov.querySelector('#v61-cam-focus');
    let torchOn = false;
    let rearDevices = [];

    const refreshHud = () => {
      stepEl.textContent = `Chụp Trang ${EUI.stagedPages.length + 1} • Đã có ${EUI.stagedPages.length} trang`;
      doneBtn.querySelector('span').textContent = `Xong (${EUI.stagedPages.length})`;
    };

    const startLensStream = async (deviceId = '') => {
      try { if (EUI.camStream) { EUI.camStream.getTracks().forEach((t) => t.stop()); EUI.camStream = null; } } catch (e) {}
      const tries = [];
      if (deviceId) {
        tries.push({ video: { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
        tries.push({ video: { deviceId: { exact: deviceId } }, audio: false });
      }
      tries.push({ video: { facingMode: { exact: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
      tries.push({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1200 } }, audio: false });
      tries.push({ video: true, audio: false });

      let stream = null, lastErr = null;
      for (const c of tries) {
        try { stream = await navigator.mediaDevices.getUserMedia(c); if (stream) break; } catch (e) { lastErr = e; }
      }
      if (!stream) throw lastErr || new Error('Không mở được Camera sau.');
      EUI.camStream = stream;
      videoEl.srcObject = stream;
      await videoEl.play().catch(() => {});

      const track = stream.getVideoTracks()[0];
      if (track) {
        const curId = track.getSettings?.()?.deviceId || deviceId;
        if (curId) EUI.activeCamDeviceId = curId;
        const caps = track.getCapabilities?.() || {};
        // Đặt góc rộng tối đa (zoom = min) + lấy nét tự động liên tục!
        const adv = [];
        if (caps.focusMode?.includes('continuous')) adv.push({ focusMode: 'continuous' });
        if (caps.zoom && typeof caps.zoom.min === 'number') {
          adv.push({ zoom: caps.zoom.min });
          zoomWrap.style.display = 'flex';
          zoomSlider.min = String(caps.zoom.min);
          zoomSlider.max = String(Math.min(caps.zoom.max, Math.max(caps.zoom.min + 2, 3)));
          zoomSlider.step = String(caps.zoom.step || 0.1);
          zoomSlider.value = String(caps.zoom.min);
          zoomVal.textContent = `${Number(caps.zoom.min).toFixed(1)}x`;
          zoomSlider.oninput = () => {
            const zv = Number(zoomSlider.value);
            zoomVal.textContent = `${zv.toFixed(1)}x`;
            track.applyConstraints({ advanced: [{ zoom: zv }] }).catch(() => {});
          };
        } else {
          zoomWrap.style.display = 'none';
        }
        if (adv.length) track.applyConstraints({ advanced: adv }).catch(() => {});
      }
      renderLensButtons();
    };

    const renderLensButtons = () => {
      if (!lensBox) return;
      if (rearDevices.length <= 1) { lensBox.innerHTML = ''; return; }
      lensBox.innerHTML = rearDevices.map((d, i) => {
        const lb = (d.label || '').toLowerCase();
        let shortName = `Cam ${i + 1}`;
        if (/ultra|0\.5|wide.*0/.test(lb)) shortName = '0.5x Rộng';
        else if (/tele|2x|3x/.test(lb)) shortName = 'Tele';
        else if (/macro/.test(lb)) shortName = 'Macro';
        else if (/main|camera2 0|back camera$|rear camera$|wide/.test(lb)) shortName = '1x Chính';
        const isAct = d.deviceId === EUI.activeCamDeviceId;
        return `<button type="button" class="v61-lens-btn ${isAct ? 'active' : ''}" data-lens-id="${NP.esc(d.deviceId)}">${NP.esc(shortName)}</button>`;
      }).join('');
      lensBox.querySelectorAll('[data-lens-id]').forEach((b) => {
        b.onclick = () => startLensStream(b.dataset.lensId).catch((err) => NP.toast(err.message, 'warn'));
      });
    };

    try {
      await startLensStream(EUI.activeCamDeviceId || '');
      // Sau khi có quyền Camera mới liệt kê được đầy đủ tên ống kính (0.5x, 1x, ...)
      if (navigator.mediaDevices?.enumerateDevices) {
        const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
        rearDevices = all.filter((d) => !/front|user|selfie|trước|facetime/i.test(d.label || ''));
        if (!rearDevices.length) rearDevices = all;
        renderLensButtons();
      }
    } catch (err) {
      stopEssayCam();
      NP.toast(err.message || 'Không mở được Camera sau. Hãy dùng nút "Chụp Camera gốc (Siêu nét)"!', 'error');
      return;
    }

    // Chạm màn hình để lấy nét lại
    ov.querySelector('#v61-cam-stage').addEventListener('pointerdown', (ev) => {
      if (focusRing) {
        focusRing.style.left = ev.clientX + 'px';
        focusRing.style.top = ev.clientY + 'px';
        focusRing.classList.remove('show'); void focusRing.offsetWidth; focusRing.classList.add('show');
      }
      try {
        const tr = EUI.camStream?.getVideoTracks?.()[0];
        const caps = tr?.getCapabilities?.();
        if (caps?.focusMode?.includes('single-shot')) {
          tr.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] }).catch(() => {});
          setTimeout(() => { if (caps.focusMode.includes('continuous')) tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}); }, 450);
        }
      } catch (e) {}
    });

    // Nút chuyển nhanh sang Camera gốc ngay trong overlay
    ov.querySelector('#v61-ov-natcam').onchange = async (ev) => {
      const files = [...(ev.target.files || [])];
      if (!files.length) return;
      try {
        await ingestUploadedFiles(files, EUI.captureMode === 'spread3');
        refreshHud();
        NP.toast(`Đã thêm Trang ${EUI.stagedPages.length} từ Camera gốc!`, 'success');
      } catch (err) { NP.toast(err.message, 'error'); }
      finally { ev.target.value = ''; }
    };

    ov.querySelector('#v60-cam-exit').onclick = () => { stopEssayCam(); renderCaptureView(EUI.container); };
    ov.querySelector('#v60-cam-done').onclick = () => { stopEssayCam(); renderCaptureView(EUI.container); };
    ov.querySelector('#v60-cam-undo').onclick = () => {
      if (EUI.stagedPages.length) { EUI.stagedPages.pop(); refreshHud(); NP.toast('Đã bỏ trang vừa chụp.', 'info'); }
    };
    ov.querySelector('#v60-cam-flash').onclick = async (ev) => {
      torchOn = !torchOn;
      const tr = EUI.camStream?.getVideoTracks?.()[0];
      let ok = false;
      try {
        if (tr?.getCapabilities?.()?.torch) { await tr.applyConstraints({ advanced: [{ torch: torchOn }] }); ok = true; }
      } catch (e) {}
      if (!ok) { torchOn = false; NP.toast('Trình duyệt máy này chưa hỗ trợ bật đèn Flash.', 'warn'); }
      else ev.currentTarget.classList.toggle('on', torchOn);
    };
    ov.querySelector('#v60-cam-snap').onclick = async () => {
      if (!videoEl.videoWidth) return;
      const snapBtn = ov.querySelector('#v60-cam-snap');
      snapBtn.disabled = true;
      try {
        const rawUrl = await E().processSourceToPageDataUrl(videoEl, 1800, 0.86, false);
        const doSplit = (EUI.captureMode === 'spread3') && (await E().isLikelyDoubleSpread(rawUrl));
        if (doSplit) {
          const [pL, pR] = await E().splitDoubleSpreadDataUrl(rawUrl, false);
          EUI.stagedPages.push({ dataUrl: pL, label: 'Tách trái' });
          EUI.stagedPages.push({ dataUrl: pR, label: 'Tách phải' });
          NP.toast('Đã chụp & tách đôi ảnh ngang thành 2 trang!', 'success');
        } else {
          const pgUrl = await E().processSourceToPageDataUrl(rawUrl, 1600, 0.85, true);
          EUI.stagedPages.push({ dataUrl: pgUrl, label: `Camera Tr.${EUI.stagedPages.length + 1}` });
          NP.toast(`Đã chụp Trang ${EUI.stagedPages.length}!`, 'success');
        }
        if (NP.OMR?.playBeep) NP.OMR.playBeep('success');
        refreshHud();
      } catch (err) {
        NP.toast(err.message || 'Lỗi chụp ảnh.', 'error');
      } finally {
        snapBtn.disabled = false;
      }
    };
  }

  // Gọi AI chấm 1 bài (gửi ảnh tối ưu 1280px cho nhanh & chống treo, giữ ảnh 1600px gốc để xuất PDF!)
  async function runAiGradeOnPages(pageDataUrls, opts = {}) {
    const s = EUI.curSession;
    const cfg = await loadAiConfig(true);
    if (!cfg.gateway_ready) throw new Error('Chưa kết nối Cổng Google Apps Script (V6.0).');
    if (navigator.onLine === false) throw new Error('Cần có mạng Internet để AI chấm bài. Hãy bấm "Đưa vào Hàng đợi chấm sau" để lưu Offline trước!');

    if (typeof opts.onStage === 'function') opts.onStage('Bước 1/4: Đang tối ưu ảnh viết tay để gửi siêu nhanh...', 22);
    const aiPages = [];
    for (let i = 0; i < pageDataUrls.length; i++) {
      aiPages.push(await E().downscaleForAiPayload(pageDataUrls[i], 1280, 0.78));
    }

    const effCfg = Object.assign({}, cfg, EUI.gradeModelOverride ? { ai_model: EUI.gradeModelOverride } : {});
    if (typeof opts.onStage === 'function') opts.onStage('Bước 2/4: Đang gửi bài tới AI đọc chữ viết tay...', 42);

    const res = await E().postGasAction(effCfg, {
      action: 'grade_essay',
      sessionTitle: s.title,
      examText: s.exam_text || '',
      rubricText: s.rubric_text || '',
      rubricJson: s.rubric_json || defaultEmptyRubric(),
      gradingStyle: s.grading_style || 'open',
      roundingStep: Number(s.rounding_step) || 0.25,
      pageImages: aiPages
    }, { timeoutMs: (/flash(?!-lite)|pro/i.test(effCfg.ai_model || '') ? 150000 : 85000), signal: opts.signal });

    if (typeof opts.onStage === 'function') opts.onStage('Bước 4/4: Đang khớp danh bạ lớp & dựng bài chấm...', 94);

    const graded = E().reconcileAndCalibrateGraded(res.graded || {}, s);
    const pool = NP.Roster ? NP.Roster.getCombinedStudentsForOmr() : (NP.state.students || []);
    const stuMatch = E().matchEssayStudent(graded.student_info || {}, pool);
    const summary = E().summarizeBreakdown(graded, s);
    const m = stuMatch.matched;

    const fb = graded.feedback || {};
    const aiCmt = [fb.strengths, fb.improvements, fb.encouragement].filter(Boolean).join(' ');

    return {
      id: null,
      session_id: s.id,
      student_id: m?.id || null,
      roster_student_id: m?.roster_id || null,
      student_full_name: m?.full_name || graded?.student_info?.full_name || '',
      student_name_manual: graded?.student_info?.full_name || '',
      class_code: m?.class_code || graded?.student_info?.class_hint || '',
      order_index: m?.order_index || null,
      vnedu_code: m?.vnedu_code || '',
      sbd_scanned: graded?.student_info?.sbd || m?.exam_sbd || '',
      dob_scanned: graded?.student_info?.dob || '',
      phach_code: graded?.student_info?.phach_code || '',
      total_score: summary.total,
      score_p1: summary.p1,
      score_p2: summary.p2,
      score_breakdown_json: graded,
      annotations_json: [],
      ai_comment: aiCmt,
      teacher_comment: fb.encouragement || aiCmt,
      needs_review: !!graded.needs_review || summary.flatQuestions.some((x) => !!x.q.needs_review),
      teacher_approved: false,
      page_count: pageDataUrls.length,
      _stuMatch: stuMatch
    };
  }

  async function persistGradedEssay(rec, rawPages, approved = true) {
    const s = EUI.curSession;
    const summary = E().summarizeBreakdown(rec.score_breakdown_json, s);
    rec.total_score = summary.total;
    rec.score_p1 = summary.p1;
    rec.score_p2 = summary.p2;
    rec.teacher_approved = !!approved;
    if (approved) rec.needs_review = false;

    const saved = await NP.rpc('rpc_essay_save_result', {
      p_token: NP.state.session.token,
      p_payload: {
        id: rec.id || null,
        session_id: s.id,
        student_id: rec.student_id || null,
        roster_student_id: rec.roster_student_id || null,
        student_full_name: rec.student_full_name || '',
        student_name_manual: rec.student_name_manual || '',
        class_code: rec.class_code || '',
        order_index: rec.order_index || null,
        vnedu_code: rec.vnedu_code || '',
        sbd_scanned: rec.sbd_scanned || '',
        dob_scanned: rec.dob_scanned || '',
        phach_code: rec.phach_code || '',
        total_score: rec.total_score,
        score_p1: rec.score_p1,
        score_p2: rec.score_p2,
        score_breakdown_json: rec.score_breakdown_json,
        annotations_json: rec.annotations_json || [],
        ai_comment: rec.ai_comment || '',
        teacher_comment: rec.teacher_comment || '',
        needs_review: !!rec.needs_review,
        teacher_approved: !!rec.teacher_approved,
        page_count: rawPages ? rawPages.length : (rec.page_count || 1)
      }
    }, 12000);
    rec.id = saved.id;

    if (rawPages && rawPages.length) {
      const rOpts = Object.assign({ showRedInk: true, fillPaperForm: true, showWhiteCard: false, marginSide: 'left' }, rec.score_breakdown_json?._renderOpts || {});
      const rendered = await E().renderAnnotatedEssayPages(rawPages, rec.score_breakdown_json, s, rec, rOpts);
      await E().EssayVault.putPages(rec.id, rawPages, rendered.annotatedUrls, rendered.reportPageUrl);
    }

    // Tự đồng bộ lời nhắn Thông tư 22 sang Cổng Học sinh nếu đã khớp mã vnEdu & GV đã duyệt
    if (approved && rec.vnedu_code && rec.class_code && rec.teacher_comment) {
      const rank = rec.total_score >= 8 ? 'Tốt' : (rec.total_score >= 6.5 ? 'Khá' : (rec.total_score >= 5 ? 'Đạt' : 'Chưa đạt'));
      NP.rpc('rpc_teacher_save_student_note', {
        p_token: NP.state.session.token,
        p_class_code: rec.class_code,
        p_student_vnedu: rec.vnedu_code,
        p_subject: 'Ngữ văn',
        p_note: rec.teacher_comment,
        p_rank_label: rank
      }).catch(() => {});
    }
    return rec;
  }

  // ===================================================================
  // 7. MÀN HÌNH DUYỆT ĐIỂM 10 GIÂY (CHIA ĐÔI ẢNH MỰC ĐỎ & BẢNG ĐIỂM MỞ)
  // ===================================================================
  async function openReviewPaperModal(recOrig, rawPagesOrig = null, queueItemId = null) {
    const s = EUI.curSession;
    const rec = JSON.parse(JSON.stringify(recOrig));
    const graded = rec.score_breakdown_json || {};
    let rawPages = rawPagesOrig;
    if ((!rawPages || !rawPages.length) && rec.id) {
      const cached = await E().EssayVault.getPages(rec.id);
      if (cached && cached.rawPages && cached.rawPages.length) rawPages = cached.rawPages;
    }

    const initOpts = Object.assign({ showRedInk: true, fillPaperForm: true, showWhiteCard: false, marginSide: 'left' }, graded._renderOpts || {});
    let showRedInk = initOpts.showRedInk !== false;
    let fillPaperForm = initOpts.fillPaperForm !== false;
    let showWhiteCard = !!initOpts.showWhiteCard;
    let marginSide = initOpts.marginSide === 'right' ? 'right' : 'left';
    let dragMode = false;
    let activeImgIdx = 0; // 0..N-1 = Trang bài làm, N = Phiếu A4 Thông tư 22
    let lastRendered = null;

    const pool = NP.Roster ? NP.Roster.getCombinedStudentsForOmr() : (NP.state.students || []);

    const drawModalContent = async () => {
      const summary = E().summarizeBreakdown(graded, s);
      rec.total_score = summary.total;
      rec.score_p1 = summary.p1;
      rec.score_p2 = summary.p2;

      if (rawPages && rawPages.length) {
        graded._renderOpts = { showRedInk, fillPaperForm, showWhiteCard, marginSide };
        lastRendered = await E().renderAnnotatedEssayPages(rawPages, graded, s, rec, graded._renderOpts);
      } else {
        const rep = E().renderPedagogicalReportPage(summary, graded, s, rec);
        lastRendered = { annotatedUrls: [], reportPageUrl: rep, summary };
      }

      const allPreviewImgs = [...lastRendered.annotatedUrls, lastRendered.reportPageUrl];
      if (activeImgIdx >= allPreviewImgs.length) activeImgIdx = 0;
      const curPreviewSrc = allPreviewImgs[activeImgIdx] || lastRendered.reportPageUrl;
      const step = Number(s.rounding_step) === 0.5 ? 0.5 : 0.25;

      NP.openModal({
        title: `Duyệt bài Ngữ văn • ${rec.student_full_name || rec.student_name_manual || 'Thí sinh'} — ${E().fmtVn2(rec.total_score)}đ`,
        icon: 'eye',
        size: 'xl',
        bodyHtml: `
          <div class="v60-rev-split">
            <div class="v60-rev-left">
              <div class="v60-rev-img-bar">
                <div style="display:flex; gap:4px; flex-wrap:wrap;">
                  ${lastRendered.annotatedUrls.map((_, pi) => `<button type="button" class="btn btn-sm ${activeImgIdx === pi ? 'btn-primary' : 'btn-outline'}" data-rv-pg="${pi}" style="padding:3px 8px; font-size:11.5px;">Trang ${pi + 1}</button>`).join('')}
                  <button type="button" class="btn btn-sm ${activeImgIdx === lastRendered.annotatedUrls.length ? 'btn-primary' : 'btn-outline'}" data-rv-pg="${lastRendered.annotatedUrls.length}" style="padding:3px 8px; font-size:11.5px;">Phiếu TT 22</button>
                </div>
                <div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap;">
                  <button type="button" class="btn btn-sm ${fillPaperForm ? 'btn-soft' : 'btn-outline'}" id="btn-rv-form" style="padding:3px 7px; font-size:11px;" title="Điền điểm đỏ trực tiếp vào ô Bằng số, Bằng chữ, Phần I &amp; II trên Trang 1">${fillPaperForm ? '✓ Ô giấy thi' : 'Ô giấy thi'}</button>
                  <button type="button" class="btn btn-sm ${showWhiteCard ? 'btn-soft' : 'btn-outline'}" id="btn-rv-card" style="padding:3px 7px; font-size:11px;" title="Bật/tắt khung tóm tắt bảng trắng ở góc trên">${showWhiteCard ? '✓ Bảng trắng' : 'Bảng trắng'}</button>
                  <button type="button" class="btn btn-sm ${dragMode ? 'btn-primary' : 'btn-outline'}" id="btn-rv-drag" style="padding:3px 7px; font-size:11px;" title="Chạm kéo các nhãn điểm mực đỏ đến vị trí mong muốn">${dragMode ? '✓ Đang kéo nhãn' : '✋ Kéo mực đỏ'}</button>
                  ${dragMode ? `<button type="button" class="btn btn-outline btn-sm" id="btn-rv-reset-pos" style="padding:3px 7px; font-size:11px;" title="Đưa tất cả nhãn mực đỏ về vị trí tự động">↺ Đặt lại</button>` : ''}
                  <button type="button" class="btn btn-outline btn-sm" id="btn-rv-tog-ink" style="padding:3px 7px; font-size:11px;">${showRedInk ? 'Ẩn đỏ' : 'Hiện đỏ'}</button>
                  <button type="button" class="btn btn-outline btn-sm" id="btn-rv-side" style="padding:3px 7px; font-size:11px;">Lề: ${marginSide === 'left' ? 'Trái' : 'Phải'}</button>
                  ${rawPages && rawPages.length ? `<button type="button" class="btn btn-soft btn-sm" id="btn-rv-regrade" style="padding:3px 7px; font-size:11px;" title="Chấm lại bằng Gemini 3.5 Flash chuyên sâu">↻ Chấm lại</button>` : ''}
                </div>
              </div>
              ${dragMode && activeImgIdx < lastRendered.annotatedUrls.length ? `<div style="font-size:11.5px; color:var(--primary-hover); font-weight:700; margin-bottom:5px;">✋ Chạm giữ &amp; kéo trực tiếp vào các khung nét đứt màu xanh trên ảnh để di chuyển nhãn mực đỏ!</div>` : ''}
              <div class="v60-rev-img-box">
                <div class="v63-drag-stage" id="v63-drag-stage">
                  <img src="${curPreviewSrc}" alt="Bài làm đã chấm" draggable="false" style="width:100%; border-radius:8px; border:1px solid var(--border); display:block; user-select:none;" />
                  ${dragMode && activeImgIdx < lastRendered.annotatedUrls.length ? (lastRendered.labelLayout || []).filter((lb) => lb.pageIdx === activeImgIdx).map((lb) => `
                    <div class="v63-drag-handle" data-drag-id="${NP.esc(lb.id)}" data-drag-kind="${lb.kind}" data-drag-q="${lb.flatIdx}"
                         style="left:${lb.xPct}%; top:${lb.yPct}%; width:${Math.max(12, lb.wPct + 2)}%; height:${Math.max(4.2, lb.hPct + 1.2)}%;"
                         title="Kéo để di chuyển: ${NP.esc(lb.text)}">
                      <span>${NP.esc(lb.text)}</span>
                    </div>`).join('') : ''}
                </div>
              </div>
            </div>

            <div class="v60-rev-right">
              <div class="v54-detail-top" style="margin-bottom:10px;">
                <div class="v54-dt-score">${E().fmtVn2(rec.total_score)}<span>/${E().fmtVn(summary.maxSc)}</span></div>
                <div class="v54-dt-meta">
                  <div style="font-size:12px; font-style:italic; color:#991B1B; font-weight:700;">(${NP.esc(E().scoreToVietnameseWords(rec.total_score))})</div>
                  <div style="margin-top:3px; display:flex; gap:5px; flex-wrap:wrap;">
                    <span class="badge badge-teal">P.I: ${E().fmtVn2(rec.score_p1)}đ</span>
                    <span class="badge badge-teal">P.II: ${E().fmtVn2(rec.score_p2)}đ</span>
                    ${styleBadge(s.grading_style)}
                  </div>
                </div>
              </div>

              <div class="v60-stu-box">
                <div style="display:grid; grid-template-columns:1.3fr 0.7fr 0.8fr; gap:6px;">
                  <div><label class="form-label" style="font-size:11px; margin-bottom:2px;">Họ và tên (từ Phách)</label><input id="rv-stu-name" class="form-control" style="padding:5px 8px; font-size:12.5px;" value="${NP.esc(rec.student_full_name || rec.student_name_manual || '')}" /></div>
                  <div><label class="form-label" style="font-size:11px; margin-bottom:2px;">Lớp</label><input id="rv-stu-cls" class="form-control" style="padding:5px 8px; font-size:12.5px;" value="${NP.esc(rec.class_code || '')}" placeholder="11A1" /></div>
                  <div><label class="form-label" style="font-size:11px; margin-bottom:2px;">SBD / Phách</label><input id="rv-stu-sbd" class="form-control" style="padding:5px 8px; font-size:12.5px;" value="${NP.esc(rec.sbd_scanned || rec.phach_code || '')}" /></div>
                </div>
                ${pool.length ? `
                  <div style="margin-top:6px;">
                    <input id="rv-stu-pick" class="form-control" style="padding:4px 8px; font-size:12px;" placeholder="Tìm gán nhanh học sinh trong danh bạ lớp (${pool.length} HS)..." />
                    <div id="rv-stu-hits" style="display:flex; flex-direction:column; gap:3px; margin-top:4px;"></div>
                  </div>` : ''}
              </div>

              ${Array.isArray(graded._calibrationLog) && graded._calibrationLog.length ? `
                <details class="v62-cal-box">
                  <summary>✓ Đã hiệu chuẩn Chấm Mở chuẩn sư phạm (${graded._calibrationLog.length} điểm lưu ý)</summary>
                  <ul>${graded._calibrationLog.map((lg) => `<li>${NP.esc(lg)}</li>`).join('')}</ul>
                </details>` : ''}

              <div class="v60-q-list">
                ${summary.flatQuestions.map((item, idx) => {
                  const q = item.q;
                  const wa = (q.writing_audit && typeof q.writing_audit === 'object') ? q.writing_audit : null;
                  const spErrs = Array.isArray(wa?.spelling_errors) ? wa.spelling_errors.filter(Boolean) : [];
                  const isWritingQ = (item.partIdx > 0 || Number(q.max_points || 0) >= 2) && wa;
                  return `
                    <div class="v60-q-card ${q.needs_review || q.polarity_error ? 'is-flag' : ''}">
                      <div class="v60-qc-head">
                        <div>
                          <strong>${NP.esc(item.partCode)}. ${NP.esc(q.label || '')}</strong>
                          ${q.polarity_error ? `<span class="badge badge-danger" style="font-size:10px; margin-left:4px;">⚠ Ngược nghĩa</span>` : (q.needs_review ? `<span class="badge badge-warm" style="font-size:10px; margin-left:4px;">⚑ Cần GV duyệt</span>` : '')}
                        </div>
                        <div class="v60-stepper">
                          <button type="button" class="v60-st-btn" data-st-idx="${idx}" data-st-d="${-step}">−</button>
                          <strong class="v60-st-val">${E().fmtVn2(q.score)}/${E().fmtVn(q.max_points || 0)}</strong>
                          <button type="button" class="v60-st-btn" data-st-idx="${idx}" data-st-d="${step}">+</button>
                        </div>
                      </div>
                      ${q.polarity_error && q.polarity_detail ? `<div class="v62-pol-alert">⚠ <strong>Cảnh báo ngược nghĩa phủ định:</strong> ${NP.esc(q.polarity_detail)}</div>` : ''}
                      ${isWritingQ ? `
                        <div class="v62-audit-chips">
                          <span class="v62-chip ${wa.has_direct_quotes ? 'is-ok' : 'is-warn'}">${wa.has_direct_quotes ? '✓ Có trích dẫn' : '✗ Thiếu trích dẫn'}</span>
                          <span class="v62-chip ${wa.has_artistic_analysis ? 'is-ok' : 'is-warn'}">${wa.has_artistic_analysis ? '✓ Có PT nghệ thuật' : '✗ Chưa PT nghệ thuật'}</span>
                          ${wa.is_mostly_paraphrase ? `<span class="v62-chip is-warn">Diễn xuôi</span>` : ''}
                          ${wa.is_monolithic_block ? `<span class="v62-chip is-warn">Viết liền khối</span>` : ''}
                          ${spErrs.length ? `<span class="v62-chip is-bad" title="${NP.esc(spErrs.join(', '))}">Chính tả/Lặp: ${spErrs.length} lỗi</span>` : `<span class="v62-chip is-ok">Chính tả sạch</span>`}
                          ${wa.cancelled_text_note ? `<span class="v62-chip is-info">Đã bỏ đoạn gạch/sai</span>` : ''}
                        </div>
                        ${spErrs.length ? `<div class="v62-sp-list">Lỗi đọc thấy: <em>${NP.esc(spErrs.slice(0, 6).join(' • '))}</em></div>` : ''}
                      ` : ''}
                      ${q.evidence_quote ? `<div class="v60-qc-quote">“${NP.esc(q.evidence_quote)}”</div>` : ''}
                      ${q.reason ? `<div class="v60-qc-reason">${NP.esc(q.reason)}</div>` : ''}
                      ${q.creative_note ? `<div class="v60-qc-creative">★ Ghi nhận sáng tạo: ${NP.esc(q.creative_note)}</div>` : ''}
                      ${Array.isArray(q.criteria) && q.criteria.length > 1 ? `
                        <div class="v62-crit-rows">
                          ${q.criteria.map((cr, cIdx) => `
                            <div class="v62-crit-row">
                              <span class="v62-cr-name" title="${NP.esc(cr.note || '')}">${NP.esc(cr.name)}</span>
                              <div class="v62-cr-step">
                                <button type="button" class="v62-cs-btn" data-cr-q="${idx}" data-cr-c="${cIdx}" data-cr-d="${-step}">−</button>
                                <strong class="v62-cr-val">${E().fmtVn2(cr.score)}/${E().fmtVn(cr.max_points)}</strong>
                                <button type="button" class="v62-cs-btn" data-cr-q="${idx}" data-cr-c="${cIdx}" data-cr-d="${step}">+</button>
                              </div>
                            </div>`).join('')}
                        </div>` : ''}
                    </div>`;
                }).join('')}
              </div>

              <div class="form-group" style="margin-top:10px; margin-bottom:0;">
                <label class="form-label" style="font-size:12px;">Nhận xét Thông tư 22 (đồng bộ sang Cổng Học sinh)</label>
                <textarea id="rv-cmt" class="form-control" rows="3" style="font-size:12.5px;">${NP.esc(rec.teacher_comment || rec.ai_comment || '')}</textarea>
              </div>
            </div>
          </div>`,
        footerHtml: `
          <button type="button" class="btn btn-outline btn-sm" id="btn-rv-pdf">${NP.icon('download', 'ico-sm')} Xuất PDF trả bài</button>
          <button type="button" class="btn btn-soft btn-sm" id="btn-rv-drive">${NP.icon('drive', 'ico-sm')} Lưu Drive</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-rv-save">${NP.icon('check', 'ico-sm')} Chốt &amp; Lưu bài</button>`
      });

      const syncInputsToRec = () => {
        const nEl = document.getElementById('rv-stu-name');
        const cEl = document.getElementById('rv-stu-cls');
        const sEl = document.getElementById('rv-stu-sbd');
        const mEl = document.getElementById('rv-cmt');
        if (nEl) rec.student_full_name = nEl.value.trim();
        if (cEl) rec.class_code = cEl.value.trim().toUpperCase();
        if (sEl) rec.sbd_scanned = sEl.value.trim();
        if (mEl) rec.teacher_comment = mEl.value.trim();
      };

      document.querySelectorAll('[data-rv-pg]').forEach((b) => {
        b.onclick = () => { syncInputsToRec(); activeImgIdx = Number(b.dataset.rvPg); drawModalContent(); };
      });
      document.getElementById('btn-rv-tog-ink').onclick = () => { syncInputsToRec(); showRedInk = !showRedInk; drawModalContent(); };
      document.getElementById('btn-rv-side').onclick = () => { syncInputsToRec(); marginSide = (marginSide === 'left' ? 'right' : 'left'); drawModalContent(); };
      const bForm = document.getElementById('btn-rv-form');
      if (bForm) bForm.onclick = () => { syncInputsToRec(); fillPaperForm = !fillPaperForm; drawModalContent(); };
      const bCard = document.getElementById('btn-rv-card');
      if (bCard) bCard.onclick = () => { syncInputsToRec(); showWhiteCard = !showWhiteCard; drawModalContent(); };
      const bDrag = document.getElementById('btn-rv-drag');
      if (bDrag) bDrag.onclick = () => { syncInputsToRec(); dragMode = !dragMode; drawModalContent(); };
      const bResPos = document.getElementById('btn-rv-reset-pos');
      if (bResPos) bResPos.onclick = () => {
        syncInputsToRec();
        summary.flatQuestions.forEach((it) => { delete it.q.custom_pos; });
        delete graded._cont_pos;
        NP.toast('Đã đưa tất cả nhãn mực đỏ về vị trí tự động chuẩn!', 'info');
        drawModalContent();
      };

      // Gắn sự kiện kéo thả mượt (Chuột + Cảm ứng Pointer Events) cho từng nhãn mực đỏ
      const stageEl = document.getElementById('v63-drag-stage');
      if (dragMode && stageEl) {
        stageEl.querySelectorAll('.v63-drag-handle').forEach((hd) => {
          hd.addEventListener('pointerdown', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            hd.setPointerCapture?.(ev.pointerId);
            hd.classList.add('is-moving');
            const rect = stageEl.getBoundingClientRect();
            let lastX = parseFloat(hd.style.left) || 10;
            let lastY = parseFloat(hd.style.top) || 30;

            const onMove = (mv) => {
              const nx = Math.max(4, Math.min(96, ((mv.clientX - rect.left) / Math.max(1, rect.width)) * 100));
              const ny = Math.max(4, Math.min(96, ((mv.clientY - rect.top) / Math.max(1, rect.height)) * 100));
              lastX = nx; lastY = ny;
              hd.style.left = nx.toFixed(2) + '%';
              hd.style.top = ny.toFixed(2) + '%';
            };
            const onUp = () => {
              hd.classList.remove('is-moving');
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
              window.removeEventListener('pointercancel', onUp);
              syncInputsToRec();
              const kind = hd.dataset.dragKind;
              const dId = hd.dataset.dragId;
              const qIdx = Number(hd.dataset.dragQ);
              if (kind === 'cont') {
                if (!graded._cont_pos) graded._cont_pos = {};
                graded._cont_pos[dId] = { x_pct: E().r2(lastX), y_pct: E().r2(lastY) };
              } else if (summary.flatQuestions[qIdx]) {
                summary.flatQuestions[qIdx].q.custom_pos = { x_pct: E().r2(lastX), y_pct: E().r2(lastY) };
              }
              drawModalContent();
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
            window.addEventListener('pointercancel', onUp);
          });
        });
      }

      document.querySelectorAll('[data-st-idx]').forEach((b) => {
        b.onclick = () => {
          syncInputsToRec();
          const item = summary.flatQuestions[Number(b.dataset.stIdx)];
          if (!item) return;
          const delta = Number(b.dataset.stD);
          const mx = Number(item.q.max_points || 10);
          const next = E().r2(Math.max(0, Math.min(mx, (Number(item.q.score) || 0) + delta)));
          item.q.score = next;
          item.q.needs_review = false;
          const shortLbl = String(item.q.label || '').replace(/^Câu\s*/i, 'C');
          item.q.margin_tag = `${item.partCode}.${shortLbl}: ${E().fmtVn2(next)}/${E().fmtVn(mx)}đ`;
          drawModalContent();
        };
      });

      // Chỉnh điểm chi tiết từng tiêu chí con (a..e) -> tự cộng lại điểm câu & điểm tổng ngay lập tức!
      document.querySelectorAll('[data-cr-q]').forEach((b) => {
        b.onclick = () => {
          syncInputsToRec();
          const item = summary.flatQuestions[Number(b.dataset.crQ)];
          const cIdx = Number(b.dataset.crC);
          if (!item || !Array.isArray(item.q.criteria) || !item.q.criteria[cIdx]) return;
          const cr = item.q.criteria[cIdx];
          const delta = Number(b.dataset.crD);
          const cMx = Number(cr.max_points || 1);
          cr.score = E().r2(Math.max(0, Math.min(cMx, (Number(cr.score) || 0) + delta)));
          const qMx = Number(item.q.max_points || 10);
          const newQSum = E().r2(Math.min(qMx, item.q.criteria.reduce((acc, x) => acc + (Number(x.score) || 0), 0)));
          item.q.score = newQSum;
          item.q.needs_review = false;
          const shortLbl = String(item.q.label || '').replace(/^Câu\s*/i, 'C');
          item.q.margin_tag = `${item.partCode}.${shortLbl}: ${E().fmtVn2(newQSum)}/${E().fmtVn(qMx)}đ`;
          drawModalContent();
        };
      });

      const regradeBtn = document.getElementById('btn-rv-regrade');
      if (regradeBtn && rawPages && rawPages.length) {
        regradeBtn.onclick = async () => {
          if (!confirm('Chấm lại bài này bằng mô hình Gemini 3.5 Flash Chuyên sâu Ngữ văn (sẽ mất khoảng 10–18 giây)?')) return;
          regradeBtn.disabled = true;
          regradeBtn.innerHTML = `<span class="spinner-sm"></span> Đang chấm lại...`;
          const prevMdl = EUI.gradeModelOverride;
          try {
            EUI.gradeModelOverride = 'gemini-3.5-flash';
            const fresh = await runAiGradeOnPages(rawPages);
            fresh.id = rec.id || null;
            NP.toast(`Đã chấm lại bằng 3.5 Flash: ${E().fmtVn2(fresh.total_score)}đ!`, 'success');
            openReviewPaperModal(fresh, rawPages, queueItemId);
          } catch (err) {
            NP.toast(err.message || 'Lỗi chấm lại bài.', 'error');
            regradeBtn.disabled = false;
            regradeBtn.textContent = '↻ Chấm lại (3.5 Flash)';
          } finally {
            EUI.gradeModelOverride = prevMdl;
          }
        };
      }

      const pickInp = document.getElementById('rv-stu-pick');
      const hitsDiv = document.getElementById('rv-stu-hits');
      if (pickInp && hitsDiv) {
        pickInp.oninput = () => {
          const q = NP.removeAccents(pickInp.value.trim());
          if (q.length < 2) { hitsDiv.innerHTML = ''; return; }
          const hits = pool.filter((x) => NP.removeAccents(`${x.full_name} ${x.class_code} ${x.exam_sbd || ''} ${x.vnedu_code || ''}`).includes(q)).slice(0, 5);
          hitsDiv.innerHTML = hits.map((x, hi) => `<button type="button" class="btn btn-outline btn-sm" style="justify-content:space-between; font-size:11.5px; padding:4px 8px;" data-pick-h="${hi}"><span>${NP.esc(x.full_name)} (${NP.esc(x.class_code)})</span><span class="code-mono">${NP.esc(x.exam_sbd || x.vnedu_code || '')}</span></button>`).join('');
          hitsDiv.querySelectorAll('[data-pick-h]').forEach((hb) => {
            hb.onclick = () => {
              const st = hits[Number(hb.dataset.pickH)];
              if (!st) return;
              rec.student_id = st.id || null;
              rec.roster_student_id = st.roster_id || null;
              rec.student_full_name = st.full_name || '';
              rec.class_code = st.class_code || '';
              rec.order_index = st.order_index || null;
              rec.vnedu_code = st.vnedu_code || '';
              rec.sbd_scanned = st.exam_sbd || rec.sbd_scanned;
              drawModalContent();
            };
          });
        };
      }

      document.getElementById('btn-rv-pdf').onclick = async () => {
        syncInputsToRec();
        const imgsForPdf = [...lastRendered.annotatedUrls, lastRendered.reportPageUrl].filter(Boolean);
        const blob = E().buildMultiPagePdfBlob(imgsForPdf);
        const safeName = String(rec.student_full_name || rec.sbd_scanned || 'BaiVan').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_');
        const fname = `BaiChamVan_${safeName}_${E().fmtVn2(rec.total_score).replace(',', '.')}.pdf`;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = fname;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        NP.toast(`Đã xuất PDF chuẩn hồ sơ (${imgsForPdf.length} trang)!`, 'success');
      };

      document.getElementById('btn-rv-drive').onclick = async () => {
        syncInputsToRec();
        const btn = document.getElementById('btn-rv-drive');
        btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang đẩy Drive...`;
        try {
          const cfg = await loadAiConfig(true);
          if (!cfg.gateway_ready) throw new Error('Chưa kết nối Kho Google Drive.');
          const pagesUp = [...lastRendered.annotatedUrls, lastRendered.reportPageUrl];
          const fids = [];
          const stuSlug = String(rec.student_full_name || rec.sbd_scanned || 'HS').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 32);
          for (let i = 0; i < pagesUp.length; i++) {
            const up = await E().postGasAction(cfg, {
              action: 'upload_essay_page',
              folderPath: ['2026-2027', 'NguVan', cfg.teacher_name || 'GiaoVien', rec.class_code || 'Chung', s.title],
              fileName: `${stuSlug}_Tr${i + 1}.jpg`,
              base64Jpeg: pagesUp[i]
            });
            if (up.fileId) fids.push(up.fileId);
          }
          rec.drive_file_ids_json = fids;
          rec.drive_vault_scope = cfg.gateway_scope || 'school';
          await persistGradedEssay(rec, rawPages, true);
          NP.toast(`Đã lưu vĩnh viễn ${fids.length} trang lên Google Drive Private!`, 'success');
        } catch (err) {
          NP.toast(err.message || 'Lỗi đẩy Google Drive.', 'error');
        } finally {
          btn.disabled = false; btn.innerHTML = `${NP.icon('drive', 'ico-sm')} Lưu Drive`;
        }
      };

      document.getElementById('btn-rv-save').onclick = async () => {
        syncInputsToRec();
        const btn = document.getElementById('btn-rv-save');
        btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
        try {
          await persistGradedEssay(rec, rawPages, true);
          if (queueItemId) {
            await E().EssayVault.removeQueueItem(queueItemId);
            await refreshQueue(s.id);
          }
          await loadResults(s.id);
          NP.closeModal();
          NP.toast(`Đã chốt điểm ${E().fmtVn2(rec.total_score)}đ cho ${rec.student_full_name || 'học sinh'}!`, 'success');
          EUI.view = 'results';
          renderCurrentView();
        } catch (err) {
          NP.toast(err.message || 'Lỗi lưu bài chấm.', 'error');
          btn.disabled = false; btn.innerHTML = `${NP.icon('check', 'ico-sm')} Chốt &amp; Lưu bài`;
        }
      };
    };

    await drawModalContent();
  }

  // ===================================================================
  // 8. MÀN HÌNH 5: DANH SÁCH BÀI ĐÃ CHẤM & XUẤT EXCEL / PDF GỘP
  // ===================================================================
  function renderResultsView(el) {
    const s = EUI.curSession;
    const clsSet = [...new Set(EUI.results.map((r) => r.class_code).filter(Boolean))].sort();
    const q = NP.removeAccents((EUI.search || '').trim());
    let list = EUI.results;
    if (EUI.filterClass !== 'all') list = list.filter((r) => r.class_code === EUI.filterClass);
    if (EUI.filterReviewOnly) list = list.filter((r) => r.needs_review && !r.teacher_approved);
    if (q) list = list.filter((r) => NP.removeAccents(`${r.student_full_name} ${r.student_name_manual} ${r.sbd_scanned} ${r.class_code} ${r.phach_code}`).includes(q));

    el.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Bài đã chấm (${EUI.results.length}) — ${NP.esc(s.title)}</h1>
          <p class="page-sub">Chạm vào bất kỳ bài nào để mở ảnh có khung điểm trắng + mực đỏ dọc lề, chỉnh điểm hoặc xuất PDF trả bài.</p>
        </div>
        <div class="toolbar-right">
          <button type="button" class="btn btn-soft btn-sm" id="btn-es-exp-xls" ${EUI.results.length ? '' : 'disabled'}>${NP.icon('sheet', 'ico-sm')} Xuất Excel vnEdu</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-es-go-cap2">${NP.icon('camera', 'ico-sm')} Chấm tiếp</button>
        </div>
      </div>
      ${renderEssayTopBar('results')}

      <div class="card">
        <div class="card-header" style="gap:8px; flex-wrap:wrap;">
          <div style="display:flex; gap:6px; flex-wrap:wrap; flex:1; min-width:220px;">
            <select id="es-res-cls" class="form-control" style="width:auto; min-width:120px;">
              <option value="all" ${EUI.filterClass === 'all' ? 'selected' : ''}>Tất cả lớp (${EUI.results.length})</option>
              ${clsSet.map((c) => `<option value="${NP.esc(c)}" ${EUI.filterClass === c ? 'selected' : ''}>Lớp ${NP.esc(c)}</option>`).join('')}
            </select>
            <label style="display:inline-flex; align-items:center; gap:5px; font-size:12.5px; font-weight:700; padding:0 6px;">
              <input type="checkbox" id="es-res-rev" ${EUI.filterReviewOnly ? 'checked' : ''} /> Chỉ lọc bài có cờ ⚑
            </label>
            <div class="input-with-icon" style="flex:1; min-width:160px;">
              <span class="left-ico">${NP.icon('search', 'ico-sm')}</span>
              <input id="es-res-search" class="form-control has-left" value="${NP.esc(EUI.search)}" placeholder="Tìm tên, SBD, số phách..." />
            </div>
          </div>
        </div>
        <div class="card-body" style="padding:0;">
          ${!list.length ? `
            <div class="empty-state" style="padding:28px 14px;">
              <div class="empty-ico">${NP.icon('fileText', 'ico-lg')}</div>
              <h3>Chưa có bài chấm nào trong danh sách</h3>
              <p>Bấm <strong>Chấm tiếp</strong> để chụp hoặc tải ảnh bài làm Ngữ văn lên chấm bằng AI.</p>
            </div>
          ` : `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>STT / Lớp</th><th>Học sinh • SBD / Phách</th><th style="text-align:center;">Phần I</th><th style="text-align:center;">Phần II</th><th style="text-align:center;">Tổng điểm</th><th>Trạng thái</th><th style="text-align:right;">Thao tác</th></tr></thead>
                <tbody>
                  ${list.map((r, i) => `
                    <tr>
                      <td style="white-space:nowrap;"><strong>${r.order_index || (i + 1)}</strong>${r.class_code ? `<div style="font-size:11px; color:var(--text-muted);">${NP.esc(r.class_code)}</div>` : ''}</td>
                      <td>
                        <strong>${NP.esc(r.student_full_name || r.student_name_manual || 'Chưa gắn tên')}</strong>
                        <div style="font-size:11.5px; color:var(--text-sub);">${r.sbd_scanned ? `SBD: ${NP.esc(r.sbd_scanned)}` : ''}${r.phach_code ? ` • Phách: ${NP.esc(r.phach_code)}` : ''}${r.page_count ? ` • ${r.page_count} trang` : ''}</div>
                      </td>
                      <td style="text-align:center; font-weight:700;">${E().fmtVn2(r.score_p1)}</td>
                      <td style="text-align:center; font-weight:700;">${E().fmtVn2(r.score_p2)}</td>
                      <td style="text-align:center; font-size:15px; font-weight:900; color:#C81E1E;">${E().fmtVn2(r.total_score)}</td>
                      <td>
                        ${r.teacher_approved ? '<span class="badge badge-success">✓ Đã duyệt</span>' : (r.needs_review ? '<span class="badge badge-warm">⚑ Cần duyệt</span>' : '<span class="badge badge-teal">AI chấm</span>')}
                        ${Array.isArray(r.drive_file_ids_json) && r.drive_file_ids_json.length ? ' <span class="badge badge-gray">Drive</span>' : ''}
                      </td>
                      <td style="text-align:right; white-space:nowrap;">
                        <button type="button" class="btn btn-soft btn-sm" data-es-view="${r.id}">${NP.icon('eye', 'ico-sm')} Xem / Sửa</button>
                        <button type="button" class="btn-icon danger" data-es-del-r="${r.id}" title="Xóa bài">${NP.icon('trash', 'ico-sm')}</button>
                      </td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>`}
        </div>
      </div>`;

    bindEssayTopBar(el);
    document.getElementById('es-res-cls').onchange = (e) => { EUI.filterClass = e.target.value; renderResultsView(el); };
    document.getElementById('es-res-rev').onchange = (e) => { EUI.filterReviewOnly = e.target.checked; renderResultsView(el); };
    document.getElementById('es-res-search').oninput = (e) => { EUI.search = e.target.value; renderResultsView(el); };
    document.getElementById('btn-es-go-cap2').onclick = () => switchSubView('capture');
    document.getElementById('btn-es-exp-xls').onclick = () => exportEssayExcel();

    el.querySelectorAll('[data-es-view]').forEach((b) => {
      b.onclick = () => {
        const rec = EUI.results.find((x) => x.id === b.dataset.esView);
        if (rec) openReviewPaperModal(rec, null, null);
      };
    });
    el.querySelectorAll('[data-es-del-r]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Xóa bài chấm Ngữ văn này?')) return;
        await NP.rpc('rpc_essay_delete_result', { p_token: NP.state.session.token, p_result_id: b.dataset.esDelR });
        await E().EssayVault.removePages(b.dataset.esDelR);
        await loadResults(s.id);
        NP.toast('Đã xóa bài chấm.', 'success');
        renderResultsView(el);
      };
    });
  }

  function exportEssayExcel() {
    if (!EUI.results.length) return NP.toast('Chưa có bài chấm nào để xuất Excel.', 'warn');
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải, vui lòng thử lại sau 2 giây.', 'warn');
    const s = EUI.curSession;
    const rows = EUI.results.map((r, i) => {
      const obj = {
        'STT': r.order_index || (i + 1),
        'Lớp': r.class_code || '',
        'Mã vnEdu': r.vnedu_code || '',
        'SBD / Phách': r.sbd_scanned || r.phach_code || '',
        'Họ và tên': r.student_full_name || r.student_name_manual || '',
        'Phần I (Đọc hiểu)': Number(r.score_p1 || 0),
        'Phần II (Viết)': Number(r.score_p2 || 0),
        'Tổng điểm': Number(r.total_score || 0),
        'Điểm bằng chữ': E().scoreToVietnameseWords(r.total_score),
        'Trạng thái': r.teacher_approved ? 'GV đã duyệt' : 'AI đề xuất',
        'Nhận xét Thông tư 22': r.teacher_comment || r.ai_comment || ''
      };
      return obj;
    });
    const wb = window.XLSX.utils.book_new();
    const ws = window.XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 6 }, { wch: 8 }, { wch: 15 }, { wch: 13 }, { wch: 24 }, { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 24 }, { wch: 13 }, { wch: 52 }];
    window.XLSX.utils.book_append_sheet(wb, ws, 'Diem_NguVan');
    const safeTitle = String(s?.title || 'NguVan').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 32);
    window.XLSX.writeFile(wb, `BangDiem_NguVan_${safeTitle}.xlsx`);
    NP.toast('Đã xuất Excel bảng điểm Ngữ văn chuẩn vnEdu!', 'success');
  }

  // ===================================================================
  // 9. ĐIỀU PHỐI CHÍNH & XUẤT API MÔ-ĐUN
  // ===================================================================
  function renderCurrentView() {
    stopEssayCam();
    const el = EUI.container;
    if (!el) return;
    if (window.NP_V35?.scrollToTopInstant) window.NP_V35.scrollToTopInstant();
    if (!EUI.curSession || EUI.view === 'list') renderListView(el);
    else if (EUI.view === 'hub') renderHubView(el);
    else if (EUI.view === 'rubric') renderRubricView(el);
    else if (EUI.view === 'capture') renderCaptureView(el);
    else if (EUI.view === 'results') renderResultsView(el);
    else renderHubView(el);
    if (window.NP_V35?.applyAll) window.NP_V35.applyAll();
  }

  function switchSubView(viewName) {
    if (!EUI.curSession && viewName !== 'list') {
      EUI.view = 'list';
    } else {
      EUI.view = viewName || 'list';
    }
    if (NP.state.teacherTab !== 'essay') {
      NP.state.teacherTab = 'essay';
      NP.renderTeacherShell();
    } else {
      renderCurrentView();
    }
  }

  async function render(container) {
    EUI.container = container;
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang mở phân hệ Chấm Tự luận Ngữ văn (V6.0 Pro)...</p></div></div>`;
    try {
      await Promise.all([loadAiConfig(false), loadSessions()]);
      if (EUI.curSession) {
        await Promise.all([loadResults(EUI.curSession.id), refreshQueue(EUI.curSession.id)]);
      }
      renderCurrentView();
    } catch (err) {
      container.innerHTML = `<div class="card"><div class="empty-state">
        <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
        <h3>Chưa kích hoạt cơ sở dữ liệu Ngữ văn V6.0</h3>
        <p style="max-width:460px; margin:6px auto 12px;">${NP.esc(err.message || 'Vui lòng chạy tệp V60_SQL_ChamTuLuanNguVan.sql trên Supabase SQL Editor (mất 15 giây).')}</p>
        <button type="button" class="btn btn-soft btn-sm" id="btn-es-retry">${NP.icon('refresh', 'ico-sm')} Thử lại</button>
      </div></div>`;
      const br = document.getElementById('btn-es-retry');
      if (br) br.onclick = () => render(container);
    }
  }

  NP.Modules.essay = {
    version: 'V6.4',
    render,
    switchSubView,
    openAiSettingsModal,
    openQuickCapture: () => {
      if (EUI.curSession) switchSubView('capture');
      else switchSubView('list');
    },
    getCurrentView: () => EUI.view || 'list'
  };
})();
