// =====================================================================
// THẦY PHÚ VẬT LÝ — ĐỢT 3.1: docx-parser.js (V3)
// - Đọc .docx chuẩn CV 7991 (4 phần I, II, III, IV linh hoạt)
// - Tự bung bảng đáp án A-D & bảng 2 cột Câu hỏi + Hình vẽ
// - Chuyển công thức Word Equation (OMML) -> LaTeX sắc nét
// - Tự nhận đáp án + hướng dẫn giải chi tiết từ Bảng 3 cột cuối file
// - Sinh file Word mẫu (.docx thật) 3 phần x 2 câu + bảng đáp án & giải thích
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const GREEK_MAP = {
    'α': '\\alpha ', 'β': '\\beta ', 'γ': '\\gamma ', 'δ': '\\delta ', 'Δ': '\\Delta ',
    'ε': '\\varepsilon ', 'λ': '\\lambda ', 'μ': '\\mu ', 'π': '\\pi ', 'ρ': '\\rho ',
    'σ': '\\sigma ', 'τ': '\\tau ', 'φ': '\\varphi ', 'Φ': '\\Phi ', 'ω': '\\omega ',
    'Ω': '\\Omega ', 'θ': '\\theta ', 'η': '\\eta ', '→': '\\to ', '⇒': '\\Rightarrow ',
    '⇔': '\\Leftrightarrow ', '±': '\\pm ', '×': '\\times ', '·': '\\cdot ', '≤': '\\le ',
    '≥': '\\ge ', '≠': '\\ne ', '≈': '\\approx ', '∞': '\\infty ', '°': '^\\circ '
  };

  function sanitizeText(s) {
    return String(s || '')
      .replace(/[\uF000-\uF0FF]/g, '- ')
      .replace(/\u00A0/g, ' ')
      .replace(/\r\n/g, '\n');
  }

  function mapMathChars(str) {
    let out = '';
    for (const ch of str) out += GREEK_MAP[ch] !== undefined ? GREEK_MAP[ch] : ch;
    return out;
  }

  function ommlNodeToLatex(node) {
    if (!node) return '';
    if (node.nodeType === 3) return mapMathChars(node.nodeValue || '');
    const tag = (node.localName || '').toLowerCase();
    const kids = Array.from(node.childNodes || []);
    const byTag = (name) => kids.find((c) => (c.localName || '').toLowerCase() === name);
    const allTex = () => kids.map(ommlNodeToLatex).join('');

    switch (tag) {
      case 't': return mapMathChars(node.textContent || '');
      case 'f': return `\\frac{${ommlNodeToLatex(byTag('num'))}}{${ommlNodeToLatex(byTag('den'))}}`;
      case 'rad': {
        const deg = ommlNodeToLatex(byTag('deg')).trim();
        const e = ommlNodeToLatex(byTag('e'));
        return deg ? `\\sqrt[${deg}]{${e}}` : `\\sqrt{${e}}`;
      }
      case 'ssup': return `{${ommlNodeToLatex(byTag('e'))}}^{${ommlNodeToLatex(byTag('sup'))}}`;
      case 'ssub': return `{${ommlNodeToLatex(byTag('e'))}}_{${ommlNodeToLatex(byTag('sub'))}}`;
      case 'ssubsup': return `{${ommlNodeToLatex(byTag('e'))}}_{${ommlNodeToLatex(byTag('sub'))}}^{${ommlNodeToLatex(byTag('sup'))}}`;
      case 'spre': return `{}^{${ommlNodeToLatex(byTag('sup'))}}_{${ommlNodeToLatex(byTag('sub'))}}${ommlNodeToLatex(byTag('e'))}`;
      case 'acc': {
        const accPr = byTag('accpr');
        const chrEl = accPr ? Array.from(accPr.childNodes).find((c) => (c.localName || '').toLowerCase() === 'chr') : null;
        const chr = chrEl ? (chrEl.getAttribute('m:val') || chrEl.getAttribute('val') || '') : '';
        const e = ommlNodeToLatex(byTag('e'));
        if (chr === '\u0304' || chr === '¯') return `\\overline{${e}}`;
        if (chr === '\u0302' || chr === '^') return `\\widehat{${e}}`;
        return `\\vec{${e}}`;
      }
      case 'd': {
        const dPr = byTag('dpr');
        let beg = '(', end = ')';
        if (dPr) {
          Array.from(dPr.childNodes).forEach((c) => {
            const ln = (c.localName || '').toLowerCase();
            if (ln === 'begchr') beg = c.getAttribute('m:val') || c.getAttribute('val') || '(';
            if (ln === 'endchr') end = c.getAttribute('m:val') || c.getAttribute('val') || ')';
          });
        }
        const inner = kids.filter((c) => (c.localName || '').toLowerCase() === 'e').map(ommlNodeToLatex).join(', ');
        return `\\left${beg === '{' ? '\\{' : beg}${inner}\\right${end === '}' ? '\\}' : end}`;
      }
      case 'func': return `\\operatorname{${ommlNodeToLatex(byTag('fname')).trim()}}{${ommlNodeToLatex(byTag('e'))}}`;
      case 'rpr': case 'fpr': case 'radpr': case 'ssuppr': case 'ssubpr': case 'ssubsuppr': case 'accpr': case 'dpr': case 'ctrlpr':
        return '';
      default: return allTex();
    }
  }

  async function uploadImage(blob, ext) {
    const safeExt = (ext || 'png').replace(/[^a-z0-9]/gi, '').toLowerCase();
    const path = `exams/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
    try {
      const { error } = await NP.sb.storage.from(NP.CONFIG.STORAGE_BUCKET).upload(path, blob, {
        contentType: blob.type || `image/${safeExt === 'jpg' ? 'jpeg' : safeExt}`,
        upsert: false
      });
      if (!error) {
        const { data } = NP.sb.storage.from(NP.CONFIG.STORAGE_BUCKET).getPublicUrl(path);
        if (data?.publicUrl) return data.publicUrl;
      }
    } catch (e) {}
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
  }

  function isLayoutTable(rows) {
    const flat = rows.flat().map((c) => c.trim()).filter(Boolean);
    if (!flat.length) return true;
    const hasOpt = flat.some((c) => /^(\*?)(#?)([A-D]\.|[a-d]\))\s*/.test(c));
    const hasQ = flat.some((c) => /^Câu\s+\d+\s*[:.(]/i.test(c));
    const hasHdr = flat.some((c) => /SỞ\s+G|ĐỀ\s+KIỂM\s+TRA|TRƯỜNG\s+THPT/i.test(c));
    const hasImg = flat.some((c) => c.includes('<img'));
    return hasOpt || hasQ || hasHdr || hasImg;
  }

  async function parseDocxFile(file, onProgress) {
    if (typeof window.JSZip === 'undefined') {
      throw new Error('Thư viện đọc Word (JSZip) đang tải, thầy thử lại sau 2 giây.');
    }
    if (onProgress) onProgress('Đang giải nén file Word (.docx)...');
    const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
    const docEntry = zip.file('word/document.xml');
    if (!docEntry) throw new Error('Tệp không phải định dạng Word .docx hợp lệ.');

    const docXml = await docEntry.async('string');
    const relsMap = {};
    const relsEntry = zip.file('word/_rels/document.xml.rels');
    if (relsEntry) {
      const relDoc = new DOMParser().parseFromString(await relsEntry.async('string'), 'application/xml');
      relDoc.querySelectorAll('Relationship').forEach((r) => {
        relsMap[r.getAttribute('Id')] = r.getAttribute('Target');
      });
    }

    const webExts = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg']);
    const urlMap = {};
    let wmfCount = 0, imgDone = 0;

    for (const rid of Object.keys(relsMap)) {
      const target = String(relsMap[rid] || '');
      if (!target.includes('media/')) continue;
      const cleanT = target.replace(/^\/+/, '');
      const fullPath = cleanT.startsWith('word/') ? cleanT : `word/${cleanT}`;
      const ext = fullPath.split('.').pop().toLowerCase();
      if (ext === 'wmf' || ext === 'emf') { wmfCount++; continue; }
      if (!webExts.has(ext)) continue;
      const entry = zip.file(fullPath);
      if (!entry) continue;
      imgDone++;
      if (onProgress) onProgress(`Đang xử lý hình ảnh đề thi (${imgDone})...`);
      urlMap[rid] = await uploadImage(await entry.async('blob'), ext);
    }

    if (onProgress) onProgress('Đang bóc tách 4 phần CV 7991, công thức & bảng đáp án...');
    const xmlDoc = new DOMParser().parseFromString(docXml, 'application/xml');
    const body = xmlDoc.getElementsByTagNameNS('*', 'body')[0];
    if (!body) throw new Error('Không đọc được nội dung trong file Word.');

    function extractParagraph(pNode) {
      let out = '';
      for (const child of Array.from(pNode.childNodes || [])) {
        const ln = (child.localName || '').toLowerCase();
        if (ln === 'omath' || ln === 'omathpara') {
          const tex = ommlNodeToLatex(child).trim();
          if (tex) out += ` $${tex}$ `;
        } else if (ln === 'r') {
          const rPr = Array.from(child.childNodes).find((c) => (c.localName || '').toLowerCase() === 'rpr');
          let isU = false, isRed = false, isSup = false, isSub = false;
          if (rPr) {
            Array.from(rPr.childNodes).forEach((pr) => {
              const pln = (pr.localName || '').toLowerCase();
              if (pln === 'u') {
                const v = (pr.getAttribute('w:val') || pr.getAttribute('val') || 'single').toLowerCase();
                if (v !== 'none') isU = true;
              } else if (pln === 'color') {
                const cv = (pr.getAttribute('w:val') || pr.getAttribute('val') || '').toUpperCase();
                if (['FF0000', 'C00000', 'ED1C24', 'E53935'].includes(cv)) isRed = true;
              } else if (pln === 'vertalign') {
                const vv = (pr.getAttribute('w:val') || pr.getAttribute('val') || '').toLowerCase();
                if (vv === 'superscript') isSup = true;
                if (vv === 'subscript') isSub = true;
              }
            });
          }
          let runText = '', runImg = '';
          const walk = (n) => {
            for (const sub of Array.from(n.childNodes || [])) {
              const sln = (sub.localName || '').toLowerCase();
              if (sln === 't') runText += sub.textContent || '';
              else if (sln === 'tab') runText += '\t';
              else if (sln === 'br') runText += '\n';
              else if (sln === 'blip') {
                const emb = sub.getAttribute('r:embed') || sub.getAttribute('embed');
                if (emb && urlMap[emb]) runImg += `\n<img src="${urlMap[emb]}" alt="Hình đề thi" />\n`;
              } else if (sln === 'imagedata') {
                const rid = sub.getAttribute('r:id') || sub.getAttribute('id');
                if (rid && urlMap[rid]) runImg += `\n<img src="${urlMap[rid]}" alt="Hình đề thi" />\n`;
              } else if (sln === 'omath') {
                const tex = ommlNodeToLatex(sub).trim();
                if (tex) runText += ` $${tex}$ `;
              } else if (sub.childNodes && sub.childNodes.length) walk(sub);
            }
          };
          walk(child);

          if (runText) {
            let t = runText;
            if (isSup && t.trim() && t.trim().length <= 6) {
              t = (t.trim() === '0' || t.trim() === 'o') ? '^\\circ ' : `$^{${t.trim()}}$`;
            } else if (isSub && t.trim() && t.trim().length <= 6) {
              t = `$_{${t.trim()}}$`;
            }
            if ((isU || isRed) && /^\s*([A-D]\.|[a-d]\))/.test(t)) {
              t = t.replace(/^(\s*)([A-D]\.|[a-d]\))/, '$1*$2');
            }
            out += t;
          }
          if (runImg) out += runImg;
        } else if (ln === 'hyperlink') {
          out += extractParagraph(child);
        }
      }
      return sanitizeText(out).replace(/\^\circ\s*C\b/g, '$^\\circ\\text{C}$');
    }

    function extractTable(tblNode) {
      const rows = [];
      for (const tr of Array.from(tblNode.childNodes || [])) {
        if ((tr.localName || '').toLowerCase() !== 'tr') continue;
        const cells = [];
        for (const tc of Array.from(tr.childNodes || [])) {
          if ((tc.localName || '').toLowerCase() !== 'tc') continue;
          const ps = Array.from(tc.childNodes || [])
            .filter((x) => (x.localName || '').toLowerCase() === 'p')
            .map(extractParagraph).map((x) => x.trim()).filter(Boolean);
          cells.push(ps.join('\n'));
        }
        if (cells.length) rows.push(cells);
      }
      return rows;
    }

    const lines = [];
    let afterEnd = false;
    for (const child of Array.from(body.childNodes || [])) {
      const ln = (child.localName || '').toLowerCase();
      if (ln === 'p') {
        const text = extractParagraph(child).trim();
        if (text) {
          if (/^[-–—\s]*HẾT[-–—\s]*$/i.test(text) || /^BẢNG\s+ĐÁP\s+ÁN/i.test(text) || /^ĐÁP\s+ÁN\s+VÀ\s+HƯỚNG\s+DẪN/i.test(text)) {
            afterEnd = true;
            lines.push('---HẾT---');
            if (!/^[-–—\s]*HẾT[-–—\s]*$/i.test(text)) lines.push(text);
          } else {
            lines.push(text);
          }
        }
      } else if (ln === 'tbl') {
        const rows = extractTable(child);
        if (!rows.length) continue;
        if (afterEnd) {
          lines.push(rows.map((r) => r.map((c) => c.replace(/\n+/g, ' ')).join(' | ')).join('\n'));
        } else if (isLayoutTable(rows)) {
          rows.forEach((r) => r.forEach((cell) => { if (cell && cell.trim()) lines.push(cell.trim()); }));
        } else {
          lines.push(`<table>${rows.map((r) => `<tr>${r.map((c) => `<td>${NP.esc(c)}</td>`).join('')}</tr>`).join('')}</table>`);
        }
      }
    }

    return { rawText: lines.join('\n'), wmfCount, imageCount: imgDone };
  }

  function parseLevelTag(raw) {
    const t = String(raw || '').toUpperCase();
    if (t.includes('VDC')) return 'van_dung_cao';
    if (t.includes('VD')) return 'van_dung';
    if (t.includes('TH')) return 'thong_hieu';
    return 'nhan_biet';
  }

  function detectSectionHeading(line) {
    if (line.length > 240) return null;
    if (/^PHẦN\s+(IV|4)\b/i.test(line) || /^PHẦN\s+[A-Z0-9\s.:-]*TỰ\s+LUẬN/i.test(line) || /^IV\.\s*(\(|Câu|Phần|Tự luận)/i.test(line)) {
      return { num: 4, title: line };
    }
    if (/^PHẦN\s+(III|3)\b/i.test(line) || /^III\.\s*(\(|Câu|Phần|Trắc nghiệm)/i.test(line)) {
      return { num: 3, title: line };
    }
    if (/^PHẦN\s+(II|2)\b/i.test(line) || /^II\.\s*(\(|Câu|Phần|Trắc nghiệm)/i.test(line)) {
      if (/TỰ\s+LUẬN/i.test(line)) return { num: 4, title: line };
      return { num: 2, title: line };
    }
    if (/^PHẦN\s+(I|1)\b/i.test(line) || /^I\.\s*(\(|Câu|Phần|Trắc nghiệm)/i.test(line)) {
      if (/PHẦN\s+TRẮC\s+NGHIỆM\s*\(/i.test(line) && !/nhiều phương án/i.test(line)) return null;
      return { num: 1, title: line };
    }
    return null;
  }

  function extractAnswerAndExplBlock(keyText) {
    const keyMap = {};
    const explMap = {};
    if (!keyText) return { keyMap, explMap };

    const lines = keyText.split('\n').map((l) => l.trim()).filter(Boolean);
    let curSec = 1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const sec = detectSectionHeading(line);
      if (sec) { curSec = sec.num; continue; }
      if (/^Câu\s*\|\s*(Đáp án|Chọn)/i.test(line)) continue;

      if (/^(Câu|Mã đề)\s*\|/i.test(line) && i + 1 < lines.length && /^(Chọn|Đáp án|\d{3,4})\s*\|/i.test(lines[i + 1])) {
        const nums = line.split('|').slice(1).map((x) => parseInt(x.trim(), 10));
        const vals = lines[i + 1].split('|').slice(1).map((x) => x.trim());
        nums.forEach((n, idx) => { if (!isNaN(n) && vals[idx]) keyMap[`${curSec}-${n}`] = vals[idx]; });
        i++;
        continue;
      }

      if (line.includes('|')) {
        const parts = line.split('|').map((p) => p.trim());
        const mPref = parts[0].match(/^(?:(IV|III|II|I)\s*[.\-]\s*)?(?:Câu\s*)?(\d+)$/i);
        if (mPref && parts.length >= 2) {
          let secN = curSec;
          if (mPref[1]) {
            const r = mPref[1].toUpperCase();
            secN = r === 'I' ? 1 : r === 'II' ? 2 : r === 'III' ? 3 : 4;
          }
          const qn = parseInt(mPref[2], 10);
          if (parts[1]) keyMap[`${secN}-${qn}`] = parts[1];
          if (parts.length >= 3 && parts[2]) explMap[`${secN}-${qn}`] = parts.slice(2).join(' | ').trim();
          continue;
        }
      }

      const mLine = line.match(/^(?:Câu\s*)?(\d+)\s*[:.)\-]\s*(.+)$/i);
      if (mLine) { keyMap[`${curSec}-${parseInt(mLine[1], 10)}`] = mLine[2].trim(); continue; }

      const pairs = [...line.matchAll(/\b(\d{1,2})\s*[:.\-]?\s*([A-D])\b/g)];
      if (pairs.length >= 2) pairs.forEach((p) => { keyMap[`${curSec}-${parseInt(p[1], 10)}`] = p[2].toUpperCase(); });
    }
    return { keyMap, explMap };
  }

  function parseExamText(fullRawText) {
    const warnings = [];
    const text = sanitizeText(fullRawText);
    const endSplit = text.split(/^[-–—\s]*HẾT[-–—\s]*$/im);
    const bodyText = endSplit[0] || '';
    const { keyMap: tailKeys, explMap: tailExpls } = extractAnswerAndExplBlock(endSplit.slice(1).join('\n'));

    const lines = bodyText.split('\n');
    let curSecNum = 1;
    let curSecTitle = 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.';
    const rawBlocks = [];
    let curBlock = null;
    const secCounter = { 1: 0, 2: 0, 3: 0, 4: 0 };

    const flush = () => { if (curBlock) { rawBlocks.push(curBlock); curBlock = null; } };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (/^[-–—•]\s*(Thí sinh không được sử dụng tài liệu|Cán bộ coi thi không giải thích)/i.test(line)) continue;

      const sec = detectSectionHeading(line);
      if (sec) {
        flush();
        curSecNum = sec.num;
        curSecTitle = sec.title;
        continue;
      }

      const mQ = line.match(/^Câu\s+(\d+)\s*(?:\([^)]*\))?\s*[:.]\s*(.*)$/i);
      if (mQ) {
        flush();
        const origNum = parseInt(mQ[1], 10);
        secCounter[curSecNum] = (secCounter[curSecNum] || 0) + 1;
        if (origNum !== secCounter[curSecNum]) {
          warnings.push(`Phần ${curSecNum}: File gốc ghi "Câu ${origNum}" tại vị trí ${secCounter[curSecNum]} — đã giữ nguyên đúng phần.`);
        }
        curBlock = {
          section_number: curSecNum,
          section_title: curSecTitle,
          orig_num: origNum,
          seq_in_sec: secCounter[curSecNum],
          lines: [mQ[2] || '']
        };
        continue;
      }
      if (curBlock) curBlock.lines.push(line);
    }
    flush();

    const questions = [];
    let order = 0;

    for (const blk of rawBlocks) {
      order++;
      const blockText = blk.lines.join('\n').trim();
      let mainPart = blockText, explPart = '';

      const explMatch = blockText.match(/\n?\s*(Lời giải|Hướng dẫn giải)\s*[:.]?\s*/i);
      if (explMatch) {
        mainPart = blockText.slice(0, explMatch.index).trim();
        explPart = blockText.slice(explMatch.index + explMatch[0].length).replace(/^(Lời giải\s*[:.]?\s*)+/i, '').trim();
      }

      const k1 = `${blk.section_number}-${blk.seq_in_sec}`;
      const k2 = `${blk.section_number}-${blk.orig_num}`;
      if (!explPart) explPart = tailExpls[k1] || tailExpls[k2] || '';

      let cognitiveLevel = 'nhan_biet', topic = '';
      const mTag = mainPart.match(/^\[([^\]]+)\]\s*/);
      if (mTag) {
        const parts = mTag[1].split('-').map((x) => x.trim());
        cognitiveLevel = parseLevelTag(parts[0]);
        if (parts[1]) topic = parts[1];
        mainPart = mainPart.slice(mTag[0].length).trim();
      }

      let inlineShortAns = null;
      const mAns = (mainPart + '\n' + explPart).match(/(?:^|\n)\s*Đáp án\s*[:.]\s*([^\n]+)/i);
      if (mAns) {
        inlineShortAns = mAns[1].trim();
        mainPart = mainPart.replace(/(?:^|\n)\s*Đáp án\s*[:.]\s*[^\n]+/i, '').trim();
        explPart = explPart.replace(/(?:^|\n)\s*Đáp án\s*[:.]\s*[^\n]+/i, '').replace(/^Giải thích\s*[:.]?\s*/i, '').trim();
      }

      const tailVal = tailKeys[k1] || tailKeys[k2] || '';

      // Phần IV: Tự luận
      if (blk.section_number === 4) {
        questions.push({
          id: null, section_number: 4, section_title: blk.section_title,
          display_order: order, points: 1.5, is_pinned: false, is_voided: false,
          q_type: 'essay', cognitive_level: cognitiveLevel, topic,
          content_md: mainPart, options: [], correct_answer: {}, explanation_md: explPart || tailVal
        });
        continue;
      }

      // Dạng Đúng / Sai (a) b) c) d))
      const tfMatches = [...mainPart.matchAll(/(?:^|\n)\s*(\*?)(#?)([a-d])\)\s*/g)];
      if (tfMatches.length >= 2) {
        const stem = mainPart.slice(0, tfMatches[0].index).trim();
        const options = [];
        const tfCorrect = {};

        for (let i = 0; i < tfMatches.length; i++) {
          const m = tfMatches[i];
          const end = i + 1 < tfMatches.length ? tfMatches[i + 1].index : mainPart.length;
          let optText = mainPart.slice(m.index + m[0].length, end).trim();
          const id = m[3].toLowerCase();
          let orderGroup = 0, subLevel = cognitiveLevel;
          const mPre = optText.match(/^\[(\d+)\s*,\s*([A-Za-z]+)\]\s*/);
          if (mPre) {
            orderGroup = parseInt(mPre[1], 10) || 0;
            subLevel = parseLevelTag(mPre[2]);
            optText = optText.slice(mPre[0].length).trim();
          }
          options.push({ id, text: optText, order_group: orderGroup, level: subLevel });
          if (m[1] === '*') tfCorrect[id] = true;
        }

        if (Object.keys(tfCorrect).length === 0 && explPart) {
          [...explPart.matchAll(/(?:^|\n|\s)([a-d])\)\s*(đúng|sai)\b/gi)].forEach((em) => {
            tfCorrect[em[1].toLowerCase()] = em[2].toLowerCase() === 'đúng';
          });
        }
        if (Object.keys(tfCorrect).length === 0 && tailVal) {
          const chars = tailVal.toUpperCase().replace(/[^ĐSDTF]/g, '');
          ['a', 'b', 'c', 'd'].forEach((k, idx) => {
            if (chars[idx]) tfCorrect[k] = ['Đ', 'D', 'T'].includes(chars[idx]);
          });
        }
        if (Object.keys(tfCorrect).length > 0) {
          options.forEach((o) => { if (tfCorrect[o.id] === undefined) tfCorrect[o.id] = false; });
        }

        questions.push({
          id: null, section_number: blk.section_number, section_title: blk.section_title,
          display_order: order, points: 1.0, is_pinned: false, is_voided: false,
          q_type: 'true_false', cognitive_level: cognitiveLevel, topic,
          content_md: stem, options, correct_answer: tfCorrect, explanation_md: explPart
        });
        continue;
      }

      // Dạng Trắc nghiệm A. B. C. D.
      const mcqRaw = [...mainPart.matchAll(/(?:^|\n|\t|\s{2,})(\*?)(#?)([A-D])\.\s*/g)];
      const validMcq = [];
      const seen = new Set();
      for (const m of mcqRaw) {
        if (!seen.has(m[3])) { seen.add(m[3]); validMcq.push(m); }
      }

      if (validMcq.length >= 2) {
        const stem = mainPart.slice(0, validMcq[0].index).trim();
        const options = [];
        const stars = [];
        for (let i = 0; i < validMcq.length; i++) {
          const m = validMcq[i];
          const end = i + 1 < validMcq.length ? validMcq[i + 1].index : mainPart.length;
          options.push({ id: m[3], text: mainPart.slice(m.index + m[0].length, end).trim(), lock_pos: m[2] === '#' });
          if (m[1] === '*') stars.push(m[3]);
        }

        let qType = 'mcq', correctObj = { correct: '' };
        if (stars.length > 1) {
          qType = 'multi_select';
          correctObj = { correct: stars, scoring_mode: 'all_or_nothing' };
        } else if (stars.length === 1) {
          correctObj = { correct: stars[0] };
        } else if (tailVal) {
          if (tailVal.includes('|')) {
            qType = 'multi_select';
            correctObj = { correct: tailVal.split('|').map((x) => x.trim().toUpperCase()).filter(Boolean), scoring_mode: 'all_or_nothing' };
          } else {
            const mOne = tailVal.toUpperCase().match(/[A-D]/);
            if (mOne) correctObj = { correct: mOne[0] };
          }
        }

        questions.push({
          id: null, section_number: blk.section_number, section_title: blk.section_title,
          display_order: order, points: 0.25, is_pinned: false, is_voided: false,
          q_type: qType, cognitive_level: cognitiveLevel, topic,
          content_md: stem, options, correct_answer: correctObj, explanation_md: explPart
        });
        continue;
      }

      // Dạng Trả lời ngắn hoặc Tự luận
      const shortVal = inlineShortAns || tailVal || '';
      const accepted = shortVal ? shortVal.split('|').map((x) => x.trim()).filter(Boolean) : [];
      const isShort = blk.section_number === 3 || accepted.length > 0 || /trả lời ngắn|điền/i.test(blk.section_title);

      questions.push({
        id: null, section_number: blk.section_number, section_title: blk.section_title,
        display_order: order, points: isShort ? 0.5 : 1.0, is_pinned: false, is_voided: false,
        q_type: isShort ? 'short_answer' : 'essay', cognitive_level: cognitiveLevel, topic,
        content_md: mainPart, options: [], correct_answer: isShort ? { accepted } : {}, explanation_md: explPart
      });
    }

    return { questions, warnings };
  }

  function applyQuickKeys(questions, p1Raw, p2Raw, p3Raw) {
    let updated = 0;
    if (p1Raw) {
      const mcqs = questions.filter((q) => q.q_type === 'mcq');
      const pairs = [...p1Raw.toUpperCase().matchAll(/(\d+)\s*[:.\-]?\s*([A-D])/g)];
      if (pairs.length > 0) {
        pairs.forEach((m) => { const q = mcqs[parseInt(m[1], 10) - 1]; if (q) { q.correct_answer = { correct: m[2] }; updated++; } });
      } else {
        const letters = p1Raw.toUpperCase().replace(/[^A-D]/g, '');
        mcqs.forEach((q, i) => { if (letters[i]) { q.correct_answer = { correct: letters[i] }; updated++; } });
      }
    }
    if (p2Raw) {
      const tfs = questions.filter((q) => q.q_type === 'true_false');
      p2Raw.toUpperCase().split(/[\s,;|]+/).filter(Boolean).forEach((g, gi) => {
        const m = g.match(/^(?:(\d+)\s*[:.\-]?\s*)?([ĐSDTF]{4})$/);
        if (!m) return;
        const q = tfs[m[1] ? parseInt(m[1], 10) - 1 : gi];
        if (!q) return;
        const obj = {};
        ['a', 'b', 'c', 'd'].forEach((k, i) => { obj[k] = ['Đ', 'D', 'T'].includes(m[2][i]); });
        q.correct_answer = obj;
        updated++;
      });
    }
    if (p3Raw) {
      const shorts = questions.filter((q) => q.q_type === 'short_answer');
      p3Raw.split('|').map((x) => x.trim()).filter(Boolean).forEach((v, i) => {
        const m = v.match(/^(\d+)\s*[:=]\s*(.+)$/);
        const q = shorts[m ? parseInt(m[1], 10) - 1 : i];
        const ans = (m ? m[2] : v).trim();
        if (q && ans) { q.correct_answer = { accepted: [ans] }; updated++; }
      });
    }
    return updated;
  }

  function hasValidKey(q) {
    if (q.q_type === 'essay') return true;
    if (q.q_type === 'mcq') return !!(q.correct_answer && q.correct_answer.correct);
    if (q.q_type === 'multi_select') return Array.isArray(q.correct_answer?.correct) && q.correct_answer.correct.length > 0;
    if (q.q_type === 'true_false') return Object.keys(q.correct_answer || {}).length >= (q.options || []).length && (q.options || []).length > 0;
    if (q.q_type === 'short_answer') return Array.isArray(q.correct_answer?.accepted) && q.correct_answer.accepted.length > 0;
    return false;
  }

  function detectMcqCols(options) {
    const texts = (options || []).map((o) => String(o.text || ''));
    if (texts.some((t) => t.includes('<img') || t.length > 75)) return 'cols-1';
    if (texts.some((t) => t.length > 26)) return 'cols-2';
    return 'cols-4';
  }

  function renderContentHtml(md) {
    let s = String(md || '').trim();
    if (!s) return '';
    const tokens = [];
    s = s.replace(/<(img\s+[^>]+|table[\s\S]*?<\/table|br\s*\/?)>/gi, (m) => {
      const idx = tokens.length;
      tokens.push(m);
      return `@@HTMLTOK_${idx}@@`;
    });
    s = NP.esc(s);
    s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" />');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\n/g, '<br/>');
    return s.replace(/@@HTMLTOK_(\d+)@@/g, (_, i) => tokens[Number(i)] || '');
  }

  // ===================================================================
  // BỘ TẠO FILE WORD (.DOCX THẬT) — ĐỀ MẪU CHUẨN 3 PHẦN x 2 CÂU + BẢNG 3 CỘT
  // ===================================================================
  function xmlEsc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function xTag(name, attrs, inner) {
    const a = Object.keys(attrs || {}).map((k) => ` ${k}="${attrs[k]}"`).join('');
    return inner ? `<${name}${a}>${inner}</${name}>` : `<${name}${a}/>`;
  }

  function makeWordPara(text, opts = {}) {
    const sz = String(opts.size || 24);
    const rPrInner = xTag('w:rFonts', { 'w:ascii': 'Times New Roman', 'w:hAnsi': 'Times New Roman' })
      + xTag('w:sz', { 'w:val': sz })
      + (opts.bold ? xTag('w:b') : '')
      + (opts.italic ? xTag('w:i') : '')
      + (opts.color ? xTag('w:color', { 'w:val': opts.color }) : '');
    const pPrInner = xTag('w:spacing', { 'w:before': String(opts.before || 40), 'w:after': String(opts.after || 80) })
      + (opts.align ? xTag('w:jc', { 'w:val': opts.align }) : '');
    const run = xTag('w:r', {}, xTag('w:rPr', {}, rPrInner) + xTag('w:t', { 'xml:space': 'preserve' }, xmlEsc(text)));
    return xTag('w:p', {}, xTag('w:pPr', {}, pPrInner) + run);
  }

  function makeWordTable(rows, colWidths) {
    const sides = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'];
    const borders = sides.map((sd) => xTag('w:' + sd, { 'w:val': 'single', 'w:sz': '4', 'w:space': '0', 'w:color': '94A3B8' })).join('');
    const tblPr = xTag('w:tblPr', {}, xTag('w:tblW', { 'w:w': '9600', 'w:type': 'dxa' }) + xTag('w:tblBorders', {}, borders));
    const trs = rows.map((row, ri) => {
      const tcs = row.map((cell, ci) => {
        const w = (colWidths && colWidths[ci]) ? xTag('w:tcW', { 'w:w': String(colWidths[ci]), 'w:type': 'dxa' }) : '';
        const shd = ri === 0 ? xTag('w:shd', { 'w:val': 'clear', 'w:color': 'auto', 'w:fill': 'E8F8FC' }) : '';
        return xTag('w:tc', {}, xTag('w:tcPr', {}, w + shd) + makeWordPara(cell, { bold: ri === 0, size: 22, before: 30, after: 30 }));
      }).join('');
      return xTag('w:tr', {}, tcs);
    }).join('');
    return xTag('w:tbl', {}, tblPr + trs);
  }

  async function buildDocxBlob(bodyInnerXml) {
    if (typeof window.JSZip === 'undefined') {
      throw new Error('Thư viện tạo file Word (JSZip) đang tải, thầy thử lại sau 2 giây.');
    }
    const hdr = '<' + '?xml version="1.0" encoding="UTF-8" standalone="yes"?' + '>';
    const ooxml = 'http://schemas.' + 'openxmlformats.org/';
    const relMime = 'application/vnd.openxmlformats-package.relationships+xml';
    const docMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';

    const zip = new window.JSZip();
    zip.file('[Content_Types].xml', hdr + xTag('Types', { xmlns: ooxml + 'package/2006/content-types' },
      xTag('Default', { Extension: 'rels', ContentType: relMime }) +
      xTag('Default', { Extension: 'xml', ContentType: 'application/xml' }) +
      xTag('Override', { PartName: '/word/document.xml', ContentType: docMime })
    ));
    zip.file('_rels/.rels', hdr + xTag('Relationships', { xmlns: ooxml + 'package/2006/relationships' },
      xTag('Relationship', { Id: 'rId1', Type: ooxml + 'officeDocument/2006/relationships/officeDocument', Target: 'word/document.xml' })
    ));
    zip.file('word/_rels/document.xml.rels', hdr + xTag('Relationships', { xmlns: ooxml + 'package/2006/relationships' }));
    const sectPr = xTag('w:sectPr', {},
      xTag('w:pgSz', { 'w:w': '11906', 'w:h': '16838' }) +
      xTag('w:pgMar', { 'w:top': '1000', 'w:right': '1000', 'w:bottom': '1000', 'w:left': '1100' })
    );
    zip.file('word/document.xml', hdr + xTag('w:document', { 'xmlns:w': ooxml + 'wordprocessingml/2006/main' },
      xTag('w:body', {}, bodyInnerXml + sectPr)
    ));

    return await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
  }

  async function downloadSampleDocx() {
    const parts = [
      makeWordPara('ĐỀ KIỂM TRA MẪU CHUẨN — THẦY PHÚ VẬT LÝ', { bold: true, size: 28, align: 'center', color: '058391' }),
      makeWordPara('Đề sạch không cần gạch chân — Soạn câu hỏi ở trên, điền Bảng Đáp án & Hướng dẫn giải ở dưới rồi kéo thả lên hệ thống', { italic: true, size: 21, align: 'center', color: '475871', after: 160 }),

      makeWordPara('PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.', { bold: true, size: 24, color: '18223A' }),
      makeWordPara('Câu 1. [NB] Trong quá trình nóng chảy của một khối nước đá tinh khiết ở áp suất tiêu chuẩn, khi tiếp tục cung cấp nhiệt lượng thì nhiệt độ của nó'),
      makeWordPara('A. tăng liên tục cho đến khi tan hết.'),
      makeWordPara('B. giữ nguyên không đổi trong suốt quá trình nóng chảy.'),
      makeWordPara('C. giảm dần do các liên kết tinh thể bị phá vỡ.'),
      makeWordPara('D. tăng nhanh rồi hạ đột ngột xuống 0 °C.'),
      makeWordPara('Câu 2. [NB] Với quy ước $T(\\text{K}) = t(^\\circ\\text{C}) + 273$, nhiệt độ $27^\\circ\\text{C}$ tương ứng trong thang Kelvin là'),
      makeWordPara('A. 246 K.        B. 273 K.        C. 300 K.        D. 327 K.'),

      makeWordPara('PHẦN II. Câu trắc nghiệm đúng sai.', { bold: true, size: 24, color: '18223A', before: 140 }),
      makeWordPara('Câu 1. [TH] Một lượng khí lí tưởng trong xi-lanh nhận nhiệt lượng $Q = 500\\text{ J}$ và giãn nở đẩy pít-tông thực hiện công có độ lớn $200\\text{ J}$ khi nhiệt độ tăng từ $25^\\circ\\text{C}$ lên $45^\\circ\\text{C}$.'),
      makeWordPara('a) Khí nhận nhiệt nên theo quy ước $Q = +500\\text{ J}$.'),
      makeWordPara('b) Khí thực hiện công nên theo quy ước $A = -200\\text{ J}$.'),
      makeWordPara('c) Độ tăng nhiệt độ của khối khí theo thang Kelvin là $293\\text{ K}$.'),
      makeWordPara('d) Độ biến thiên nội năng của khối khí là $\\Delta U = 300\\text{ J}$.'),
      makeWordPara('Câu 2. [TH] Nén đẳng nhiệt một khối khí lí tưởng xác định để thể tích giảm đi một nửa.'),
      makeWordPara('a) Áp suất của khối khí tăng lên gấp đôi.'),
      makeWordPara('b) Động năng tịnh tiến trung bình của mỗi phân tử khí tăng gấp đôi.'),
      makeWordPara('c) Đường biểu diễn trên hệ tọa độ $(p, V)$ là một nhánh đường cong hyperbol.'),
      makeWordPara('d) Mật độ phân tử khí trong bình tăng lên gấp đôi.'),

      makeWordPara('PHẦN III. Câu trắc nghiệm trả lời ngắn.', { bold: true, size: 24, color: '18223A', before: 140 }),
      makeWordPara('Câu 1. [VD] Khi đun nóng một vật từ $25^\\circ\\text{C}$ lên $65^\\circ\\text{C}$, độ tăng nhiệt độ của vật theo thang Kelvin bằng bao nhiêu K?'),
      makeWordPara('Câu 2. [VD] Biết nhiệt dung riêng của nước là $c = 4200\\text{ J/(kg}\\cdot\\text{K)}$. Nhiệt lượng cần cung cấp để đun nóng $2\\text{ kg}$ nước tăng thêm $50^\\circ\\text{C}$ bằng bao nhiêu kJ?'),

      makeWordPara('---HẾT---', { bold: true, align: 'center', before: 180, after: 120 }),
      makeWordPara('BẢNG ĐÁP ÁN VÀ HƯỚNG DẪN GIẢI CHI TIẾT', { bold: true, size: 24, align: 'center', color: '058391' }),

      makeWordPara('PHẦN I', { bold: true, before: 100 }),
      makeWordTable([
        ['Câu', 'Đáp án', 'Hướng dẫn giải chi tiết'],
        ['1', 'B', 'Trong suốt quá trình nóng chảy của chất rắn kết tinh ở áp suất chuẩn, nhiệt lượng cung cấp dùng để phá vỡ liên kết tinh thể nên nhiệt độ không đổi.'],
        ['2', 'C', 'Áp dụng công thức đổi thang nhiệt độ: $T = t + 273 = 27 + 273 = 300\\text{ K}$.']
      ], [1100, 1400, 7100]),

      makeWordPara('PHẦN II', { bold: true, before: 120 }),
      makeWordTable([
        ['Câu', 'Đáp án', 'Hướng dẫn giải chi tiết'],
        ['1', 'ĐĐSĐ', 'a) Đúng ($Q > 0$). b) Đúng ($A < 0$). c) Sai vì độ tăng $\\Delta T = 45 - 25 = 20\\text{ K}$. d) Đúng: $\\Delta U = Q + A = 500 - 200 = 300\\text{ J}$.'],
        ['2', 'ĐSĐĐ', 'a) Đúng theo định luật Boyle ($pV = \\text{const}$). b) Sai vì nhiệt độ không đổi nên động năng trung bình không đổi. c) Đúng. d) Đúng vì $\\mu = N/V$ tỉ lệ nghịch với $V$.']
      ], [1100, 1400, 7100]),

      makeWordPara('PHẦN III', { bold: true, before: 120 }),
      makeWordTable([
        ['Câu', 'Đáp án', 'Hướng dẫn giải chi tiết'],
        ['1', '40', 'Độ tăng nhiệt độ theo thang Kelvin bằng độ tăng theo thang Celsius: $\\Delta T = 65 - 25 = 40\\text{ K}$.'],
        ['2', '420', 'Nhiệt lượng cần cung cấp: $Q = m c \\Delta t = 2 \\cdot 4200 \\cdot 50 = 420\\,000\\text{ J} = 420\\text{ kJ}$.']
      ], [1100, 1400, 7100])
    ];

    const blob = await buildDocxBlob(parts.join(''));
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Mau_De_Thi_Chuan_ThayPhuVatLy.docx';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  NP.renderContentHtml = renderContentHtml;
  NP.detectMcqCols = detectMcqCols;
  NP.DocxParser = {
    sanitizeText,
    uploadImage,
    parseDocxFile,
    parseExamText,
    applyQuickKeys,
    hasValidKey,
    detectMcqCols,
    renderContentHtml,
    makeWordPara,
    makeWordTable,
    buildDocxBlob,
    downloadSampleDocx
  };
})();
