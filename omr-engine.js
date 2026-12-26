// =====================================================================
// THẦY PHÚ VẬT LÝ — omr-engine.js (v3.6 — GLOBAL QUAD MATCHER PRO)
// Lõi Thị Giác Máy Tính OMR Chuẩn QM 2025 - CV 1239 (Tốc độ ~25ms/khung)
// Đột phá v3.6:
// - Chống ám màu giấy (giấy xanh/vàng/đèn yếu) bằng kênh Max-RGB + kéo giãn
//   tương phản phân vị p3..p97 & cân bằng trắng thích nghi khi đọc ô tô
// - Bắt chuẩn cả mốc vuông đen đặc lẫn mốc tròn Bullseye sát mép bàn tối
// - Quét đa ứng viên toàn khung hình (Top-8 mỗi góc) + Ghép tổ hợp tứ giác
//   khớp chuẩn tỷ lệ CV 1239 (1 : 1.410), tự dự phòng quét toàn ảnh khi lệch
// - Điều khiển Camera sau 1x, Flash, Wake Lock, Tiếng bíp iOS & SBD 8 số vnEdu
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const SCALE = 2; // 595 x 842 pt -> 1190 x 1684 px
  const WARP_W = 595 * SCALE;
  const WARP_H = 842 * SCALE;

  // Vùng đệm tái sử dụng chống nóng máy & tràn RAM
  const POOL = {
    detCanvas: null,
    detCtx: null,
    warpCanvas: null,
    warpCtx: null,
    warpImg: null,
    annotateCanvas: null,
    annotateCtx: null,
    cropCanvas: null,
    cropCtx: null,
    grayBuf: null,
    integralBuf: null,
    grayLen: 0,
    integralLen: 0
  };

  function getReusableBuffers(w, h) {
    const gLen = w * h;
    const iLen = (w + 1) * (h + 1);
    if (!POOL.grayBuf || POOL.grayLen < gLen) {
      POOL.grayBuf = new Uint8Array(gLen);
      POOL.grayLen = gLen;
    }
    if (!POOL.integralBuf || POOL.integralLen < iLen) {
      POOL.integralBuf = new Int32Array(iLen);
      POOL.integralLen = iLen;
    }
    return {
      gray: POOL.grayBuf.subarray(0, gLen),
      integral: POOL.integralBuf.subarray(0, iLen)
    };
  }

  function getDetCanvas(w, h) {
    if (!POOL.detCanvas) {
      POOL.detCanvas = document.createElement('canvas');
      POOL.detCtx = POOL.detCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (POOL.detCanvas.width !== w || POOL.detCanvas.height !== h) {
      POOL.detCanvas.width = w;
      POOL.detCanvas.height = h;
    }
    return { canvas: POOL.detCanvas, ctx: POOL.detCtx };
  }

  function getWarpCanvas() {
    if (!POOL.warpCanvas) {
      POOL.warpCanvas = document.createElement('canvas');
      POOL.warpCanvas.width = WARP_W;
      POOL.warpCanvas.height = WARP_H;
      POOL.warpCtx = POOL.warpCanvas.getContext('2d', { willReadFrequently: true });
      POOL.warpImg = POOL.warpCtx.createImageData(WARP_W, WARP_H);
    }
    return { canvas: POOL.warpCanvas, ctx: POOL.warpCtx, img: POOL.warpImg };
  }

  function getAnnotateCanvas() {
    if (!POOL.annotateCanvas) {
      POOL.annotateCanvas = document.createElement('canvas');
      POOL.annotateCanvas.width = WARP_W;
      POOL.annotateCanvas.height = WARP_H;
      POOL.annotateCtx = POOL.annotateCanvas.getContext('2d');
    }
    return { canvas: POOL.annotateCanvas, ctx: POOL.annotateCtx };
  }

  function getCropCanvas(w, h) {
    if (!POOL.cropCanvas) {
      POOL.cropCanvas = document.createElement('canvas');
      POOL.cropCtx = POOL.cropCanvas.getContext('2d');
    }
    if (POOL.cropCanvas.width !== w || POOL.cropCanvas.height !== h) {
      POOL.cropCanvas.width = w;
      POOL.cropCanvas.height = h;
    }
    return { canvas: POOL.cropCanvas, ctx: POOL.cropCtx };
  }

  // ===================================================================
  // 1. KHO ẢNH CỤC BỘ INDEXEDDB
  // ===================================================================
  const ImageVault = {
    DB_NAME: 'np_omr_images_v3',
    STORE: 'sheets',
    _dbPromise: null,

    open() {
      if (this._dbPromise) return this._dbPromise;
      this._dbPromise = new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error('Trình duyệt không hỗ trợ IndexedDB.'));
        const req = indexedDB.open(this.DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(this.STORE)) {
            db.createObjectStore(this.STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return this._dbPromise;
    },

    async put(id, sheetDataUrl, nameCropDataUrl) {
      try {
        const db = await this.open();
        return await new Promise((resolve, reject) => {
          const tx = db.transaction(this.STORE, 'readwrite');
          tx.objectStore(this.STORE).put({ id: String(id), sheetDataUrl, nameCropDataUrl, savedAt: Date.now() });
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        });
      } catch (e) { return false; }
    },

    async get(id) {
      try {
        const db = await this.open();
        return await new Promise((resolve) => {
          const tx = db.transaction(this.STORE, 'readonly');
          const req = tx.objectStore(this.STORE).get(String(id));
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        });
      } catch (e) { return null; }
    },

    async remove(id) {
      try {
        const db = await this.open();
        return await new Promise((resolve) => {
          const tx = db.transaction(this.STORE, 'readwrite');
          tx.objectStore(this.STORE).delete(String(id));
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        });
      } catch (e) { return false; }
    }
  };

  // ===================================================================
  // 2. ĐIỀU KHIỂN CAMERA SAU 1X, FLASH, WAKE LOCK, BÍP iOS & RUNG
  // ===================================================================
  let sharedAudioCtx = null;
  let wakeLockSentinel = null;

  function unlockAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      if (!sharedAudioCtx) sharedAudioCtx = new AC();
      if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume();
      const buf = sharedAudioCtx.createBuffer(1, 1, 22050);
      const src = sharedAudioCtx.createBufferSource();
      src.buffer = buf;
      src.connect(sharedAudioCtx.destination);
      src.start(0);
      return true;
    } catch (e) { return false; }
  }

  function playBeep(type = 'success') {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!sharedAudioCtx) sharedAudioCtx = new AC();
      if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume();

      const now = sharedAudioCtx.currentTime;
      const tone = (freq, startOffset, dur, gainVal = 0.22, wave = 'sine') => {
        const osc = sharedAudioCtx.createOscillator();
        const g = sharedAudioCtx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + startOffset);
        g.gain.setValueAtTime(0.001, now + startOffset);
        g.gain.exponentialRampToValueAtTime(gainVal, now + startOffset + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
        osc.connect(g);
        g.connect(sharedAudioCtx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + dur + 0.02);
      };

      if (type === 'success') {
        tone(1320, 0, 0.11, 0.24, 'sine');
        tone(1760, 0.09, 0.14, 0.22, 'sine');
      } else if (type === 'update') {
        tone(1046, 0, 0.09, 0.2, 'triangle');
        tone(1318, 0.08, 0.09, 0.2, 'triangle');
        tone(1568, 0.16, 0.12, 0.2, 'triangle');
      } else {
        tone(380, 0, 0.22, 0.22, 'sawtooth');
      }
    } catch (e) {}
  }

  function vibrateFeedback(pattern = 'success') {
    try {
      if (!navigator.vibrate) return;
      if (pattern === 'success') navigator.vibrate(65);
      else if (pattern === 'update') navigator.vibrate([45, 40, 65]);
      else navigator.vibrate([120, 60, 120]);
    } catch (e) {}
  }

  async function acquireWakeLock() {
    try {
      if (navigator.wakeLock && navigator.wakeLock.request) {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
        return true;
      }
    } catch (e) {}
    return false;
  }

  async function releaseWakeLock() {
    try {
      if (wakeLockSentinel) {
        await wakeLockSentinel.release();
        wakeLockSentinel = null;
      }
    } catch (e) {}
  }

  async function pickBestRearDeviceId() {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return null;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vids = devices.filter((d) => d.kind === 'videoinput');
      if (!vids.length) return null;
      const scored = vids.map((d) => {
        const lb = (d.label || '').toLowerCase();
        let score = 0;
        if (/back|rear|environment|sau/.test(lb)) score += 60;
        if (/front|user|selfie|trước|facetime/.test(lb)) score -= 120;
        if (/ultra|wide\s*0\.5|0\.5x|macro|tele|depth|tof|infrared/.test(lb)) score -= 35;
        if (/main|camera2 0|back camera$|rear camera$|wide(?!.*ultra)/.test(lb)) score += 25;
        return { id: d.deviceId, score };
      }).sort((a, b) => b.score - a.score);
      return scored[0] && scored[0].score > 0 ? scored[0].id : null;
    } catch (e) { return null; }
  }

  async function openRearCamera(videoEl, opts = {}) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Trình duyệt không hỗ trợ Camera (hãy mở bằng Chrome hoặc Safari qua HTTPS).');
    }
    const preferW = opts.width || 1920;
    const preferH = opts.height || 1080;
    const attempts = [];
    if (opts.deviceId) {
      attempts.push({ video: { deviceId: { exact: opts.deviceId }, width: { ideal: preferW }, height: { ideal: preferH } }, audio: false });
    } else {
      const bestRearId = await pickBestRearDeviceId();
      if (bestRearId) {
        attempts.push({ video: { deviceId: { exact: bestRearId }, width: { ideal: preferW }, height: { ideal: preferH } }, audio: false });
      }
      attempts.push({ video: { facingMode: { exact: 'environment' }, width: { ideal: preferW }, height: { ideal: preferH } }, audio: false });
      attempts.push({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      attempts.push({ video: true, audio: false });
    }

    let stream = null, lastErr = null;
    for (const c of attempts) {
      try { stream = await navigator.mediaDevices.getUserMedia(c); if (stream) break; }
      catch (err) { lastErr = err; }
    }
    if (!stream) throw lastErr || new Error('Không mở được Camera sau.');

    const track = stream.getVideoTracks()[0];
    if (track && typeof track.getCapabilities === 'function') {
      try {
        const caps = track.getCapabilities();
        if (caps.focusMode && caps.focusMode.includes('continuous')) {
          await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
        }
      } catch (e) {}
    }
    if (videoEl) {
      videoEl.setAttribute('playsinline', 'true');
      videoEl.setAttribute('autoplay', 'true');
      videoEl.muted = true;
      videoEl.srcObject = stream;
      await videoEl.play().catch(() => {});
    }
    await acquireWakeLock();
    return { stream, track };
  }

  function stopCameraStream(stream, videoEl) {
    try {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (videoEl) videoEl.srcObject = null;
    } catch (e) {}
    releaseWakeLock();
  }

  async function toggleTorch(stream, enable) {
    try {
      const track = stream && stream.getVideoTracks && stream.getVideoTracks()[0];
      if (!track || typeof track.getCapabilities !== 'function') return false;
      const caps = track.getCapabilities();
      if (!caps.torch) return false;
      await track.applyConstraints({ advanced: [{ torch: !!enable }] });
      return true;
    } catch (e) { return false; }
  }

  // ===================================================================
  // 3. TIỀN XỬ LÝ CHỐNG ÁM MÀU GIẤY (MAX-RGB & CÂN BẰNG TRẮNG THÍCH NGHI)
  // ===================================================================
  // Chế độ 'marker': dùng Max(R,G,B) + kéo giãn tương phản p3..p97
  // => Giấy xanh, giấy vàng, ánh đèn yếu đều sáng trắng ~255, mực đen ~0
  // Chế độ 'bubble': cân bằng trắng từng kênh R/G/B theo màu giấy thực tế
  // => Đọc chuẩn cả bút chì 2B lẫn bút bi xanh trên mọi màu giấy!
  function buildNormalizedGrayAndIntegral(imageData, mode = 'marker') {
    const { width: w, height: h, data } = imageData;
    const { gray, integral } = getReusableBuffers(w, h);
    const totalPx = w * h;

    if (mode === 'marker') {
      const hist = new Int32Array(256);
      for (let i = 0; i < totalPx; i++) {
        const p = i << 2;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        const v = r > g ? (r > b ? r : b) : (g > b ? g : b);
        gray[i] = v;
        hist[v]++;
      }

      // Tìm ngưỡng phân vị p3 và p97 để kéo giãn tương phản chuẩn hóa [0..255]
      const loTarget = Math.floor(totalPx * 0.03);
      const hiTarget = Math.floor(totalPx * 0.97);
      let acc = 0, lo = 0, hi = 255;
      for (let k = 0; k < 256; k++) {
        acc += hist[k];
        if (acc >= loTarget) { lo = k; break; }
      }
      acc = 0;
      for (let k = 0; k < 256; k++) {
        acc += hist[k];
        if (acc >= hiTarget) { hi = k; break; }
      }

      const span = Math.max(25, hi - lo);
      const lut = new Uint8Array(256);
      for (let k = 0; k < 256; k++) {
        const s = Math.round(((k - lo) * 255) / span);
        lut[k] = s < 0 ? 0 : (s > 255 ? 255 : s);
      }

      const stride = w + 1;
      integral.fill(0, 0, stride);
      for (let y = 0; y < h; y++) {
        let rowSum = 0;
        const yOff = y * w;
        const iCur = (y + 1) * stride;
        const iPrev = y * stride;
        integral[iCur] = 0;
        for (let x = 0; x < w; x++) {
          const val = lut[gray[yOff + x]];
          gray[yOff + x] = val;
          rowSum += val;
          integral[iCur + x + 1] = integral[iPrev + x + 1] + rowSum;
        }
      }
      return { gray, integral, w, h };
    }

    // Chế độ 'bubble': ước lượng màu nền giấy (p85 của từng kênh R, G, B)
    const hR = new Int32Array(256), hG = new Int32Array(256), hB = new Int32Array(256);
    const step = Math.max(1, Math.floor(totalPx / 25000));
    let sampled = 0;
    for (let i = 0; i < totalPx; i += step) {
      const p = i << 2;
      hR[data[p]]++; hG[data[p + 1]]++; hB[data[p + 2]]++;
      sampled++;
    }
    const p85 = (hArr) => {
      const target = Math.floor(sampled * 0.85);
      let c = 0;
      for (let k = 0; k < 256; k++) { c += hArr[k]; if (c >= target) return Math.max(60, k); }
      return 220;
    };
    const pR = p85(hR), pG = p85(hG), pB = p85(hB);
    const invR = 240 / pR, invG = 240 / pG, invB = 240 / pB;

    const stride = w + 1;
    integral.fill(0, 0, stride);
    for (let y = 0; y < h; y++) {
      let rowSum = 0;
      const yOff = y * w;
      const iCur = (y + 1) * stride;
      const iPrev = y * stride;
      integral[iCur] = 0;
      for (let x = 0; x < w; x++) {
        const p = (yOff + x) << 2;
        const nr = Math.min(255, data[p] * invR);
        const ng = Math.min(255, data[p + 1] * invG);
        const nb = Math.min(255, data[p + 2] * invB);
        const val = (nr * 77 + ng * 150 + nb * 29) >> 8;
        gray[yOff + x] = val;
        rowSum += val;
        integral[iCur + x + 1] = integral[iPrev + x + 1] + rowSum;
      }
    }
    return { gray, integral, w, h };
  }

  function boxMean(integral, w, h, x1, y1, x2, y2) {
    const lx = Math.max(0, Math.min(w - 1, Math.floor(x1)));
    const ly = Math.max(0, Math.min(h - 1, Math.floor(y1)));
    const rx = Math.max(lx + 1, Math.min(w, Math.ceil(x2)));
    const ry = Math.max(ly + 1, Math.min(h, Math.ceil(y2)));
    const s = w + 1;
    const sum = integral[ry * s + rx] - integral[ly * s + rx] - integral[ry * s + lx] + integral[ly * s + lx];
    return sum / ((rx - lx) * (ry - ly));
  }

  // ===================================================================
  // 4. DÒ ĐA ỨNG VIÊN TOÀN KHUNG HÌNH & GHÉP TỨ GIÁC CV 1239 (1 : 1.410)
  // ===================================================================
  function collectCandidatesInRoi(gray, integral, w, h, rx, ry, rw, rh, maxKeep = 8) {
    const x0 = Math.max(2, Math.floor(rx));
    const y0 = Math.max(2, Math.floor(ry));
    const x1 = Math.min(w - 2, Math.floor(rx + rw));
    const y1 = Math.min(h - 2, Math.floor(ry + rh));
    const bw = x1 - x0;
    const bh = y1 - y0;
    if (bw < 14 || bh < 14) return [];

    // Cửa sổ ngưỡng cục bộ tỷ lệ theo kích thước ảnh (đủ lớn để ôm trọn mốc vuông & Bullseye)
    const winR = Math.max(10, Math.min(26, Math.round(Math.min(w, h) * 0.032)));
    const bin = new Uint8Array(bw * bh);
    for (let y = 0; y < bh; y++) {
      const gy = y0 + y;
      const gRow = gy * w;
      const bRow = y * bw;
      for (let x = 0; x < bw; x++) {
        const gx = x0 + x;
        const mean = boxMean(integral, w, h, gx - winR, gy - winR, gx + winR, gy + winR);
        // Độ tối tương đối rõ rệt so với nền cục bộ
        bin[bRow + x] = (gray[gRow + gx] < mean * 0.72 && (mean - gray[gRow + gx]) > 24) ? 1 : 0;
      }
    }

    const visited = new Uint8Array(bw * bh);
    const queue = new Int32Array(bw * bh);
    // Dải diện tích linh hoạt: bắt được cả mốc vuông nhỏ 7.6pt khi cầm xa lẫn Bullseye 13.6pt khi cầm gần
    const minArea = Math.max(12, Math.round((w * h) * 0.000018));
    const maxArea = Math.max(1600, Math.round((w * h) * 0.0065));
    const cands = [];
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.707, 0.707], [-0.707, 0.707], [0.707, -0.707], [-0.707, -0.707]];

    for (let y = 1; y < bh - 1; y++) {
      for (let x = 1; x < bw - 1; x++) {
        const idx = y * bw + x;
        if (!bin[idx] || visited[idx]) continue;

        let head = 0, tail = 0;
        queue[tail++] = idx;
        visited[idx] = 1;
        let area = 0;
        let minX = x, maxX = x, minY = y, maxY = y;

        while (head < tail) {
          const cur = queue[head++];
          const cx = cur % bw;
          const cy = (cur - cx) / bw;
          area++;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          if (cx > 0 && bin[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; queue[tail++] = cur - 1; }
          if (cx + 1 < bw && bin[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; queue[tail++] = cur + 1; }
          if (cy > 0 && bin[cur - bw] && !visited[cur - bw]) { visited[cur - bw] = 1; queue[tail++] = cur - bw; }
          if (cy + 1 < bh && bin[cur + bw] && !visited[cur + bw]) { visited[cur + bw] = 1; queue[tail++] = cur + bw; }
        }

        if (area < minArea || area > maxArea) continue;
        const boxW = maxX - minX + 1;
        const boxH = maxY - minY + 1;
        if (boxW < 4 || boxH < 4) continue;
        // Bỏ qua vật thể dính chặt biên ngoài ảnh (thường là bóng khung bàn)
        if (minX <= 0 || minY <= 0 || maxX >= bw - 1 || maxY >= bh - 1) continue;

        const aspect = boxW / boxH;
        if (aspect < 0.58 || aspect > 1.72) continue;

        const fillRatio = area / (boxW * boxH);
        if (fillRatio < 0.28 || fillRatio > 1.0) continue;

        const cx = x0 + (minX + maxX) * 0.5;
        const cy = y0 + (minY + maxY) * 0.5;
        const rad = (boxW + boxH) * 0.25;

        // Kiểm định thân thiện với bàn tối: chỉ cần >= 3/8 hướng quanh mốc là nền giấy sáng rõ hơn tâm
        const centerG = boxMean(integral, w, h, cx - Math.max(1, rad * 0.45), cy - Math.max(1, rad * 0.45), cx + Math.max(1, rad * 0.45), cy + Math.max(1, rad * 0.45));
        let paperDirCnt = 0;
        let maxRingG = 0;
        let brightMidCnt = 0;
        for (const [dx, dy] of dirs) {
          const sx = Math.max(0, Math.min(w - 1, Math.round(cx + dx * (rad * 1.45 + 2))));
          const sy = Math.max(0, Math.min(h - 1, Math.round(cy + dy * (rad * 1.45 + 2))));
          const gRing = gray[sy * w + sx];
          if (gRing > maxRingG) maxRingG = gRing;
          if (gRing > centerG + 34 && gRing > 88) paperDirCnt++;

          const mx = Math.max(0, Math.min(w - 1, Math.round(cx + dx * rad * 0.62)));
          const my = Math.max(0, Math.min(h - 1, Math.round(cy + dy * rad * 0.62)));
          if (gray[my * w + mx] > centerG + 20) brightMidCnt++;
        }

        if (paperDirCnt < 3 || (maxRingG - centerG) < 42) continue;

        const isBullseye = brightMidCnt >= 4;
        const squareness = 1 - Math.abs(1 - aspect);
        const solidBonus = fillRatio >= 0.65 ? 16 : (isBullseye ? 20 : 8);
        const score = squareness * 35 + solidBonus + Math.min(35, (maxRingG - centerG) * 0.25) + paperDirCnt * 2.5;

        cands.push({ x: cx, y: cy, w: boxW, h: boxH, area, size: (boxW + boxH) * 0.5, isBullseye, score });
      }
    }

    cands.sort((a, b) => b.score - a.score);
    return cands.slice(0, maxKeep);
  }

  function findBestQuadFromLists(tlList, trList, blList, brList, w, h) {
    if (!tlList.length || !trList.length || !blList.length || !brList.length) return null;

    let bestQuad = null;
    const minW = w * 0.22;
    const minH = h * 0.28;

    for (let i = 0; i < tlList.length; i++) {
      const tl = tlList[i];
      for (let j = 0; j < trList.length; j++) {
        const tr = trList[j];
        if (tr.x - tl.x < minW) continue;
        const topW = Math.hypot(tr.x - tl.x, tr.y - tl.y);
        if (Math.abs(tr.y - tl.y) > topW * 0.32) continue; // Quá nghiêng > 18 độ

        for (let k = 0; k < blList.length; k++) {
          const bl = blList[k];
          if (bl.y - tl.y < minH) continue;
          const leftH = Math.hypot(bl.x - tl.x, bl.y - tl.y);
          if (Math.abs(bl.x - tl.x) > leftH * 0.32) continue;

          for (let m = 0; m < brList.length; m++) {
            const br = brList[m];
            if (br.x - bl.x < minW || br.y - tr.y < minH) continue;

            const botW = Math.hypot(br.x - bl.x, br.y - bl.y);
            const rightH = Math.hypot(br.x - tr.x, br.y - tr.y);

            const ratioW = Math.min(topW, botW) / Math.max(topW, botW);
            const ratioH = Math.min(leftH, rightH) / Math.max(leftH, rightH);
            if (ratioW < 0.74 || ratioH < 0.74) continue;

            // Kiểm tra cân bằng 2 đường chéo (loại hình bình hành xiên giả)
            const d1 = Math.hypot(br.x - tl.x, br.y - tl.y);
            const d2 = Math.hypot(bl.x - tr.x, bl.y - tr.y);
            const diagRatio = Math.min(d1, d2) / Math.max(1, Math.max(d1, d2));
            if (diagRatio < 0.78) continue;

            // Tỷ lệ chuẩn của 4 mốc CV 1239 = 742.3 / 526.4 = 1.410
            const avgW = (topW + botW) * 0.5;
            const avgH = (leftH + rightH) * 0.5;
            const aspect = avgH / Math.max(1, avgW);
            if (aspect < 1.12 || aspect > 1.72) continue;

            // Kích thước 4 mốc góc phải tương đồng nhau
            const minS = Math.min(tl.size, tr.size, bl.size, br.size);
            const maxS = Math.max(tl.size, tr.size, bl.size, br.size);
            if (maxS / Math.max(1, minS) > 2.6) continue;

            // Điểm tổng hợp: ưu tiên đúng tỷ lệ 1.410 + hình chữ nhật cân + bao trọn tờ phiếu lớn nhất
            const aspectFit = Math.max(0, 1 - Math.abs(aspect - 1.410) / 0.32);
            const areaFrac = (avgW * avgH) / (w * h);
            const markerAvg = (tl.score + tr.score + bl.score + br.score) * 0.25;
            const sizeSim = minS / Math.max(1, maxS);

            const totalScore =
              aspectFit * 52 +
              (ratioW + ratioH + diagRatio) * 18 +
              Math.min(1, areaFrac / 0.65) * 34 +
              sizeSim * 14 +
              markerAvg * 0.32;

            if (!bestQuad || totalScore > bestQuad.score) {
              bestQuad = {
                tl, tr, bl, br,
                score: totalScore,
                confidence: Math.min(1, (aspectFit * 0.45 + diagRatio * 0.30 + ((ratioW + ratioH) * 0.5) * 0.25))
              };
            }
          }
        }
      }
    }
    return bestQuad;
  }

  function expandRoi(roi, w, h, factor = 1.35) {
    const cx = roi.x + roi.w * 0.5;
    const cy = roi.y + roi.h * 0.5;
    const nw = Math.min(w * 0.48, roi.w * factor);
    const nh = Math.min(h * 0.44, roi.h * factor);
    return {
      x: Math.max(0, cx - nw * 0.5),
      y: Math.max(0, cy - nh * 0.5),
      w: Math.min(w - Math.max(0, cx - nw * 0.5), nw),
      h: Math.min(h - Math.max(0, cy - nh * 0.5), nh)
    };
  }

  function detectFourCorners(canvas, customRois = null) {
    const srcW = canvas.width;
    const srcH = canvas.height;
    if (srcW < 60 || srcH < 60) {
      return { foundAll: false, corners: { tl: null, tr: null, bl: null, br: null }, foundCount: 0 };
    }

    // Thu gọn về cạnh lớn nhất 720px để chạy siêu tốc ~25ms/khung hình
    const detScale = Math.min(1, 720 / Math.max(srcW, srcH));
    const dw = Math.round(srcW * detScale);
    const dh = Math.round(srcH * detScale);
    const { ctx: dCtx } = getDetCanvas(dw, dh);
    dCtx.drawImage(canvas, 0, 0, dw, dh);

    const imgData = dCtx.getImageData(0, 0, dw, dh);
    const { gray, integral, w, h } = buildNormalizedGrayAndIntegral(imgData, 'marker');

    const scalePointBack = (pt) => pt ? {
      x: pt.x / detScale,
      y: pt.y / detScale,
      w: pt.w / detScale,
      h: pt.h / detScale,
      score: pt.score
    } : null;

    let bestQuad = null;
    let fallbackSingles = { tl: null, tr: null, bl: null, br: null };

    // Tầng 1: Quét theo khung ngắm (nới rộng an toàn 1.35x chống lệch nhẹ)
    if (customRois) {
      const sRoi = (r) => expandRoi({
        x: r.x * detScale, y: r.y * detScale, w: r.w * detScale, h: r.h * detScale
      }, w, h, 1.35);

      const rTL = sRoi(customRois.tl);
      const rTR = sRoi(customRois.tr);
      const rBL = sRoi(customRois.bl);
      const rBR = sRoi(customRois.br);

      const tlL = collectCandidatesInRoi(gray, integral, w, h, rTL.x, rTL.y, rTL.w, rTL.h, 8);
      const trL = collectCandidatesInRoi(gray, integral, w, h, rTR.x, rTR.y, rTR.w, rTR.h, 8);
      const blL = collectCandidatesInRoi(gray, integral, w, h, rBL.x, rBL.y, rBL.w, rBL.h, 8);
      const brL = collectCandidatesInRoi(gray, integral, w, h, rBR.x, rBR.y, rBR.w, rBR.h, 8);

      fallbackSingles = { tl: tlL[0] || null, tr: trL[0] || null, bl: blL[0] || null, br: brL[0] || null };
      bestQuad = findBestQuadFromLists(tlL, trL, blL, brL, w, h);
    }

    // Tầng 2: Quét toàn khung ảnh (4 góc phần tư rộng 48% x 44%) nếu Tầng 1 chưa chốt được tứ giác
    if (!bestQuad) {
      const qw = w * 0.48, qh = h * 0.44;
      const tlL = collectCandidatesInRoi(gray, integral, w, h, 0, 0, qw, qh, 9);
      const trL = collectCandidatesInRoi(gray, integral, w, h, w - qw, 0, qw, qh, 9);
      const blL = collectCandidatesInRoi(gray, integral, w, h, 0, h - qh, qw, qh, 9);
      const brL = collectCandidatesInRoi(gray, integral, w, h, w - qw, h - qh, qw, qh, 9);

      bestQuad = findBestQuadFromLists(tlL, trL, blL, brL, w, h);
      if (!bestQuad && !customRois) {
        fallbackSingles = { tl: tlL[0] || null, tr: trL[0] || null, bl: blL[0] || null, br: brL[0] || null };
      }
    }

    if (bestQuad) {
      return {
        foundAll: true,
        confidence: bestQuad.confidence,
        corners: {
          tl: scalePointBack(bestQuad.tl),
          tr: scalePointBack(bestQuad.tr),
          bl: scalePointBack(bestQuad.bl),
          br: scalePointBack(bestQuad.br)
        },
        foundCount: 4
      };
    }

    const mapped = {
      tl: scalePointBack(fallbackSingles.tl),
      tr: scalePointBack(fallbackSingles.tr),
      bl: scalePointBack(fallbackSingles.bl),
      br: scalePointBack(fallbackSingles.br)
    };
    return {
      foundAll: false,
      confidence: 0,
      corners: mapped,
      foundCount: [mapped.tl, mapped.tr, mapped.bl, mapped.br].filter(Boolean).length
    };
  }

  function createCornerStabilizer(requiredFrames = 2, maxJitterPx = 22) {
    let prev = null;
    let streak = 0;
    return {
      reset() { prev = null; streak = 0; },
      push(det) {
        if (!det || !det.foundAll) {
          prev = null;
          streak = 0;
          return { ready: false, streak: 0 };
        }
        const c = det.corners;
        if (!prev) {
          prev = c;
          streak = 1;
          return { ready: streak >= requiredFrames, streak };
        }
        const maxMove = Math.max(
          Math.hypot(c.tl.x - prev.tl.x, c.tl.y - prev.tl.y),
          Math.hypot(c.tr.x - prev.tr.x, c.tr.y - prev.tr.y),
          Math.hypot(c.bl.x - prev.bl.x, c.bl.y - prev.bl.y),
          Math.hypot(c.br.x - prev.br.x, c.br.y - prev.br.y)
        );
        prev = c;
        if (maxMove <= maxJitterPx) streak++;
        else streak = 1;
        return { ready: streak >= requiredFrames, streak };
      }
    };
  }

  // ===================================================================
  // 5. HOMOGRAPHY & DUỖI PHẲNG PHIẾU A4
  // ===================================================================
  function solveHomography(dstPts, srcPts) {
    const M = [];
    for (let i = 0; i < 4; i++) {
      const [xd, yd] = dstPts[i];
      const [xs, ys] = srcPts[i];
      M.push([xd, yd, 1, 0, 0, 0, -xs * xd, -xs * yd, xs]);
      M.push([0, 0, 0, xd, yd, 1, -ys * xd, -ys * yd, ys]);
    }
    const n = 8;
    for (let col = 0; col < n; col++) {
      let maxRow = col;
      for (let r = col + 1; r < n; r++) {
        if (Math.abs(M[r][col]) > Math.abs(M[maxRow][col])) maxRow = r;
      }
      const tmp = M[col]; M[col] = M[maxRow]; M[maxRow] = tmp;
      const piv = M[col][col];
      if (Math.abs(piv) < 1e-12) return null;
      for (let j = col; j <= n; j++) M[col][j] /= piv;
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const f = M[r][col];
        for (let j = col; j <= n; j++) M[r][j] -= f * M[col][j];
      }
    }
    return [M[0][8], M[1][8], M[2][8], M[3][8], M[4][8], M[5][8], M[6][8], M[7][8], 1];
  }

  function warpSheetToCanonical(srcCanvas, corners) {
    const L = NP.CV1239.LAYOUT;
    const dstPts = [
      [L.CORNERS.tl.x * SCALE, L.CORNERS.tl.y * SCALE],
      [L.CORNERS.tr.x * SCALE, L.CORNERS.tr.y * SCALE],
      [L.CORNERS.bl.x * SCALE, L.CORNERS.bl.y * SCALE],
      [L.CORNERS.br.x * SCALE, L.CORNERS.br.y * SCALE]
    ];
    const srcPts = [
      [corners.tl.x, corners.tl.y],
      [corners.tr.x, corners.tr.y],
      [corners.bl.x, corners.bl.y],
      [corners.br.x, corners.br.y]
    ];

    const H = solveHomography(dstPts, srcPts);
    if (!H) throw new Error('Không tính được phép biến đổi phối cảnh (4 mốc góc bị thẳng hàng).');

    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    const srcImg = srcCtx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
    const sd = srcImg.data, sw = srcImg.width, sh = srcImg.height;

    const { canvas: outCanvas, ctx: outCtx, img: outImg } = getWarpCanvas();
    const od = outImg.data;

    const [h0, h1, h2, h3, h4, h5, h6, h7] = H;
    for (let y = 0; y < WARP_H; y++) {
      const h1y = h1 * y + h2;
      const h4y = h4 * y + h5;
      const h7y = h7 * y + 1;
      const rowOff = y * WARP_W;
      for (let x = 0; x < WARP_W; x++) {
        const denom = h6 * x + h7y;
        const sx = (h0 * x + h1y) / denom;
        const sy = (h3 * x + h4y) / denom;
        const oIdx = (rowOff + x) << 2;

        if (sx >= 0 && sy >= 0 && sx < sw - 1 && sy < sh - 1) {
          const x0 = sx | 0, y0 = sy | 0;
          const fx = sx - x0, fy = sy - y0;
          const fx1 = 1 - fx, fy1 = 1 - fy;
          const w00 = fx1 * fy1, w10 = fx * fy1, w01 = fx1 * fy, w11 = fx * fy;
          const p00 = (y0 * sw + x0) << 2;
          const p10 = p00 + 4;
          const p01 = p00 + (sw << 2);
          const p11 = p01 + 4;

          od[oIdx]     = sd[p00] * w00 + sd[p10] * w10 + sd[p01] * w01 + sd[p11] * w11;
          od[oIdx + 1] = sd[p00 + 1] * w00 + sd[p10 + 1] * w10 + sd[p01 + 1] * w01 + sd[p11 + 1] * w11;
          od[oIdx + 2] = sd[p00 + 2] * w00 + sd[p10 + 2] * w10 + sd[p01 + 2] * w01 + sd[p11 + 2] * w11;
          od[oIdx + 3] = 255;
        } else {
          od[oIdx] = 255; od[oIdx + 1] = 255; od[oIdx + 2] = 255; od[oIdx + 3] = 255;
        }
      }
    }
    outCtx.putImageData(outImg, 0, 0);
    return outCanvas;
  }

  // ===================================================================
  // 6. VI CHỈNH MỐC NỘI BỘ & ĐỌC Ô TÔ CÓ CÂN BẰNG TRẮNG
  // ===================================================================
  function getSensitivityProfile(level = 'normal') {
    if (level === 'light') return { absFloor: 0.21, relGap: 0.10, dynBoost: 0.11, tfThr: 0.22 };
    if (level === 'strict') return { absFloor: 0.32, relGap: 0.13, dynBoost: 0.16, tfThr: 0.32 };
    return { absFloor: 0.25, relGap: 0.11, dynBoost: 0.13, tfThr: 0.26 };
  }

  function refineAnchorOffset(gray, integral, w, h, ptX, ptY) {
    const expX = Math.round((ptX + 3.8) * SCALE);
    const expY = Math.round((ptY + 3.8) * SCALE);
    const search = 14;
    const half = 6;
    const bg = boxMean(integral, w, h, expX - 32, expY - 32, expX + 32, expY + 32);
    let bestDark = 255, bestDx = 0, bestDy = 0;

    for (let dy = -search; dy <= search; dy += 2) {
      for (let dx = -search; dx <= search; dx += 2) {
        const m = boxMean(integral, w, h, expX + dx - half, expY + dy - half, expX + dx + half, expY + dy + half);
        if (m < bestDark) { bestDark = m; bestDx = dx; bestDy = dy; }
      }
    }
    const found = (bg - bestDark) >= 32 && bg >= 80;
    return found ? { dx: bestDx, dy: bestDy, found: true } : { dx: 0, dy: 0, found: false };
  }

  function sampleBubbleDarkness(gray, integral, w, h, cxPt, cyPt, rPt, dx = 0, dy = 0) {
    const cx = cxPt * SCALE + dx;
    const cy = cyPt * SCALE + dy;
    const rIn = Math.max(3, rPt * SCALE * 0.72);
    const rInSq = rIn * rIn;

    const localBg = boxMean(integral, w, h, cx - rPt * SCALE * 3.2, cy - rPt * SCALE * 3.2, cx + rPt * SCALE * 3.2, cy + rPt * SCALE * 3.2);
    const thr = Math.max(45, localBg * 0.77);

    let total = 0, darkCnt = 0, sumDiff = 0;
    const x0 = Math.max(0, Math.floor(cx - rIn));
    const x1 = Math.min(w - 1, Math.ceil(cx + rIn));
    const y0 = Math.max(0, Math.floor(cy - rIn));
    const y1 = Math.min(h - 1, Math.ceil(cy + rIn));

    for (let y = y0; y <= y1; y++) {
      const dy2 = (y - cy) * (y - cy);
      const row = y * w;
      for (let x = x0; x <= x1; x++) {
        if ((x - cx) * (x - cx) + dy2 <= rInSq) {
          total++;
          const val = gray[row + x];
          if (val < thr) darkCnt++;
          sumDiff += Math.max(0, localBg - val);
        }
      }
    }
    if (!total) return 0;
    const darkRatio = darkCnt / total;
    const contrastNorm = Math.min(1, (sumDiff / total) / 115);
    return darkRatio * 0.65 + contrastNorm * 0.35;
  }

  function pickShadedIndex(scores, absFloor = 0.25, relGap = 0.11, dynBoost = 0.13) {
    const ranked = scores.map((s, idx) => ({ s, idx })).sort((a, b) => b.s - a.s);
    if (!ranked.length) return { idx: -1, multi: false, topScore: 0 };
    const top = ranked[0];
    const second = ranked[1] || { s: 0, idx: -1 };
    const median = ranked[Math.floor(ranked.length / 2)].s;
    const dynThreshold = Math.max(absFloor, median + dynBoost);

    if (top.s < dynThreshold) return { idx: -1, multi: false, topScore: top.s };
    if (second.s >= dynThreshold && (top.s - second.s) < relGap && second.s >= top.s * 0.78) {
      return { idx: top.idx, multi: true, secondIdx: second.idx, topScore: top.s };
    }
    return { idx: top.idx, multi: false, topScore: top.s };
  }

  function readAllFields(warpedCanvas, structure = {}, sensitivity = 'normal') {
    const L = NP.CV1239.LAYOUT;
    const prof = getSensitivityProfile(sensitivity);
    const ctx = warpedCanvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, WARP_W, WARP_H);
    const { gray, integral, w, h } = buildNormalizedGrayAndIntegral(imgData, 'bubble');

    const offTop = refineAnchorOffset(gray, integral, w, h, 501.4, 93.7);
    const offP1 = refineAnchorOffset(gray, integral, w, h, 161.7, 278.2);
    const offP2 = refineAnchorOffset(gray, integral, w, h, 161.7, 453.6);
    const offP3 = refineAnchorOffset(gray, integral, w, h, 293.4, 564.2);
    const verifiedAnchors = [offTop, offP1, offP2, offP3].filter((o) => o.found).length;

    const p1Count = Math.min(40, Math.max(0, Number(structure.p1_count ?? 18)));
    const p2Count = Math.min(8, Math.max(0, Number(structure.p2_count ?? 4)));
    const p3Count = Math.min(6, Math.max(0, Number(structure.p3_count ?? 6)));

    // 1. SBD 8 cột (8 số cuối mã vnEdu)
    let sbd = '', sbdPattern = '';
    L.SBD.colsX.forEach((cx) => {
      const sc = L.SBD.rowsY.map((cy) => sampleBubbleDarkness(gray, integral, w, h, cx, cy, L.SBD.r, offTop.dx, offTop.dy));
      const pick = pickShadedIndex(sc, prof.absFloor + 0.01, prof.relGap, prof.dynBoost);
      if (pick.idx >= 0) { sbd += String(pick.idx); sbdPattern += String(pick.idx); }
      else sbdPattern += '?';
    });

    // 2. Mã đề 4 số
    let examCode = '', codeDigits = 0;
    L.EXAM_CODE.colsX.forEach((cx) => {
      const sc = L.EXAM_CODE.rowsY.map((cy) => sampleBubbleDarkness(gray, integral, w, h, cx, cy, L.EXAM_CODE.r, offTop.dx, offTop.dy));
      const pick = pickShadedIndex(sc, prof.absFloor + 0.01, prof.relGap, prof.dynBoost);
      if (pick.idx >= 0) { examCode += String(pick.idx); codeDigits++; }
      else examCode += '0';
    });
    if (codeDigits === 0) examCode = '0000';

    // 3. Phần I
    const p1 = {}, letters = ['A', 'B', 'C', 'D'];
    for (let q = 1; q <= p1Count; q++) {
      const bIdx = Math.floor((q - 1) / 10);
      const rIdx = (q - 1) % 10;
      const cols = L.P1.blocksX[bIdx];
      const cy = L.P1.rowsY[rIdx];
      const sc = cols.map((cx) => sampleBubbleDarkness(gray, integral, w, h, cx, cy, L.P1.r, offP1.dx, offP1.dy));
      const pick = pickShadedIndex(sc, prof.absFloor, prof.relGap, prof.dynBoost);
      p1[String(q)] = pick.idx < 0 ? '' : (pick.multi ? 'MULTI' : letters[pick.idx]);
    }

    // 4. Phần II
    const p2 = {}, subL = ['a', 'b', 'c', 'd'];
    for (let q = 1; q <= p2Count; q++) {
      const [xT, xF] = L.P2.questionsX[q - 1];
      const obj = {};
      subL.forEach((sub, rIdx) => {
        const cy = L.P2.rowsY[rIdx];
        const sT = sampleBubbleDarkness(gray, integral, w, h, xT, cy, L.P2.r, offP2.dx, offP2.dy);
        const sF = sampleBubbleDarkness(gray, integral, w, h, xF, cy, L.P2.r, offP2.dx, offP2.dy);
        if (sT < prof.tfThr && sF < prof.tfThr) obj[sub] = null;
        else if (sT >= prof.tfThr && sF >= prof.tfThr && Math.abs(sT - sF) < 0.12) obj[sub] = 'MULTI';
        else obj[sub] = sT >= sF;
      });
      p2[String(q)] = obj;
    }

    // 5. Phần III
    const p3 = {};
    for (let q = 1; q <= p3Count; q++) {
      const cols = L.P3.questionsX[q - 1];
      let val = '';
      cols.forEach((cx, ci) => {
        const validRows = L.P3.colValidRowIdx[ci];
        const sc = validRows.map((rIdx) => sampleBubbleDarkness(gray, integral, w, h, cx, L.P3.rowsY[rIdx], L.P3.r, offP3.dx, offP3.dy));
        const pick = pickShadedIndex(sc, prof.absFloor + 0.01, prof.relGap, prof.dynBoost);
        if (pick.idx >= 0) val += L.P3.rowLabels[validRows[pick.idx]];
      });
      p3[String(q)] = val;
    }

    return { sbd, sbdPattern, examCode, p1, p2, p3, verifiedAnchors, offsets: { offTop, offP1, offP2, offP3 } };
  }

  // ===================================================================
  // 7. NHẬN DIỆN HỌC SINH TỪ 8 SỐ CUỐI MÃ VNEDU
  // ===================================================================
  function getLast8Digits(code) {
    const digits = String(code || '').replace(/\D/g, '');
    if (!digits) return '';
    return digits.length >= 8 ? digits.slice(-8) : digits.padStart(8, '0');
  }

  function matchStudentBySbd(sbdRaw, sbdPattern, students = [], preferredClassIds = null) {
    const cleanSbd = String(sbdRaw || '').replace(/\D/g, '');
    const pat = String(sbdPattern || '').replace(/[^0-9?]/g, '');
    if ((!cleanSbd || cleanSbd.length < 4) || !Array.isArray(students) || !students.length) {
      return { matched: null, confidence: 'none', ambiguous: false, suggestions: [] };
    }
    const prefSet = Array.isArray(preferredClassIds) && preferredClassIds.length ? new Set(preferredClassIds.map(String)) : null;
    const isPreferred = (st) => !prefSet || prefSet.has(String(st.class_id || st.class_code || ''));

    const exactMatches = students.filter((st) => {
      const fullCode = String(st.vnedu_code || '').replace(/\D/g, '');
      if (!fullCode) return false;
      const last8 = getLast8Digits(fullCode);
      return cleanSbd.length === 8 ? last8 === cleanSbd : (fullCode.endsWith(cleanSbd) || last8.endsWith(cleanSbd));
    });

    if (exactMatches.length === 1) return { matched: exactMatches[0], confidence: 'exact', ambiguous: false, suggestions: [] };
    if (exactMatches.length > 1) {
      const inPref = exactMatches.filter(isPreferred);
      if (inPref.length === 1) return { matched: inPref[0], confidence: 'exact_class_filtered', ambiguous: false, suggestions: [] };
      return { matched: null, confidence: 'duplicate', ambiguous: true, suggestions: (inPref.length ? inPref : exactMatches).slice(0, 4) };
    }

    const target8 = pat.length === 8 ? pat : cleanSbd.padStart(8, '?');
    if ((target8.match(/[0-9]/g) || []).length < 6) {
      return { matched: null, confidence: 'none', ambiguous: false, suggestions: [] };
    }

    const fuzzy = [];
    for (const st of students) {
      const last8 = getLast8Digits(st.vnedu_code);
      if (!last8) continue;
      let mismatch = 0, missing = 0;
      for (let i = 0; i < 8; i++) {
        if (target8[i] === '?') missing++;
        else if (target8[i] !== last8[i]) mismatch++;
      }
      const dist = mismatch + missing;
      if (dist <= 2 && mismatch <= 1) fuzzy.push({ student: st, dist, pref: isPreferred(st) ? 0 : 1 });
    }
    fuzzy.sort((a, b) => a.dist - b.dist || a.pref - b.pref);
    if (fuzzy.length === 1 && fuzzy[0].dist === 1 && fuzzy[0].pref === 0) {
      return { matched: fuzzy[0].student, confidence: 'fuzzy_auto', ambiguous: false, suggestions: [fuzzy[0].student] };
    }
    if (fuzzy.length > 0) {
      return { matched: null, confidence: 'fuzzy_review', ambiguous: true, suggestions: fuzzy.slice(0, 3).map((x) => x.student) };
    }
    return { matched: null, confidence: 'none', ambiguous: false, suggestions: [] };
  }

  // ===================================================================
  // 8. CHẤM ĐIỂM CHUẨN CV 7991 & VẼ PHẢN HỒI XANH / ĐỎ / VÀNG
  // ===================================================================
  function normShortAns(s) {
    const clean = String(s || '').trim().replace(/\s+/g, '').replace(/\./g, ',');
    if (!clean) return '';
    const num = Number(clean.replace(/,/g, '.'));
    return !isNaN(num) ? String(num) : clean.toLowerCase();
  }

  function gradeScannedSheet(scanned, answerKeys = {}, structure = {}, forcedExamCode = '') {
    const p1Count = Math.min(40, Math.max(0, Number(structure.p1_count ?? 18)));
    const p1Pts = Number(structure.p1_pts ?? 0.25);
    const p2Count = Math.min(8, Math.max(0, Number(structure.p2_count ?? 4)));
    const p2Scale = Array.isArray(structure.p2_scale) && structure.p2_scale.length === 4 ? structure.p2_scale.map(Number) : [0.1, 0.25, 0.5, 1.0];
    const p3Count = Math.min(6, Math.max(0, Number(structure.p3_count ?? 6)));
    const p3Pts = Number(structure.p3_pts ?? 0.5);

    const allCodes = Object.keys(answerKeys || {});
    let codeUsed = forcedExamCode || scanned.examCode || '0000';
    let keyObj = answerKeys[codeUsed];
    if (!keyObj && allCodes.length === 1) { codeUsed = allCodes[0]; keyObj = answerKeys[codeUsed]; }

    const kP1 = (keyObj && keyObj.p1) || {};
    const kP2 = (keyObj && keyObj.p2) || {};
    const kP3 = (keyObj && keyObj.p3) || {};

    let scoreP1 = 0, p1Correct = 0;
    const p1Detail = {};
    for (let q = 1; q <= p1Count; q++) {
      const k = String(q);
      const stu = scanned.p1[k] || '';
      const ans = String(kP1[k] || '').toUpperCase();
      const status = !stu ? 'blank' : (ans && stu === ans ? 'correct' : 'wrong');
      if (status === 'correct') { p1Correct++; scoreP1 += p1Pts; }
      p1Detail[k] = { stu, ans, status };
    }

    let scoreP2 = 0;
    const p2Detail = {}, subL = ['a', 'b', 'c', 'd'];
    for (let q = 1; q <= p2Count; q++) {
      const k = String(q);
      const stuObj = scanned.p2[k] || {}, ansObj = kP2[k] || {};
      let rightSub = 0;
      const subs = {};
      subL.forEach((s) => {
        const sv = stuObj[s], av = ansObj[s];
        const st = (sv === null || sv === undefined) ? 'blank' : (av !== undefined && sv === av ? 'correct' : 'wrong');
        if (st === 'correct') rightSub++;
        subs[s] = { stu: sv, ans: av, status: st };
      });
      const earned = rightSub > 0 ? (p2Scale[rightSub - 1] || 0) : 0;
      scoreP2 += earned;
      p2Detail[k] = { subs, rightSub, earned };
    }

    let scoreP3 = 0, p3Correct = 0;
    const p3Detail = {};
    for (let q = 1; q <= p3Count; q++) {
      const k = String(q);
      const stu = scanned.p3[k] || '', ansRaw = String(kP3[k] || '');
      const accepted = ansRaw.split('|').map(normShortAns).filter(Boolean);
      const stuNorm = normShortAns(stu);
      const status = !stuNorm ? 'blank' : (accepted.includes(stuNorm) ? 'correct' : 'wrong');
      if (status === 'correct') { p3Correct++; scoreP3 += p3Pts; }
      p3Detail[k] = { stu, ans: ansRaw, status };
    }

    const r2 = (n) => Math.round(n * 100) / 100;
    scoreP1 = r2(scoreP1); scoreP2 = r2(scoreP2); scoreP3 = r2(scoreP3);
    return {
      examCodeUsed: codeUsed, keyFound: !!keyObj,
      score_p1: scoreP1, score_p2: scoreP2, score_p3: scoreP3, total_score: r2(scoreP1 + scoreP2 + scoreP3),
      p1Correct, p1Count, p2Count, p3Correct, p3Count, p1Detail, p2Detail, p3Detail
    };
  }

  function renderAnnotatedSheet(warpedCanvas, scanned, graded, structure = {}, matchedStudent = null) {
    const L = NP.CV1239.LAYOUT;
    const { canvas: c, ctx } = getAnnotateCanvas();
    ctx.clearRect(0, 0, WARP_W, WARP_H);
    ctx.drawImage(warpedCanvas, 0, 0);

    const off = scanned.offsets || { offP1: { dx: 0, dy: 0 }, offP2: { dx: 0, dy: 0 }, offP3: { dx: 0, dy: 0 } };
    const drawCircleMark = (cxPt, cyPt, rPt, dx, dy, fillStyle, strokeStyle) => {
      ctx.beginPath();
      ctx.arc(cxPt * SCALE + dx, cyPt * SCALE + dy, rPt * SCALE + 2, 0, Math.PI * 2);
      ctx.fillStyle = fillStyle;
      ctx.fill();
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = strokeStyle;
      ctx.stroke();
    };

    const GREEN_F = 'rgba(22, 163, 74, 0.36)', GREEN_S = '#16A34A';
    const RED_F   = 'rgba(220, 38, 38, 0.38)', RED_S   = '#DC2626';
    const GOLD_F  = 'rgba(245, 158, 11, 0.44)', GOLD_S = '#D97706';

    const letters = ['A', 'B', 'C', 'D'];
    Object.keys(graded.p1Detail).forEach((qStr) => {
      const q = Number(qStr), det = graded.p1Detail[qStr];
      const cols = L.P1.blocksX[Math.floor((q - 1) / 10)], cy = L.P1.rowsY[(q - 1) % 10];
      const stuIdx = letters.indexOf(det.stu), ansIdx = letters.indexOf(det.ans);
      if (det.status === 'correct' && stuIdx >= 0) {
        drawCircleMark(cols[stuIdx], cy, L.P1.r, off.offP1.dx, off.offP1.dy, GREEN_F, GREEN_S);
      } else {
        if (stuIdx >= 0) drawCircleMark(cols[stuIdx], cy, L.P1.r, off.offP1.dx, off.offP1.dy, RED_F, RED_S);
        if (ansIdx >= 0) drawCircleMark(cols[ansIdx], cy, L.P1.r, off.offP1.dx, off.offP1.dy, GOLD_F, GOLD_S);
      }
    });

    const subL = ['a', 'b', 'c', 'd'];
    Object.keys(graded.p2Detail).forEach((qStr) => {
      const q = Number(qStr), det = graded.p2Detail[qStr], [xT, xF] = L.P2.questionsX[q - 1];
      subL.forEach((sub, rIdx) => {
        const sd = det.subs[sub], cy = L.P2.rowsY[rIdx];
        if (sd.status === 'correct') {
          drawCircleMark(sd.stu ? xT : xF, cy, L.P2.r, off.offP2.dx, off.offP2.dy, GREEN_F, GREEN_S);
        } else {
          if (sd.stu === true || sd.stu === false) drawCircleMark(sd.stu ? xT : xF, cy, L.P2.r, off.offP2.dx, off.offP2.dy, RED_F, RED_S);
          if (sd.ans === true || sd.ans === false) drawCircleMark(sd.ans ? xT : xF, cy, L.P2.r, off.offP2.dx, off.offP2.dy, GOLD_F, GOLD_S);
        }
      });
    });

    const p3BoxX = [38.7, 124.6, 210.7, 296.6, 384.3, 472.1];
    Object.keys(graded.p3Detail).forEach((qStr) => {
      const q = Number(qStr), det = graded.p3Detail[qStr];
      const bx = p3BoxX[q - 1] * SCALE + off.offP3.dx, by = 602 * SCALE + off.offP3.dy;
      ctx.save();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = det.status === 'correct' ? GREEN_S : det.status === 'blank' ? GOLD_S : RED_S;
      ctx.fillStyle = det.status === 'correct' ? GREEN_F : det.status === 'blank' ? GOLD_F : RED_F;
      ctx.fillRect(bx + 6, by, 158, 30);
      ctx.strokeRect(bx + 6, by, 158, 30);
      ctx.font = 'bold 18px Arial, sans-serif';
      ctx.fillStyle = '#18223A';
      ctx.fillText(det.status === 'correct' ? `✓ ${det.stu}` : `${det.stu || 'Trống'} → ${det.ans || '?'}`, bx + 12, by + 22);
      ctx.restore();
    });

    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.strokeStyle = '#07A4B5';
    ctx.lineWidth = 4;
    const boxH = matchedStudent ? 196 : 168;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(76, 174, 240, boxH, 14);
    else ctx.rect(76, 174, 240, boxH);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#D92D20';
    ctx.font = 'bold 34px Arial, sans-serif';
    ctx.fillText(`Điểm: ${graded.total_score.toFixed(2)}`, 92, 214);
    ctx.fillStyle = '#18223A';
    ctx.font = 'bold 19px Arial, sans-serif';
    ctx.fillText(`P1: ${graded.p1Correct}/${graded.p1Count} = ${graded.score_p1}`, 92, 246);
    ctx.fillText(`P2: ${graded.score_p2}đ  |  P3: ${graded.score_p3}đ`, 92, 272);
    ctx.fillStyle = '#058391';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillText(`Mã đề: ${graded.examCodeUsed}`, 92, 300);
    ctx.fillText(`SBD: ${scanned.sbd || 'Trống'}`, 92, 326);
    if (matchedStudent) {
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 17px Arial, sans-serif';
      ctx.fillText(`${matchedStudent.full_name || ''} (${matchedStudent.class_code || ''})`.slice(0, 24), 92, 354);
    }
    ctx.restore();

    const nc = L.NAME_CROP;
    const { canvas: cropC, ctx: cropCtx } = getCropCanvas(Math.round(nc.w * SCALE), Math.round(nc.h * SCALE));
    cropCtx.drawImage(warpedCanvas, nc.x * SCALE, nc.y * SCALE, nc.w * SCALE, nc.h * SCALE, 0, 0, cropC.width, cropC.height);

    return {
      sheetDataUrl: c.toDataURL('image/jpeg', 0.78),
      nameCropDataUrl: cropC.toDataURL('image/jpeg', 0.82)
    };
  }

  function processCanvas(srcCanvas, options = {}) {
    if (!NP.CV1239) throw new Error('Chưa tải bản đồ tọa độ phiếu CV 1239.');
    const det = options.manualCorners
      ? { foundAll: true, confidence: 1, corners: options.manualCorners }
      : detectFourCorners(srcCanvas, options.rois || null);

    if (!det.foundAll) {
      return { ok: false, reason: 'corners_not_found', foundCount: det.foundCount || 0, corners: det.corners };
    }

    const warpedCanvas = warpSheetToCanonical(srcCanvas, det.corners);
    const scanned = readAllFields(warpedCanvas, options.structure || {}, options.sensitivity || 'normal');

    // Hậu kiểm thông minh: chặn nền phòng giả nhưng không làm rớt phiếu thật bị bóng nhẹ
    const minAnchors = (det.confidence && det.confidence >= 0.82) ? 1 : 2;
    if (!options.manualCorners && !options.skipAnchorVerify && scanned.verifiedAnchors < minAnchors) {
      return {
        ok: false,
        reason: 'not_cv1239_sheet',
        foundCount: det.foundCount || 4,
        corners: det.corners,
        verifiedAnchors: scanned.verifiedAnchors
      };
    }

    const studentMatch = Array.isArray(options.students) && options.students.length
      ? matchStudentBySbd(scanned.sbd, scanned.sbdPattern, options.students, options.preferredClassIds || null)
      : { matched: null, confidence: 'none', ambiguous: false, suggestions: [] };

    const graded = gradeScannedSheet(scanned, options.answerKeys || {}, options.structure || {}, options.forcedExamCode || '');
    const images = renderAnnotatedSheet(warpedCanvas, scanned, graded, options.structure || {}, studentMatch.matched);

    return {
      ok: true,
      corners: det.corners,
      warpedCanvas,
      scanned,
      graded,
      studentMatch,
      sheetDataUrl: images.sheetDataUrl,
      nameCropDataUrl: images.nameCropDataUrl
    };
  }

  NP.OMR = {
    version: '3.6',
    WARP_W,
    WARP_H,
    SCALE,
    ImageVault,
    openRearCamera,
    stopCameraStream,
    toggleTorch,
    unlockAudio,
    playBeep,
    vibrateFeedback,
    acquireWakeLock,
    releaseWakeLock,
    getSensitivityProfile,
    createCornerStabilizer,
    detectFourCorners,
    warpSheetToCanonical,
    readAllFields,
    matchStudentBySbd,
    gradeScannedSheet,
    renderAnnotatedSheet,
    processCanvas
  };
})();
