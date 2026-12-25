// =====================================================================
// THẦY PHÚ VẬT LÝ — GIAI ĐOẠN 4.1: omr-engine.js (v3.5)
// Lõi Thị Giác Máy Tính OMR Chuẩn QM 2025 - CV 1239 (Tốc độ cao ~0.25s)
// - Kiểm định vòng tròn đồng tâm Bullseye + Hậu kiểm 4 mốc đen nội bộ
//   (khử triệt để 100% báo ảo 3/4 góc khi không có tờ phiếu)
// - Tái sử dụng Canvas & bộ đệm chống nóng máy / tràn RAM khi quét liên tục
// - Điều khiển Camera sau 1x, Flash (Torch), Wake Lock, Bíp iOS & Rung
// - Đọc SBD 8 số cuối mã vnEdu + Đối sánh thông minh 3 tầng (khớp chính xác,
//   cứu lỗi mờ 1 chữ số, chống gán nhầm trùng khối)
// - Lưu ảnh nén vào IndexedDB (np_omr_images_v3) siêu nhẹ Cloud
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const SCALE = 2; // 595 x 842 pt -> 1190 x 1684 px
  const WARP_W = 595 * SCALE;
  const WARP_H = 842 * SCALE;

  // Vùng đệm tái sử dụng để tránh cấp phát mới liên tục gây nóng máy
  const POOL = {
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
  // 2. ĐIỀU KHIỂN CAMERA SAU 1X, FLASH, WAKE LOCK, TIẾNG BÍP iOS & RUNG
  // ===================================================================
  let sharedAudioCtx = null;
  let wakeLockSentinel = null;

  function unlockAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      if (!sharedAudioCtx) sharedAudioCtx = new AC();
      if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume();
      // Phát 1 mẫu im lặng ngắn để mở khóa hoàn toàn AudioContext trên Safari iOS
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

      // Lọc các camera sau (tránh camera trước, tránh ống kính siêu rộng ultra-wide / macro)
      const scored = vids.map((d) => {
        const lb = (d.label || '').toLowerCase();
        let score = 0;
        if (/back|rear|environment|sau/.test(lb)) score += 60;
        if (/front|user|selfie|trước|facetime/.test(lb)) score -= 120;
        if (/ultra|wide\s*0\.5|0\.5x|macro|tele|depth|tof|infrared/.test(lb)) score -= 35;
        if (/main|camera2 0|back camera$|rear camera$|wide(?!.*ultra)/.test(lb)) score += 25;
        return { id: d.deviceId, label: d.label, score };
      }).sort((a, b) => b.score - a.score);

      return scored[0] && scored[0].score > 0 ? scored[0].id : null;
    } catch (e) {
      return null;
    }
  }

  async function openRearCamera(videoEl, opts = {}) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Trình duyệt không hỗ trợ Camera (cần mở bằng HTTPS).');
    }

    const preferW = opts.width || 1920;
    const preferH = opts.height || 1080;
    let stream = null;

    // Bước 1: Thử ép cứng camera sau (exact: 'environment') để tuyệt đối không mở nhầm camera trước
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

    let lastErr = null;
    for (const constraints of attempts) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (stream) break;
      } catch (err) {
        lastErr = err;
      }
    }

    if (!stream) {
      throw lastErr || new Error('Không mở được Camera sau. Vui lòng kiểm tra quyền truy cập máy ảnh.');
    }

    // Tinh chỉnh lấy nét tự động liên tục nếu phần cứng hỗ trợ
    const track = stream.getVideoTracks()[0];
    if (track && typeof track.getCapabilities === 'function') {
      try {
        const caps = track.getCapabilities();
        const adv = [];
        if (caps.focusMode && caps.focusMode.includes('continuous')) adv.push({ focusMode: 'continuous' });
        if (adv.length) await track.applyConstraints({ advanced: adv });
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
    } catch (e) {
      return false;
    }
  }

  // ===================================================================
  // 3. XỬ LÝ ẢNH XÁM & INTEGRAL IMAGE (TÁI SỬ DỤNG BỘ ĐỆM)
  // ===================================================================
  function buildGrayAndIntegral(imageData) {
    const { width: w, height: h, data } = imageData;
    const { gray, integral } = getReusableBuffers(w, h);
    const stride = w + 1;

    // Xóa hàng 0 của bảng integral
    integral.fill(0, 0, stride);

    for (let y = 0; y < h; y++) {
      let rowSum = 0;
      const yOff = y * w;
      const iCur = (y + 1) * stride;
      const iPrev = y * stride;
      integral[iCur] = 0;
      for (let x = 0; x < w; x++) {
        const p = (yOff + x) << 2;
        const g = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
        gray[yOff + x] = g;
        rowSum += g;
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
  // 4. DÒ 4 MỐC GÓC CÓ KIỂM ĐỊNH BULLSEYE (KHỬ TRIỆT ĐỂ BÁO ẢO 3/4 GÓC)
  // ===================================================================
  function evaluateMarkerStructure(gray, integral, w, h, cx, cy, radius) {
    // 1. Lấy độ sáng nền giấy xung quanh mốc (vành ngoài từ 1.5R đến 2.4R)
    const paperMean = boxMean(integral, w, h, cx - radius * 2.4, cy - radius * 2.4, cx + radius * 2.4, cy + radius * 2.4);
    const innerMean = boxMean(integral, w, h, cx - radius * 1.05, cy - radius * 1.05, cx + radius * 1.05, cy + radius * 1.05);
    const centerR = Math.max(1.5, radius * 0.36);
    const centerMean = boxMean(integral, w, h, cx - centerR, cy - centerR, cx + centerR, cy + centerR);

    // Mốc phải nằm trên nền giấy tương đối sáng và tâm phải thực sự tối hơn nền rõ rệt
    if (paperMean < 95) return { valid: false, bonus: 0 };
    const centerContrast = paperMean - centerMean;
    if (centerContrast < 38) return { valid: false, bonus: 0 };

    // 2. Lấy mẫu 4 hướng (0°, 90°, 180°, 270°) ở 3 bán kính:
    //    - Vòng sáng giữa (~0.62R) cho Bullseye
    //    - Vòng viền ngoài (~0.92R)
    //    - Nền giấy trắng sát ngoài (~1.65R)
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.707, 0.707], [-0.707, 0.707], [0.707, -0.707], [-0.707, -0.707]];
    const sampleAt = (x, y) => {
      const ix = Math.max(0, Math.min(w - 1, Math.round(x)));
      const iy = Math.max(0, Math.min(h - 1, Math.round(y)));
      return gray[iy * w + ix];
    };

    let midRingBrightCnt = 0;
    let outerDarkCnt = 0;
    let paperBrightCnt = 0;
    let midSum = 0;
    let paperSum = 0;

    for (const [dx, dy] of dirs) {
      const gMid = sampleAt(cx + dx * radius * 0.62, cy + dy * radius * 0.62);
      const gOut = sampleAt(cx + dx * radius * 0.92, cy + dy * radius * 0.92);
      const gPap = sampleAt(cx + dx * radius * 1.65, cy + dy * radius * 1.65);

      midSum += gMid;
      paperSum += gPap;
      if (gMid > centerMean + 20) midRingBrightCnt++;
      if (gOut < paperMean - 25) outerDarkCnt++;
      if (gPap > centerMean + 32) paperBrightCnt++;
    }

    const avgPaperRing = paperSum / dirs.length;
    const avgMidRing = midSum / dirs.length;

    // Yêu cầu bắt buộc: Ít nhất 6/8 hướng quanh mốc phải là nền sáng sạch (loại bỏ đồ vật, bóng tối, tóc, bàn ghế)
    if (paperBrightCnt < 6 || avgPaperRing < 105) {
      return { valid: false, bonus: 0 };
    }

    // Dạng 1: Bullseye chuẩn CV 1239 (tâm đen + vòng sáng giữa + viền đen bao quanh)
    const isBullseye = midRingBrightCnt >= 5 && outerDarkCnt >= 5 && avgMidRing > centerMean + 18;
    // Dạng 2: Mốc vuông/tròn đặc (trường hợp in photo bị bệt vòng sáng giữa)
    const isSolidAnchor = (paperMean - innerMean) >= 34 && outerDarkCnt >= 5;

    if (!isBullseye && !isSolidAnchor) {
      return { valid: false, bonus: 0 };
    }

    return {
      valid: true,
      isBullseye,
      bonus: (isBullseye ? 36 : 12) + Math.min(35, centerContrast * 0.35)
    };
  }

  function findBestMarkerInRoi(gray, integral, w, h, rx, ry, rw, rh, expectCorner) {
    const x0 = Math.max(2, Math.floor(rx));
    const y0 = Math.max(2, Math.floor(ry));
    const x1 = Math.min(w - 2, Math.floor(rx + rw));
    const y1 = Math.min(h - 2, Math.floor(ry + rh));
    const bw = x1 - x0;
    const bh = y1 - y0;
    if (bw < 18 || bh < 18) return null;

    const winR = Math.max(12, Math.round(Math.min(bw, bh) * 0.22));
    const bin = new Uint8Array(bw * bh);
    for (let y = 0; y < bh; y++) {
      const gy = y0 + y;
      const gRow = gy * w;
      const bRow = y * bw;
      for (let x = 0; x < bw; x++) {
        const gx = x0 + x;
        const mean = boxMean(integral, w, h, gx - winR, gy - winR, gx + winR, gy + winR);
        bin[bRow + x] = gray[gRow + gx] < mean * 0.74 ? 1 : 0;
      }
    }

    const visited = new Uint8Array(bw * bh);
    const queue = new Int32Array(bw * bh);
    const minArea = Math.max(24, Math.round((w * h) * 0.000045));
    const maxArea = Math.max(2200, Math.round((w * h) * 0.0038));
    let best = null;

    for (let y = 2; y < bh - 2; y++) {
      for (let x = 2; x < bw - 2; x++) {
        const idx = y * bw + x;
        if (!bin[idx] || visited[idx]) continue;

        let head = 0, tail = 0;
        queue[tail++] = idx;
        visited[idx] = 1;
        let area = 0, sumX = 0, sumY = 0;
        let minX = x, maxX = x, minY = y, maxY = y;

        while (head < tail) {
          const cur = queue[head++];
          const cx = cur % bw;
          const cy = (cur - cx) / bw;
          area++;
          sumX += cx;
          sumY += cy;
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
        if (boxW < 7 || boxH < 7) continue;
        // Bỏ qua vật thể chạm sát mép vùng ROI
        if (minX <= 2 || minY <= 2 || maxX >= bw - 3 || maxY >= bh - 3) continue;

        const aspect = boxW / boxH;
        if (aspect < 0.72 || aspect > 1.38) continue;

        const fillRatio = area / (boxW * boxH);
        if (fillRatio < 0.28 || fillRatio > 0.96) continue;

        const cx = x0 + (minX + maxX) * 0.5;
        const cy = y0 + (minY + maxY) * 0.5;
        const radius = (boxW + boxH) * 0.25;

        // Kiểm định cấu trúc Bullseye / nền giấy sáng (chặn nhận diện giả từ nền phòng)
        const check = evaluateMarkerStructure(gray, integral, w, h, cx, cy, radius);
        if (!check.valid) continue;

        const targetX = expectCorner.includes('l') ? x0 + bw * 0.48 : x0 + bw * 0.52;
        const targetY = expectCorner.includes('t') ? y0 + bh * 0.48 : y0 + bh * 0.52;
        const distNorm = Math.hypot((cx - targetX) / bw, (cy - targetY) / bh);
        const aspectScore = 1 - Math.abs(1 - aspect);
        const score = aspectScore * 40 + check.bonus + (1 - distNorm) * 18;

        if (!best || score > best.score) {
          best = { x: cx, y: cy, w: boxW, h: boxH, area, isBullseye: check.isBullseye, score };
        }
      }
    }
    return best;
  }

  function detectFourCorners(canvas, customRois = null) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const { gray, integral, w, h } = buildGrayAndIntegral(imgData);

    const rois = customRois || {
      tl: { x: 0, y: 0, w: w * 0.28, h: h * 0.24 },
      tr: { x: w * 0.72, y: 0, w: w * 0.28, h: h * 0.24 },
      bl: { x: 0, y: h * 0.76, w: w * 0.28, h: h * 0.24 },
      br: { x: w * 0.72, y: h * 0.76, w: w * 0.28, h: h * 0.24 }
    };

    const tl = findBestMarkerInRoi(gray, integral, w, h, rois.tl.x, rois.tl.y, rois.tl.w, rois.tl.h, 'tl');
    const tr = findBestMarkerInRoi(gray, integral, w, h, rois.tr.x, rois.tr.y, rois.tr.w, rois.tr.h, 'tr');
    const bl = findBestMarkerInRoi(gray, integral, w, h, rois.bl.x, rois.bl.y, rois.bl.w, rois.bl.h, 'bl');
    const br = findBestMarkerInRoi(gray, integral, w, h, rois.br.x, rois.br.y, rois.br.w, rois.br.h, 'br');

    let validGeometry = !!(tl && tr && bl && br);
    if (validGeometry) {
      // 1. Kiểm tra kích thước 4 mốc phải đồng đều nhau (loại bỏ ghép ngẫu nhiên 4 đốm kích cỡ khác nhau)
      const sizes = [tl, tr, bl, br].map((m) => (m.w + m.h) * 0.5);
      const minS = Math.min(...sizes);
      const maxS = Math.max(...sizes);
      if (maxS / Math.max(1, minS) > 2.25) validGeometry = false;

      // 2. Kiểm tra thứ tự tọa độ đúng 4 góc
      if (tl.x >= tr.x || bl.x >= br.x || tl.y >= bl.y || tr.y >= br.y) validGeometry = false;

      // 3. Kiểm tra tỷ lệ hình chữ nhật phối cảnh CV 1239 (chuẩn = 1.410)
      if (validGeometry) {
        const topW = Math.hypot(tr.x - tl.x, tr.y - tl.y);
        const botW = Math.hypot(br.x - bl.x, br.y - bl.y);
        const leftH = Math.hypot(bl.x - tl.x, bl.y - tl.y);
        const rightH = Math.hypot(br.x - tr.x, br.y - tr.y);
        const ratioW = Math.min(topW, botW) / Math.max(1, Math.max(topW, botW));
        const ratioH = Math.min(leftH, rightH) / Math.max(1, Math.max(leftH, rightH));
        const aspect = ((leftH + rightH) / 2) / Math.max(1, (topW + botW) / 2);
        if (ratioW < 0.80 || ratioH < 0.80 || aspect < 1.12 || aspect > 1.74) {
          validGeometry = false;
        }
      }
    }

    return {
      foundAll: validGeometry,
      corners: { tl, tr, bl, br },
      foundCount: [tl, tr, bl, br].filter(Boolean).length
    };
  }

  // Bộ ổn định 4 góc liên tiếp cho chế độ Quét toàn màn hình
  function createCornerStabilizer(requiredFrames = 2, maxJitterPx = 18) {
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
  // 5. HOMOGRAPHY & DUỖI PHẲNG PHIẾU A4 (TÁI SỬ DỤNG CANVAS)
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
  // 6. HẬU KIỂM MỐC NỘI BỘ CV 1239 & ĐỌC ĐỘ ĐẬM Ô TÔ THEO ĐỘ NHẠY
  // ===================================================================
  function getSensitivityProfile(level = 'normal') {
    if (level === 'light') {
      return { absFloor: 0.21, relGap: 0.10, dynBoost: 0.11, tfThr: 0.22 };
    }
    if (level === 'strict') {
      return { absFloor: 0.32, relGap: 0.13, dynBoost: 0.16, tfThr: 0.32 };
    }
    return { absFloor: 0.26, relGap: 0.11, dynBoost: 0.14, tfThr: 0.27 };
  }

  function refineAnchorOffset(gray, integral, w, h, ptX, ptY) {
    const expX = Math.round((ptX + 3.8) * SCALE);
    const expY = Math.round((ptY + 3.8) * SCALE);
    const search = 12;
    const half = 6;
    const bg = boxMean(integral, w, h, expX - 30, expY - 30, expX + 30, expY + 30);
    let bestDark = 255, bestDx = 0, bestDy = 0;

    for (let dy = -search; dy <= search; dy += 2) {
      for (let dx = -search; dx <= search; dx += 2) {
        const m = boxMean(integral, w, h, expX + dx - half, expY + dy - half, expX + dx + half, expY + dy + half);
        if (m < bestDark) { bestDark = m; bestDx = dx; bestDy = dy; }
      }
    }
    const found = (bg - bestDark) >= 38 && bg >= 90;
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

  function pickShadedIndex(scores, absFloor = 0.26, relGap = 0.11, dynBoost = 0.14) {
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
    const { gray, integral, w, h } = buildGrayAndIntegral(imgData);

    // Vi chỉnh & kiểm chứng 4 mốc đen nội bộ CV 1239
    const offTop = refineAnchorOffset(gray, integral, w, h, 501.4, 93.7);
    const offP1 = refineAnchorOffset(gray, integral, w, h, 161.7, 278.2);
    const offP2 = refineAnchorOffset(gray, integral, w, h, 161.7, 453.6);
    const offP3 = refineAnchorOffset(gray, integral, w, h, 293.4, 564.2);
    const verifiedAnchors = [offTop, offP1, offP2, offP3].filter((o) => o.found).length;

    const p1Count = Math.min(40, Math.max(0, Number(structure.p1_count ?? 18)));
    const p2Count = Math.min(8, Math.max(0, Number(structure.p2_count ?? 4)));
    const p3Count = Math.min(6, Math.max(0, Number(structure.p3_count ?? 6)));

    // 1. Đọc Số báo danh 8 cột (hỗ trợ chuẩn 8 số cuối mã vnEdu — giữ cả vị trí mờ '?' trong sbdPattern)
    let sbd = '';
    let sbdPattern = '';
    L.SBD.colsX.forEach((cx) => {
      const sc = L.SBD.rowsY.map((cy) => sampleBubbleDarkness(gray, integral, w, h, cx, cy, L.SBD.r, offTop.dx, offTop.dy));
      const pick = pickShadedIndex(sc, prof.absFloor + 0.01, prof.relGap, prof.dynBoost);
      if (pick.idx >= 0) {
        sbd += String(pick.idx);
        sbdPattern += String(pick.idx);
      } else {
        sbdPattern += '?';
      }
    });

    // 2. Đọc Mã đề 4 số (VD: 0201)
    let examCode = '';
    let codeDigits = 0;
    L.EXAM_CODE.colsX.forEach((cx) => {
      const sc = L.EXAM_CODE.rowsY.map((cy) => sampleBubbleDarkness(gray, integral, w, h, cx, cy, L.EXAM_CODE.r, offTop.dx, offTop.dy));
      const pick = pickShadedIndex(sc, prof.absFloor + 0.01, prof.relGap, prof.dynBoost);
      if (pick.idx >= 0) { examCode += String(pick.idx); codeDigits++; }
      else examCode += '0';
    });
    if (codeDigits === 0) examCode = '0000';

    // 3. Đọc Phần I (Trắc nghiệm A-B-C-D)
    const p1 = {};
    const letters = ['A', 'B', 'C', 'D'];
    for (let q = 1; q <= p1Count; q++) {
      const bIdx = Math.floor((q - 1) / 10);
      const rIdx = (q - 1) % 10;
      const cols = L.P1.blocksX[bIdx];
      const cy = L.P1.rowsY[rIdx];
      const sc = cols.map((cx) => sampleBubbleDarkness(gray, integral, w, h, cx, cy, L.P1.r, offP1.dx, offP1.dy));
      const pick = pickShadedIndex(sc, prof.absFloor, prof.relGap, prof.dynBoost);
      p1[String(q)] = pick.idx < 0 ? '' : (pick.multi ? 'MULTI' : letters[pick.idx]);
    }

    // 4. Đọc Phần II (Đúng / Sai — 4 ý a, b, c, d mỗi câu)
    const p2 = {};
    const subL = ['a', 'b', 'c', 'd'];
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

    // 5. Đọc Phần III (Trả lời ngắn — 4 cột mỗi câu)
    const p3 = {};
    for (let q = 1; q <= p3Count; q++) {
      const cols = L.P3.questionsX[q - 1];
      let val = '';
      cols.forEach((cx, ci) => {
        const validRows = L.P3.colValidRowIdx[ci];
        const sc = validRows.map((rIdx) => sampleBubbleDarkness(gray, integral, w, h, cx, L.P3.rowsY[rIdx], L.P3.r, offP3.dx, offP3.dy));
        const pick = pickShadedIndex(sc, prof.absFloor + 0.01, prof.relGap, prof.dynBoost);
        if (pick.idx >= 0) {
          val += L.P3.rowLabels[validRows[pick.idx]];
        }
      });
      p3[String(q)] = val;
    }

    return {
      sbd,
      sbdPattern,
      examCode,
      p1,
      p2,
      p3,
      verifiedAnchors,
      offsets: { offTop, offP1, offP2, offP3 }
    };
  }

  // ===================================================================
  // 7. NHẬN DIỆN HỌC SINH TỰ ĐỘNG TỪ 8 SỐ CUỐI MÃ VNEDU (3 TẦNG AN TOÀN)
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

    const prefSet = Array.isArray(preferredClassIds) && preferredClassIds.length
      ? new Set(preferredClassIds.map(String))
      : null;

    const isPreferred = (st) => !prefSet || prefSet.has(String(st.class_id || st.class_code || ''));

    // Tầng 1: Khớp tuyệt đối 8 số cuối mã vnEdu (hoặc khớp trọn chuỗi nếu học sinh chỉ tô đuôi ngắn)
    const exactMatches = students.filter((st) => {
      const fullCode = String(st.vnedu_code || '').replace(/\D/g, '');
      if (!fullCode) return false;
      const last8 = getLast8Digits(fullCode);
      if (cleanSbd.length === 8) return last8 === cleanSbd;
      return fullCode.endsWith(cleanSbd) || last8.endsWith(cleanSbd);
    });

    if (exactMatches.length === 1) {
      return { matched: exactMatches[0], confidence: 'exact', ambiguous: false, suggestions: [] };
    }
    if (exactMatches.length > 1) {
      const inPref = exactMatches.filter(isPreferred);
      if (inPref.length === 1) {
        return { matched: inPref[0], confidence: 'exact_class_filtered', ambiguous: false, suggestions: [] };
      }
      // Trùng SBD cùng phạm vi -> tuyệt đối không gán nhầm, yêu cầu chọn xác nhận
      return {
        matched: null,
        confidence: 'duplicate',
        ambiguous: true,
        suggestions: (inPref.length ? inPref : exactMatches).slice(0, 4)
      };
    }

    // Tầng 2: Cứu lỗi tô mờ / thiếu đúng 1 cột số (so khớp theo vị trí 8 cột)
    const target8 = pat.length === 8 ? pat : cleanSbd.padStart(8, '?');
    const knownCount = (target8.match(/[0-9]/g) || []).length;
    if (knownCount < 6) {
      return { matched: null, confidence: 'none', ambiguous: false, suggestions: [] };
    }

    const fuzzyCandidates = [];
    for (const st of students) {
      const last8 = getLast8Digits(st.vnedu_code);
      if (!last8) continue;
      let mismatch = 0;
      let missing = 0;
      for (let i = 0; i < 8; i++) {
        if (target8[i] === '?') missing++;
        else if (target8[i] !== last8[i]) mismatch++;
      }
      const dist = mismatch + missing;
      if (dist <= 2 && mismatch <= 1) {
        fuzzyCandidates.push({
          student: st,
          dist,
          pref: isPreferred(st) ? 0 : 1
        });
      }
    }

    fuzzyCandidates.sort((a, b) => a.dist - b.dist || a.pref - b.pref);
    if (fuzzyCandidates.length === 1 && fuzzyCandidates[0].dist === 1 && fuzzyCandidates[0].pref === 0) {
      // Sai/thiếu đúng 1 chữ số và duy nhất 1 em trong lớp khớp -> gợi ý độ tin cậy cao
      return {
        matched: fuzzyCandidates[0].student,
        confidence: 'fuzzy_auto',
        ambiguous: false,
        suggestions: [fuzzyCandidates[0].student]
      };
    }

    if (fuzzyCandidates.length > 0) {
      return {
        matched: null,
        confidence: 'fuzzy_review',
        ambiguous: true,
        suggestions: fuzzyCandidates.slice(0, 3).map((x) => x.student)
      };
    }

    return { matched: null, confidence: 'none', ambiguous: false, suggestions: [] };
  }

  // ===================================================================
  // 8. CHẤM ĐIỂM CHUẨN CV 7991 & BỘ GD&ĐT 2018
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
    const p2Scale = Array.isArray(structure.p2_scale) && structure.p2_scale.length === 4
      ? structure.p2_scale.map(Number)
      : [0.1, 0.25, 0.5, 1.0];
    const p3Count = Math.min(6, Math.max(0, Number(structure.p3_count ?? 6)));
    const p3Pts = Number(structure.p3_pts ?? 0.5);

    const allCodes = Object.keys(answerKeys || {});
    let codeUsed = forcedExamCode || scanned.examCode || '0000';
    let keyObj = answerKeys[codeUsed];
    if (!keyObj && allCodes.length === 1) {
      codeUsed = allCodes[0];
      keyObj = answerKeys[codeUsed];
    }

    const keyFound = !!keyObj;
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
    const p2Detail = {};
    const subL = ['a', 'b', 'c', 'd'];
    for (let q = 1; q <= p2Count; q++) {
      const k = String(q);
      const stuObj = scanned.p2[k] || {};
      const ansObj = kP2[k] || {};
      let rightSub = 0;
      const subs = {};
      subL.forEach((s) => {
        const sv = stuObj[s];
        const av = ansObj[s];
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
      const stu = scanned.p3[k] || '';
      const ansRaw = String(kP3[k] || '');
      const accepted = ansRaw.split('|').map(normShortAns).filter(Boolean);
      const stuNorm = normShortAns(stu);
      const status = !stuNorm ? 'blank' : (accepted.includes(stuNorm) ? 'correct' : 'wrong');
      if (status === 'correct') { p3Correct++; scoreP3 += p3Pts; }
      p3Detail[k] = { stu, ans: ansRaw, status };
    }

    const r2 = (n) => Math.round(n * 100) / 100;
    scoreP1 = r2(scoreP1);
    scoreP2 = r2(scoreP2);
    scoreP3 = r2(scoreP3);

    return {
      examCodeUsed: codeUsed,
      keyFound,
      score_p1: scoreP1,
      score_p2: scoreP2,
      score_p3: scoreP3,
      total_score: r2(scoreP1 + scoreP2 + scoreP3),
      p1Correct,
      p1Count,
      p2Count,
      p3Correct,
      p3Count,
      p1Detail,
      p2Detail,
      p3Detail
    };
  }

  // ===================================================================
  // 9. VẼ PHẢN HỒI MÀU XANH / ĐỎ / VÀNG & CẮT ẢNH TÊN (TÁI SỬ DỤNG CANVAS)
  // ===================================================================
  function renderAnnotatedSheet(warpedCanvas, scanned, graded, structure = {}, matchedStudent = null) {
    const L = NP.CV1239.LAYOUT;
    const { canvas: c, ctx } = getAnnotateCanvas();
    ctx.clearRect(0, 0, WARP_W, WARP_H);
    ctx.drawImage(warpedCanvas, 0, 0);

    const off = scanned.offsets || { offP1: { dx: 0, dy: 0 }, offP2: { dx: 0, dy: 0 }, offP3: { dx: 0, dy: 0 } };

    const drawCircleMark = (cxPt, cyPt, rPt, dx, dy, fillStyle, strokeStyle) => {
      const x = cxPt * SCALE + dx;
      const y = cyPt * SCALE + dy;
      const r = rPt * SCALE + 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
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
      const q = Number(qStr);
      const det = graded.p1Detail[qStr];
      const bIdx = Math.floor((q - 1) / 10);
      const rIdx = (q - 1) % 10;
      const cols = L.P1.blocksX[bIdx];
      const cy = L.P1.rowsY[rIdx];
      const stuIdx = letters.indexOf(det.stu);
      const ansIdx = letters.indexOf(det.ans);

      if (det.status === 'correct' && stuIdx >= 0) {
        drawCircleMark(cols[stuIdx], cy, L.P1.r, off.offP1.dx, off.offP1.dy, GREEN_F, GREEN_S);
      } else {
        if (stuIdx >= 0) drawCircleMark(cols[stuIdx], cy, L.P1.r, off.offP1.dx, off.offP1.dy, RED_F, RED_S);
        if (ansIdx >= 0) drawCircleMark(cols[ansIdx], cy, L.P1.r, off.offP1.dx, off.offP1.dy, GOLD_F, GOLD_S);
      }
    });

    const subL = ['a', 'b', 'c', 'd'];
    Object.keys(graded.p2Detail).forEach((qStr) => {
      const q = Number(qStr);
      const det = graded.p2Detail[qStr];
      const [xT, xF] = L.P2.questionsX[q - 1];
      subL.forEach((sub, rIdx) => {
        const sd = det.subs[sub];
        const cy = L.P2.rowsY[rIdx];
        if (sd.status === 'correct') {
          drawCircleMark(sd.stu ? xT : xF, cy, L.P2.r, off.offP2.dx, off.offP2.dy, GREEN_F, GREEN_S);
        } else {
          if (sd.stu === true || sd.stu === false) {
            drawCircleMark(sd.stu ? xT : xF, cy, L.P2.r, off.offP2.dx, off.offP2.dy, RED_F, RED_S);
          }
          if (sd.ans === true || sd.ans === false) {
            drawCircleMark(sd.ans ? xT : xF, cy, L.P2.r, off.offP2.dx, off.offP2.dy, GOLD_F, GOLD_S);
          }
        }
      });
    });

    const p3BoxX = [38.7, 124.6, 210.7, 296.6, 384.3, 472.1];
    Object.keys(graded.p3Detail).forEach((qStr) => {
      const q = Number(qStr);
      const det = graded.p3Detail[qStr];
      const bx = p3BoxX[q - 1] * SCALE + off.offP3.dx;
      const by = 602 * SCALE + off.offP3.dy;
      ctx.save();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = det.status === 'correct' ? GREEN_S : det.status === 'blank' ? GOLD_S : RED_S;
      ctx.fillStyle = det.status === 'correct' ? GREEN_F : det.status === 'blank' ? GOLD_F : RED_F;
      ctx.fillRect(bx + 6, by, 158, 30);
      ctx.strokeRect(bx + 6, by, 158, 30);
      ctx.font = 'bold 18px Arial, sans-serif';
      ctx.fillStyle = '#18223A';
      const label = det.status === 'correct' ? `✓ ${det.stu}` : `${det.stu || 'Trống'} → ${det.ans || '?'}`;
      ctx.fillText(label, bx + 12, by + 22);
      ctx.restore();
    });

    // Đóng khung bảng điểm (kèm Tên + Lớp tự nhận diện nếu có)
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
      const nm = `${matchedStudent.full_name || ''} (${matchedStudent.class_code || ''})`.slice(0, 24);
      ctx.fillText(nm, 92, 354);
    }
    ctx.restore();

    const nc = L.NAME_CROP;
    const { canvas: cropC, ctx: cropCtx } = getCropCanvas(Math.round(nc.w * SCALE), Math.round(nc.h * SCALE));
    cropCtx.drawImage(
      warpedCanvas,
      nc.x * SCALE, nc.y * SCALE, nc.w * SCALE, nc.h * SCALE,
      0, 0, cropC.width, cropC.height
    );

    return {
      sheetDataUrl: c.toDataURL('image/jpeg', 0.78),
      nameCropDataUrl: cropC.toDataURL('image/jpeg', 0.82)
    };
  }

  // ===================================================================
  // 10. QUY TRÌNH CHẤM 1 CHẠM (TỰ ĐỘNG HẬU KIỂM & KHỚP 8 SỐ VNEDU)
  // ===================================================================
  function processCanvas(srcCanvas, options = {}) {
    if (!NP.CV1239) throw new Error('Chưa tải bản đồ tọa độ phiếu CV 1239 (omr-sheet-cv1239.js).');
    const det = options.manualCorners
      ? { foundAll: true, corners: options.manualCorners }
      : detectFourCorners(srcCanvas, options.rois || null);

    if (!det.foundAll) {
      return { ok: false, reason: 'corners_not_found', foundCount: det.foundCount || 0, corners: det.corners };
    }

    const warpedCanvas = warpSheetToCanonical(srcCanvas, det.corners);
    const scanned = readAllFields(warpedCanvas, options.structure || {}, options.sensitivity || 'normal');

    // Hậu kiểm bắt buộc ở chế độ tự động: phải nhận diện ít nhất 2/4 mốc đen nội bộ CV 1239
    if (!options.manualCorners && !options.skipAnchorVerify && scanned.verifiedAnchors < 2) {
      return {
        ok: false,
        reason: 'not_cv1239_sheet',
        foundCount: 0,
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
    version: '3.5',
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
