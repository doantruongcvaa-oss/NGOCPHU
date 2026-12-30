// =====================================================================
// NGỌC PHÚ PHYSICS — V6.0 Pro: essay-engine.js
// Lõi Xử lý Chấm Tự luận Ngữ văn (Chấm Mở Phát Huy Năng Lực):
// 1. Đọc trực tiếp Đề & Đáp án từ file PDF / Word (.docx) (hỗ trợ PDF scan)
// 2. Tiền xử lý ảnh chữ viết tay + Tự tách tờ trải đôi (Trang 2 + Trang 3)
// 3. Khớp học sinh 3 tầng từ Phách Trang 1 (SBD -> Họ tên + Ngày sinh -> Tự do)
// 4. Bộ vẽ 3 tầng chuẩn Thanh tra & Học sinh:
//    - Khung điểm bảng trắng bán trong suốt góc trên-trái Trang 1 (số + bằng chữ)
//    - Ghi điểm & nhận xét mực đỏ dọc lề bài làm từng câu + đường chéo đỏ cuối trang
//    - Trang Phiếu Đánh giá Năng lực & Nhận xét Thông tư 22 chuẩn A4 -> xuất PDF gộp
// 5. Hàng đợi Offline IndexedDB (chụp gom cả xấp không mạng -> chấm hàng loạt)
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function fmtVn(n) {
    const v = r2(n);
    return (v % 1 === 0 ? v.toFixed(0) : String(v)).replace('.', ',');
  }
  function fmtVn2(n) {
    return r2(n).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1').replace('.', ',');
  }
  function roundByStep(val, step = 0.25, favorable = true) {
    const st = Number(step) === 0.5 ? 0.5 : 0.25;
    const raw = Math.max(0, Number(val) || 0);
    if (favorable) return r2(Math.ceil((raw - 0.001) / st) * st);
    return r2(Math.round(raw / st) * st);
  }

  // Đọc điểm bằng chữ chuẩn sổ điểm Việt Nam (VD: 7.0 -> "Bảy điểm", 6.75 -> "Sáu phẩy bảy lăm điểm")
  function scoreToVietnameseWords(score) {
    const v = r2(Math.max(0, Math.min(10, Number(score) || 0)));
    const intPart = Math.floor(v);
    const frac = Math.round((v - intPart) * 100);
    const nums = ['Không', 'Một', 'Hai', 'Ba', 'Bốn', 'Năm', 'Sáu', 'Bảy', 'Tám', 'Chín', 'Mười'];
    const base = nums[intPart] || String(intPart);
    if (frac === 0) return `${base} điểm`;
    if (frac === 25) return `${base} phẩy hai lăm điểm`;
    if (frac === 50) return `${base} phẩy năm điểm`;
    if (frac === 75) return `${base} phẩy bảy lăm điểm`;
    const fracStr = String(frac).padStart(2, '0').replace(/0$/, '');
    const mapDig = { '0': 'không', '1': 'một', '2': 'hai', '3': 'ba', '4': 'bốn', '5': 'năm', '6': 'sáu', '7': 'bảy', '8': 'tám', '9': 'chín' };
    const words = fracStr.split('').map((d) => mapDig[d] || d).join(' ');
    return `${base} phẩy ${words} điểm`;
  }

  function normName(s) {
    return NP.removeAccents(String(s || '').trim()).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function normDob(s) {
    const m = String(s || '').match(/(\d{1,2})\D+(\d{1,2})\D+(\d{2,4})/);
    if (!m) return String(s || '').replace(/\D/g, '');
    const dd = m[1].padStart(2, '0'), mm = m[2].padStart(2, '0');
    const yy = m[3].length === 2 ? ('20' + m[3]) : m[3];
    return `${dd}${mm}${yy}`;
  }

  // ===================================================================
  // 1. NẠP & TRÍCH XUẤT FILE ĐỀ THI / ĐÁP ÁN (.DOCX & .PDF)
  // ===================================================================
  let _pdfJsPromise = null;
  function ensurePdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (_pdfJsPromise) return _pdfJsPromise;
    const cdns = [
      {
        lib: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
        worker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
      },
      {
        lib: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
        worker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'
      }
    ];
    _pdfJsPromise = new Promise((resolve, reject) => {
      const tryIdx = (i) => {
        if (i >= cdns.length) { _pdfJsPromise = null; return reject(new Error('Không tải được thư viện đọc PDF (kiểm tra mạng).')); }
        const sc = document.createElement('script');
        sc.src = cdns[i].lib;
        sc.onload = () => {
          if (window.pdfjsLib) {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = cdns[i].worker;
            resolve(window.pdfjsLib);
          } else tryIdx(i + 1);
        };
        sc.onerror = () => tryIdx(i + 1);
        document.head.appendChild(sc);
      };
      tryIdx(0);
    });
    return _pdfJsPromise;
  }

  async function extractDocxText(file) {
    if (typeof window.JSZip === 'undefined') throw new Error('Thư viện đọc Word (JSZip) đang tải, vui lòng thử lại sau 2 giây.');
    const buf = await file.arrayBuffer();
    const zip = await window.JSZip.loadAsync(buf);
    const docXml = zip.file('word/document.xml');
    if (!docXml) throw new Error('Tệp Word không đúng định dạng .docx.');
    const xmlStr = await docXml.async('string');
    const parser = new DOMParser();
    const xml = parser.parseFromString(xmlStr, 'application/xml');
    const lines = [];
    const body = xml.getElementsByTagName('w:body')[0] || xml.documentElement;

    const readP = (pNode) => {
      const ts = pNode.getElementsByTagName('w:t');
      let txt = '';
      for (let i = 0; i < ts.length; i++) txt += ts[i].textContent || '';
      return txt.replace(/\s+/g, ' ').trim();
    };

    const children = body.childNodes;
    for (let i = 0; i < children.length; i++) {
      const node = children[i];
      if (node.nodeName === 'w:p') {
        const t = readP(node);
        if (t) lines.push(t);
      } else if (node.nodeName === 'w:tbl') {
        const rows = node.getElementsByTagName('w:tr');
        for (let r = 0; r < rows.length; r++) {
          const cells = rows[r].getElementsByTagName('w:tc');
          const rowParts = [];
          for (let c = 0; c < cells.length; c++) {
            const ps = cells[c].getElementsByTagName('w:p');
            const cLines = [];
            for (let k = 0; k < ps.length; k++) {
              const pt = readP(ps[k]);
              if (pt) cLines.push(pt);
            }
            rowParts.push(cLines.join(' '));
          }
          const joined = rowParts.filter(Boolean).join(' | ').trim();
          if (joined) lines.push(joined);
        }
      }
    }
    return { text: lines.join('\n'), images: [], pageCount: 1 };
  }

  async function extractPdfFile(file) {
    const pdfjs = await ensurePdfJs();
    const buf = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
    const totalPages = Math.min(12, pdf.numPages || 0);
    const pageTexts = [];
    for (let p = 1; p <= totalPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      let lastY = null, line = '', lines = [];
      for (const item of tc.items) {
        const str = item.str || '';
        const y = item.transform ? Math.round(item.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
          if (line.trim()) lines.push(line.trim());
          line = str;
        } else {
          line += (line && !line.endsWith(' ') && !str.startsWith(' ') ? ' ' : '') + str;
        }
        lastY = y;
      }
      if (line.trim()) lines.push(line.trim());
      pageTexts.push(lines.join('\n'));
    }
    const fullText = pageTexts.join('\n\n').trim();
    const images = [];
    // Nếu PDF là bản scan ảnh (ít chữ) -> chuyển sang JPEG để Gemini Vision đọc trực tiếp!
    if (fullText.length < 120) {
      const maxImgPages = Math.min(6, totalPages);
      for (let p = 1; p <= maxImgPages; p++) {
        const page = await pdf.getPage(p);
        const vp = page.getViewport({ scale: 1.5 });
        const c = document.createElement('canvas');
        c.width = vp.width; c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        images.push(c.toDataURL('image/jpeg', 0.82));
      }
    }
    return { text: fullText, images, pageCount: totalPages };
  }

  async function extractUploadedDocFile(file) {
    if (!file) throw new Error('Chưa chọn tệp.');
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.docx')) return await extractDocxText(file);
    if (name.endsWith('.pdf')) return await extractPdfFile(file);
    if (/\.(jpg|jpeg|png|webp)$/i.test(name)) {
      const dataUrl = await fileToEnhancedDataUrl(file, 1500, 0.84, false);
      return { text: '', images: [dataUrl], pageCount: 1 };
    }
    const txt = await file.text();
    return { text: txt || '', images: [], pageCount: 1 };
  }

  // ===================================================================
  // 2. TIỀN XỬ LÝ ẢNH CHỮ VIẾT TAY & TỰ TÁCH TỜ TRẢI ĐÔI (TRANG 2 + TRANG 3)
  // ===================================================================
  function loadImageEl(src) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('Không đọc được ảnh trang bài làm.'));
      im.src = src;
    });
  }

  function enhanceHandwritingCanvas(canvas, boostContrast = true) {
    if (!boostContrast) return canvas;
    try {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const w = canvas.width, h = canvas.height;
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      // Ước lượng nền giấy (phân vị sáng 88%) để cân bằng trắng nhẹ nhàng, làm nổi nét mực bi xanh/tím/đen
      const hR = new Int32Array(256), hG = new Int32Array(256), hB = new Int32Array(256);
      const step = Math.max(4, Math.floor((w * h) / 28000));
      let n = 0;
      for (let i = 0; i < w * h; i += step) {
        const p = i << 2;
        hR[d[p]]++; hG[d[p + 1]]++; hB[d[p + 2]]++; n++;
      }
      const p88 = (ha) => { let c = 0; for (let k = 0; k < 256; k++) { c += ha[k]; if (c >= n * 0.88) return Math.max(115, k); } return 225; };
      const gR = Math.min(1.42, 236 / p88(hR));
      const gG = Math.min(1.42, 236 / p88(hG));
      const gB = Math.min(1.42, 236 / p88(hB));

      for (let i = 0; i < d.length; i += 4) {
        let r = d[i] * gR, g = d[i + 1] * gG, b = d[i + 2] * gB;
        // Nâng nhẹ tương phản quanh vùng chữ viết mà vẫn giữ màu tự nhiên của giấy thi
        r = (r - 128) * 1.12 + 132;
        g = (g - 128) * 1.12 + 132;
        b = (b - 128) * 1.12 + 132;
        d[i] = r < 0 ? 0 : (r > 255 ? 255 : r);
        d[i + 1] = g < 0 ? 0 : (g > 255 ? 255 : g);
        d[i + 2] = b < 0 ? 0 : (b > 255 ? 255 : b);
      }
      ctx.putImageData(img, 0, 0);
    } catch (e) {}
    return canvas;
  }

  async function processSourceToPageDataUrl(src, maxSide = 1600, quality = 0.84, enhance = true) {
    const im = (typeof src === 'string') ? await loadImageEl(src) : src;
    const sw = im.naturalWidth || im.videoWidth || im.width;
    const sh = im.naturalHeight || im.videoHeight || im.height;
    const sc = Math.min(1, maxSide / Math.max(sw, sh));
    const dw = Math.max(120, Math.round(sw * sc)), dh = Math.max(120, Math.round(sh * sc));
    const c = document.createElement('canvas');
    c.width = dw; c.height = dh;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(im, 0, 0, dw, dh);
    if (enhance) enhanceHandwritingCanvas(c, true);
    return c.toDataURL('image/jpeg', quality);
  }

  function fileToEnhancedDataUrl(file, maxSide = 1600, quality = 0.84, enhance = true) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = async () => {
        try { resolve(await processSourceToPageDataUrl(fr.result, maxSide, quality, enhance)); }
        catch (err) { reject(err); }
      };
      fr.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
      fr.readAsDataURL(file);
    });
  }

  // Kiểm tra ảnh có phải dạng trải đôi nằm ngang hay không (tránh tuyệt đối cắt nhầm trang dọc!)
  async function isLikelyDoubleSpread(src) {
    const im = (typeof src === 'string') ? await loadImageEl(src) : src;
    const sw = im.naturalWidth || im.videoWidth || im.width;
    const sh = im.naturalHeight || im.videoHeight || im.height;
    return sw > sh * 1.12;
  }

  // Xoay ảnh 90° theo chiều kim đồng hồ (hoặc ngược chiều) giữ trọn độ nét
  async function rotateDataUrl(src, deg = 90) {
    const im = (typeof src === 'string') ? await loadImageEl(src) : src;
    const sw = im.naturalWidth || im.width, sh = im.naturalHeight || im.height;
    const normDeg = ((deg % 360) + 360) % 360;
    const swap = (normDeg === 90 || normDeg === 270);
    const c = document.createElement('canvas');
    c.width = swap ? sh : sw;
    c.height = swap ? sw : sh;
    const ctx = c.getContext('2d');
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((normDeg * Math.PI) / 180);
    ctx.drawImage(im, -sw / 2, -sh / 2, sw, sh);
    return c.toDataURL('image/jpeg', 0.86);
  }

  // Trích xuất trực tiếp các trang của file PDF bài làm (VD: quét bằng CamScanner) theo đúng thứ tự Trang 1..N
  async function extractPdfPagesAsImages(file, maxPages = 8) {
    const pdfjs = await ensurePdfJs();
    const buf = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
    const total = Math.min(maxPages, pdf.numPages || 0);
    const out = [];
    for (let p = 1; p <= total; p++) {
      const page = await pdf.getPage(p);
      const vp0 = page.getViewport({ scale: 1 });
      const sc = Math.min(2.2, 1600 / Math.max(vp0.width, vp0.height));
      const vp = page.getViewport({ scale: sc });
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width);
      c.height = Math.round(vp.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      enhanceHandwritingCanvas(c, true);
      out.push(c.toDataURL('image/jpeg', 0.85));
    }
    return out;
  }

  // Tạo bản nén nhẹ sắc nét (~1280px, ~120-160KB/trang) chỉ dùng để gửi nhanh cho AI, bản gốc 1600px vẫn giữ để xuất PDF!
  async function downscaleForAiPayload(src, maxSide = 1280, quality = 0.78) {
    const im = (typeof src === 'string') ? await loadImageEl(src) : src;
    const sw = im.naturalWidth || im.width, sh = im.naturalHeight || im.height;
    const sc = Math.min(1, maxSide / Math.max(sw, sh));
    const dw = Math.max(120, Math.round(sw * sc)), dh = Math.max(120, Math.round(sh * sc));
    const c = document.createElement('canvas');
    c.width = dw; c.height = dh;
    c.getContext('2d').drawImage(im, 0, 0, dw, dh);
    return c.toDataURL('image/jpeg', quality);
  }

  // Tự tách tờ giấy thi trải đôi (Trang 2 bên trái + Trang 3 bên phải) — KHÔNG cắt mất mép chữ, chừa 2% trùng lắp an toàn quanh nếp gấp!
  async function splitDoubleSpreadDataUrl(src, trimLeftDiagonal = false) {
    const im = (typeof src === 'string') ? await loadImageEl(src) : src;
    const sw = im.naturalWidth || im.videoWidth || im.width;
    const sh = im.naturalHeight || im.videoHeight || im.height;

    const detC = document.createElement('canvas');
    const ds = Math.min(1, 480 / Math.max(sw, sh));
    detC.width = Math.round(sw * ds); detC.height = Math.round(sh * ds);
    const detX = detC.getContext('2d', { willReadFrequently: true });
    detX.drawImage(im, 0, 0, detC.width, detC.height);
    const imgD = detX.getImageData(0, 0, detC.width, detC.height).data;
    const xStart = Math.floor(detC.width * 0.45), xEnd = Math.ceil(detC.width * 0.55);
    const yStart = Math.floor(detC.height * 0.15), yEnd = Math.floor(detC.height * 0.85);
    let bestX = Math.floor(detC.width * 0.50), minColLum = 999999;
    for (let x = xStart; x <= xEnd; x++) {
      let s = 0;
      for (let y = yStart; y < yEnd; y += 3) {
        const p = (y * detC.width + x) << 2;
        s += (imgD[p] * 77 + imgD[p + 1] * 150 + imgD[p + 2] * 29) >> 8;
      }
      if (s < minColLum) { minColLum = s; bestX = x; }
    }
    const midX = Math.round(bestX / ds);
    const overlap = Math.round(sw * 0.02);

    const p2X0 = trimLeftDiagonal ? Math.round(sw * 0.04) : 0;
    const p2W = Math.max(120, Math.min(sw - p2X0, midX - p2X0 + overlap));
    const p3X0 = Math.max(0, midX - overlap);
    const p3W = Math.max(120, sw - p3X0);

    const cropOne = (sx, cw) => {
      const sc = Math.min(1, 1600 / Math.max(cw, sh));
      const c = document.createElement('canvas');
      c.width = Math.round(cw * sc); c.height = Math.round(sh * sc);
      c.getContext('2d', { willReadFrequently: true }).drawImage(im, sx, 0, cw, sh, 0, 0, c.width, c.height);
      enhanceHandwritingCanvas(c, true);
      return c.toDataURL('image/jpeg', 0.85);
    };

    return [cropOne(p2X0, p2W), cropOne(p3X0, p3W)];
  }

  // ===================================================================
  // 3. KHỚP HỌC SINH 3 TẦNG TỪ PHÁCH TRANG 1 (SBD -> HỌ TÊN + NGÀY SINH -> TỰ DO)
  // ===================================================================
  function matchEssayStudent(info, pool) {
    const list = Array.isArray(pool) ? pool : [];
    const sbdClean = String(info?.sbd || '').replace(/\D/g, '');
    const nameClean = normName(info?.full_name || '');
    const dobClean = normDob(info?.dob || '');

    if (!list.length) {
      return { matched: null, matchMethod: 'free_mode', suggestions: [] };
    }

    // Tầng 1: Khớp chính xác SBD (hoặc 8 số cuối mã vnEdu)
    if (sbdClean.length >= 4) {
      const exact = list.find((s) => {
        const sSbd = String(s.exam_sbd || '').replace(/\D/g, '');
        const sVn = String(s.vnedu_code || '').replace(/\D/g, '');
        return (sSbd && sSbd === sbdClean) || (sVn && (sVn === sbdClean || sVn.endsWith(sbdClean)));
      });
      if (exact) return { matched: exact, matchMethod: 'sbd', suggestions: [exact] };
    }

    // Tầng 2: Khớp Họ tên không dấu + Ngày sinh (an toàn kể cả khi HS viết nhầm SBD hoặc quên ghi SBD)
    if (nameClean.length >= 4) {
      const nameHits = list.filter((s) => normName(s.full_name) === nameClean);
      if (nameHits.length === 1) return { matched: nameHits[0], matchMethod: 'name', suggestions: nameHits };
      if (nameHits.length > 1 && dobClean.length >= 6) {
        const dobHit = nameHits.find((s) => normDob(s.dob_text) === dobClean);
        if (dobHit) return { matched: dobHit, matchMethod: 'name_dob', suggestions: [dobHit] };
      }
      if (nameHits.length > 1) return { matched: nameHits[0], matchMethod: 'name_multi', suggestions: nameHits.slice(0, 5) };

      // Khớp gần đúng tên (chứa các từ cuối tên + ngày sinh)
      const tokens = nameClean.split(' ').filter((w) => w.length >= 2);
      const lastTwo = tokens.slice(-2).join(' ');
      const fuzzy = list.filter((s) => {
        const sn = normName(s.full_name);
        if (dobClean.length >= 6 && normDob(s.dob_text) === dobClean && tokens.some((tk) => sn.includes(tk))) return true;
        return lastTwo.length >= 4 && sn.includes(lastTwo);
      });
      if (fuzzy.length === 1) return { matched: fuzzy[0], matchMethod: 'fuzzy_name_dob', suggestions: fuzzy };
      if (fuzzy.length > 1) {
        const dobExact = dobClean.length >= 6 ? fuzzy.find((s) => normDob(s.dob_text) === dobClean) : null;
        if (dobExact) return { matched: dobExact, matchMethod: 'fuzzy_dob', suggestions: [dobExact] };
        return { matched: null, matchMethod: 'suggest', suggestions: fuzzy.slice(0, 5) };
      }
    }

    return { matched: null, matchMethod: 'none', suggestions: [] };
  }

  // ===================================================================
  // 4. BỘ VẼ 3 TẦNG CHUẨN HỌC SINH – GIÁO VIÊN – THANH TRA
  //    - Tầng 1: Khung điểm bảng trắng bán trong suốt đầu Trang 1 (số + bằng chữ)
  //    - Tầng 2: Ghi điểm & ghi chú mực đỏ dọc lề trái/phải + Đường chéo đỏ trang cuối
  //    - Tầng 3: Trang Phiếu Đánh giá Năng lực & Nhận xét Thông tư 22 chuẩn A4
  // ===================================================================
  function drawRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function wrapCanvasText(ctx, text, maxW, maxLines = 4) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const lines = [];
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = cur + ' ' + words[i];
      if (ctx.measureText(test).width <= maxW) cur = test;
      else {
        lines.push(cur);
        cur = words[i];
        if (lines.length >= maxLines - 1) {
          const rest = [cur, ...words.slice(i + 1)].join(' ');
          let trimmed = rest;
          while (trimmed.length > 4 && ctx.measureText(trimmed + '…').width > maxW) trimmed = trimmed.slice(0, -1);
          lines.push(trimmed === rest ? rest : (trimmed + '…'));
          return lines;
        }
      }
    }
    lines.push(cur);
    return lines;
  }

  // ===================================================================
  // 3B. BỘ HẬU KIỂM & HIỆU CHUẨN ĐIỂM TẤT ĐỊNH V6.2 (ANTI-INFLATION GUARD)
  //     Chạy 1 lần ngay sau khi AI trả JSON -> Đảm bảo toán học chuẩn 100%,
  //     chống lạm phát điểm ở mô hình nhẹ (3.5 Flash-Lite) nhưng vẫn tôn trọng
  //     100% ý sáng tạo có bằng chứng & quyền chỉnh tay sau đó của giáo viên!
  // ===================================================================
  function reconcileAndCalibrateGraded(graded, session) {
    if (!graded || !Array.isArray(graded.parts)) return graded;
    const style = session?.grading_style || 'open';
    const step = Number(session?.rounding_step) === 0.5 ? 0.5 : 0.25;
    const maxSc = Number(session?.max_score || 10);
    const logs = [];

    const snapStep = (val, mx) => {
      const clamped = Math.max(0, Math.min(mx, Number(val) || 0));
      return r2(Math.round(clamped / step) * step);
    };

    graded.parts.forEach((pt, pIdx) => {
      const qs = Array.isArray(pt.questions) ? pt.questions : [];
      qs.forEach((q) => {
        const qMax = r2(Number(q.max_points) || 0);
        const crits = Array.isArray(q.criteria) ? q.criteria : [];
        const wa = (q.writing_audit && typeof q.writing_audit === 'object') ? q.writing_audit : null;
        const shortLbl = `${pt.part_code || (pIdx === 0 ? 'I' : 'II')}.${String(q.label || '').replace(/^Câu\s*/i, 'C')}`;

        // 1. Kiểm định lỗi ngược nghĩa phủ định (polarity_error)
        if (q.polarity_error) {
          q.needs_review = true;
          if (!q.margin_note && q.polarity_detail) q.margin_note = 'Sai ngược nghĩa';
          if (crits.length) {
            const contentCr = crits.find((c) => /nội\s*dung|ý\s*nghĩa|hiệu\s*quả/i.test(c.name || '') && Number(c.max_points) >= 0.5);
            if (contentCr && Number(contentCr.score) >= Number(contentCr.max_points)) {
              const cut = Number(contentCr.max_points) >= 0.5 ? 0.5 : step;
              contentCr.score = r2(Math.max(0, Number(contentCr.score) - cut));
              logs.push(`${shortLbl}: Phát hiện lỗi ngược nghĩa phủ định -> hạ ý nội dung xuống ${fmtVn2(contentCr.score)}đ & gắn cờ GV duyệt.`);
            }
          } else if (qMax >= 0.5 && Number(q.score) >= qMax) {
            q.score = r2(Math.max(0, qMax - 0.5));
            logs.push(`${shortLbl}: Phát hiện lỗi ngược nghĩa phủ định -> hạ xuống ${fmtVn2(q.score)}/${fmtVn(qMax)}đ & gắn cờ GV duyệt.`);
          }
        }

        // 2. Kiểm định chép sát câu hỏi đề (copy_paste_prompt) ở câu thông hiểu
        if (q.copy_paste_prompt && qMax >= 1.0 && !crits.length && Number(q.score) >= qMax) {
          q.score = snapStep(qMax * 0.75, qMax);
          logs.push(`${shortLbl}: Diễn đạt bám sát nguyên văn đề -> hiệu chuẩn ${fmtVn2(q.score)}/${fmtVn(qMax)}đ.`);
        }

        // 3. Kiểm định các tiêu chí con (a..e) cho Phần Viết
        if (crits.length) {
          const spErrs = Array.isArray(wa?.spelling_errors) ? wa.spelling_errors.filter((x) => String(x || '').trim().length > 0) : [];
          const hasQuote = !!wa?.has_direct_quotes;
          const hasArt = !!wa?.has_artistic_analysis;
          const isPara = !!wa?.is_mostly_paraphrase;
          const isBlock = !!wa?.is_monolithic_block;

          crits.forEach((cr) => {
            const cMax = r2(Number(cr.max_points) || 0);
            let cSc = snapStep(cr.score, cMax);
            const cName = String(cr.name || '');

            // 3a. Chống cộng đại trà điểm Sáng tạo (e. Sáng tạo)
            if (/sáng\s*tạo/i.test(cName) && cSc > 0) {
              const cn = String(q.creative_note || '').trim();
              const crN = String(cr.note || '').trim();
              const noRealCreative = cn.length < 10 || /không có|chưa có|chưa nổi bật|bình thường|chung chung|chưa rõ/i.test(cn) || /không có|chưa nổi bật|chưa đạt/i.test(crN);
              if (noRealCreative || (isPara && !hasArt && style !== 'open')) {
                cSc = 0;
                q.creative_note = '';
                logs.push(`${shortLbl} (Sáng tạo): Chưa có dẫn chứng sáng tạo cụ thể -> hiệu chuẩn 0/${fmtVn(cMax)}đ.`);
              }
            }

            // 3b. Chống cộng điểm Chính tả/Ngữ pháp khi đã ghi nhận nhiều lỗi cụ thể
            if (/chính\s*tả|ngữ\s*pháp/i.test(cName) && cSc > 0) {
              const errThreshold = style === 'strict' ? 2 : 3;
              if (spErrs.length >= errThreshold) {
                cSc = 0;
                logs.push(`${shortLbl} (Chính tả): Phát hiện ${spErrs.length} lỗi (${spErrs.slice(0, 3).join(', ')}) -> hiệu chuẩn 0/${fmtVn(cMax)}đ.`);
              }
            }

            // 3c. Trần điểm chống lạm phát cho bài NLVH diễn xuôi (không trích thơ, không phân tích nghệ thuật)
            if (cMax >= 2.0 && /triển\s*khai|luận\s*điểm|phân\s*tích|hệ\s*thống\s*ý/i.test(cName)) {
              if (isPara && !hasArt && !hasQuote) {
                const capRatio = style === 'strict' ? 0.50 : (style === 'standard' ? 0.55 : 0.60);
                const capVal = snapStep(cMax * capRatio, cMax);
                if (cSc > capVal) {
                  logs.push(`${shortLbl} (Triển khai): Bài thiên về diễn xuôi, chưa trích dẫn thơ & phân tích nghệ thuật -> áp trần khung ${fmtVn2(capVal)}/${fmtVn(cMax)}đ (từ ${fmtVn2(cSc)}đ).`);
                  cSc = capVal;
                }
              } else if (isBlock && !hasArt && cSc > snapStep(cMax * 0.72, cMax)) {
                const capVal = snapStep(cMax * 0.72, cMax);
                logs.push(`${shortLbl} (Triển khai): Viết liền khối, thiếu phân tích nghệ thuật -> hiệu chuẩn ${fmtVn2(capVal)}/${fmtVn(cMax)}đ.`);
                cSc = capVal;
              }
            }

            cr.score = cSc;
          });

          // Đồng bộ điểm câu = tổng chính xác các tiêu chí con
          const sumCr = r2(crits.reduce((acc, c) => acc + (Number(c.score) || 0), 0));
          q.score = snapStep(sumCr, qMax || sumCr);
        } else {
          q.score = snapStep(q.score, qMax || 10);
        }

        // Làm mới margin_tag cho đồng bộ với điểm sau hiệu chuẩn
        const qNumLbl = String(q.label || '').replace(/^Câu\s*/i, 'C');
        const prefix = (pt.part_code === 'II' || pIdx > 0) ? `${pt.part_code || 'II'}.` : '';
        q.margin_tag = `${prefix}${qNumLbl}: ${fmtVn2(q.score)}đ${q.needs_review ? ' ⚑' : (q.score >= qMax && qMax > 0 ? ' Đ' : '')}`;
      });
    });

    const summary = summarizeBreakdown(graded, session);
    graded.score_p1 = summary.p1;
    graded.score_p2 = summary.p2;
    graded.total_score = Math.min(maxSc, summary.total);
    graded.needs_review = !!graded.needs_review || summary.flatQuestions.some((x) => !!x.q.needs_review);

    // 4. Hiệu chuẩn lời khen Thông tư 22 tránh mâu thuẫn với điểm thực tế
    if (graded.feedback && graded.feedback.encouragement && graded.total_score < 8.0) {
      if (/rất xuất sắc|xuất sắc/i.test(graded.feedback.encouragement)) {
        graded.feedback.encouragement = graded.total_score >= 6.5
          ? 'Em đã hoàn thành khá tốt bài kiểm tra và nắm được ý chính; hãy chú ý tách đoạn, trích dẫn phân tích nghệ thuật và rà lại chính tả để bứt phá lên điểm Giỏi nhé!'
          : 'Em có nhiều cố gắng trong bài làm; hãy ôn kỹ cách trả lời Đọc hiểu và tập lập dàn ý trước khi viết để bài văn mạch lạc và đạt điểm cao hơn nhé!';
      }
    }

    graded._calibrated = true;
    graded._calibrationLog = logs;
    return graded;
  }

  function summarizeBreakdown(graded, session) {
    const parts = Array.isArray(graded?.parts) ? graded.parts : [];
    const maxSc = Number(session?.max_score || 10);
    let p1 = 0, p2 = 0, total = 0;
    const flatQuestions = [];
    parts.forEach((pt, pIdx) => {
      let pSum = 0;
      const qs = Array.isArray(pt.questions) ? pt.questions : [];
      qs.forEach((q, qIdx) => {
        const sc = r2(Number(q.score) || 0);
        pSum = r2(pSum + sc);
        flatQuestions.push({
          partCode: pt.part_code || (pIdx === 0 ? 'I' : 'II'),
          partName: pt.part_name || (pIdx === 0 ? 'ĐỌC HIỂU' : 'VIẾT'),
          partIdx: pIdx,
          qIdx,
          q
        });
      });
      pt.score = pSum;
      if (pIdx === 0) p1 = pSum;
      else p2 = r2(p2 + pSum);
      total = r2(total + pSum);
    });
    if (!parts.length) {
      total = r2(Number(graded?.total_score) || 0);
      p1 = r2(Number(graded?.score_p1) || 0);
      p2 = r2(Number(graded?.score_p2) || 0);
    }
    total = Math.min(maxSc, total);
    return { total, p1, p2, maxSc, parts, flatQuestions };
  }

  // Tự động phát hiện khung tờ giấy thi trắng trên nền bàn tối màu (độ chính xác ~0,1%)
  function detectPaperBounds(im) {
    try {
      const sw = im.naturalWidth || im.width, sh = im.naturalHeight || im.height;
      const sc = Math.min(1, 220 / Math.max(sw, sh));
      const dw = Math.max(40, Math.round(sw * sc)), dh = Math.max(40, Math.round(sh * sc));
      const c = document.createElement('canvas');
      c.width = dw; c.height = dh;
      const cx = c.getContext('2d', { willReadFrequently: true });
      cx.drawImage(im, 0, 0, dw, dh);
      const d = cx.getImageData(0, 0, dw, dh).data;

      const luma = new Uint8Array(dw * dh);
      const hist = new Int32Array(256);
      for (let i = 0; i < dw * dh; i++) {
        const p = i << 2;
        const v = (d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8;
        luma[i] = v;
        hist[v]++;
      }
      let acc = 0, p90 = 210;
      for (let k = 0; k < 256; k++) { acc += hist[k]; if (acc >= dw * dh * 0.90) { p90 = k; break; } }

      // Kiểm tra 4 viền ảnh: nếu viền đã sáng trắng (như CamScanner cắt phẳng) -> tờ giấy chiếm 100% ảnh!
      const bVals = [];
      for (let x = 0; x < dw; x++) { bVals.push(luma[x], luma[(dh - 1) * dw + x]); }
      for (let y = 0; y < dh; y++) { bVals.push(luma[y * dw], luma[y * dw + dw - 1]); }
      bVals.sort((a, b) => a - b);
      const bMed = bVals[bVals.length >> 1] || 0;
      if (bMed >= p90 * 0.78 && bMed >= 135) {
        return { x: 0, y: 0, w: 1, h: 1, detected: false };
      }

      const thr = Math.max(110, p90 * 0.68);
      let y0 = dh, y1 = 0, x0 = dw, x1 = 0;
      for (let y = 0; y < dh; y++) {
        let cnt = 0;
        const rowOff = y * dw;
        for (let x = 0; x < dw; x++) if (luma[rowOff + x] >= thr) cnt++;
        if (cnt > dw * 0.35) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      for (let x = 0; x < dw; x++) {
        let cnt = 0;
        for (let y = 0; y < dh; y++) if (luma[y * dw + x] >= thr) cnt++;
        if (cnt > dh * 0.35) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
      }
      if (x1 <= x0 || y1 <= y0) return { x: 0, y: 0, w: 1, h: 1, detected: false };
      const rx = x0 / dw, ry = y0 / dh, rw = (x1 - x0 + 1) / dw, rh = (y1 - y0 + 1) / dh;
      if (rw < 0.35 || rh < 0.35 || rw * rh < 0.28) return { x: 0, y: 0, w: 1, h: 1, detected: false };
      return { x: rx, y: ry, w: rw, h: rh, detected: true };
    } catch (e) {
      return { x: 0, y: 0, w: 1, h: 1, detected: false };
    }
  }

  // Tự động dò đường kẻ dọc lề bài làm (nhận diện chính xác vùng gạch chéo 0..32.4% & lề viết 37.5% trên Trang 2/4!)
  function detectWritingLeftMargin(im, pageIdx, pbox) {
    if (pageIdx === 0) return 0.115; // Trang 1: đường kẻ lề trái chữ viết ~11.5%
    try {
      const sw = im.naturalWidth || im.width, sh = im.naturalHeight || im.height;
      const sc = Math.min(1, 320 / Math.max(sw, sh));
      const dw = Math.max(60, Math.round(sw * sc)), dh = Math.max(60, Math.round(sh * sc));
      const c = document.createElement('canvas');
      c.width = dw; c.height = dh;
      const cx = c.getContext('2d', { willReadFrequently: true });
      cx.drawImage(im, 0, 0, dw, dh);
      const d = cx.getImageData(0, 0, dw, dh).data;

      const px0 = Math.round(pbox.x * dw), py0 = Math.round(pbox.y * dh);
      const pw = Math.max(30, Math.round(pbox.w * dw)), ph = Math.max(30, Math.round(pbox.h * dh));
      const yA = py0 + Math.round(ph * 0.14), yB = py0 + Math.round(ph * 0.86);
      const rows = Math.max(1, yB - yA);

      const colDark = (xRel) => {
        const gx = Math.max(0, Math.min(dw - 1, px0 + Math.round(xRel * pw)));
        let dk = 0;
        for (let y = yA; y < yB; y++) {
          const p = (y * dw + gx) << 2;
          const lum = (d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8;
          if (lum < 165) dk++;
        }
        return dk / rows;
      };

      // Quét vùng gạch chéo / lề dọc Trang 2 & Trang 4 (x = 26% .. 44%)
      let rightDiag = -1;
      for (let xr = 0.26; xr <= 0.44; xr += 0.005) {
        if (colDark(xr) > 0.26) rightDiag = xr;
      }
      if (rightDiag > 0) return Math.min(0.42, rightDiag);

      // Quét lề dọc thường trên Trang 3 (x = 8% .. 22%)
      let rightNorm = -1;
      for (let xr = 0.08; xr <= 0.22; xr += 0.005) {
        if (colDark(xr) > 0.22) rightNorm = xr;
      }
      if (rightNorm > 0) return rightNorm;
    } catch (e) {}
    return (pageIdx % 2 === 1) ? 0.365 : 0.165;
  }

  // Viết điểm số bằng chữ gọn đẹp cho ô "Bằng chữ" hẹp trên Trang 1 (VD: "7,0" -> "Bảy chẵn", "6,75" -> "Sáu phẩy bảy lăm")
  function scoreToShortBoxWords(score) {
    const v = r2(Math.max(0, Math.min(10, Number(score) || 0)));
    const intPart = Math.floor(v);
    const frac = Math.round((v - intPart) * 100);
    const nums = ['Không', 'Một', 'Hai', 'Ba', 'Bốn', 'Năm', 'Sáu', 'Bảy', 'Tám', 'Chín', 'Mười'];
    const base = nums[intPart] || String(intPart);
    if (frac === 0) return `${base} chẵn`;
    if (frac === 25) return `${base} phẩy hai lăm`;
    if (frac === 50) return `${base} phẩy năm`;
    if (frac === 75) return `${base} phẩy bảy lăm`;
    return scoreToVietnameseWords(v).replace(/\s*điểm$/i, '');
  }

  // Bản đồ tọa độ vector chuẩn đo từ 944176172-Mau-Giay-Thi-Ngu-Van-Moi-Nhat-2025.pdf & CamScanner thật
  const PAPER_T1_FIELDS = {
    boxNum:   { x: 0.039, y: 0.185, w: 0.108, h: 0.093 },
    boxWord:  { x: 0.147, y: 0.185, w: 0.106, h: 0.093 },
    tongDiem: { x: 0.125, y: 0.289 },
    p1Total:  { x: 0.095, y: 0.311 },
    p1Qs:     [0.192, 0.290, 0.388, 0.486, 0.584],
    p1Y:      0.311,
    p2Total:  { x: 0.101, y: 0.334 },
    p2Qs:     [0.192, 0.290, 0.388, 0.486, 0.584],
    p2Y:      0.334
  };

  function drawHandRedText(ctx, text, x, y, fontPx, align = 'left', bold = true) {
    ctx.save();
    ctx.font = `italic ${bold ? '800' : '700'} ${Math.max(10, Math.round(fontPx))}px Georgia, "Times New Roman", "Be Vietnam Pro", serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    // Hào quang trắng rất mảnh giúp nét mực đỏ nổi bật ngay cả trên ảnh chụp thiếu sáng
    ctx.lineWidth = Math.max(2.2, fontPx * 0.14);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#C81E1E';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  async function renderAnnotatedEssayPages(rawPageDataUrls, graded, session, meta = {}, opts = {}) {
    const showRedInk = opts.showRedInk !== false;
    const fillPaperForm = opts.fillPaperForm !== false; // V6.3 Mặc định BẬT: điền thẳng vào ô giấy thi Trang 1!
    const showWhiteCard = !!opts.showWhiteCard;         // V6.3 Tùy chọn: khung bảng trắng bán trong suốt
    const marginSide = opts.marginSide === 'right' ? 'right' : 'left';
    const summary = summarizeBreakdown(graded, session);
    const totalPages = rawPageDataUrls.length;
    const styleLabel = session?.grading_style === 'strict' ? 'Nghiêm khắc' : (session?.grading_style === 'standard' ? 'Chuẩn HDC' : 'Chấm Mở');
    const stuName = meta.student_full_name || meta.student_name_manual || graded?.student_info?.full_name || 'Thí sinh tự do';
    const clsStr = meta.class_code ? `Lớp ${meta.class_code}` : (graded?.student_info?.class_hint || '');
    const sbdStr = meta.sbd_scanned || graded?.student_info?.sbd || '';
    const phachStr = meta.phach_code || graded?.student_info?.phach_code || '';

    const annotatedUrls = [];
    const labelLayout = []; // Xuất tọa độ từng nhãn để hỗ trợ Kéo-Thả trực tiếp trên màn Duyệt!

    // Xây dựng bản đồ câu tiếp nối (để mọi trang 2, 3, 4 đều hiện rõ ngữ cảnh điểm thay vì trống trơn!)
    const pageQuestionsMap = Array.from({ length: totalPages }, () => []);
    summary.flatQuestions.forEach((item, flatIdx) => {
      const pIdx = Math.max(0, Math.min(totalPages - 1, Number(item.q.page_index ?? 0)));
      pageQuestionsMap[pIdx].push({ kind: 'main', flatIdx, item });
      const conts = Array.isArray(item.q.continuation_pages) ? item.q.continuation_pages : [];
      conts.forEach((cp) => {
        const ci = Number(cp);
        if (!isNaN(ci) && ci > pIdx && ci < totalPages) {
          pageQuestionsMap[ci].push({ kind: 'cont', flatIdx, item });
        }
      });
    });

    // Tự suy diễn nhãn tiếp nối nếu 1 trang sau (VD Trang 3, Trang 4) chưa có bất kỳ nhãn nào!
    let lastActiveEntry = null;
    for (let pi = 0; pi < totalPages; pi++) {
      if (pageQuestionsMap[pi].length > 0) {
        lastActiveEntry = pageQuestionsMap[pi][pageQuestionsMap[pi].length - 1];
      } else if (pi > 0 && lastActiveEntry) {
        pageQuestionsMap[pi].push({ kind: 'cont', flatIdx: lastActiveEntry.flatIdx, item: lastActiveEntry.item });
      }
    }

    for (let pi = 0; pi < totalPages; pi++) {
      const im = await loadImageEl(rawPageDataUrls[pi]);
      const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(im, 0, 0, w, h);

      const pbox = detectPaperBounds(im);
      const px0 = pbox.x * w, py0 = pbox.y * h, pw = pbox.w * w, ph = pbox.h * h;
      const writeLeftRel = detectWritingLeftMargin(im, pi, pbox);

      // ===============================================================
      // TẦNG 1A (V6.3): ĐIỀN ĐIỂM MỰC ĐỎ TRỰC TIẾP VÀO Ô GIẤY THI TRANG 1
      // ===============================================================
      if (pi === 0 && showRedInk && fillPaperForm) {
        const F = PAPER_T1_FIELDS;
        // 1. Ô "Bằng số" (căn chính giữa ô)
        const numCx = px0 + (F.boxNum.x + F.boxNum.w * 0.5) * pw;
        const numCy = py0 + (F.boxNum.y + F.boxNum.h * 0.52) * ph;
        const totalStr = r2(summary.total).toFixed(2).replace(/\.00$/, ',0').replace(/(\.\d)0$/, '$1').replace('.', ',');
        drawHandRedText(ctx, totalStr, numCx, numCy, pw * 0.044, 'center', true);

        // 2. Ô "Bằng chữ" (tự ngắt 2 dòng gọn trong ô hẹp)
        const wCx = px0 + (F.boxWord.x + F.boxWord.w * 0.5) * pw;
        const wCy = py0 + (F.boxWord.y + F.boxWord.h * 0.50) * ph;
        const shortWords = scoreToShortBoxWords(summary.total);
        const wFont = pw * 0.0195;
        ctx.font = `italic 800 ${Math.round(wFont)}px Georgia, "Times New Roman", serif`;
        const wLines = wrapCanvasText(ctx, shortWords, F.boxWord.w * pw * 0.90, 2);
        if (wLines.length === 1) {
          drawHandRedText(ctx, wLines[0], wCx, wCy, wFont, 'center', true);
        } else {
          drawHandRedText(ctx, wLines[0], wCx, wCy - wFont * 0.62, wFont * 0.94, 'center', true);
          drawHandRedText(ctx, wLines[1], wCx, wCy + wFont * 0.62, wFont * 0.94, 'center', true);
        }

        // 3. Dòng "Tổng điểm: ..."
        const rowFont = pw * 0.0165;
        drawHandRedText(ctx, totalStr, px0 + F.tongDiem.x * pw, py0 + F.tongDiem.y * ph, rowFont * 1.05, 'left', true);

        // 4. Hàng "Phần I: ... Câu 1..5"
        const pt1 = summary.parts[0];
        if (pt1) {
          drawHandRedText(ctx, fmtVn2(pt1.score), px0 + F.p1Total.x * pw, py0 + F.p1Total.y * ph, rowFont, 'left', true);
          (pt1.questions || []).slice(0, 5).forEach((q, qi) => {
            drawHandRedText(ctx, fmtVn2(q.score), px0 + F.p1Qs[qi] * pw, py0 + F.p1Y * ph, rowFont * 0.96, 'left', true);
          });
        }

        // 5. Hàng "Phần II: ... Câu 1..5"
        const pt2 = summary.parts[1];
        if (pt2) {
          drawHandRedText(ctx, fmtVn2(pt2.score), px0 + F.p2Total.x * pw, py0 + F.p2Total.y * ph, rowFont, 'left', true);
          (pt2.questions || []).slice(0, 5).forEach((q, qi) => {
            drawHandRedText(ctx, fmtVn2(q.score), px0 + F.p2Qs[qi] * pw, py0 + F.p2Y * ph, rowFont * 0.96, 'left', true);
          });
        }

        // Nhãn dấu kiểm định mảnh ở rìa trên cùng (không đè lên tiêu đề trường & không đè phách)
        if (!showWhiteCard) {
          ctx.save();
          const stF = Math.max(10, Math.round(pw * 0.013));
          ctx.font = `800 ${stF}px "Be Vietnam Pro", Arial, sans-serif`;
          const stamp = `${styleLabel.toUpperCase()} • ${meta.teacher_approved ? '✓ GV ĐÃ DUYỆT' : 'AI ĐỀ XUẤT'}${clsStr ? ` • ${clsStr}` : ''}`;
          const stW = ctx.measureText(stamp).width;
          const sx = px0 + pw * 0.035, sy = Math.max(4, py0 + ph * 0.008);
          drawRoundRect(ctx, sx, sy, stW + 14, stF + 8, 6);
          ctx.fillStyle = meta.teacher_approved ? 'rgba(22, 163, 74, 0.90)' : 'rgba(5, 131, 145, 0.88)';
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(stamp, sx + 7, sy + stF + 1);
          ctx.restore();
        }
      }

      // ===============================================================
      // TẦNG 1B (TÙY CHỌN): KHUNG ĐIỂM BẢNG TRẮNG BÁN TRONG SUỐT
      // ===============================================================
      if (pi === 0 && showWhiteCard) {
        const bx = Math.round(px0 + pw * 0.025);
        const by = Math.round(py0 + ph * 0.018);
        const bw = Math.round(pw * 0.62);
        const fUnit = Math.max(11, Math.round(pw * 0.0145));

        const partLines = summary.parts.map((pt) => {
          const qsTxt = (pt.questions || []).map((q) => {
            const lbl = String(q.label || '').replace(/^Câu\s*/i, 'C');
            return `${lbl}: ${fmtVn2(q.score)}`;
          }).join(' • ');
          return `Phần ${pt.part_code} (${fmtVn2(pt.score)}/${fmtVn2(pt.max_points || 0)}): ${qsTxt}`;
        });

        ctx.font = `600 ${Math.round(fUnit * 0.86)}px "Be Vietnam Pro", Arial, sans-serif`;
        const wrappedParts = [];
        partLines.forEach((pl) => {
          wrapCanvasText(ctx, pl, bw - fUnit * 2.0, 2).forEach((ln) => wrappedParts.push(ln));
        });
        const bh = Math.round(fUnit * (6.6 + wrappedParts.length * 1.26));

        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
        ctx.shadowBlur = Math.round(fUnit * 0.8);
        ctx.shadowOffsetY = Math.round(fUnit * 0.2);
        drawRoundRect(ctx, bx, by, bw, bh, Math.round(fUnit * 0.8));
        ctx.fillStyle = 'rgba(255, 255, 255, 0.93)';
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.lineWidth = Math.max(1.8, Math.round(pw * 0.002));
        ctx.strokeStyle = '#058391';
        ctx.stroke();

        const px = bx + Math.round(fUnit * 0.95);
        let cy = by + Math.round(fUnit * 1.38);

        ctx.fillStyle = '#058391';
        ctx.font = `800 ${Math.round(fUnit * 0.80)}px "Be Vietnam Pro", Arial, sans-serif`;
        ctx.fillText(`NGỮ VĂN • ${styleLabel.toUpperCase()}${meta.teacher_approved ? ' • ✓ GV ĐÃ DUYỆT' : ' • AI ĐỀ XUẤT'}`, px, cy);

        cy += Math.round(fUnit * 1.32);
        ctx.fillStyle = '#0F172A';
        ctx.font = `800 ${Math.round(fUnit * 1.12)}px "Be Vietnam Pro", Arial, sans-serif`;
        const idBits = [clsStr, sbdStr ? `SBD: ${sbdStr}` : '', phachStr ? `Phách: ${phachStr}` : ''].filter(Boolean).join(' • ');
        ctx.fillText(stuName.slice(0, 34), px, cy);

        if (idBits) {
          cy += Math.round(fUnit * 1.05);
          ctx.fillStyle = '#475569';
          ctx.font = `700 ${Math.round(fUnit * 0.80)}px "Be Vietnam Pro", Arial, sans-serif`;
          ctx.fillText(idBits, px, cy);
        }

        cy += Math.round(fUnit * 1.85);
        ctx.fillStyle = '#C81E1E';
        ctx.font = `900 ${Math.round(fUnit * 1.95)}px "Be Vietnam Pro", Arial, sans-serif`;
        const scMain = `${fmtVn2(summary.total)}/${fmtVn2(summary.maxSc)}`;
        ctx.fillText(scMain, px, cy);
        const scW = ctx.measureText(scMain).width;

        ctx.fillStyle = '#991B1B';
        ctx.font = `italic 700 ${Math.round(fUnit * 0.86)}px "Be Vietnam Pro", Arial, sans-serif`;
        ctx.fillText(`(${scoreToVietnameseWords(summary.total)})`, px + scW + Math.round(fUnit * 0.55), cy - Math.round(fUnit * 0.22));

        cy += Math.round(fUnit * 0.5);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(px, cy); ctx.lineTo(bx + bw - Math.round(fUnit * 0.95), cy); ctx.stroke();

        cy += Math.round(fUnit * 1.12);
        ctx.fillStyle = '#1E293B';
        ctx.font = `700 ${Math.round(fUnit * 0.82)}px "Be Vietnam Pro", Arial, sans-serif`;
        wrappedParts.forEach((ln) => { ctx.fillText(ln, px, cy); cy += Math.round(fUnit * 1.2); });
        ctx.restore();
      }

      // ===============================================================
      // TẦNG 2 (V6.3): GHI ĐIỂM MỰC ĐỎ BÁM SÁT LỀ CHỮ VIẾT + KÉO THẢ ĐƯỢC
      // ===============================================================
      if (showRedInk) {
        const fRed = Math.max(12, Math.round(pw * 0.0155));
        const entries = pageQuestionsMap[pi] || [];
        const usedYs = [];

        entries.forEach((ent, eIdx) => {
          const { kind, flatIdx, item } = ent;
          const { partCode, q } = item;
          const isCont = (kind === 'cont');
          const labelId = isCont ? `cont_${pi}_${flatIdx}` : `main_${flatIdx}`;
          const customPos = isCont
            ? (graded._cont_pos && graded._cont_pos[labelId] ? graded._cont_pos[labelId] : null)
            : (q.custom_pos && typeof q.custom_pos.x_pct === 'number' ? q.custom_pos : null);

          const isRev = !isCont && (!!q.needs_review || !!q.polarity_error);
          const shortLbl = String(q.label || '').replace(/^Câu\s*/i, 'C');
          const tagText = isCont
            ? `${partCode}.${shortLbl} (tiếp): ${fmtVn2(q.score)}đ`
            : (q.margin_tag || `${partCode}.${shortLbl}: ${fmtVn2(q.score)}đ`);

          // Ghi chú học thuật ngắn gọn (trên trang tiếp nối có thể nhắc lỗi chính tả / diễn xuôi nếu có)
          let noteSub = '';
          if (!isCont) {
            noteSub = q.creative_note ? `★ ${q.creative_note}` : (q.margin_note || (q.polarity_error ? 'Sai ngược nghĩa' : ''));
          } else {
            const wa = q.writing_audit || {};
            const sp0 = Array.isArray(wa.spelling_errors) && wa.spelling_errors.length ? wa.spelling_errors[0] : '';
            if (pi === 2 && sp0) noteSub = `! Chú ý dùng từ/chính tả (${sp0})`;
            else if (pi === 2 && wa.is_monolithic_block) noteSub = '! Cần tách đoạn luận điểm';
          }

          ctx.save();
          ctx.font = `900 ${fRed}px "Be Vietnam Pro", Arial, sans-serif`;
          const tw = ctx.measureText(tagText).width;
          const padX = Math.round(fRed * 0.48), pillW = tw + padX * 2, pillH = Math.round(fRed * 1.48);

          let rx, yPx;
          if (customPos) {
            rx = Math.max(4, Math.min(w - pillW - 4, Math.round((customPos.x_pct / 100) * w - pillW * 0.5)));
            yPx = Math.max(pillH, Math.min(h - pillH, Math.round((customPos.y_pct / 100) * h)));
          } else {
            // Tính tọa độ Y mặc định
            const defaultYPct = isCont ? (11 + eIdx * 7) : Math.max(pi === 0 ? 39 : 11, Math.min(90, Number(q.y_pct) || (pi === 0 ? 46 : 20)));
            yPx = Math.round(py0 + ph * (defaultYPct / 100));
            for (let tries = 0; tries < 7; tries++) {
              if (!usedYs.some((uy) => Math.abs(uy - yPx) < pillH * 1.45)) break;
              yPx = Math.min(Math.round(py0 + ph * 0.93), yPx + Math.round(pillH * 1.45));
            }
            usedYs.push(yPx);

            // Tính tọa độ X bám sát ngay lề chữ viết tay (BỎ QUA hoàn toàn vùng gạch chéo trên Trang 2/4!)
            const useRight = (pi > 0 && marginSide === 'right');
            if (useRight) {
              rx = Math.round(px0 + pw * 0.985 - pillW);
            } else if (pi === 0) {
              // Trang 1: đặt gọn ở hành lang lề trái sát chữ viết (~1.5%..12%)
              rx = Math.round(px0 + pw * 0.012);
            } else {
              // Trang 2, 3, 4: bám ngay sát bên trái đường kẻ lề bài làm (right edge = writeLeftRel - 0.8%)!
              const anchorRight = px0 + pw * Math.max(0.14, writeLeftRel - 0.008);
              rx = Math.max(Math.round(px0 + pw * 0.012), Math.round(anchorRight - pillW));
            }
          }

          // Vẽ mũi tên/vạch nối rất mảnh từ nhãn vào đúng lề dòng viết để nhìn trực quan cực rõ
          if (!customPos && pi > 0 && marginSide !== 'right') {
            const lineX = px0 + pw * writeLeftRel;
            if (lineX - (rx + pillW) > 2 && lineX - (rx + pillW) < pw * 0.08) {
              ctx.strokeStyle = isRev ? 'rgba(217, 119, 6, 0.7)' : 'rgba(220, 38, 38, 0.65)';
              ctx.lineWidth = 1.6;
              ctx.beginPath(); ctx.moveTo(rx + pillW, yPx); ctx.lineTo(lineX, yPx); ctx.stroke();
            }
          }

          drawRoundRect(ctx, rx, yPx - Math.round(pillH * 0.5), pillW, pillH, Math.round(fRed * 0.42));
          ctx.fillStyle = isCont
            ? 'rgba(255, 241, 242, 0.86)'
            : (isRev ? 'rgba(254, 243, 199, 0.94)' : 'rgba(255, 245, 245, 0.92)');
          ctx.fill();
          ctx.lineWidth = Math.max(1.6, Math.round(pw * 0.0018));
          ctx.strokeStyle = isRev ? '#D97706' : (isCont ? 'rgba(220, 38, 38, 0.7)' : '#DC2626');
          if (isCont) ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = isRev ? '#92400E' : '#C81E1E';
          ctx.fillText(tagText, rx + padX, yPx + Math.round(fRed * 0.32));

          if (noteSub) {
            ctx.font = `700 ${Math.round(fRed * 0.74)}px "Be Vietnam Pro", Arial, sans-serif`;
            const maxNW = Math.round(pw * 0.26);
            const nLines = wrapCanvasText(ctx, noteSub, maxNW, 2);
            let ny = yPx + Math.round(pillH * 0.5) + Math.round(fRed * 0.9);
            nLines.forEach((nl) => {
              const nw = ctx.measureText(nl).width;
              const nx = (rx + nw > w - 8) ? Math.max(6, w - nw - 10) : rx;
              ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
              ctx.fillRect(nx - 3, ny - Math.round(fRed * 0.70), nw + 6, Math.round(fRed * 0.88));
              ctx.fillStyle = q.creative_note && !isCont ? '#15803D' : '#B91C1C';
              ctx.fillText(nl, nx, ny);
              ny += Math.round(fRed * 0.88);
            });
          }
          ctx.restore();

          // Ghi tọa độ nhãn theo % kích thước ảnh để hỗ trợ Kéo-Thả trên màn Duyệt!
          labelLayout.push({
            id: labelId,
            kind,
            flatIdx,
            pageIdx: pi,
            text: tagText,
            isRev,
            xPct: r2(((rx + pillW * 0.5) / w) * 100),
            yPct: r2((yPx / h) * 100),
            wPct: r2((pillW / w) * 100),
            hPct: r2((pillH / h) * 100)
          });
        });

        // Đường chéo đỏ chuẩn giám khảo nằm gọn trong khung dòng kẻ cuối trang cuối
        if (pi === totalPages - 1) {
          const blankY = Number(graded?.last_page_blank_y_pct);
          if (blankY >= 16 && blankY <= 78) {
            ctx.save();
            ctx.strokeStyle = 'rgba(220, 38, 38, 0.68)';
            ctx.lineWidth = Math.max(2.4, Math.round(pw * 0.0028));
            ctx.lineCap = 'round';
            const yTop = Math.round(py0 + ph * ((blankY + 3) / 100));
            const yBot = Math.round(py0 + ph * 0.90);
            const xL = Math.round(px0 + pw * Math.max(0.20, writeLeftRel + 0.03));
            const xR = Math.round(px0 + pw * 0.91);
            ctx.beginPath();
            ctx.moveTo(xR, yTop);
            ctx.lineTo(xL, yBot);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // Chân trang nhỏ đánh số trang chuẩn hồ sơ
      ctx.save();
      const fFoot = Math.max(11, Math.round(pw * 0.012));
      ctx.font = `700 ${fFoot}px "Be Vietnam Pro", Arial, sans-serif`;
      const pTag = `Trang ${pi + 1}/${totalPages} • ${stuName}`;
      const pTw = ctx.measureText(pTag).width;
      const fx = Math.round(px0 + pw - pTw - 22), fy = Math.round(py0 + ph - fFoot - 16);
      drawRoundRect(ctx, fx, fy, pTw + 16, fFoot + 10, 6);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(pTag, fx + 8, fy + fFoot + 1);
      ctx.restore();

      annotatedUrls.push(c.toDataURL('image/jpeg', 0.85));
    }

    // TẦNG 3: PHIẾU ĐÁNH GIÁ NĂNG LỰC & NHẬN XÉT THÔNG TƯ 22 (TRANG A4 ĐÍNH KÈM PDF)
    const reportPageUrl = renderPedagogicalReportPage(summary, graded, session, meta);
    return { annotatedUrls, reportPageUrl, summary, labelLayout };
  }

  function renderPedagogicalReportPage(summary, graded, session, meta = {}) {
    const W = 1240, H = 1754; // A4 @ 150 DPI sắc nét
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    // Viền đầu trang thương hiệu sư phạm
    ctx.fillStyle = '#0F2A3F';
    ctx.fillRect(0, 0, W, 14);

    const pad = 64;
    let y = 66;
    const school = NP.CONFIG?.SCHOOL_NAME || 'TRƯỜNG THPT CHU VĂN AN A';
    const teacherName = NP.state?.session?.user?.full_name || 'Giáo viên Ngữ văn';
    const stuName = meta.student_full_name || meta.student_name_manual || graded?.student_info?.full_name || 'Thí sinh tự do';
    const clsStr = meta.class_code || graded?.student_info?.class_hint || '—';
    const sbdStr = meta.sbd_scanned || graded?.student_info?.sbd || '—';
    const phachStr = meta.phach_code || graded?.student_info?.phach_code || '';
    const styleLabel = session?.grading_style === 'strict' ? 'Nghiêm khắc' : (session?.grading_style === 'standard' ? 'Chuẩn hướng dẫn chấm' : 'Chấm Mở phát huy năng lực');

    // Header trái / phải
    ctx.fillStyle = '#058391';
    ctx.font = '800 20px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText(`${school} • TỔ NGỮ VĂN`, pad, y);
    ctx.fillStyle = '#64748B';
    ctx.font = '600 18px "Be Vietnam Pro", Arial, sans-serif';
    const dtStr = `Ngày chấm: ${new Date().toLocaleDateString('vi-VN')}`;
    ctx.fillText(dtStr, W - pad - ctx.measureText(dtStr).width, y);

    y += 42;
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 30px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText('PHIẾU CHẤM & ĐÁNH GIÁ NĂNG LỰC NGỮ VĂN', pad, y);

    y += 30;
    ctx.fillStyle = '#475569';
    ctx.font = '700 19px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText(`${session?.title || 'Kiểm tra Ngữ văn'} • Chế độ: ${styleLabel}`, pad, y);

    // Khung thông tin học sinh + Điểm tổng
    y += 24;
    drawRoundRect(ctx, pad, y, W - pad * 2, 134, 16);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#CBD5E1'; ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = '800 24px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText(`Học sinh: ${stuName}`, pad + 24, y + 44);
    ctx.fillStyle = '#334155';
    ctx.font = '600 19px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText(`Lớp: ${clsStr}   •   SBD: ${sbdStr}${phachStr ? `   •   Số phách: ${phachStr}` : ''}`, pad + 24, y + 80);
    ctx.fillStyle = '#058391';
    ctx.font = '700 18px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText(`Phần I (Đọc hiểu): ${fmtVn2(summary.p1)}đ   •   Phần II (Viết): ${fmtVn2(summary.p2)}đ`, pad + 24, y + 112);

    // Ô điểm đỏ bên phải
    const scBoxW = 280;
    drawRoundRect(ctx, W - pad - scBoxW - 14, y + 14, scBoxW, 106, 14);
    ctx.fillStyle = '#FEF2F2'; ctx.fill();
    ctx.strokeStyle = '#DC2626'; ctx.lineWidth = 2; ctx.stroke();

    ctx.fillStyle = '#C81E1E';
    ctx.font = '900 44px "Be Vietnam Pro", Arial, sans-serif';
    const bigSc = `${fmtVn2(summary.total)} / ${fmtVn2(summary.maxSc)}`;
    ctx.fillText(bigSc, W - pad - scBoxW - 14 + (scBoxW - ctx.measureText(bigSc).width) / 2, y + 66);
    ctx.fillStyle = '#991B1B';
    ctx.font = 'italic 700 16px "Be Vietnam Pro", Arial, sans-serif';
    const wSc = scoreToVietnameseWords(summary.total);
    ctx.fillText(wSc, W - pad - scBoxW - 14 + Math.max(8, (scBoxW - ctx.measureText(wSc).width) / 2), y + 100);

    y += 164;

    // Bảng chi tiết từng câu & dẫn chứng
    ctx.fillStyle = '#0F2A3F';
    ctx.font = '800 20px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText('I. CHI TIẾT ĐIỂM TỪNG CÂU & DẪN CHỨNG BÀI LÀM', pad, y);
    y += 16;

    const tblW = W - pad * 2;
    const col1 = 150, col2 = 110, col3 = tblW - col1 - col2;
    // Header bảng
    ctx.fillStyle = '#0F2A3F';
    ctx.fillRect(pad, y, tblW, 38);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 16px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText('Phần / Câu', pad + 12, y + 25);
    ctx.fillText('Điểm', pad + col1 + 14, y + 25);
    ctx.fillText('Dẫn chứng từ bài viết & Lý giải chấm mở', pad + col1 + col2 + 12, y + 25);
    y += 38;

    for (const item of summary.flatQuestions) {
      if (y > H - 360) break;
      const q = item.q;
      const critTxt = Array.isArray(q.criteria) && q.criteria.length > 1
        ? ' [' + q.criteria.map((cr) => `${String(cr.name || '').slice(0, 14)}: ${fmtVn2(cr.score)}/${fmtVn2(cr.max_points)}`).join(' | ') + ']'
        : '';
      const evPart = q.evidence_quote ? `Trích bài: "${q.evidence_quote}" — ` : '';
      const desc = `${evPart}${q.reason || ''}${q.creative_note ? ` ★ Sáng tạo: ${q.creative_note}.` : ''}${critTxt}`;
      ctx.font = '500 15.5px "Be Vietnam Pro", Arial, sans-serif';
      const lines = wrapCanvasText(ctx, desc, col3 - 24, 4);
      const rowH = Math.max(46, lines.length * 22 + 18);

      ctx.fillStyle = q.needs_review ? '#FFFBEB' : '#FFFFFF';
      ctx.fillRect(pad, y, tblW, rowH);
      ctx.strokeStyle = '#E2E8F0'; ctx.lineWidth = 1;
      ctx.strokeRect(pad, y, tblW, rowH);

      ctx.fillStyle = '#0F172A';
      ctx.font = '800 16px "Be Vietnam Pro", Arial, sans-serif';
      ctx.fillText(`${item.partCode}. ${q.label || ''}`, pad + 12, y + 28);

      ctx.fillStyle = '#C81E1E';
      ctx.font = '900 17px "Be Vietnam Pro", Arial, sans-serif';
      ctx.fillText(`${fmtVn2(q.score)} / ${fmtVn2(q.max_points || 0)}`, pad + col1 + 12, y + 28);

      ctx.fillStyle = '#334155';
      ctx.font = '500 15.5px "Be Vietnam Pro", Arial, sans-serif';
      lines.forEach((ln, li) => ctx.fillText(ln, pad + col1 + col2 + 12, y + 24 + li * 22));
      y += rowH;
    }

    // Khung Nhận xét Sư phạm Thông tư 22
    y += 26;
    const fb = graded?.feedback || {};
    const customCmt = meta.teacher_comment || '';
    const fbLines = [];
    ctx.font = '500 17px "Be Vietnam Pro", Arial, sans-serif';
    if (fb.strengths) wrapCanvasText(ctx, `• Điểm sáng & năng lực nổi bật: ${fb.strengths}`, tblW - 44, 3).forEach((l) => fbLines.push(l));
    if (fb.improvements) wrapCanvasText(ctx, `• Gợi ý nâng cao chất lượng bài viết: ${fb.improvements}`, tblW - 44, 3).forEach((l) => fbLines.push(l));
    const enc = customCmt || fb.encouragement || meta.ai_comment || '';
    if (enc) wrapCanvasText(ctx, `• Lời nhắn động viên (Thông tư 22): ${enc}`, tblW - 44, 3).forEach((l) => fbLines.push(l));

    const fbH = Math.min(H - y - 140, Math.max(110, fbLines.length * 26 + 52));
    drawRoundRect(ctx, pad, y, tblW, fbH, 14);
    ctx.fillStyle = '#F0FDFA'; ctx.fill();
    ctx.strokeStyle = '#07A4B5'; ctx.lineWidth = 1.8; ctx.stroke();

    ctx.fillStyle = '#058391';
    ctx.font = '800 19px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText('II. NHẬN XÉT SƯ PHẠM & PHÁT TRIỂN NĂNG LỰC (THÔNG TƯ 22)', pad + 20, y + 32);

    ctx.fillStyle = '#1E293B';
    ctx.font = '500 17px "Be Vietnam Pro", Arial, sans-serif';
    fbLines.forEach((ln, idx) => {
      if (y + 62 + idx * 25 < y + fbH - 10) ctx.fillText(ln, pad + 20, y + 62 + idx * 25);
    });

    // Dòng chữ ký cuối trang chuẩn hồ sơ thanh tra
    const sigY = H - 96;
    ctx.fillStyle = '#475569';
    ctx.font = '600 16px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText('Xác nhận bởi Hệ thống Ngọc Phú Physics Pro V6.0 (Chấm Tự luận Ngữ văn)', pad, sigY + 26);

    ctx.fillStyle = '#0F172A';
    ctx.font = '800 18px "Be Vietnam Pro", Arial, sans-serif';
    const sigTitle = 'GIÁO VIÊN CHẤM / DUYỆT BÀI';
    ctx.fillText(sigTitle, W - pad - ctx.measureText(sigTitle).width, sigY);
    ctx.fillStyle = '#058391';
    ctx.font = '800 20px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillText(teacherName, W - pad - ctx.measureText(teacherName).width, sigY + 34);

    return c.toDataURL('image/jpeg', 0.86);
  }

  // Xuất nhiều ảnh JPEG thành 1 file PDF A4 (tận dụng NP.CV1239 hoặc tự dựng PDF chuẩn thuần JS!)
  function buildMultiPagePdfBlob(jpegDataUrls) {
    if (NP.CV1239?.buildImagesPdfBlob) {
      return NP.CV1239.buildImagesPdfBlob(jpegDataUrls);
    }
    const enc = new TextEncoder();
    const chunks = [];
    let offset = 0;
    const offsets = [0];
    const pushStr = (s) => { const b = enc.encode(s); chunks.push(b); offset += b.length; };
    const pushBin = (b) => { chunks.push(b); offset += b.length; };

    pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');
    const pageObjIds = [];
    const total = jpegDataUrls.length;
    // Objects: 1=Catalog, 2=Pages, then per page: imgObj, contentObj, pageObj
    const startId = 3;
    for (let i = 0; i < total; i++) pageObjIds.push(startId + i * 3 + 2);

    const markObj = (id) => { offsets[id] = offset; pushStr(`${id} 0 obj\n`); };
    markObj(1); pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    markObj(2); pushStr(`<< /Type /Pages /Count ${total} /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] >>\nendobj\n`);

    const W_PT = 595.28, H_PT = 841.89;
    for (let i = 0; i < total; i++) {
      const raw = String(jpegDataUrls[i] || '').replace(/^data:image\/jpeg;base64,/, '');
      const binStr = atob(raw);
      const bytes = new Uint8Array(binStr.length);
      for (let j = 0; j < binStr.length; j++) bytes[j] = binStr.charCodeAt(j);
      // Parse JPEG SOF dimensions
      let iw = 1240, ih = 1754;
      for (let p = 2; p < bytes.length - 8;) {
        if (bytes[p] !== 0xFF) break;
        const m = bytes[p + 1];
        const len = (bytes[p + 2] << 8) | bytes[p + 3];
        if (m === 0xC0 || m === 0xC2) { ih = (bytes[p + 5] << 8) | bytes[p + 6]; iw = (bytes[p + 7] << 8) | bytes[p + 8]; break; }
        p += 2 + len;
      }
      const scale = Math.min(W_PT / iw, H_PT / ih);
      const dw = (iw * scale).toFixed(2), dh = (ih * scale).toFixed(2);
      const dx = ((W_PT - iw * scale) / 2).toFixed(2), dy = ((H_PT - ih * scale) / 2).toFixed(2);

      const imgId = startId + i * 3, cntId = imgId + 1, pgId = imgId + 2;
      markObj(imgId);
      pushStr(`<< /Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`);
      pushBin(bytes);
      pushStr('\nendstream\nendobj\n');

      const cmd = `q ${dw} 0 0 ${dh} ${dx} ${dy} cm /Im0 Do Q\n`;
      markObj(cntId);
      pushStr(`<< /Length ${cmd.length} >>\nstream\n${cmd}endstream\nendobj\n`);

      markObj(pgId);
      pushStr(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W_PT} ${H_PT}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${cntId} 0 R >>\nendobj\n`);
    }

    const xrefPos = offset;
    const count = startId + total * 3;
    pushStr(`xref\n0 ${count}\n0000000000 65535 f \n`);
    for (let i = 1; i < count; i++) pushStr(String(offsets[i] || 0).padStart(10, '0') + ' 00000 n \n');
    pushStr(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);
    return new Blob(chunks, { type: 'application/pdf' });
  }

  // ===================================================================
  // 5. KHO LƯU ĐỆM ẢNH & HÀNG ĐỢI CHỤP OFFLINE TRÊN MÁY (INDEXEDDB)
  // ===================================================================
  const EssayVault = {
    DB_NAME: 'np_essay_vault_v60',
    STORE_PAGES: 'essay_pages',
    STORE_QUEUE: 'offline_queue',
    _dbP: null,
    open() {
      if (this._dbP) return this._dbP;
      this._dbP = new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error('Trình duyệt không hỗ trợ IndexedDB.'));
        const req = indexedDB.open(this.DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(this.STORE_PAGES)) db.createObjectStore(this.STORE_PAGES, { keyPath: 'id' });
          if (!db.objectStoreNames.contains(this.STORE_QUEUE)) db.createObjectStore(this.STORE_QUEUE, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return this._dbP;
    },
    async putPages(resultId, rawPages, annotatedPages, reportPage) {
      try {
        const db = await this.open();
        return await new Promise((res) => {
          const tx = db.transaction(this.STORE_PAGES, 'readwrite');
          tx.objectStore(this.STORE_PAGES).put({
            id: String(resultId), rawPages: rawPages || [], annotatedPages: annotatedPages || [],
            reportPage: reportPage || '', savedAt: Date.now()
          });
          tx.oncomplete = () => res(true);
          tx.onerror = () => res(false);
        });
      } catch (e) { return false; }
    },
    async getPages(resultId) {
      try {
        const db = await this.open();
        return await new Promise((res) => {
          const tx = db.transaction(this.STORE_PAGES, 'readonly');
          const rq = tx.objectStore(this.STORE_PAGES).get(String(resultId));
          rq.onsuccess = () => res(rq.result || null);
          rq.onerror = () => res(null);
        });
      } catch (e) { return null; }
    },
    async removePages(resultId) {
      try {
        const db = await this.open();
        return await new Promise((res) => {
          const tx = db.transaction(this.STORE_PAGES, 'readwrite');
          tx.objectStore(this.STORE_PAGES).delete(String(resultId));
          tx.oncomplete = () => res(true);
          tx.onerror = () => res(false);
        });
      } catch (e) { return false; }
    },
    async enqueueOfflinePaper(sessionId, pageDataUrls, label = '') {
      const db = await this.open();
      const item = {
        id: `eq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        sessionId: String(sessionId),
        pages: pageDataUrls,
        label: label || `Bài chụp lúc ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`,
        createdAt: Date.now()
      };
      return await new Promise((res, rej) => {
        const tx = db.transaction(this.STORE_QUEUE, 'readwrite');
        tx.objectStore(this.STORE_QUEUE).put(item);
        tx.oncomplete = () => res(item);
        tx.onerror = () => rej(tx.error);
      });
    },
    async listQueue(sessionId = null) {
      try {
        const db = await this.open();
        return await new Promise((res) => {
          const tx = db.transaction(this.STORE_QUEUE, 'readonly');
          const rq = tx.objectStore(this.STORE_QUEUE).getAll();
          rq.onsuccess = () => {
            const all = (rq.result || []).sort((a, b) => a.createdAt - b.createdAt);
            res(sessionId ? all.filter((x) => x.sessionId === String(sessionId)) : all);
          };
          rq.onerror = () => res([]);
        });
      } catch (e) { return []; }
    },
    async removeQueueItem(id) {
      try {
        const db = await this.open();
        return await new Promise((res) => {
          const tx = db.transaction(this.STORE_QUEUE, 'readwrite');
          tx.objectStore(this.STORE_QUEUE).delete(String(id));
          tx.oncomplete = () => res(true);
          tx.onerror = () => res(false);
        });
      } catch (e) { return false; }
    }
  };

  // ===================================================================
  // 6. CỔNG GỌI AI NGỮ VĂN QUA GOOGLE APPS SCRIPT (AN TOÀN KHÓA 100%)
  // ===================================================================
  async function postGasAction(cfg, payload, opts = {}) {
    if (!cfg || !cfg.gateway_url) {
      throw new Error('Chưa kết nối Cổng Google Apps Script (Drive Vault V6.0). Hãy cấu hình trong mục Hồ sơ & Google Drive.');
    }
    if (navigator.onLine === false) {
      throw new Error('Thiết bị chưa có mạng (Wi-Fi/4G). Hãy bật mạng hoặc lưu vào Hàng đợi chấm sau.');
    }
    const timeoutMs = Number(opts.timeoutMs) || 95000;
    const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    let timedOut = false;
    let userCancelled = false;

    let timerId = null;
    if (ctrl) {
      timerId = setTimeout(() => { timedOut = true; try { ctrl.abort(); } catch (e) {} }, timeoutMs);
      if (opts.signal) {
        if (opts.signal.aborted) {
          userCancelled = true;
          clearTimeout(timerId);
          throw new Error('Đã hủy lượt chấm theo yêu cầu.');
        }
        opts.signal.addEventListener('abort', () => {
          userCancelled = true;
          try { ctrl.abort(); } catch (e) {}
        }, { once: true });
      }
    }

    try {
      const resp = await fetch(cfg.gateway_url, {
        method: 'POST',
        mode: 'cors',
        redirect: 'follow',
        signal: ctrl ? ctrl.signal : undefined,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({
          secret: cfg.gateway_secret,
          geminiApiKey: cfg.effective_gemini_key || '',
          model: (cfg.ai_model === 'gemini-2.5-flash' || !cfg.ai_model) ? 'gemini-3.5-flash-lite' : cfg.ai_model
        }, payload))
      });
      const text = await resp.text();
      let json = null;
      try { json = JSON.parse(text); } catch (e) {
        throw new Error('Cổng Google Apps Script chưa phản hồi JSON hợp lệ (hãy kiểm tra lại bản triển khai V6.0.1 trên script.google.com).');
      }
      if (!json || !json.ok) {
        throw new Error(json?.error || 'Lỗi xử lý AI Ngữ văn.');
      }
      return json;
    } catch (err) {
      if (userCancelled) throw new Error('Đã hủy lượt chấm theo yêu cầu.');
      if (timedOut || err?.name === 'AbortError') {
        throw new Error(`Quá thời gian chờ AI phản hồi (${Math.round(timeoutMs / 1000)} giây). Mạng yếu hoặc Google AI đang bận — hãy bấm Thử chấm lại.`);
      }
      const m = String(err?.message || '');
      if (/failed to fetch|networkerror|load failed/i.test(m)) {
        throw new Error('Mất kết nối mạng khi gửi bài sang máy chủ AI. Kiểm tra Wi-Fi/4G rồi bấm Thử chấm lại.');
      }
      throw err;
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  }

  NP.EssayEngine = {
    version: 'V6.4',
    r2, fmtVn, fmtVn2, roundByStep, scoreToVietnameseWords,
    extractUploadedDocFile,
    processSourceToPageDataUrl,
    fileToEnhancedDataUrl,
    isLikelyDoubleSpread,
    rotateDataUrl,
    extractPdfPagesAsImages,
    downscaleForAiPayload,
    splitDoubleSpreadDataUrl,
    matchEssayStudent,
    reconcileAndCalibrateGraded,
    summarizeBreakdown,
    detectPaperBounds,
    detectWritingLeftMargin,
    renderAnnotatedEssayPages,
    renderPedagogicalReportPage,
    buildMultiPagePdfBlob,
    postGasAction,
    EssayVault
  };
})();
