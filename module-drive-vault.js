// =====================================================================
// NGỌC PHÚ PHYSICS — V5.5 Pro: module-drive-vault.js
// 1. Kho Lưu trữ Vĩnh viễn Google Drive Cá nhân (Private 100% + Vé ký số 5 phút)
// 2. Đẩy ảnh bài làm OMR hàng loạt lên Drive & tự gắn mã drive_file_id + dọn Supabase
// 3. Tải ảnh Private an toàn cho Đúng Học sinh / GV / GVCN (fetch + JSONP dự phòng)
// 4. Góc nhìn Giáo viên Chủ nhiệm (GVCN) Đa môn + Cảnh báo sớm tụt >= 2 môn
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const IMG_RAM_CACHE = new Map(); // resultId -> { dataUrl, ts }
  const DV_STATE = {
    cfg: null,
    hrClassCode: '',
    hrSubject: 'all',
    hrFilter: 'all', // 'all' | 'multi_risk'
    hrSearch: '',
    hrData: null,
    hrContainer: null
  };

  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function fmtVn(n) { return String(r2(n)).replace('.', ','); }
  function norm10(sc, mx) { return r2((Number(sc) / Math.max(1, Number(mx) || 10)) * 10); }
  function fmtShortDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  function safeFilePart(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, (m) => (m === 'đ' ? 'd' : 'D')).replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '').slice(0, 42) || 'HS';
  }

  // Tạo mã Google Apps Script đã điền sẵn đúng Khóa bí mật của giáo viên (1 chạm Copy!)
  function generateAppsScriptCode(secret) {
    const sec = String(secret || 'THAY_KHOA_BI_MAT_CUA_BAN').replace(/'/g, '');
    return `// NGỌC PHÚ PHYSICS V5.5 Pro — Kho Google Drive Private (Vé ký số 5 phút)
var VAULT_SECRET = '${sec}';
var ROOT_FOLDER_NAME = 'NGOCPHU_BaiLam';

function _toHex(b){var o=[];for(var i=0;i<b.length;i++){var v=(b[i]<0?b[i]+256:b[i]).toString(16);o.push(v.length===1?'0'+v:v);}return o.join('');}
function _safeEq(a,b){if(!a||!b||a.length!==b.length)return false;var d=0;for(var i=0;i<a.length;i++)d|=(a.charCodeAt(i)^b.charCodeAt(i));return d===0;}
function _jsonOut(obj,cb){
  var j=JSON.stringify(obj);
  if(cb&&/^[a-zA-Z0-9_.$]+$/.test(cb))return ContentService.createTextOutput(cb+'('+j+');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(j).setMimeType(ContentService.MimeType.JSON);
}
function _sub(p,n){var c=String(n||'Chung').replace(/[\\\\/:*?"<>|]+/g,'_').trim().slice(0,60)||'Chung';var it=p.getFoldersByName(c);return it.hasNext()?it.next():p.createFolder(c);}
function _dir(arr){var cur=_sub(DriveApp.getRootFolder(),ROOT_FOLDER_NAME);if(Array.isArray(arr))for(var i=0;i<arr.length;i++)if(arr[i])cur=_sub(cur,arr[i]);return cur;}

function doGet(e){
  var p=(e&&e.parameter)||{}, cb=p.callback||'';
  try{
    if(p.action==='ping'){
      if(!_safeEq(String(p.secret||''),VAULT_SECRET))return _jsonOut({ok:false,error:'Khóa bí mật không khớp.'},cb);
      var r=_sub(DriveApp.getRootFolder(),ROOT_FOLDER_NAME);
      return _jsonOut({ok:true,version:'V5.5',folder:r.getName()},cb);
    }
    if(p.action==='view'){
      var fid=String(p.fid||'').trim(), exp=Number(p.exp||0), sig=String(p.sig||'').trim().toLowerCase();
      if(!fid||!exp||!sig)return _jsonOut({ok:false,error:'Thiếu vé xem ảnh.'},cb);
      if(Math.floor(Date.now()/1000)>exp+15)return _jsonOut({ok:false,error:'Vé xem ảnh đã hết hạn (5 phút).'},cb);
      var expSig=_toHex(Utilities.computeHmacSha256Signature(fid+'|'+String(exp),VAULT_SECRET));
      if(!_safeEq(sig,expSig))return _jsonOut({ok:false,error:'Chữ ký vé không hợp lệ.'},cb);
      var f=DriveApp.getFileById(fid), bl=f.getBlob();
      return _jsonOut({ok:true,fileName:f.getName(),dataUrl:'data:'+(bl.getContentType()||'image/jpeg')+';base64,'+Utilities.base64Encode(bl.getBytes())},cb);
    }
    return _jsonOut({ok:true,service:'NGOC PHU PHYSICS Drive Vault V5.5'},cb);
  }catch(err){return _jsonOut({ok:false,error:String(err&&err.message?err.message:err)},cb);}
}

function doPost(e){
  try{
    var d=JSON.parse((e&&e.postData&&e.postData.contents)||'{}');
    if(d.action==='upload_omr'){
      if(!_safeEq(String(d.secret||''),VAULT_SECRET))return _jsonOut({ok:false,error:'Khóa bí mật không khớp.'});
      var raw=String(d.base64Jpeg||'').replace(/^data:image\\/[a-zA-Z0-9+.-]+;base64,/,'');
      if(!raw)return _jsonOut({ok:false,error:'Thiếu dữ liệu ảnh.'});
      var dir=_dir(d.folderPath||['2026-2027','Chung']);
      var fn=String(d.fileName||('Phieu_'+Date.now()+'.jpg')).replace(/[\\\\/:*?"<>|]+/g,'_');
      var old=dir.getFilesByName(fn); while(old.hasNext()){try{old.next().setTrashed(true);}catch(ex){}}
      var cr=dir.createFile(Utilities.newBlob(Utilities.base64Decode(raw),'image/jpeg',fn));
      try{cr.setSharing(DriveApp.Access.PRIVATE,DriveApp.Permission.NONE);}catch(ex){}
      return _jsonOut({ok:true,fileId:cr.getId(),fileName:cr.getName()});
    }
    if(d.headers||d.rows){
      var ss=SpreadsheetApp.getActiveSpreadsheet(); if(!ss)return _jsonOut({ok:false,error:'Chưa gắn Google Sheets.'});
      var shN=String(d.sheetTitle||'BangDiem').slice(0,31), sh=ss.getSheetByName(shN)||ss.insertSheet(shN);
      sh.clear(); if(d.headers)sh.appendRow(d.headers);
      if(d.rows&&d.rows.length)sh.getRange(2,1,d.rows.length,d.rows[0].length).setValues(d.rows);
      return _jsonOut({ok:true});
    }
    return _jsonOut({ok:false,error:'Hành động không hợp lệ.'});
  }catch(err){return _jsonOut({ok:false,error:String(err&&err.message?err.message:err)});}
}`;
  }

  // Tải JSON qua fetch GET kèm JSONP dự phòng (chống lỗi CORS 100% trên mọi trình duyệt iOS/Safari/Chrome)
  function jsonpRequest(url, timeoutMs = 14000) {
    return new Promise((resolve, reject) => {
      const cbName = '__npDvCb_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      const sep = url.includes('?') ? '&' : '?';
      const sc = document.createElement('script');
      let done = false;
      const cleanup = () => {
        if (sc.parentNode) sc.parentNode.removeChild(sc);
        try { delete window[cbName]; } catch (e) { window[cbName] = undefined; }
      };
      const timer = setTimeout(() => {
        if (done) return; done = true; cleanup();
        reject(new Error('Quá thời gian phản hồi từ Google Drive.'));
      }, timeoutMs);
      window[cbName] = (data) => {
        if (done) return; done = true; clearTimeout(timer); cleanup();
        resolve(data);
      };
      sc.onerror = () => {
        if (done) return; done = true; clearTimeout(timer); cleanup();
        reject(new Error('Không kết nối được tới cổng Google Apps Script.'));
      };
      sc.src = `${url}${sep}callback=${encodeURIComponent(cbName)}`;
      document.head.appendChild(sc);
    });
  }

  async function fetchGasJson(url) {
    try {
      const resp = await fetch(url, { method: 'GET', mode: 'cors', redirect: 'follow' });
      if (resp.ok) {
        const data = await resp.json();
        if (data && typeof data === 'object') return data;
      }
    } catch (e) {}
    return await jsonpRequest(url, 15000);
  }

  async function getConfig(force = false) {
    if (DV_STATE.cfg && !force) return DV_STATE.cfg;
    const res = await NP.rpc('rpc_teacher_get_drive_vault', { p_token: NP.state.session.token }, 10000);
    DV_STATE.cfg = res;
    if (NP.state?.session?.user) {
      NP.state.session.user.homeroom_class_code = res.homeroom_class_code || '';
      NP.state.session.user.drive_vault_url = res.drive_vault_url || '';
    }
    return res;
  }

  async function saveConfig({ vaultUrl, vaultSecret, homeroomClass, regenSecret = false }) {
    const res = await NP.rpc('rpc_teacher_save_drive_vault', {
      p_token: NP.state.session.token,
      p_vault_url: vaultUrl !== undefined ? vaultUrl : null,
      p_vault_secret: vaultSecret !== undefined ? vaultSecret : null,
      p_homeroom_class: homeroomClass !== undefined ? homeroomClass : null,
      p_regen_secret: !!regenSecret
    }, 10000);
    DV_STATE.cfg = Object.assign({}, DV_STATE.cfg || {}, res);
    if (NP.state?.session?.user) {
      NP.state.session.user.homeroom_class_code = res.homeroom_class_code || '';
      NP.state.session.user.drive_vault_url = res.drive_vault_url || '';
      if (NP.setSession) NP.setSession(NP.state.session);
    }
    return res;
  }

  async function saveSchoolConfig({ enabled = true, vaultUrl, vaultSecret, label, useMyVault = false, regenSecret = false }) {
    const res = await NP.rpc('rpc_admin_save_school_drive_vault', {
      p_token: NP.state.session.token,
      p_enabled: !!enabled,
      p_vault_url: vaultUrl !== undefined ? vaultUrl : null,
      p_vault_secret: vaultSecret !== undefined ? vaultSecret : null,
      p_label: label !== undefined ? label : null,
      p_use_my_vault: !!useMyVault,
      p_regen_secret: !!regenSecret
    }, 10000);
    DV_STATE.cfg = Object.assign({}, DV_STATE.cfg || {}, res);
    return res;
  }

  async function getUploadTarget() {
    return await NP.rpc('rpc_teacher_get_upload_target', {
      p_token: NP.state.session.token
    }, 10000);
  }

  async function pingVault(vaultUrl, vaultSecret) {
    const url = String(vaultUrl || '').trim();
    const sec = String(vaultSecret || '').trim();
    if (!url || !url.includes('script.google.com')) throw new Error('Link Web App phải bắt đầu bằng https://script.google.com/macros/s/...');
    const sep = url.includes('?') ? '&' : '?';
    const data = await fetchGasJson(`${url}${sep}action=ping&secret=${encodeURIComponent(sec)}`);
    if (!data || !data.ok) throw new Error(data?.error || 'Không xác thực được Google Drive Vault.');
    return data;
  }

  // Xin Vé ký số 5 phút từ Supabase -> Tải ảnh bài làm PRIVATE từ Google Drive (Kho Chung hoặc Cá nhân)
  async function loadProtectedImage(resultId) {
    if (!resultId || !NP.state?.session?.token) return { ok: false, error: 'Thiếu mã bài làm.' };
    const cached = IMG_RAM_CACHE.get(String(resultId));
    if (cached && (Date.now() - cached.ts) < 15 * 60 * 1000) {
      return { ok: true, dataUrl: cached.dataUrl, fromCache: true };
    }
    try {
      const tk = await NP.rpc('rpc_issue_drive_image_ticket', {
        p_token: NP.state.session.token,
        p_result_id: resultId
      }, 10000);
      if (!tk || !tk.proxy_url) return { ok: false, error: 'Không nhận được vé xem ảnh.' };
      const res = await fetchGasJson(tk.proxy_url);
      if (!res || !res.ok || !res.dataUrl) {
        return { ok: false, error: res?.error || 'Không đọc được ảnh từ Google Drive.' };
      }
      IMG_RAM_CACHE.set(String(resultId), { dataUrl: res.dataUrl, ts: Date.now() });
      return { ok: true, dataUrl: res.dataUrl, fileName: res.fileName || '' };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  }

  // Hộp thoại Lưu vĩnh viễn toàn bộ ảnh kỳ chấm OMR sang Google Drive (Tự dùng Kho Chung Trường nếu GV chưa cài riêng!)
  async function openArchiveSessionModal(session, results, onDone) {
    if (!session || !Array.isArray(results) || !results.length) {
      return NP.toast('Chưa có bài chấm nào để lưu sang Google Drive.', 'warn');
    }
    let target = null;
    try { target = await getUploadTarget(); } catch (e) {
      // Dự phòng nếu chưa chạy SQL V5.5.1 thì dùng cấu hình V5.5 cũ
      try {
        const oldCfg = await getConfig(true);
        if (oldCfg && oldCfg.drive_vault_url) {
          target = {
            ok: true, mode: 'personal', label: 'Google Drive cá nhân',
            teacher_name: NP.state?.session?.user?.full_name || 'GiaoVien',
            vault_url: oldCfg.drive_vault_url, vault_secret: oldCfg.drive_vault_secret
          };
        } else {
          target = { ok: true, mode: 'none', is_admin: !!oldCfg?.is_admin };
        }
      } catch (e2) {
        return NP.toast(e.message || 'Chưa cài SQL V5.5.1 trên Supabase.', 'error');
      }
    }

    if (!target || target.mode === 'none' || !target.vault_url) {
      const isAdm = !!target?.is_admin || NP.state?.session?.user?.teacher_role === 'super_admin';
      NP.openModal({
        title: 'Chưa kết nối Kho Google Drive',
        icon: 'drive',
        size: 'md',
        bodyHtml: `
          <div class="info-banner warm" style="margin-bottom:10px;">
            ${NP.icon('drive', 'ico-sm')}
            <div>${isAdm
              ? 'Thầy (Admin) chỉ cần bật <strong>Kho Google Drive Chung toàn trường</strong> 1 lần duy nhất trong mục <strong>Hồ sơ &amp; Google Drive</strong> là toàn bộ giáo viên trong trường dùng ngay không cần cài đặt.'
              : 'Quản trị viên trường chưa bật <strong>Kho Google Drive Chung</strong>. Thầy/cô có thể báo Quản trị viên bật, hoặc tự dán Link Drive cá nhân trong mục <strong>Hồ sơ &amp; Google Drive</strong>.'}</div>
          </div>`,
        footerHtml: `
          <button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-dv-go-prof">${NP.icon('settings', 'ico-sm')} Mở cài đặt Google Drive</button>`
      });
      document.getElementById('btn-dv-go-prof').onclick = () => {
        NP.closeModal();
        NP.state.teacherTab = 'profile';
        NP.renderTeacherShell();
      };
      return;
    }

    const isSchoolMode = target.mode === 'school';
    const tNameClean = String(target.teacher_name || NP.state?.session?.user?.full_name || 'GiaoVien').trim();
    const alreadyArchived = results.filter((r) => !!r.drive_file_id).length;
    const pendingList = results.filter((r) => !r._offline && !r.drive_file_id);

    NP.openModal({
      title: `Lưu vĩnh viễn lên Google Drive — ${session.title}`,
      icon: 'drive',
      size: 'md',
      bodyHtml: `
        <div class="info-banner teal" style="margin-bottom:10px; font-size:12.5px;">
          ${NP.icon('shield', 'ico-sm')}
          <div>
            <strong>Đang dùng: ${NP.esc(target.label || (isSchoolMode ? 'Kho Drive Chung Toàn Trường' : 'Google Drive cá nhân'))}</strong> (Chế độ <strong>PRIVATE 100%</strong>).<br/>
            Thư mục tự tạo: <code>NGOCPHU_BaiLam / 2026-2027${isSchoolMode ? ` / ${NP.esc(tNameClean)}` : ''} / Lớp / ${NP.esc(session.title)}</code>.
          </div>
        </div>
        <div style="display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:8px; margin-bottom:12px;">
          <div style="padding:10px 12px; border-radius:10px; border:1px solid var(--border); background:var(--bg-main);">
            <div style="font-size:11.5px; color:var(--text-sub); font-weight:700;">Đã lưu trên Drive</div>
            <div style="font-size:20px; font-weight:900; color:#16A34A; margin-top:2px;">${alreadyArchived}/${results.length}</div>
          </div>
          <div style="padding:10px 12px; border-radius:10px; border:1px solid var(--border); background:var(--bg-main);">
            <div style="font-size:11.5px; color:var(--text-sub); font-weight:700;">Chưa sao lưu Drive</div>
            <div style="font-size:20px; font-weight:900; color:var(--primary-hover); margin-top:2px;">${pendingList.length} <span style="font-size:12px; font-weight:700; color:var(--text-sub);">phiếu</span></div>
          </div>
        </div>
        <label class="switch-row" style="margin-bottom:10px;">
          <span><strong>Tự dọn ảnh tạm trên Supabase</strong> ngay sau khi lưu Drive xong (giải phóng 100% dung lượng mây)</span>
          <input type="checkbox" id="dv-clear-sb" checked />
        </label>
        <div id="dv-arc-prog" style="display:none; margin-bottom:10px;"></div>
        <button type="button" class="btn btn-primary btn-block" id="btn-dv-start-arc" ${pendingList.length ? '' : 'disabled'}>
          ${NP.icon('drive', 'ico-sm')} ${pendingList.length ? `Đẩy ${pendingList.length} ảnh lên Google Drive Private ngay` : 'Tất cả bài chấm đã lưu trên Google Drive'}
        </button>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });

    const startBtn = document.getElementById('btn-dv-start-arc');
    if (startBtn) {
      startBtn.onclick = async () => {
        const clearSb = !!document.getElementById('dv-clear-sb')?.checked;
        const progEl = document.getElementById('dv-arc-prog');
        startBtn.disabled = true;
        progEl.style.display = 'block';
        let okCnt = 0, skipCnt = 0, errCnt = 0;

        for (let i = 0; i < pendingList.length; i++) {
          const r = pendingList[i];
          startBtn.innerHTML = `<span class="spinner-sm"></span> Đang lưu ${i + 1}/${pendingList.length}...`;
          progEl.innerHTML = `<div class="info-banner teal" style="font-size:12.5px;">Đang tải lên ${isSchoolMode ? 'Kho Drive Trường' : 'Drive cá nhân'}: <strong>${i + 1}/${pendingList.length}</strong> (Thành công: <strong>${okCnt}</strong>${errCnt ? ` • Lỗi: ${errCnt}` : ''})...</div>`;

          try {
            let dataUrl = '';
            if (NP.OMR?.ImageVault?.getBest) {
              const best = await NP.OMR.ImageVault.getBest(r.id, r.image_url || '', r.name_crop_url || '');
              dataUrl = best?.sheetDataUrl || '';
            }
            if (!dataUrl) { skipCnt++; continue; }

            const cls = r.class_code || 'Chung';
            const stt = String(r.order_index || (i + 1)).padStart(2, '0');
            const stuSlug = safeFilePart(r.student_full_name || r.student_name_manual || r.sbd_scanned || r.id.slice(0, 6));
            const fileName = `${stt}_${stuSlug}_${r.exam_code_scanned || '0000'}.jpg`;
            const folderPath = isSchoolMode
              ? ['2026-2027', tNameClean, cls, session.title || 'KyChamOMR']
              : ['2026-2027', cls, session.title || 'KyChamOMR'];

            const resp = await fetch(target.vault_url, {
              method: 'POST',
              mode: 'cors',
              redirect: 'follow',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                action: 'upload_omr',
                secret: target.vault_secret,
                folderPath,
                fileName,
                base64Jpeg: dataUrl
              })
            });
            const json = await resp.json();
            if (!json || !json.ok || !json.fileId) throw new Error(json?.error || 'Upload Drive thất bại.');

            await NP.rpc('rpc_omr_bind_drive_file', {
              p_token: NP.state.session.token,
              p_result_id: r.id,
              p_drive_file_id: json.fileId,
              p_clear_supabase_url: clearSb,
              p_vault_scope: target.mode
            }, 9000);

            r.drive_file_id = json.fileId;
            if (clearSb) {
              if (NP.OMR?.ImageVault?.removeCloudForResult) {
                await NP.OMR.ImageVault.removeCloudForResult(session.id, r.id).catch(() => {});
              }
              r.image_url = ''; r.name_crop_url = '';
            }
            okCnt++;
          } catch (e) {
            errCnt++;
          }
        }

        NP.closeModal();
        NP.toast(`Lưu Drive xong: ${okCnt} ảnh thành công${skipCnt ? `, ${skipCnt} thiếu ảnh gốc` : ''}${errCnt ? `, ${errCnt} lỗi mạng` : ''}!`, okCnt > 0 ? 'success' : 'warn');
        if (typeof onDone === 'function') onDone();
      };
    }
  }

  // ===================================================================
  // GÓC NHÌN GIÁO VIÊN CHỦ NHIỆM (GVCN) ĐA MÔN — PHỐI HỢP GIÁO DỤC
  // ===================================================================
  async function openHomeroomOmrModal(student, assessment, cell) {
    const keyObj = (assessment.answer_keys && cell.exam_code) ? assessment.answer_keys[cell.exam_code] : {};
    const digHtml = NP.Modules?.gradebook?.buildOmrDigitalTableHtml
      ? NP.Modules.gradebook.buildOmrDigitalTableHtml(cell.answers_json, keyObj, assessment.structure_config)
      : '';

    const hasDrive = !!cell.drive_file_id;
    const directImg = cell.image_url || '';

    NP.openModal({
      title: `${student.full_name} • ${assessment.subject} — ${assessment.title}`,
      icon: 'eye',
      size: 'xl',
      bodyHtml: `
        <div class="v54-detail-top">
          <div class="v54-dt-score">${fmtVn(cell.score)}<span>/${fmtVn(cell.max_score)}</span></div>
          <div class="v54-dt-meta">
            <div><strong>${NP.esc(student.full_name)}</strong> • STT ${student.order_index} • GVBM: <strong>${NP.esc(assessment.teacher_name)}</strong></div>
            <div style="margin-top:3px; display:flex; gap:6px; flex-wrap:wrap;">
              <span class="badge badge-teal">Môn ${NP.esc(assessment.subject)} • Mã đề ${NP.esc(cell.exam_code || '—')}</span>
              <span class="badge badge-gray">P1: ${fmtVn(cell.score_p1)}đ • P2: ${fmtVn(cell.score_p2)}đ • P3: ${fmtVn(cell.score_p3)}đ</span>
              ${hasDrive ? `<span class="badge badge-success">${NP.icon('drive', 'ico-sm')} Lưu Drive Private</span>` : ''}
            </div>
          </div>
        </div>
        <div class="v54-detail-split">
          <div class="v54-detail-img-col" id="v55-hr-img-slot">
            ${directImg ? `
              <img src="${directImg}" alt="Phiếu bài làm" style="width:100%; border-radius:11px; border:1px solid var(--border); display:block;" />
              <div style="margin-top:6px; font-size:11.8px; color:var(--text-sub);">Ảnh phiếu thực tế (Supabase 7 ngày).</div>
            ` : hasDrive ? `
              <div style="text-align:center; padding:26px; border:1px dashed var(--border-strong); border-radius:11px;">
                <div class="spinner-ring" style="margin:0 auto 10px;"></div>
                <div style="font-size:12.5px; color:var(--text-sub);">Đang xin Vé ký số 5 phút &amp; tải ảnh Private từ Google Drive của GVBM...</div>
              </div>
            ` : `
              <div class="info-banner teal" style="margin:0;">
                ${NP.icon('info', 'ico-sm')}
                <div>Ảnh phiếu tạm đã quá 7 ngày và GVBM chưa đẩy sang Google Drive. Toàn bộ dữ liệu số từng câu đúng/sai vẫn còn đủ bên cạnh.</div>
              </div>
            `}
          </div>
          <div class="v54-detail-dig-col">${digHtml}</div>
        </div>`,
      footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
    });

    if (!directImg && hasDrive && cell.result_id) {
      const slot = document.getElementById('v55-hr-img-slot');
      const res = await loadProtectedImage(cell.result_id);
      if (!slot) return;
      if (res.ok && res.dataUrl) {
        slot.innerHTML = `
          <img src="${res.dataUrl}" alt="Phiếu bài làm trên Drive" style="width:100%; border-radius:11px; border:1px solid var(--border); display:block;" />
          <div style="margin-top:6px; font-size:11.8px; color:#15803D; font-weight:700; display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
            <span>✓ Đã xác thực Vé ký số 5 phút — Ảnh lưu vĩnh viễn trên Drive Private</span>
            <a class="btn btn-outline btn-sm" href="${res.dataUrl}" download="Phieu_${NP.esc(student.vnedu_code || 'HS')}.jpg" style="padding:3px 9px; font-size:11.5px;">${NP.icon('download', 'ico-sm')} Tải ảnh</a>
          </div>`;
      } else {
        slot.innerHTML = `<div class="info-banner warm" style="margin:0;">${NP.icon('alert', 'ico-sm')}<div>Không tải được ảnh Drive: ${NP.esc(res.error || 'Kiểm tra kết nối Apps Script')}. Bảng số bên cạnh vẫn hiển thị đầy đủ.</div></div>`;
      }
    }
  }

  function exportHomeroomExcel(data, rowsComputed, subjects) {
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải...', 'warn');
    const sheetRows = rowsComputed.map((rw) => {
      const obj = { 'STT': rw.student.order_index, 'Mã vnEdu': rw.student.vnedu_code || '', 'Họ và tên': rw.student.full_name };
      subjects.forEach((sb) => {
        const sObj = rw.bySub.get(sb);
        obj[`TB ${sb} (/10)`] = sObj && sObj.avg10 !== null ? sObj.avg10 : '';
      });
      obj['ĐTB chung (/10)'] = rw.overallAvg10 !== null ? rw.overallAvg10 : '';
      obj['Môn cần chú ý'] = rw.weakSubjects.join(', ');
      return obj;
    });
    const wb = window.XLSX.utils.book_new();
    const ws = window.XLSX.utils.json_to_sheet(sheetRows);
    window.XLSX.utils.book_append_sheet(wb, ws, `GVCN_${data.class_code}`.slice(0, 31));
    window.XLSX.writeFile(wb, `TongHop_GVCN_${data.class_code}.xlsx`);
    NP.toast(`Đã xuất Excel tổng hợp đa môn lớp ${data.class_code}!`, 'success');
  }

  async function renderHomeroomView(container) {
    DV_STATE.hrContainer = container;
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 10px;"></div><p style="font-size:13px; color:var(--text-sub);">Đang tổng hợp dữ liệu đa môn cho Góc nhìn GVCN...</p></div></div>`;

    let cfg = null;
    try { cfg = await getConfig(false); } catch (e) {}

    const allClsPool = [];
    const seen = new Set();
    const pushCls = (code) => {
      const up = String(code || '').trim().toUpperCase();
      if (up && !seen.has(up)) { seen.add(up); allClsPool.push(up); }
    };
    if (cfg?.homeroom_class_code) pushCls(cfg.homeroom_class_code);
    (NP.state?.classes || []).forEach((c) => pushCls(c.code));
    if (cfg?.is_admin && NP.Roster?.getSummary) {
      (NP.Roster.getSummary().classes || []).forEach((c) => pushCls(c.class_code));
    }
    allClsPool.sort((a, b) => a.localeCompare(b, 'vi'));

    if (!DV_STATE.hrClassCode || !allClsPool.includes(DV_STATE.hrClassCode)) {
      DV_STATE.hrClassCode = (cfg?.homeroom_class_code && allClsPool.includes(cfg.homeroom_class_code))
        ? cfg.homeroom_class_code
        : (allClsPool[0] || '');
    }

    if (!DV_STATE.hrClassCode) {
      container.innerHTML = `<div class="card"><div class="empty-state">
        <div class="empty-ico">${NP.icon('users', 'ico-lg')}</div>
        <h3>Chưa chọn Lớp Chủ nhiệm</h3>
        <p style="max-width:460px; margin:6px auto 12px;">Thầy/cô hãy chọn <strong>Lớp Chủ nhiệm</strong> trong mục <strong>Hồ sơ &amp; Google Drive</strong> (hoặc đồng bộ lớp dạy) để xem toàn cảnh điểm số đa môn của học sinh lớp mình.</p>
        <button type="button" class="btn btn-primary btn-sm" id="btn-hr-go-prof">${NP.icon('settings', 'ico-sm')} Chọn Lớp Chủ nhiệm ngay</button>
      </div></div>`;
      const b = document.getElementById('btn-hr-go-prof');
      if (b) b.onclick = () => { NP.state.teacherTab = 'profile'; NP.renderTeacherShell(); };
      return;
    }

    try {
      DV_STATE.hrData = await NP.rpc('rpc_gvcn_get_homeroom_overview', {
        p_token: NP.state.session.token,
        p_class_code: DV_STATE.hrClassCode
      }, 15000);
      drawHomeroomDashboard(container, allClsPool);
    } catch (err) {
      container.innerHTML = `<div class="card"><div class="empty-state">
        <div class="empty-ico">${NP.icon('alert', 'ico-lg')}</div>
        <h3>Chưa tải được Góc nhìn GVCN</h3>
        <p style="max-width:460px; margin:6px auto 12px;">${NP.esc(err.message || 'Vui lòng chạy tệp V55_SQL_DriveVault_GVCN.sql trên Supabase để kích hoạt Góc nhìn GVCN.')}</p>
        <button type="button" class="btn btn-soft btn-sm" id="btn-hr-retry">${NP.icon('refresh', 'ico-sm')} Thử lại</button>
      </div></div>`;
      const br = document.getElementById('btn-hr-retry');
      if (br) br.onclick = () => renderHomeroomView(container);
    }
  }

  function drawHomeroomDashboard(container, allClsPool) {
    const data = DV_STATE.hrData;
    if (!data || !container) return;
    const allAssess = data.assessments || [];
    const subjects = [...new Set(allAssess.map((a) => a.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
    if (DV_STATE.hrSubject !== 'all' && !subjects.includes(DV_STATE.hrSubject)) DV_STATE.hrSubject = 'all';

    const visAssess = DV_STATE.hrSubject === 'all' ? allAssess : allAssess.filter((a) => a.subject === DV_STATE.hrSubject);

    const allRows = (data.students || []).map((st) => {
      const vn = st.vnedu_code || '';
      const bySub = new Map();
      const allN10 = [];
      allAssess.forEach((a) => {
        const c = a.cells?.[vn];
        if (!c || c.score === null || c.score === undefined) return;
        const v10 = norm10(c.score, c.max_score);
        allN10.push(v10);
        if (!bySub.has(a.subject)) bySub.set(a.subject, { vals: [], avg10: null, lastDelta: 0 });
        bySub.get(a.subject).vals.push(v10);
      });
      const weakSubjects = [];
      bySub.forEach((obj, sb) => {
        obj.avg10 = r2(obj.vals.reduce((x, y) => x + y, 0) / obj.vals.length);
        obj.lastDelta = obj.vals.length >= 2 ? r2(obj.vals[obj.vals.length - 1] - obj.vals[obj.vals.length - 2]) : 0;
        if (obj.avg10 < 5.0 || obj.lastDelta <= -1.5) weakSubjects.push(sb);
      });
      const overallAvg10 = allN10.length ? r2(allN10.reduce((x, y) => x + y, 0) / allN10.length) : null;
      const multiRisk = weakSubjects.length >= 2 || (overallAvg10 !== null && overallAvg10 < 5.0);
      return { student: st, vn, bySub, weakSubjects, overallAvg10, multiRisk };
    });

    const multiRiskCnt = allRows.filter((r) => r.multiRisk).length;
    const q = NP.removeAccents((DV_STATE.hrSearch || '').trim());
    let rows = allRows;
    if (DV_STATE.hrFilter === 'multi_risk') rows = rows.filter((r) => r.multiRisk);
    if (q) rows = rows.filter((r) => NP.removeAccents(`${r.student.full_name} ${r.student.vnedu_code} ${r.student.exam_sbd}`).includes(q));

    container.innerHTML = `
      <div class="v54-gb-wrap">
        <div class="v54-gb-bar">
          <div class="v54-gb-bar-left">
            <select id="hr-cls-sel" class="form-control" style="width:auto; min-width:128px; font-weight:800;">
              ${allClsPool.map((c) => `<option value="${NP.esc(c)}" ${c === DV_STATE.hrClassCode ? 'selected' : ''}>Lớp ${NP.esc(c)}</option>`).join('')}
            </select>
            <select id="hr-sub-sel" class="form-control" style="width:auto; min-width:130px;">
              <option value="all" ${DV_STATE.hrSubject === 'all' ? 'selected' : ''}>Tất cả môn (${subjects.length})</option>
              ${subjects.map((sb) => `<option value="${NP.esc(sb)}" ${DV_STATE.hrSubject === sb ? 'selected' : ''}>Môn ${NP.esc(sb)}</option>`).join('')}
            </select>
            <select id="hr-flt-sel" class="form-control" style="width:auto; min-width:140px;">
              <option value="all" ${DV_STATE.hrFilter === 'all' ? 'selected' : ''}>Cả lớp (${allRows.length} HS)</option>
              <option value="multi_risk" ${DV_STATE.hrFilter === 'multi_risk' ? 'selected' : ''}>Cần phối hợp (${multiRiskCnt} HS)</option>
            </select>
            <div class="input-with-icon" style="flex:1; min-width:155px;">
              <span class="left-ico">${NP.icon('search', 'ico-sm')}</span>
              <input id="hr-search" class="form-control has-left" value="${NP.esc(DV_STATE.hrSearch)}" placeholder="Tìm học sinh..." />
            </div>
          </div>
          <div class="v54-gb-bar-right">
            <button type="button" class="btn btn-outline btn-sm" id="btn-hr-excel" ${allRows.length ? '' : 'disabled'}>${NP.icon('download', 'ico-sm')} Excel GVCN</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-hr-ref">${NP.icon('refresh', 'ico-sm')}</button>
          </div>
        </div>

        <div class="v53-inline-stats v54-gb-stats">
          <div class="v53-is-card">
            <div class="v53-is-top"><span class="v53-is-ico teal">${NP.icon('users', 'ico-sm')}</span><strong class="v53-is-num">${allRows.length}</strong></div>
            <div class="v53-is-lbl">Sĩ số lớp CN ${NP.esc(data.class_code)}</div>
          </div>
          <div class="v53-is-card">
            <div class="v53-is-top"><span class="v53-is-ico success">${NP.icon('fileText', 'ico-sm')}</span><strong class="v53-is-num">${subjects.length}</strong></div>
            <div class="v53-is-lbl">Môn có điểm (${allAssess.length} đợt)</div>
          </div>
          <div class="v53-is-card">
            <div class="v53-is-top"><span class="v53-is-ico warm">${NP.icon('alert', 'ico-sm')}</span><strong class="v53-is-num">${multiRiskCnt}</strong></div>
            <div class="v53-is-lbl">Cần phối hợp GVBM &amp; PH</div>
          </div>
        </div>

        ${!visAssess.length ? `
          <div class="card"><div class="empty-state">
            <div class="empty-ico">${NP.icon('chart', 'ico-lg')}</div>
            <h3>Lớp ${NP.esc(data.class_code)} chưa có dữ liệu điểm liên môn</h3>
            <p>Khi các thầy/cô bộ môn chấm OMR hoặc tổ chức Kiểm tra trực tuyến cho lớp <strong>${NP.esc(data.class_code)}</strong>, dữ liệu sẽ tự động liên thông về đây cho GVCN theo dõi.</p>
          </div></div>
        ` : `
          <div class="card">
            <div class="v54-gb-scroll">
              <table class="v54-gb-table">
                <thead>
                  <tr>
                    <th class="v54-sticky-col">Học sinh (${rows.length})</th>
                    ${visAssess.map((a) => `
                      <th class="v54-ass-th">
                        <div class="v54-th-top">
                          <span class="v54-kind-pill ${a.kind === 'omr' ? 'is-omr' : 'is-on'}">${NP.esc(a.subject)}</span>
                          <span class="v54-th-dt">${fmtShortDate(a.date_at)}</span>
                        </div>
                        <div class="v54-th-title" title="${NP.esc(a.title)} — GV: ${NP.esc(a.teacher_name)}">${NP.esc(a.title)}</div>
                        <div class="v54-th-sub">${NP.esc(a.teacher_name)} • /${fmtVn(a.max_score)}</div>
                      </th>
                    `).join('')}
                    <th style="min-width:92px; text-align:center;">ĐTB chung</th>
                    <th style="min-width:190px;">Cảnh báo liên môn (GVCN)</th>
                  </tr>
                </thead>
                <tbody>
                  ${rows.map((rw) => `
                    <tr class="${rw.multiRisk ? 'is-care' : ''}">
                      <td class="v54-sticky-col">
                        <div class="v54-stu-name">
                          <span class="v54-stt">${rw.student.order_index}.</span>
                          <strong>${NP.esc(rw.student.full_name)}</strong>
                          ${rw.multiRisk ? `<span class="v54-care-dot" title="Cần phối hợp GVBM">⚑</span>` : ''}
                        </div>
                        <div class="v54-stu-sub">${rw.student.vnedu_code ? `vnEdu: ${NP.esc(rw.student.vnedu_code)}` : ''}</div>
                      </td>
                      ${visAssess.map((a, aIdx) => {
                        const c = a.cells?.[rw.vn];
                        if (!c) return `<td class="v54-sc-td is-empty">—</td>`;
                        const v10 = norm10(c.score, c.max_score);
                        const scCls = v10 >= 8 ? 'is-tot' : v10 >= 6.5 ? 'is-kha' : v10 >= 5 ? 'is-dat' : 'is-yeu';
                        return `<td class="v54-sc-td">
                          <button type="button" class="v54-sc-btn ${scCls}" data-hr-vn="${NP.esc(rw.vn)}" data-hr-ass="${aIdx}" title="${a.kind === 'omr' ? 'Chạm xem phiếu OMR (Vé ký số 5 phút)' : 'Điểm Kiểm tra trực tuyến'}">
                            <span class="v54-sc-val">${fmtVn(c.score)}</span>
                            ${c.drive_file_id ? `<span class="v54-img-dot" style="color:#0284C7;" title="Có ảnh lưu vĩnh viễn trên Google Drive Private">●</span>` : (c.image_url ? `<span class="v54-img-dot" title="Có ảnh 7 ngày">●</span>` : '')}
                          </button>
                        </td>`;
                      }).join('')}
                      <td style="text-align:center; font-weight:900; color:var(--primary-hover);">${rw.overallAvg10 !== null ? fmtVn(rw.overallAvg10) : '—'}</td>
                      <td>
                        ${rw.weakSubjects.length
                          ? `<div style="display:flex; gap:4px; flex-wrap:wrap;">${rw.weakSubjects.map((sb) => `<span class="badge badge-warm" style="font-size:10.5px;">Chú ý: ${NP.esc(sb)}</span>`).join('')}</div>`
                          : `<span style="font-size:12px; color:#15803D; font-weight:700;">✓ Ổn định các môn</span>`}
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
            <div style="padding:8px 12px; font-size:11.8px; color:var(--text-muted); border-top:1px solid var(--border);">
              GVCN chạm trực tiếp vào ô điểm <strong>OMR</strong> của bất kỳ môn nào để xem phiếu bài làm qua <strong>Vé ký số 5 phút</strong> (phục vụ trao đổi cùng phụ huynh &amp; GV bộ môn).
            </div>
          </div>
        `}
      </div>`;

    document.getElementById('hr-cls-sel').onchange = (e) => { DV_STATE.hrClassCode = e.target.value; renderHomeroomView(container); };
    document.getElementById('hr-sub-sel').onchange = (e) => { DV_STATE.hrSubject = e.target.value; drawHomeroomDashboard(container, allClsPool); };
    document.getElementById('hr-flt-sel').onchange = (e) => { DV_STATE.hrFilter = e.target.value; drawHomeroomDashboard(container, allClsPool); };
    document.getElementById('hr-search').oninput = (e) => { DV_STATE.hrSearch = e.target.value; drawHomeroomDashboard(container, allClsPool); };
    document.getElementById('btn-hr-ref').onclick = () => renderHomeroomView(container);
    document.getElementById('btn-hr-excel').onclick = () => exportHomeroomExcel(data, allRows, subjects);

    container.querySelectorAll('[data-hr-vn]').forEach((btn) => {
      btn.onclick = () => {
        const vn = btn.dataset.hrVn, aIdx = Number(btn.dataset.hrAss);
        const rw = allRows.find((x) => x.vn === vn);
        const ass = visAssess[aIdx];
        if (!rw || !ass) return;
        const c = ass.cells?.[vn];
        if (!c) return;
        if (ass.kind === 'omr') openHomeroomOmrModal(rw.student, ass, c);
        else NP.toast(`${rw.student.full_name} — ${ass.subject} (${ass.title}): ${fmtVn(c.score)}/${fmtVn(c.max_score)}đ (GV: ${ass.teacher_name})`, 'info');
      };
    });
  }

  NP.DriveVault = {
    version: 'V5.5.1',
    getConfig,
    saveConfig,
    saveSchoolConfig,
    getUploadTarget,
    pingVault,
    generateAppsScriptCode,
    loadProtectedImage,
    openArchiveSessionModal,
    renderHomeroomView
  };
})();
