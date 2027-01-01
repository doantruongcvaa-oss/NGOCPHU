// =====================================================================
// NGỌC PHÚ PHYSICS — V7.3 Pro: module-homework-vnedu.js
// 1. Kéo-thả Nộp bài tập hàng ngày (HS -> Google Drive Private ký HMAC -> GV & Admin xem trong trang)
// 2. Form Inline nạp Bảng điểm Tổng hợp vnEdu đa định dạng (xls, xlsx, doc, docx, pdf, ảnh)
//    + Phân loại Chuẩn Thông tư 22 (Tốt / Khá / Đạt / Chưa đạt)
//    + 3 Đồ thị SVG So sánh Tiến bộ (Phân bố TT22 · Tiến bộ Tập thể Lớp · Xu hướng Cá nhân HS)
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const HV = {
    // Homework state
    hwFilterCls: '',
    hwFilterSub: '',
    hwStatusFilter: 'all', // 'all' | 'submitted' | 'reviewed'
    hwAssignOpen: false,
    // vnEdu Grades state
    vgSemester: 'HKI',
    vgSubject: '',
    vgClass: '',
    vgSearch: '',
    vgLevelFilter: 'all',
    stuVneduGrades: null
  };

  function normVi(s) {
    return (NP.removeAccents ? NP.removeAccents(String(s || '')) : String(s || ''))
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function r1(n) { return Math.round((Number(n) || 0) * 10) / 10; }
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function fmtVn(n) { return (n === null || n === undefined || isNaN(Number(n))) ? '—' : String(r2(n)).replace('.', ','); }
  function fmtSize(bytes) {
    const b = Number(bytes || 0);
    if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
    if (b >= 1024) return Math.round(b / 1024) + ' KB';
    return b + ' B';
  }
  function fmtDateVn(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
  }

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
      s.onerror = () => rej(new Error('Không tải được thư viện đọc PDF.'));
      document.head.appendChild(s);
    });
  }

  // Nén ảnh thông minh (~250–400KB) khi HS nộp ảnh chụp vở; giữ nguyên file PDF/Word/Excel/PPTX (≤ 15MB)
  function prepareFileForDriveUpload(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('Chưa chọn tệp nào.'));
      const isImg = (file.type && file.type.startsWith('image/')) || /\.(jpg|jpeg|png|webp|bmp)$/i.test(file.name || '');
      if (isImg) {
        const fr = new FileReader();
        fr.onload = () => {
          const im = new Image();
          im.onload = () => {
            const maxDim = 1650;
            const sc = Math.min(1, maxDim / Math.max(im.width, im.height));
            const c = document.createElement('canvas');
            c.width = Math.max(120, Math.round(im.width * sc));
            c.height = Math.max(120, Math.round(im.height * sc));
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(im, 0, 0, c.width, c.height);
            const dataUrl = c.toDataURL('image/jpeg', 0.84);
            const baseName = (file.name || 'BaiTap').replace(/\.[^.]+$/, '') + '.jpg';
            resolve({ base64Data: dataUrl, mimeType: 'image/jpeg', fileName: baseName, approxSize: Math.round(dataUrl.length * 0.75) });
          };
          im.onerror = () => reject(new Error('Không đọc được tệp ảnh này.'));
          im.src = fr.result;
        };
        fr.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
        fr.readAsDataURL(file);
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        return reject(new Error('Tệp vượt quá 15 MB. Hãy nén nhỏ lại hoặc tách thành ảnh để nộp nhanh hơn nhé!'));
      }
      const fr = new FileReader();
      fr.onload = () => {
        resolve({
          base64Data: String(fr.result || ''),
          mimeType: file.type || 'application/octet-stream',
          fileName: file.name || ('BaiTap_' + Date.now()),
          approxSize: file.size || 0
        });
      };
      fr.onerror = () => reject(new Error('Không đọc được tệp đã chọn.'));
      fr.readAsDataURL(file);
    });
  }

  function dataUrlToBlobUrl(dataUrl) {
    try {
      const parts = String(dataUrl).split(',');
      const mime = (parts[0].match(/:(.*?);/) || [])[1] || 'application/octet-stream';
      const bin = atob(parts[1] || '');
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return URL.createObjectURL(new Blob([u8], { type: mime }));
    } catch (e) { return ''; }
  }

  // ===================================================================
  // 1. XEM TRỰC TIẾP TỆP BÀI TẬP TỪ GOOGLE DRIVE NGAY TRONG TRANG (HS / GV / ADMIN)
  // ===================================================================
  async function openHomeworkFileViewer(sub, allowReview = false, onReviewed = null) {
    NP.openModal({
      title: `Bài tập: ${sub.student_name} (${sub.class_code}) · ${sub.subject_name}`,
      icon: 'eye',
      size: 'xl',
      bodyHtml: `
        <div class="v73-hw-view-grid">
          <div class="v73-hw-preview-col" id="v73-hw-preview-slot">
            <div style="text-align:center; padding:34px 12px;">
              <div class="spinner-ring" style="margin:0 auto 10px;"></div>
              <p style="font-size:13px; color:var(--text-sub);">Đang xác thực vé bảo mật &amp; mở bài từ Google Drive...</p>
            </div>
          </div>
          <div class="v73-hw-meta-col">
            <div class="v68-fb-card" style="margin-bottom:10px;">
              <div style="font-size:13.5px; font-weight:900; color:var(--text-main); margin-bottom:4px;">${NP.esc(sub.task_title || 'Bài tập hàng ngày')}</div>
              <div style="font-size:12px; color:var(--text-sub); line-height:1.5;">
                Học sinh: <strong>${NP.esc(sub.student_name)}</strong> (${NP.esc(sub.class_code)})<br/>
                Tệp nộp: <strong class="code-mono">${NP.esc(sub.file_name)}</strong> (${fmtSize(sub.file_size_bytes)})<br/>
                Nộp lúc: <strong>${NP.fmtDateTime(sub.submitted_at)}</strong>
              </div>
              ${sub.student_note ? `<div class="v68-fb-q" style="margin-top:7px;">Ghi chú HS: “${NP.esc(sub.student_note)}”</div>` : ''}
            </div>

            ${allowReview ? `
              <div class="card">
                <div class="card-header"><strong>Chấm &amp; Nhận xét bài nộp</strong></div>
                <div class="card-body" style="padding:10px 12px;">
                  <div class="form-group">
                    <label class="form-label">Điểm khuyến khích (tùy chọn, 0–10)</label>
                    <input id="hw-rev-score" class="form-control" type="number" step="0.25" min="0" max="10" value="${sub.score !== null && sub.score !== undefined ? sub.score : ''}" placeholder="VD: 9.5" />
                  </div>
                  <div class="form-group">
                    <label class="form-label">Lời nhận xét / Động viên học sinh</label>
                    <textarea id="hw-rev-cmt" class="form-control" rows="4" placeholder="VD: Bài trình bày sạch sẽ, đúng phương pháp! Chú ý đơn vị ở câu 3 nhé.">${NP.esc(sub.teacher_comment || '')}</textarea>
                  </div>
                  <button type="button" class="btn btn-primary btn-block btn-sm" id="btn-hw-rev-save">${NP.icon('check', 'ico-sm')} Lưu nhận xét gửi Học sinh</button>
                </div>
              </div>` : `
              ${sub.status === 'reviewed' ? `
                <div class="v68-fb-a">
                  <strong>Nhận xét của Thầy/Cô (${NP.esc(sub.teacher_name || 'GVBM')}):</strong>
                  ${sub.score !== null && sub.score !== undefined ? `<div style="margin:4px 0;">Điểm khuyến khích: <strong style="font-size:15px;">${fmtVn(sub.score)}/10</strong></div>` : ''}
                  <div>${NP.esc(sub.teacher_comment || 'Thầy/Cô đã xem bài làm của em.')}</div>
                </div>` : `<div class="info-banner teal"><div>Bài tập đã được lưu an toàn trên Google Drive của nhà trường và đang chờ Thầy/Cô xem.</div></div>`}
            `}
          </div>
        </div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });

    if (allowReview) {
      const bSave = document.getElementById('btn-hw-rev-save');
      if (bSave) bSave.onclick = async () => {
        bSave.disabled = true; bSave.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
        try {
          const scRaw = document.getElementById('hw-rev-score').value.trim();
          const sc = scRaw === '' ? null : Number(scRaw);
          const r = await NP.rpc('rpc_teacher_review_homework', {
            p_token: NP.state.session.token,
            p_submission_id: sub.id,
            p_score: isNaN(sc) ? null : sc,
            p_comment: document.getElementById('hw-rev-cmt').value.trim() || 'Thầy/Cô đã xem bài tập của em!'
          });
          NP.toast(r.message || 'Đã lưu nhận xét!', 'success');
          NP.closeModal();
          if (typeof onReviewed === 'function') onReviewed();
        } catch (err) {
          NP.toast(err.message, 'error');
          bSave.disabled = false; bSave.textContent = 'Lưu nhận xét gửi Học sinh';
        }
      };
    }

    // Tải tệp thật qua vé HMAC-SHA256 từ Google Drive Private
    const slot = document.getElementById('v73-hw-preview-slot');
    try {
      const tk = await NP.rpc('rpc_issue_homework_view_ticket', {
        p_token: NP.state.session.token,
        p_submission_id: sub.id
      }, 12000);
      if (!tk || !tk.proxy_url) throw new Error('Không cấp được vé xem tệp Drive.');
      const resp = await fetch(tk.proxy_url, { method: 'GET', mode: 'cors', redirect: 'follow' });
      const json = await resp.json();
      if (!slot) return;
      if (!json || !json.ok || !json.dataUrl) throw new Error(json?.error || 'Không đọc được tệp từ Google Drive.');

      const mime = String(tk.mime_type || sub.mime_type || '').toLowerCase();
      const fn = json.fileName || sub.file_name || 'BaiTap';
      const isImg = mime.startsWith('image/') || /^data:image\//i.test(json.dataUrl);
      const isPdf = mime.includes('pdf') || /^data:application\/pdf/i.test(json.dataUrl);

      if (isImg) {
        slot.innerHTML = `
          <div style="text-align:center;">
            <img src="${json.dataUrl}" alt="${NP.esc(fn)}" style="max-width:100%; max-height:66vh; border-radius:12px; border:1px solid var(--border); box-shadow:0 4px 16px rgba(15,23,42,0.08);" />
            <div style="margin-top:8px; display:flex; justify-content:center; gap:8px;">
              <a class="btn btn-soft btn-sm" href="${json.dataUrl}" download="${NP.esc(fn)}">${NP.icon('download', 'ico-sm')} Tải ảnh về máy</a>
            </div>
          </div>`;
      } else if (isPdf) {
        const blobUrl = dataUrlToBlobUrl(json.dataUrl);
        slot.innerHTML = `
          <div>
            <iframe src="${blobUrl}" style="width:100%; height:62vh; border:1px solid var(--border); border-radius:12px; background:#FFF;"></iframe>
            <div style="margin-top:8px; display:flex; justify-content:center; gap:8px;">
              <a class="btn btn-primary btn-sm" href="${json.dataUrl}" download="${NP.esc(fn)}">${NP.icon('download', 'ico-sm')} Tải tệp PDF (${NP.esc(fn)})</a>
            </div>
          </div>`;
      } else {
        slot.innerHTML = `
          <div class="empty-state" style="padding:28px 14px; border:1.5px dashed var(--border-strong); border-radius:14px;">
            <div class="empty-ico">${NP.icon('fileText', 'ico-lg')}</div>
            <h3 style="font-size:15px;">${NP.esc(fn)}</h3>
            <p style="font-size:12.5px; color:var(--text-sub); margin:6px auto 14px;">Tệp tài liệu văn phòng (${fmtSize(sub.file_size_bytes)}) lưu bảo mật trên Google Drive. Bấm nút bên dưới để tải mở ngay trên máy.</p>
            <a class="btn btn-primary btn-sm" href="${json.dataUrl}" download="${NP.esc(fn)}">${NP.icon('download', 'ico-sm')} Tải bài tập về máy</a>
          </div>`;
      }
    } catch (err) {
      if (slot) slot.innerHTML = `<div class="info-banner danger"><div><strong>Chưa mở được tệp từ Drive:</strong> ${NP.esc(err.message)}</div></div>`;
    }
  }

  // ===================================================================
  // 2. PHÍA HỌC SINH: TAB "BÀI TẬP" TRONG TỪNG MÔN HỌC (KÉO-THẢ INLINE -> DRIVE)
  // ===================================================================
  async function renderStudentHomeworkTab(container, subjectName) {
    if (!container) return;
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải danh sách bài tập môn ${NP.esc(subjectName)}...</p></div></div>`;
    let data = { tasks: [], submissions: [] };
    try {
      data = await NP.rpc('rpc_student_get_homework_hub', {
        p_token: NP.state.session.token,
        p_subject_name: subjectName
      }, 12000);
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt SQL V7.3 Nộp bài tập') : { detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:22px;"><p style="font-size:13px; color:var(--text-sub);">${NP.esc(ce.detail)}</p></div></div>`;
      return;
    }

    const tasks = data.tasks || [];
    const subs = data.submissions || [];

    container.innerHTML = `
      <div class="card" style="margin-bottom:10px;">
        <div class="card-header">
          <strong>Nộp bài tập hàng ngày — Môn ${NP.esc(subjectName)}</strong>
          <span class="badge badge-teal">Tự động lưu Google Drive</span>
        </div>
        <div class="card-body" style="padding:11px 12px;">
          <div class="form-grid-2" style="margin-bottom:8px;">
            <div class="form-group" style="margin:0;">
              <label class="form-label">Chọn bài tập nộp</label>
              <select id="shw-task-sel" class="form-control" style="height:34px; font-size:12.5px;">
                <option value="">Bài tập tự nộp hôm nay (${fmtDateVn(new Date().toISOString().slice(0, 10))})</option>
                ${tasks.map((t) => `<option value="${t.id}">${NP.esc(t.title)}${t.due_date ? ` (Hạn: ${fmtDateVn(t.due_date)})` : ''}</option>`).join('')}
              </select>
            </div>
            <div class="form-group" style="margin:0;">
              <label class="form-label">Ghi chú gửi Thầy/Cô (tùy chọn)</label>
              <input id="shw-note" class="form-control" style="height:34px; font-size:12.5px;" placeholder="VD: Em nộp bài tập về nhà trang 42 ạ" />
            </div>
          </div>

          <div class="v80-mob-upload-bar">
            <button type="button" class="btn btn-primary btn-sm" id="btn-shw-cam">${NP.icon('camera', 'ico-sm')} Chụp ảnh vở</button>
            <button type="button" class="btn btn-soft btn-sm" id="btn-shw-gal">${NP.icon('upload', 'ico-sm')} Chọn ảnh Thư viện</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-shw-any">${NP.icon('fileText', 'ico-sm')} Tệp mọi định dạng</button>
            <input id="shw-cam-inp" type="file" accept="image/*" capture="environment" style="display:none;" />
            <input id="shw-gal-inp" type="file" accept="image/*" style="display:none;" />
          </div>
          <div class="v65-dz v71-dz-compact" id="shw-dropzone" tabindex="0" role="button">
            <input id="shw-file-inp" type="file" accept="*/*" style="display:none;" />
            <div class="v65-dz-title">${NP.icon('upload', 'ico-sm')} Kéo thả bài làm hoặc chạm để Chụp ảnh vở / Chọn file</div>
            <div class="v65-dz-sub">Hỗ trợ Ảnh chụp (tự nén nhẹ siêu nét), PDF, Word, Excel, PowerPoint (≤ 15MB) • Dán ảnh <strong>Ctrl+V</strong></div>
            <div class="v65-dz-file" id="shw-file-pill" style="display:none;"></div>
          </div>
          <div id="shw-status" style="margin-top:8px;"></div>
        </div>
      </div>

      ${tasks.length ? `
        <div class="card" style="margin-bottom:10px;">
          <div class="card-header"><strong>Bài tập Thầy/Cô đang giao (${tasks.length})</strong></div>
          <div class="card-body" style="padding:10px 12px; display:flex; flex-direction:column; gap:7px;">
            ${tasks.map((t) => {
              const done = subs.some((s) => s.task_id === t.id);
              return `<div class="v68-fb-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                <div style="flex:1; min-width:180px;">
                  <div style="font-size:13.2px; font-weight:800;">${NP.esc(t.title)}</div>
                  <div style="font-size:11.6px; color:var(--text-sub);">${t.description ? NP.esc(t.description) + ' · ' : ''}${t.due_date ? `Hạn nộp: <strong>${fmtDateVn(t.due_date)}</strong>` : 'Nộp linh hoạt'}</div>
                </div>
                <span class="badge ${done ? 'badge-success' : 'badge-warm'}">${done ? '✓ Đã nộp' : 'Chưa nộp'}</span>
              </div>`;
            }).join('')}
          </div>
        </div>` : ''}

      <div class="card">
        <div class="card-header"><strong>Bài tập em đã nộp (${subs.length})</strong></div>
        <div class="card-body" style="padding:10px 12px;">
          ${!subs.length ? `<div class="empty-state" style="padding:18px;"><p style="font-size:12.5px; color:var(--text-muted);">Em chưa nộp bài tập nào ở môn ${NP.esc(subjectName)}.</p></div>` : `
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${subs.map((s, idx) => `
                <div class="v68-fb-card">
                  <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
                    <div style="flex:1; min-width:0;">
                      <div style="font-size:13.2px; font-weight:800; color:var(--text-main);">${NP.esc(s.task_title)}</div>
                      <div style="font-size:11.5px; color:var(--text-sub);">${NP.esc(s.file_name)} (${fmtSize(s.file_size_bytes)}) · ${NP.fmtDateTime(s.submitted_at)}</div>
                    </div>
                    <div style="display:flex; gap:6px; align-items:center;">
                      <span class="badge ${s.status === 'reviewed' ? 'badge-success' : 'badge-teal'}">${s.status === 'reviewed' ? (s.score !== null && s.score !== undefined ? `${fmtVn(s.score)}đ · Đã chấm` : '✓ Đã xem') : 'Đã lưu Drive'}</span>
                      <button type="button" class="btn btn-soft btn-sm" data-shw-view="${idx}" style="font-size:11.8px; padding:4px 9px;">${NP.icon('eye', 'ico-sm')} Xem bài</button>
                    </div>
                  </div>
                  ${s.teacher_comment ? `<div class="v68-fb-a" style="margin-top:6px;"><strong>Nhận xét Thầy/Cô:</strong> ${NP.esc(s.teacher_comment)}</div>` : ''}
                </div>`).join('')}
            </div>`}
        </div>
      </div>`;

    container.querySelectorAll('[data-shw-view]').forEach((b) => {
      b.onclick = () => {
        const s = subs[Number(b.dataset.shwView)];
        if (s) openHomeworkFileViewer(s, false);
      };
    });

    const dz = document.getElementById('shw-dropzone'), inp = document.getElementById('shw-file-inp');
    const pill = document.getElementById('shw-file-pill'), stBox = document.getElementById('shw-status');

    const uploadFileNow = async (rawFile) => {
      if (!rawFile) return;
      dz.classList.add('has-file'); pill.style.display = 'inline-flex';
      pill.innerHTML = `<span class="badge badge-teal">BÀI TẬP</span><strong>${NP.esc(rawFile.name)}</strong>`;
      stBox.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>Đang xử lý &amp; đẩy bài tập an toàn lên Google Drive...</div></div>`;
      try {
        const taskSel = document.getElementById('shw-task-sel');
        const taskId = taskSel ? (taskSel.value || null) : null;
        const note = (document.getElementById('shw-note')?.value || '').trim();

        const [prepFile, tk] = await Promise.all([
          prepareFileForDriveUpload(rawFile),
          NP.rpc('rpc_student_prepare_homework_upload', {
            p_token: NP.state.session.token,
            p_subject_name: subjectName,
            p_task_id: taskId
          }, 12000)
        ]);

        const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const cleanStu = (NP.removeAccents ? NP.removeAccents(tk.student_name || '') : (tk.student_name || '')).replace(/[^a-zA-Z0-9]+/g, '_');
        const ext = (prepFile.fileName.match(/(\.[a-zA-Z0-9]+)$/) || ['', '.jpg'])[1];
        const driveFileName = `${String(tk.order_index || 0).padStart(2, '0')}_${cleanStu}_${tk.student_vnedu}_${stamp}${ext}`;

        const resp = await fetch(tk.upload_url, {
          method: 'POST', mode: 'cors', redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'upload_homework_file',
            studentVnedu: tk.student_vnedu,
            exp: tk.exp,
            sig: tk.sig,
            folderPath: tk.folder_path,
            fileName: driveFileName,
            mimeType: prepFile.mimeType,
            base64Data: prepFile.base64Data
          })
        });
        const j = await resp.json().catch(() => null);
        if (!j || !j.ok || !j.fileId) {
          throw new Error(j?.error || 'Google Apps Script chưa cập nhật V7.3 (hãy dán tệp V73_GoogleAppsScript_Drive_Va_AI_NguVan.gs và Triển khai Phiên bản mới).');
        }

        const saveRes = await NP.rpc('rpc_student_save_homework_submission', {
          p_token: NP.state.session.token,
          p_payload: {
            task_id: taskId,
            task_title: taskId ? (tk.task_title || 'Bài tập') : `Bài tập ngày ${fmtDateVn(new Date().toISOString().slice(0, 10))}`,
            subject_name: tk.subject_name || subjectName,
            teacher_id: tk.teacher_id,
            teacher_name: tk.teacher_name,
            file_name: j.fileName || prepFile.fileName,
            mime_type: j.mimeType || prepFile.mimeType,
            file_size_bytes: j.fileSize || prepFile.approxSize || 0,
            drive_file_id: j.fileId,
            vault_owner_teacher_id: tk.vault_owner_teacher_id,
            student_note: note
          }
        }, 12000);

        NP.toast(saveRes.message || 'Đã nộp bài tập thành công!', 'success');
        renderStudentHomeworkTab(container, subjectName);
      } catch (err) {
        stBox.innerHTML = `<div class="info-banner danger"><div><strong>Chưa nộp được bài:</strong> ${NP.esc(err.message)}</div></div>`;
      }
    };

    dz.onclick = () => inp.click();
    inp.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadFileNow(f); };
    const camI = document.getElementById('shw-cam-inp'), galI = document.getElementById('shw-gal-inp');
    const bCam = document.getElementById('btn-shw-cam'), bGal = document.getElementById('btn-shw-gal'), bAny = document.getElementById('btn-shw-any');
    if (bCam && camI) { bCam.onclick = () => camI.click(); camI.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadFileNow(f); }; }
    if (bGal && galI) { bGal.onclick = () => galI.click(); galI.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadFileNow(f); }; }
    if (bAny) bAny.onclick = () => inp.click();
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); }));
    dz.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) uploadFileNow(f); });
  }

  // ===================================================================
  // 3. PHÍA GIÁO VIÊN & ADMIN: QUẢN LÝ BÀI TẬP HỌC SINH NỘP (XEM TRỰC TIẾP TRONG TRANG)
  // ===================================================================
  async function renderTeacherHomeworkConsole(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải danh sách Bài tập học sinh nộp...</p></div></div>`;
    let data = null;
    try {
      data = await NP.rpc('rpc_teacher_get_homework_console', {
        p_token: NP.state.session.token,
        p_class_code: HV.hwFilterCls || null,
        p_subject_name: HV.hwFilterSub || null
      }, 12000);
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt SQL V7.3 Bài tập Google Drive') : { kind: 'other', title: 'Chưa tải được Bài tập HS', detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:26px;"><h3>${NP.esc(ce.title)}</h3><p style="margin:6px auto 12px; max-width:440px;">${NP.esc(ce.detail)}</p><button type="button" class="btn btn-soft btn-sm" id="btn-hwc-retry">Thử lại</button></div></div>`;
      const b = document.getElementById('btn-hwc-retry'); if (b) b.onclick = () => renderTeacherHomeworkConsole(container);
      return;
    }

    const tasks = data.tasks || [];
    const allSubs = data.submissions || [];
    const pendCnt = allSubs.filter((s) => s.status === 'submitted').length;
    const revCnt = allSubs.length - pendCnt;
    const subs = HV.hwStatusFilter === 'submitted'
      ? allSubs.filter((s) => s.status === 'submitted')
      : (HV.hwStatusFilter === 'reviewed' ? allSubs.filter((s) => s.status === 'reviewed') : allSubs);

    const mySubjs = NP.Ecosystem?.getMySubjects ? NP.Ecosystem.getMySubjects() : [NP.state?.session?.user?.subject_specialty || 'Vật lí'];
    const myClasses = (NP.Ecosystem?.getMyPccmClassCodes && NP.Ecosystem.getMyPccmClassCodes().length)
      ? NP.Ecosystem.getMyPccmClassCodes()
      : (NP.state.classes || []).map((c) => c.code);
    const allSubClasses = [...new Set([...myClasses, ...allSubs.map((s) => s.class_code)])].filter(Boolean).sort();
    const allSubSubjects = [...new Set([...mySubjs, ...allSubs.map((s) => s.subject_name)])].filter(Boolean).sort();

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Bài tập Hàng ngày của Học sinh (Google Drive)</h1>
          <p class="page-sub">Học sinh kéo-thả bài nộp tự động đẩy lên Google Drive (0 tốn bộ nhớ DB) — Thầy/Cô xem và chấm ngay trong trang.</p>
        </div>
        <div class="toolbar-right" style="gap:6px;">
          <button type="button" class="btn btn-primary btn-sm" id="btn-hw-toggle-assign">${NP.icon('plus', 'ico-sm')} ${HV.hwAssignOpen ? 'Đóng khung giao bài' : 'Giao bài tập mới'}</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-hw-ref">${NP.icon('refresh', 'ico-sm')}</button>
        </div>
      </div>

      ${HV.hwAssignOpen ? `
        <div class="card" style="margin-bottom:12px; border:1.5px solid var(--primary);">
          <div class="card-header"><strong>Giao bài tập mới cho Học sinh (Hiển thị ngay trên Cổng Học sinh)</strong></div>
          <div class="card-body">
            <div class="form-grid-3">
              <div class="form-group" style="grid-column:span 2;"><label class="form-label">Tiêu đề bài tập *</label><input id="hw-new-title" class="form-control" placeholder="VD: Bài tập Chương 2 — Khí lí tưởng (Trang 42 SGK)" /></div>
              <div class="form-group"><label class="form-label">Hạn nộp</label><input id="hw-new-due" class="form-control" type="date" value="${new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)}" /></div>
            </div>
            <div class="form-grid-2">
              <div class="form-group">
                <label class="form-label">Môn học (tích chọn 1 hoặc nhiều môn GV dạy)</label>
                <div id="hw-new-sub-ms"></div>
                <input id="hw-new-sub" type="hidden" value="${NP.esc(mySubjs[0] || 'Vật lí')}" />
              </div>
              <div class="form-group">
                <label class="form-label">Giao cho các lớp (tích chọn 1 hoặc nhiều lớp dạy)</label>
                <div id="hw-new-cls-ms"></div>
                <input id="hw-new-cls" type="hidden" value="${NP.esc(myClasses.join(', '))}" />
              </div>
            </div>
            <div class="form-group"><label class="form-label">Hướng dẫn / Yêu cầu làm bài</label><textarea id="hw-new-desc" class="form-control" rows="3" placeholder="VD: Các em làm ra vở, chụp ảnh rõ nét và nộp trực tiếp trên điện thoại trước 21h tối thứ Năm."></textarea></div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-hw-new-save">${NP.icon('check', 'ico-sm')} Phát hành bài tập ngay</button>
              <button type="button" class="btn btn-soft btn-sm" id="btn-hw-go-online">${NP.icon('fileText', 'ico-sm')} Tạo bài tập Trắc nghiệm / Tự luận Online ›</button>
            </div>
          </div>
        </div>` : ''}

      <div class="v66-kpi-row" style="margin-bottom:10px;">
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('fileText', 'ico-sm')}</span><strong class="v66-kpi-num">${allSubs.length}</strong></div>
          <div class="v66-kpi-lbl">Tổng bài đã nộp</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('clock', 'ico-sm')}</span><strong class="v66-kpi-num">${pendCnt}</strong></div>
          <div class="v66-kpi-lbl">Chờ Thầy/Cô xem</div>
        </div>
        <div class="v66-kpi-card">
          <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('check', 'ico-sm')}</span><strong class="v66-kpi-num">${revCnt}</strong></div>
          <div class="v66-kpi-lbl">Đã nhận xét</div>
        </div>
      </div>

      <div class="card" style="margin-bottom:12px;">
        <div class="card-body" style="padding:10px 12px;">
          <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center; justify-content:space-between; margin-bottom:10px;">
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <select id="hw-flt-cls" class="form-control" style="width:auto; min-width:110px; height:32px; font-size:12.2px;">
                <option value="">Tất cả lớp</option>
                ${allSubClasses.map((c) => `<option value="${NP.esc(c)}" ${HV.hwFilterCls === c ? 'selected' : ''}>Lớp ${NP.esc(c)}</option>`).join('')}
              </select>
              <select id="hw-flt-sub" class="form-control" style="width:auto; min-width:120px; height:32px; font-size:12.2px;">
                <option value="">Tất cả môn</option>
                ${allSubSubjects.map((s) => `<option value="${NP.esc(s)}" ${HV.hwFilterSub === s ? 'selected' : ''}>${NP.esc(s)}</option>`).join('')}
              </select>
            </div>
            <div class="v67-layout-toggle">
              <button type="button" class="v67-lt-btn ${HV.hwStatusFilter === 'all' ? 'active' : ''}" data-hw-st="all">Tất cả (${allSubs.length})</button>
              <button type="button" class="v67-lt-btn ${HV.hwStatusFilter === 'submitted' ? 'active' : ''}" data-hw-st="submitted">Chờ xem (${pendCnt})</button>
              <button type="button" class="v67-lt-btn ${HV.hwStatusFilter === 'reviewed' ? 'active' : ''}" data-hw-st="reviewed">Đã chấm (${revCnt})</button>
            </div>
          </div>

          ${!subs.length ? `<div class="empty-state" style="padding:26px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có bài tập nào học sinh nộp khớp bộ lọc. Học sinh có thể kéo thả nộp bài ngay trong tab <strong>Bài tập</strong> của từng môn trên Cổng Học sinh.</p></div>` : `
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Lớp</th><th>Học sinh</th><th>Môn &amp; Bài tập</th><th>Tệp (Drive)</th><th>Trạng thái</th><th style="text-align:right;">Xem &amp; Chấm</th></tr></thead>
              <tbody>
                ${subs.map((s, idx) => `<tr>
                  <td class="code-mono"><strong>${NP.esc(s.class_code)}</strong></td>
                  <td><strong>${NP.esc(s.student_name)}</strong><div style="font-size:10.8px; color:var(--text-muted);">${NP.fmtDateTime(s.submitted_at)}</div></td>
                  <td><span class="badge badge-teal" style="font-size:10px;">${NP.esc(s.subject_name)}</span><div style="font-size:12.2px; font-weight:700; margin-top:2px;">${NP.esc(s.task_title)}</div></td>
                  <td style="font-size:11.8px;"><span class="code-mono">${NP.esc(s.file_name)}</span><div style="color:var(--text-muted);">${fmtSize(s.file_size_bytes)}</div></td>
                  <td><span class="badge ${s.status === 'reviewed' ? 'badge-success' : 'badge-warm'}">${s.status === 'reviewed' ? (s.score !== null && s.score !== undefined ? `${fmtVn(s.score)}đ` : 'Đã xem') : 'Chờ xem'}</span></td>
                  <td style="text-align:right;"><button type="button" class="btn btn-primary btn-sm" data-thw-open="${idx}">${NP.icon('eye', 'ico-sm')} Xem bài</button></td>
                </tr>`).join('')}
              </tbody>
            </table></div>`}
        </div>
      </div>

      ${tasks.length ? `
        <div class="card">
          <div class="card-header"><strong>Các bài tập đã giao (${tasks.length})</strong></div>
          <div class="card-body" style="padding:10px 12px; display:flex; flex-direction:column; gap:7px;">
            ${tasks.map((t) => `<div class="v68-fb-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <div><strong>${NP.esc(t.title)}</strong> <span class="badge badge-teal">${NP.esc(t.subject_name)}</span><div style="font-size:11.5px; color:var(--text-sub);">Lớp: ${(t.class_codes || []).join(', ') || 'Tất cả'} ${t.due_date ? `· Hạn: ${fmtDateVn(t.due_date)}` : ''}</div></div>
              <button type="button" class="btn-icon danger" data-del-hw-task="${t.id}" title="Xóa bài giao">${NP.icon('trash', 'ico-sm')}</button>
            </div>`).join('')}
          </div>
        </div>` : ''}`;

    document.getElementById('btn-hw-toggle-assign').onclick = () => { HV.hwAssignOpen = !HV.hwAssignOpen; renderTeacherHomeworkConsole(container); };
    document.getElementById('btn-hw-ref').onclick = () => renderTeacherHomeworkConsole(container);
    document.getElementById('hw-flt-cls').onchange = (e) => { HV.hwFilterCls = e.target.value; renderTeacherHomeworkConsole(container); };
    document.getElementById('hw-flt-sub').onchange = (e) => { HV.hwFilterSub = e.target.value; renderTeacherHomeworkConsole(container); };
    container.querySelectorAll('[data-hw-st]').forEach((b) => { b.onclick = () => { HV.hwStatusFilter = b.dataset.hwSt; renderTeacherHomeworkConsole(container); }; });
    container.querySelectorAll('[data-thw-open]').forEach((b) => {
      b.onclick = () => {
        const s = subs[Number(b.dataset.thwOpen)];
        if (s) openHomeworkFileViewer(s, true, () => renderTeacherHomeworkConsole(container));
      };
    });
    container.querySelectorAll('[data-del-hw-task]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Xóa mục bài tập đã giao này? (Bài nộp cũ của học sinh vẫn được giữ nguyên)')) return;
        try {
          await NP.rpc('rpc_teacher_delete_homework_task', { p_token: NP.state.session.token, p_task_id: b.dataset.delHwTask });
          NP.toast('Đã xóa mục bài tập.', 'success'); renderTeacherHomeworkConsole(container);
        } catch (err) { NP.toast(err.message, 'error'); }
      };
    });

    if (NP.SmartPicker?.mountMultiSelect) {
        const subPool = [...new Set([...mySubjs, ...(NP.SmartPicker.SUBJECT_LIST_14 || [])])];
        const subMsHost = document.getElementById('hw-new-sub-ms');
        if (subMsHost) {
          NP.SmartPicker.mountMultiSelect(subMsHost, {
            items: subPool,
            selected: mySubjs.length ? [mySubjs[0]] : ['Vật lí'],
            placeholder: 'Chọn hoặc gõ tên môn...',
            onChange: (vals) => { const h = document.getElementById('hw-new-sub'); if (h) h.value = vals.join(', ') || 'Vật lí'; }
          });
        }
        const clsMsHost = document.getElementById('hw-new-cls-ms');
        if (clsMsHost) {
          NP.SmartPicker.mountMultiSelect(clsMsHost, {
            items: myClasses.length ? myClasses : ['12B1', '12B2', '12C2', '12C3'],
            selected: myClasses,
            placeholder: 'Tích chọn 1 hoặc nhiều lớp...',
            onChange: (vals) => { const h = document.getElementById('hw-new-cls'); if (h) h.value = vals.join(', '); }
          });
        }
      }
      const bGoOnl = document.getElementById('btn-hw-go-online');
      if (bGoOnl) bGoOnl.onclick = () => {
        NP.state.returnToHomework = true;
        NP.state.teacherTab = 'exams';
        NP.renderTeacherShell?.();
      };
      const bNewSave = document.getElementById('btn-hw-new-save');
    if (bNewSave) bNewSave.onclick = async () => {
      const title = document.getElementById('hw-new-title').value.trim();
      if (!title) return NP.toast('Nhập tiêu đề bài tập.', 'warn');
      const clsArr = document.getElementById('hw-new-cls').value.split(/[,;\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
      try {
        const r = await NP.rpc('rpc_teacher_save_homework_task', {
          p_token: NP.state.session.token,
          p_payload: {
            title,
            subject_name: document.getElementById('hw-new-sub').value.trim() || 'Vật lí',
            class_codes: clsArr,
            due_date: document.getElementById('hw-new-due').value || '',
            description: document.getElementById('hw-new-desc').value.trim()
          }
        });
        HV.hwAssignOpen = false;
        NP.toast(r.message || 'Đã giao bài tập!', 'success');
        renderTeacherHomeworkConsole(container);
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  // ===================================================================
  // 4. BỘ ĐỌC BẢNG ĐIỂM TỔNG HỢP vnEdu ĐA ĐỊNH DẠNG (XLS/XLSX/DOCX/PDF/AI)
  // ===================================================================
  function parseScoreCell(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s || /^[-–—]+$/.test(s)) return { num: null, text: '' };
    const up = s.toUpperCase();
    if (/^(Đ|D|ĐẠT|DAT|CĐ|CD|CHƯA ĐẠT|CHUA DAT)$/.test(up)) {
      return { num: null, text: (up.startsWith('C') ? 'CĐ' : 'Đ') };
    }
    const v = parseFloat(s.replace(',', '.'));
    if (!isNaN(v) && v >= 0 && v <= 10) return { num: r2(v), text: '' };
    return { num: null, text: '' };
  }

  function classifyTt22(avgScore, gradeMode, avgText) {
    if (gradeMode === 'comment') {
      return /^c/i.test(String(avgText || '').trim()) ? 'Chưa đạt' : 'Đạt';
    }
    if (avgScore === null || avgScore === undefined || isNaN(Number(avgScore))) return '';
    const v = Number(avgScore);
    if (v >= 8.0) return 'Tốt';
    if (v >= 6.5) return 'Khá';
    if (v >= 5.0) return 'Đạt';
    return 'Chưa đạt';
  }

  function computeTt22Avg(txScores, gk, ck) {
    const nums = (txScores || []).map((x) => parseFloat(String(x).replace(',', '.'))).filter((x) => !isNaN(x));
    let sum = nums.reduce((a, b) => a + b, 0), den = nums.length;
    if (gk !== null && gk !== undefined && !isNaN(Number(gk))) { sum += 2 * Number(gk); den += 2; }
    if (ck !== null && ck !== undefined && !isNaN(Number(ck))) { sum += 3 * Number(ck); den += 3; }
    return den > 0 ? r1(sum / den) : null;
  }

  function normVneduSummarySubj(raw) {
    const n = normVi(raw);
    if (!n) return '';
    if (n === 'toan') return 'Toán học';
    if (n === 'li' || n === 'ly' || n.includes('vat li') || n.includes('vat ly')) return 'Vật lí';
    if (n === 'hoa') return 'Hóa học';
    if (n === 'sinh') return 'Sinh học';
    if (n === 'tin') return 'Tin học';
    if (n === 'van') return 'Ngữ văn';
    if (n === 'su') return 'Lịch sử';
    if (n === 'dia') return 'Địa lí';
    if (n.includes('ng ngu') || n.includes('ngoai ngu') || n === 'anh') return 'Tiếng Anh';
    if (n.includes('gdkt') || n.includes('ktpl')) return 'GDKT & PL';
    if (n.includes('gdtc') || n.includes('the duc')) return 'Giáo dục thể chất';
    if (n.includes('gdqp') || n.includes('quoc phong')) return 'Giáo dục QP & AN';
    if (n.includes('gddp') || n.includes('ndgdcdp') || n.includes('dia phuong')) return 'ND GDDP';
    if (n.includes('hdtn') || n.includes('trai nghiem')) return 'HĐTN-HN';
    if (n.includes('cnnn')) return 'Công nghệ (Nông nghiệp)';
    if (n.includes('cncn') || n.includes('cong nghe')) return 'Công nghệ (Công nghiệp)';
    return '';
  }

  function parseVneduMatrixRows(rows, sheetName = '') {
    const clean = (rows || []).map((r) => (r || []).map((c) => String(c == null ? '' : c).normalize('NFC').replace(/\s+/g, ' ').trim())).filter((r) => r.some(Boolean));
    if (!clean.length) return { mode: 'detail', rows: [], detectedClass: '', detectedSubject: '', detectedSemester: '' };

    let detCls = '', detSub = '', detSem = '';
    const topBanner = clean.slice(0, 7).map((r) => r.join(' ')).join(' ') + ' ' + sheetName;
    const mCls = topBanner.match(/\b(1[0-2]\s*[A-E]\s*\d{1,2})\b/i);
    if (mCls) detCls = mCls[1].toUpperCase().replace(/\s+/g, '');
    if (/c[ảa]\s*n[ăa]m/i.test(topBanner)) detSem = 'CA_NAM';
    else if (/h[ọo]c\s*k[ìiỳ]\s*(ii|2)|hk\s*2|hkii/i.test(topBanner)) detSem = 'HKII';
    else if (/h[ọo]c\s*k[ìiỳ]\s*(i|1)|hk\s*1|hki/i.test(topBanner)) detSem = 'HKI';
    const mSub = topBanner.match(/m[ôo]n\s*[:.\-]?\s*([A-Za-zÀ-ỹ&\s()]{2,26})/i);
    if (mSub && NP.Ecosystem?.normalizeSubjectName) {
      const hit = NP.Ecosystem.normalizeSubjectName(mSub[1].split(/[-–—,|]/)[0]);
      if (hit) detSub = hit;
    }

    for (let r = 0; r < Math.min(10, clean.length); r++) {
      const r1 = clean[r], r2 = (r + 1 < clean.length) ? clean[r + 1] : [];
      const subjCols = [];
      let cStt = -1, cVn = -1, cCccd = -1, cFull = -1, cDob = -1, cAcad = -1, cCond = -1, cSumCond = -1, cAbsP = -1, cAbsK = -1, cAbsT = -1, cAward = -1, cNote = -1;
      for (let c = 0; c < Math.max(r1.length, r2.length); c++) {
        const a = normVi(r1[c] || ''), b = normVi(r2[c] || '');
        if (/^stt$/.test(a)) cStt = c;
        else if (/(ma hoc sinh|ma hs|vnedu)/.test(a)) cVn = c;
        else if (/(dinh danh|cccd|cmnd)/.test(a)) cCccd = c;
        else if (/(ho va ten|ho ten)/.test(a)) cFull = c;
        else if (/ngay sinh/.test(a)) cDob = c;
        else if (/ket qua hoc tap/.test(a)) cAcad = c;
        else if (/ket qua ren luyen/.test(a)) cCond = c;
        else if (/kqrl sau he/.test(a)) cSumCond = c;
        else if (/danh hieu/.test(a)) cAward = c;
        else if (/ghi chu/.test(a)) cNote = c;
        else if (b === 'p' && cAbsP < 0) cAbsP = c;
        else if (b === 'k' && cAbsK < 0) cAbsK = c;
        else if (b === 'tong' && cAbsT < 0) cAbsT = c;
        else { const sn = normVneduSummarySubj(r1[c]); if (sn) subjCols.push({ col: c, name: sn }); }
      }
      if (subjCols.length >= 5 && (cVn >= 0 || cFull >= 0)) {
        const startR = (r2.some((x) => /\(hs|n\.xet|hoc ky|ca nam|^p$/i.test(normVi(x)))) ? (r + 2) : (r + 1);
        const sumRows = [];
        for (let rr = startR; rr < clean.length; rr++) {
          const rw = clean[rr], vnRaw = cVn >= 0 ? String(rw[cVn] || '').replace(/\D/g, '') : '', nameRaw = cFull >= 0 ? (rw[cFull] || '') : '';
          if (vnRaw.length < 6 && (!nameRaw || /^(tong|cong|tot|kha|dat|chua)/i.test(normVi(nameRaw)))) continue;
          const subsObj = {};
          subjCols.forEach(({ col, name }) => { const val = String(rw[col] || '').trim(); if (val && !/^[-–—]+$/.test(val)) subsObj[name] = val; });
          sumRows.push({
            order_index: (cStt >= 0 && /^\d+$/.test(rw[cStt] || '')) ? parseInt(rw[cStt], 10) : (sumRows.length + 1),
            student_vnedu: vnRaw, student_name: nameRaw, class_code: detCls,
            cccd: cCccd >= 0 ? String(rw[cCccd] || '').replace(/\D/g, '') : '', dob: cDob >= 0 ? String(rw[cDob] || '').trim() : '',
            subjects_json: subsObj, academic_rank: cAcad >= 0 ? String(rw[cAcad] || '').trim() : '',
            conduct_rank: cCond >= 0 ? String(rw[cCond] || '').trim() : '', summer_conduct_rank: cSumCond >= 0 ? String(rw[cSumCond] || '').trim() : '',
            absences_excused: cAbsP >= 0 ? (parseInt(rw[cAbsP], 10) || 0) : 0, absences_unexcused: cAbsK >= 0 ? (parseInt(rw[cAbsK], 10) || 0) : 0,
            absences_total: cAbsT >= 0 ? (parseInt(rw[cAbsT], 10) || 0) : 0, award_title: cAward >= 0 ? String(rw[cAward] || '').trim() : '',
            note: cNote >= 0 ? String(rw[cNote] || '').trim() : ''
          });
        }
        return { mode: 'summary', rows: sumRows, detectedClass: detCls, detectedSubject: 'Tổng hợp đa môn', detectedSemester: detSem || 'HKI' };
      }
    }

    let hdrRow = -1, cStt = -1, cVn = -1, cHoDem = -1, cTen = -1, cFull = -1, cFullSplitNext = false, cCls = -1, cDob = -1;
    let txCols = [], cGk = -1, cCk = -1, cAvg = -1, cNote = -1;
    for (let r = 0; r < Math.min(14, clean.length); r++) {
      const r1 = clean[r], r2 = (r + 1 < clean.length) ? clean[r + 1] : [];
      let st = -1, vn = -1, hd = -1, tn = -1, fl = -1, cl = -1, db = -1, gk = -1, ck = -1, av = -1, nt = -1;
      const txs = [];
      for (let c = 0; c < Math.max(r1.length, r2.length); c++) {
        const a = normVi(r1[c] || ''), b = normVi(r2[c] || ''), comb = (a + ' ' + b).trim();
        if (!comb) continue;
        if (/^stt$/.test(a) && st < 0) st = c;
        else if (/(ma hs|ma hoc sinh|vnedu|ma so)/.test(comb) && vn < 0) vn = c;
        else if (/(ho va ten|ho ten)/.test(comb) && fl < 0) fl = c;
        else if (/(ho dem|ho lot|^ho$)/.test(a) && hd < 0) hd = c;
        else if (/^ten$/.test(a) && tn < 0) tn = c;
        else if (/ngay sinh/.test(comb) && db < 0) db = c;
        else if (/^(lop|chi doan)$/.test(a) && cl < 0) cl = c;
        else if (/(ddgtx|thuong xuyen|^tx\s*\d*$)/.test(a) || /(ddgtx|thuong xuyen|^tx\s*\d*$)/.test(b)) txs.push(c);
        else if (/(ddggk|giua ki|giua ky|^gk\d*$)/.test(comb) && gk < 0) gk = c;
        else if (/(ddgck|cuoi ki|cuoi ky|^ck\d*$)/.test(comb) && ck < 0) ck = c;
        else if (/(dtbmhk|dtbmcn|dtb mhk|dtb mcn|diem tb|trung binh|^dtb$|^tbm$)/.test(comb) && av < 0) av = c;
        else if (/(nhan xet|ghi chu)/.test(comb) && nt < 0) nt = c;
      }
      if ((fl >= 0 || (hd >= 0 && tn >= 0) || vn >= 0) && (txs.length > 0 || gk >= 0 || ck >= 0 || av >= 0)) {
        const r2IsSub = r2.some((x) => /^(?:[1-6]|tx\d+|gk\d*|ck\d*)$/i.test(normVi(x))) && !r2.some((x) => /\d{8,10}/.test(String(x || '')));
        hdrRow = r2IsSub ? (r + 1) : r;
        const nextHdrEmpty = fl >= 0 && !(r1[fl + 1] || '').trim() && !(r2[fl + 1] || '').trim() && (db < 0 || fl + 1 < db);
        cStt = st; cVn = vn; cHoDem = hd; cTen = tn; cFull = fl; cFullSplitNext = nextHdrEmpty; cCls = cl; cDob = db;
        txCols = [...new Set(txs)].sort((x, y) => x - y); cGk = gk; cCk = ck; cAvg = av; cNote = nt;
        break;
      }
    }
    if (hdrRow < 0) return { mode: 'detail', rows: [], detectedClass: detCls, detectedSubject: detSub, detectedSemester: detSem };

    const out = [];
    for (let r = hdrRow + 1; r < clean.length; r++) {
      const rw = clean[r], vnRaw = cVn >= 0 ? String(rw[cVn] || '').replace(/\D/g, '') : '';
      let nameRaw = '';
      if (cFull >= 0) {
        const part1 = (rw[cFull] || '').trim(), part2 = cFullSplitNext ? (rw[cFull + 1] || '').trim() : '';
        nameRaw = (part1 && part2) ? `${part1} ${part2}` : (part1 || part2);
      } else if (cHoDem >= 0 || cTen >= 0) nameRaw = `${rw[cHoDem] || ''} ${rw[cTen] || ''}`.replace(/\s+/g, ' ').trim();
      const firstCellNorm = normVi(rw[0] || '');
      if (/(so hoc sinh|so luong|ti le|tong cong|trung binh|giao vien)/.test(firstCellNorm)) break;
      if (!nameRaw && vnRaw.length < 6) continue;
      if (/^(t[ổo]ng|trung\s*b[ìi]nh|s[ĩi]\s*s[ốo]|gi[áa]o\s*vi[êe]n|t[ốo]t|kh[áa]|đ[ạa]t|ch[ưưa]\s*đ[ạa]t)$/i.test(nameRaw)) continue;
      const cls = (cCls >= 0 && rw[cCls]) ? rw[cCls].toUpperCase().replace(/\s+/g, '') : detCls;
      const ord = (cStt >= 0 && /^\d+$/.test(rw[cStt] || '')) ? parseInt(rw[cStt], 10) : (out.length + 1);
      const txNums = [], txTexts = [];
      txCols.forEach((col) => { const p = parseScoreCell(rw[col]); if (p.num !== null) txNums.push(p.num); else if (p.text) txTexts.push(p.text); });
      const gk = cGk >= 0 ? parseScoreCell(rw[cGk]) : { num: null, text: '' };
      const ck = cCk >= 0 ? parseScoreCell(rw[cCk]) : { num: null, text: '' };
      const av = cAvg >= 0 ? parseScoreCell(rw[cAvg]) : { num: null, text: '' };
      const isComment = (txNums.length === 0 && gk.num === null && ck.num === null && av.num === null) && (txTexts.length > 0 || !!gk.text || !!ck.text || !!av.text);
      const finalAvg = isComment ? null : (av.num !== null ? av.num : computeTt22Avg(txNums, gk.num, ck.num));
      const finalAvgTxt = isComment ? (av.text || ck.text || gk.text || txTexts[txTexts.length - 1] || 'Đ') : '';
      out.push({
        order_index: ord, student_vnedu: vnRaw, student_name: nameRaw, class_code: cls, subject_name: detSub,
        dob: cDob >= 0 ? String(rw[cDob] || '').trim() : '', grade_mode: isComment ? 'comment' : 'score',
        tx_scores: isComment ? txTexts : txNums, gk_score: gk.num, gk_text: gk.text, ck_score: ck.num, ck_text: ck.text,
        avg_score: finalAvg, avg_text: finalAvgTxt, tt22_level: classifyTt22(finalAvg, isComment ? 'comment' : 'score', finalAvgTxt),
        note: cNote >= 0 ? (rw[cNote] || '') : ''
      });
    }
    return { mode: 'detail', rows: out, detectedClass: detCls, detectedSubject: detSub, detectedSemester: detSem };
  }

  async function parseVneduFile(file) {
    const name = (file.name || '').toLowerCase();
    if (/\.(jpg|jpeg|png|webp|bmp)$/i.test(name) || (file.type && file.type.startsWith('image/'))) {
      return { rows: [], rawText: '', isImage: true, sourceType: 'ai_vision' };
    }
    let allRows = [], detCls = '', detSub = '', detSem = '', rawText = '', sourceType = 'vnedu_excel', fileMode = 'detail';

    if (/\.xlsx?$|\.csv$/i.test(name)) {
      if (typeof window.XLSX === 'undefined') throw new Error('Thư viện đọc Excel đang tải, thử lại sau 2 giây.');
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const parts = [];
      wb.SheetNames.forEach((sn) => {
        const ws = wb.Sheets[sn]; if (!ws) return;
        const rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
        const merges = Array.isArray(ws['!merges']) ? ws['!merges'] : [];
        merges.forEach((m) => {
          const val = (rows[m.s.r] && rows[m.s.r][m.s.c] != null) ? rows[m.s.r][m.s.c] : '';
          if (!String(val).trim()) return;
          for (let r = m.s.r; r <= m.e.r; r++) {
            if (!rows[r]) rows[r] = [];
            for (let c = m.s.c; c <= m.e.c; c++) {
              if (!String(rows[r][c] || '').trim()) rows[r][c] = val;
            }
          }
        });
        parts.push(rows.slice(0, 80).map((r) => (r || []).filter(Boolean).join(' | ')).filter(Boolean).join('\n'));
        const res = parseVneduMatrixRows(rows, sn);
        if (res.mode === 'summary') fileMode = 'summary';
        if (res.detectedClass && !detCls) detCls = res.detectedClass;
        if (res.detectedSubject && !detSub) detSub = res.detectedSubject;
        if (res.detectedSemester && !detSem) detSem = res.detectedSemester;
        allRows.push(...res.rows);
      });
      rawText = parts.join('\n');
    } else if (/\.docx$/i.test(name)) {
      sourceType = 'vnedu_docx';
      const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
      const docEntry = zip.file('word/document.xml');
      if (!docEntry) throw new Error('Tệp Word (.docx) không hợp lệ.');
      const xmlDoc = new DOMParser().parseFromString(await docEntry.async('string'), 'application/xml');
      const rows = [];
      Array.from(xmlDoc.getElementsByTagNameNS('*', 'tr')).forEach((tr) => {
        const rw = [];
        Array.from(tr.childNodes || []).filter((n) => (n.localName || '').toLowerCase() === 'tc').forEach((tc) => {
          let span = 1;
          const tcPr = Array.from(tc.childNodes || []).find((n) => (n.localName || '').toLowerCase() === 'tcpr');
          if (tcPr) {
            const gs = Array.from(tcPr.childNodes || []).find((n) => (n.localName || '').toLowerCase() === 'gridspan');
            if (gs) span = Math.max(1, parseInt(gs.getAttribute('w:val') || gs.getAttribute('val') || '1', 10));
          }
          const txt = (tc.textContent || '').replace(/\s+/g, ' ').trim();
          for (let s = 0; s < span; s++) rw.push(txt);
        });
        if (rw.some(Boolean)) rows.push(rw);
      });
      rawText = rows.map((r) => r.filter(Boolean).join(' | ')).join('\n');
      const res = parseVneduMatrixRows(rows, file.name);
      allRows = res.rows; detCls = res.detectedClass; detSub = res.detectedSubject; detSem = res.detectedSemester;
    } else if (/\.pdf$/i.test(name)) {
      sourceType = 'vnedu_pdf';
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
          let b = buckets.find((k) => Math.abs(k.y - y) <= 4.5);
          if (!b) { b = { y, items: [] }; buckets.push(b); }
          b.items.push({ x, xEnd: x + w, text: str });
        }
        buckets.sort((a, b) => b.y - a.y);
        for (const b of buckets) {
          b.items.sort((a, c) => a.x - c.x);
          const merged = [];
          for (const it of b.items) {
            const prev = merged[merged.length - 1];
            if (prev && (it.x - prev.xEnd) <= 8) { prev.text += ' ' + it.text; prev.xEnd = Math.max(prev.xEnd, it.xEnd); }
            else merged.push({ x: it.x, xEnd: it.xEnd, text: it.text });
          }
          if (merged.length) rows.push(merged.map((m) => m.text));
        }
      }
      rawText = rows.map((r) => r.join(' | ')).join('\n');
      const res = parseVneduMatrixRows(rows, file.name);
      allRows = res.rows; detCls = res.detectedClass; detSub = res.detectedSubject; detSem = res.detectedSemester;
    } else {
      throw new Error('Hỗ trợ Excel (.xls/.xlsx/.csv), Word (.docx), PDF (.pdf) và Ảnh chụp bảng điểm.');
    }

    return { mode: fileMode, rows: allRows, detectedClass: detCls, detectedSubject: detSub, detectedSemester: detSem, rawText, isImage: false, sourceType };
  }

  async function parseVneduWithAI(file, rawTextHint = '') {
    if (navigator.onLine === false) throw new Error('Cần có mạng Internet để AI đọc ảnh bảng điểm.');
    const cfg = await NP.rpc('rpc_essay_get_ai_config', { p_token: NP.state.session.token }, 10000);
    if (!cfg || !cfg.gateway_url) throw new Error('Chưa kết nối Cổng Google Apps Script (V7.3).');

    const name = (file.name || '').toLowerCase();
    const images = [];
    if (/\.(jpg|jpeg|png|webp|bmp)$/i.test(name) || (file.type && file.type.startsWith('image/'))) {
      const p = await prepareFileForDriveUpload(file);
      images.push(p.base64Data);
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
        action: 'parse_vnedu_grades',
        secret: cfg.gateway_secret,
        geminiApiKey: cfg.effective_gemini_key || '',
        model: 'gemini-3.5-flash-lite',
        rawText: rawTextHint || '',
        images
      })
    });
    const j = await resp.json().catch(() => null);
    if (!j || !j.ok) throw new Error(j?.error || 'AI không đọc được bảng điểm vnEdu (hãy cập nhật Apps Script V7.3).');
    return {
      rows: (j.rows || []).map((r, i) => {
        const isCmt = r.grade_mode === 'comment';
        const avg = isCmt ? null : (r.avg_score != null ? Number(r.avg_score) : computeTt22Avg(r.tx_scores, r.gk_score, r.ck_score));
        return Object.assign({}, r, {
          order_index: r.order_index || (i + 1),
          avg_score: avg,
          tt22_level: classifyTt22(avg, isCmt ? 'comment' : 'score', r.avg_text)
        });
      }),
      detectedClass: j.class_code || '',
      detectedSubject: j.subject_name || '',
      detectedSemester: j.semester || ''
    };
  }

  function downloadSampleVneduExcel() {
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
    const wb = window.XLSX.utils.book_new();
    const rows = [
      ['SỔ ĐIỂM TỔNG HỢP vnEdu — Môn: Vật lí — Lớp: 12B1 — Học kì I (2026 - 2027)'],
      ['STT', 'Mã HS', 'Họ và tên', 'ĐĐGtx', '', '', '', 'ĐĐGgk', 'ĐĐGck', 'ĐTBmhk'],
      ['', '', '', '1', '2', '3', '4', '', '', ''],
      [1, '2404487713', 'Lê Nguyên Tấn Dũng', 8.5, 9.0, 8.0, '', 8.5, 8.75, 8.6],
      [2, '2407869099', 'Lê Thị Ngọc Huyền', 7.5, 8.0, 7.0, '', 7.25, 8.0, 7.6],
      [3, '2404490451', 'Nguyễn Văn An', 5.5, 6.0, 5.0, '', 5.5, 6.0, 5.7]
    ];
    const ws = window.XLSX.utils.aoa_to_sheet(rows);
    ws['!merges'] = [{ s: { r: 1, c: 3 }, e: { r: 1, c: 6 } }];
    window.XLSX.utils.book_append_sheet(wb, ws, '12B1');
    window.XLSX.writeFile(wb, 'Mau_BangDiem_vnEdu_TT22_CVAA.xlsx');
    NP.toast('Đã tải file Excel mẫu Bảng điểm vnEdu chuẩn Thông tư 22!', 'success');
  }

  // ===================================================================
  // 5. BA ĐỒ THỊ SVG PHÂN TÍCH ĐIỂM SỐ CHUẨN THÔNG TƯ 22 (LỚP & CÁ NHÂN)
  // ===================================================================
  function buildTt22DistributionHtml(rows) {
    const tot = rows.filter((r) => r.tt22_level === 'Tốt').length;
    const kha = rows.filter((r) => r.tt22_level === 'Khá').length;
    const dat = rows.filter((r) => r.tt22_level === 'Đạt').length;
    const cd  = rows.filter((r) => r.tt22_level === 'Chưa đạt').length;
    const n = Math.max(1, tot + kha + dat + cd);
    const pct = (c) => Math.round((c / n) * 1000) / 10;
    const segs = [
      { label: 'Tốt (≥ 8,0)', cnt: tot, p: pct(tot), color: '#10B981' },
      { label: 'Khá (6,5–7,9)', cnt: kha, p: pct(kha), color: '#07A4B5' },
      { label: 'Đạt (5,0–6,4)', cnt: dat, p: pct(dat), color: '#F59E0B' },
      { label: 'Chưa đạt (< 5,0)', cnt: cd, p: pct(cd), color: '#EF4444' }
    ];
    return `
      <div class="v73-tt22-bar">
        ${segs.filter((s) => s.cnt > 0).map((s) => `<div style="width:${s.p}%; background:${s.color};" title="${s.label}: ${s.cnt} HS (${s.p}%)"></div>`).join('')}
      </div>
      <div class="v73-tt22-legend">
        ${segs.map((s) => `
          <div class="v73-tt22-item">
            <span class="v73-tt22-dot" style="background:${s.color};"></span>
            <div><strong>${s.cnt} HS (${fmtVn(s.p)}%)</strong><span>${s.label}</span></div>
          </div>`).join('')}
      </div>`;
  }

  function computeColumnAverages(rows) {
    const scoreRows = rows.filter((r) => r.grade_mode !== 'comment');
    const cols = [];
    for (let i = 0; i < 4; i++) {
      const vals = scoreRows.map((r) => (Array.isArray(r.tx_scores) ? parseFloat(r.tx_scores[i]) : NaN)).filter((x) => !isNaN(x));
      if (vals.length) cols.push({ key: `tx${i}`, label: `TX${i + 1}`, avg: r2(vals.reduce((a, b) => a + b, 0) / vals.length), cnt: vals.length });
    }
    const gks = scoreRows.map((r) => Number(r.gk_score)).filter((x) => r.gk_score !== null && !isNaN(x));
    if (gks.length) cols.push({ key: 'gk', label: 'Giữa kì', avg: r2(gks.reduce((a, b) => a + b, 0) / gks.length), cnt: gks.length });
    const cks = scoreRows.map((r) => Number(r.ck_score)).filter((x) => r.ck_score !== null && !isNaN(x));
    if (cks.length) cols.push({ key: 'ck', label: 'Cuối kì', avg: r2(cks.reduce((a, b) => a + b, 0) / cks.length), cnt: cks.length });
    const avs = scoreRows.map((r) => Number(r.avg_score)).filter((x) => r.avg_score !== null && !isNaN(x));
    if (avs.length) cols.push({ key: 'avg', label: 'ĐTB môn', avg: r2(avs.reduce((a, b) => a + b, 0) / avs.length), cnt: avs.length });
    return cols;
  }

  function buildClassTrendSvg(colAvgs) {
    if (!colAvgs.length) return `<div style="text-align:center; padding:16px; font-size:12.5px; color:var(--text-muted);">Chưa đủ cột điểm số để vẽ đồ thị tiến bộ lớp.</div>`;
    const W = 540, H = 195, pL = 34, pR = 20, pT = 24, pB = 34;
    const plotW = W - pL - pR, plotH = H - pT - pB, baseY = pT + plotH;
    const n = colAvgs.length;
    const xAt = (i) => n === 1 ? (pL + plotW / 2) : (pL + (i / (n - 1)) * plotW);
    const yAt = (v) => baseY - (Math.max(0, Math.min(10, v)) / 10) * plotH;

    let grid = '';
    [0, 5, 6.5, 8, 10].forEach((v) => {
      const y = yAt(v).toFixed(1);
      grid += `<line x1="${pL}" y1="${y}" x2="${W - pR}" y2="${y}" stroke="${v === 5 ? '#CBD5E1' : '#E2E8F0'}" stroke-dasharray="4,3" stroke-width="1"/>` +
        `<text x="${pL - 6}" y="${(Number(y) + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" font-weight="700" fill="#64748B">${fmtVn(v)}</text>`;
    });

    const pts = colAvgs.map((c, i) => ({ x: xAt(i), y: yAt(c.avg), c }));
    const polyStr = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const area = pts.length >= 2 ? `<polygon fill="rgba(7,164,181,0.13)" points="${pts[0].x.toFixed(1)},${baseY.toFixed(1)} ${polyStr} ${pts[pts.length - 1].x.toFixed(1)},${baseY.toFixed(1)}"/>` : '';
    const line = pts.length >= 2 ? `<polyline fill="none" stroke="#07A4B5" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="${polyStr}"/>` : '';
    const dots = pts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="#FFFFFF" stroke="#07A4B5" stroke-width="3"/>` +
      `<text x="${p.x.toFixed(1)}" y="${Math.max(13, p.y - 9).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="900" fill="#0F4C5C">${fmtVn(p.c.avg)}</text>` +
      `<text x="${p.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="10" font-weight="700" fill="#475569">${NP.esc(p.c.label)}</text>`).join('');

    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">${grid}${area}${line}${dots}</svg>`;
  }

  function buildClassCompareBarSvg(classStats) {
    const list = (classStats || []).filter((c) => c.mean_avg !== null && !isNaN(Number(c.mean_avg)));
    if (list.length < 2) return '';
    const W = 540, H = 180, pL = 34, pR = 16, pT = 22, pB = 34;
    const plotW = W - pL - pR, plotH = H - pT - pB, baseY = pT + plotH;
    const step = plotW / list.length, barW = Math.min(40, step * 0.56);
    const bars = list.map((c, i) => {
      const v = Math.max(0, Math.min(10, Number(c.mean_avg)));
      const cx = pL + step * i + step / 2, h = (v / 10) * plotH, y = baseY - h;
      const col = v >= 8 ? '#10B981' : (v >= 6.5 ? '#07A4B5' : (v >= 5 ? '#F59E0B' : '#EF4444'));
      return `<rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${col}"/>` +
        `<text x="${cx.toFixed(1)}" y="${Math.max(13, y - 5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="900" fill="#0F4C5C">${fmtVn(v)}</text>` +
        `<text x="${cx.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="10" font-weight="800" fill="#475569">${NP.esc(c.class_code)}</text>`;
    }).join('');
    return `<div class="card" style="margin-bottom:12px;">
      <div class="card-header"><strong>So sánh Điểm TB giữa các lớp cùng môn (${list.length} lớp)</strong></div>
      <div class="card-body" style="padding:10px 12px;"><svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">${bars}</svg></div>
    </div>`;
  }

  function openStudentVneduTrajectoryModal(stu, colAvgs) {
    const stuPts = [];
    const clsPts = [];
    colAvgs.forEach((ca) => {
      let val = null;
      if (ca.key.startsWith('tx')) {
        const idx = parseInt(ca.key.slice(2), 10);
        const raw = Array.isArray(stu.tx_scores) ? stu.tx_scores[idx] : null;
        if (raw !== null && raw !== undefined && raw !== '' && !isNaN(Number(raw))) val = Number(raw);
      } else if (ca.key === 'gk' && stu.gk_score !== null) val = Number(stu.gk_score);
      else if (ca.key === 'ck' && stu.ck_score !== null) val = Number(stu.ck_score);
      else if (ca.key === 'avg' && stu.avg_score !== null) val = Number(stu.avg_score);
      if (val !== null) {
        stuPts.push({ label: ca.label, val });
        clsPts.push({ label: ca.label, val: ca.avg });
      }
    });

    const W = 520, H = 195, pL = 34, pR = 20, pT = 24, pB = 34;
    const plotW = W - pL - pR, plotH = H - pT - pB, baseY = pT + plotH;
    const n = stuPts.length;
    const xAt = (i) => n <= 1 ? (pL + plotW / 2) : (pL + (i / (n - 1)) * plotW);
    const yAt = (v) => baseY - (Math.max(0, Math.min(10, v)) / 10) * plotH;

    let svg = `<div style="text-align:center; padding:18px; color:var(--text-muted);">Học sinh chưa có đủ điểm số để vẽ biểu đồ.</div>`;
    if (n > 0) {
      let grid = '';
      [0, 5, 6.5, 8, 10].forEach((v) => {
        const y = yAt(v).toFixed(1);
        grid += `<line x1="${pL}" y1="${y}" x2="${W - pR}" y2="${y}" stroke="#E2E8F0" stroke-dasharray="4,3"/><text x="${pL - 6}" y="${(Number(y) + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#64748B">${fmtVn(v)}</text>`;
      });
      const sCoords = stuPts.map((p, i) => ({ x: xAt(i), y: yAt(p.val), p }));
      const cCoords = clsPts.map((p, i) => ({ x: xAt(i), y: yAt(p.val), p }));
      const sLine = n >= 2 ? `<polyline fill="none" stroke="#07A4B5" stroke-width="3" stroke-linecap="round" points="${sCoords.map((c)=>`${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')}"/>` : '';
      const cLine = n >= 2 ? `<polyline fill="none" stroke="#94A3B8" stroke-width="2" stroke-dasharray="5,4" points="${cCoords.map((c)=>`${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')}"/>` : '';
      const dots = sCoords.map((c) => `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="5" fill="#FFF" stroke="#07A4B5" stroke-width="3"/><text x="${c.x.toFixed(1)}" y="${Math.max(13, c.y - 9).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="900" fill="#0F4C5C">${fmtVn(c.p.val)}</text><text x="${c.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="10" font-weight="700" fill="#475569">${NP.esc(c.p.label)}</text>`).join('');
      svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">${grid}${cLine}${sLine}${dots}</svg>
        <div style="display:flex; justify-content:center; gap:14px; font-size:11.5px; color:var(--text-sub); margin-top:4px;">
          <span><b style="color:#07A4B5;">━━</b> Điểm của em</span><span><b style="color:#94A3B8;">╌╌</b> Trung bình lớp</span>
        </div>`;
    }

    const delta = (stu.ck_score !== null && stu.gk_score !== null) ? r2(Number(stu.ck_score) - Number(stu.gk_score)) : null;
    const trendTxt = delta === null ? 'Chưa đủ 2 kì để so sánh' : (delta >= 0.5 ? `▲ Tiến bộ +${fmtVn(delta)}đ so với Giữa kì!` : (delta <= -0.5 ? `▼ Sụt giảm ${fmtVn(delta)}đ so với Giữa kì — cần hỗ trợ thêm` : '● Phong độ ổn định'));

    NP.openModal({
      title: `Biểu đồ Tiến bộ Cá nhân · ${stu.student_name} (${stu.class_code})`,
      icon: 'chart',
      size: 'lg',
      bodyHtml: `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
          <div>
            <strong>Môn ${NP.esc(stu.subject_name)}</strong> · ${NP.esc(stu.semester)} (${NP.esc(stu.school_year)})
            <div style="font-size:12px; color:var(--text-sub); margin-top:2px;">${trendTxt}</div>
          </div>
          <span class="badge ${stu.tt22_level === 'Tốt' ? 'badge-success' : (stu.tt22_level === 'Khá' ? 'badge-teal' : (stu.tt22_level === 'Đạt' ? 'badge-warm' : 'badge-danger'))}" style="font-size:13px;">
            ${stu.grade_mode === 'comment' ? NP.esc(stu.avg_text || stu.tt22_level) : `${fmtVn(stu.avg_score)}đ · ${NP.esc(stu.tt22_level)}`}
          </span>
        </div>
        ${svg}`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });
  }

  // ===================================================================
  // 6. TRANG QUẢN TRỊ & GIÁO VIÊN: BẢNG ĐIỂM vnEdu (INLINE DROPZONE + 3 ĐỒ THỊ TT22)
  // ===================================================================
  async function renderTeacherVneduGrades(container) {
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tải Sổ điểm Tổng hợp vnEdu &amp; Phân tích Thông tư 22...</p></div></div>`;
    let data = null;
    try {
      data = await NP.rpc('rpc_teacher_get_vnedu_grades', {
        p_token: NP.state.session.token,
        p_school_year: NP.Ecosystem?.state?.settings?.school_year || '2026 - 2027',
        p_semester: HV.vgSemester || 'HKI',
        p_subject_name: HV.vgSubject || null,
        p_class_code: HV.vgClass || null
      }, 14000);
    } catch (err) {
      const ce = NP.classifyError ? NP.classifyError(err, 'Chưa kích hoạt SQL V7.3 Bảng điểm vnEdu') : { kind: 'other', title: 'Chưa tải được Bảng điểm vnEdu', detail: err.message };
      container.innerHTML = `<div class="card"><div class="empty-state" style="padding:26px;"><h3>${NP.esc(ce.title)}</h3><p style="max-width:440px; margin:6px auto 12px;">${NP.esc(ce.detail)}</p><button type="button" class="btn btn-soft btn-sm" id="btn-vg-retry">Thử lại</button></div></div>`;
      const b = document.getElementById('btn-vg-retry'); if (b) b.onclick = () => renderTeacherVneduGrades(container);
      return;
    }

    const rows = data.rows || [];
    const classes = data.classes || [];
    const subjects = data.subjects || [];
    const classStats = data.class_stats || [];
    const colAvgs = computeColumnAverages(rows);
    const myPrimarySubj = NP.Ecosystem?.getMyPrimarySubject ? NP.Ecosystem.getMyPrimarySubject() : (NP.state?.session?.user?.subject_specialty || 'Vật lí');

    const q = normVi(HV.vgSearch);
    const filtered = rows.filter((r) => {
      if (HV.vgLevelFilter !== 'all' && r.tt22_level !== HV.vgLevelFilter) return false;
      if (q && !normVi(`${r.student_name} ${r.student_vnedu} ${r.class_code}`).includes(q)) return false;
      return true;
    });

    const scoredRows = rows.filter((r) => r.avg_score !== null && !isNaN(Number(r.avg_score)));
    const meanClass = scoredRows.length ? r2(scoredRows.reduce((a, b) => a + Number(b.avg_score), 0) / scoredRows.length) : null;
    const passCnt = rows.filter((r) => r.tt22_level && r.tt22_level !== 'Chưa đạt').length;
    const passPct = rows.length ? Math.round((passCnt / rows.length) * 1000) / 10 : 0;

    container.innerHTML = `
      <div class="page-header" style="margin-bottom:10px;">
        <div>
          <h1 class="page-title">Bảng điểm Tổng hợp vnEdu &amp; Phân tích Thông tư 22</h1>
          <p class="page-sub">Kéo thả trực tiếp bảng điểm vnEdu (Excel, Word, PDF, Ảnh) ngay bên dưới — tự xếp loại <strong>Tốt / Khá / Đạt / Chưa đạt</strong> &amp; vẽ đồ thị tiến bộ.</p>
        </div>
        <div class="toolbar-right" style="gap:6px;">
          <button type="button" class="btn btn-soft btn-sm" id="btn-vg-sample">${NP.icon('download', 'ico-sm')} Excel mẫu vnEdu</button>
          <button type="button" class="btn btn-outline btn-sm" id="btn-vg-ref">${NP.icon('refresh', 'ico-sm')}</button>
        </div>
      </div>

      <!-- FORM INLINE UPLOAD BẢNG ĐIỂM vnEdu NGAY TRONG TRANG (KHÔNG MỞ POPUP!) -->
      <div class="card" style="margin-bottom:12px;">
        <div class="card-body" style="padding:11px 12px;">
          <div class="form-grid-3" style="margin-bottom:8px;">
            <div class="form-group" style="margin:0;"><label class="form-label">Môn học mặc định</label><input id="vg-up-sub" class="form-control" style="height:34px; font-size:12.5px;" value="${NP.esc(HV.vgSubject || myPrimarySubj)}" /></div>
            <div class="form-group" style="margin:0;"><label class="form-label">Lớp mặc định (tự nhận từ file)</label><input id="vg-up-cls" class="form-control code-mono" style="height:34px; font-size:12.5px;" value="${NP.esc(HV.vgClass || '')}" placeholder="VD: 12B1" /></div>
            <div class="form-group" style="margin:0;"><label class="form-label">Học kì</label>
              <select id="vg-up-sem" class="form-control" style="height:34px; font-size:12.5px;">
                <option value="HKI" ${HV.vgSemester === 'HKI' ? 'selected' : ''}>Học kì I (HKI)</option>
                <option value="HKII" ${HV.vgSemester === 'HKII' ? 'selected' : ''}>Học kì II (HKII)</option>
                <option value="CA_NAM" ${HV.vgSemester === 'CA_NAM' ? 'selected' : ''}>Cả năm học</option>
              </select>
            </div>
          </div>
          <div class="v65-dz v71-dz-compact" id="vg-inline-dz" tabindex="0" role="button">
            <input id="vg-inline-inp" type="file" accept=".xlsx,.xls,.csv,.docx,.pdf,image/*" style="display:none;" />
            <div class="v65-dz-title">${NP.icon('upload', 'ico-sm')} Kéo thả Bảng điểm vnEdu (.xls, .xlsx, .docx, .pdf, Ảnh chụp) vào đây</div>
            <div class="v65-dz-sub">Tự bung tiêu đề gộp <strong>ĐĐGtx (1–4) · ĐĐGgk · ĐĐGck · ĐTBmhk</strong> · Tự khớp 1.045 HS &amp; Dán nhanh ảnh <strong>Ctrl+V</strong></div>
            <div class="v65-dz-file" id="vg-inline-file" style="display:none;"></div>
          </div>
          <div id="vg-inline-pv" style="margin-top:8px;"></div>
        </div>
      </div>

      <!-- Bộ lọc xem dữ liệu đã nạp -->
      <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center; margin-bottom:10px;">
        <select id="vg-flt-sem" class="form-control" style="width:auto; min-width:110px; height:32px; font-size:12.2px; font-weight:800;">
          <option value="HKI" ${HV.vgSemester === 'HKI' ? 'selected' : ''}>Học kì I</option>
          <option value="HKII" ${HV.vgSemester === 'HKII' ? 'selected' : ''}>Học kì II</option>
          <option value="CA_NAM" ${HV.vgSemester === 'CA_NAM' ? 'selected' : ''}>Cả năm</option>
          <option value="ALL" ${HV.vgSemester === 'ALL' ? 'selected' : ''}>Tất cả kì</option>
        </select>
        <select id="vg-flt-sub" class="form-control" style="width:auto; min-width:125px; height:32px; font-size:12.2px;">
          <option value="">Tất cả môn (${subjects.length})</option>
          ${subjects.map((s) => `<option value="${NP.esc(s)}" ${HV.vgSubject === s ? 'selected' : ''}>${NP.esc(s)}</option>`).join('')}
        </select>
        <select id="vg-flt-cls" class="form-control" style="width:auto; min-width:110px; height:32px; font-size:12.2px;">
          <option value="">Tất cả lớp (${classes.length})</option>
          ${classes.map((c) => `<option value="${NP.esc(c)}" ${HV.vgClass === c ? 'selected' : ''}>Lớp ${NP.esc(c)}</option>`).join('')}
        </select>
        <select id="vg-flt-lvl" class="form-control" style="width:auto; min-width:120px; height:32px; font-size:12.2px;">
          <option value="all" ${HV.vgLevelFilter === 'all' ? 'selected' : ''}>Mọi xếp loại</option>
          <option value="Tốt" ${HV.vgLevelFilter === 'Tốt' ? 'selected' : ''}>Mức Tốt</option>
          <option value="Khá" ${HV.vgLevelFilter === 'Khá' ? 'selected' : ''}>Mức Khá</option>
          <option value="Đạt" ${HV.vgLevelFilter === 'Đạt' ? 'selected' : ''}>Mức Đạt</option>
          <option value="Chưa đạt" ${HV.vgLevelFilter === 'Chưa đạt' ? 'selected' : ''}>Chưa đạt</option>
        </select>
        <input id="vg-search" class="form-control" style="flex:1; min-width:150px; height:32px; font-size:12.2px;" placeholder="Tìm tên học sinh..." value="${NP.esc(HV.vgSearch)}" />
      </div>

      ${rows.length ? `
        <div class="v66-kpi-row" style="margin-bottom:12px;">
          <div class="v66-kpi-card">
            <div class="v66-kpi-top"><span class="v66-kpi-ico teal">${NP.icon('users', 'ico-sm')}</span><strong class="v66-kpi-num">${rows.length}</strong></div>
            <div class="v66-kpi-lbl">Học sinh đã có điểm</div>
          </div>
          <div class="v66-kpi-card">
            <div class="v66-kpi-top"><span class="v66-kpi-ico success">${NP.icon('chart', 'ico-sm')}</span><strong class="v66-kpi-num">${meanClass !== null ? fmtVn(meanClass) : 'Đ/CĐ'}</strong></div>
            <div class="v66-kpi-lbl">Điểm TB chung</div>
          </div>
          <div class="v66-kpi-card">
            <div class="v66-kpi-top"><span class="v66-kpi-ico warm">${NP.icon('check', 'ico-sm')}</span><strong class="v66-kpi-num">${fmtVn(passPct)}%</strong></div>
            <div class="v66-kpi-lbl">Tỷ lệ Đạt trở lên</div>
          </div>
        </div>

        <!-- Đồ thị 1 & Đồ thị 2 -->
        <div class="card" style="margin-bottom:12px;">
          <div class="card-header"><strong>Phân bố Xếp loại Học tập theo Thông tư 22</strong></div>
          <div class="card-body" style="padding:12px;">${buildTt22DistributionHtml(rows)}</div>
        </div>

        <div class="card" style="margin-bottom:12px;">
          <div class="card-header"><strong>Đồ thị Tiến bộ Tập thể Lớp qua từng cột điểm (TX → GK → CK → ĐTB)</strong></div>
          <div class="card-body" style="padding:10px 12px;">${buildClassTrendSvg(colAvgs)}</div>
        </div>

        ${buildClassCompareBarSvg(classStats)}
      ` : ''}

      <!-- Bảng điểm chi tiết từng học sinh (chạm tên HS mở Đồ thị Tiến bộ Cá nhân!) -->
      <div class="card">
        <div class="card-header">
          <strong>Bảng điểm chi tiết (${filtered.length} học sinh)</strong>
          <span style="font-size:11.5px; color:var(--text-sub);">Chạm vào tên học sinh để xem Đồ thị Tiến bộ Cá nhân</span>
        </div>
        <div class="card-body" style="padding:8px;">
          ${!filtered.length ? `<div class="empty-state" style="padding:26px;"><p style="font-size:13px; color:var(--text-muted);">Chưa có bảng điểm vnEdu nào trong mục này. Kéo thả file Excel/Word/PDF/Ảnh bảng điểm vào khung phía trên để nạp ngay!</p></div>` : `
            <div class="table-wrap"><table class="data-table">
              <thead><tr><th>Lớp</th><th>Họ và tên</th><th>ĐĐGtx</th><th style="text-align:center;">GK</th><th style="text-align:center;">CK</th><th style="text-align:center;">ĐTB</th><th style="text-align:center;">Xếp loại TT22</th><th style="text-align:center;">Xu hướng</th></tr></thead>
              <tbody>
                ${filtered.map((r, idx) => {
                  const txStr = Array.isArray(r.tx_scores) ? r.tx_scores.map((x) => (typeof x === 'number' ? fmtVn(x) : x)).join(' · ') : '';
                  const delta = (r.ck_score !== null && r.gk_score !== null) ? r2(Number(r.ck_score) - Number(r.gk_score)) : null;
                  const trend = delta === null ? '—' : (delta >= 0.5 ? `<span class="badge badge-success" style="font-size:10px;">▲ +${fmtVn(delta)}</span>` : (delta <= -0.5 ? `<span class="badge badge-danger" style="font-size:10px;">▼ ${fmtVn(delta)}</span>` : `<span class="badge badge-gray" style="font-size:10px;">● Ổn</span>`));
                  const lvlCls = r.tt22_level === 'Tốt' ? 'badge-success' : (r.tt22_level === 'Khá' ? 'badge-teal' : (r.tt22_level === 'Đạt' ? 'badge-warm' : 'badge-danger'));
                  return `<tr data-vg-stu="${idx}" style="cursor:pointer;">
                    <td class="code-mono"><strong>${NP.esc(r.class_code)}</strong></td>
                    <td><strong style="color:var(--primary-hover);">${NP.esc(r.student_name)}</strong><div style="font-size:10.5px; color:var(--text-muted);">${NP.esc(r.subject_name)}</div></td>
                    <td style="font-size:12px;">${NP.esc(txStr || '—')}</td>
                    <td style="text-align:center; font-weight:700;">${r.grade_mode === 'comment' ? NP.esc(r.gk_text || '—') : fmtVn(r.gk_score)}</td>
                    <td style="text-align:center; font-weight:700;">${r.grade_mode === 'comment' ? NP.esc(r.ck_text || '—') : fmtVn(r.ck_score)}</td>
                    <td style="text-align:center; font-weight:900; color:var(--primary-hover);">${r.grade_mode === 'comment' ? NP.esc(r.avg_text || '—') : fmtVn(r.avg_score)}</td>
                    <td style="text-align:center;"><span class="badge ${lvlCls}">${NP.esc(r.tt22_level || '—')}</span></td>
                    <td style="text-align:center;">${trend}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table></div>`}
        </div>
      </div>`;

    document.getElementById('btn-vg-sample').onclick = downloadSampleVneduExcel;
    document.getElementById('btn-vg-ref').onclick = () => renderTeacherVneduGrades(container);
    document.getElementById('vg-flt-sem').onchange = (e) => { HV.vgSemester = e.target.value; renderTeacherVneduGrades(container); };
    document.getElementById('vg-flt-sub').onchange = (e) => { HV.vgSubject = e.target.value; renderTeacherVneduGrades(container); };
    document.getElementById('vg-flt-cls').onchange = (e) => { HV.vgClass = e.target.value; renderTeacherVneduGrades(container); };
    document.getElementById('vg-flt-lvl').onchange = (e) => { HV.vgLevelFilter = e.target.value; renderTeacherVneduGrades(container); };
    const sInp = document.getElementById('vg-search');
    sInp.oninput = () => { HV.vgSearch = sInp.value; renderTeacherVneduGrades(container); };

    container.querySelectorAll('[data-vg-stu]').forEach((tr) => {
      tr.onclick = () => {
        const stu = filtered[Number(tr.dataset.vgStu)];
        if (stu) openStudentVneduTrajectoryModal(stu, colAvgs);
      };
    });

    // Bind Inline Dropzone Bảng điểm vnEdu!
    (() => {
      const dz = document.getElementById('vg-inline-dz'), inp = document.getElementById('vg-inline-inp');
      const dzF = document.getElementById('vg-inline-file'), pv = document.getElementById('vg-inline-pv');
      if (!dz || !inp) return;
      let staged = [], stagedMode = 'detail', lastFile = null, lastRaw = '', srcType = 'vnedu_excel', srcLbl = 'Offline <0,4s';

      const runAi = async () => {
        if (!lastFile) return;
        pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>AI (Gemini 3.5 Flash-Lite) đang đọc Bảng điểm vnEdu từ <strong>${NP.esc(lastFile.name)}</strong>...</div></div>`;
        try {
          const r = await parseVneduWithAI(lastFile, lastRaw);
          staged = r.rows || [];
          if (r.detectedClass) document.getElementById('vg-up-cls').value = r.detectedClass;
          if (r.detectedSubject) document.getElementById('vg-up-sub').value = r.detectedSubject;
          if (r.detectedSemester) document.getElementById('vg-up-sem').value = r.detectedSemester;
          srcType = 'ai_vision'; srcLbl = 'AI Vision V7.3';
          renderPv();
        } catch (err) { pv.innerHTML = `<div class="info-banner danger"><strong>Lỗi đọc AI:</strong> ${NP.esc(err.message)}</div>`; }
      };

      const renderPv = () => {
        if (!staged.length) {
          pv.innerHTML = `<div class="info-banner warm" style="align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
            <div>Chưa tách được cột điểm vnEdu bằng bộ đọc Offline (tệp có thể là ảnh chụp hoặc PDF scan).</div>
            <button type="button" class="btn btn-primary btn-sm" id="btn-vgi-ai">Đọc Bảng điểm bằng AI</button>
          </div>`;
          document.getElementById('btn-vgi-ai').onclick = runAi;
          return;
        }
        pv.innerHTML = `
          <div class="info-banner success" style="margin-bottom:8px; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;">
            <div>✓ Đã đọc <strong>${staged.length} học sinh</strong> (tự tính ĐTB &amp; Xếp loại Thông tư 22) • ${NP.esc(srcLbl)}</div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-vgi-ai-re">↻ Đọc AI</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-vgi-save">${NP.icon('check', 'ico-sm')} Lưu Bảng điểm vnEdu</button>
            </div>
          </div>
          <div class="table-wrap" style="max-height:175px; overflow-y:auto; border:1px solid var(--border); border-radius:10px;">
            ${stagedMode === 'summary'
              ? `<table class="data-table"><thead><tr><th>STT</th><th>Họ tên</th><th>CCCD (12 số)</th><th>Số môn</th><th>KQ Học tập</th><th>KQ Rèn luyện</th><th>Danh hiệu</th></tr></thead><tbody>
                  ${staged.slice(0, 45).map((r) => `<tr><td>${r.order_index}</td><td><strong>${NP.esc(r.student_name)}</strong></td><td class="code-mono" style="font-size:11.5px;">${NP.esc(r.cccd || '—')}</td><td>${Object.keys(r.subjects_json || {}).length} môn</td><td><span class="badge badge-teal">${NP.esc(r.academic_rank || '—')}</span></td><td><span class="badge badge-success">${NP.esc(r.conduct_rank || '—')}</span></td><td>${NP.esc(r.award_title || '—')}</td></tr>`).join('')}
                </tbody></table>`
              : `<table class="data-table"><thead><tr><th>STT</th><th>Họ tên</th><th>ĐĐGtx</th><th>GK</th><th>CK</th><th>ĐTB</th><th>Thông tư 22</th></tr></thead><tbody>
                  ${staged.slice(0, 45).map((r) => `<tr><td>${r.order_index}</td><td><strong>${NP.esc(r.student_name)}</strong></td><td>${NP.esc((r.tx_scores || []).join(', '))}</td><td>${r.grade_mode === 'comment' ? NP.esc(r.gk_text) : fmtVn(r.gk_score)}</td><td>${r.grade_mode === 'comment' ? NP.esc(r.ck_text) : fmtVn(r.ck_score)}</td><td><strong>${r.grade_mode === 'comment' ? NP.esc(r.avg_text) : fmtVn(r.avg_score)}</strong></td><td><span class="badge badge-teal">${NP.esc(r.tt22_level)}</span></td></tr>`).join('')}
                </tbody></table>`}
          </div>`;
        document.getElementById('btn-vgi-ai-re').onclick = runAi;
        document.getElementById('btn-vgi-save').onclick = async () => {
          const sub = document.getElementById('vg-up-sub').value.trim() || myPrimarySubj;
          const cls = document.getElementById('vg-up-cls').value.trim().toUpperCase();
          const sem = document.getElementById('vg-up-sem').value || 'HKI';
          if (!cls && !staged.some((x) => x.class_code)) return NP.toast('Vui lòng nhập Tên lớp (VD: 12B1) vào ô Lớp mặc định.', 'warn');
          const btn = document.getElementById('btn-vgi-save');
          btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang lưu...`;
          try {
            const res = (stagedMode === 'summary')
              ? await NP.rpc('rpc_teacher_save_vnedu_term_summaries', {
                  p_token: NP.state.session.token, p_school_year: NP.Ecosystem?.state?.settings?.school_year || '2026 - 2027',
                  p_semester: sem, p_class_code: cls, p_rows: staged
                }, 26000)
              : await NP.rpc('rpc_teacher_save_vnedu_grades', {
                  p_token: NP.state.session.token, p_school_year: NP.Ecosystem?.state?.settings?.school_year || '2026 - 2027',
                  p_semester: sem, p_subject_name: sub, p_class_code: cls, p_source_type: srcType, p_rows: staged
                }, 24000);
            HV.vgSemester = sem; HV.vgSubject = sub; if (cls) HV.vgClass = cls;
            NP.toast(res.message || 'Đã lưu bảng điểm vnEdu!', 'success'); NP.CalendarTimeline?.logAudit?.('grades', 'teacher', (stagedMode === 'summary' ? 'Nạp Bảng Tổng kết 12 môn vnEdu' : 'Nạp Sổ điểm chi tiết vnEdu') + ' (' + sem + ' · ' + (cls || 'Nhiều lớp') + ')', res.message || ('Đã lưu ' + staged.length + ' hồ sơ điểm.'), { mode: stagedMode, semester: sem, class_code: cls, subject: sub, count: staged.length });
            renderTeacherVneduGrades(container);
          } catch (err) { NP.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Lưu Bảng điểm vnEdu'; }
        };
      };

      const handle = async (f) => {
        if (!f) return;
        lastFile = f; lastRaw = ''; staged = [];
        dz.classList.add('has-file'); dzF.style.display = 'inline-flex';
        dzF.innerHTML = `<span class="badge badge-teal">vnEdu</span><strong>${NP.esc(f.name)}</strong><span class="v65-dz-chg">Đổi tệp</span>`;
        pv.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>Đang bóc tách Bảng điểm vnEdu từ <strong>${NP.esc(f.name)}</strong>...</div></div>`;
        try {
          const res = await parseVneduFile(f);
          lastRaw = res.rawText || ''; srcType = res.sourceType || 'vnedu_excel';
          if (res.detectedClass) document.getElementById('vg-up-cls').value = res.detectedClass;
          if (res.detectedSubject) document.getElementById('vg-up-sub').value = res.detectedSubject;
          if (res.detectedSemester) document.getElementById('vg-up-sem').value = res.detectedSemester;
          if (res.isImage) return runAi();
          staged = res.rows || []; stagedMode = res.mode || 'detail'; srcLbl = stagedMode === 'summary' ? 'Bảng Tổng kết 12 môn + CCCD (<0,4s)' : 'Sổ điểm chi tiết vnEdu (<0,4s)';
          renderPv();
        } catch (err) { pv.innerHTML = `<div class="info-banner danger">${NP.esc(err.message)}</div>`; }
      };

      dz.onclick = () => inp.click();
      inp.onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handle(f); };
      ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); }));
      ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); }));
      dz.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) handle(f); });
    })();
  }

  // ===================================================================
  // 7. PHÍA HỌC SINH: HIỂN THỊ BẢNG ĐIỂM CHÍNH THỨC vnEdu TRONG TỪNG MÔN
  // ===================================================================
  async function preloadStudentVneduGrades() {
    if (NP.state?.session?.role !== 'student') return [];
    try {
      const r = await NP.rpc('rpc_student_get_vnedu_grades', { p_token: NP.state.session.token }, 10000);
      if (r && r.ok) HV.stuVneduGrades = r.grades || [];
      return HV.stuVneduGrades || [];
    } catch (e) { return []; }
  }

  function buildStudentVneduSubjectCardHtml(subjectName) {
    const all = Array.isArray(HV.stuVneduGrades) ? HV.stuVneduGrades : [];
    const ns = normVi(subjectName);
    const matches = all.filter((g) => normVi(g.subject_name) === ns);
    if (!matches.length) return '';
    return `
      <div class="card" style="margin-bottom:10px; border:1.5px solid rgba(7,164,181,0.35);">
        <div class="card-header">
          <strong>Bảng điểm chính thức vnEdu (Thông tư 22)</strong>
          <span class="badge badge-teal">${matches.length} học kì</span>
        </div>
        <div class="card-body" style="padding:8px;">
          <div class="table-wrap"><table class="data-table">
            <thead><tr><th>Học kì</th><th>ĐĐGtx</th><th style="text-align:center;">GK</th><th style="text-align:center;">CK</th><th style="text-align:center;">ĐTB</th><th style="text-align:center;">Xếp loại</th></tr></thead>
            <tbody>
              ${matches.map((g) => {
                const tx = Array.isArray(g.tx_scores) ? g.tx_scores.map((x) => (typeof x === 'number' ? fmtVn(x) : x)).join(' · ') : '—';
                const lvlCls = g.tt22_level === 'Tốt' ? 'badge-success' : (g.tt22_level === 'Khá' ? 'badge-teal' : (g.tt22_level === 'Đạt' ? 'badge-warm' : 'badge-danger'));
                return `<tr>
                  <td><strong>${NP.esc(g.semester)}</strong></td>
                  <td style="font-size:12px;">${NP.esc(tx || '—')}</td>
                  <td style="text-align:center; font-weight:700;">${g.grade_mode === 'comment' ? NP.esc(g.gk_text || '—') : fmtVn(g.gk_score)}</td>
                  <td style="text-align:center; font-weight:700;">${g.grade_mode === 'comment' ? NP.esc(g.ck_text || '—') : fmtVn(g.ck_score)}</td>
                  <td style="text-align:center; font-weight:900; color:var(--primary-hover);">${g.grade_mode === 'comment' ? NP.esc(g.avg_text || '—') : fmtVn(g.avg_score)}${g.class_avg_score ? `<div style="font-size:10px; color:var(--text-muted);">TB lớp: ${fmtVn(g.class_avg_score)}</div>` : ''}</td>
                  <td style="text-align:center;"><span class="badge ${lvlCls}">${NP.esc(g.tt22_level || '—')}</span></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table></div>
        </div>
      </div>`;
  }

  NP.HomeworkVnedu = {
    version: 'V8.0',
    state: HV,
    renderStudentHomeworkTab,
    renderTeacherHomeworkConsole,
    renderTeacherVneduGrades,
    preloadStudentVneduGrades,
    buildStudentVneduSubjectCardHtml,
    openHomeworkFileViewer,
    clearCache: () => { HV.stuVneduGrades = null; }
  };
})();
