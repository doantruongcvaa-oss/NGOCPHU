// =====================================================================
// NGỌC PHÚ PHYSICS — v4.0: v35-docx-exam.js (BƯỚC 5.4A)
// Chuẩn hóa file Word (.docx) Đề thi chuẩn Khảo thí (OOXML v4.0):
// 1. Đầu đề 40/60 không nhảy dòng, tách đúng Năm học & Môn cho đủ 17 môn;
//    khung "Đề có XX Trang" dùng pBdr (không lồng bảng); Họ tên & SBD
//    trọn 1 dòng bằng Tab Leader + đường kẻ ngang tách biệt.
// 2. Chân trang có đường kẻ ngang trên + "Mã đề: XXXX – Trang X/Y" đứng.
// 3. Bộ chuyển LaTeX -> OMML v4.0 hỗ trợ đầy đủ mũ/chỉ số (^, _, _^),
//    phân số (\frac), căn bậc n (\sqrt[n]{}), vector/gạch ngang (\vec, \overline).
// 4. In đậm Câu X., A./B./C./D., a)/b)/c)/d) & dọn $...$ an toàn NGAY CẢ
//    khi đoạn đã chứa công thức OMML hoặc hình ảnh; giữ nguyên bảng Phần IV.
// =====================================================================

(function () {
  if (window.NP_V35_DOCX_EXAM && window.NP_V35_DOCX_EXAM.__loaded) return;

  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const M_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
  const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const CT_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';

  const USABLE_W = 10036;
  const LEFT_COL_W = 3980;
  const RIGHT_COL_W = USABLE_W - LEFT_COL_W; // 6056 twips

  function escXml(s) {
    return String(s == null ? '' : s)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  function parseFragment(ownerDoc, innerXml) {
    const wrapped = `<root xmlns:w="${W_NS}" xmlns:m="${M_NS}" xmlns:r="${R_NS}">${innerXml}</root>`;
    const tmp = new DOMParser().parseFromString(wrapped, 'application/xml');
    if (tmp.getElementsByTagName('parsererror').length > 0) return [];
    const nodes = [];
    for (let i = 0; i < tmp.documentElement.childNodes.length; i++) {
      nodes.push(ownerDoc.importNode(tmp.documentElement.childNodes[i], true));
    }
    return nodes;
  }

  function getPlainText(node) {
    if (!node) return '';
    const tNodes = node.getElementsByTagNameNS(W_NS, 't');
    let out = '';
    for (let i = 0; i < tNodes.length; i++) out += tNodes[i].textContent || '';
    return out;
  }

  function getParagraphLines(node) {
    const pNodes = node.localName === 'p' ? [node] : [...node.getElementsByTagNameNS(W_NS, 'p')];
    return pNodes.map((p) => getPlainText(p).replace(/\s+/g, ' ').trim()).filter(Boolean);
  }

  function hasProtectedRichContent(el) {
    if (!el) return false;
    return (
      el.getElementsByTagNameNS(W_NS, 'drawing').length > 0 ||
      el.getElementsByTagNameNS(W_NS, 'pict').length > 0 ||
      el.getElementsByTagNameNS(W_NS, 'object').length > 0 ||
      el.getElementsByTagNameNS(M_NS, 'oMath').length > 0 ||
      el.getElementsByTagNameNS(M_NS, 'oMathPara').length > 0
    );
  }

  // ===================================================================
  // 1. BỘ CHUYỂN LATEX $...$ SANG WORD RUNS / OMML ĐỦ ^, _, \frac, \sqrt
  // ===================================================================
  const GREEK_AND_SYM = [
    [/\\Delta\b/g, 'Δ'], [/\\delta\b/g, 'δ'], [/\\Omega\b/g, 'Ω'], [/\\omega\b/g, 'ω'],
    [/\\Sigma\b/g, 'Σ'], [/\\sigma\b/g, 'σ'], [/\\Phi\b/g, 'Φ'], [/\\varphi\b|\\phi\b/g, 'φ'],
    [/\\Lambda\b/g, 'Λ'], [/\\lambda\b/g, 'λ'], [/\\mu\b/g, 'μ'], [/\\pi\b/g, 'π'],
    [/\\alpha\b/g, 'α'], [/\\beta\b/g, 'β'], [/\\gamma\b/g, 'γ'], [/\\rho\b/g, 'ρ'],
    [/\\eta\b/g, 'η'], [/\\theta\b/g, 'θ'], [/\\tau\b/g, 'τ'], [/\\varepsilon\b|\\epsilon\b/g, 'ε'],
    [/\\cdot\b/g, '·'], [/\\times\b/g, '×'], [/\\pm\b/g, '±'], [/\\mp\b/g, '∓'],
    [/\\leq\b|\\le\b/g, '≤'], [/\\geq\b|\\ge\b/g, '≥'], [/\\neq\b|\\ne\b/g, '≠'],
    [/\\approx\b/g, '≈'], [/\\equiv\b/g, '≡'], [/\\propto\b/g, '∝'],
    [/\\Rightarrow\b/g, '⇒'], [/\\Leftrightarrow\b/g, '⇔'], [/\\rightarrow\b|\\to\b/g, '→'],
    [/\\infty\b/g, '∞'], [/\\circ\b/g, '°'], [/\\,/g, ' '], [/\\;/g, ' '], [/\\!/g, '']
  ];

  const UNIT_WORDS = new Set([
    'J', 'K', 'W', 'N', 'Pa', 'kg', 'g', 'mg', 'mol', 'kmol', 'm', 'cm', 'mm', 'km',
    's', 'ms', 'min', 'h', 'Hz', 'kHz', 'MHz', 'V', 'mV', 'kV', 'A', 'mA', 'C', 'eV', 'MeV',
    'kJ', 'MJ', 'kW', 'MW', 'cal', 'kcal', 'atm', 'mmHg', 'bar', 'L', 'ml', 'lít', 'T', 'Wb', 'Bq', 'Ci'
  ]);

  function replaceLatexSymbols(str) {
    let s = String(str || '');
    s = s.replace(/\\(left|right|displaystyle|limits)\b/g, '');
    s = s.replace(/\^\s*\{\s*\\circ\s*\}\s*C\b/g, ' °C');
    s = s.replace(/\^\s*\\circ\s*C\b/g, ' °C');
    s = s.replace(/\^\s*\{\s*\\circ\s*\}/g, '°');
    s = s.replace(/\^\s*\\circ\b/g, '°');
    s = s.replace(/\\(text|mathrm|mathbf|rm)\s*\{([^{}]*)\}/g, '$2');
    for (const [re, rep] of GREEK_AND_SYM) s = s.replace(re, rep);
    return s;
  }

  function makeWRunXml(text, opts = {}) {
    if (text === '' || text === undefined || text === null) return '';
    const sz = String(Math.round((opts.sizePt || 12) * 2));
    let rPr =
      `<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>` +
      `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`;
    if (opts.bold) rPr += '<w:b/>';
    if (opts.italic) rPr += '<w:i/>';
    if (opts.underline) rPr += '<w:u w:val="single"/>';
    if (opts.vertAlign) rPr += `<w:vertAlign w:val="${opts.vertAlign}"/>`;
    if (opts.color) rPr += `<w:color w:val="${opts.color}"/>`;
    return `<w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${escXml(text)}</w:t></w:r>`;
  }

  function makeOmmlRun(text, isItalic) {
    const clean = replaceLatexSymbols(text).replace(/[{}]/g, '');
    if (!clean) return '';
    const rPr = isItalic ? '' : '<m:rPr><m:nor/></m:rPr>';
    return (
      `<m:r>${rPr}` +
      `<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>` +
      `<m:t xml:space="preserve">${escXml(clean)}</m:t></m:r>`
    );
  }

  function readBraceGroup(str, startIdx) {
    let i = startIdx;
    while (i < str.length && str[i] === ' ') i++;
    if (str[i] !== '{') return { content: str[i] || '', nextIdx: i + 1 };
    let depth = 0, start = i + 1;
    for (let j = i; j < str.length; j++) {
      if (str[j] === '{') depth++;
      else if (str[j] === '}') {
        depth--;
        if (depth === 0) return { content: str.slice(start, j), nextIdx: j + 1 };
      }
    }
    return { content: str.slice(start), nextIdx: str.length };
  }

  function readBracketGroup(str, startIdx) {
    let i = startIdx;
    while (i < str.length && str[i] === ' ') i++;
    if (str[i] !== '[') return null;
    let depth = 0, start = i + 1;
    for (let j = i; j < str.length; j++) {
      if (str[j] === '[') depth++;
      else if (str[j] === ']') {
        depth--;
        if (depth === 0) return { content: str.slice(start, j), nextIdx: j + 1 };
      }
    }
    return null;
  }

  // Chuyển đệ quy biểu thức LaTeX sang OMML thật: hỗ trợ \frac, \sqrt[n]{}, \vec, \overline, ^, _, _^
  function convertMathInnerToOmml(expr) {
    const s = replaceLatexSymbols(expr).trim();
    if (!s) return '';
    const atoms = [];
    let i = 0;

    const readAtom = () => {
      while (i < s.length && s[i] === ' ') { atoms.push(makeOmmlRun(' ', false)); i++; }
      if (i >= s.length) return null;

      if (s.startsWith('\\dfrac', i) || s.startsWith('\\frac', i)) {
        const cmdLen = s.startsWith('\\dfrac', i) ? 6 : 5;
        const num = readBraceGroup(s, i + cmdLen);
        const den = readBraceGroup(s, num.nextIdx);
        i = den.nextIdx;
        return `<m:f><m:num>${convertMathInnerToOmml(num.content)}</m:num><m:den>${convertMathInnerToOmml(den.content)}</m:den></m:f>`;
      }
      if (s.startsWith('\\sqrt', i)) {
        i += 5;
        const deg = readBracketGroup(s, i);
        if (deg) i = deg.nextIdx;
        const arg = readBraceGroup(s, i);
        i = arg.nextIdx;
        if (deg && deg.content.trim()) {
          return `<m:rad><m:deg>${convertMathInnerToOmml(deg.content)}</m:deg><m:e>${convertMathInnerToOmml(arg.content)}</m:e></m:rad>`;
        }
        return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${convertMathInnerToOmml(arg.content)}</m:e></m:rad>`;
      }
      if (s.startsWith('\\vec', i) || s.startsWith('\\overline', i)) {
        const isVec = s.startsWith('\\vec', i);
        const arg = readBraceGroup(s, i + (isVec ? 4 : 9));
        i = arg.nextIdx;
        const chr = isVec ? '\u20D7' : '\u0304';
        return `<m:acc><m:accPr><m:chr m:val="${chr}"/></m:accPr><m:e>${convertMathInnerToOmml(arg.content)}</m:e></m:acc>`;
      }
      if (s[i] === '{') {
        const g = readBraceGroup(s, i);
        i = g.nextIdx;
        return convertMathInnerToOmml(g.content);
      }
      if (s[i] === '^' || s[i] === '_') return null;

      const ch = s[i];
      if (/[0-9]/.test(ch)) {
        let j = i + 1;
        while (j < s.length && /[0-9.,]/.test(s[j])) j++;
        const tok = s.slice(i, j);
        i = j;
        return makeOmmlRun(tok, false);
      }
      if (/[a-zA-ZÀ-ỹ]/.test(ch)) {
        let j = i + 1;
        while (j < s.length && /[a-zA-ZÀ-ỹ]/.test(s[j])) j++;
        const word = s.slice(i, j);
        if (UNIT_WORDS.has(word) && word.length >= 2) {
          i = j;
          return makeOmmlRun(word, false);
        }
        i++;
        return makeOmmlRun(ch, true);
      }
      i++;
      return makeOmmlRun(ch, false);
    };

    while (i < s.length) {
      if (s[i] === '^' || s[i] === '_') {
        let baseXml = atoms.length ? atoms.pop() : makeOmmlRun('', false);
        let subXml = null, supXml = null;
        while (i < s.length && (s[i] === '^' || s[i] === '_')) {
          const isSup = s[i] === '^';
          const grp = readBraceGroup(s, i + 1);
          i = grp.nextIdx;
          const inner = convertMathInnerToOmml(grp.content);
          if (isSup) supXml = inner; else subXml = inner;
        }
        if (subXml && supXml) {
          atoms.push(`<m:sSubSup><m:e>${baseXml}</m:e><m:sub>${subXml}</m:sub><m:sup>${supXml}</m:sup></m:sSubSup>`);
        } else if (supXml) {
          atoms.push(`<m:sSup><m:e>${baseXml}</m:e><m:sup>${supXml}</m:sup></m:sSup>`);
        } else if (subXml) {
          atoms.push(`<m:sSub><m:e>${baseXml}</m:e><m:sub>${subXml}</m:sub></m:sSub>`);
        } else {
          atoms.push(baseXml);
        }
        continue;
      }
      const atom = readAtom();
      if (atom) atoms.push(atom);
    }
    return atoms.join('') || makeOmmlRun(s, false);
  }

  function isPureUnitExpression(s) {
    const cleaned = s.replace(/\s+/g, '');
    if (!/[a-zA-Z]/.test(cleaned) || /[=<>]/.test(cleaned) || !/[\/·*]/.test(cleaned)) return false;
    const tokens = cleaned.split(/[\/·*()\-+0-9.,]+/).filter(Boolean);
    return tokens.length > 0 && tokens.every((t) => UNIT_WORDS.has(t));
  }

  function convertInlineMathToWRuns(mathExpr, baseOpts = {}) {
    const s = replaceLatexSymbols(mathExpr).trim();
    if (!s) return '';

    if (/\\d?frac\b|\\sqrt\b|\\vec\b|\\overline\b/.test(s)) {
      return `<m:oMath>${convertMathInnerToOmml(s)}</m:oMath>`;
    }
    if (isPureUnitExpression(s)) {
      return makeWRunXml(s.replace(/[{}]/g, ''), { ...baseOpts, italic: false });
    }

    let xml = '', i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (ch === '{' || ch === '}') { i++; continue; }
      if (ch === '^' || ch === '_') {
        const align = ch === '^' ? 'superscript' : 'subscript';
        const grp = readBraceGroup(s, i + 1);
        const inner = replaceLatexSymbols(grp.content).replace(/[{}]/g, '');
        if (inner) xml += makeWRunXml(inner, { ...baseOpts, italic: false, vertAlign: align });
        i = grp.nextIdx;
        continue;
      }
      if (/[\d.,+\-=<>()[\]/·×±≤≥≠≈⇒⇔→°%\s]/.test(ch)) {
        let j = i + 1;
        while (j < s.length && /[\d.,+\-=<>()[\]/·×±≤≥≠≈⇒⇔→°%\s]/.test(s[j])) j++;
        xml += makeWRunXml(s.slice(i, j), { ...baseOpts, italic: false });
        i = j; continue;
      }
      if (/[a-zA-ZÀ-ỹ]/.test(ch)) {
        let j = i + 1;
        while (j < s.length && /[a-zA-ZÀ-ỹ]/.test(s[j])) j++;
        const word = s.slice(i, j);
        const prevChar = i > 0 ? s[i - 1] : '';
        const isUnit = (prevChar === ' ' && UNIT_WORDS.has(word)) || (word.length >= 2 && UNIT_WORDS.has(word)) || (word === 'C' && prevChar === '°');
        xml += makeWRunXml(word, { ...baseOpts, italic: !isUnit });
        i = j; continue;
      }
      xml += makeWRunXml(ch, { ...baseOpts, italic: false });
      i++;
    }
    return xml;
  }

  function buildRichRunsFromMixedText(rawText, baseOpts = {}) {
    let text = String(rawText || '');
    text = text.replace(/\$\s+([.,;:!?])/g, '$$$1');
    text = text.replace(/\s+([.,;:!?])(?=\s|$)/g, '$1');

    const parts = text.split(/(\$\$[\s\S]*?\$\$|\$[^$]+?\$)/g);
    let xml = '';
    for (const part of parts) {
      if (!part) continue;
      if ((part.startsWith('$$') && part.endsWith('$$')) || (part.startsWith('$') && part.endsWith('$'))) {
        const inner = part.startsWith('$$') ? part.slice(2, -2) : part.slice(1, -1);
        xml += convertInlineMathToWRuns(inner, baseOpts);
      } else {
        xml += makeWRunXml(part, baseOpts);
      }
    }
    return xml;
  }

  // ===================================================================
  // 2. XÂY DỰNG ĐẦU ĐỀ CHUẨN 40/60 (ĐỦ 17 MÔN) & CHÂN TRANG ĐỨNG
  // ===================================================================
  function extractExamMetadata(body) {
    const children = [...body.childNodes].filter((n) => n.nodeType === 1);
    const meta = {
      dept: 'SỞ GD&ĐT TP. ĐỒNG NAI',
      school: 'TRƯỜNG THPT CHU VĂN AN A',
      pageCount: '04',
      examTitle: 'ĐỀ KIỂM TRA, ĐÁNH GIÁ',
      schoolYear: 'NĂM HỌC 2026 – 2027',
      subjectGrade: 'MÔN: VẬT LÍ – LỚP 12',
      duration: 'Thời gian làm bài: 45 phút, không kể thời gian phát đề',
      examCode: '',
      headerEndIdx: -1
    };

    let foundCode = false, foundHeader = false;
    const scanLimit = Math.min(children.length, 8);

    for (let i = 0; i < scanLimit; i++) {
      const el = children[i];
      const fullTxt = getPlainText(el).replace(/\s+/g, ' ').trim();
      if (!fullTxt) continue;
      if (/^(Cho:|PHẦN\s+[IVX]+|Câu\s+1\b)/i.test(fullTxt)) break;

      const lines = getParagraphLines(el);
      let isHeaderNode = false;

      for (const line of lines) {
        if (/SỞ\s+GD|PHÒNG\s+GD/i.test(line)) {
          meta.dept = line.replace(/TP\.(\S)/g, 'TP. $1').toUpperCase();
          foundHeader = true; isHeaderNode = true;
        } else if (/TRƯỜNG\s+/i.test(line)) {
          meta.school = line.toUpperCase();
          foundHeader = true; isHeaderNode = true;
        } else if (/Đề\s*(thi\s*)?có\s*(\d+)\s*trang/i.test(line)) {
          const m = line.match(/(\d+)/);
          if (m) meta.pageCount = m[1].padStart(2, '0');
          isHeaderNode = true;
        } else if (/KIỂM\s+TRA|ĐỀ\s+THI/i.test(line) && !/Mã đề/i.test(line) && !/đề thi chính thức/i.test(line)) {
          meta.examTitle = line.toUpperCase();
          foundHeader = true; isHeaderNode = true;
        } else if (/NĂM\s+HỌC/i.test(line) && /MÔN\s*:/i.test(line)) {
          const idxM = line.search(/MÔN\s*:/i);
          const yrPart = line.slice(0, idxM).replace(/[—–\-|\s]+$/, '').replace(/\s*-\s*/g, ' – ').trim();
          const subPart = line.slice(idxM).replace(/\s*-\s*/g, ' – ').trim();
          if (yrPart) meta.schoolYear = yrPart.toUpperCase();
          if (subPart) meta.subjectGrade = subPart.toUpperCase();
          isHeaderNode = true;
        } else if (/NĂM\s+HỌC/i.test(line)) {
          meta.schoolYear = line.replace(/\s*-\s*/g, ' – ').toUpperCase();
          isHeaderNode = true;
        } else if (/MÔN\s*:/i.test(line)) {
          meta.subjectGrade = line.replace(/\s*-\s*/g, ' – ').toUpperCase();
          isHeaderNode = true;
        } else if (/Thời\s+gian\s+làm\s+bài/i.test(line)) {
          meta.duration = line
            .replace(/\(\s*không kể thời gian (giao|phát) đề\s*\)/i, ', không kể thời gian phát đề')
            .replace(/\s+,/g, ',');
          isHeaderNode = true;
        } else if (/Mã\s*đề\s*:?\s*([A-Za-z0-9]+)/i.test(line)) {
          const m = line.match(/Mã\s*đề\s*:?\s*([A-Za-z0-9]+)/i);
          if (m) { meta.examCode = m[1].trim(); foundCode = true; }
          isHeaderNode = true;
        } else if (/Họ\s*,?\s*tên\s*(học sinh|thí sinh)/i.test(line) || /Số\s*báo\s*danh/i.test(line)) {
          isHeaderNode = true;
        }
      }
      if (isHeaderNode) meta.headerEndIdx = i;
    }

    if (!foundCode || !foundHeader || meta.headerEndIdx < 0) return null;
    return meta;
  }

  function buildStandardHeaderXml(meta) {
    const noBorders =
      `<w:tblBorders>` +
      `<w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
      `<w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
      `<w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
      `</w:tblBorders>`;
    const cellMar = `<w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="40" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="40" w:type="dxa"/></w:tblCellMar>`;

    const pageBoxP =
      `<w:p><w:pPr><w:pBdr>` +
      `<w:top w:val="single" w:sz="6" w:space="4" w:color="000000"/><w:left w:val="single" w:sz="6" w:space="8" w:color="000000"/>` +
      `<w:bottom w:val="single" w:sz="6" w:space="4" w:color="000000"/><w:right w:val="single" w:sz="6" w:space="8" w:color="000000"/>` +
      `</w:pBdr><w:spacing w:before="100" w:after="40" w:line="240" w:lineRule="auto"/><w:ind w:left="680" w:right="680"/><w:jc w:val="center"/></w:pPr>` +
      makeWRunXml('Đề có ', { sizePt: 11.5 }) +
      `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>` +
      `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr><w:instrText xml:space="preserve"> NUMPAGES \\# "00" </w:instrText></w:r>` +
      `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>` +
      makeWRunXml(meta.pageCount, { sizePt: 11.5 }) +
      `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>` +
      makeWRunXml(' Trang', { sizePt: 11.5 }) + `</w:p>`;

    const schoolDividerP =
      `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr>` +
      `<w:spacing w:before="0" w:after="60" w:line="60" w:lineRule="exact"/><w:ind w:left="760" w:right="760"/></w:pPr></w:p>`;

    const leftCell =
      `<w:tc><w:tcPr><w:tcW w:w="${LEFT_COL_W}" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>` +
      `<w:p><w:pPr><w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${makeWRunXml(meta.dept, { sizePt: 11.5 })}</w:p>` +
      `<w:p><w:pPr><w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${makeWRunXml(meta.school, { sizePt: 11.5, bold: true })}</w:p>` +
      schoolDividerP + pageBoxP + `</w:tc>`;

    const rightCell =
      `<w:tc><w:tcPr><w:tcW w:w="${RIGHT_COL_W}" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>` +
      `<w:p><w:pPr><w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${makeWRunXml(meta.examTitle, { sizePt: 11.5, bold: true })}</w:p>` +
      `<w:p><w:pPr><w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${makeWRunXml(meta.schoolYear, { sizePt: 11.5, bold: true })}</w:p>` +
      `<w:p><w:pPr><w:spacing w:before="0" w:after="30" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${makeWRunXml(meta.subjectGrade, { sizePt: 11.5, bold: true })}</w:p>` +
      `<w:p><w:pPr><w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${makeWRunXml(meta.duration, { sizePt: 11, italic: true })}</w:p>` +
      `<w:p><w:pPr><w:spacing w:before="20" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:right="420"/><w:jc w:val="right"/></w:pPr>${makeWRunXml(`Mã đề: ${meta.examCode}`, { sizePt: 11.5, bold: true })}</w:p>` +
      `</w:tc>`;

    const headerTbl =
      `<w:tbl><w:tblPr><w:tblW w:w="${USABLE_W}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${noBorders}${cellMar}</w:tblPr>` +
      `<w:tblGrid><w:gridCol w:w="${LEFT_COL_W}"/><w:gridCol w:w="${RIGHT_COL_W}"/></w:tblGrid>` +
      `<w:tr>${leftCell}${rightCell}</w:tr></w:tbl>`;

    const studentLineP =
      `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="5" w:color="000000"/></w:pBdr>` +
      `<w:tabs><w:tab w:val="left" w:leader="dot" w:pos="6450"/><w:tab w:val="right" w:leader="dot" w:pos="${USABLE_W}"/></w:tabs>` +
      `<w:spacing w:before="80" w:after="140" w:line="240" w:lineRule="auto"/></w:pPr>` +
      makeWRunXml('Họ, tên thí sinh: ', { sizePt: 11.5 }) +
      `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr><w:tab/></w:r>` +
      makeWRunXml(' Số báo danh: ', { sizePt: 11.5 }) +
      `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr><w:tab/></w:r></w:p>`;

    return headerTbl + studentLineP;
  }

  function buildStandardFooterXml(examCode) {
    const rPr = `<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:color w:val="000000"/></w:rPr>`;
    const fld = (instr, fb) =>
      `<w:r>${rPr}<w:fldChar w:fldCharType="begin"/></w:r>` +
      `<w:r>${rPr}<w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r>` +
      `<w:r>${rPr}<w:fldChar w:fldCharType="separate"/></w:r>` +
      `<w:r>${rPr}<w:t>${fb}</w:t></w:r>` +
      `<w:r>${rPr}<w:fldChar w:fldCharType="end"/></w:r>`;

    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:ftr xmlns:w="${W_NS}" xmlns:r="${R_NS}">` +
      `<w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="6" w:space="4" w:color="000000"/></w:pBdr>` +
      `<w:spacing w:before="40" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="right"/></w:pPr>` +
      `<w:r>${rPr}<w:t xml:space="preserve">${escXml(`Mã đề: ${examCode} – Trang `)}</w:t></w:r>` +
      fld('PAGE', '1') + `<w:r>${rPr}<w:t>/</w:t></w:r>` + fld('NUMPAGES', '4') +
      `</w:p></w:ftr>`
    );
  }

  // ===================================================================
  // 3. IN ĐẬM NHÃN CÂU/Ý AN TOÀN CẢ KHI CÓ OMML & DỌN $...$ CÒN SÓT
  // ===================================================================
  function boldLeadingLabelOnRichPara(doc, pNode) {
    let leadText = '';
    const leadRuns = [];
    for (let ch = pNode.firstChild; ch; ch = ch.nextSibling) {
      if (ch.nodeType !== 1) continue;
      if (ch.localName === 'pPr') continue;
      if (ch.localName !== 'r') break;
      if (ch.getElementsByTagNameNS(W_NS, 'drawing').length || ch.getElementsByTagNameNS(W_NS, 'pict').length) break;
      const t = getPlainText(ch);
      leadText += t;
      leadRuns.push({ r: ch, t });
      if (leadText.length >= 16) break;
    }
    const m = leadText.match(/^(\s*(?:Câu\s+\d+\.|[A-D]\.|[a-d]\)))/i);
    if (!m) return;

    let rem = m[1].length;
    for (const item of leadRuns) {
      if (rem <= 0) break;
      const tNodes = [...item.r.getElementsByTagNameNS(W_NS, 't')];
      if (!tNodes.length) continue;
      const len = item.t.length;
      if (len <= rem) {
        let rPr = item.r.getElementsByTagNameNS(W_NS, 'rPr')[0];
        if (!rPr) { rPr = doc.createElementNS(W_NS, 'w:rPr'); item.r.insertBefore(rPr, item.r.firstChild); }
        if (!rPr.getElementsByTagNameNS(W_NS, 'b')[0]) rPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
        rem -= len;
      } else {
        const firstT = tNodes[0];
        const txt = firstT.textContent || '';
        const head = txt.slice(0, rem);
        const tail = txt.slice(rem);
        const origPr = item.r.getElementsByTagNameNS(W_NS, 'rPr')[0];
        const bRun = doc.createElementNS(W_NS, 'w:r');
        const bPr = origPr ? origPr.cloneNode(true) : doc.createElementNS(W_NS, 'w:rPr');
        if (!bPr.getElementsByTagNameNS(W_NS, 'b')[0]) bPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
        bRun.appendChild(bPr);
        const bT = doc.createElementNS(W_NS, 'w:t');
        bT.setAttribute('xml:space', 'preserve');
        bT.textContent = head;
        bRun.appendChild(bT);
        item.r.parentNode.insertBefore(bRun, item.r);
        firstT.textContent = tail;
        firstT.setAttribute('xml:space', 'preserve');
        rem = 0;
      }
    }
  }

  function convertDollarRunsInRichPara(doc, pNode) {
    const directRuns = [...pNode.childNodes].filter((n) => n.nodeType === 1 && n.localName === 'r');
    for (const r of directRuns) {
      if (r.getElementsByTagNameNS(W_NS, 'drawing').length || r.getElementsByTagNameNS(W_NS, 'pict').length) continue;
      const txt = getPlainText(r);
      if (!/\$[^$]+\$/.test(txt)) continue;
      const rPr = r.getElementsByTagNameNS(W_NS, 'rPr')[0];
      const isBold = !!(rPr && rPr.getElementsByTagNameNS(W_NS, 'b')[0]);
      const isItalic = !!(rPr && rPr.getElementsByTagNameNS(W_NS, 'i')[0]);
      const newNodes = parseFragment(doc, buildRichRunsFromMixedText(txt, { sizePt: 12, bold: isBold, italic: isItalic }));
      if (newNodes.length && r.parentNode) {
        newNodes.forEach((nn) => r.parentNode.insertBefore(nn, r));
        r.parentNode.removeChild(r);
      }
    }
  }

  function estimateDisplayLen(rawText) {
    let s = replaceLatexSymbols(rawText || '');
    const hasStackedFrac = /\\d?frac\b/.test(s);
    s = s.replace(/\$\$/g, '').replace(/\$/g, '');
    s = s.replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a, b) => (a.length > b.length ? a : b));
    s = s.replace(/\\sqrt(?:\[[^\]]*\])?\{([^{}]*)\}/g, '$1xx');
    s = s.replace(/[{}^_\\]/g, '').replace(/\s+/g, ' ').trim();
    return { len: s.length + (hasStackedFrac ? 4 : 0), hasStackedFrac };
  }

  function rebuildParagraphWithFormattedContent(doc, pNode, prefixBold, restText, pPrExtraXml = '', baseOpts = {}) {
    const newP =
      `<w:p><w:pPr><w:spacing w:before="${baseOpts.before ?? 40}" w:after="${baseOpts.after ?? 60}" w:line="260" w:lineRule="auto"/>${pPrExtraXml}</w:pPr>` +
      (prefixBold ? makeWRunXml(prefixBold, { sizePt: baseOpts.sizePt || 12, bold: true }) : '') +
      buildRichRunsFromMixedText(restText, { sizePt: baseOpts.sizePt || 12, bold: !!baseOpts.bold, italic: !!baseOpts.italic }) +
      `</w:p>`;
    const nodes = parseFragment(doc, newP);
    if (nodes.length === 1 && pNode.parentNode) {
      pNode.parentNode.replaceChild(nodes[0], pNode);
      return nodes[0];
    }
    return pNode;
  }

  function buildTabbedOptionLineXml(items, tabPositions) {
    const tabsXml = tabPositions.length
      ? `<w:tabs>${tabPositions.map((pos) => `<w:tab w:val="left" w:pos="${pos}"/>`).join('')}</w:tabs>` : '';
    const tabRun = `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr><w:tab/></w:r>`;
    const runs = items.map((it, idx) =>
      (idx > 0 ? tabRun : '') +
      makeWRunXml(it.label + ' ', { sizePt: 12, bold: true }) +
      buildRichRunsFromMixedText(it.body, { sizePt: 12 })
    ).join('');
    return `<w:p><w:pPr>${tabsXml}<w:spacing w:before="20" w:after="50" w:line="260" w:lineRule="auto"/></w:pPr>${runs}</w:p>`;
  }

  function formatBodyParagraphsAndOptions(doc, body, startAfterNode) {
    const allChildren = [...body.childNodes].filter((n) => n.nodeType === 1);
    let startIdx = 0;
    if (startAfterNode) {
      const idx = allChildren.indexOf(startAfterNode);
      if (idx >= 0) startIdx = idx + 1;
    }

    let i = startIdx;
    while (i < allChildren.length) {
      const p0 = allChildren[i];

      // Giữ nguyên các bảng biểu (bảng phương án 4/2 cột, bảng số liệu, bảng Phần IV Tự luận)
      // nhưng vẫn in đậm nhãn & dọn $...$ an toàn bên trong ô bảng
      if (p0.localName === 'tbl') {
        const cellParas = [...p0.getElementsByTagNameNS(W_NS, 'p')];
        cellParas.forEach((cp) => {
          boldLeadingLabelOnRichPara(doc, cp);
          convertDollarRunsInRichPara(doc, cp);
        });
        i++; continue;
      }

      if (p0.localName === 'p' && !hasProtectedRichContent(p0)) {
        const m0 = getPlainText(p0).trim().match(/^(A\.)\s*(.*)$/);
        if (m0 && i + 3 < allChildren.length) {
          const [p1, p2, p3] = [allChildren[i + 1], allChildren[i + 2], allChildren[i + 3]];
          if ([p1, p2, p3].every((px) => px.localName === 'p' && !hasProtectedRichContent(px))) {
            const m1 = getPlainText(p1).trim().match(/^(B\.)\s*(.*)$/);
            const m2 = getPlainText(p2).trim().match(/^(C\.)\s*(.*)$/);
            const m3 = getPlainText(p3).trim().match(/^(D\.)\s*(.*)$/);
            if (m1 && m2 && m3) {
              const items = [
                { label: 'A.', body: m0[2] }, { label: 'B.', body: m1[2] },
                { label: 'C.', body: m2[2] }, { label: 'D.', body: m3[2] }
              ];
              let maxLen = 0, anyFrac = false;
              items.forEach((it) => {
                const st = estimateDisplayLen(it.body);
                if (st.len > maxLen) maxLen = st.len;
                if (st.hasStackedFrac) anyFrac = true;
              });

              let repXml = '';
              if (maxLen <= 16 && !anyFrac) repXml = buildTabbedOptionLineXml(items, [2510, 5020, 7530]);
              else if (maxLen <= 38) repXml = buildTabbedOptionLineXml([items[0], items[1]], [5020]) + buildTabbedOptionLineXml([items[2], items[3]], [5020]);
              else {
                repXml = items.map((it) =>
                  `<w:p><w:pPr><w:ind w:left="360" w:hanging="360"/><w:spacing w:before="20" w:after="40" w:line="260" w:lineRule="auto"/></w:pPr>` +
                  makeWRunXml(it.label + ' ', { sizePt: 12, bold: true }) + buildRichRunsFromMixedText(it.body, { sizePt: 12 }) + `</w:p>`
                ).join('');
              }
              const newNodes = parseFragment(doc, repXml);
              if (newNodes.length > 0 && p0.parentNode) {
                newNodes.forEach((nn) => p0.parentNode.insertBefore(nn, p0));
                [p0, p1, p2, p3].forEach((old) => { if (old.parentNode) old.parentNode.removeChild(old); });
              }
              i += 4; continue;
            }
          }
        }
      }

      if (p0.localName === 'p') {
        if (hasProtectedRichContent(p0)) {
          boldLeadingLabelOnRichPara(doc, p0);
          convertDollarRunsInRichPara(doc, p0);
        } else {
          const trimmed = getPlainText(p0).trim();
          if (trimmed) {
            if (/^PHẦN\s+[IVX]+\b/i.test(trimmed)) {
              rebuildParagraphWithFormattedContent(doc, p0, '', trimmed, '<w:keepNext/>', { sizePt: 12, bold: true, before: 120, after: 60 });
            } else if (/^(Câu\s+\d+\.)\s*(.*)$/i.test(trimmed)) {
              const m = trimmed.match(/^(Câu\s+\d+\.)\s*(.*)$/i);
              rebuildParagraphWithFormattedContent(doc, p0, m[1] + ' ', m[2], '<w:keepNext/>', { sizePt: 12, before: 80, after: 40 });
            } else if (/^([a-d]\))\s*(.*)$/.test(trimmed)) {
              const m = trimmed.match(/^([a-d]\))\s*(.*)$/);
              rebuildParagraphWithFormattedContent(doc, p0, m[1] + ' ', m[2], '<w:ind w:left="480" w:hanging="300"/>', { sizePt: 12, before: 20, after: 40 });
            } else if (/^([A-D]\.)\s*(.*)$/.test(trimmed)) {
              const m = trimmed.match(/^([A-D]\.)\s*(.*)$/);
              rebuildParagraphWithFormattedContent(doc, p0, m[1] + ' ', m[2], '<w:ind w:left="360" w:hanging="360"/>', { sizePt: 12, before: 20, after: 40 });
            } else if (/\$[^$]+\$/.test(trimmed)) {
              const isItalicNote = /^Cho\s*:/i.test(trimmed);
              rebuildParagraphWithFormattedContent(doc, p0, '', trimmed, '', { sizePt: 12, italic: isItalicNote, before: 30, after: 50 });
            }
          }
        }
      }
      i++;
    }
  }

  // ===================================================================
  // 4. GẮN FOOTER & ĐỒNG BỘ SECTPR / RELS / CONTENT_TYPES AN TOÀN
  // ===================================================================
  async function attachCleanFooterAndMargins(zip, doc, examCode) {
    const docEl = doc.documentElement;
    if (!docEl.getAttribute('xmlns:r')) docEl.setAttribute('xmlns:r', R_NS);
    if (!docEl.getAttribute('xmlns:m')) docEl.setAttribute('xmlns:m', M_NS);

    const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
    if (!body) return;

    zip.file('word/footer1.xml', buildStandardFooterXml(examCode));

    const ctEntry = zip.file('[Content_Types].xml');
    if (ctEntry) {
      const ctDoc = new DOMParser().parseFromString(await ctEntry.async('string'), 'application/xml');
      if (ctDoc.getElementsByTagName('parsererror').length === 0) {
        const hasFtr = [...ctDoc.getElementsByTagName('Override')].some((o) => o.getAttribute('PartName') === '/word/footer1.xml');
        if (!hasFtr) {
          const ov = ctDoc.createElementNS(CT_NS, 'Override');
          ov.setAttribute('PartName', '/word/footer1.xml');
          ov.setAttribute('ContentType', 'application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml');
          ctDoc.documentElement.appendChild(ov);
          zip.file('[Content_Types].xml', new XMLSerializer().serializeToString(ctDoc));
        }
      }
    }

    let footerRelId = 'rIdV4Footer1';
    const relsPath = 'word/_rels/document.xml.rels';
    const relsEntry = zip.file(relsPath);
    if (relsEntry) {
      const relsDoc = new DOMParser().parseFromString(await relsEntry.async('string'), 'application/xml');
      if (relsDoc.getElementsByTagName('parsererror').length === 0) {
        const rels = [...relsDoc.getElementsByTagName('Relationship')];
        const existing = rels.find((r) => (r.getAttribute('Target') || '').replace(/^\/?word\//, '') === 'footer1.xml');
        if (existing) footerRelId = existing.getAttribute('Id');
        else {
          const used = new Set(rels.map((r) => r.getAttribute('Id')));
          while (used.has(footerRelId)) footerRelId += 'x';
          const rel = relsDoc.createElementNS(REL_NS, 'Relationship');
          rel.setAttribute('Id', footerRelId);
          rel.setAttribute('Type', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer');
          rel.setAttribute('Target', 'footer1.xml');
          relsDoc.documentElement.appendChild(rel);
          zip.file(relsPath, new XMLSerializer().serializeToString(relsDoc));
        }
      }
    } else {
      zip.file(relsPath, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${REL_NS}"><Relationship Id="${footerRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`);
    }

    let sectPr = [...body.childNodes].find((n) => n.nodeType === 1 && n.localName === 'sectPr');
    if (!sectPr) { sectPr = doc.createElementNS(W_NS, 'w:sectPr'); body.appendChild(sectPr); }
    [...sectPr.childNodes].filter((n) => n.nodeType === 1 && n.localName === 'footerReference').forEach((n) => sectPr.removeChild(n));

    const ftrRef = parseFragment(doc, `<w:footerReference w:type="default" r:id="${escXml(footerRelId)}"/>`)[0];
    if (ftrRef) sectPr.insertBefore(ftrRef, sectPr.firstChild);

    let pgSz = [...sectPr.childNodes].find((n) => n.nodeType === 1 && n.localName === 'pgSz');
    if (!pgSz) { pgSz = doc.createElementNS(W_NS, 'w:pgSz'); sectPr.appendChild(pgSz); }
    pgSz.setAttributeNS(W_NS, 'w:w', '11906'); pgSz.setAttributeNS(W_NS, 'w:h', '16838');

    let pgMar = [...sectPr.childNodes].find((n) => n.nodeType === 1 && n.localName === 'pgMar');
    if (!pgMar) { pgMar = doc.createElementNS(W_NS, 'w:pgMar'); sectPr.appendChild(pgMar); }
    pgMar.setAttributeNS(W_NS, 'w:top', '850'); pgMar.setAttributeNS(W_NS, 'w:right', '850');
    pgMar.setAttributeNS(W_NS, 'w:bottom', '850'); pgMar.setAttributeNS(W_NS, 'w:left', '1020');
    pgMar.setAttributeNS(W_NS, 'w:header', '450'); pgMar.setAttributeNS(W_NS, 'w:footer', '450');
  }

  // ===================================================================
  // 5. HOOK JSZIP TỰ ĐỘNG CHUẨN HÓA FILE ĐỀ THI WORD
  // ===================================================================
  async function upgradeExamDocxZip(zip) {
    const docEntry = zip.file('word/document.xml');
    if (!docEntry) return false;
    const xmlStr = await docEntry.async('string');
    if (!xmlStr) return false;

    if (/ĐÁP\s+ÁN\s+VÀ\s+HƯỚNG\s+DẪN\s+CHẤM|BẢNG\s+ĐÁP\s+ÁN|ĐỀ\s+KIỂM\s+TRA\s+MẪU/i.test(xmlStr.slice(0, 6000))) {
      return false;
    }

    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length > 0) return false;
    const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
    if (!body) return false;

    const meta = extractExamMetadata(body);
    if (!meta) return false;

    const bodyChildren = [...body.childNodes].filter((n) => n.nodeType === 1);
    const nodesToRemove = bodyChildren.slice(0, meta.headerEndIdx + 1);
    const anchorAfter = bodyChildren[meta.headerEndIdx + 1] || null;

    const newHeaderNodes = parseFragment(doc, buildStandardHeaderXml(meta));
    let lastHeader = null;
    if (newHeaderNodes.length > 0) {
      newHeaderNodes.forEach((n) => { body.insertBefore(n, anchorAfter); lastHeader = n; });
      nodesToRemove.forEach((old) => { if (old.parentNode) old.parentNode.removeChild(old); });
    }

    formatBodyParagraphsAndOptions(doc, body, lastHeader);
    await attachCleanFooterAndMargins(zip, doc, meta.examCode);

    zip.file('word/document.xml', new XMLSerializer().serializeToString(doc));
    return true;
  }

  function hookJSZip() {
    if (typeof window.JSZip === 'undefined' || !window.JSZip.prototype) return false;
    if (window.JSZip.prototype.generateAsync.__v35ExamPatched) return true;

    const origGen = window.JSZip.prototype.generateAsync;
    const wrappedGen = async function () {
      if (!this.__v35ExamDone && this.file && this.file('word/document.xml')) {
        this.__v35ExamDone = true;
        try { await upgradeExamDocxZip(this); } catch (err) { console.warn('[v35-docx-exam]', err); }
      }
      return origGen.apply(this, arguments);
    };
    wrappedGen.__v35ExamPatched = true;
    window.JSZip.prototype.generateAsync = wrappedGen;
    return true;
  }

  if (!hookJSZip()) {
    const iv = setInterval(() => { if (hookJSZip()) clearInterval(iv); }, 250);
    setTimeout(() => clearInterval(iv), 15000);
  }

  window.NP_V35_DOCX_EXAM = {
    __loaded: true,
    version: '4.0',
    upgradeExamDocxZip,
    buildRichRunsFromMixedText,
    convertMathInnerToOmml
  };
})();
