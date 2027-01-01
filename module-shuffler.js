// =====================================================================
// NGỌC PHÚ PHYSICS — v4.0: module-shuffler.js (BƯỚC 5.3)
// Trình Đảo Đề Word (.docx) Trực tuyến & Offline chuẩn CV 7991 & CV 1239:
// 1. Giữ nguyên 100% công thức OMML, hình ảnh, bảng biểu & định dạng Word
// 2. Sửa triệt để lỗi 4 phương án A-D nằm cùng 1 dòng (tự tách node XML
//    thông minh) & phương án nằm trong bảng 1x4 / 2x2 -> 0% lệch đáp án
// 3. Tách riêng 2 công tắc "Đảo câu hỏi" & "Đảo đáp án" + Tôn trọng tuyệt
//    đối khóa `#` (ghim câu hỏi / ghim vị trí đáp án) + tự ghim "Cả A, B..."
// 4. Cân bằng đáp án A/B/C/D chống trùng chuỗi; xóa sạch *, #, gạch chân,
//    màu đỏ; đủ 17 môn GDPT 2018 & đồng bộ 1 chạm sang Chấm phiếu OMR v4.0
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const CT_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';

  const SHUF = {
    rawZip: null,
    fileName: '',
    docXmlDoc: null,
    parsed: null,
    generated: null,
    cfg: {
      examTitle: 'KIỂM TRA, ĐÁNH GIÁ CUỐI HỌC KÌ I',
      subject: 'Vật lí',
      grade: 12,
      duration: 45,
      schoolYear: '2026 - 2027',
      deptName: '',
      schoolName: '',
      codesText: '0201, 0202, 0203, 0204',
      shuffleQuestions: true,
      shuffleOptions: true,
      autoPinComboOption: true,
      balanceMcqKeys: true,
      resetNumPerSection: true,
      layoutMcq: 'auto', // 'auto' | '1col' | '2col' | '4col'
      p1Pts: 0.25,
      p2Scale: [0.1, 0.25, 0.5, 1.0],
      p3Pts: 0.5,
      idMode: 'auto'
    },
    container: null
  };

  function escXml(s) {
    return String(s ?? '')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  function safeFile(s) {
    return String(s || 'DeDao')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, (m) => (m === 'đ' ? 'd' : 'D'))
      .replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 56) || 'DeDao';
  }

  function getElLocalName(node) {
    return node ? (node.localName || String(node.nodeName || '').split(':').pop()) : '';
  }

  function getParaText(node) {
    if (!node) return '';
    let out = '';
    const walk = (el) => {
      for (let ch = el.firstChild; ch; ch = ch.nextSibling) {
        if (ch.nodeType !== 1) continue;
        const ln = getElLocalName(ch);
        if (ln === 't') out += ch.textContent || '';
        else if (ln === 'tab') out += '\t';
        else if (ln === 'br' || ln === 'cr') out += '\n';
        else walk(ch);
      }
    };
    walk(node);
    return out;
  }

  function isRedHex(val) {
    const h = String(val || '').replace('#', '').trim().toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(h)) return false;
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return r >= 165 && g <= 95 && b <= 95;
  }

  function hasKeyMarkOnPrefix(pNode, prefixLen) {
    let seen = 0, marked = false;
    const runs = pNode.getElementsByTagNameNS(W_NS, 'r');
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i];
      let txt = '';
      const ts = r.getElementsByTagNameNS(W_NS, 't');
      for (let j = 0; j < ts.length; j++) txt += ts[j].textContent || '';
      if (!txt) continue;

      const start = seen;
      seen += txt.length;
      if (start >= prefixLen) break;

      const rPr = r.getElementsByTagNameNS(W_NS, 'rPr')[0];
      if (rPr) {
        const u = rPr.getElementsByTagNameNS(W_NS, 'u')[0];
        if (u && (u.getAttribute('w:val') || u.getAttribute('val') || 'single') !== 'none') marked = true;
        const c = rPr.getElementsByTagNameNS(W_NS, 'color')[0];
        if (c && isRedHex(c.getAttribute('w:val') || c.getAttribute('val'))) marked = true;
        const hl = rPr.getElementsByTagNameNS(W_NS, 'highlight')[0];
        if (hl && (hl.getAttribute('w:val') || hl.getAttribute('val') || 'none') !== 'none') marked = true;
      }
    }
    return marked;
  }

  // Tách 1 đoạn <w:p> chứa nhiều phương án cùng dòng thành từng đoạn độc lập (bảo toàn 100% OMML & ảnh)
  function splitInlineOptionsParagraph(pNode, doc, isTf) {
    const raw = getParaText(pNode);
    const re = isTf
      ? /(?:^|[\t\n]|[ ]{2,})([*#]{0,2}[a-dA-D]\s*\))/g
      : /(?:^|[\t\n]|[ ]{2,})([*#]{0,2}[A-D]\s*\.)/g;

    const matches = [];
    let m;
    while ((m = re.exec(raw)) !== null) {
      const labelOffset = m[0].indexOf(m[1]);
      matches.push({ start: m.index + Math.max(0, labelOffset), rawLabel: m[1] });
    }
    if (matches.length <= 1) return [pNode];

    const letters = matches.map((x) => x.rawLabel.replace(/[^a-dA-D]/g, '').toUpperCase());
    if (new Set(letters).size < 2) return [pNode];

    const pPr = pNode.getElementsByTagNameNS(W_NS, 'pPr')[0];
    const cutPoints = matches.map((x) => x.start);
    const outParas = cutPoints.map(() => {
      const np = doc.createElementNS(W_NS, 'w:p');
      if (pPr) np.appendChild(pPr.cloneNode(true));
      return np;
    });

    const getBucketIdx = (pos) => {
      let idx = 0;
      for (let i = 1; i < cutPoints.length; i++) if (pos >= cutPoints[i]) idx = i;
      return idx;
    };

    let cursor = 0;
    for (const ch of [...pNode.childNodes]) {
      if (ch.nodeType !== 1) continue;
      const ln = getElLocalName(ch);
      if (ln === 'pPr') continue;

      if (ln === 'r') {
        const hasComplex = ch.getElementsByTagNameNS(W_NS, 'drawing').length > 0 ||
          ch.getElementsByTagNameNS(W_NS, 'pict').length > 0 ||
          ch.getElementsByTagNameNS(W_NS, 'object').length > 0;
        if (hasComplex) {
          outParas[getBucketIdx(cursor)].appendChild(ch.cloneNode(true));
          continue;
        }
        const rPr = ch.getElementsByTagNameNS(W_NS, 'rPr')[0];
        for (const sub of [...ch.childNodes]) {
          if (sub.nodeType !== 1) continue;
          const sln = getElLocalName(sub);
          if (sln === 'rPr') continue;
          if (sln === 'tab' || sln === 'br' || sln === 'cr') { cursor += 1; continue; }
          if (sln === 't') {
            const text = sub.textContent || '';
            let localStart = 0;
            while (localStart < text.length) {
              const absPos = cursor + localStart;
              const bIdx = getBucketIdx(absPos);
              const nextCut = (bIdx + 1 < cutPoints.length) ? cutPoints[bIdx + 1] : Infinity;
              const takeEnd = Math.min(text.length, nextCut - cursor);
              const seg = text.slice(localStart, takeEnd);
              if (seg) {
                const nr = doc.createElementNS(W_NS, 'w:r');
                if (rPr) nr.appendChild(rPr.cloneNode(true));
                const nt = doc.createElementNS(W_NS, 'w:t');
                nt.setAttribute('xml:space', 'preserve');
                nt.textContent = seg;
                nr.appendChild(nt);
                outParas[bIdx].appendChild(nr);
              }
              localStart = takeEnd;
            }
            cursor += text.length;
          } else {
            const nr = doc.createElementNS(W_NS, 'w:r');
            if (rPr) nr.appendChild(rPr.cloneNode(true));
            nr.appendChild(sub.cloneNode(true));
            outParas[getBucketIdx(cursor)].appendChild(nr);
          }
        }
      } else {
        const subLen = getParaText(ch).length;
        outParas[getBucketIdx(cursor)].appendChild(ch.cloneNode(true));
        cursor += subLen;
      }
    }

    return outParas.filter((p) => getParaText(p).trim().length > 0 || p.getElementsByTagNameNS(W_NS, 'drawing').length > 0);
  }

  function tryExtractOptionsFromTable(tblNode, isTf) {
    const tcs = [...tblNode.getElementsByTagNameNS(W_NS, 'tc')];
    if (tcs.length < 2 || tcs.length > 6) return null;
    const reStart = isTf ? /^\s*[*#]{0,2}[a-dA-D]\s*\)/ : /^\s*[*#]{0,2}[A-D]\s*\./;
    const extracted = [];
    for (const tc of tcs) {
      const ps = [...tc.childNodes].filter((n) => n.nodeType === 1 && getElLocalName(n) === 'p');
      const txt = ps.map(getParaText).join(' ').trim();
      if (!txt) continue;
      if (!reStart.test(txt)) return null;
      extracted.push(ps);
    }
    return extracted.length >= 2 ? extracted : null;
  }

  function cleanKeyStyleOnRun(rNode, doc, forceBold = false) {
    let rPr = rNode.getElementsByTagNameNS(W_NS, 'rPr')[0];
    if (!rPr) {
      rPr = doc.createElementNS(W_NS, 'w:rPr');
      rNode.insertBefore(rPr, rNode.firstChild);
    }
    [...rPr.getElementsByTagNameNS(W_NS, 'u')].forEach((n) => n.parentNode.removeChild(n));
    [...rPr.getElementsByTagNameNS(W_NS, 'highlight')].forEach((n) => n.parentNode.removeChild(n));
    [...rPr.getElementsByTagNameNS(W_NS, 'color')].forEach((n) => {
      if (isRedHex(n.getAttribute('w:val') || n.getAttribute('val'))) n.parentNode.removeChild(n);
    });
    if (forceBold && !rPr.getElementsByTagNameNS(W_NS, 'b')[0]) {
      rPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
    }
  }

  function rewriteLeadingLabel(pNode, doc, regexPrefix, newLabelText) {
    const raw = getParaText(pNode);
    const m = raw.match(regexPrefix);
    if (!m) return;
    let toRemove = m[0].length, inserted = false;

    for (const r of [...pNode.getElementsByTagNameNS(W_NS, 'r')]) {
      if (toRemove <= 0) break;
      const rPr = r.getElementsByTagNameNS(W_NS, 'rPr')[0];
      for (const t of [...r.getElementsByTagNameNS(W_NS, 't')]) {
        if (toRemove <= 0) break;
        const txt = t.textContent || '';
        if (!txt) continue;
        if (txt.length <= toRemove) {
          toRemove -= txt.length;
          if (!inserted) {
            t.textContent = newLabelText;
            t.setAttribute('xml:space', 'preserve');
            cleanKeyStyleOnRun(r, doc, true);
            inserted = true;
          } else t.textContent = '';
        } else {
          const rest = txt.slice(toRemove);
          toRemove = 0;
          if (!inserted) {
            const lblRun = doc.createElementNS(W_NS, 'w:r');
            lblRun.appendChild(rPr ? rPr.cloneNode(true) : doc.createElementNS(W_NS, 'w:rPr'));
            cleanKeyStyleOnRun(lblRun, doc, true);
            const lblT = doc.createElementNS(W_NS, 'w:t');
            lblT.setAttribute('xml:space', 'preserve');
            lblT.textContent = newLabelText;
            lblRun.appendChild(lblT);
            r.parentNode.insertBefore(lblRun, r);
            t.textContent = rest;
            t.setAttribute('xml:space', 'preserve');
            inserted = true;
          } else {
            t.textContent = rest;
            t.setAttribute('xml:space', 'preserve');
          }
        }
      }
    }
  }

  function stripOptionMarks(nodes, doc) {
    nodes.forEach((p) => {
      if (getElLocalName(p) !== 'p') return;
      const runs = p.getElementsByTagNameNS(W_NS, 'r');
      let seen = 0;
      for (let i = 0; i < runs.length && seen < 6; i++) {
        const txt = getParaText(runs[i]);
        if (txt) { cleanKeyStyleOnRun(runs[i], doc, false); seen += txt.length; }
      }
    });
  }

  // ===================================================================
  // 1. BỘ PHÂN TÍCH FILE WORD (.DOCX) THÀNH 4 PHẦN CV 7991 CHUẨN XML
  // ===================================================================
  async function parseDocxForShuffler(file) {
    if (typeof window.JSZip === 'undefined') throw new Error('Thư viện JSZip đang tải, thầy thử lại sau 2 giây.');
    const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
    const docEntry = zip.file('word/document.xml');
    if (!docEntry) throw new Error('File không đúng định dạng Word (.docx).');

    const xmlStr = await docEntry.async('string');
    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
    if (!body) throw new Error('Không đọc được nội dung word/document.xml.');

    const sections = {
      1: { num: 1, title: 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.', questions: [] },
      2: { num: 2, title: 'PHẦN II. Câu trắc nghiệm đúng sai.', questions: [] },
      3: { num: 3, title: 'PHẦN III. Câu trắc nghiệm trả lời ngắn.', questions: [] },
      4: { num: 4, title: 'PHẦN IV. Tự luận.', questions: [] }
    };
    const essayNodes = [], trailingAnswerLines = [];
    let curSec = 1, curQ = null, curOpt = null, inAnswerSection = false, inSolution = false;

    const finalizeQ = () => {
      if (!curQ) return;
      sections[curQ.section].questions.push(curQ);
      curQ = null; curOpt = null; inSolution = false;
    };

    const reSec = /^\s*PH[ẦA]N\s+(I{1,3}|IV|[1-4])\b/i;
    const reEndMark = /^\s*[-—–_*\s]*H[ẾE]T[-—–_*\s]*$/i;
    const reAnsHeading = /^\s*(B[ẢA]NG\s+)?[ĐD][ÁA]P\s+[ÁA]N\b|^\s*H[ƯỚU][ỚO]NG\s+D[ẪA]N\s+CH[ẤA]M\b/i;
    const reQStart = /^\s*([#])?\s*(?:C[âa]u|B[àa]i)\s*(\d+)\s*[:.)]\s*/i;
    const reSolStart = /^\s*(?:L[ờo]i\s+gi[ảa]i|H[ướu][ớo]ng\s+d[ẫa]n\s+gi[ảa]i|HDG)\s*[:.]/i;
    const reShortKey = /^\s*(?:[ĐD][áa]p\s*[áa]n|[ĐD]A|KQ|K[ếe]t\s*qu[ảa])\s*[:=]\s*(.+)$/i;
    const reOptP1 = /^\s*([*#]{0,2})([A-D])\s*\./;
    const reOptP2 = /^\s*([*#]{0,2})([a-dA-D])\s*\)/;

    const bodyChildren = [...body.childNodes].filter((n) => n.nodeType === 1 && getElLocalName(n) !== 'sectPr');

    for (const node of bodyChildren) {
      const ln = getElLocalName(node);
      const text = getParaText(node).trim();

      if (ln === 'p' && reEndMark.test(text)) { finalizeQ(); inAnswerSection = true; continue; }
      if (ln === 'p' && reAnsHeading.test(text)) { finalizeQ(); inAnswerSection = true; trailingAnswerLines.push(text); continue; }
      if (inAnswerSection) { if (text) trailingAnswerLines.push(text); continue; }

      if (ln === 'p') {
        const sm = text.match(reSec);
        if (sm) {
          finalizeQ();
          const rom = sm[1].toUpperCase();
          curSec = rom === 'I' || rom === '1' ? 1 : rom === 'II' || rom === '2' ? 2 : rom === 'III' || rom === '3' ? 3 : 4;
          sections[curSec].title = text;
          continue;
        }
      }

      if (curSec === 4) { essayNodes.push(node.cloneNode(true)); continue; }

      if (ln === 'p' && reQStart.test(text)) {
        finalizeQ();
        const qm = text.match(reQStart);
        curQ = {
          section: curSec,
          origNum: parseInt(qm[2], 10) || (sections[curSec].questions.length + 1),
          pinned: !!qm[1],
          stemNodes: [node.cloneNode(true)],
          options: [],
          shortKey: '',
          solutionNodes: []
        };
        continue;
      }

      if (!curQ) continue;
      if (ln === 'p' && curSec === 3 && reShortKey.test(text)) {
        const km = text.match(reShortKey);
        if (km) curQ.shortKey = km[1].trim();
        continue;
      }
      if (ln === 'p' && reSolStart.test(text)) { inSolution = true; curQ.solutionNodes.push(node.cloneNode(true)); continue; }
      if (inSolution) { curQ.solutionNodes.push(node.cloneNode(true)); continue; }

      if (ln === 'tbl' && (curSec === 1 || curSec === 2)) {
        const tblOpts = tryExtractOptionsFromTable(node, curSec === 2);
        if (tblOpts) {
          for (const optParas of tblOpts) {
            const om = getParaText(optParas[0]).match(curSec === 2 ? reOptP2 : reOptP1);
            if (!om) continue;
            const marks = om[1] || '';
            curQ.options.push({
              origId: curSec === 2 ? om[2].toLowerCase() : om[2].toUpperCase(),
              isCorrect: marks.includes('*') || hasKeyMarkOnPrefix(optParas[0], om[0].length),
              lockPos: marks.includes('#'),
              nodes: optParas.map((p) => p.cloneNode(true))
            });
          }
          curOpt = curQ.options[curQ.options.length - 1] || null;
          continue;
        }
      }

      if (ln === 'p' && (curSec === 1 || curSec === 2)) {
        const subParas = splitInlineOptionsParagraph(node, doc, curSec === 2);
        let handledAsOpt = false;
        for (const sp of subParas) {
          const om = getParaText(sp).match(curSec === 2 ? reOptP2 : reOptP1);
          if (om) {
            handledAsOpt = true;
            const marks = om[1] || '';
            curOpt = {
              origId: curSec === 2 ? om[2].toLowerCase() : om[2].toUpperCase(),
              isCorrect: marks.includes('*') || hasKeyMarkOnPrefix(sp, om[0].length),
              lockPos: marks.includes('#'),
              nodes: [sp.cloneNode(true)]
            };
            curQ.options.push(curOpt);
          } else if (curOpt) curOpt.nodes.push(sp.cloneNode(true));
          else curQ.stemNodes.push(sp.cloneNode(true));
        }
        if (handledAsOpt) continue;
      }

      if (curOpt) curOpt.nodes.push(node.cloneNode(true));
      else curQ.stemNodes.push(node.cloneNode(true));
    }

    finalizeQ();
    if (trailingAnswerLines.length) applyTrailingAnswerBlock(sections, trailingAnswerLines.join('\n'));

    SHUF.rawZip = zip;
    SHUF.fileName = file.name;
    SHUF.docXmlDoc = doc;
    SHUF.parsed = { sections, essayNodes };
    SHUF.generated = null;
    return SHUF.parsed;
  }

  function applyTrailingAnswerBlock(sections, text) {
    let sec = 1;
    for (const rawLine of String(text || '').split('\n')) {
      const line = rawLine.trim();
      if (!line) continue;
      if (/PH[ẦA]N\s*(I|1)\b/i.test(line) && !/PH[ẦA]N\s*(II|III|IV)/i.test(line)) { sec = 1; continue; }
      if (/PH[ẦA]N\s*(II|2)\b/i.test(line) && !/PH[ẦA]N\s*III/i.test(line)) { sec = 2; continue; }
      if (/PH[ẦA]N\s*(III|3)\b/i.test(line)) { sec = 3; continue; }

      if (sec === 1) {
        [...line.toUpperCase().matchAll(/(\d+)\s*[:.\-]\s*([A-D])\b/g)].forEach((m) => {
          const q = sections[1].questions[parseInt(m[1], 10) - 1];
          if (q && !q.options.some((o) => o.isCorrect)) q.options.forEach((o) => { o.isCorrect = (o.origId === m[2]); });
        });
      } else if (sec === 2) {
        [...line.toUpperCase().matchAll(/(\d+)\s*[:.\-]\s*([ĐSDTF]{4})/g)].forEach((m) => {
          const q = sections[2].questions[parseInt(m[1], 10) - 1];
          if (q && !q.options.some((o) => o.isCorrect)) {
            ['a', 'b', 'c', 'd'].forEach((id, idx) => {
              const opt = q.options.find((o) => o.origId === id);
              if (opt) opt.isCorrect = ['Đ', 'D', 'T'].includes(m[2][idx]);
            });
          }
        });
      } else if (sec === 3) {
        [...line.matchAll(/(\d+)\s*[:=]\s*([-0-9,.]+)/g)].forEach((m) => {
          const q = sections[3].questions[parseInt(m[1], 10) - 1];
          if (q && !q.shortKey) q.shortKey = m[2].trim();
        });
      }
    }
  }

  // ===================================================================
  // 2. THUẬT TOÁN ĐẢO CÂU HỎI & ĐẢO PHƯƠNG ÁN (TÔN TRỌNG # + CÂN BẰNG)
  // ===================================================================
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleWithPins(arr, pinCheckFn, rng) {
    const out = new Array(arr.length), freeIdx = [], freeItems = [];
    arr.forEach((item, i) => {
      if (pinCheckFn(item, i)) out[i] = item;
      else { freeIdx.push(i); freeItems.push(item); }
    });
    for (let i = freeItems.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [freeItems[i], freeItems[j]] = [freeItems[j], freeItems[i]];
    }
    freeIdx.forEach((pos, k) => { out[pos] = freeItems[k]; });
    return out;
  }

  function isComboOptionText(opt) {
    const txt = NP.removeAccents(opt.nodes.map(getParaText).join(' '));
    return /(ca\s*(a|b|c|2|3|hai|ba|bon)|tat\s*ca\s*(cac\s*)?(phuong\s*an|dap\s*an|cau)\s*(tren|deu))/i.test(txt);
  }

  function shuffleOptionsBalanced(options, isTf, rng, cfg, keyCounts, prevKey) {
    if (!cfg.shuffleOptions || options.length < 2) return [...options];
    const isLocked = (o) => o.lockPos || (!isTf && cfg.autoPinComboOption && isComboOptionText(o));
    const res = shuffleWithPins(options, isLocked, rng);

    if (!isTf && cfg.balanceMcqKeys && res.length === 4) {
      const corrIdx = res.findIndex((o) => o.isCorrect);
      if (corrIdx >= 0 && !isLocked(res[corrIdx])) {
        const letters = ['A', 'B', 'C', 'D'];
        const freeSlots = [0, 1, 2, 3].filter((i) => !isLocked(res[i]));
        if (freeSlots.length >= 2) {
          freeSlots.sort((a, b) => (keyCounts[a] + (letters[a] === prevKey ? 2 : 0)) - (keyCounts[b] + (letters[b] === prevKey ? 2 : 0)));
          const bestSlot = freeSlots[0];
          if (bestSlot !== corrIdx) [res[bestSlot], res[corrIdx]] = [res[corrIdx], res[bestSlot]];
        }
      }
    }
    return res;
  }

  // ===================================================================
  // 3. SINH HEADER CHUẨN BỘ GD&ĐT & ĐÓNG GÓI TỪNG MÃ ĐỀ WORD (.DOCX)
  // ===================================================================
  function createXmlEl(doc, xmlFragment) {
    const wrapped = `<root xmlns:w="${W_NS}" xmlns:r="${R_NS}">${xmlFragment}</root>`;
    const parsed = new DOMParser().parseFromString(wrapped, 'application/xml');
    return doc.importNode(parsed.documentElement.firstChild, true);
  }

  function buildExamHeaderNode(doc, cfg, code) {
    const u = NP.state?.session?.user || {};
    const dept = (cfg.deptName || u.department_name || NP.CONFIG.DEPARTMENT_NAME || 'SỞ GD&ĐT TP. ĐỒNG NAI').toUpperCase();
    const school = (cfg.schoolName || u.school_name || NP.CONFIG.SCHOOL_NAME || 'TRƯỜNG THPT CHU VĂN AN A').toUpperCase();
    const title = (cfg.examTitle || 'KIỂM TRA ĐỊNH KÌ').toUpperCase();
    const sub = cfg.subject || 'Vật lí';

    const tblXml = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="10036" w:type="dxa"/>
          <w:tblLayout w:type="fixed"/>
          <w:tblBorders>
            <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
            <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
            <w:bottom w:val="single" w:sz="8" w:space="0" w:color="000000"/>
            <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
            <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
            <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          </w:tblBorders>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="4100"/><w:gridCol w:w="5936"/></w:tblGrid>
        <w:tr>
          <w:tc><w:tcPr><w:tcW w:w="4100" w:type="dxa"/></w:tcPr>
            <w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="20"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="22"/></w:rPr><w:t>${escXml(dept)}</w:t></w:r></w:p>
            <w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="20"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:u w:val="single"/><w:sz w:val="22"/></w:rPr><w:t>${escXml(school)}</w:t></w:r></w:p>
            <w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="40"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:sz w:val="20"/></w:rPr><w:t>(Đề thi chính thức)</w:t></w:r></w:p>
          </w:tc>
          <w:tc><w:tcPr><w:tcW w:w="5936" w:type="dxa"/></w:tcPr>
            <w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="20"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="23"/></w:rPr><w:t>${escXml(title)}</w:t></w:r></w:p>
            <w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="20"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="22"/></w:rPr><w:t>NĂM HỌC ${escXml(cfg.schoolYear)} — MÔN: ${escXml(sub.toUpperCase())} ${cfg.grade}</w:t></w:r></w:p>
            <w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="40"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:i/><w:sz w:val="21"/></w:rPr><w:t>Thời gian làm bài: ${cfg.duration} phút, không kể thời gian phát đề</w:t></w:r></w:p>
          </w:tc>
        </w:tr>
      </w:tbl>`;

    const infoXml = `
      <w:p><w:pPr><w:spacing w:before="80" w:after="100"/></w:pPr>
        <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">Họ, tên thí sinh: ....................................................   Số báo danh: .......................   </w:t></w:r>
        <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="23"/></w:rPr><w:t>Mã đề: ${escXml(code)}</w:t></w:r>
      </w:p>`;

    return [createXmlEl(doc, tblXml), createXmlEl(doc, infoXml)];
  }

  function buildSectionHeadingNode(doc, text) {
    return createXmlEl(doc, `<w:p><w:pPr><w:spacing w:before="140" w:after="70"/><w:keepNext/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="24"/></w:rPr><w:t>${escXml(text)}</w:t></w:r></w:p>`);
  }

  function buildOptionsGridTable(doc, optionNodesList, colsCount) {
    const totalW = 10036, colW = Math.floor(totalW / colsCount);
    const tbl = doc.createElementNS(W_NS, 'w:tbl');
    tbl.appendChild(createXmlEl(doc, `<w:tblPr><w:tblW w:w="${totalW}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/></w:tblBorders><w:tblCellMar><w:top w:w="20" w:type="dxa"/><w:bottom w:w="20" w:type="dxa"/><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr>`));

    const grid = doc.createElementNS(W_NS, 'w:tblGrid');
    for (let c = 0; c < colsCount; c++) {
      const gc = doc.createElementNS(W_NS, 'w:gridCol');
      gc.setAttribute('w:w', String(colW));
      grid.appendChild(gc);
    }
    tbl.appendChild(grid);

    for (let i = 0; i < optionNodesList.length; i += colsCount) {
      const tr = doc.createElementNS(W_NS, 'w:tr');
      for (let c = 0; c < colsCount; c++) {
        const tc = doc.createElementNS(W_NS, 'w:tc');
        tc.appendChild(createXmlEl(doc, `<w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/></w:tcPr>`));
        const optNodes = optionNodesList[i + c];
        if (optNodes && optNodes.length) optNodes.forEach((n) => tc.appendChild(n));
        else tc.appendChild(doc.createElementNS(W_NS, 'w:p'));
        tr.appendChild(tc);
      }
      tbl.appendChild(tr);
    }
    return tbl;
  }

  function decideMcqCols(optNodesList, prefMode) {
    if (prefMode === '1col') return 1;
    if (prefMode === '2col') return 2;
    if (prefMode === '4col') return 4;
    let maxLen = 0, hasImg = false;
    optNodesList.forEach((nodes) => {
      if (nodes.length > 1) maxLen = 999;
      nodes.forEach((n) => {
        if (n.getElementsByTagNameNS(W_NS, 'drawing').length > 0 || n.getElementsByTagNameNS(W_NS, 'pict').length > 0) hasImg = true;
        maxLen = Math.max(maxLen, getParaText(n).trim().length);
      });
    });
    if (hasImg || maxLen > 52) return 1;
    if (maxLen > 20) return 2;
    return 4;
  }

  async function buildShuffledVariant(code, seedIdx) {
    const cfg = SHUF.cfg;
    const rng = mulberry32(Date.now() + seedIdx * 7919 + parseInt(String(code).replace(/\D/g, '') || '1', 10) * 131);

    const newZip = new window.JSZip();
    const copyTasks = [];
    SHUF.rawZip.forEach((relPath, entry) => {
      if (relPath === 'word/document.xml' || entry.dir) return;
      copyTasks.push(entry.async('uint8array').then((bytes) => newZip.file(relPath, bytes)));
    });
    await Promise.all(copyTasks);

    const doc = SHUF.docXmlDoc.cloneNode(true);
    const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
    const sectPr = body.getElementsByTagNameNS(W_NS, 'sectPr')[0];
    const sectPrClone = sectPr ? sectPr.cloneNode(true) : null;
    while (body.firstChild) body.removeChild(body.firstChild);

    buildExamHeaderNode(doc, cfg, code).forEach((n) => body.appendChild(n));

    const keys = { p1: {}, p2: {}, p3: {} };
    let globalQNum = 0;
    const reQPrefix = /^\s*[#]?\s*(?:C[âa]u|B[àa]i)\s*\d+\s*[:.)]\s*/i;
    const reOpt1Prefix = /^\s*[*#]{0,2}[A-D]\s*\.\s*/;
    const reOpt2Prefix = /^\s*[*#]{0,2}[a-dA-D]\s*\)\s*/;

    for (const secNum of [1, 2, 3]) {
      const secObj = SHUF.parsed.sections[secNum];
      if (!secObj.questions.length) continue;

      body.appendChild(buildSectionHeadingNode(doc, secObj.title));
      const qList = cfg.shuffleQuestions ? shuffleWithPins(secObj.questions, (q) => q.pinned, rng) : [...secObj.questions];
      const keyCounts = [0, 0, 0, 0];
      let prevKey = '';

      qList.forEach((q, qi) => {
        globalQNum++;
        const qNumShow = cfg.resetNumPerSection ? (qi + 1) : globalQNum;
        const stemClones = q.stemNodes.map((n) => doc.importNode(n, true));
        if (stemClones.length && getElLocalName(stemClones[0]) === 'p') {
          rewriteLeadingLabel(stemClones[0], doc, reQPrefix, `Câu ${qNumShow}. `);
        }
        stemClones.forEach((n) => body.appendChild(n));

        if (secNum === 1 && q.options.length) {
          const shufOpts = shuffleOptionsBalanced(q.options, false, rng, cfg, keyCounts, prevKey);
          const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
          const optNodeGroups = shufOpts.map((o, oi) => {
            const newLet = letters[oi] || o.origId;
            if (o.isCorrect) {
              keys.p1[String(qi + 1)] = newLet;
              if (oi < 4) keyCounts[oi]++;
              prevKey = newLet;
            }
            const clones = o.nodes.map((n) => doc.importNode(n, true));
            stripOptionMarks(clones, doc);
            if (clones.length && getElLocalName(clones[0]) === 'p') {
              rewriteLeadingLabel(clones[0], doc, reOpt1Prefix, `${newLet}. `);
            }
            return clones;
          });

          const cols = decideMcqCols(optNodeGroups, cfg.layoutMcq);
          if (cols > 1 && optNodeGroups.length === 4) body.appendChild(buildOptionsGridTable(doc, optNodeGroups, cols));
          else optNodeGroups.forEach((grp) => grp.forEach((n) => body.appendChild(n)));
        } else if (secNum === 2 && q.options.length) {
          const shufOpts = shuffleOptionsBalanced(q.options, true, rng, cfg, null, '');
          const subs = ['a', 'b', 'c', 'd', 'e', 'f'];
          keys.p2[String(qi + 1)] = {};
          shufOpts.forEach((o, oi) => {
            const newSub = subs[oi] || o.origId;
            keys.p2[String(qi + 1)][newSub] = !!o.isCorrect;
            const clones = o.nodes.map((n) => doc.importNode(n, true));
            stripOptionMarks(clones, doc);
            if (clones.length && getElLocalName(clones[0]) === 'p') {
              rewriteLeadingLabel(clones[0], doc, reOpt2Prefix, `${newSub}) `);
            }
            clones.forEach((n) => body.appendChild(n));
          });
        } else if (secNum === 3) {
          keys.p3[String(qi + 1)] = q.shortKey || '';
        }
      });
    }

    if (SHUF.parsed.essayNodes.length) {
      body.appendChild(buildSectionHeadingNode(doc, SHUF.parsed.sections[4].title));
      SHUF.parsed.essayNodes.forEach((n) => body.appendChild(doc.importNode(n, true)));
    }

    body.appendChild(createXmlEl(doc, `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="180" w:after="60"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="22"/></w:rPr><w:t>---------- HẾT ----------</w:t></w:r></w:p>`));
    if (sectPrClone) body.appendChild(sectPrClone);

    newZip.file('word/document.xml', new XMLSerializer().serializeToString(doc));
    const blob = await newZip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    return { code, blob, keys, filename: `De_${safeFile(cfg.subject)}_${code}.docx` };
  }

  async function buildMasterAnswerKeyDocx(variants) {
    const cfg = SHUF.cfg;
    const p1Cnt = SHUF.parsed.sections[1].questions.length;
    const p2Cnt = SHUF.parsed.sections[2].questions.length;
    const p3Cnt = SHUF.parsed.sections[3].questions.length;

    const mkRun = (txt, bold = false, sz = 22) => `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="${sz}"/>${bold ? '<w:b/>' : ''}</w:rPr><w:t xml:space="preserve">${escXml(txt)}</w:t></w:r>`;
    const mkP = (runs, align = 'left') => `<w:p><w:pPr><w:jc w:val="${align}"/><w:spacing w:before="30" w:after="30"/></w:pPr>${runs}</w:p>`;
    const mkTbl = (headers, rows) => {
      const colW = Math.floor(10036 / headers.length);
      const bdr = `<w:tblBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="334155"/><w:left w:val="single" w:sz="6" w:space="0" w:color="334155"/><w:bottom w:val="single" w:sz="6" w:space="0" w:color="334155"/><w:right w:val="single" w:sz="6" w:space="0" w:color="334155"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/></w:tblBorders>`;
      const hRow = `<w:tr>${headers.map((h) => `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="EEF2F6"/></w:tcPr>${mkP(mkRun(h, true, 20), 'center')}</w:tc>`).join('')}</w:tr>`;
      const bRows = rows.map((r) => `<w:tr>${r.map((c, ci) => `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/></w:tcPr>${mkP(mkRun(c, ci > 0, 20), 'center')}</w:tc>`).join('')}</w:tr>`).join('');
      return `<w:tbl><w:tblPr><w:tblW w:w="10036" w:type="dxa"/><w:tblLayout w:type="fixed"/>${bdr}</w:tblPr><w:tblGrid>${headers.map(() => `<w:gridCol w:w="${colW}"/>`).join('')}</w:tblGrid>${hRow}${bRows}</w:tbl>`;
    };

    const parts = [
      mkP(mkRun(`BẢNG ĐÁP ÁN TỔNG HỢP (${variants.length} MÃ ĐỀ) — ${cfg.examTitle.toUpperCase()}`, true, 26), 'center'),
      mkP(mkRun(`Môn: ${cfg.subject} ${cfg.grade} • Năm học: ${cfg.schoolYear} • Thang Đ/S Phần II: ${cfg.p2Scale.join(' / ')}`, false, 21), 'center')
    ];
    const codes = variants.map((v) => v.code);

    if (p1Cnt > 0) {
      parts.push(mkP(mkRun(`PHẦN I. Trắc nghiệm nhiều phương án lựa chọn (${p1Cnt} câu)`, true, 23)));
      const rows = Array.from({ length: p1Cnt }, (_, i) => [`Câu ${i + 1}`, ...variants.map((v) => v.keys.p1[String(i + 1)] || '—')]);
      parts.push(mkTbl(['Câu', ...codes.map((c) => `Mã ${c}`)], rows));
    }
    if (p2Cnt > 0) {
      parts.push(mkP(mkRun(`PHẦN II. Trắc nghiệm Đúng / Sai (${p2Cnt} câu)`, true, 23)));
      const rows = Array.from({ length: p2Cnt }, (_, i) => [
        `Câu ${i + 1}`,
        ...variants.map((v) => {
          const o = v.keys.p2[String(i + 1)] || {};
          return ['a', 'b', 'c', 'd'].map((s) => `${o[s] ? 'Đ' : 'S'}`).join(' - ');
        })
      ]);
      parts.push(mkTbl(['Câu', ...codes.map((c) => `Mã ${c}`)], rows));
    }
    if (p3Cnt > 0) {
      parts.push(mkP(mkRun(`PHẦN III. Trắc nghiệm Trả lời ngắn (${p3Cnt} câu)`, true, 23)));
      const rows = Array.from({ length: p3Cnt }, (_, i) => [`Câu ${i + 1}`, ...variants.map((v) => v.keys.p3[String(i + 1)] || '—')]);
      parts.push(mkTbl(['Câu', ...codes.map((c) => `Mã ${c}`)], rows));
    }

    const zip = new window.JSZip();
    zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${CT_NS}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
    zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${REL_NS}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
    zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${REL_NS}"/>`);
    zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W_NS}"><w:body>${parts.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="1020"/></w:sectPr></w:body></w:document>`);

    return await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  function downloadBlob(blob, filename) {
    if (NP.CV1239?.shareOrDownloadFile) return NP.CV1239.shareOrDownloadFile(blob, filename, filename);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2500);
  }

  // ===================================================================
  // 4. GIAO DIỆN ĐẢO ĐỀ TRỰC TUYẾN v4.0 (GỌN MOBILE & ĐỒNG BỘ 1 CHẠM OMR)
  // ===================================================================
  function render(container) {
    SHUF.container = container;
    const u = NP.state?.session?.user || {};
    if (!SHUF.cfg.deptName) SHUF.cfg.deptName = u.department_name || NP.CONFIG.DEPARTMENT_NAME;
    if (!SHUF.cfg.schoolName) SHUF.cfg.schoolName = u.school_name || NP.CONFIG.SCHOOL_NAME;
    if (!SHUF.parsed && !SHUF._v68Inited) {
      SHUF._v68Inited = true;
      const pSubj = NP.Ecosystem?.getMyPrimarySubject ? NP.Ecosystem.getMyPrimarySubject() : (u.subject_specialty || 'Vật lí');
      if (pSubj) SHUF.cfg.subject = pSubj;
      if (NP.Ecosystem?.getDefaultCodeRange) SHUF.cfg.codesText = NP.Ecosystem.getDefaultCodeRange(SHUF.cfg.subject, 4).text;
    }

    const p = SHUF.parsed;
    const c1 = p ? p.sections[1].questions.length : 0;
    const c2 = p ? p.sections[2].questions.length : 0;
    const c3 = p ? p.sections[3].questions.length : 0;
    const c4 = p ? p.essayNodes.length : 0;
    const missP1 = p ? p.sections[1].questions.filter((q) => !q.options.some((o) => o.isCorrect)).length : 0;
    const missP3 = p ? p.sections[3].questions.filter((q) => !q.shortKey).length : 0;
    const subjects = NP.PRESETS?.SUBJECTS || ['Vật lí', 'Toán học', 'Hóa học', 'Sinh học', 'Tiếng Anh'];

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Đảo Đề Word Giữ Nguyên Công Thức (CV 7991)</h1>
          <p class="page-sub">Tự tách 4 phương án cùng dòng, tôn trọng khóa <code>#</code>, cân bằng đáp án A–D &amp; đẩy 1 chạm sang Chấm phiếu Camera OMR.</p>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-soft btn-sm" id="btn-sh-print-cv">${NP.icon('printer', 'ico-sm')} In Phiếu CV 1239</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:12px;">
        <div class="card-header">
          <strong>1. Tải file Đề gốc Word (.docx)</strong>
          ${SHUF.fileName ? `<span class="badge badge-success">${NP.esc(SHUF.fileName)}</span>` : ''}
        </div>
        <div class="card-body">
          <label class="dropzone" id="sh-dropzone" for="sh-file-inp" style="display:block; padding:18px 14px;">
            <div style="color:var(--primary); margin-bottom:6px;">${NP.icon('upload', 'ico-lg')}</div>
            <div style="font-weight:800; font-size:14px;">Kéo thả hoặc bấm chọn file đề gốc (.docx)</div>
            <div style="font-size:12px; color:var(--text-sub); margin-top:3px;">Tự đọc gạch chân / chữ đỏ / dấu <code>*</code> / bảng đáp án cuối đề • Dùng <code>#</code> trước Câu hoặc Phương án để ghim vị trí</div>
            <input id="sh-file-inp" type="file" accept=".docx" style="display:none;" />
          </label>

          ${p ? `
            <div class="stats-grid" style="margin-top:12px; margin-bottom:0;">
              <div class="stat-card"><div class="stat-ico teal">${NP.icon('fileText')}</div><div><div class="stat-num">${c1}</div><div class="stat-label">Phần I (ABCD)${missP1 ? ` • Thiếu ${missP1} ĐA` : ''}</div></div></div>
              <div class="stat-card"><div class="stat-ico success">${NP.icon('check')}</div><div><div class="stat-num">${c2}</div><div class="stat-label">Phần II (Đúng/Sai)</div></div></div>
              <div class="stat-card"><div class="stat-ico warm">${NP.icon('edit')}</div><div><div class="stat-num">${c3}</div><div class="stat-label">Phần III (TL ngắn)${missP3 ? ` • Thiếu ${missP3} ĐA` : ''}</div></div></div>
              <div class="stat-card"><div class="stat-ico teal">${NP.icon('shield')}</div><div><div class="stat-num">${c4 ? 'Có' : '0'}</div><div class="stat-label">Phần IV (Tự luận)</div></div></div>
            </div>
            ${(missP1 > 0 || missP3 > 0) ? `<div class="info-banner warm" style="margin-top:10px; margin-bottom:0;">${NP.icon('alert', 'ico-sm')}<div>Còn <strong>${missP1}</strong> câu P.I và <strong>${missP3}</strong> câu P.III chưa có đáp án trong file Word. Thầy bấm <button type="button" class="btn btn-soft btn-sm" id="btn-sh-quick-keys" style="margin-left:4px;">Nhập nhanh đáp án đề gốc</button> trước khi đảo nhé!</div></div>` : ''}
          ` : ''}
        </div>
      </div>

      <div class="card" style="margin-bottom:12px;">
        <div class="card-header"><strong>2. Cấu hình Đảo đề &amp; Thang điểm đồng bộ OMR</strong></div>
        <div class="card-body">
          <div class="form-grid-2">
            <div class="form-group"><label class="form-label">Tiêu đề kỳ kiểm tra (In đầu đề)</label><input id="sh-title" class="form-control" value="${NP.esc(SHUF.cfg.examTitle)}" /></div>
            <div class="form-group"><label class="form-label">Danh sách Mã đề 4 số (cách bởi dấu phẩy)</label><input id="sh-codes" class="form-control code-mono" value="${NP.esc(SHUF.cfg.codesText)}" /></div>
          </div>
          <div class="form-grid-4">
            <div class="form-group"><label class="form-label">Môn thi</label>
              <select id="sh-sub" class="form-control">
                ${subjects.map((s) => `<option value="${NP.esc(s)}" ${s === SHUF.cfg.subject ? 'selected' : ''}>${NP.esc(s)}</option>`).join('')}
                ${!subjects.includes(SHUF.cfg.subject) ? `<option value="${NP.esc(SHUF.cfg.subject)}" selected>${NP.esc(SHUF.cfg.subject)}</option>` : ''}
              </select>
            </div>
            <div class="form-group"><label class="form-label">Khối</label>
              <select id="sh-grade" class="form-control"><option value="12" ${SHUF.cfg.grade == 12 ? 'selected' : ''}>Khối 12</option><option value="11" ${SHUF.cfg.grade == 11 ? 'selected' : ''}>Khối 11</option><option value="10" ${SHUF.cfg.grade == 10 ? 'selected' : ''}>Khối 10</option></select>
            </div>
            <div class="form-group"><label class="form-label">Thời gian (phút)</label><input id="sh-dur" class="form-control" type="number" min="5" value="${SHUF.cfg.duration}" /></div>
            <div class="form-group"><label class="form-label">Bố cục A–D (P.I)</label>
              <select id="sh-layout" class="form-control">
                <option value="auto" ${SHUF.cfg.layoutMcq === 'auto' ? 'selected' : ''}>Tự động (4/2/1 cột)</option>
                <option value="4col" ${SHUF.cfg.layoutMcq === '4col' ? 'selected' : ''}>4 phương án / dòng</option>
                <option value="2col" ${SHUF.cfg.layoutMcq === '2col' ? 'selected' : ''}>2 phương án / dòng</option>
                <option value="1col" ${SHUF.cfg.layoutMcq === '1col' ? 'selected' : ''}>1 phương án / dòng</option>
              </select>
            </div>
          </div>
          <div class="form-grid-4">
            <div class="form-group"><label class="form-label">Điểm/câu P.I</label><input id="sh-p1p" class="form-control" type="number" step="0.05" value="${SHUF.cfg.p1Pts}" /></div>
            <div class="form-group"><label class="form-label">Điểm/câu P.III</label><input id="sh-p3p" class="form-control" type="number" step="0.05" value="${SHUF.cfg.p3Pts}" /></div>
            <div class="form-group"><label class="form-label">Thang Đ/S P.II (1;2;3;4 ý)</label><input id="sh-p2sc" class="form-control code-mono" value="${SHUF.cfg.p2Scale.join(', ')}" /></div>
            <div class="form-group"><label class="form-label">Định danh OMR</label>
              <select id="sh-idmode" class="form-control">
                <option value="auto" ${SHUF.cfg.idMode === 'auto' ? 'selected' : ''}>Tự động (SBD &amp; vnEdu)</option>
                <option value="sbd" ${SHUF.cfg.idMode === 'sbd' ? 'selected' : ''}>SBD 8 số riêng (GK/CK)</option>
                <option value="vnedu" ${SHUF.cfg.idMode === 'vnedu' ? 'selected' : ''}>8 số cuối vnEdu</option>
              </select>
            </div>
          </div>
          <div class="form-grid-2" style="margin-bottom:12px;">
            <label class="switch-row"><span><strong>Trộn thứ tự câu hỏi</strong> (giữ nguyên câu có dấu <code>#</code>)</span><input type="checkbox" id="sh-sq" ${SHUF.cfg.shuffleQuestions ? 'checked' : ''} /></label>
            <label class="switch-row"><span><strong>Trộn phương án A–D &amp; a–d</strong> (tôn trọng khóa <code>#</code>)</span><input type="checkbox" id="sh-so" ${SHUF.cfg.shuffleOptions ? 'checked' : ''} /></label>
            <label class="switch-row"><span><strong>Tự ghim đáp án "Cả A, B..."</strong> ở vị trí cuối</span><input type="checkbox" id="sh-pin-combo" ${SHUF.cfg.autoPinComboOption ? 'checked' : ''} /></label>
            <label class="switch-row"><span><strong>Cân bằng đáp án A/B/C/D</strong> &amp; đánh lại Câu 1 mỗi phần</span><input type="checkbox" id="sh-bal" ${SHUF.cfg.balanceMcqKeys ? 'checked' : ''} /></label>
          </div>
          <button class="btn btn-primary" id="btn-run-shuffle" ${p ? '' : 'disabled'}>${NP.icon('shuffle', 'ico-sm')} Tiến hành Đảo đề &amp; Tạo bảng đáp án</button>
        </div>
      </div>

      ${SHUF.generated ? `
        <div class="card">
          <div class="card-header">
            <strong style="color:var(--success);">3. Đã đảo xong ${SHUF.generated.variants.length} mã đề chuẩn Word!</strong>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" id="btn-sh-dl-zip">${NP.icon('download', 'ico-sm')} Tải trọn gói (.ZIP)</button>
              <button class="btn btn-warm btn-sm" id="btn-sh-push-omr">${NP.icon('camera', 'ico-sm')} Đẩy sang Chấm phiếu OMR (1 chạm)</button>
              <button class="btn btn-soft btn-sm" id="btn-sh-print-codes">${NP.icon('printer', 'ico-sm')} In Phiếu theo mã đề</button>
            </div>
          </div>
          <div class="card-body">
            <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
              ${SHUF.generated.variants.map((v, i) => `<button type="button" class="btn btn-outline btn-sm" data-dl-var="${i}">${NP.icon('fileText', 'ico-sm')} Tải Mã ${NP.esc(v.code)}</button>`).join('')}
              <button type="button" class="btn btn-soft btn-sm" id="btn-sh-dl-key">${NP.icon('key', 'ico-sm')} Tải Word Đáp án tổng hợp</button>
            </div>
            <div style="font-size:12.5px; color:var(--text-sub);">
              Phân bố đáp án Phần I (mã đầu <strong>${NP.esc(SHUF.generated.variants[0]?.code || '')}</strong>):
              ${['A', 'B', 'C', 'D'].map((l) => {
                const cnt = Object.values(SHUF.generated.variants[0]?.keys?.p1 || {}).filter((x) => x === l).length;
                return `<span class="badge badge-teal">${l}: ${cnt}</span>`;
              }).join(' ')}
            </div>
          </div>
        </div>
      ` : ''}
    `;

    document.getElementById('btn-sh-print-cv').onclick = () => NP.CV1239?.printSheetPdf({ examTitle: SHUF.cfg.examTitle, subject: SHUF.cfg.subject, idMode: SHUF.cfg.idMode, includeBack: true });

    const handleFile = async (file) => {
      if (!file || !/\.docx$/i.test(file.name)) return NP.toast('Vui lòng chọn file đề gốc Word (.docx).', 'warn');
      try {
        await parseDocxForShuffler(file);
        NP.toast(`Đã đọc xong đề gốc: ${SHUF.parsed.sections[1].questions.length} P.I • ${SHUF.parsed.sections[2].questions.length} P.II • ${SHUF.parsed.sections[3].questions.length} P.III`, 'success');
        render(container);
      } catch (err) { NP.toast(err.message, 'error'); }
    };

    const dz = document.getElementById('sh-dropzone');
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('drag-over'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('drag-over'); }));
    dz.addEventListener('drop', (e) => handleFile(e.dataTransfer?.files?.[0]));
    document.getElementById('sh-file-inp').onchange = (e) => handleFile(e.target.files[0]);

    const qkBtn = document.getElementById('btn-sh-quick-keys');
    if (qkBtn) qkBtn.onclick = openQuickOriginKeysModal;

    const collectCfg = () => {
      SHUF.cfg.examTitle = document.getElementById('sh-title').value.trim() || 'KIỂM TRA ĐỊNH KÌ';
      SHUF.cfg.codesText = document.getElementById('sh-codes').value.trim() || '0201, 0202, 0203, 0204';
      SHUF.cfg.subject = document.getElementById('sh-sub').value || 'Vật lí';
      SHUF.cfg.grade = Number(document.getElementById('sh-grade').value) || 12;
      SHUF.cfg.duration = Number(document.getElementById('sh-dur').value) || 45;
      SHUF.cfg.layoutMcq = document.getElementById('sh-layout').value;
      SHUF.cfg.p1Pts = Number(document.getElementById('sh-p1p').value) || 0.25;
      SHUF.cfg.p3Pts = Number(document.getElementById('sh-p3p').value) || 0.5;
      const scArr = document.getElementById('sh-p2sc').value.split(/[,;\s]+/).map(Number).filter((n) => !isNaN(n));
      if (scArr.length === 4) SHUF.cfg.p2Scale = scArr;
      SHUF.cfg.idMode = document.getElementById('sh-idmode').value;
      SHUF.cfg.shuffleQuestions = document.getElementById('sh-sq').checked;
      SHUF.cfg.shuffleOptions = document.getElementById('sh-so').checked;
      SHUF.cfg.autoPinComboOption = document.getElementById('sh-pin-combo').checked;
      SHUF.cfg.balanceMcqKeys = document.getElementById('sh-bal').checked;
    };

    document.getElementById('btn-run-shuffle').onclick = async () => {
      if (!SHUF.parsed) return;
      collectCfg();
      const codes = SHUF.cfg.codesText.split(/[\s,;|]+/).map((x) => x.replace(/\D/g, '').slice(0, 4)).filter(Boolean);
      if (!codes.length) return NP.toast('Vui lòng nhập ít nhất 1 mã đề 4 số (VD: 0201, 0202).', 'warn');

      const btn = document.getElementById('btn-run-shuffle');
      btn.disabled = true; btn.innerHTML = `<span class="spinner-sm"></span> Đang đảo ${codes.length} mã đề...`;
      try {
        const variants = [];
        for (let i = 0; i < codes.length; i++) variants.push(await buildShuffledVariant(codes[i], i + 1));
        const keyDocxBlob = await buildMasterAnswerKeyDocx(variants);
        const packZip = new window.JSZip();
        packZip.__v35ExamDone = true; packZip.__v35KeyDone = true;
        variants.forEach((v) => packZip.file(v.filename, v.blob));
        packZip.file(`DapAn_TongHop_${codes.length}MaDe.docx`, keyDocxBlob);
        const zipBlob = await packZip.generateAsync({ type: 'blob' });

        SHUF.generated = { variants, keyDocxBlob, zipBlob };
        NP.toast(`Đã đảo thành công ${variants.length} mã đề & tạo bảng đáp án chuẩn!`, 'success');
        render(container);
      } catch (err) {
        NP.toast('Lỗi đảo đề: ' + err.message, 'error');
        btn.disabled = false; btn.textContent = 'Tiến hành Đảo đề & Tạo bảng đáp án';
      }
    };

    if (SHUF.generated) {
      document.getElementById('btn-sh-dl-zip').onclick = () => downloadBlob(SHUF.generated.zipBlob, `BoDeDao_${safeFile(SHUF.cfg.examTitle)}_${SHUF.generated.variants.length}Ma.zip`);
      document.getElementById('btn-sh-dl-key').onclick = () => downloadBlob(SHUF.generated.keyDocxBlob, `DapAn_TongHop_${safeFile(SHUF.cfg.examTitle)}.docx`);
      container.querySelectorAll('[data-dl-var]').forEach((b) => {
        b.onclick = () => { const v = SHUF.generated.variants[Number(b.dataset.dlVar)]; if (v) downloadBlob(v.blob, v.filename); };
      });
      document.getElementById('btn-sh-print-codes').onclick = () => {
        NP.CV1239?.printSheetPdf({
          examTitle: SHUF.cfg.examTitle, subject: SHUF.cfg.subject, idMode: SHUF.cfg.idMode,
          codes: SHUF.generated.variants.map((v) => v.code), includeBack: true
        });
      };
      document.getElementById('btn-sh-push-omr').onclick = pushShuffledKeysToOmr;
    }
  }

  function openQuickOriginKeysModal() {
    NP.openModal({
      title: 'Nhập nhanh đáp án cho Đề gốc trước khi đảo', icon: 'key',
      bodyHtml: `
        <div class="form-group"><label class="form-label">Đáp án Phần I (VD: BDAC... hoặc 1B 2D)</label><input id="sqk-1" class="form-control code-mono" /></div>
        <div class="form-group"><label class="form-label">Đáp án Phần II (VD: 1:ĐSĐĐ 2:ĐĐĐS)</label><input id="sqk-2" class="form-control code-mono" /></div>
        <div class="form-group"><label class="form-label">Đáp án Phần III (cách bởi dấu |, VD: 43,3 | 120 | -2,5)</label><input id="sqk-3" class="form-control code-mono" /></div>`,
      footerHtml: `<button class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Hủy</button><button class="btn btn-primary btn-sm" id="sqk-apply">Áp dụng vào đề gốc</button>`
    });
    document.getElementById('sqk-apply').onclick = () => {
      const p1 = document.getElementById('sqk-1').value.trim();
      const p2 = document.getElementById('sqk-2').value.trim();
      const p3 = document.getElementById('sqk-3').value.trim();
      if (p1) {
        const pairs = [...p1.toUpperCase().matchAll(/(\d+)\s*[:.\-]?\s*([A-D])/g)];
        if (pairs.length) {
          pairs.forEach((m) => { const q = SHUF.parsed.sections[1].questions[parseInt(m[1], 10) - 1]; if (q) q.options.forEach((o) => { o.isCorrect = o.origId === m[2]; }); });
        } else {
          p1.toUpperCase().replace(/[^A-D]/g, '').split('').forEach((ch, idx) => { const q = SHUF.parsed.sections[1].questions[idx]; if (q) q.options.forEach((o) => { o.isCorrect = o.origId === ch; }); });
        }
      }
      if (p2) {
        p2.toUpperCase().split(/[\s,;|]+/).filter(Boolean).forEach((g, gi) => {
          const m = g.match(/^(?:(\d+)\s*[:.\-]?\s*)?([ĐSDTF]{4})$/); if (!m) return;
          const q = SHUF.parsed.sections[2].questions[(m[1] ? parseInt(m[1], 10) : (gi + 1)) - 1];
          if (q) ['a', 'b', 'c', 'd'].forEach((id, i) => { const o = q.options.find((x) => x.origId === id); if (o) o.isCorrect = ['Đ', 'D', 'T'].includes(m[2][i]); });
        });
      }
      if (p3) {
        p3.split('|').map((x) => x.trim()).filter(Boolean).forEach((v, idx) => {
          const m = v.match(/^(\d+)\s*[:=]\s*(.+)$/);
          const q = SHUF.parsed.sections[3].questions[(m ? parseInt(m[1], 10) : (idx + 1)) - 1];
          if (q) q.shortKey = (m ? m[2] : v).trim();
        });
      }
      NP.closeModal(); NP.toast('Đã nạp đáp án đề gốc!', 'success'); render(SHUF.container);
    };
  }

  async function pushShuffledKeysToOmr() {
    if (!SHUF.generated || !SHUF.parsed) return;
    const cfg = SHUF.cfg;
    const answerKeys = {};
    SHUF.generated.variants.forEach((v) => { answerKeys[v.code] = v.keys; });

    const p1c = SHUF.parsed.sections[1].questions.length;
    const p2c = SHUF.parsed.sections[2].questions.length;
    const p3c = SHUF.parsed.sections[3].questions.length;
    const p4Max = Math.max(0, Math.round((10 - (p1c * cfg.p1Pts + p2c * (cfg.p2Scale[3] || 1) + p3c * cfg.p3Pts)) * 100) / 100);

    try {
      await NP.rpc('rpc_omr_save_session', {
        p_token: NP.state.session.token,
        p_payload: {
          title: `${cfg.examTitle} — ${cfg.subject} ${cfg.grade}`,
          subject: cfg.subject,
          grade: cfg.grade,
          sheet_template: 'QM2025_CV1239',
          id_mode: cfg.idMode,
          target_class_ids: (NP.state.classes || []).map((c) => c.id),
          structure_config: {
            parts: ['I', 'II', 'III', 'IV'],
            p1_count: p1c, p1_pts: cfg.p1Pts,
            p2_count: p2c, p2_scale: cfg.p2Scale,
            p3_count: p3c, p3_pts: cfg.p3Pts,
            p4_max: p4Max, scan_sbd: true, id_mode: cfg.idMode
          },
          answer_keys: answerKeys
        }
      });
      NP.toast(`Đã đồng bộ ${SHUF.generated.variants.length} mã đề + thang điểm sang Chấm phiếu Camera OMR!`, 'success');
      NP.state.teacherTab = 'omr';
      NP.renderTeacherShell();
    } catch (err) { NP.toast(err.message, 'error'); }
  }

  NP.Modules.shuffler = { render };
})();
