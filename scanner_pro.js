/**
 * ============================================================================
 * ĐOÀN TRƯỜNG THPT CHU VĂN AN A — SCANNER PRO V39.7 (UNIFIED 3-MODE ENGINE)
 * - 3 chế độ đồng nhất: Camera tự động • Chụp ảnh máy (tự nén/xoay) • Quét nhiều ảnh
 * - Thác 4 tầng: QR (Ưu tiên #1) -> Mã vạch 1D -> 4 số dưới mã vạch -> Tên đỏ + NS
 * - Đồng bộ âm báo & rung theo Cài đặt người dùng (V39.soundMode)
 * - Thanh tiến trình quét hàng loạt + Khung chốt nhanh 1 chạm cho ảnh mờ
 * ============================================================================
 */
(function initCvaScannerProV397() {
  'use strict';

  const K_LENS = 'CVA_V37_LENS_ID';
  const FMTS_QR = ['qr_code'];
  const FMTS_1D = ['code_128', 'code_39', 'ean_13', 'itf'];
  const FMTS_ALL = ['qr_code', 'code_128', 'code_39', 'ean_13', 'itf'];
  const TESS_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

  const CARD_STOP_WORDS = new Set([
    'truong', 'thpt', 'chu', 'van', 'an', 'toan', 'ton', 'trong', 'yeu', 'thuong',
    'ngay', 'sinh', 'hoc', 'lop', 'nien', 'khoa', 'gia', 'dinh', 'sdt', 'the'
  ]);

  const S = {
    active: false, busy: false, ocrRunning: false, fileBusy: false,
    stream: null, track: null, loopTimer: null,
    nativeQr: null, native1D: null, wasmDet: null, wasmProm: null,
    ocrNumWorker: null, ocrNumProm: null,
    ocrVieWorker: null, ocrVieProm: null,
    rearLenses: [], lensIdx: 0, zoom: 1.5, flash: false,
    passNum: 0, openedAt: 0, stableSince: 0, lastOcrAt: 0,
    prevMotionBuf: null, recentScans: new Map(),
    audioCtx: null, toastTimer: null, boundOverlay: false
  };

  let workC = null, workX = null, motC = null, motX = null;

  function normVN(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9\/\-\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function escH(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function getStudents() {
    return (window.V39_CORE && typeof window.V39_CORE.getStudentsFlat === 'function')
      ? window.V39_CORE.getStudentsFlat() : [];
  }
  function findStu(raw) {
    return (window.V39_CORE && typeof window.V39_CORE.findStuByCode === 'function')
      ? window.V39_CORE.findStuByCode(raw) : null;
  }
  function getWorkC(w, h) {
    if (!workC) { workC = document.createElement('canvas'); workX = workC.getContext('2d', { willReadFrequently: true }); }
    if (workC.width !== w || workC.height !== h) { workC.width = w; workC.height = h; }
    return { c: workC, x: workX };
  }
  function nextFrameYield() {
    return new Promise(r => setTimeout(r, 16));
  }

  function warmAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!S.audioCtx) S.audioCtx = new AC();
      if (S.audioCtx.state === 'suspended') S.audioCtx.resume().catch(() => {});
    } catch (e) {}
  }

  // Đồng bộ 100% âm bíp & rung với Cài đặt (BOTH | VIBRATE | OFF)
  function beep(ok) {
    if (typeof window.triggerSensoryFeedbackV396 === 'function') {
      window.triggerSensoryFeedbackV396(ok !== false);
      return;
    }
    const mode = (window.V39 && window.V39.soundMode) || 'BOTH';
    if (mode === 'OFF') return;
    try { if (navigator.vibrate) navigator.vibrate(ok ? [35, 25, 35] : [80]); } catch (e) {}
    if (mode === 'VIBRATE') return;
    try {
      warmAudio();
      if (S.audioCtx) {
        const o = S.audioCtx.createOscillator(), g = S.audioCtx.createGain();
        o.type = ok ? 'sine' : 'sawtooth'; o.frequency.value = ok ? 1180 : 280; g.gain.value = 0.14;
        o.connect(g); g.connect(S.audioCtx.destination); o.start();
        setTimeout(() => { try { o.stop(); } catch (e) {} }, 125);
      }
    } catch (e) {}
  }

  // ==================== 1. CÁC BỘ GIẢI MÃ TẦNG 1 (QR) & TẦNG 2 (MÃ VẠCH 1D) ====================
  async function ensureDetectors() {
    if (!S.nativeQr && 'BarcodeDetector' in window) {
      try {
        const sup = await window.BarcodeDetector.getSupportedFormats();
        if (sup.includes('qr_code')) S.nativeQr = new window.BarcodeDetector({ formats: FMTS_QR });
        const use1D = FMTS_1D.filter(x => sup.includes(x));
        if (use1D.length) S.native1D = new window.BarcodeDetector({ formats: use1D });
      } catch (e) {}
    }
    if (!S.wasmDet && !S.wasmProm) {
      S.wasmProm = (async () => {
        for (const u of [
          'https://cdn.jsdelivr.net/npm/barcode-detector@2/dist/es/ponyfill.min.js',
          'https://fastly.jsdelivr.net/npm/barcode-detector@2/dist/es/ponyfill.min.js'
        ]) {
          try {
            const m = await import(u);
            const BD = m.BarcodeDetector || (m.default && m.default.BarcodeDetector) || m.default;
            if (typeof BD === 'function') { S.wasmDet = new BD({ formats: FMTS_ALL }); return S.wasmDet; }
          } catch (e) {}
        }
        return null;
      })();
    }
    return S.wasmProm;
  }

  async function detectWith(det, src) {
    if (!det) return null;
    try {
      const list = await det.detect(src);
      if (list && list.length) {
        for (const it of list) if (it && it.rawValue && findStu(it.rawValue)) return { raw: it.rawValue, fmt: it.format || 'CODE' };
        if (list[0] && list[0].rawValue) return { raw: list[0].rawValue, fmt: list[0].format || 'CODE' };
      }
    } catch (e) {}
    return null;
  }

  function enhance1DStrip(ctx, w, h) {
    const img = ctx.getImageData(0, 0, w, h), d = img.data, n = w * h, g = new Uint8Array(n);
    let mn = 255, mx = 0;
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const y = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
      g[p] = y; if (y < mn) mn = y; if (y > mx) mx = y;
    }
    const sc = 255 / Math.max(24, mx - mn), vs = new Uint8Array(n);
    for (let y = 1; y < h - 1; y++) {
      const r = y * w;
      for (let x = 0; x < w; x++) {
        const k = r + x, s = (((g[k - w] + (g[k] << 1) + g[k + w]) >> 2) - mn) * sc;
        vs[k] = s < 0 ? 0 : (s > 255 ? 255 : s);
      }
    }
    for (let y = 1; y < h - 1; y++) {
      const r = y * w;
      for (let x = 1; x < w - 1; x++) {
        const k = r + x;
        let v = 3 * vs[k] - vs[k - 1] - vs[k + 1];
        v = v < 0 ? 0 : (v > 255 ? 255 : v);
        const o = k << 2; d[o] = d[o + 1] = d[o + 2] = v;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function buildQrCropCanvas(src, sx, sy, sw, sh, inv) {
    const pad = 22, inner = 340, tot = inner + pad * 2;
    const { c, x } = getWorkC(tot, tot);
    x.fillStyle = '#FFF'; x.fillRect(0, 0, tot, tot);
    x.drawImage(src, sx, sy, sw, sh, pad, pad, inner, inner);
    const img = x.getImageData(pad, pad, inner, inner), d = img.data, n = inner * inner, g = new Uint8Array(n), hist = new Uint32Array(256);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const y = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
      g[p] = y; hist[y]++;
    }
    const cl = Math.floor(n * 0.03); let lo = 0, hi = 255, ac = 0;
    for (let i = 0; i < 256; i++) { ac += hist[i]; if (ac >= cl) { lo = i; break; } }
    ac = 0; for (let i = 255; i >= 0; i--) { ac += hist[i]; if (ac >= cl) { hi = i; break; } }
    const sc = 255 / Math.max(20, hi - lo);
    for (let p = 0; p < n; p++) { const s = (g[p] - lo) * sc; g[p] = s < 0 ? 0 : (s > 255 ? 255 : s); }
    for (let y = 1; y < inner - 1; y++) {
      const r = y * inner;
      for (let ix = 1; ix < inner - 1; ix++) {
        const k = r + ix;
        let v = 5 * g[k] - g[k - 1] - g[k + 1] - g[k - inner] - g[k + inner];
        v = v < 0 ? 0 : (v > 255 ? 255 : v);
        if (inv) v = 255 - v;
        const o = k << 2; d[o] = d[o + 1] = d[o + 2] = v;
      }
    }
    x.putImageData(img, pad, pad);
    return { c, x };
  }

  // TẦNG 1: Ưu tiên quét Mã QR (toàn ảnh + vùng góc phải thẻ + jsQR dự phòng)
  async function tryTier1Qr(src, sw, sh, roi, isFullPhoto) {
    let hit = (await detectWith(S.nativeQr, src)) || (isFullPhoto ? await detectWith(S.wasmDet, src) : null);
    if (hit && findStu(hit.raw)) return { stu: findStu(hit.raw), tag: 'QR' };

    const qrX = Math.floor(roi.x + roi.w * 0.56);
    const qrS = Math.max(100, Math.min(sw - qrX, Math.floor(roi.w * 0.44)));
    const qrH = Math.min(sh - roi.y, Math.max(qrS, Math.floor(roi.h * 0.64)));
    const { c, x } = buildQrCropCanvas(src, qrX, roi.y, qrS, qrH, false);
    hit = (await detectWith(S.nativeQr, c)) || (await detectWith(S.wasmDet, c));
    if (hit && findStu(hit.raw)) return { stu: findStu(hit.raw), tag: 'QR' };

    if (typeof window.jsQR === 'function') {
      try {
        const j = window.jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
        if (j && j.data && findStu(j.data)) return { stu: findStu(j.data), tag: 'QR' };
      } catch (e) {}
      // Với ảnh chụp toàn khung, thử jsQR thêm trên toàn ảnh thu gọn 720px phòng thẻ đặt lệch
      if (isFullPhoto) {
        const tw = Math.min(720, sw), th = Math.max(200, Math.round(tw * (sh / Math.max(1, sw))));
        const fullC = getWorkC(tw, th);
        fullC.x.drawImage(src, 0, 0, sw, sh, 0, 0, tw, th);
        try {
          const j2 = window.jsQR(fullC.x.getImageData(0, 0, tw, th).data, tw, th, { inversionAttempts: 'attemptBoth' });
          if (j2 && j2.data && findStu(j2.data)) return { stu: findStu(j2.data), tag: 'QR' };
        } catch (e2) {}
      }
    }
    return null;
  }

  // TẦNG 2: Quét Mã vạch 1D tăng nét ngang
  async function tryTier2Barcode(src, roi) {
    let hit = await detectWith(S.native1D, src);
    if (hit && findStu(hit.raw)) return { stu: findStu(hit.raw), tag: 'Mã vạch' };

    const cw = Math.min(960, Math.max(300, roi.w));
    const ch = Math.max(150, Math.floor(cw * (roi.h / Math.max(1, roi.w))));
    const { c, x } = getWorkC(cw, ch);
    x.drawImage(src, roi.x, roi.y, roi.w, roi.h, 0, 0, cw, ch);
    enhance1DStrip(x, cw, ch);
    hit = (await detectWith(S.wasmDet, c)) || (await detectWith(S.native1D, c));
    if (hit && findStu(hit.raw)) return { stu: findStu(hit.raw), tag: 'Mã vạch' };
    return null;
  }

  // ==================== 2. TẦNG 3 (OCR 4 SỐ DƯỚI MÃ VẠCH) & TẦNG 4 (OCR TÊN + NS) ====================
  function loadTesseractOnce() {
    return new Promise((resolve, reject) => {
      if (window.Tesseract) { resolve(); return; }
      const ex = document.querySelector(`script[src="${TESS_CDN}"]`);
      if (ex) { ex.addEventListener('load', () => resolve()); ex.addEventListener('error', reject); return; }
      const s = document.createElement('script'); s.src = TESS_CDN; s.async = true;
      s.onload = () => resolve(); s.onerror = reject; document.head.appendChild(s);
    });
  }

  async function ensureNumOcrWorker() {
    if (S.ocrNumWorker) return S.ocrNumWorker;
    if (S.ocrNumProm) return S.ocrNumProm;
    S.ocrNumProm = (async () => {
      try {
        await loadTesseractOnce();
        const w = await window.Tesseract.createWorker('eng', 1);
        await w.setParameters({ tessedit_char_whitelist: '0123456789', tessedit_pageseg_mode: '6' });
        S.ocrNumWorker = w;
        return w;
      } catch (e) { S.ocrNumProm = null; return null; }
    })();
    return S.ocrNumProm;
  }

  async function ensureVieOcrWorker() {
    if (S.ocrVieWorker) return S.ocrVieWorker;
    if (S.ocrVieProm) return S.ocrVieProm;
    S.ocrVieProm = (async () => {
      try {
        await loadTesseractOnce();
        const onLog = m => {
          if (S.active && m && m.status === 'loading language traineddata' && typeof m.progress === 'number') {
            setStatus(`Đang tải bộ đọc Tiếng Việt (${Math.round(m.progress * 100)}%)...`);
          }
        };
        let w = null;
        try { w = await window.Tesseract.createWorker('vie', 1, { logger: onLog }); }
        catch (eVie) { w = await window.Tesseract.createWorker('eng', 1, { logger: onLog }); }
        await w.setParameters({ tessedit_pageseg_mode: '6' });
        S.ocrVieWorker = w;
        return w;
      } catch (e) { S.ocrVieProm = null; return null; }
    })();
    return S.ocrVieProm;
  }

  function buildSoftEnhancedCanvas(src, sx, sy, sw, sh, targetW, mode) {
    const tw = Math.min(targetW, Math.max(420, sw));
    const th = Math.max(80, Math.floor(tw * (sh / Math.max(1, sw))));
    const c = document.createElement('canvas'); c.width = tw; c.height = th;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, tw, th);
    x.drawImage(src, sx, sy, sw, sh, 0, 0, tw, th);

    const img = x.getImageData(0, 0, tw, th), d = img.data, n = tw * th, g = new Uint8Array(n), hist = new Uint32Array(256);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      let y;
      if (mode === 'RED_INK') {
        const r = d[i], gr = d[i + 1], b = d[i + 2];
        y = Math.max(0, Math.min(255, Math.round(0.22 * r + 0.58 * gr + 0.20 * b - Math.max(0, r - 0.55 * gr - 0.45 * b) * 0.9)));
      } else if (mode === 'BLUE_INK') {
        y = Math.round(0.62 * d[i] + 0.28 * d[i + 1] + 0.10 * d[i + 2]);
      } else {
        y = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
      }
      g[p] = y; hist[y]++;
    }
    const loCut = Math.floor(n * 0.02), hiCut = Math.floor(n * 0.92);
    let lo = 0, hi = 255, acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= loCut) { lo = v; break; } }
    acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= (n - hiCut)) { hi = v; break; } }
    const sc = 255 / Math.max(28, hi - lo);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      let v = Math.round((g[p] - lo) * sc);
      v = v < 0 ? 0 : (v > 205 ? 255 : v);
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return c;
  }

  // TẦNG 3: Đọc nhanh dãy số dưới mã vạch (chỉ 0-9)
  async function tryTier3BarcodeDigits(src, roi, isFullPhoto) {
    const wNum = await ensureNumOcrWorker();
    if (!wNum) return null;
    const sx = isFullPhoto ? roi.x : Math.floor(roi.x + roi.w * 0.08);
    const sy = isFullPhoto ? Math.floor(roi.y + roi.h * 0.55) : Math.floor(roi.y + roi.h * 0.66);
    const sw = isFullPhoto ? roi.w : Math.max(120, Math.floor(roi.w * 0.84));
    const sh = isFullPhoto ? Math.max(60, Math.floor(roi.h * 0.43)) : Math.max(40, Math.floor(roi.h * 0.32));
    const c = buildSoftEnhancedCanvas(src, sx, sy, sw, sh, 740, 'GRAY');
    try {
      const r = await wNum.recognize(c);
      const raw = (r && r.data && r.data.text) ? r.data.text : '';
      const nums = (raw.match(/\d{4,12}/g) || []).filter(n => !/^(200\d|201\d|202\d)$/.test(n) && !(n.length === 10 && /^0[35789]/.test(n)));
      if (!nums.length) return null;
      const students = getStudents();
      for (const n of nums) {
        const exact = findStu(n);
        if (exact) return { auto: true, top: [{ stu: exact, score: 99 }], tag: 'Số dưới mã vạch' };
        if (n.length >= 4) {
          const tail = n.slice(-4);
          const hits = students.filter(s => s.maHS && s.maHS.endsWith(tail));
          if (hits.length === 1) return { auto: true, top: [{ stu: hits[0], score: 94 }], tag: '4 số cuối (' + tail + ')' };
          if (hits.length > 1 && hits.length <= 3) return { auto: false, top: hits.map(h => ({ stu: h, score: 80 })), tag: '4 số cuối' };
        }
      }
    } catch (e) {}
    return null;
  }

  function levenshtein(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    const dp = new Uint8Array(n + 1); for (let j = 0; j <= n; j++) dp[j] = j;
    for (let i = 1; i <= m; i++) {
      let prev = dp[0]; dp[0] = i;
      for (let j = 1; j <= n; j++) {
        const tmp = dp[j]; dp[j] = a[i - 1] === b[j - 1] ? prev : (1 + Math.min(prev, dp[j], dp[j - 1])); prev = tmp;
      }
    }
    return dp[n];
  }
  function wordSim(w1, w2) { if (w1 === w2) return 1; const mx = Math.max(w1.length, w2.length); return mx <= 1 ? 0 : Math.max(0, 1 - levenshtein(w1, w2) / mx); }

  function extractCardSignals(nameRaw, metaRaw) {
    const combined = String(nameRaw || '') + '\n' + String(metaRaw || '');
    const cleanName = s => normVN(s).replace(/0/g, 'o').replace(/1/g, 'i').replace(/5/g, 's').replace(/8/g, 'b').replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const nameWords = cleanName(nameRaw).split(' ').filter(w => w.length >= 2 && !CARD_STOP_WORDS.has(w));
    const allWords = cleanName(combined).split(' ').filter(w => w.length >= 2 && !CARD_STOP_WORDS.has(w));

    const metaDig = combined.toUpperCase().replace(/[OQĐD]/gi, '0').replace(/[IL|!]/g, '1').replace(/S/gi, '5').replace(/B/gi, '8').replace(/Z/gi, '2');
    let dob = '';
    const dobM = metaDig.match(/\b([0-3]?\d)\s*[\/\-\.\s]\s*([01]?\d)\s*[\/\-\.\s]\s*(200\d|201\d)\b/);
    if (dobM) {
      const dd = parseInt(dobM[1], 10), mm = parseInt(dobM[2], 10);
      if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) dob = String(dd).padStart(2, '0') + '/' + String(mm).padStart(2, '0') + '/' + dobM[3];
    }
    const fullM = combined.toUpperCase().match(/\b(1[0-2][A-E][1-3])\b/);
    const idCandidates = (metaDig.match(/\d{4,11}/g) || []).filter(nm => !/^(200\d|201\d|202\d)$/.test(nm) && !(nm.length === 10 && /^0[35789]/.test(nm)));
    return { rawPreview: String(nameRaw || '').replace(/\s+/g, ' ').trim().slice(0, 30), nameWords, allWords, dob, fullClass: fullM ? fullM[1] : '', idCandidates };
  }

  function matchStudentBy5Signals(sig) {
    const students = getStudents();
    const ocrWords = sig.nameWords.length >= 2 ? sig.nameWords : sig.allWords;
    if (!students.length || (!sig.dob && !sig.idCandidates.length && ocrWords.length < 2)) return [];

    const scored = [];
    for (const s of students) {
      let score = 0;
      const stuWords = s.tokens || s.words || normVN(s.hoTen).split(' ').filter(Boolean);
      if (ocrWords.length >= 2 && stuWords.length >= 2) {
        let sumSim = 0, strongHits = 0;
        for (const sw of stuWords) {
          let bestW = 0;
          for (const ow of ocrWords) { const sim = wordSim(sw, ow); if (sim > bestW) bestW = sim; }
          sumSim += bestW; if (bestW >= 0.75) strongHits++;
        }
        const avg = sumSim / stuWords.length;
        const lastSim = Math.max(...ocrWords.map(ow => wordSim(stuWords[stuWords.length - 1], ow)));
        const firstSim = Math.max(...ocrWords.map(ow => wordSim(stuWords[0], ow)));
        if (strongHits >= 2 || avg >= 0.72) score += Math.round((avg * 0.72 + lastSim * 0.16 + firstSim * 0.12) * 92);
      }
      if (sig.dob && s.ngaySinh) {
        if (s.ngaySinh === sig.dob) score += 55;
        else if (s.ngaySinh.slice(0, 5) === sig.dob.slice(0, 5) || s.ngaySinh.slice(3) === sig.dob.slice(3)) score += 24;
      }
      if (sig.fullClass && s.lop === sig.fullClass) score += 18;
      if (s.maHS && sig.idCandidates.length) {
        for (const cand of sig.idCandidates) {
          if (s.maHS === cand) { score += 80; break; }
          if (cand.length >= 4 && s.maHS.endsWith(cand.slice(-4))) { score += 45; break; }
        }
      }
      if (score >= 58) scored.push({ stu: s, score: Math.min(100, score) });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 3);
  }

  // TẦNG 4: Đọc Họ tên chữ đỏ + Ngày sinh
  async function tryTier4NameAndDob(src, sw, sh, roi, isFullPhoto) {
    const worker = await ensureVieOcrWorker();
    if (!worker) return { ok: false, top: [], sig: null };

    const nameC = isFullPhoto
      ? buildSoftEnhancedCanvas(src, roi.x, roi.y, roi.w, roi.h, 960, 'RED_INK')
      : buildSoftEnhancedCanvas(src, Math.floor(roi.x + roi.w * 0.26), Math.floor(roi.y + roi.h * 0.22), Math.max(100, Math.floor(roi.w * 0.72)), Math.max(50, Math.floor(roi.h * 0.40)), 720, 'RED_INK');
    const rName = await worker.recognize(nameC);
    const nameText = (rName && rName.data && rName.data.text) ? rName.data.text : '';

    const quickSig = extractCardSignals(nameText, '');
    const quickTop = matchStudentBy5Signals(quickSig);
    if (quickTop.length && quickTop[0].score >= 88 && (quickTop[0].score - ((quickTop[1] && quickTop[1].score) || 0)) >= 14) {
      return { ok: true, auto: true, top: quickTop, sig: quickSig, tag: 'Tên thẻ' };
    }

    const metaC = isFullPhoto
      ? buildSoftEnhancedCanvas(src, roi.x, roi.y, roi.w, roi.h, 960, 'BLUE_INK')
      : buildSoftEnhancedCanvas(src, Math.floor(roi.x + roi.w * 0.26), Math.floor(roi.y + roi.h * 0.44), Math.max(100, Math.floor(roi.w * 0.72)), Math.max(60, Math.floor(roi.h * 0.50)), 740, 'BLUE_INK');
    const rMeta = await worker.recognize(metaC);
    const metaText = (rMeta && rMeta.data && rMeta.data.text) ? rMeta.data.text : '';
    const fullSig = extractCardSignals(nameText, metaText);
    const top = matchStudentBy5Signals(fullSig);
    if (!top.length) return { ok: false, top: [], sig: fullSig };

    const best = top[0], second = top[1] || { score: 0 };
    return { ok: true, auto: best.score >= 86 && (best.score - second.score) >= 14, top, sig: fullSig, tag: fullSig.dob ? 'Tên + Ngày sinh' : 'Tên thẻ' };
  }

  // ==================== 3. ĐẨY KẾT QUẢ & PHẢN HỒI TRONG CAMERA ====================
  function setStatus(txt) { const el = document.getElementById('cpStatusPill'); if (el) el.textContent = txt; }
  function flashHit() { const f = document.getElementById('cpCardFrame'); if (f) { f.classList.add('hit'); setTimeout(() => f.classList.remove('hit'), 420); } }
  function showInCamToast(msg, isWarn) {
    const bar = document.getElementById('cpToastBar'), txt = document.getElementById('cpToastTxt');
    if (!bar || !txt) return;
    txt.textContent = msg; bar.classList.toggle('warn', !!isWarn); bar.classList.remove('hidden');
    clearTimeout(S.toastTimer); S.toastTimer = setTimeout(() => bar.classList.add('hidden'), 3200);
  }
  function clearSuggestions() { const w = document.getElementById('cpSuggestWrap'); if (w) { w.innerHTML = ''; w.classList.add('hidden'); } }
  function showSuggestions(candidates) {
    const w = document.getElementById('cpSuggestWrap'); if (!w) return;
    if (!candidates || !candidates.length) { clearSuggestions(); return; }
    w.classList.remove('hidden');
    w.innerHTML = candidates.slice(0, 2).map((c, idx) => `
      <div class="cp-suggest-card" data-sidx="${idx}">
        <div style="min-width:0;flex:1;">
          <div style="font-weight:900;font-size:14px;color:#FEF3C7;">${escH(c.stu.hoTen)} <span style="color:#38BDF8;">(${escH(c.stu.lop)})</span></div>
          <div style="font-size:11.5px;color:#CBD5E1;">NS: ${escH(c.stu.ngaySinh || '---')} • Mã: ${escH(c.stu.maHS)} • Khớp ${c.score}%</div>
        </div>
        <span style="background:#10B981;color:#FFF;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:900;">Chốt</span>
      </div>`).join('');
    w.querySelectorAll('.cp-suggest-card').forEach(card => {
      card.onclick = () => { const c = candidates[Number(card.getAttribute('data-sidx'))]; clearSuggestions(); if (c && c.stu) commitMatchedStudent(c.stu, 'Chọn nhanh', false); };
    });
  }


  // V40.3: Trích ngày giờ gốc chụp ảnh từ EXIF DateTimeOriginal (JPEG) -> dự phòng file.lastModified
  async function extractPhotoTimestampV403(file) {
    const pad = n => String(n).padStart(2, '0');
    const toObj = (d) => {
      if (!d || isNaN(d.getTime())) return null;
      return {
        isoDate: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
        hhmm: `${pad(d.getHours())}:${pad(d.getMinutes())}`
      };
    };
    try {
      if (file && file.slice) {
        const buf = await file.slice(0, 65536).arrayBuffer();
        const view = new DataView(buf);
        if (view.byteLength >= 12 && view.getUint16(0, false) === 0xFFD8) {
          let offset = 2;
          while (offset + 4 < view.byteLength) {
            const marker = view.getUint16(offset, false);
            offset += 2;
            if (marker === 0xFFE1) {
              const segLen = view.getUint16(offset, false);
              const end = Math.min(view.byteLength, offset + segLen);
              let ascii = '';
              for (let k = offset; k < end; k++) {
                const ch = view.getUint8(k);
                ascii += (ch >= 32 && ch <= 126) ? String.fromCharCode(ch) : ' ';
              }
              const m = ascii.match(/\b(20\d{2}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):\d{2}\b/);
              if (m) {
                return { isoDate: `${m[1]}-${m[2]}-${m[3]}`, hhmm: `${m[4]}:${m[5]}`, fromExif: true };
              }
              break;
            } else if ((marker & 0xFF00) !== 0xFF00) break;
            else offset += view.getUint16(offset, false);
          }
        }
      }
    } catch (e) {}
    if (file && file.lastModified) {
      const o = toObj(new Date(file.lastModified));
      if (o) return Object.assign(o, { fromFile: true });
    }
    return null;
  }

  function commitMatchedStudent(stu, sourceTag, skipCooldown, forcedMode, photoTimeOpt) {
    if (!stu) return false;
    const now = Date.now();
    if (S.recentScans.size > 80) {
      S.recentScans.forEach((ts, k) => { if (now - ts > 15000) S.recentScans.delete(k); });
    }
    if (!skipCooldown && (now - (S.recentScans.get(stu.maHS) || 0) < 3500)) return false;
    S.recentScans.set(stu.maHS, now);

    beep(true); flashHit(); clearSuggestions();
    const cpMode = forcedMode || (S.active ? (document.getElementById('cpModeSel') || {}).value : null);
    if (cpMode === 'SHEET' && S.active) stopProCamera();
    if (window.V39_CORE && typeof window.V39_CORE.commitStudent === 'function') {
      window.V39_CORE.commitStudent(stu, sourceTag, cpMode, photoTimeOpt || null);
    }
    if (S.active) {
      showInCamToast(`${stu.hoTen} (${stu.lop}) [${sourceTag}]`, false);
      setStatus(`Đã nhận: ${stu.hoTen} (${stu.lop}) — Đưa thẻ tiếp theo`);
    }
    return true;
  }

  function getCardCropRect(vidW, vidH) {
    const vidEl = document.getElementById('cvaProCamVideo'), frameEl = document.getElementById('cpCardFrame');
    if (!vidEl || !frameEl || !vidEl.clientWidth || !vidEl.clientHeight) {
      const cw = Math.floor(vidW * 0.86), ch = Math.min(vidH, Math.floor(cw / 1.58));
      return { x: Math.floor((vidW - cw) / 2), y: Math.floor((vidH - ch) / 2), w: cw, h: ch };
    }
    const vw = vidEl.clientWidth, vh = vidEl.clientHeight;
    const scale = Math.max(vw / vidW, vh / vidH);
    const offX = (vidW * scale - vw) / 2, offY = (vidH * scale - vh) / 2;
    const r = frameEl.getBoundingClientRect();
    const x = Math.max(0, Math.floor((r.left + offX) / scale));
    const y = Math.max(0, Math.floor((r.top + offY) / scale));
    return { x, y, w: Math.max(120, Math.min(vidW - x, Math.floor(r.width / scale))), h: Math.max(80, Math.min(vidH - y, Math.floor(r.height / scale))) };
  }

  function measureMotion(vid) {
    if (!motC) { motC = document.createElement('canvas'); motC.width = 64; motC.height = 36; motX = motC.getContext('2d', { willReadFrequently: true }); }
    const roi = getCardCropRect(vid.videoWidth, vid.videoHeight);
    motX.drawImage(vid, roi.x, roi.y, roi.w, roi.h, 0, 0, 64, 36);
    const d = motX.getImageData(0, 0, 64, 36).data, cur = new Uint8Array(64 * 36);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) cur[p] = d[i + 1];
    let diff = 99;
    if (S.prevMotionBuf) { let sum = 0; for (let i = 0; i < cur.length; i++) sum += Math.abs(cur[i] - S.prevMotionBuf[i]); diff = sum / cur.length; }
    S.prevMotionBuf = cur;
    return diff;
  }

  // Chạy thác 4 tầng trên 1 nguồn ảnh (Live Quét ngay / Chụp nhanh / Quét nhiều ảnh)
  async function runFull4TierCascadeOnSource(src, sw, sh, roiOpt, isFullPhoto) {
    await ensureDetectors();
    const roi = roiOpt || { x: Math.floor(sw * 0.03), y: Math.floor(sh * 0.03), w: Math.floor(sw * 0.94), h: Math.floor(sh * 0.94) };

    // TẦNG 1: QR
    const t1 = await tryTier1Qr(src, sw, sh, roi, isFullPhoto);
    if (t1 && t1.stu) return { ok: true, auto: true, top: [{ stu: t1.stu, score: 100 }], tag: t1.tag };

    // TẦNG 2: Mã vạch 1D
    const t2 = await tryTier2Barcode(src, roi);
    if (t2 && t2.stu) return { ok: true, auto: true, top: [{ stu: t2.stu, score: 100 }], tag: t2.tag };

    // TẦNG 3: Đọc 4 số dưới mã vạch
    if (S.active) setStatus('Đang đọc dãy số dưới mã vạch...');
    const t3 = await tryTier3BarcodeDigits(src, roi, isFullPhoto);
    if (t3 && t3.top && t3.top.length) return { ok: true, auto: t3.auto, top: t3.top, tag: t3.tag };

    // TẦNG 4: Đọc Họ tên chữ đỏ + Ngày sinh
    if (S.active) setStatus('Đang đọc Họ tên & Ngày sinh...');
    return await tryTier4NameAndDob(src, sw, sh, roi, isFullPhoto);
  }

  async function runLiveCascadeOcr(isManual) {
    if (S.ocrRunning || !S.active) return false;
    S.ocrRunning = true; S.lastOcrAt = Date.now();
    try {
      const vid = document.getElementById('cvaProCamVideo');
      if (!vid || !vid.videoWidth || vid.readyState < 2) return false;
      const c = document.createElement('canvas'); c.width = vid.videoWidth; c.height = vid.videoHeight;
      c.getContext('2d', { willReadFrequently: true }).drawImage(vid, 0, 0);
      const roi = getCardCropRect(c.width, c.height);

      const res = await runFull4TierCascadeOnSource(c, c.width, c.height, roi, false);
      if (!S.active) return false;
      if (res.ok && res.auto && res.top[0]) { commitMatchedStudent(res.top[0].stu, res.tag, false); return true; }
      if (res.ok && res.top.length) { beep(true); showSuggestions(res.top); setStatus(`Tìm thấy: ${res.top[0].stu.hoTen} — chạm để chốt`); return true; }
      const seen = res.sig && res.sig.rawPreview ? res.sig.rawPreview : '';
      if (seen) setStatus(`Thấy "${seen}" — đưa gần & thẳng thẻ hơn`);
      else if (isManual) setStatus('Chưa thấy mã/chữ rõ — giữ thẻ thẳng hoặc gõ 4 số cuối');
      return false;
    } finally { S.ocrRunning = false; S.lastOcrAt = Date.now(); }
  }

  // ==================== 4. MỞ / ĐÓNG CAMERA & VÒNG LẶP ƯU TIÊN QR -> MÃ VẠCH ====================
  function bindOverlayEventsOnce() {
    if (S.boundOverlay) return;
    S.boundOverlay = true;
    document.getElementById('cpBtnClose').onclick = () => stopProCamera();
    document.getElementById('cpBtnFlash').onclick = () => toggleProFlash();
    document.getElementById('cpBtnLens').onclick = () => switchProLens();
    document.getElementById('cpBtnScanNow').onclick = async () => {
      const btn = document.getElementById('cpBtnScanNow');
      if (btn) btn.disabled = true;
      const ok = await runLiveCascadeOcr(true);
      if (!ok) { beep(false); showInCamToast('Chưa khớp học sinh — giữ thẻ rõ nét hoặc gõ 4 số cuối!', true); }
      if (btn) btn.disabled = false;
    };
    // Nối đúng nút Thư viện ảnh trong Camera tới #v39MultiPhotoInp
    document.getElementById('cpBtnGallery').onclick = () => {
      const f = document.getElementById('v39MultiPhotoInp');
      if (f) f.click();
    };
    document.getElementById('cpModeSel').onchange = e => {
      const mainSel = document.getElementById('v39CamModeSel');
      if (mainSel) mainSel.value = e.target.value;
    };
    document.querySelectorAll('#cpZoomFloat .cp-z-btn').forEach(btn => {
      btn.onclick = () => setProZoom(Number(btn.getAttribute('data-z')));
    });
    document.getElementById('cvaProCamVideo').onclick = ev => {
      const ov = document.getElementById('cvaProCamOverlay');
      const ring = document.createElement('div'); ring.className = 'cp-focus-ring'; ring.style.left = ev.clientX + 'px'; ring.style.top = ev.clientY + 'px';
      ov.appendChild(ring); setTimeout(() => ring.remove(), 560);
      if (S.track && S.track.applyConstraints) {
        const caps = S.track.getCapabilities ? S.track.getCapabilities() : {};
        if (caps.focusMode && caps.focusMode.includes('single-shot')) {
          S.track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] }).then(() => {
            if (caps.focusMode.includes('continuous')) setTimeout(() => { if (S.track) S.track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}); }, 350);
          }).catch(() => {});
        }
      }
    };
    document.getElementById('cpDigitsInp').oninput = () => {
      const inp = document.getElementById('cpDigitsInp'), drop = document.getElementById('cpDigitsDrop');
      const dig = (inp.value || '').replace(/\D/g, '');
      if (dig.length < 3) { drop.classList.add('hidden'); return; }
      const hits = getStudents().filter(s => s.maHS && s.maHS.includes(dig)).slice(0, 6);
      drop.classList.remove('hidden');
      drop.innerHTML = hits.length
        ? hits.map((s, i) => `<div class="cp-digits-row" data-di="${i}"><div><b>${escH(s.hoTen)}</b><div style="font-size:11px;color:#94A3B8;">${escH(s.maHS)}${s.ngaySinh ? ' • ' + escH(s.ngaySinh) : ''}</div></div><span style="background:#0284C7;color:#FFF;padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:800;">${escH(s.lop)}</span></div>`).join('')
        : `<div style="padding:10px;text-align:center;color:#94A3B8;font-size:12px;">Không tìm thấy mã chứa "${escH(dig)}"</div>`;
      drop.querySelectorAll('.cp-digits-row').forEach((el, i) => { el.onclick = () => { inp.value = ''; drop.classList.add('hidden'); commitMatchedStudent(hits[i], '4 số cuối', false); }; });
    };
  }

  async function openCameraStream(devId) {
    if (S.stream) { try { S.stream.getTracks().forEach(t => t.stop()); } catch (e) {} S.stream = null; }
    const ideal = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
    if (devId) ideal.deviceId = { exact: devId }; else ideal.facingMode = { ideal: 'environment' };
    try { S.stream = await navigator.mediaDevices.getUserMedia({ video: ideal, audio: false }); }
    catch (e1) {
      try { S.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); }
      catch (e2) { S.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); }
    }
    if (!S.active) { S.stream.getTracks().forEach(t => t.stop()); S.stream = null; return false; }
    S.track = S.stream.getVideoTracks()[0] || null;
    const vid = document.getElementById('cvaProCamVideo');
    vid.srcObject = S.stream; await vid.play();
    try {
      const caps = (S.track && S.track.getCapabilities) ? S.track.getCapabilities() : {};
      document.getElementById('cpBtnFlash').disabled = !caps.torch;
      if (caps.focusMode && caps.focusMode.includes('continuous')) S.track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
      setProZoom(caps.zoom ? Math.min(Number(caps.zoom.max) || 2.5, 1.5) : 1);
      const all = await navigator.mediaDevices.enumerateDevices();
      const backs = all.filter(d => d.kind === 'videoinput' && !/front|user|selfie|trước/i.test(d.label || ''));
      S.rearLenses = backs.length ? backs : all.filter(d => d.kind === 'videoinput');
      document.getElementById('cpBtnLens').classList.toggle('hidden', S.rearLenses.length <= 1);
    } catch (e) {}
    return true;
  }

  function startScanLoop() {
    S.passNum = 0; S.openedAt = Date.now(); S.stableSince = 0; S.prevMotionBuf = null;
    const tick = async () => {
      if (!S.active) return;
      const vid = document.getElementById('cvaProCamVideo');
      let elapsed = 80;
      if (!S.busy && !S.ocrRunning && vid && vid.readyState >= 2 && vid.videoWidth > 0) {
        S.busy = true; const t0 = performance.now();
        S.passNum = (S.passNum + 1) % 3;
        try {
          const vw = vid.videoWidth, vh = vid.videoHeight, roi = getCardCropRect(vw, vh);
          let found = null;
          if (S.passNum !== 1) found = await tryTier1Qr(vid, vw, vh, roi, false);
          else found = await tryTier2Barcode(vid, roi);

          if (found && found.stu) {
            S.stableSince = 0;
            commitMatchedStudent(found.stu, found.tag, false);
          } else {
            const mot = measureMotion(vid), now = Date.now();
            if (mot < 11) {
              if (!S.stableSince) S.stableSince = now;
              if ((now - S.stableSince) >= 850 && (now - S.lastOcrAt) >= 2400 && (now - S.openedAt) >= 950) {
                S.stableSince = 0; S.busy = false;
                await runLiveCascadeOcr(false);
              }
            } else S.stableSince = 0;
          }
        } catch (e) {}
        elapsed = performance.now() - t0; S.busy = false;
      }
      if (S.active) S.loopTimer = setTimeout(tick, Math.max(85, Math.min(200, Math.round(elapsed * 1.1))));
    };
    tick();
  }

  function stopProCamera() {
    S.active = false; S.busy = false; S.ocrRunning = false; S.flash = false;
    if (S.loopTimer) { clearTimeout(S.loopTimer); S.loopTimer = null; }
    if (S.stream) { try { S.stream.getTracks().forEach(t => t.stop()); } catch (e) {} S.stream = null; }
    S.track = null;
    const vid = document.getElementById('cvaProCamVideo'); if (vid) vid.srcObject = null;
    const ov = document.getElementById('cvaProCamOverlay'); if (ov) ov.classList.add('hidden');
    clearSuggestions();
  }

  async function startProCamera(forceMode) {
    if (window.APP && window.APP.user && window.APP.user.role === 'HOC_SINH') {
      if (typeof window.openHub === 'function') window.openHub(9);
      return;
    }
    warmAudio(); bindOverlayEventsOnce();
    if (window.V39_CORE && typeof window.V39_CORE.ensureCatalogReady === 'function') await window.V39_CORE.ensureCatalogReady();
    ensureDetectors();

    const cpSel = document.getElementById('cpModeSel'), mainSel = document.getElementById('v39CamModeSel');
    const isAdmin = !!(window.APP && window.APP.user && window.APP.user.role === 'ADMIN');
    const optSd = document.getElementById('cpOptSd'); if (optSd) optSd.classList.toggle('hidden', !isAdmin);
    if (cpSel) cpSel.value = forceMode || (mainSel && mainSel.value) || 'PIN';

    S.active = true;
    document.getElementById('cvaProCamOverlay').classList.remove('hidden');
    setStatus('Đang mở Camera HD...');
    try {
      const ok = await openCameraStream(localStorage.getItem(K_LENS) || '');
      if (!ok) return;
      setStatus('Đưa thẻ ngang vào khung • QR → Mã vạch → 4 số → Tên');
      startScanLoop();
    } catch (e) {
      stopProCamera();
      if (typeof window.showToast === 'function') window.showToast('Không mở được Camera! Hãy cấp quyền Máy ảnh trên trình duyệt.', 'err');
    }
  }

  function setProZoom(z) {
    S.zoom = Number(z) || 1;
    document.querySelectorAll('#cpZoomFloat .cp-z-btn').forEach(b => b.classList.toggle('active', Number(b.getAttribute('data-z')) === S.zoom));
    if (S.track && S.track.getCapabilities) {
      const caps = S.track.getCapabilities();
      if (caps.zoom) S.track.applyConstraints({ advanced: [{ zoom: Math.max(Number(caps.zoom.min) || 1, Math.min(Number(caps.zoom.max) || 3, S.zoom)) }] }).catch(() => {});
    }
  }
  function toggleProFlash() {
    if (!S.track) return; S.flash = !S.flash;
    S.track.applyConstraints({ advanced: [{ torch: S.flash }] }).catch(() => { S.flash = false; });
    document.getElementById('cpBtnFlash').classList.toggle('on', S.flash);
  }
  function switchProLens() {
    if (S.rearLenses.length <= 1) return;
    S.lensIdx = (S.lensIdx + 1) % S.rearLenses.length;
    const id = S.rearLenses[S.lensIdx].deviceId;
    try { localStorage.setItem(K_LENS, id); } catch (e) {}
    openCameraStream(id);
  }

  // ==================== 5. CHỤP ẢNH BẰNG CAMERA MÁY & QUÉT NHIỀU ẢNH HÀNG LOẠT ====================
  // Tự thu gọn ảnh 12MP–48MP về khung chuẩn max 1600px (tránh tràn bộ nhớ điện thoại)
  async function loadNormalizedCanvasFromFile(file, maxDim) {
    const cap = maxDim || 1600;
    let rawSrc = null, rw = 0, rh = 0, release = () => {};
    if (typeof createImageBitmap === 'function') {
      try {
        const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
        rawSrc = bmp; rw = bmp.width; rh = bmp.height;
        release = () => { try { bmp.close(); } catch (e) {} };
      } catch (e1) {
        try {
          const bmp2 = await createImageBitmap(file);
          rawSrc = bmp2; rw = bmp2.width; rh = bmp2.height;
          release = () => { try { bmp2.close(); } catch (e) {} };
        } catch (e2) {}
      }
    }
    if (!rawSrc) {
      rawSrc = await new Promise(resolve => {
        const u = URL.createObjectURL(file), img = new Image();
        img.onload = () => { release = () => URL.revokeObjectURL(u); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(u); resolve(null); };
        img.src = u;
      });
      if (rawSrc) { rw = rawSrc.naturalWidth; rh = rawSrc.naturalHeight; }
    }
    if (!rawSrc || !rw || !rh) return null;

    const scale = Math.min(1, cap / Math.max(rw, rh));
    const tw = Math.max(160, Math.round(rw * scale));
    const th = Math.max(160, Math.round(rh * scale));
    const c = document.createElement('canvas'); c.width = tw; c.height = th;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, tw, th);
    ctx.drawImage(rawSrc, 0, 0, rw, rh, 0, 0, tw, th);
    release();
    return c;
  }

  function rotateCanvas90(srcC, turns) {
    const t = ((turns % 4) + 4) % 4;
    if (t === 0) return srcC;
    const w = srcC.width, h = srcC.height;
    const c = document.createElement('canvas');
    c.width = (t % 2 === 1) ? h : w;
    c.height = (t % 2 === 1) ? w : h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((t * Math.PI) / 2);
    ctx.drawImage(srcC, -w / 2, -h / 2);
    return c;
  }

  async function decodeImageFile4Tier(file) {
    const baseC = await loadNormalizedCanvasFromFile(file, 1600);
    if (!baseC) return { ok: false, top: [] };

    // Lượt 1: Đọc đúng chiều ảnh gốc (4 tầng đầy đủ)
    let res = await runFull4TierCascadeOnSource(baseC, baseC.width, baseC.height, null, true);
    if (res && res.ok && res.auto && res.top && res.top[0]) return res;

    // Lượt 2: Nếu chưa ăn chắc chắn (thẻ chụp dọc / xoay ngang ngược), thử xoay 90° & 270° cho QR + Mã vạch
    let bestUncertain = (res && res.ok && res.top && res.top.length) ? res : null;
    for (const turn of [1, 3, 2]) {
      const rotC = rotateCanvas90(baseC, turn);
      const roi = { x: Math.floor(rotC.width * 0.03), y: Math.floor(rotC.height * 0.03), w: Math.floor(rotC.width * 0.94), h: Math.floor(rotC.height * 0.94) };
      const t1 = await tryTier1Qr(rotC, rotC.width, rotC.height, roi, true);
      if (t1 && t1.stu) return { ok: true, auto: true, top: [{ stu: t1.stu, score: 100 }], tag: t1.tag + ' (tự xoay)' };
      const t2 = await tryTier2Barcode(rotC, roi);
      if (t2 && t2.stu) return { ok: true, auto: true, top: [{ stu: t2.stu, score: 100 }], tag: t2.tag + ' (tự xoay)' };
      // Nếu ảnh đứng dọc (chiều cao > chiều rộng), thử thêm OCR chữ sau khi xoay ngang lần đầu
      if (!bestUncertain && turn === 1 && baseC.height > baseC.width) {
        const t3 = await tryTier3BarcodeDigits(rotC, roi, true);
        if (t3 && t3.top && t3.top.length) {
          if (t3.auto) return { ok: true, auto: true, top: t3.top, tag: t3.tag };
          bestUncertain = { ok: true, auto: false, top: t3.top, tag: t3.tag };
        }
        if (!bestUncertain) {
          const t4 = await tryTier4NameAndDob(rotC, rotC.width, rotC.height, roi, true);
          if (t4 && t4.ok && t4.top && t4.top.length) {
            if (t4.auto) return t4;
            bestUncertain = t4;
          }
        }
      }
    }
    return bestUncertain || { ok: false, top: [] };
  }

  function showRescueModal(candidates, fileName) {
    const mod = document.getElementById('cvaProRescueModal'); if (!mod) return;
    mod.innerHTML = `<div class="cp-rescue-box">
      <div class="flex-between mb-2"><b style="font-size:14px;color:var(--primary-dark);">Đã đọc được thẻ${fileName ? (' • ' + escH(fileName)) : ''} — chạm để chốt</b>
      <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('cvaProRescueModal').classList.add('hidden')">✕</button></div>
      <div style="display:flex;flex-direction:column;gap:7px;">${candidates.slice(0, 3).map((c, i) => `
        <div class="stu-item" data-ri="${i}" style="border:1.5px solid var(--soft-border);border-radius:12px;padding:10px;">
          <div style="flex:1;min-width:0;"><div style="font-weight:800;font-size:14px;">${escH(c.stu.hoTen)} <span class="pill pill-cyan">${escH(c.stu.lop)}</span></div>
          <div class="text-muted" style="font-size:11.5px;">NS: ${escH(c.stu.ngaySinh || '---')} • Mã: ${escH(c.stu.maHS)} • Khớp ${c.score}%</div></div>
          <span class="btn btn-ok btn-sm">Chọn</span></div>`).join('')}</div></div>`;
    mod.querySelectorAll('.stu-item').forEach((el, i) => {
      el.onclick = () => { mod.classList.add('hidden'); commitMatchedStudent(candidates[i].stu, 'Ảnh chụp (chốt tay)', true); };
    });
    mod.classList.remove('hidden');
  }

  function showBatchAmbiguousModal(items) {
    const mod = document.getElementById('cvaProRescueModal'); if (!mod || !items.length) return;
    mod.innerHTML = `<div class="cp-rescue-box" style="max-height:78vh;overflow-y:auto;">
      <div class="flex-between mb-2"><b style="font-size:14px;color:var(--primary-dark);">Còn ${items.length} ảnh hơi mờ — chạm để chốt nhanh</b>
      <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('cvaProRescueModal').classList.add('hidden')">Đóng</button></div>
      <div style="display:flex;flex-direction:column;gap:8px;">${items.map((it, idx) => {
        const c = it.candidates[0];
        return `<div class="stu-item" id="v397AmbRow_${idx}" style="border:1.5px solid var(--soft-border);border-radius:12px;padding:9px;">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:800;font-size:13.5px;">${escH(c.stu.hoTen)} <span class="pill pill-cyan">${escH(c.stu.lop)}</span></div>
            <div class="text-muted" style="font-size:11px;">Ảnh #${it.imgIndex} • NS: ${escH(c.stu.ngaySinh || '---')} • Khớp ${c.score}%</div>
          </div>
          <button type="button" class="btn btn-ok btn-sm" data-bi="${idx}">Chốt</button></div>`;
      }).join('')}</div></div>`;
    mod.querySelectorAll('button[data-bi]').forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.getAttribute('data-bi'));
        const it = items[idx];
        if (it && it.candidates[0]) {
          commitMatchedStudent(it.candidates[0].stu, 'Thư viện (chốt tay)', true);
          const row = document.getElementById('v397AmbRow_' + idx);
          if (row) row.remove();
          if (!mod.querySelector('button[data-bi]')) mod.classList.add('hidden');
        }
      };
    });
    mod.classList.remove('hidden');
  }

  function updateBatchScanProgUI(vis, lbl, pct) {
    const box = document.getElementById('v397BatchScanProg'); if (!box) return;
    box.classList.toggle('hidden', !vis);
    if (!vis) return;
    const p = Math.max(0, Math.min(100, Math.round(pct || 0)));
    const lEl = document.getElementById('v397BatchScanLbl');
    const pEl = document.getElementById('v397BatchScanPct');
    const fEl = document.getElementById('v397BatchScanFill');
    if (lEl) lEl.textContent = lbl || 'Đang đọc ảnh...';
    if (pEl) pEl.textContent = p + '%';
    if (fEl) fEl.style.width = p + '%';
  }

  // HÀM CẦU NỐI CHÍNH CHO CẢ 2 Ô INPUT (#v39QuickPhotoInp & #v39MultiPhotoInp)
  async function handleProFileScan(inputEl, modeHint) {
    const files = Array.from((inputEl && inputEl.files) || []);
    if (inputEl) inputEl.value = '';
    if (!files.length) return;
    if (S.fileBusy) {
      if (typeof window.showToast === 'function') window.showToast('Đang đọc ảnh trước đó, đợi vài giây nhé!', 'warn');
      return;
    }

    S.fileBusy = true;
    warmAudio();
    if (S.active) stopProCamera();

    try {
      if (window.V39_CORE && typeof window.V39_CORE.ensureCatalogReady === 'function') {
        await window.V39_CORE.ensureCatalogReady();
      }
      if (!getStudents().length) {
        if (typeof window.showToast === 'function') window.showToast('Chưa tải được danh sách 1.045 HS — hãy bấm "Cập nhật dữ liệu" trước nhé!', 'warn');
        return;
      }

      const isSingleSnap = files.length === 1 && modeHint !== 'BATCH';
      if (isSingleSnap) {
        if (typeof window.showLoading === 'function') window.showLoading('Đang đọc thẻ học sinh...', 'Ưu tiên QR → Mã vạch → 4 số → Tên đỏ & Ngày sinh');
        await nextFrameYield();
        const photoTs = await extractPhotoTimestampV403(files[0]);
        const res = await decodeImageFile4Tier(files[0]);
        if (typeof window.hideLoading === 'function') window.hideLoading();

        if (res && res.ok && res.auto && res.top && res.top[0]) {
          commitMatchedStudent(res.top[0].stu, res.tag || 'Ảnh chụp', true, null, photoTs);
        } else if (res && res.ok && res.top && res.top.length) {
          beep(true);
          showRescueModal(res.top, '');
        } else {
          beep(false);
          if (typeof window.showToast === 'function') window.showToast('Ảnh chụp hơi mờ hoặc lóa sáng — hãy chụp gần thẻ hơn, hoặc gõ 4 số cuối mã HS!', 'err');
        }
        return;
      }

      // CHẾ ĐỘ QUÉT NHIỀU ẢNH HÀNG LOẠT (BATCH GALLERY)
      const total = files.length;
      const seenInBatch = new Set();
      const ambiguousList = [];
      let okCount = 0, dupCount = 0, failCount = 0;

      updateBatchScanProgUI(true, `Đang chuẩn bị đọc ${total} ảnh thẻ...`, 4);
      for (let i = 0; i < total; i++) {
        const pct = Math.max(6, Math.round(((i + 0.3) / total) * 100));
        updateBatchScanProgUI(true, `Đang đọc ảnh ${i + 1}/${total} (đã nhận ${okCount} thẻ)...`, pct);
        await nextFrameYield();

        const photoTs = await extractPhotoTimestampV403(files[i]);
        const res = await decodeImageFile4Tier(files[i]);
        if (res && res.ok && res.auto && res.top && res.top[0]) {
          const st = res.top[0].stu;
          if (seenInBatch.has(st.maHS)) {
            dupCount++;
          } else {
            seenInBatch.add(st.maHS);
            commitMatchedStudent(st, (res.tag || 'Thư viện') + ` #${i + 1}`, true, 'PIN', photoTs);
            okCount++;
          }
        } else if (res && res.ok && res.top && res.top.length) {
          ambiguousList.push({ imgIndex: i + 1, candidates: res.top });
        } else {
          failCount++;
        }
        updateBatchScanProgUI(true, `Đã xử lý ${i + 1}/${total} ảnh (nhận ${okCount} thẻ)...`, Math.round(((i + 1) / total) * 100));
      }

      setTimeout(() => updateBatchScanProgUI(false), 1200);
      const parts = [`Đã nhận tự động ${okCount}/${total} thẻ`];
      if (dupCount) parts.push(`bỏ qua ${dupCount} ảnh trùng`);
      if (ambiguousList.length) parts.push(`${ambiguousList.length} ảnh cần chốt tay`);
      if (failCount) parts.push(`${failCount} ảnh quá mờ`);
      if (typeof window.showToast === 'function') window.showToast(parts.join(' • ') + '.', okCount > 0 ? 'ok' : (ambiguousList.length ? 'warn' : 'err'));
      if (ambiguousList.length) showBatchAmbiguousModal(ambiguousList);
    } catch (err) {
      if (typeof window.hideLoading === 'function') window.hideLoading();
      updateBatchScanProgUI(false);
      if (typeof window.showToast === 'function') window.showToast('Lỗi đọc ảnh thẻ: ' + ((err && err.message) || 'Thử lại nhé!'), 'err');
    } finally {
      S.fileBusy = false;
    }
  }

  // Xuất đồng nhất các hàm cầu nối toàn cục
  window.startProCamera = startProCamera;
  window.openProCamera = startProCamera;
  window.stopProCamera = stopProCamera;
  window.handleProFileScan = handleProFileScan;
})();
