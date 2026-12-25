// =====================================================================
// HỆ THỐNG KIỂM TRA TRỰC TUYẾN NGỌC PHÚ — docx-parser.js (BẢN NÂNG CẤP)
// - Tự động bung bảng đáp án A. B. C. D. & bảng 2 cột chứa Câu + Hình vẽ
// - Chuyển công thức Word Equation (OMML) -> LaTeX chuẩn KaTeX
// - Tự nhận dòng HẾT (có hoặc không có ---) & lọc bỏ ghi chú coi thi
// - Nhận đáp án 2 cách: Gạch chân/dấu * tại chỗ HOẶC Bảng đáp án riêng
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
        if (data && data.publicUrl) return data.publicUrl;
      }
    } catch (e) {}
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
  }

  // Kiểm tra bảng có phải bảng bố cục (chứa đáp án A-D, a-d, Câu hỏi hoặc ảnh) không
  function isLayoutTable(rows) {
    const flat = rows.flat().map((c) => c.trim()).filter(Boolean);
    if (!flat.length) return true;
    const hasOpt = flat.some((c) => /^(\*?)(#?)([A-D]\.|[a-d]\))\s*/.test(c));
    const hasQuestion = flat.some((c) => /^Câu\s+\d+\s*[:.]/i.test(c));
    const hasHeader = flat.some((c) => /SỞ GIÁO DỤC|ĐỀ KIỂM TRA|TRƯỜNG THPT/i.test(c));
    const hasImg = flat.some((c) => c.includes('<img'));
    return hasOpt || hasQuestion || hasHeader || hasImg;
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
    let wmfCount = 0;
    let imgDone = 0;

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
      if (onProgress) onProgress(`Đang tải hình ảnh đề thi lên máy chủ (${imgDone})...`);
      urlMap[rid] = await uploadImage(await entry.async('blob'), ext);
    }

    if (onProgress) onProgress('Đang bóc tách câu hỏi, bảng đáp án, công thức và hình vẽ...');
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
          if (/^[-–—\s]*HẾT[-–—\s]*$/i.test(text) || /^BẢNG\s+ĐÁP\s+ÁN/i.test(text)) {
            afterEnd = true;
            lines.push('---HẾT---');
            if (/^BẢNG\s+ĐÁP\s+ÁN/i.test(text)) lines.push(text);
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
          // Tự động bung bảng chứa đáp án A-D hoặc bảng 2 cột Câu hỏi + Hình vẽ thành từng dòng
          rows.forEach((r) => r.forEach((cell) => {
            if (cell && cell.trim()) lines.push(cell.trim());
          }));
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

  function extractAnswerKeyBlock(keyText) {
    const map = {};
    if (!keyText) return map;
    const lines = keyText.split('\n').map((l) => l.trim()).filter(Boolean);
    let curSec = 1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^PHẦN\s+(I|1)\b/i.test(line)) { curSec = 1; continue; }
      if (/^PHẦN\s+(II|2)\b/i.test(line)) { curSec = 2; continue; }
      if (/^PHẦN\s+(III|3)\b/i.test(line)) { curSec = 3; continue; }
      if (/^PHẦN\s+(IV|4)\b/i.test(line)) { curSec = 4; continue; }

      if (/^Câu\s*\|/i.test(line) && i + 1 < lines.length && /^(Chọn|Đáp án)\s*\|/i.test(lines[i + 1])) {
        const nums = line.split('|').slice(1).map((x) => parseInt(x.trim(), 10));
        const vals = lines[i + 1].split('|').slice(1).map((x) => x.trim());
        nums.forEach((n, idx) => { if (!isNaN(n) && vals[idx]) map[`${curSec}-${n}`] = vals[idx]; });
        i++;
        continue;
      }
      const mLine = line.match(/^(?:Câu\s*)?(\d+)\s*[:.)\-]\s*(.+)$/i);
      if (mLine) { map[`${curSec}-${parseInt(mLine[1], 10)}`] = mLine[2].trim(); continue; }

      const pairs = [...line.matchAll(/\b(\d{1,2})\s*[:.\-]?\s*([A-D])\b/g)];
      if (pairs.length >= 2) pairs.forEach((p) => { map[`${curSec}-${parseInt(p[1], 10)}`] = p[2].toUpperCase(); });
    }
    return map;
  }

  function parseExamText(fullRawText) {
    const warnings = [];
    const text = sanitizeText(fullRawText);
    const endSplit = text.split(/^[-–—\s]*HẾT[-–—\s]*$/im);
    const bodyText = endSplit[0] || '';
    const tailKeys = extractAnswerKeyBlock(endSplit.slice(1).join('\n'));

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
      // Bỏ qua các dòng ghi chú coi thi ở cuối đề nếu lọt vào
      if (/^[-–—•]\s*(Thí sinh không được sử dụng tài liệu|Cán bộ coi thi không giải thích)/i.test(line)) continue;

      const mSec = line.match(/^PHẦN\s+(IV|III|II|I|1|2|3|4)[\.\:\s]*(.*)$/i);
      if (mSec && line.length < 220) {
        flush();
        const r = mSec[1].toUpperCase();
        curSecNum = (r === 'I' || r === '1') ? 1 : (r === 'II' || r === '2') ? 2 : (r === 'III' || r === '3') ? 3 : 4;
        curSecTitle = line;
        continue;
      }

      const mQ = line.match(/^Câu\s+(\d+)\s*[:.]\s*(.*)$/i);
      if (mQ) {
        flush();
        const origNum = parseInt(mQ[1], 10);
        secCounter[curSecNum] = (secCounter[curSecNum] || 0) + 1;
        if (origNum !== secCounter[curSecNum]) {
          warnings.push(`Phần ${curSecNum}: File gốc ghi "Câu ${origNum}" tại vị trí câu ${secCounter[curSecNum]} — đã tự giữ nguyên đúng Phần ${curSecNum}.`);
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

      const tailVal = tailKeys[`${blk.section_number}-${blk.seq_in_sec}`] || tailKeys[`${blk.section_number}-${blk.orig_num}`] || '';

      // Dạng 1: Đúng / Sai (a) b) c) d))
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
          [...explPart.matchAll(/(?:^|\n)\s*([a-d])\)\s*(đúng|sai)\b/gi)].forEach((em) => {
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

      // Dạng 2: Trắc nghiệm A. B. C. D.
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

      // Dạng 3: Trả lời ngắn hoặc Tự luận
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
    renderContentHtml
  };
})();
