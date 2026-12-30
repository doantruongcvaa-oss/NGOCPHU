// =====================================================================
// NGỌC PHÚ PHYSICS — v4.1: omr-engine.js (BƯỚC 6.4)
// Lõi Thị Giác Máy Tính OMR — 6 LỚP KHÓA VÂN TAY PHIẾU THẬT:
// - Lớp 1: Kiểm định độ sáng THÔ (không kéo giãn giả) của 4 mốc góc + 9 điểm
//   mặt giấy bên trong tứ giác -> chặn ngay nền bàn phím, áo đen, công tắc đen
// - Lớp 2: Hình học tứ giác chặt chuẩn tỷ lệ phiếu (1.410 ± 12%, chéo >= 0.88)
// - Lớp 3: Vân tay 16 mốc vuông đen nội bộ (kiểm tra lõi đen + viền giấy sáng
//   4 phía trên ảnh thô, bắt buộc đạt >= 11/16 mốc và >= 2 mốc ở MỖI khu vực)
// - Lớp 4: Kiểm định 8 vùng giấy trắng cố định & mật độ mực toàn trang (2.5%–38%)
// - Lớp 5: Ổn định 3 khung liên tiếp + Khóa Mã đề hợp lệ có trong kỳ chấm
// - Lớp 6: Định danh kép (SBD 8 số / vnEdu) + Tô đúp = 0đ cả Phần I, II, III
// - Kho ảnh 2 tầng bền vững (IndexedDB Persist + Supabase Storage nền)
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const SCALE = 2;
  const WARP_W = 595 * SCALE; // 1190
  const WARP_H = 842 * SCALE; // 1684

  const POOL = {
    detC: null, detX: null, warpC: null, warpX: null, warpImg: null,
    annC: null, annX: null, cropC: null, cropX: null,
    gray: null, rawGray: null, integ: null, rawInteg: null,
    gLen: 0, iLen: 0
  };

  function getBuffers(w, h) {
    const gL = w * h, iL = (w + 1) * (h + 1);
    if (!POOL.gray || POOL.gLen < gL) {
      POOL.gray = new Uint8Array(gL);
      POOL.rawGray = new Uint8Array(gL);
      POOL.gLen = gL;
    }
    if (!POOL.integ || POOL.iLen < iL) {
      POOL.integ = new Int32Array(iL);
      POOL.rawInteg = new Int32Array(iL);
      POOL.iLen = iL;
    }
    return {
      gray: POOL.gray.subarray(0, gL),
      rawGray: POOL.rawGray.subarray(0, gL),
      integral: POOL.integ.subarray(0, iL),
      rawIntegral: POOL.rawInteg.subarray(0, iL)
    };
  }

  function getCanvas(keyC, keyX, w, h, readFreq) {
    if (!POOL[keyC]) {
      POOL[keyC] = document.createElement('canvas');
      POOL[keyX] = POOL[keyC].getContext('2d', readFreq ? { willReadFrequently: true } : undefined);
    }
    if (POOL[keyC].width !== w || POOL[keyC].height !== h) {
      POOL[keyC].width = w; POOL[keyC].height = h;
      if (keyC === 'warpC') POOL.warpImg = POOL[keyX].createImageData(w, h);
    }
    return { canvas: POOL[keyC], ctx: POOL[keyX], img: keyC === 'warpC' ? POOL.warpImg : null };
  }

  // ===================================================================
  // 1. KHO ẢNH 2 TẦNG BỀN VỮNG (INDEXEDDB PERSIST + SUPABASE STORAGE)
  // ===================================================================
  let persistAsked = false;
  function askPersist() {
    if (persistAsked) return;
    persistAsked = true;
    try { if (navigator.storage?.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
  }

  function dataUrlToBlob(dataUrl) {
    const parts = String(dataUrl || '').split(',');
    const mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/jpeg';
    const bin = atob(parts[1] || '');
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  async function urlToDataUrl(url) {
    if (!url) return '';
    if (url.startsWith('data:')) return url;
    try {
      const resp = await fetch(url, { mode: 'cors' });
      if (!resp.ok) return '';
      const blob = await resp.blob();
      return await new Promise((res) => {
        const rd = new FileReader();
        rd.onload = () => res(String(rd.result || ''));
        rd.onerror = () => res('');
        rd.readAsDataURL(blob);
      });
    } catch (e) { return ''; }
  }

  const ImageVault = {
    DB_NAME: 'np_omr_images_v3',
    STORE: 'sheets',
    _dbP: null,
    open() {
      askPersist();
      if (this._dbP) return this._dbP;
      this._dbP = new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error('Trình duyệt không hỗ trợ IndexedDB.'));
        const req = indexedDB.open(this.DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(this.STORE)) db.createObjectStore(this.STORE, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return this._dbP;
    },
    async put(id, sheetDataUrl, nameCropDataUrl, rawWarpedDataUrl = '') {
      try {
        const db = await this.open();
        return await new Promise((res, rej) => {
          const tx = db.transaction(this.STORE, 'readwrite');
          tx.objectStore(this.STORE).put({
            id: String(id), sheetDataUrl: sheetDataUrl || '',
            nameCropDataUrl: nameCropDataUrl || '', rawWarpedDataUrl: rawWarpedDataUrl || '', savedAt: Date.now()
          });
          tx.oncomplete = () => res(true);
          tx.onerror = () => rej(tx.error);
        });
      } catch (e) { return false; }
    },
    async get(id) {
      try {
        const db = await this.open();
        return await new Promise((res) => {
          const tx = db.transaction(this.STORE, 'readonly');
          const req = tx.objectStore(this.STORE).get(String(id));
          req.onsuccess = () => res(req.result || null);
          req.onerror = () => res(null);
        });
      } catch (e) { return null; }
    },
    async remove(id) {
      try {
        const db = await this.open();
        return await new Promise((res) => {
          const tx = db.transaction(this.STORE, 'readwrite');
          tx.objectStore(this.STORE).delete(String(id));
          tx.oncomplete = () => res(true);
          tx.onerror = () => res(false);
        });
      } catch (e) { return false; }
    },
    async uploadToCloud(sessionId, resultId, sheetDataUrl, nameCropDataUrl) {
      if (!NP.sb || !sheetDataUrl) return { image_url: '', name_crop_url: '' };
      const bucket = NP.CONFIG.STORAGE_BUCKET || 'exam-images';
      const sSess = String(sessionId || 's').replace(/[^a-zA-Z0-9_-]/g, '');
      const sId = String(resultId || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '');
      let image_url = '', name_crop_url = '';
      try {
        const p1 = `omr/${sSess}/${sId}_sheet.jpg`;
        const { error: e1 } = await NP.sb.storage.from(bucket).upload(p1, dataUrlToBlob(sheetDataUrl), { contentType: 'image/jpeg', upsert: true });
        if (!e1) {
          const { data } = NP.sb.storage.from(bucket).getPublicUrl(p1);
          if (data?.publicUrl) image_url = `${data.publicUrl}?t=${Date.now()}`;
        }
        if (nameCropDataUrl) {
          const p2 = `omr/${sSess}/${sId}_name.jpg`;
          const { error: e2 } = await NP.sb.storage.from(bucket).upload(p2, dataUrlToBlob(nameCropDataUrl), { contentType: 'image/jpeg', upsert: true });
          if (!e2) {
            const { data } = NP.sb.storage.from(bucket).getPublicUrl(p2);
            if (data?.publicUrl) name_crop_url = `${data.publicUrl}?t=${Date.now()}`;
          }
        }
      } catch (e) {}
      return { image_url, name_crop_url };
    },
    async getBest(id, cloudImg = '', cloudCrop = '') {
      const local = await this.get(id);
      if (local && local.sheetDataUrl) return local;
      if (cloudImg) {
        const sheetDataUrl = await urlToDataUrl(cloudImg);
        const nameCropDataUrl = cloudCrop ? await urlToDataUrl(cloudCrop) : '';
        if (sheetDataUrl) {
          await this.put(id, sheetDataUrl, nameCropDataUrl);
          return { id: String(id), sheetDataUrl, nameCropDataUrl, fromCloud: true };
        }
      }
      return local;
    },
    CLOUD_RETENTION_DAYS: 7,
    getCloudStatus(results = [], maxDays = 7) {
      const now = Date.now(), maxMs = maxDays * 86400000;
      let cloudCount = 0, expiredCount = 0, minLeft = maxDays + 1;
      for (const r of (results || [])) {
        if (!r || (!r.image_url && !r.name_crop_url)) continue;
        cloudCount++;
        const ts = Date.parse(r.scanned_at || r.created_at || '');
        if (!isNaN(ts)) {
          const age = Math.max(0, now - ts);
          if (age >= maxMs) { expiredCount++; minLeft = 0; }
          else {
            const left = Math.max(1, Math.ceil((maxMs - age) / 86400000));
            if (left < minLeft) minLeft = left;
          }
        }
      }
      return {
        cloudCount,
        expiredCount,
        minDaysLeft: cloudCount ? (minLeft > maxDays ? maxDays : minLeft) : maxDays,
        expiringSoon: cloudCount > 0 && minLeft <= 2
      };
    },
    async removeCloudForResult(sessionId, resultId) {
      if (!NP.sb || !sessionId || !resultId) return false;
      const bucket = NP.CONFIG.STORAGE_BUCKET || 'exam-images';
      const sSess = String(sessionId).replace(/[^a-zA-Z0-9_-]/g, '');
      const sId = String(resultId).replace(/[^a-zA-Z0-9_-]/g, '');
      try {
        await NP.sb.storage.from(bucket).remove([`omr/${sSess}/${sId}_sheet.jpg`, `omr/${sSess}/${sId}_name.jpg`]);
        return true;
      } catch (e) { return false; }
    },
    async cleanSessionCloudImages(sessionId, results = [], options = {}) {
      if (!NP.sb || !sessionId) return { removedFiles: 0, clearedRows: 0 };
      const bucket = NP.CONFIG.STORAGE_BUCKET || 'exam-images';
      const sSess = String(sessionId).replace(/[^a-zA-Z0-9_-]/g, '');
      const folder = `omr/${sSess}`;
      const expiredOnly = !!options.expiredOnly;
      const maxDays = Number(options.maxDays || this.CLOUD_RETENTION_DAYS || 7);
      const cutoff = Date.now() - maxDays * 86400000;
      const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
      let removedFiles = 0, clearedRows = 0;

      // 1. Quét và xóa các tệp ảnh vật lý trong thư mục omr/{sessionId} trên Supabase Storage
      try {
        const toRemove = [];
        let offset = 0;
        for (let page = 0; page < 25; page++) {
          const { data: files, error } = await NP.sb.storage.from(bucket).list(folder, { limit: 100, offset });
          if (error || !Array.isArray(files) || !files.length) break;
          for (const f of files) {
            if (!f || !f.name) continue;
            if (expiredOnly) {
              const fTs = Date.parse(f.created_at || f.updated_at || '');
              if (isNaN(fTs) || fTs >= cutoff) continue;
            }
            toRemove.push(`${folder}/${f.name}`);
          }
          if (files.length < 100) break;
          offset += 100;
        }
        // Bổ sung đường dẫn suy từ results phòng trường hợp Storage list bị hạn chế
        for (const r of (results || [])) {
          if (!r || !r.id || (!r.image_url && !r.name_crop_url)) continue;
          if (expiredOnly) {
            const rTs = Date.parse(r.scanned_at || r.created_at || '');
            if (isNaN(rTs) || rTs >= cutoff) continue;
          }
          const sId = String(r.id).replace(/[^a-zA-Z0-9_-]/g, '');
          const p1 = `${folder}/${sId}_sheet.jpg`, p2 = `${folder}/${sId}_name.jpg`;
          if (!toRemove.includes(p1)) toRemove.push(p1);
          if (!toRemove.includes(p2)) toRemove.push(p2);
        }
        for (let i = 0; i < toRemove.length; i += 100) {
          const batch = toRemove.slice(i, i + 100);
          const { error } = await NP.sb.storage.from(bucket).remove(batch);
          if (!error) removedFiles += batch.length;
        }
      } catch (e) {}

      // 2. Xóa đường dẫn image_url / name_crop_url trong DB (giữ nguyên 100% điểm số & đáp án)
      const targetRows = (results || []).filter((r) => {
        if (!r || !r.id || r._offline || (!r.image_url && !r.name_crop_url)) return false;
        if (!expiredOnly) return true;
        const rTs = Date.parse(r.scanned_at || r.created_at || '');
        return !isNaN(rTs) && rTs < cutoff;
      });
      const token = NP.state?.session?.token;
      if (token && targetRows.length) {
        const CHUNK = 5;
        for (let i = 0; i < targetRows.length; i += CHUNK) {
          const part = targetRows.slice(i, i + CHUNK);
          await Promise.all(part.map((r) =>
            NP.rpc('rpc_omr_save_result', {
              p_token: token,
              p_payload: { id: r.id, session_id: sessionId, image_url: '', name_crop_url: '' }
            }, 8000).then(() => {
              r.image_url = ''; r.name_crop_url = ''; clearedRows++;
            }).catch(() => {})
          ));
          if (onProgress) onProgress(Math.min(i + CHUNK, targetRows.length), targetRows.length);
        }
      }
      return { removedFiles, clearedRows };
    },
    async pruneExpiredCloudImages(sessionId, results = [], maxDays = 7) {
      if (!NP.sb || !sessionId || navigator.onLine === false) return { removedFiles: 0, clearedRows: 0 };
      const st = this.getCloudStatus(results, maxDays);
      const stampKey = `np_cloud_prune_${sessionId}`;
      const lastRun = Number(localStorage.getItem(stampKey) || 0);
      if (st.expiredCount === 0 && (Date.now() - lastRun) < 4 * 3600000) {
        return { removedFiles: 0, clearedRows: 0 };
      }
      try { localStorage.setItem(stampKey, String(Date.now())); } catch (e) {}
      return await this.cleanSessionCloudImages(sessionId, results, { expiredOnly: true, maxDays });
    },
    async countLocalMissingCloud(results = [], maxDays = 7) {
      const cutoff = Date.now() - maxDays * 86400000;
      let cnt = 0;
      for (const r of (results || [])) {
        if (!r || !r.id || r._offline || r.image_url) continue;
        const ts = Date.parse(r.scanned_at || r.created_at || '');
        if (!isNaN(ts) && ts < cutoff) continue;
        const loc = await this.get(r.id);
        if (loc && loc.sheetDataUrl) cnt++;
      }
      return cnt;
    },
    async syncLocalImagesToCloud(sessionId, results = [], onProgress = null) {
      if (!NP.sb || !sessionId || !NP.state?.session?.token) return { uploaded: 0, total: 0 };
      const cutoff = Date.now() - this.CLOUD_RETENTION_DAYS * 86400000;
      const candidates = [];
      for (const r of (results || [])) {
        if (!r || !r.id || r._offline || r.image_url) continue;
        const ts = Date.parse(r.scanned_at || r.created_at || '');
        if (!isNaN(ts) && ts < cutoff) continue;
        const loc = await this.get(r.id);
        if (loc && loc.sheetDataUrl) candidates.push({ rec: r, loc });
      }
      let uploaded = 0;
      for (let i = 0; i < candidates.length; i++) {
        const { rec, loc } = candidates[i];
        try {
          const urls = await this.uploadToCloud(sessionId, rec.id, loc.sheetDataUrl, loc.nameCropDataUrl || '');
          if (urls.image_url) {
            await NP.rpc('rpc_omr_save_result', {
              p_token: NP.state.session.token,
              p_payload: { id: rec.id, session_id: sessionId, image_url: urls.image_url, name_crop_url: urls.name_crop_url }
            }, 8000);
            rec.image_url = urls.image_url;
            rec.name_crop_url = urls.name_crop_url;
            uploaded++;
          }
        } catch (e) {}
        if (typeof onProgress === 'function') onProgress(i + 1, candidates.length);
      }
      return { uploaded, total: candidates.length };
    }
  };

  // ===================================================================
  // 2. CAMERA SAU 1X, FLASH, WAKE LOCK, TIẾNG BÍP & RUNG
  // ===================================================================
  let audioCtx = null, wakeLock = null;

  function unlockAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const s = audioCtx.createBufferSource();
      s.buffer = audioCtx.createBuffer(1, 1, 22050);
      s.connect(audioCtx.destination); s.start(0);
      return true;
    } catch (e) { return false; }
  }

  function playBeep(type = 'success') {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const tone = (f, off, dur, gv = 0.24, w = 'sine') => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = w; o.frequency.setValueAtTime(f, now + off);
        g.gain.setValueAtTime(0.001, now + off);
        g.gain.exponentialRampToValueAtTime(gv, now + off + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + off + dur);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(now + off); o.stop(now + off + dur + 0.02);
      };
      if (type === 'success') { tone(1318, 0, 0.10); tone(1760, 0.09, 0.14); }
      else if (type === 'update') { tone(1046, 0, 0.08, 0.2, 'triangle'); tone(1318, 0.08, 0.08, 0.2, 'triangle'); tone(1568, 0.16, 0.12, 0.22, 'triangle'); }
      else if (type === 'warn') { tone(880, 0, 0.12, 0.22, 'triangle'); tone(660, 0.13, 0.15, 0.22, 'triangle'); }
      else { tone(340, 0, 0.24, 0.24, 'sawtooth'); }
    } catch (e) {}
  }

  function vibrateFeedback(p = 'success') {
    try {
      if (!navigator.vibrate) return;
      navigator.vibrate(p === 'success' ? 70 : p === 'update' ? [45, 40, 70] : p === 'warn' ? [90, 50, 90] : [140, 60, 140]);
    } catch (e) {}
  }

  async function acquireWakeLock() {
    try { if (navigator.wakeLock?.request) { wakeLock = await navigator.wakeLock.request('screen'); return true; } } catch (e) {}
    return false;
  }
  async function releaseWakeLock() {
    try { if (wakeLock) { await wakeLock.release(); wakeLock = null; } } catch (e) {}
  }

  async function listRearCameras() {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return [];
      const vids = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
      const rear = vids.filter((d) => !/front|user|selfie|trước|facetime/i.test(d.label || ''));
      const list = rear.length ? rear : vids;
      return list.map((d, idx) => {
        const lb = (d.label || '').toLowerCase();
        let sc = 0, shortLabel = `Cam ${idx + 1}`, kind = 'other';
        if (/back|rear|environment|sau/.test(lb)) sc += 60;
        if (/ultra|wide\s*0\.5|0\.5x|0\.6x/.test(lb)) { sc += 5; shortLabel = '0.5x Rộng'; kind = 'ultrawide'; }
        else if (/tele|2x|3x|5x|periscope/.test(lb)) { sc -= 45; shortLabel = 'Tele'; kind = 'tele'; }
        else if (/macro|depth|tof|infrared/.test(lb)) { sc -= 55; shortLabel = 'Macro'; kind = 'macro'; }
        else if (/main|camera2 0|back camera$|rear camera$|wide(?!.*ultra)|triple|dual/.test(lb)) { sc += 30; shortLabel = '1x Chính'; kind = 'main'; }
        return { deviceId: d.deviceId, label: d.label || shortLabel, shortLabel, kind, score: sc };
      }).sort((a, b) => b.score - a.score);
    } catch (e) { return []; }
  }

  async function pickBestRearDeviceId() {
    const list = await listRearCameras();
    const best = list.find((d) => d.score > 0 && d.kind !== 'tele' && d.kind !== 'macro');
    return best ? best.deviceId : null;
  }

  async function openRearCamera(videoEl, opts = {}) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Trình duyệt không hỗ trợ Camera (hãy mở bằng Chrome/Safari qua HTTPS).');
    // V6.4 Pro: Ưu tiên cảm biến tỉ lệ 4:3 (1600×1200) thay vì 16:9 để KHÔNG bị phần cứng Samsung/iPhone cắt hẹp 25–33% góc nhìn!
    const w = opts.width || 1600, h = opts.height || 1200;
    const buildTries = (devId) => {
      const arr = [];
      if (devId) {
        arr.push({ video: { deviceId: { exact: devId }, width: { ideal: w }, height: { ideal: h }, aspectRatio: { ideal: 4 / 3 } }, audio: false });
        arr.push({ video: { deviceId: { exact: devId }, width: { ideal: w }, height: { ideal: h } }, audio: false });
        arr.push({ video: { deviceId: { exact: devId } }, audio: false });
      } else {
        arr.push({ video: { facingMode: { exact: 'environment' }, width: { ideal: w }, height: { ideal: h }, aspectRatio: { ideal: 4 / 3 } }, audio: false });
        arr.push({ video: { facingMode: { exact: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
        arr.push({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        arr.push({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        arr.push({ video: true, audio: false });
      }
      return arr;
    };

    const tryAcquire = async (tries) => {
      let st = null, err = null;
      for (const c of tries) { try { st = await navigator.mediaDevices.getUserMedia(c); if (st) break; } catch (e) { err = e; } }
      if (!st) throw err || new Error('Không mở được Camera sau.');
      return st;
    };

    const initId = opts.deviceId || (await pickBestRearDeviceId()) || '';
    let stream = await tryAcquire(buildTries(initId));
    let track = stream.getVideoTracks()[0];

    // V6.4 Hậu kiểm ống kính SAU khi đã cấp quyền (sửa triệt để máy GV mới bị Samsung tự chọn nhầm ống Tele/Macro!)
    if (!opts.deviceId && track) {
      try {
        const curLbl = (track.label || '').toLowerCase();
        const curId = track.getSettings?.()?.deviceId || '';
        const isBadLens = /tele|macro|depth|tof|2x|3x|5x/.test(curLbl);
        const cams = await listRearCameras();
        const preferred = cams.find((c) => c.kind === 'main') || cams.find((c) => c.kind !== 'tele' && c.kind !== 'macro');
        if (isBadLens && preferred && preferred.deviceId && preferred.deviceId !== curId) {
          stream.getTracks().forEach((t) => t.stop());
          stream = await tryAcquire(buildTries(preferred.deviceId));
          track = stream.getVideoTracks()[0];
        }
      } catch (e) {}
    }

    if (track?.getCapabilities) {
      try {
        const caps = track.getCapabilities();
        const adv = [];
        if (caps.focusMode?.includes('continuous')) adv.push({ focusMode: 'continuous' });
        // Ép về góc rộng nhỏ nhất (zoom = min) để giáo viên không phải đưa máy lên quá cao!
        if (caps.zoom && typeof caps.zoom.min === 'number') adv.push({ zoom: caps.zoom.min });
        if (adv.length) await track.applyConstraints({ advanced: adv });
      } catch (e) {}
    }

    if (videoEl) {
      videoEl.setAttribute('playsinline', 'true'); videoEl.setAttribute('autoplay', 'true');
      videoEl.muted = true; videoEl.srcObject = stream;
      await videoEl.play().catch(() => {});
    }
    await acquireWakeLock();
    return { stream, track, deviceId: track?.getSettings?.()?.deviceId || initId };
  }

  function stopCameraStream(stream, videoEl) {
    try { if (stream) stream.getTracks().forEach((t) => t.stop()); if (videoEl) videoEl.srcObject = null; } catch (e) {}
    releaseWakeLock();
  }

  async function toggleTorch(stream, enable) {
    try {
      const t = stream?.getVideoTracks?.()[0];
      if (!t?.getCapabilities || !t.getCapabilities().torch) return false;
      await t.applyConstraints({ advanced: [{ torch: !!enable }] });
      return true;
    } catch (e) { return false; }
  }

  // ===================================================================
  // 3. TIỀN XỬ LÝ KÉP: LƯU SONG SONG ẢNH THÔ (RAW) + ẢNH CHUẨN HÓA
  // ===================================================================
  function buildGrayIntegral(imageData, mode = 'marker') {
    const { width: w, height: h, data } = imageData;
    const { gray, rawGray, integral, rawIntegral } = getBuffers(w, h);
    const total = w * h, stride = w + 1;

    if (mode === 'marker') {
      // V5.6 Pro: Dùng BT.601 True Luma thay vì max(R,G,B) -> Kháng 100% ánh đèn huỳnh quang ám xanh!
      const hist = new Int32Array(256);
      let lumSum = 0;
      for (let i = 0; i < total; i++) {
        const p = i << 2, r = data[p], g = data[p + 1], b = data[p + 2];
        const v = (r * 77 + g * 150 + b * 29) >> 8;
        rawGray[i] = v;
        hist[v]++;
        lumSum += v;
      }
      const meanRaw = lumSum / Math.max(1, total);
      let acc = 0, lo = 0, hi = 255;
      for (let k = 0; k < 256; k++) { acc += hist[k]; if (acc >= total * 0.02) { lo = k; break; } }
      acc = 0;
      for (let k = 0; k < 256; k++) { acc += hist[k]; if (acc >= total * 0.98) { hi = k; break; } }
      const rawRange = hi - lo;
      const span = Math.max(30, rawRange), lut = new Uint8Array(256);
      for (let k = 0; k < 256; k++) { const s = Math.round(((k - lo) * 255) / span); lut[k] = s < 0 ? 0 : (s > 255 ? 255 : s); }

      integral.fill(0, 0, stride);
      rawIntegral.fill(0, 0, stride);
      for (let y = 0; y < h; y++) {
        let rs = 0, rawRs = 0;
        const yO = y * w, iC = (y + 1) * stride, iP = y * stride;
        integral[iC] = 0; rawIntegral[iC] = 0;
        for (let x = 0; x < w; x++) {
          const rv = rawGray[yO + x];
          const nv = lut[rv];
          gray[yO + x] = nv;
          rs += nv; rawRs += rv;
          integral[iC + x + 1] = integral[iP + x + 1] + rs;
          rawIntegral[iC + x + 1] = rawIntegral[iP + x + 1] + rawRs;
        }
      }
      const lighting = meanRaw < 50 ? 'too_dark' : (rawRange < 30 ? 'low_contrast' : (meanRaw < 74 ? 'dim' : 'ok'));
      return { gray, rawGray, integral, rawIntegral, w, h, meanRaw, rawRange, lighting };
    }

    const hR = new Int32Array(256), hG = new Int32Array(256), hB = new Int32Array(256);
    const step = Math.max(1, Math.floor(total / 25000));
    let samp = 0;
    for (let i = 0; i < total; i += step) { const p = i << 2; hR[data[p]]++; hG[data[p + 1]]++; hB[data[p + 2]]++; samp++; }
    const p85 = (ha) => { let c = 0; for (let k = 0; k < 256; k++) { c += ha[k]; if (c >= samp * 0.85) return Math.max(60, k); } return 220; };
    const invR = 240 / p85(hR), invG = 240 / p85(hG), invB = 240 / p85(hB);

    integral.fill(0, 0, stride);
    rawIntegral.fill(0, 0, stride);
    for (let y = 0; y < h; y++) {
      let rs = 0, rawRs = 0;
      const yO = y * w, iC = (y + 1) * stride, iP = y * stride;
      integral[iC] = 0; rawIntegral[iC] = 0;
      for (let x = 0; x < w; x++) {
        const p = (yO + x) << 2;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        // V5.6 Pro: rawGray dùng BT.601 True Luma giúp 29 mốc nội bộ không bị mờ dưới đèn huỳnh quang
        const rv = (r * 77 + g * 150 + b * 29) >> 8;
        const nv = (Math.min(255, r * invR) * 77 + Math.min(255, g * invG) * 150 + Math.min(255, b * invB) * 29) >> 8;
        rawGray[yO + x] = rv;
        gray[yO + x] = nv;
        rawRs += rv; rs += nv;
        rawIntegral[iC + x + 1] = rawIntegral[iP + x + 1] + rawRs;
        integral[iC + x + 1] = integral[iP + x + 1] + rs;
      }
    }
    return { gray, rawGray, integral, rawIntegral, w, h };
  }

  function boxMean(integ, w, h, x1, y1, x2, y2) {
    const lx = Math.max(0, Math.min(w - 1, Math.floor(x1))), ly = Math.max(0, Math.min(h - 1, Math.floor(y1)));
    const rx = Math.max(lx + 1, Math.min(w, Math.ceil(x2))), ry = Math.max(ly + 1, Math.min(h, Math.ceil(y2)));
    const s = w + 1;
    return (integ[ry * s + rx] - integ[ly * s + rx] - integ[ry * s + lx] + integ[ly * s + lx]) / ((rx - lx) * (ry - ly));
  }

  // ===================================================================
  // 4. LÕI ULTRA-LOCK V5.6 PRO: DÒ 4 Ô VUÔNG ĐEN GÓC (14.25pt) + KHÓA TỨC THÌ 3/4 GÓC
  //    - Hiệu chuẩn trực tiếp theo bản in gốc QM 2025 - CV 1239 (595×842 pt)
  //    - Tách biệt toán học 100% ô góc ngoài (14.25pt, area=203pt²) vs mốc nội bộ (8.25pt, 68pt²) & ô tô (58pt²)
  //    - Chịu bàn gỗ tối màu, in lệch sát mép, đèn tuýp ám xanh, lóa nhẹ, nghiêng 15° & che 1 góc
  // ===================================================================
  const RING_DIRS = [[1,0],[-1,0],[0,1],[0,-1],[0.707,0.707],[-0.707,0.707],[0.707,-0.707],[-0.707,-0.707]];
  const INWARD_DIRS = { tl: [0, 2, 4], tr: [1, 2, 5], bl: [0, 3, 6], br: [1, 3, 7] };

  function collectCandidates(gray, rawGray, integ, rawInteg, w, h, rx, ry, rw, rh, maxKeep = 14, cornerTag = 'tl') {
    const x0 = Math.max(2, Math.floor(rx)), y0 = Math.max(2, Math.floor(ry));
    const x1 = Math.min(w - 2, Math.floor(rx + rw)), y1 = Math.min(h - 2, Math.floor(ry + rh));
    const bw = x1 - x0, bh = y1 - y0;
    if (bw < 14 || bh < 14) return [];

    const winR = Math.max(11, Math.min(28, Math.round(Math.min(w, h) * 0.036)));
    const bin = new Uint8Array(bw * bh);
    for (let y = 0; y < bh; y++) {
      const gy = y0 + y, gRow = gy * w, bRow = y * bw;
      for (let x = 0; x < bw; x++) {
        const gx = x0 + x;
        const m = boxMean(integ, w, h, gx - winR, gy - winR, gx + winR, gy + winR);
        const mRaw = boxMean(rawInteg, w, h, gx - winR, gy - winR, gx + winR, gy + winR);
        const rawV = rawGray[gRow + gx];
        const rawCap = Math.min(168, mRaw * 0.78);
        bin[bRow + x] = (rawV < rawCap && (mRaw - rawV) > 22 && gray[gRow + gx] < m * 0.76) ? 1 : 0;
      }
    }

    const vis = new Uint8Array(bw * bh), q = new Int32Array(bw * bh);
    const minA = Math.max(8, Math.round(w * h * 0.000022)), maxA = Math.max(3600, Math.round(w * h * 0.013));
    const inSet = INWARD_DIRS[cornerTag] || INWARD_DIRS.tl;
    const cands = [];

    for (let y = 1; y < bh - 1; y++) {
      for (let x = 1; x < bw - 1; x++) {
        const idx = y * bw + x;
        if (!bin[idx] || vis[idx]) continue;
        let hd = 0, tl = 0, area = 0, mnX = x, mxX = x, mnY = y, mxY = y;
        q[tl++] = idx; vis[idx] = 1;
        while (hd < tl) {
          const cur = q[hd++], cx = cur % bw, cy = (cur - cx) / bw;
          area++;
          if (cx < mnX) mnX = cx; if (cx > mxX) mxX = cx;
          if (cy < mnY) mnY = cy; if (cy > mxY) mxY = cy;
          if (cx > 0 && bin[cur - 1] && !vis[cur - 1]) { vis[cur - 1] = 1; q[tl++] = cur - 1; }
          if (cx + 1 < bw && bin[cur + 1] && !vis[cur + 1]) { vis[cur + 1] = 1; q[tl++] = cur + 1; }
          if (cy > 0 && bin[cur - bw] && !vis[cur - bw]) { vis[cur - bw] = 1; q[tl++] = cur - bw; }
          if (cy + 1 < bh && bin[cur + bw] && !vis[cur + bw]) { vis[cur + bw] = 1; q[tl++] = cur + bw; }
        }
        if (area < minA || area > maxA) continue;
        const bW = mxX - mnX + 1, bH = mxY - mnY + 1;
        if (bW < 3 || bH < 3 || mnX <= 0 || mnY <= 0 || mxX >= bw - 1 || mxY >= bh - 1) continue;
        const asp = bW / bH, fill = area / (bW * bH);
        if (asp < 0.62 || asp > 1.60 || fill < 0.50) continue;

        const cx = x0 + (mnX + mxX) * 0.5, cy = y0 + (mnY + mxY) * 0.5, rad = (bW + bH) * 0.25;
        const rawCenter = boxMean(rawInteg, w, h, cx - Math.max(1, rad * 0.42), cy - Math.max(1, rad * 0.42), cx + Math.max(1, rad * 0.42), cy + Math.max(1, rad * 0.42));
        if (rawCenter > 158) continue;

        const rVals = [];
        let rawPaperDirs = 0, inwardOk = 0;
        for (let di = 0; di < 8; di++) {
          const [dx, dy] = RING_DIRS[di];
          const sx = Math.max(0, Math.min(w - 1, Math.round(cx + dx * (rad * 1.65 + 2.5))));
          const sy = Math.max(0, Math.min(h - 1, Math.round(cy + dy * (rad * 1.65 + 2.5))));
          const rRing = rawGray[sy * w + sx];
          rVals.push(rRing);
          if (rRing >= 78 && (rRing - rawCenter) >= 24) {
            rawPaperDirs++;
            if (di === inSet[0] || di === inSet[1] || di === inSet[2]) inwardOk++;
          }
        }
        rVals.sort((a, b) => b - a);
        const top4Avg = (rVals[0] + rVals[1] + rVals[2] + rVals[3]) * 0.25;
        if (rawPaperDirs < 4 || inwardOk < 2 || top4Avg < 85 || (top4Avg - rawCenter) < 28) continue;

        const oxN = (cx - x0) / bw, oyN = (cy - y0) / bh;
        const cornerProx = ((cornerTag === 'tl' || cornerTag === 'bl') ? (1 - oxN) : oxN) + ((cornerTag === 'tl' || cornerTag === 'tr') ? (1 - oyN) : oyN);
        const effSize = Math.sqrt(area);
        const sc = (1 - Math.abs(1 - asp)) * 30 + Math.min(1, fill) * 28 + Math.min(36, (top4Avg - rawCenter) * 0.28) + rawPaperDirs * 2.5 + Math.min(32, effSize * 2.8) + cornerProx * 12;
        cands.push({ x: cx, y: cy, w: bW, h: bH, area, size: effSize, fill, score: sc });
      }
    }
    return cands.sort((a, b) => b.score - a.score).slice(0, maxKeep);
  }

  function verifyQuadInteriorIsBrightPaper(rawInteg, w, h, tl, tr, bl, br) {
    const fracs = [[0.25,0.22],[0.50,0.22],[0.75,0.22],[0.25,0.50],[0.50,0.50],[0.75,0.50],[0.25,0.78],[0.50,0.78],[0.75,0.78]];
    let brightCnt = 0, sumLum = 0;
    for (const [u, v] of fracs) {
      const px = (1 - u) * (1 - v) * tl.x + u * (1 - v) * tr.x + (1 - u) * v * bl.x + u * v * br.x;
      const py = (1 - u) * (1 - v) * tl.y + u * (1 - v) * tr.y + (1 - u) * v * bl.y + u * v * br.y;
      const lum = boxMean(rawInteg, w, h, px - 10, py - 10, px + 10, py + 10);
      sumLum += lum;
      if (lum >= 78) brightCnt++;
    }
    return brightCnt >= 6 && (sumLum / 9) >= 82;
  }

  function refineMissingCorner(rawGray, rawInteg, w, h, px, py, expSz) {
    const sr = Math.max(12, Math.round(expSz * 1.9));
    const half = Math.max(2, Math.round(expSz * 0.42));
    let bestV = 255, bx = px, by = py;
    for (let dy = -sr; dy <= sr; dy += 2) {
      for (let dx = -sr; dx <= sr; dx += 2) {
        const tx = px + dx, ty = py + dy;
        if (tx < half + 2 || tx > w - half - 3 || ty < half + 2 || ty > h - half - 3) continue;
        const v = boxMean(rawInteg, w, h, tx - half, ty - half, tx + half, ty + half);
        if (v < bestV) { bestV = v; bx = tx; by = ty; }
      }
    }
    // Fine 1px polish around minimum
    const cx0 = bx, cy0 = by;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const tx = cx0 + dx, ty = cy0 + dy;
        if (tx < half + 2 || tx > w - half - 3 || ty < half + 2 || ty > h - half - 3) continue;
        const v = boxMean(rawInteg, w, h, tx - half, ty - half, tx + half, ty + half);
        if (v < bestV) { bestV = v; bx = tx; by = ty; }
      }
    }
    const rVals = [];
    for (let di = 0; di < 8; di++) {
      const [dx, dy] = RING_DIRS[di];
      const sx = Math.max(0, Math.min(w - 1, Math.round(bx + dx * (expSz * 0.85 + 2.5))));
      const sy = Math.max(0, Math.min(h - 1, Math.round(by + dy * (expSz * 0.85 + 2.5))));
      rVals.push(rawGray[sy * w + sx]);
    }
    rVals.sort((a, b) => b - a);
    const top4 = (rVals[0] + rVals[1] + rVals[2] + rVals[3]) * 0.25;
    if (bestV < 142 && top4 >= 88 && (top4 - bestV) >= 34) {
      return { pt: { x: bx, y: by, w: expSz, h: expSz, size: expSz, fill: 0.9, score: 80 }, snapped: true };
    }
    return { pt: { x: px, y: py, w: expSz, h: expSz, size: expSz, fill: 0.9, score: 60, inferred: true }, snapped: false };
  }

  function findBestQuad(tlL, trL, blL, brL, rawGray, rawInteg, w, h) {
    const minW = w * 0.24, minH = h * 0.30;
    let best4 = null;

    if (tlL.length && trL.length && blL.length && brL.length) {
      for (const tl of tlL) {
        for (const tr of trL) {
          if (tr.x - tl.x < minW) continue;
          const topW = Math.hypot(tr.x - tl.x, tr.y - tl.y);
          if (Math.abs(tr.y - tl.y) > topW * 0.30) continue;
          for (const bl of blL) {
            if (bl.y - tl.y < minH) continue;
            const leftH = Math.hypot(bl.x - tl.x, bl.y - tl.y);
            if (Math.abs(bl.x - tl.x) > leftH * 0.30) continue;
            for (const br of brL) {
              if (br.x - bl.x < minW || br.y - tr.y < minH) continue;
              const botW = Math.hypot(br.x - bl.x, br.y - bl.y), rightH = Math.hypot(br.x - tr.x, br.y - tr.y);
              const rW = Math.min(topW, botW) / Math.max(topW, botW), rH = Math.min(leftH, rightH) / Math.max(leftH, rightH);
              if (rW < 0.78 || rH < 0.78) continue;
              const d1 = Math.hypot(br.x - tl.x, br.y - tl.y), d2 = Math.hypot(bl.x - tr.x, bl.y - tr.y);
              const dR = Math.min(d1, d2) / Math.max(1, Math.max(d1, d2));
              if (dR < 0.82) continue;

              const avgW = (topW + botW) * 0.5, avgH = (leftH + rightH) * 0.5, asp = avgH / Math.max(1, avgW);
              const areaFrac = (avgW * avgH) / (w * h);
              if (asp < 1.10 || asp > 1.72 || areaFrac < 0.09) continue;

              // Bức tường kích thước ô góc ngoài (14.25pt -> ratio 0.0271*avgW) vs mốc nội bộ 8.25pt (0.0157*avgW)
              const mnS = Math.min(tl.size, tr.size, bl.size, br.size), mxS = Math.max(tl.size, tr.size, bl.size, br.size);
              if (mxS / Math.max(1, mnS) > 1.50) continue;
              if (mnS < avgW * 0.0185) continue;

              if (!verifyQuadInteriorIsBrightPaper(rawInteg, w, h, tl, tr, bl, br)) continue;

              const expS = avgW * (14.25 / 526.25);
              const avgS = (tl.size + tr.size + bl.size + br.size) * 0.25;
              const sizeFit = Math.max(0, 1 - Math.abs(avgS - expS) / Math.max(2.8, expS * 0.52));
              const aspFit = Math.max(0, 1 - Math.abs(asp - 1.4105) / 0.22);
              const tot = aspFit * 54 + sizeFit * 38 + (rW + rH + dR) * 20 + Math.min(1, areaFrac / 0.62) * 42 + (mnS / mxS) * 18 + (tl.score + tr.score + bl.score + br.score) * 0.05;
              if (!best4 || tot > best4.score) {
                best4 = { tl, tr, bl, br, score: tot, avgS, areaFrac, inferredCorner: null, confidence: Math.min(1, aspFit * 0.42 + dR * 0.30 + (rW + rH) * 0.14) };
              }
            }
          }
        }
      }
    }

    // Giai đoạn B: Suy diễn hình bình hành từ 3/4 ô góc ngoài (14.25pt) khi 1 góc bị che/lóa/mờ!
    const triplets = [
      ['br', tlL, trL, blL],
      ['bl', trL, tlL, brL],
      ['tr', blL, tlL, brL],
      ['tl', brL, trL, blL]
    ];
    let best3 = null;
    for (const [miss, pivL, a1L, a2L] of triplets) {
      if (!pivL.length || !a1L.length || !a2L.length) continue;
      const pLim = Math.min(10, pivL.length), a1Lim = Math.min(10, a1L.length), a2Lim = Math.min(10, a2L.length);
      for (let ip = 0; ip < pLim; ip++) {
        const piv = pivL[ip];
        for (let i1 = 0; i1 < a1Lim; i1++) {
          const a1 = a1L[i1];
          for (let i2 = 0; i2 < a2Lim; i2++) {
            const a2 = a2L[i2];
            const estX = a1.x + a2.x - piv.x, estY = a1.y + a2.y - piv.y;
            if (estX < -w * 0.04 || estX > w * 1.04 || estY < -h * 0.04 || estY > h * 1.04) continue;
            const v1x = a1.x - piv.x, v1y = a1.y - piv.y, v2x = a2.x - piv.x, v2y = a2.y - piv.y;
            const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
            if (l1 < minW || l2 < minW) continue;
            const cosA = Math.abs((v1x * v2x + v1y * v2y) / Math.max(1, l1 * l2));
            if (cosA > 0.28) continue;
            const avgS = (piv.size + a1.size + a2.size) / 3;
            const mnS = Math.min(piv.size, a1.size, a2.size), mxS = Math.max(piv.size, a1.size, a2.size);
            if (mxS / Math.max(1, mnS) > 1.48) continue;

            const est = { x: estX, y: estY, w: avgS, h: avgS, size: avgS, fill: 0.9, score: 60, inferred: true };
            let tl, tr, bl, br;
            if (miss === 'br') { tl = piv; tr = a1; bl = a2; br = est; }
            else if (miss === 'bl') { tl = a1; tr = piv; bl = est; br = a2; }
            else if (miss === 'tr') { tl = a1; tr = est; bl = piv; br = a2; }
            else { tl = est; tr = a1; bl = a2; br = piv; }

            if (tr.x - tl.x < minW || bl.y - tl.y < minH) continue;
            const avgW = (Math.hypot(tr.x - tl.x, tr.y - tl.y) + Math.hypot(br.x - bl.x, br.y - bl.y)) * 0.5;
            const avgH = (Math.hypot(bl.x - tl.x, bl.y - tl.y) + Math.hypot(br.x - tr.x, br.y - tr.y)) * 0.5;
            if (mnS < avgW * 0.0185) continue;
            const asp = avgH / Math.max(1, avgW), areaFrac = (avgW * avgH) / (w * h);
            if (asp < 1.10 || asp > 1.72 || areaFrac < 0.10) continue;
            if (!verifyQuadInteriorIsBrightPaper(rawInteg, w, h, tl, tr, bl, br)) continue;

            const expS = avgW * (14.25 / 526.25);
            const sizeFit = Math.max(0, 1 - Math.abs(avgS - expS) / Math.max(2.8, expS * 0.52));
            const aspFit = Math.max(0, 1 - Math.abs(asp - 1.4105) / 0.22);
            const tot = aspFit * 50 + sizeFit * 38 + (1 - cosA) * 25 + Math.min(1, areaFrac / 0.62) * 40 + (mnS / mxS) * 16 + (piv.score + a1.score + a2.score) * 0.05;
            if (!best3 || tot > best3.score) {
              best3 = { tl, tr, bl, br, miss, avgS, areaFrac, score: tot, confidence: Math.min(0.95, aspFit * 0.45 + (1 - cosA) * 0.35 + sizeFit * 0.20) };
            }
          }
        }
      }
    }

    // Trọng tài thông minh: Nếu 3 góc ngoài 14.25pt to & rộng hơn hẳn 4 góc nội bộ 8pt -> ưu tiên 3 góc ngoài!
    let use3 = false;
    if (best3 && !best4) use3 = true;
    else if (best3 && best4) {
      if (best3.avgS > best4.avgS * 1.25 && best3.areaFrac > best4.areaFrac * 1.15) use3 = true;
    }

    if (!use3 && best4) return best4;
    if (best3) {
      const m = best3.miss;
      const ref = refineMissingCorner(rawGray, rawInteg, w, h, best3[m].x, best3[m].y, best3.avgS);
      best3[m] = ref.pt;
      best3.inferredCorner = ref.snapped ? null : m;
      return best3;
    }
    return null;
  }

  function expandRoi(r, w, h, f = 1.36) {
    const cx = r.x + r.w * 0.5, cy = r.y + r.h * 0.5;
    const nw = Math.min(w * 0.48, r.w * f), nh = Math.min(h * 0.44, r.h * f);
    const nx = Math.max(0, cx - nw * 0.5), ny = Math.max(0, cy - nh * 0.5);
    return { x: nx, y: ny, w: Math.min(w - nx, nw), h: Math.min(h - ny, nh) };
  }

  function detectFourCorners(canvas, customRois = null, hintCorners = null) {
    const sw = canvas.width, sh = canvas.height;
    if (sw < 100 || sh < 100) return { foundAll: false, corners: { tl: null, tr: null, bl: null, br: null }, foundCount: 0, lighting: 'ok', inferredCorner: null };
    const ds = Math.min(1, 760 / Math.max(sw, sh)), dw = Math.round(sw * ds), dh = Math.round(sh * ds);
    const { ctx } = getCanvas('detC', 'detX', dw, dh, true);
    ctx.drawImage(canvas, 0, 0, dw, dh);
    const { gray, rawGray, integral, rawIntegral, w, h, meanRaw, rawRange, lighting } = buildGrayIntegral(ctx.getImageData(0, 0, dw, dh), 'marker');

    if (meanRaw < 42 || rawRange < 28) {
      return { foundAll: false, confidence: 0, lighting: 'too_dark', corners: { tl: null, tr: null, bl: null, br: null }, foundCount: 0, inferredCorner: null };
    }

    const back = (pt) => pt ? { x: pt.x / ds, y: pt.y / ds, w: (pt.w || pt.size || 10) / ds, h: (pt.h || pt.size || 10) / ds, score: pt.score || 60, inferred: !!pt.inferred } : null;
    let best = null, fb = { tl: null, tr: null, bl: null, br: null };

    // Ưu tiên 0: Khi nhận hintCorners từ luồng tracking trực tiếp -> dò chính xác quanh đúng 4 vị trí đã khóa trên ảnh HD!
    if (hintCorners && hintCorners.tl && hintCorners.tr && hintCorners.bl && hintCorners.br) {
      const boxAround = (p) => {
        const rad = Math.max(26, Math.min(w, h) * 0.11);
        const cx = p.x * ds, cy = p.y * ds;
        const nx = Math.max(0, cx - rad), ny = Math.max(0, cy - rad);
        return { x: nx, y: ny, w: Math.min(w - nx, rad * 2), h: Math.min(h - ny, rad * 2) };
      };
      const r1 = boxAround(hintCorners.tl), r2 = boxAround(hintCorners.tr), r3 = boxAround(hintCorners.bl), r4 = boxAround(hintCorners.br);
      const tlL = collectCandidates(gray, rawGray, integral, rawIntegral, w, h, r1.x, r1.y, r1.w, r1.h, 10, 'tl');
      const trL = collectCandidates(gray, rawGray, integral, rawIntegral, w, h, r2.x, r2.y, r2.w, r2.h, 10, 'tr');
      const blL = collectCandidates(gray, rawGray, integral, rawIntegral, w, h, r3.x, r3.y, r3.w, r3.h, 10, 'bl');
      const brL = collectCandidates(gray, rawGray, integral, rawIntegral, w, h, r4.x, r4.y, r4.w, r4.h, 10, 'br');
      best = findBestQuad(tlL, trL, blL, brL, rawGray, rawIntegral, w, h);
    }

    if (!best && customRois) {
      const sR = (r) => expandRoi({ x: r.x * ds, y: r.y * ds, w: r.w * ds, h: r.h * ds }, w, h, 1.36);
      const r1 = sR(customRois.tl), r2 = sR(customRois.tr), r3 = sR(customRois.bl), r4 = sR(customRois.br);
      const tlL = collectCandidates(gray, rawGray, integral, rawIntegral, w, h, r1.x, r1.y, r1.w, r1.h, 14, 'tl');
      const trL = collectCandidates(gray, rawGray, integral, rawIntegral, w, h, r2.x, r2.y, r2.w, r2.h, 14, 'tr');
      const blL = collectCandidates(gray, rawGray, integral, rawIntegral, w, h, r3.x, r3.y, r3.w, r3.h, 14, 'bl');
      const brL = collectCandidates(gray, rawGray, integral, rawIntegral, w, h, r4.x, r4.y, r4.w, r4.h, 14, 'br');
      fb = { tl: tlL[0] || null, tr: trL[0] || null, bl: blL[0] || null, br: brL[0] || null };
      best = findBestQuad(tlL, trL, blL, brL, rawGray, rawIntegral, w, h);
    }
    if (!best) {
      const qw = w * 0.45, qh = h * 0.42;
      const tlL = collectCandidates(gray, rawGray, integral, rawIntegral, w, h, 0, 0, qw, qh, 14, 'tl');
      const trL = collectCandidates(gray, rawGray, integral, rawIntegral, w, h, w - qw, 0, qw, qh, 14, 'tr');
      const blL = collectCandidates(gray, rawGray, integral, rawIntegral, w, h, 0, h - qh, qw, qh, 14, 'bl');
      const brL = collectCandidates(gray, rawGray, integral, rawIntegral, w, h, w - qw, h - qh, qw, qh, 14, 'br');
      best = findBestQuad(tlL, trL, blL, brL, rawGray, rawIntegral, w, h);
      if (!best && !customRois) fb = { tl: tlL[0] || null, tr: trL[0] || null, bl: blL[0] || null, br: brL[0] || null };
    }
    if (best) {
      const inf = best.inferredCorner || null;
      return {
        foundAll: true,
        confidence: best.confidence,
        areaFrac: best.areaFrac,
        lighting,
        inferredCorner: inf,
        is3CornerLock: !!inf,
        foundCount: inf ? 3 : 4,
        corners: { tl: back(best.tl), tr: back(best.tr), bl: back(best.bl), br: back(best.br) }
      };
    }
    const m = { tl: back(fb.tl), tr: back(fb.tr), bl: back(fb.bl), br: back(fb.br) };
    return { foundAll: false, confidence: 0, lighting, inferredCorner: null, is3CornerLock: false, corners: m, foundCount: [m.tl, m.tr, m.bl, m.br].filter(Boolean).length };
  }

  function createCornerStabilizer(req = 2, maxJitter = 0.048) {
    let prev = null, streak = 0, missGrace = 0;
    return {
      reset() { prev = null; streak = 0; missGrace = 0; },
      push(det) {
        if (!det || !det.foundAll) {
          // Cho phép 1 nhịp nhấp nháy lấy nét (120ms) mà không xóa sạch streak!
          if (prev && missGrace < 1) { missGrace++; return { ready: false, streak, jitterFrac: 0.5 }; }
          prev = null; streak = 0; missGrace = 0;
          return { ready: false, streak: 0, jitterFrac: 1 };
        }
        missGrace = 0;
        const c = det.corners;
        if (!prev) { prev = c; streak = 1; return { ready: streak >= req, streak, jitterFrac: 0 }; }
        const mv = Math.max(
          Math.hypot(c.tl.x - prev.tl.x, c.tl.y - prev.tl.y), Math.hypot(c.tr.x - prev.tr.x, c.tr.y - prev.tr.y),
          Math.hypot(c.bl.x - prev.bl.x, c.bl.y - prev.bl.y), Math.hypot(c.br.x - prev.br.x, c.br.y - prev.br.y)
        );
        const diag = Math.max(180, Math.hypot(c.br.x - c.tl.x, c.br.y - c.tl.y));
        const limitPx = maxJitter <= 0.25 ? (diag * maxJitter) : maxJitter;
        prev = c;
        streak = mv <= limitPx ? streak + 1 : 1;
        return { ready: streak >= req, streak, jitterFrac: mv / diag };
      }
    };
  }

  function measureCanvasSharpness(canvas, corners = null) {
    try {
      const sw = canvas.width, sh = canvas.height;
      if (sw < 80 || sh < 80) return 0;
      const ds = Math.min(1, 320 / Math.max(sw, sh));
      const dw = Math.max(40, Math.round(sw * ds)), dh = Math.max(40, Math.round(sh * ds));
      const tmp = getCanvas('detC', 'detX', dw, dh, true);
      tmp.ctx.drawImage(canvas, 0, 0, dw, dh);
      const d = tmp.ctx.getImageData(0, 0, dw, dh).data;
      const x0 = corners ? Math.max(4, Math.floor(Math.min(corners.tl.x, corners.bl.x) * ds)) : Math.floor(dw * 0.15);
      const x1 = corners ? Math.min(dw - 4, Math.ceil(Math.max(corners.tr.x, corners.br.x) * ds)) : Math.floor(dw * 0.85);
      const y0 = corners ? Math.max(4, Math.floor(Math.min(corners.tl.y, corners.tr.y) * ds)) : Math.floor(dh * 0.15);
      const y1 = corners ? Math.min(dh - 4, Math.ceil(Math.max(corners.bl.y, corners.br.y) * ds)) : Math.floor(dh * 0.85);
      let sum = 0, cnt = 0;
      for (let y = y0; y < y1; y += 3) {
        const row = y * dw;
        for (let x = x0; x < x1; x += 3) {
          const i = (row + x) << 2;
          const g = d[i + 1];
          const gx = Math.abs(g - d[i + 5]);
          const gy = Math.abs(g - d[((y + 1) * dw + x) << 2 | 1]);
          sum += gx + gy;
          cnt++;
        }
      }
      return cnt ? (sum / cnt) : 0;
    } catch (e) { return 0; }
  }

  // ===================================================================
  // 5. HOMOGRAPHY & DUỖI PHẲNG PHIẾU A4
  // ===================================================================
  function solveHomography(dst, src) {
    const M = [];
    for (let i = 0; i < 4; i++) {
      const [xd, yd] = dst[i], [xs, ys] = src[i];
      M.push([xd, yd, 1, 0, 0, 0, -xs * xd, -xs * yd, xs]);
      M.push([0, 0, 0, xd, yd, 1, -ys * xd, -ys * yd, ys]);
    }
    for (let c = 0; c < 8; c++) {
      let mr = c;
      for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[mr][c])) mr = r;
      [M[c], M[mr]] = [M[mr], M[c]];
      const piv = M[c][c];
      if (Math.abs(piv) < 1e-12) return null;
      for (let j = c; j <= 8; j++) M[c][j] /= piv;
      for (let r = 0; r < 8; r++) if (r !== c) { const f = M[r][c]; for (let j = c; j <= 8; j++) M[r][j] -= f * M[c][j]; }
    }
    return [M[0][8], M[1][8], M[2][8], M[3][8], M[4][8], M[5][8], M[6][8], M[7][8], 1];
  }

  function warpSheetToCanonical(srcCanvas, corners) {
    const C = NP.CV1239.LAYOUT.CORNERS;
    const H = solveHomography(
      [[C.tl.x * SCALE, C.tl.y * SCALE], [C.tr.x * SCALE, C.tr.y * SCALE], [C.bl.x * SCALE, C.bl.y * SCALE], [C.br.x * SCALE, C.br.y * SCALE]],
      [[corners.tl.x, corners.tl.y], [corners.tr.x, corners.tr.y], [corners.bl.x, corners.bl.y], [corners.br.x, corners.br.y]]
    );
    if (!H) throw new Error('Không tính được phép duỗi phối cảnh.');

    const srcImg = srcCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, srcCanvas.width, srcCanvas.height);
    const sd = srcImg.data, sw = srcImg.width, sh = srcImg.height;
    const { canvas: outC, ctx: outX, img: outI } = getCanvas('warpC', 'warpX', WARP_W, WARP_H, true);
    const od = outI.data, [h0, h1, h2, h3, h4, h5, h6, h7] = H;

    for (let y = 0; y < WARP_H; y++) {
      const h1y = h1 * y + h2, h4y = h4 * y + h5, h7y = h7 * y + 1, rO = y * WARP_W;
      for (let x = 0; x < WARP_W; x++) {
        const den = h6 * x + h7y, sx = (h0 * x + h1y) / den, sy = (h3 * x + h4y) / den, oI = (rO + x) << 2;
        if (sx >= 0 && sy >= 0 && sx < sw - 1 && sy < sh - 1) {
          const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, fx1 = 1 - fx, fy1 = 1 - fy;
          const w00 = fx1 * fy1, w10 = fx * fy1, w01 = fx1 * fy, w11 = fx * fy;
          const p00 = (y0 * sw + x0) << 2, p10 = p00 + 4, p01 = p00 + (sw << 2), p11 = p01 + 4;
          od[oI]     = sd[p00] * w00 + sd[p10] * w10 + sd[p01] * w01 + sd[p11] * w11;
          od[oI + 1] = sd[p00 + 1] * w00 + sd[p10 + 1] * w10 + sd[p01 + 1] * w01 + sd[p11 + 1] * w11;
          od[oI + 2] = sd[p00 + 2] * w00 + sd[p10 + 2] * w10 + sd[p01 + 2] * w01 + sd[p11 + 2] * w11;
          od[oI + 3] = 255;
        } else { od[oI] = od[oI + 1] = od[oI + 2] = od[oI + 3] = 255; }
      }
    }
    outX.putImageData(outI, 0, 0);
    return outC;
  }

  // ===================================================================
  // 6. LỚP KHÓA 3 & 4: VÂN TAY 16 MỐC NỘI BỘ + 8 VÙNG GIẤY TRẮNG + MẬT ĐỘ MỰC
  // ===================================================================
  function getSensitivityProfile(level = 'normal') {
    if (level === 'light') return { absFloor: 0.21, relGap: 0.10, dynBoost: 0.11, tfThr: 0.22 };
    if (level === 'strict') return { absFloor: 0.32, relGap: 0.13, dynBoost: 0.16, tfThr: 0.32 };
    return { absFloor: 0.25, relGap: 0.11, dynBoost: 0.13, tfThr: 0.26 };
  }

  function verifyStrictFiducial(rawInteg, w, h, ptX, ptY, searchPx = 24) {
    const ex = Math.round((ptX + 3.8) * SCALE), ey = Math.round((ptY + 3.8) * SCALE);
    let bestCore = 255, bDx = 0, bDy = 0;
    for (let dy = -searchPx; dy <= searchPx; dy += 2) {
      for (let dx = -searchPx; dx <= searchPx; dx += 2) {
        const m = boxMean(rawInteg, w, h, ex + dx - 5, ey + dy - 5, ex + dx + 5, ey + dy + 5);
        if (m < bestCore) { bestCore = m; bDx = dx; bDy = dy; }
      }
    }
    // Fine 1px refinement around coarse minimum
    const cDx = bDx, cDy = bDy;
    for (let dy = cDy - 2; dy <= cDy + 2; dy++) {
      for (let dx = cDx - 2; dx <= cDx + 2; dx++) {
        const m = boxMean(rawInteg, w, h, ex + dx - 5, ey + dy - 5, ex + dx + 5, ey + dy + 5);
        if (m < bestCore) { bestCore = m; bDx = dx; bDy = dy; }
      }
    }
    if (bestCore > 152) return { dx: 0, dy: 0, found: false, core: bestCore };

    const cx = ex + bDx, cy = ey + bDy;
    const sTop = boxMean(rawInteg, w, h, cx - 7, cy - 22, cx + 7, cy - 11);
    const sBot = boxMean(rawInteg, w, h, cx - 7, cy + 11, cx + 7, cy + 22);
    const sLft = boxMean(rawInteg, w, h, cx - 22, cy - 7, cx - 11, cy + 7);
    const sRgt = boxMean(rawInteg, w, h, cx + 11, cy - 7, cx + 22, cy + 7);

    const sides = [sTop, sBot, sLft, sRgt];
    const brightSides = sides.filter((s) => s >= 76 && (s - bestCore) >= 24).length;
    const avgSurr = (sTop + sBot + sLft + sRgt) * 0.25;
    const found = brightSides >= 3 && avgSurr >= 84 && (avgSurr - bestCore) >= 28;
    return found ? { dx: bDx, dy: bDy, found: true, core: bestCore } : { dx: 0, dy: 0, found: false, core: bestCore };
  }

  function lerpPt(a, b, t) {
    return { dx: a.dx + (b.dx - a.dx) * t, dy: a.dy + (b.dy - a.dy) * t };
  }

  function bilinearOffset(u, v, oTL, oTR, oBL, oBR) {
    const cu = Math.max(-0.25, Math.min(1.25, u));
    const cv = Math.max(-0.25, Math.min(1.25, v));
    const w00 = (1 - cu) * (1 - cv), w10 = cu * (1 - cv), w01 = (1 - cu) * cv, w11 = cu * cv;
    return {
      dx: w00 * oTL.dx + w10 * oTR.dx + w01 * oBL.dx + w11 * oBR.dx,
      dy: w00 * oTL.dy + w10 * oTR.dy + w01 * oBL.dy + w11 * oBR.dy
    };
  }

  function verifySheetFingerprint(rawGray, rawInteg, w, h) {
    // Dò đủ toàn bộ hệ 29 mốc (27 ô vuông nội bộ CV 1239 + 2 góc dưới) để khử 100% méo thấu kính góc rộng
    const ANCHORS = {
      // Vùng SBD & Mã đề
      t_l: [391.3, 93.7], t_r: [501.4, 93.7],
      tb_l: [391.3, 264.5], tb_r: [501.4, 264.5],
      // Hàng trên Phần I (y = 278.2) — 424.9 nội suy từ 293.4 & 556.5
      p1t_0: [30.1, 278.2], p1t_1: [161.7, 278.2], p1t_2: [293.4, 278.2], p1t_4: [556.5, 278.2],
      // Hàng dưới Phần I / trên Phần II (y = 453.6) — đủ cả 5 mốc
      p2t_0: [30.1, 453.6], p2t_1: [161.7, 453.6], p2t_2: [293.4, 453.6], p2t_3: [424.9, 453.6], p2t_4: [556.5, 453.6],
      // Hàng dưới Phần II / trên Phần III (y = 564.2) — đủ 9 mốc
      p3t_0: [30.1, 564.2], p3t_1: [117.8, 564.2], p3t_1b: [161.7, 564.2], p3t_2: [205.5, 564.2],
      p3t_3: [293.4, 564.2], p3t_4: [381.1, 564.2], p3t_4b: [424.9, 564.2], p3t_5: [468.8, 564.2], p3t_6: [556.5, 564.2],
      // Hàng dưới Phần III (y = 788.3) — 5 mốc giữa + 2 góc BL/BR
      p3b_0: [30.1, 788.3], p3b_1: [117.8, 788.3], p3b_2: [205.5, 788.3],
      p3b_3: [293.4, 788.3], p3b_4: [381.1, 788.3], p3b_5: [468.8, 788.3], p3b_6: [556.5, 788.3]
    };

    const raw = {};
    let totalFound = 0;
    Object.keys(ANCHORS).forEach((k) => {
      const [px, py] = ANCHORS[k];
      const r = verifyStrictFiducial(rawInteg, w, h, px, py, 24);
      raw[k] = r;
      if (r.found) totalFound++;
    });

    const avgFromKeys = (keys) => {
      const ok = keys.map((k) => raw[k]).filter((o) => o && o.found);
      if (!ok.length) return { dx: 0, dy: 0 };
      return {
        dx: ok.reduce((a, b) => a + b.dx, 0) / ok.length,
        dy: ok.reduce((a, b) => a + b.dy, 0) / ok.length
      };
    };

    const zoneHits = {
      top: ['t_l', 't_r', 'tb_l', 'tb_r'].filter((k) => raw[k].found).length,
      p1: ['p1t_0', 'p1t_1', 'p1t_2', 'p1t_4'].filter((k) => raw[k].found).length,
      p2: ['p2t_0', 'p2t_1', 'p2t_2', 'p2t_3', 'p2t_4'].filter((k) => raw[k].found).length,
      p3: ['p3t_0', 'p3t_1', 'p3t_2', 'p3t_3', 'p3t_4', 'p3t_5', 'p3t_6', 'p3b_1', 'p3b_2', 'p3b_3', 'p3b_4', 'p3b_5'].filter((k) => raw[k].found).length
    };

    const offTop = avgFromKeys(['t_l', 't_r', 'tb_l', 'tb_r']);
    const offP1 = avgFromKeys(['p1t_0', 'p1t_1', 'p1t_2', 'p1t_4', 'p2t_0', 'p2t_1', 'p2t_2', 'p2t_3', 'p2t_4']);
    const offP2 = avgFromKeys(['p2t_0', 'p2t_1', 'p2t_2', 'p2t_3', 'p2t_4', 'p3t_0', 'p3t_1b', 'p3t_3', 'p3t_4b', 'p3t_6']);
    const offP3 = avgFromKeys(['p3t_0', 'p3t_1', 'p3t_2', 'p3t_3', 'p3t_4', 'p3t_5', 'p3t_6', 'p3b_1', 'p3b_2', 'p3b_3', 'p3b_4', 'p3b_5']);

    // Điền mịn các mốc bị mờ/che bằng nội suy từ hàng xóm kế cận (không bao giờ rơi về 0 giả)
    const fillRow = (keys, xs, fallback) => {
      const out = keys.map((k) => (raw[k] && raw[k].found ? { dx: raw[k].dx, dy: raw[k].dy, ok: true } : null));
      for (let i = 0; i < out.length; i++) {
        if (out[i]) continue;
        let li = -1, ri = -1;
        for (let j = i - 1; j >= 0; j--) if (out[j]?.ok) { li = j; break; }
        for (let j = i + 1; j < out.length; j++) if (out[j]?.ok) { ri = j; break; }
        if (li >= 0 && ri >= 0) {
          const t = (xs[i] - xs[li]) / Math.max(1, xs[ri] - xs[li]);
          out[i] = lerpPt(out[li], out[ri], t);
        } else if (li >= 0) out[i] = { dx: out[li].dx, dy: out[li].dy };
        else if (ri >= 0) out[i] = { dx: out[ri].dx, dy: out[ri].dy };
        else out[i] = { dx: fallback.dx, dy: fallback.dy };
      }
      return out;
    };

    const gTop = fillRow(['t_l', 't_r'], [395.1, 505.2], offTop);
    const gTopB = fillRow(['tb_l', 'tb_r'], [395.1, 505.2], offTop);
    const p1TopRaw = fillRow(['p1t_0', 'p1t_1', 'p1t_2', 'p1t_4'], [33.9, 165.5, 297.2, 560.3], offP1);
    const p1Top5 = [p1TopRaw[0], p1TopRaw[1], p1TopRaw[2], lerpPt(p1TopRaw[2], p1TopRaw[3], 0.5), p1TopRaw[3]];
    const p2Top5 = fillRow(['p2t_0', 'p2t_1', 'p2t_2', 'p2t_3', 'p2t_4'], [33.9, 165.5, 297.2, 428.7, 560.3], offP2);
    const p2Bot5 = fillRow(['p3t_0', 'p3t_1b', 'p3t_3', 'p3t_4b', 'p3t_6'], [33.9, 165.5, 297.2, 428.7, 560.3], offP2);
    const p3Top7 = fillRow(['p3t_0', 'p3t_1', 'p3t_2', 'p3t_3', 'p3t_4', 'p3t_5', 'p3t_6'], [33.9, 121.6, 209.3, 297.2, 384.9, 472.6, 560.3], offP3);
    const p3Bot7 = fillRow(['p3b_0', 'p3b_1', 'p3b_2', 'p3b_3', 'p3b_4', 'p3b_5', 'p3b_6'], [33.9, 121.6, 209.3, 297.2, 384.9, 472.6, 560.3], offP3);

    const localGrid = {
      top: { tl: gTop[0], tr: gTop[1], bl: gTopB[0], br: gTopB[1], p1r: p1Top5[4] },
      p1X: [33.9, 165.5, 297.2, 428.7, 560.3], p1Top5, p2Top5,
      p2Bot5,
      p3X: [33.9, 121.6, 209.3, 297.2, 384.9, 472.6, 560.3], p3Top7, p3Bot7
    };

    const WHITE_PATCHES = [
      [56, 130, 124, 166], [56, 206, 124, 244], [55, 270, 350, 276],
      [161, 310, 169, 435], [293, 310, 300, 435], [425, 310, 432, 435],
      [55, 458, 540, 463], [55, 795, 540, 801]
    ];
    let whitePass = 0;
    for (const [x1, y1, x2, y2] of WHITE_PATCHES) {
      const lum = boxMean(rawInteg, w, h, x1 * SCALE, y1 * SCALE, x2 * SCALE, y2 * SCALE);
      if (lum >= 82) whitePass++;
    }

    let darkPx = 0, totalSamp = 0;
    for (let y = 110; y < h - 110; y += 6) {
      const row = y * w;
      for (let x = 70; x < w - 70; x += 6) {
        totalSamp++;
        if (rawGray[row + x] < 115) darkPx++;
      }
    }
    const inkRatio = darkPx / Math.max(1, totalSamp);
    const inkOk = inkRatio >= 0.022 && inkRatio <= 0.40;

    const allZonesOk = zoneHits.top >= 2 && zoneHits.p1 >= 2 && zoneHits.p2 >= 2 && zoneHits.p3 >= 4;
    const isAuthenticSheet = totalFound >= 13 && allZonesOk && whitePass >= 5 && inkOk;

    return {
      isAuthenticSheet,
      verifiedAnchors: totalFound,
      totalAnchorsChecked: 29,
      zoneHits,
      whitePass,
      inkRatio,
      localGrid,
      offsets: {
        offTop: { dx: Math.round(offTop.dx), dy: Math.round(offTop.dy) },
        offP1: { dx: Math.round(offP1.dx), dy: Math.round(offP1.dy) },
        offP2: { dx: Math.round(offP2.dx), dy: Math.round(offP2.dy) },
        offP3: { dx: Math.round(offP3.dx), dy: Math.round(offP3.dy) }
      }
    };
  }

  function getLocalOffset(fp, zone, subIdx, xPt, yPt) {
    const g = fp && fp.localGrid;
    if (!g) {
      const off = fp?.offsets || {};
      if (zone === 'top' || zone === 'sbd' || zone === 'code') return off.offTop || { dx: 0, dy: 0 };
      if (zone === 'p1') return off.offP1 || { dx: 0, dy: 0 };
      if (zone === 'p2') return off.offP2 || { dx: 0, dy: 0 };
      return off.offP3 || { dx: 0, dy: 0 };
    }
    if (zone === 'sbd') {
      const u = (xPt - 395.1) / (505.2 - 395.1);
      const v = (yPt - 97.5) / (268.3 - 97.5);
      return bilinearOffset(u, v, g.top.tl, g.top.tr, g.top.bl, g.top.br);
    }
    if (zone === 'code') {
      const u = (xPt - 505.2) / (560.3 - 505.2);
      const v = (yPt - 97.5) / (268.3 - 97.5);
      const rTop = { dx: g.top.tr.dx + (g.top.p1r.dx - g.top.br.dx) * 0.65, dy: g.top.tr.dy };
      return bilinearOffset(u, v, g.top.tr, rTop, g.top.br, g.top.p1r);
    }
    if (zone === 'p1') {
      const b = Math.max(0, Math.min(3, subIdx | 0));
      const u = (xPt - g.p1X[b]) / (g.p1X[b + 1] - g.p1X[b]);
      const v = (yPt - 282.0) / (457.4 - 282.0);
      return bilinearOffset(u, v, g.p1Top5[b], g.p1Top5[b + 1], g.p2Top5[b], g.p2Top5[b + 1]);
    }
    if (zone === 'p2') {
      const pair = Math.max(0, Math.min(3, subIdx | 0));
      const u = (xPt - g.p1X[pair]) / (g.p1X[pair + 1] - g.p1X[pair]);
      const v = (yPt - 457.4) / (568.0 - 457.4);
      return bilinearOffset(u, v, g.p2Top5[pair], g.p2Top5[pair + 1], g.p2Bot5[pair], g.p2Bot5[pair + 1]);
    }
    // Phần III: mỗi câu 1..6 nằm trọn trong 4 mốc riêng của chính câu đó!
    const qi = Math.max(0, Math.min(5, subIdx | 0));
    const u = (xPt - g.p3X[qi]) / (g.p3X[qi + 1] - g.p3X[qi]);
    const v = (yPt - 568.0) / (792.1 - 568.0);
    return bilinearOffset(u, v, g.p3Top7[qi], g.p3Top7[qi + 1], g.p3Bot7[qi], g.p3Bot7[qi + 1]);
  }

  function sampleBubble(gray, integ, w, h, cxPt, cyPt, rPt, dx = 0, dy = 0) {
    const cx = cxPt * SCALE + dx, cy = cyPt * SCALE + dy, rIn = Math.max(3.4, rPt * SCALE * 0.76), rSq = rIn * rIn;
    const bg = boxMean(integ, w, h, cx - rPt * SCALE * 3.2, cy - rPt * SCALE * 3.2, cx + rPt * SCALE * 3.2, cy + rPt * SCALE * 3.2);
    const thr = Math.max(46, bg * 0.78);
    let tot = 0, dk = 0, sumD = 0;
    const x0 = Math.max(0, Math.floor(cx - rIn)), x1 = Math.min(w - 1, Math.ceil(cx + rIn));
    const y0 = Math.max(0, Math.floor(cy - rIn)), y1 = Math.min(h - 1, Math.ceil(cy + rIn));
    for (let y = y0; y <= y1; y++) {
      const dy2 = (y - cy) * (y - cy), row = y * w;
      for (let x = x0; x <= x1; x++) {
        if ((x - cx) * (x - cx) + dy2 <= rSq) {
          tot++; const v = gray[row + x];
          if (v < thr) dk++;
          sumD += Math.max(0, bg - v);
        }
      }
    }
    return tot ? (dk / tot) * 0.65 + Math.min(1, (sumD / tot) / 112) * 0.35 : 0;
  }

  function pickShaded(scores, absFloor = 0.25, relGap = 0.11, dynBoost = 0.13) {
    const rk = scores.map((s, idx) => ({ s, idx })).sort((a, b) => b.s - a.s);
    if (!rk.length) return { idx: -1, multi: false, shaded: [], top: 0, faint: false };
    const top = rk[0];
    const lowStart = Math.max(1, Math.floor(rk.length * 0.5));
    let lowSum = 0, lowCnt = 0;
    for (let i = lowStart; i < rk.length; i++) { lowSum += rk[i].s; lowCnt++; }
    const base = lowCnt > 0 ? (lowSum / lowCnt) : 0;
    const thr = Math.max(absFloor * 0.90, base + dynBoost);
    const second = rk[1] ? rk[1].s : 0;
    const margin = top.s - base;
    if (top.s < thr) {
      const isFaintBlank = (margin >= dynBoost * 0.62 && top.s >= absFloor * 0.66 && (top.s - second) >= relGap * 0.65);
      return { idx: -1, multi: false, shaded: [], top: top.s, faint: isFaintBlank };
    }
    // Giữ trọn ưu thế phân biệt tô đậm vs vết tẩy mờ: chỉ coi là tô đúp khi ô thứ 2 cũng thật sự đậm (>= 76% ô đậm nhất)
    const shaded = rk.filter((r) => r.s >= thr && (r.idx === top.idx || (r.s >= top.s * 0.76 && (top.s - r.s) < relGap * 1.32))).map((r) => r.idx);
    const isBorderline = (shaded.length === 1 && top.s < thr + 0.055 && (top.s - second) < relGap * 1.10);
    return { idx: top.idx, multi: shaded.length > 1, shaded, top: top.s, faint: isBorderline };
  }

  function calcMaxScores(structure = {}) {
    const p1c = Math.min(40, Math.max(0, Number(structure.p1_count ?? 12)));
    const p1p = Number(structure.p1_pts ?? 0.25);
    const p2c = Math.min(8, Math.max(0, Number(structure.p2_count ?? 2)));
    const p2s = Array.isArray(structure.p2_scale) && structure.p2_scale.length === 4 ? structure.p2_scale.map(Number) : [0.1, 0.25, 0.5, 1.0];
    const p3c = Math.min(6, Math.max(0, Number(structure.p3_count ?? 4)));
    const p3p = Number(structure.p3_pts ?? 0.5);
    const r2 = (n) => Math.round(n * 100) / 100;
    const maxP1 = r2(p1c * p1p);
    const maxP2 = r2(p2c * (p2s[3] || 1.0));
    const maxP3 = r2(p3c * p3p);
    const maxTN = r2(maxP1 + maxP2 + maxP3);
    const maxP4 = structure.p4_max !== undefined ? Math.max(0, r2(Number(structure.p4_max) || 0)) : Math.max(0, r2(10 - maxTN));
    const hasEssay = maxTN > 0 && maxTN < 9.95 && maxP4 > 0.05;
    return { maxP1, maxP2, maxP3, maxTN, maxP4, hasEssay, maxAll: r2(maxTN + maxP4) || 10 };
  }

  function cloneCanvas(src) {
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    return c;
  }

  function cropExamCodeDataUrl(warpedCanvas) {
    const cw = Math.round(56 * SCALE), ch = Math.round(44 * SCALE);
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    c.getContext('2d').drawImage(warpedCanvas, Math.round(508 * SCALE), Math.round(70 * SCALE), cw, ch, 0, 0, cw, ch);
    return c.toDataURL('image/jpeg', 0.85);
  }

  function extractRawScores(warpedCanvas, structure = {}) {
    const L = NP.CV1239.LAYOUT;
    const { gray, rawGray, integral, rawIntegral, w, h } = buildGrayIntegral(
      warpedCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, WARP_W, WARP_H),
      'bubble'
    );
    const fp = verifySheetFingerprint(rawGray, rawIntegral, w, h);
    const p1Cnt = Math.min(40, Math.max(0, Number(structure.p1_count ?? 12)));
    const p2Cnt = Math.min(8, Math.max(0, Number(structure.p2_count ?? 2)));
    const p3Cnt = Math.min(6, Math.max(0, Number(structure.p3_count ?? 4)));

    const sbdS = L.SBD.colsX.map((cx) => L.SBD.rowsY.map((cy) => {
      const o = getLocalOffset(fp, 'sbd', 0, cx, cy);
      return sampleBubble(gray, integral, w, h, cx, cy, L.SBD.r, o.dx, o.dy);
    }));
    const codeS = L.EXAM_CODE.colsX.map((cx) => L.EXAM_CODE.rowsY.map((cy) => {
      const o = getLocalOffset(fp, 'code', 0, cx, cy);
      return sampleBubble(gray, integral, w, h, cx, cy, L.EXAM_CODE.r, o.dx, o.dy);
    }));
    const p1S = [];
    for (let q = 1; q <= p1Cnt; q++) {
      const bIdx = Math.floor((q - 1) / 10), cols = L.P1.blocksX[bIdx], cy = L.P1.rowsY[(q - 1) % 10];
      p1S.push(cols.map((cx) => {
        const o = getLocalOffset(fp, 'p1', bIdx, cx, cy);
        return sampleBubble(gray, integral, w, h, cx, cy, L.P1.r, o.dx, o.dy);
      }));
    }
    const p2S = [];
    for (let q = 1; q <= p2Cnt; q++) {
      const pairIdx = Math.floor((q - 1) / 2), [xT, xF] = L.P2.questionsX[q - 1];
      p2S.push(L.P2.rowsY.map((cy) => {
        const oT = getLocalOffset(fp, 'p2', pairIdx, xT, cy);
        const oF = getLocalOffset(fp, 'p2', pairIdx, xF, cy);
        return [
          sampleBubble(gray, integral, w, h, xT, cy, L.P2.r, oT.dx, oT.dy),
          sampleBubble(gray, integral, w, h, xF, cy, L.P2.r, oF.dx, oF.dy)
        ];
      }));
    }
    const p3S = [];
    for (let q = 1; q <= p3Cnt; q++) {
      const cols = L.P3.questionsX[q - 1];
      p3S.push(cols.map((cx, ci) => L.P3.colValidRowIdx[ci].map((ri) => {
        const cy = L.P3.rowsY[ri];
        const o = getLocalOffset(fp, 'p3', q - 1, cx, cy);
        return sampleBubble(gray, integral, w, h, cx, cy, L.P3.r, o.dx, o.dy);
      })));
    }
    return { fp, sbdS, codeS, p1S, p2S, p3S, p1Cnt, p2Cnt, p3Cnt };
  }

  function analyzeP3Slots(slots, strict = true) {
    const filledIdx = [];
    for (let i = 0; i < slots.length; i++) if (slots[i]) filledIdx.push(i);
    if (!filledIdx.length) return { val: '', display: '', formatError: '' };
    const first = filledIdx[0], last = filledIdx[filledIdx.length - 1];
    let hasGap = false;
    for (let i = first; i <= last; i++) if (!slots[i]) { hasGap = true; break; }
    const leadingBlank = first > 0;
    const rawCompact = filledIdx.map((i) => slots[i]).join('');
    let display = '';
    for (let i = 0; i <= last; i++) display += slots[i] ? slots[i] : '_';

    // Kiểm tra cú pháp toán học: nhiều dấu phẩy, dấu phẩy đứng đầu/cuối, dấu trừ không ở vị trí đầu
    const commaCount = (rawCompact.match(/,/g) || []).length;
    const badSyntax = commaCount > 1 || rawCompact.startsWith(',') || rawCompact.endsWith(',') || (rawCompact.includes('-') && rawCompact.indexOf('-') !== 0) || rawCompact === '-' || rawCompact === '-,';

    if (strict && (hasGap || leadingBlank || badSyntax)) {
      const errType = hasGap ? 'gap' : (leadingBlank ? 'offset' : 'syntax');
      return { val: display, display, formatError: errType };
    }
    return { val: rawCompact, display: rawCompact, formatError: '' };
  }

  function readAllFields(warpedCanvas, structure = {}, sensitivity = 'normal', extraWarpedCanvases = null) {
    const L = NP.CV1239.LAYOUT, prof = getSensitivityProfile(sensitivity);
    const primary = extractRawScores(warpedCanvas, structure);
    const frames = [primary];
    if (Array.isArray(extraWarpedCanvases) && extraWarpedCanvases.length) {
      for (const ew of extraWarpedCanvases) {
        if (!ew) continue;
        try {
          const ex = extractRawScores(ew, structure);
          if (ex.fp.isAuthenticSheet && ex.fp.verifiedAnchors >= 15) frames.push(ex);
        } catch (e) {}
      }
    }
    const nF = frames.length;
    const avgArr = (getter) => {
      const base = getter(frames[0]);
      if (nF === 1) return base;
      return base.map((v, i) => { let sum = v; for (let f = 1; f < nF; f++) sum += (getter(frames[f])[i] || 0); return sum / nF; });
    };

    const fp = primary.fp, { p1Cnt, p2Cnt, p3Cnt } = primary;
    const faintAlerts = [];

    let sbd = '', sbdPattern = '', sbdDigits = 0, sbdMulti = false;
    const sbdCols = [];
    for (let ci = 0; ci < L.SBD.colsX.length; ci++) {
      const pk = pickShaded(avgArr((fr) => fr.sbdS[ci]), prof.absFloor + 0.01, prof.relGap, prof.dynBoost);
      sbdCols.push(pk.idx);
      if (pk.multi) sbdMulti = true;
      if (pk.idx >= 0) { sbd += String(pk.idx); sbdPattern += String(pk.idx); sbdDigits++; } else sbdPattern += '?';
    }

    let examCode = '', codeDigits = 0, codeMulti = false;
    const codeCols = [];
    for (let ci = 0; ci < L.EXAM_CODE.colsX.length; ci++) {
      const pk = pickShaded(avgArr((fr) => fr.codeS[ci]), prof.absFloor + 0.01, prof.relGap, prof.dynBoost);
      codeCols.push(pk.idx);
      if (pk.multi) codeMulti = true;
      if (pk.idx >= 0) { examCode += String(pk.idx); codeDigits++; } else examCode += '0';
    }
    if (codeDigits === 0) examCode = '0000';

    const p1 = {}, p1Shaded = {}, letters = ['A', 'B', 'C', 'D'];
    for (let q = 1; q <= p1Cnt; q++) {
      const pk = pickShaded(avgArr((fr) => fr.p1S[q - 1]), prof.absFloor, prof.relGap, prof.dynBoost);
      p1Shaded[String(q)] = pk.shaded;
      p1[String(q)] = pk.idx < 0 ? '' : (pk.multi ? 'MULTI' : letters[pk.idx]);
      if (pk.faint) faintAlerts.push(`I.C${q}`);
    }

    const p2 = {}, subL = ['a', 'b', 'c', 'd'];
    for (let q = 1; q <= p2Cnt; q++) {
      const obj = {};
      subL.forEach((sub, ri) => {
        const pair = avgArr((fr) => fr.p2S[q - 1][ri]);
        const sT = pair[0], sF = pair[1];
        if (sT < prof.tfThr && sF < prof.tfThr) {
          obj[sub] = null;
          if (Math.max(sT, sF) >= prof.tfThr * 0.78 && Math.abs(sT - sF) >= 0.07) faintAlerts.push(`II.C${q}${sub}`);
        } else if (sT >= prof.tfThr && sF >= prof.tfThr && Math.abs(sT - sF) < 0.13) obj[sub] = 'MULTI';
        else obj[sub] = sT >= sF;
      });
      p2[String(q)] = obj;
    }

    const strictP3 = structure.p3_strict !== false;
    const p3 = {}, p3Cols = {}, p3FormatErrors = {};
    for (let q = 1; q <= p3Cnt; q++) {
      const colInfo = [], slots = [];
      let hasMulti = false, qFaint = false;
      for (let ci = 0; ci < L.P3.questionsX[q - 1].length; ci++) {
        const vRows = L.P3.colValidRowIdx[ci];
        const pk = pickShaded(avgArr((fr) => fr.p3S[q - 1][ci]), prof.absFloor + 0.01, prof.relGap, prof.dynBoost);
        colInfo.push({ multi: pk.multi, rows: pk.shaded.map((k) => vRows[k]), row: pk.idx >= 0 ? vRows[pk.idx] : -1 });
        if (pk.multi) { hasMulti = true; slots.push('?'); }
        else if (pk.idx >= 0) slots.push(L.P3.rowLabels[vRows[pk.idx]]);
        else slots.push('');
        if (pk.faint) qFaint = true;
      }
      if (qFaint) faintAlerts.push(`III.C${q}`);
      p3Cols[String(q)] = colInfo;
      if (hasMulti) {
        p3[String(q)] = 'MULTI';
      } else {
        const chk = analyzeP3Slots(slots, strictP3);
        p3[String(q)] = chk.val;
        if (chk.formatError) p3FormatErrors[String(q)] = chk.formatError;
      }
    }

    const signature = `${examCode}|${sbdPattern}|${Object.values(p1).join('')}|${Object.values(p3).join(',')}`;
    return {
      sbd, sbdPattern, sbdDigits, sbdMulti, sbdCols,
      examCode, codeDigits, codeMulti, codeCols,
      p1, p1Shaded, p2, p3, p3Cols, p3FormatErrors,
      faintAlerts, framesVoted: nF,
      isAuthenticSheet: fp.isAuthenticSheet, verifiedAnchors: fp.verifiedAnchors,
      totalAnchorsChecked: fp.totalAnchorsChecked, fingerprint: fp, signature, offsets: fp.offsets
    };
  }

  // ===================================================================
  // 7. ĐỊNH DANH KÉP & CHẤM ĐIỂM CHUẨN (TÔ ĐÚP = 0Đ CẢ 3 PHẦN)
  // ===================================================================
  function getLast8(code) {
    const d = String(code || '').replace(/\D/g, '');
    return !d ? '' : (d.length >= 8 ? d.slice(-8) : d.padStart(8, '0'));
  }

  function matchStudentBySbd(sbdRaw, sbdPat, students = [], prefCls = null, idMode = 'auto') {
    if (NP.Roster?.matchCode) return NP.Roster.matchCode(sbdRaw, sbdPat, idMode || 'auto', prefCls, students);
    const clean = String(sbdRaw || '').replace(/\D/g, '');
    if (clean.length < 4 || !Array.isArray(students) || !students.length) {
      return { matched: null, matchedMode: '', confidence: 'none', ambiguous: false, suggestions: [] };
    }
    const check = (field, tag) => {
      const hits = students.filter((st) => {
        const v = field === 'sbd' ? String(st.exam_sbd || '').replace(/\D/g, '') : getLast8(st.vnedu_code);
        return v.length >= 6 && (clean.length === 8 ? v === clean : v.endsWith(clean));
      });
      if (hits.length === 1) return { matched: hits[0], matchedMode: tag, confidence: 'exact', ambiguous: false, suggestions: [] };
      if (hits.length > 1) return { matched: null, matchedMode: tag, confidence: 'duplicate', ambiguous: true, suggestions: hits.slice(0, 4) };
      return null;
    };
    if (idMode === 'sbd' || idMode === 'auto') { const r = check('sbd', 'sbd'); if (r) return r; }
    if (idMode === 'vnedu' || idMode === 'auto') { const r = check('vnedu', 'vnedu'); if (r) return r; }
    return { matched: null, matchedMode: '', confidence: 'none', ambiguous: false, suggestions: [] };
  }

  function normShortAns(s) {
    const c = String(s || '').trim().replace(/\s+/g, '').replace(/\./g, ',');
    if (!c) return '';
    const n = Number(c.replace(/,/g, '.'));
    return !isNaN(n) ? String(n) : c.toLowerCase();
  }

  function gradeScannedSheet(scanned, answerKeys = {}, structure = {}, forcedCode = '') {
    const p1Cnt = Math.min(40, Math.max(0, Number(structure.p1_count ?? 12)));
    const p1Pts = Number(structure.p1_pts ?? 0.25);
    const p2Cnt = Math.min(8, Math.max(0, Number(structure.p2_count ?? 2)));
    const p2Scale = Array.isArray(structure.p2_scale) && structure.p2_scale.length === 4 ? structure.p2_scale.map(Number) : [0.1, 0.25, 0.5, 1.0];
    const p3Cnt = Math.min(6, Math.max(0, Number(structure.p3_count ?? 4)));
    const p3Pts = Number(structure.p3_pts ?? 0.5);

    const codeUsed = forcedCode || scanned.examCode || '0000';
    const keyObj = answerKeys[codeUsed];
    const kP1 = keyObj?.p1 || {}, kP2 = keyObj?.p2 || {}, kP3 = keyObj?.p3 || {};

    let s1 = 0, c1 = 0, multiCount = 0;
    const p1Detail = {};
    for (let q = 1; q <= p1Cnt; q++) {
      const k = String(q), stu = scanned.p1?.[k] || '', ans = String(kP1[k] || '').toUpperCase();
      let st = 'blank';
      if (stu === 'MULTI') { st = 'multi'; multiCount++; }
      else if (stu) st = (ans && stu === ans) ? 'correct' : 'wrong';
      if (st === 'correct') { c1++; s1 += p1Pts; }
      p1Detail[k] = { stu, ans, status: st, shadedIndices: scanned.p1Shaded?.[k] || [] };
    }

    let s2 = 0;
    const p2Detail = {}, p2Sum = [], subL = ['a', 'b', 'c', 'd'];
    for (let q = 1; q <= p2Cnt; q++) {
      const k = String(q), sO = scanned.p2?.[k] || {}, aO = kP2[k] || {}, subs = {};
      let okSub = 0;
      subL.forEach((s) => {
        const sv = sO[s], av = aO[s];
        let st = 'blank';
        if (sv === 'MULTI') { st = 'multi'; multiCount++; }
        else if (sv === true || sv === false) st = (av !== undefined && sv === av) ? 'correct' : 'wrong';
        if (st === 'correct') okSub++;
        subs[s] = { stu: sv, ans: av, status: st };
      });
      const earned = okSub > 0 ? (p2Scale[okSub - 1] || 0) : 0;
      s2 += earned; p2Sum.push(`${okSub}/4`);
      p2Detail[k] = { subs, rightSub: okSub, earned };
    }

    let s3 = 0, c3 = 0, formatErrorCount = 0;
    const p3Detail = {};
    for (let q = 1; q <= p3Cnt; q++) {
      const k = String(q), stu = String(scanned.p3?.[k] || ''), ansRaw = String(kP3[k] || '');
      const fmtErr = scanned.p3FormatErrors?.[k] || (stu.includes('_') ? 'gap' : '');
      const acc = ansRaw.split('|').map(normShortAns).filter(Boolean);
      let st = 'blank';
      if (stu === 'MULTI') { st = 'multi'; multiCount++; }
      else if (fmtErr) { st = 'format_error'; formatErrorCount++; }
      else {
        const stuN = normShortAns(stu);
        if (stuN) st = acc.includes(stuN) ? 'correct' : 'wrong';
      }
      if (st === 'correct') { c3++; s3 += p3Pts; }
      p3Detail[k] = { stu, ans: ansRaw, status: st, formatError: fmtErr, cols: scanned.p3Cols?.[k] || [] };
    }

    const r2 = (n) => Math.round(n * 100) / 100;
    s1 = r2(s1); s2 = r2(s2); s3 = r2(s3);
    return {
      examCodeUsed: codeUsed, keyFound: !!keyObj,
      score_p1: s1, score_p2: s2, score_p3: s3, total_score: r2(s1 + s2 + s3),
      p1Correct: c1, p1Count: p1Cnt, p2Count: p2Cnt, p2SummaryText: p2Sum.join(' - '),
      p3Correct: c3, p3Count: p3Cnt, multiCount, formatErrorCount, p1Detail, p2Detail, p3Detail
    };
  }

  // ===================================================================
  // 8. VẼ TỜ BÀI CHẤM SẮC NÉT & BẢN TÁI DỰNG DỰ PHÒNG
  // ===================================================================
  function fmtVnNum(n) {
    const v = Math.round((Number(n) || 0) * 100) / 100;
    return String(v).replace('.', ',');
  }

  function renderAnnotatedSheet(warpedCanvas, scanned, graded, structure = {}, matchedStu = null, scoreP4 = 0) {
    const L = NP.CV1239.LAYOUT;
    const { canvas: c, ctx } = getCanvas('annC', 'annX', WARP_W, WARP_H, false);
    ctx.clearRect(0, 0, WARP_W, WARP_H);
    ctx.drawImage(warpedCanvas, 0, 0);

    const fp = scanned.fingerprint || { offsets: scanned.offsets || {} };
    const ringAt = (zone, subIdx, xPt, yPt, rPt, color, alpha = 0.09, lw = 4.4) => {
      const o = getLocalOffset(fp, zone, subIdx, xPt, yPt);
      const cx = xPt * SCALE + o.dx, cy = yPt * SCALE + o.dy, r = rPt * SCALE + 2.2;
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
      if (alpha > 0) { ctx.fillStyle = color; ctx.globalAlpha = alpha; ctx.fill(); ctx.globalAlpha = 1; }
      ctx.lineWidth = lw; ctx.strokeStyle = color; ctx.stroke(); ctx.restore();
    };
    const crossAt = (zone, subIdx, xPt, yPt, rPt, color = '#DC2626') => {
      const o = getLocalOffset(fp, zone, subIdx, xPt, yPt);
      const cx = xPt * SCALE + o.dx, cy = yPt * SCALE + o.dy, d = rPt * SCALE * 0.72;
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - d, cy - d); ctx.lineTo(cx + d, cy + d); ctx.moveTo(cx + d, cy - d); ctx.lineTo(cx - d, cy + d); ctx.stroke(); ctx.restore();
    };

    const G = '#16A34A', R = '#DC2626', Y = '#F59E0B', B = '#0284C7';

    (scanned.sbdCols || []).forEach((dg, ci) => {
      if (dg >= 0 && L.SBD.colsX[ci] !== undefined) ringAt('sbd', 0, L.SBD.colsX[ci], L.SBD.rowsY[dg], L.SBD.r, B, 0.12, 3.6);
    });
    (scanned.codeCols || []).forEach((dg, ci) => {
      if (dg >= 0 && L.EXAM_CODE.colsX[ci] !== undefined) ringAt('code', 0, L.EXAM_CODE.colsX[ci], L.EXAM_CODE.rowsY[dg], L.EXAM_CODE.r, graded.keyFound ? G : R, 0.12, 3.8);
    });

    const lets = ['A', 'B', 'C', 'D'];
    Object.keys(graded.p1Detail).forEach((qs) => {
      const q = Number(qs), bIdx = Math.floor((q - 1) / 10), d = graded.p1Detail[qs];
      const cols = L.P1.blocksX[bIdx], cy = L.P1.rowsY[(q - 1) % 10];
      const sI = lets.indexOf(d.stu), aI = lets.indexOf(d.ans);
      if (d.status === 'correct' && sI >= 0) ringAt('p1', bIdx, cols[sI], cy, L.P1.r, G);
      else if (d.status === 'multi') {
        (d.shadedIndices || []).forEach((mi) => { ringAt('p1', bIdx, cols[mi], cy, L.P1.r, R, 0.12, 4.2); crossAt('p1', bIdx, cols[mi], cy, L.P1.r, R); });
        if (aI >= 0) ringAt('p1', bIdx, cols[aI], cy, L.P1.r, Y, 0.14);
      } else {
        if (sI >= 0) ringAt('p1', bIdx, cols[sI], cy, L.P1.r, R, 0.10);
        if (aI >= 0) ringAt('p1', bIdx, cols[aI], cy, L.P1.r, Y, 0.14);
      }
    });

    const subL = ['a', 'b', 'c', 'd'];
    Object.keys(graded.p2Detail).forEach((qs) => {
      const q = Number(qs), pairIdx = Math.floor((q - 1) / 2), d = graded.p2Detail[qs], [xT, xF] = L.P2.questionsX[q - 1];
      subL.forEach((sub, ri) => {
        const sd = d.subs[sub], cy = L.P2.rowsY[ri];
        if (sd.status === 'correct') ringAt('p2', pairIdx, sd.stu ? xT : xF, cy, L.P2.r, G);
        else if (sd.status === 'multi') {
          ringAt('p2', pairIdx, xT, cy, L.P2.r, R, 0.12); crossAt('p2', pairIdx, xT, cy, L.P2.r, R);
          ringAt('p2', pairIdx, xF, cy, L.P2.r, R, 0.12); crossAt('p2', pairIdx, xF, cy, L.P2.r, R);
          if (sd.ans === true || sd.ans === false) ringAt('p2', pairIdx, sd.ans ? xT : xF, cy, L.P2.r, Y, 0.15);
        } else {
          if (sd.stu === true || sd.stu === false) ringAt('p2', pairIdx, sd.stu ? xT : xF, cy, L.P2.r, R, 0.10);
          if (sd.ans === true || sd.ans === false) ringAt('p2', pairIdx, sd.ans ? xT : xF, cy, L.P2.r, Y, 0.14);
        }
      });
    });

    const p3BoxX = [38.7, 124.6, 210.7, 296.6, 384.3, 472.1];
    Object.keys(graded.p3Detail).forEach((qs) => {
      const q = Number(qs), qi = q - 1, d = graded.p3Detail[qs], colsX = L.P3.questionsX[qi];
      const ans1 = String(d.ans || '').split('|')[0].trim().replace(/\./g, ',').slice(0, 4);
      if (colsX && Array.isArray(d.cols)) {
        colsX.forEach((cx, ci) => {
          const ciObj = d.cols[ci] || { multi: false, rows: [], row: -1 };
          const expR = ans1[ci] ? L.P3.rowLabels.indexOf(ans1[ci]) : -1;
          if (ciObj.multi) {
            (ciObj.rows || []).forEach((ri) => {
              if (L.P3.rowsY[ri] !== undefined) { ringAt('p3', qi, cx, L.P3.rowsY[ri], L.P3.r, R, 0.12, 4.0); crossAt('p3', qi, cx, L.P3.rowsY[ri], L.P3.r, R); }
            });
            if (expR >= 0) ringAt('p3', qi, cx, L.P3.rowsY[expR], L.P3.r, Y, 0.14, 4.0);
          } else if (d.status === 'format_error') {
            // Lỗi tô nhảy cột / lệch cột Phần III: khoanh vàng-đỏ rõ ràng giống chuẩn QM2025
            if (ciObj.row >= 0) {
              const matchExp = (expR >= 0 && ciObj.row === expR);
              ringAt('p3', qi, cx, L.P3.rowsY[ciObj.row], L.P3.r, matchExp ? G : Y, 0.18, 4.6);
              if (!matchExp) ringAt('p3', qi, cx, L.P3.rowsY[ciObj.row], L.P3.r - 1.1, R, 0, 2.2);
            }
            if (expR >= 0 && ciObj.row !== expR) {
              ringAt('p3', qi, cx, L.P3.rowsY[expR], L.P3.r, Y, 0.16, 4.4);
            }
          } else if (ciObj.row >= 0) {
            const ok = d.status === 'correct' || (expR >= 0 && ciObj.row === expR);
            ringAt('p3', qi, cx, L.P3.rowsY[ciObj.row], L.P3.r, ok ? G : R, 0.09, 4.2);
            if (!ok && expR >= 0) ringAt('p3', qi, cx, L.P3.rowsY[expR], L.P3.r, Y, 0.14, 4.0);
          } else if (d.status !== 'correct' && expR >= 0) {
            ringAt('p3', qi, cx, L.P3.rowsY[expR], L.P3.r, Y, 0.14, 4.0);
          }
        });
      }
      // Đặt nhãn kết quả Phần III vào dải trắng sạch y = 605.5pt..618pt (không che chữ "Câu 1..6" và không che ô '-')
      const oPill = getLocalOffset(fp, 'p3', qi, p3BoxX[qi] + 43, 610);
      const bx = p3BoxX[qi] * SCALE + oPill.dx + 6, by = 605.5 * SCALE + oPill.dy;
      const pillW = 158, pillH = 25;
      ctx.save();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = d.status === 'correct' ? G : (d.status === 'blank' ? Y : R);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, pillW, pillH, 5); else ctx.rect(bx, by, pillW, pillH);
      ctx.fill(); ctx.stroke();
      ctx.font = 'bold 16px Arial, sans-serif';
      ctx.fillStyle = d.status === 'correct' ? '#15803D' : (d.status === 'format_error' ? '#B91C1C' : '#18223A');
      const p3Txt = d.status === 'correct'
        ? `✓ ${d.stu}`
        : d.status === 'multi'
          ? `Tô đúp → ${ans1 || '?'}`
          : d.status === 'format_error'
            ? `Lệch cột: ${d.stu} → ${ans1 || '?'}`
            : `${d.stu || 'Trống'} → ${ans1 || '?'}`;
      // Co chữ tự động nếu nhãn dài
      let fsz = 16;
      while (fsz > 12 && ctx.measureText(p3Txt).width > pillW - 10) { fsz -= 1; ctx.font = `bold ${fsz}px Arial, sans-serif`; }
      ctx.fillText(p3Txt, bx + 6, by + 18);
      ctx.restore();
    });

    // ===================================================================
    // KHUNG ĐIỂM BÁN TRONG SUỐT GÓC TRÊN-TRÁI V5.2 (9 MỤC CHUYÊN NGHIỆP)
    // ===================================================================
    const maxInfo = calcMaxScores(structure);
    const p4 = Math.max(0, Number(scoreP4) || 0);
    const grand = Math.round((graded.total_score + p4) * 100) / 100;
    const denom = (maxInfo.hasEssay && p4 <= 0) ? maxInfo.maxTN : maxInfo.maxAll;
    const titleStr = (maxInfo.hasEssay && p4 <= 0) ? 'Phần trắc nghiệm' : 'Tổng điểm bài làm';
    const nm = matchedStu ? (matchedStu.full_name || matchedStu.student_full_name || '') : '';
    const cls = matchedStu ? (matchedStu.class_code || '') : '';
    const sbdShow = (matchedStu && matchedStu.exam_sbd) || scanned.sbd || 'Trống';
    const faintCnt = Array.isArray(scanned.faintAlerts) ? scanned.faintAlerts.length : 0;

    const scoreTxt = `${fmtVnNum(grand)}/${fmtVnNum(denom)}`;
    const codeTxt = `Mã đề: ${graded.examCodeUsed}`;
    const p1Txt = `Phần I: ${graded.p1Correct}/${graded.p1Count} (${fmtVnNum(graded.score_p1)} điểm)`;
    const p2Summary = String(graded.p2SummaryText || '0').replace(/;\s*/g, ' - ');
    const p2Txt = `Phần II: ${p2Summary} (${fmtVnNum(graded.score_p2)} điểm)`;
    const p3TxtLine = `Phần III: ${graded.p3Correct}/${graded.p3Count} (${fmtVnNum(graded.score_p3)} điểm)`;
    const p4TxtLine = p4 > 0 ? `Tự luận: ${fmtVnNum(p4)} điểm` : '';

    let warnLine = '';
    if (graded.multiCount > 0) warnLine = `⚠ ${graded.multiCount} ô tô đúp (0đ)`;
    else if (graded.formatErrorCount > 0) warnLine = `⚠ ${graded.formatErrorCount} câu Phần III tô lệch cột (0đ)`;
    else if (faintCnt > 0) warnLine = `⚠ Tô mờ: ${scanned.faintAlerts.slice(0, 3).join(', ')}`;

    const bx = 14, by = 14, bw = 386, padX = 16, indentX = 16;
    const innerW = bw - padX * 2;
    const subInnerW = innerW - indentX;

    const fitFont = (text, maxW, startSize, minSize, weight = 'bold') => {
      let sz = startSize;
      ctx.font = `${weight} ${sz}px Arial, sans-serif`;
      while (sz > minSize && ctx.measureText(text).width > maxW) {
        sz -= 1;
        ctx.font = `${weight} ${sz}px Arial, sans-serif`;
      }
      return sz;
    };

    const subLines = [];
    if (graded.p1Count > 0) subLines.push(p1Txt);
    if (graded.p2Count > 0) subLines.push(p2Txt);
    if (graded.p3Count > 0) subLines.push(p3TxtLine);
    if (p4TxtLine) subLines.push(p4TxtLine);

    const boxH = 18 + 30 + 42 + 33 + 33 + 26 + 52 + (subLines.length * 33) + (warnLine ? 30 : 0) + 16;

    ctx.save();
    // Nền trắng mờ bán trong suốt (84% đục / 16% trong suốt) nhìn lờ mờ khuôn phiếu dưới mà chữ vẫn tương phản AAA
    ctx.shadowColor = 'rgba(15, 23, 42, 0.20)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
    ctx.strokeStyle = '#0E7490';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, bw, boxH, 16); else ctx.rect(bx, by, bw, boxH);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();

    // Thanh nhấn màu tinh tế dọc mép trên bên trong
    ctx.fillStyle = 'rgba(14, 116, 144, 0.10)';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(bx + 2, by + 2, bw - 4, 42, [14, 14, 0, 0]); else ctx.rect(bx + 2, by + 2, bw - 4, 42);
    ctx.fill();

    // 1. Tiêu đề (Phần trắc nghiệm) — căn trái, 24px
    let cy = by + 32;
    ctx.fillStyle = '#0E7490';
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText(titleStr, bx + padX, cy);

    // 2. Họ tên học sinh — in đậm, căn trái, 32px (tự co mịn nếu tên quá dài để 0% rớt dòng)
    cy += 44;
    const nameShow = nm || 'Chưa khớp SBD';
    const nameSz = fitFont(nameShow, innerW, 32, 23, 'bold');
    ctx.fillStyle = nm ? '#0F172A' : '#B45309';
    ctx.font = `bold ${nameSz}px Arial, sans-serif`;
    ctx.fillText(nameShow, bx + padX, cy);

    // 3. Lớp — căn trái, 24px
    cy += 34;
    ctx.font = '24px Arial, sans-serif';
    ctx.fillStyle = '#334155';
    const lblClsW = ctx.measureText('Lớp: ').width;
    ctx.fillText('Lớp: ', bx + padX, cy);
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(cls || '—', bx + padX + lblClsW, cy);

    // 4. Số báo danh — căn trái, 24px
    cy += 33;
    ctx.font = '24px Arial, sans-serif';
    ctx.fillStyle = '#334155';
    const lblSbdW = ctx.measureText('SBD: ').width;
    ctx.fillText('SBD: ', bx + padX, cy);
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(sbdShow, bx + padX + lblSbdW, cy);

    // Đường kẻ ngang ngăn cách chuyên nghiệp
    cy += 16;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx + padX, cy); ctx.lineTo(bx + bw - padX, cy); ctx.stroke();
    ctx.strokeStyle = '#07A4B5';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(bx + padX, cy); ctx.lineTo(bx + padX + 76, cy); ctx.stroke();

    // 5 & 6. Số điểm (trái, 46px đậm đỏ thẫm) + Mã đề (phải, 24px, cùng dòng)
    cy += 50;
    ctx.font = 'bold 24px Arial, sans-serif';
    const codeW = ctx.measureText(codeTxt).width;
    const badgePadX = 10, badgeW = codeW + badgePadX * 2, badgeH = 34;
    const badgeX = bx + bw - padX - badgeW;
    const badgeY = cy - 28;
    ctx.fillStyle = 'rgba(254, 243, 199, 0.92)';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 8); else ctx.rect(badgeX, badgeY, badgeW, badgeH);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#92400E';
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText(codeTxt, badgeX + badgePadX, cy - 3);

    const maxScoreW = Math.max(120, badgeX - (bx + padX) - 10);
    const scSz = fitFont(scoreTxt, maxScoreW, 46, 34, 'bold');
    ctx.fillStyle = '#C81E1E';
    ctx.font = `bold ${scSz}px Arial, sans-serif`;
    ctx.fillText(scoreTxt, bx + padX, cy);

    // 7, 8, 9. Các mục con điểm từng phần (thụt vào 16px, vạch dọc nhấn mảnh, 24px, 0% rớt dòng)
    if (subLines.length) {
      const barTop = cy + 12;
      const barBot = cy + 12 + subLines.length * 33 - 6;
      ctx.fillStyle = '#07A4B5';
      ctx.fillRect(bx + padX + 4, barTop, 3.5, Math.max(20, barBot - barTop));

      subLines.forEach((rawLine) => {
        cy += 33;
        let ln = rawLine;
        let fz = fitFont(ln, subInnerW, 24, 20, 'bold');
        if (ctx.measureText(ln).width > subInnerW) {
          ln = ln.replace(/\s*điểm\)/g, 'đ)');
          fz = fitFont(ln, subInnerW, 22, 17, 'bold');
        }
        const colonIdx = ln.indexOf(':');
        if (colonIdx > 0) {
          const prefix = ln.slice(0, colonIdx + 1);
          const rest = ln.slice(colonIdx + 1);
          ctx.font = `bold ${fz}px Arial, sans-serif`;
          ctx.fillStyle = '#0F172A';
          ctx.fillText(prefix, bx + padX + indentX, cy);
          const pw = ctx.measureText(prefix).width;
          ctx.font = `600 ${fz}px Arial, sans-serif`;
          ctx.fillStyle = '#1E293B';
          ctx.fillText(rest, bx + padX + indentX + pw, cy);
        } else {
          ctx.font = `bold ${fz}px Arial, sans-serif`;
          ctx.fillStyle = '#1E293B';
          ctx.fillText(ln, bx + padX + indentX, cy);
        }
      });
    }

    if (warnLine) {
      cy += 30;
      const wSz = fitFont(warnLine, innerW, 20, 15, 'bold');
      ctx.fillStyle = (graded.multiCount > 0 || graded.formatErrorCount > 0) ? R : '#B45309';
      ctx.font = `bold ${wSz}px Arial, sans-serif`;
      ctx.fillText(warnLine, bx + padX, cy);
    }
    ctx.restore();

    // Cắt ảnh vùng tên thí sinh mở rộng lề trên/dưới (y=132..208pt) + bù nhẹ theo mốc đầu trang để 0% cắt cụt tên
    const offH = fp?.offsets?.offTop || { dx: 0, dy: 0 };
    const cropX0 = Math.max(0, Math.round(144 * SCALE + Math.max(-16, Math.min(16, offH.dx * 0.5))));
    const cropY0 = Math.max(0, Math.round(132 * SCALE + Math.max(-16, Math.min(16, offH.dy * 0.6))));
    const cropW = Math.min(WARP_W - cropX0, Math.round(240 * SCALE));
    const cropH = Math.min(WARP_H - cropY0, Math.round(76 * SCALE));
    const { canvas: cropC, ctx: cropX } = getCanvas('cropC', 'cropX', cropW, cropH, false);
    cropX.drawImage(warpedCanvas, cropX0, cropY0, cropW, cropH, 0, 0, cropW, cropH);

    return {
      sheetDataUrl: c.toDataURL('image/jpeg', 0.76),
      nameCropDataUrl: cropC.toDataURL('image/jpeg', 0.82)
    };
  }

  function buildFallbackSummarySheetDataUrl(rec, session) {
    const W = 950, H = 1344, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#FFF'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#07A4B5'; ctx.lineWidth = 4; ctx.strokeRect(24, 24, W - 48, H - 48);

    ctx.fillStyle = '#0E5A6D'; ctx.font = 'bold 28px Arial, sans-serif';
    ctx.fillText('PHIẾU KẾT QUẢ CHẤM TRẮC NGHIỆM', 48, 76);
    ctx.fillStyle = '#475569'; ctx.font = '18px Arial, sans-serif';
    ctx.fillText(`${NP.CONFIG.SCHOOL_NAME}  •  ${session?.title || ''}`, 48, 108);
    ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(48, 126); ctx.lineTo(W - 48, 126); ctx.stroke();

    const nm = rec.student_full_name || rec.student_name_manual || 'Chưa gắn tên học sinh';
    ctx.fillStyle = '#18223A'; ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText(`Học sinh: ${nm}${rec.class_code ? ` — Lớp ${rec.class_code}` : ''}`, 48, 168);
    ctx.font = '20px Arial, sans-serif';
    ctx.fillText(`SBD: ${rec.exam_sbd || rec.sbd_scanned || '—'}   |   Mã vnEdu: ${rec.vnedu_code || '—'}   |   Mã đề: ${rec.exam_code_scanned || '—'}`, 48, 202);
    const mxInfo = calcMaxScores(session?.structure_config || {});
    const recP4 = Number(rec.score_p4 || 0);
    const fbDenom = (mxInfo.hasEssay && recP4 <= 0) ? mxInfo.maxTN : mxInfo.maxAll;
    const fbTag = (mxInfo.hasEssay && recP4 <= 0) ? ' (Trắc nghiệm)' : '';
    ctx.fillStyle = '#D92D20'; ctx.font = 'bold 40px Arial, sans-serif';
    ctx.fillText(`TỔNG ĐIỂM: ${Number(rec.total_score || 0).toFixed(2)} / ${String(fbDenom).replace(/\.00$/, '')}${fbTag}`, 48, 260);
    ctx.fillStyle = '#058391'; ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText(`P1: ${rec.score_p1 ?? 0}đ  •  P2: ${rec.score_p2 ?? 0}đ  •  P3: ${rec.score_p3 ?? 0}đ  •  Tự luận: ${rec.score_p4 ?? 0}đ`, 48, 298);

    const ans = rec.answers_json || {}, kObj = session?.answer_keys?.[rec.exam_code_scanned] || { p1: {}, p2: {}, p3: {} };
    let y = 350;
    const p1Ks = Object.keys(ans.p1 || {}).sort((a, b) => Number(a) - Number(b));
    if (p1Ks.length) {
      ctx.fillStyle = '#0F172A'; ctx.font = 'bold 21px Arial, sans-serif'; ctx.fillText('PHẦN I — Trắc nghiệm nhiều lựa chọn', 48, y); y += 30;
      ctx.font = '17.5px Arial, sans-serif';
      p1Ks.forEach((q, i) => {
        const s = ans.p1[q] || '-', k = kObj.p1?.[q] || '?';
        ctx.fillStyle = s && s === k ? '#15803D' : '#DC2626';
        ctx.fillText(`C.${q}: ${s} (${k})`, 48 + (i % 4) * 215, y + Math.floor(i / 4) * 30);
      });
      y += Math.ceil(p1Ks.length / 4) * 30 + 30;
    }
    const p2Ks = Object.keys(ans.p2 || {}).sort((a, b) => Number(a) - Number(b));
    if (p2Ks.length) {
      ctx.fillStyle = '#0F172A'; ctx.font = 'bold 21px Arial, sans-serif'; ctx.fillText('PHẦN II — Trắc nghiệm Đúng / Sai', 48, y); y += 30;
      ctx.font = '17.5px Arial, sans-serif';
      const fmt = (o) => ['a', 'b', 'c', 'd'].map((s) => `${s}:${o?.[s] === true ? 'Đ' : o?.[s] === false ? 'S' : o?.[s] === 'MULTI' ? 'X' : '-'}`).join(' ');
      p2Ks.forEach((q) => { ctx.fillStyle = '#18223A'; ctx.fillText(`Câu ${q}: HS [${fmt(ans.p2[q])}]  |  ĐA [${fmt(kObj.p2?.[q])}]`, 48, y); y += 28; });
      y += 20;
    }
    const p3Ks = Object.keys(ans.p3 || {}).sort((a, b) => Number(a) - Number(b));
    if (p3Ks.length) {
      ctx.fillStyle = '#0F172A'; ctx.font = 'bold 21px Arial, sans-serif'; ctx.fillText('PHẦN III — Trả lời ngắn', 48, y); y += 30;
      ctx.font = '17.5px Arial, sans-serif';
      p3Ks.forEach((q, i) => { ctx.fillStyle = '#18223A'; ctx.fillText(`Câu ${q}: HS "${ans.p3[q] || 'Trống'}" | ĐA "${kObj.p3?.[q] || '?'}"`, 48 + (i % 2) * 430, y + Math.floor(i / 2) * 30); });
    }
    ctx.fillStyle = '#64748B'; ctx.font = 'italic 15px Arial, sans-serif';
    ctx.fillText('Hồ sơ lưu trữ điện tử — NGỌC PHÚ PHYSICS', 48, H - 44);
    return cv.toDataURL('image/jpeg', 0.80);
  }

  // ===================================================================
  // 9. QUY TRÌNH CHẤM TỔNG HỢP 6 LỚP KHÓA VÂN TAY PHIẾU THẬT
  // ===================================================================
  function processCanvas(srcCanvas, options = {}) {
    if (!NP.CV1239) throw new Error('Chưa tải bản đồ tọa độ mẫu phiếu.');
    let det = options.manualCorners
      ? { foundAll: true, confidence: 1, lighting: 'ok', corners: options.manualCorners }
      : detectFourCorners(srcCanvas, options.rois || null, options.hintCorners || null);
    if (!det.foundAll && options.hintCorners && options.hintCorners.tl && options.hintCorners.tr && options.hintCorners.bl && options.hintCorners.br) {
      det = { foundAll: true, confidence: 0.85, lighting: det.lighting || 'ok', corners: options.hintCorners, is3CornerLock: true };
    }

    if (!det.foundAll) {
      return { ok: false, reason: 'corners_not_found', foundCount: det.foundCount || 0, lighting: det.lighting || 'ok', corners: det.corners };
    }

    const warpedPooled = warpSheetToCanonical(srcCanvas, det.corners);
    const warpedCanvas = cloneCanvas(warpedPooled);

    const extraWarped = [];
    if (Array.isArray(options.extraCanvases) && options.extraCanvases.length) {
      for (const ec of options.extraCanvases) {
        try {
          const d2 = detectFourCorners(ec, options.rois || null, det.corners);
          if (d2.foundAll) extraWarped.push(cloneCanvas(warpSheetToCanonical(ec, d2.corners)));
        } catch (e) {}
      }
    }

    const scanned = readAllFields(warpedCanvas, options.structure || {}, options.sensitivity || 'normal', extraWarped);

    if (!options.manualCorners && !options.skipAnchorVerify && !scanned.isAuthenticSheet) {
      return {
        ok: false, reason: 'not_authentic_sheet', foundCount: 4, lighting: det.lighting || 'ok',
        corners: det.corners, verifiedAnchors: scanned.verifiedAnchors,
        totalAnchorsChecked: scanned.totalAnchorsChecked, fingerprint: scanned.fingerprint
      };
    }

    const pool = (Array.isArray(options.students) && options.students.length) ? options.students : (NP.Roster ? NP.Roster.getCombinedStudentsForOmr() : []);
    const studentMatch = pool.length
      ? matchStudentBySbd(scanned.sbd, scanned.sbdPattern, pool, options.preferredClassIds || null, options.idMode || 'auto')
      : { matched: null, matchedMode: '', confidence: 'none', ambiguous: false, suggestions: [] };

    const answerKeys = options.answerKeys || {};
    const graded = gradeScannedSheet(scanned, answerKeys, options.structure || {}, options.forcedExamCode || '');

    if (options.requireValidExamCode !== false && Object.keys(answerKeys).length > 0 && !graded.keyFound) {
      const nc = NP.CV1239.LAYOUT.NAME_CROP;
      const { canvas: cropC, ctx: cropX } = getCanvas('cropC', 'cropX', Math.round(nc.w * SCALE), Math.round(nc.h * SCALE), false);
      cropX.drawImage(warpedCanvas, nc.x * SCALE, nc.y * SCALE, nc.w * SCALE, nc.h * SCALE, 0, 0, cropC.width, cropC.height);
      return {
        ok: false, reason: 'invalid_exam_code', examCodeScanned: scanned.examCode,
        codeDigits: scanned.codeDigits, foundCount: 4, verifiedAnchors: scanned.verifiedAnchors,
        corners: det.corners, warpedCanvas, scanned, graded, studentMatch,
        codeCropDataUrl: cropExamCodeDataUrl(warpedCanvas),
        nameCropDataUrl: cropC.toDataURL('image/jpeg', 0.80)
      };
    }

    const images = renderAnnotatedSheet(warpedCanvas, scanned, graded, options.structure || {}, studentMatch.matched, 0);
    return {
      ok: true, lighting: det.lighting || 'ok', corners: det.corners,
      verifiedAnchors: scanned.verifiedAnchors, warpedCanvas, scanned, graded, studentMatch,
      sheetDataUrl: images.sheetDataUrl, nameCropDataUrl: images.nameCropDataUrl
    };
  }

  NP.OMR = {
    version: 'V6.4', calcMaxScores, measureCanvasSharpness, WARP_W, WARP_H, SCALE, ImageVault,
    listRearCameras, openRearCamera, stopCameraStream, toggleTorch, unlockAudio, playBeep, vibrateFeedback,
    acquireWakeLock, releaseWakeLock, getSensitivityProfile, createCornerStabilizer,
    detectFourCorners, warpSheetToCanonical, readAllFields, matchStudentBySbd,
    gradeScannedSheet, renderAnnotatedSheet, buildFallbackSummarySheetDataUrl, processCanvas
  };
})();
