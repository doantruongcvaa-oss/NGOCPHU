// =====================================================================
// THẦY PHÚ VẬT LÝ — v35-docx-exam.js (GIAI ĐOẠN 3.1)
// Chuẩn hóa file Word (.docx) Đề thi khi trộn đề (OOXML chuẩn Khảo thí):
// 1. Đầu đề 40% - 60% không nhảy dòng; khung "Đề có XX Trang" dùng pBdr
//    (không lồng bảng); Mã đề in đậm không đóng khung; Họ tên - SBD 1 dòng
//    dùng Tab Leader + đường kẻ ngang tách biệt.
// 2. Chân trang có đường kẻ ngang trên + "Mã đề: XXXX – Trang X/Y" chữ đứng.
// 3. Chuyển mã LaTeX $...$ còn sót sang công thức OMML / định dạng chuẩn
//    Vật lí (chỉ số trên/dưới thật, đơn vị SI đứng, đại lượng nghiêng).
// 4. In đậm Câu X., A./B./C./D., a)/b)/c)/d) & Căn Tab linh động 4/2/1 cột.
// =====================================================================

(function () {
  if (window.NP_V35_DOCX_EXAM && window.NP_V35_DOCX_EXAM.__loaded) return;

  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const M_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
  const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const CT_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';

  // Khổ giấy A4 (11906 x 16838 twips), lề Trái 1.8cm (1020), Phải 1.5cm (850)
  // => Bề rộng khả dụng chính xác: 10036 twips (~17.7 cm)
  const USABLE_W = 10036;
  const LEFT_COL_W = 3980;
  const RIGHT_COL_W = USABLE_W - LEFT_COL_W; // 6056 twips — không bao giờ nhảy dòng thời gian

  function escXml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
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
    return pNodes
      .map((p) => getPlainText(p).replace(/\s+/g, ' ').trim())
      .filter(Boolean);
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
  // 1. BỘ CHUYỂN MÃ LATEX $...$ SANG WORD RUNS / OMML CHUẨN VẬT LÍ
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

  // Nhận diện các đơn vị vật lí SI phổ biến (luôn in đứng)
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

  // Đọc cặp ngoặc nhọn cân bằng { ... } tại vị trí startIdx
  function readBraceGroup(str, startIdx) {
    let i = startIdx;
    while (i < str.length && str[i] === ' ') i++;
    if (str[i] !== '{') {
      return { content: str[i] || '', nextIdx: i + 1 };
    }
    let depth = 0;
    let start = i + 1;
    for (let j = i; j < str.length; j++) {
      if (str[j] === '{') depth++;
      else if (str[j] === '}') {
        depth--;
        if (depth === 0) return { content: str.slice(start, j), nextIdx: j + 1 };
      }
    }
    return { content: str.slice(start), nextIdx: str.length };
  }

  function convertMathInnerToOmml(expr) {
    let s = replaceLatexSymbols(expr).trim();
    let out = '';
    let i = 0;
    while (i < s.length) {
      if (s.startsWith('\\dfrac', i) || s.startsWith('\\frac', i)) {
        const cmdLen = s.startsWith('\\dfrac', i) ? 6 : 5;
        const num = readBraceGroup(s, i + cmdLen);
        const den = readBraceGroup(s, num.nextIdx);
        out += `<m:f><m:num>${convertMathInnerToOmml(num.content)}</m:num><m:den>${convertMathInnerToOmml(den.content)}</m:den></m:f>`;
        i = den.nextIdx;
        continue;
      }
      if (s.startsWith('\\sqrt', i)) {
        const arg = readBraceGroup(s, i + 5);
        out += `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${convertMathInnerToOmml(arg.content)}</m:e></m:rad>`;
        i = arg.nextIdx;
        continue;
      }
      // Ký tự thường đến lệnh tiếp theo
      let j = i + 1;
      while (j < s.length && !s.startsWith('\\frac', j) && !s.startsWith('\\dfrac', j) && !s.startsWith('\\sqrt', j)) {
        j++;
      }
      const chunk = s.slice(i, j).replace(/[{}]/g, '');
      if (chunk) out += makeOmmlRun(chunk, /[a-zA-Z]/.test(chunk) && chunk.length <= 2);
      i = j;
    }
    return out || makeOmmlRun(s, false);
  }

  // Kiểm tra chuỗi toán học có phải là biểu thức đơn vị SI (VD: J/kg, J/(kg·K), W/kg) hay không
  function isPureUnitExpression(s) {
    const cleaned = s.replace(/\s+/g, '');
    if (!/[a-zA-Z]/.test(cleaned)) return false;
    if (/[=<>]/.test(cleaned)) return false;
    if (!/[\/·*]/.test(cleaned)) return false;
    const tokens = cleaned.split(/[\/·*()\-+0-9.,]+/).filter(Boolean);
    return tokens.length > 0 && tokens.every((t) => UNIT_WORDS.has(t));
  }

  // Chuyển đoạn toán inline (không chứa \frac/\sqrt) sang các Word runs chuẩn (nghiêng biến, đứng số/đơn vị, chỉ số trên/dưới thật)
  function convertInlineMathToWRuns(mathExpr, baseOpts = {}) {
    const s = replaceLatexSymbols(mathExpr).trim();
    if (!s) return '';

    // Nếu chứa phân số hoặc căn -> xuất công thức OMML gốc của Word
    if (/\\d?frac\b|\\sqrt\b/.test(s)) {
      return `<m:oMath>${convertMathInnerToOmml(s)}</m:oMath>`;
    }

    // Nếu là biểu thức đơn vị thuần túy (VD: J/kg, W/kg, J/(kg·K)) -> in đứng toàn bộ
    if (isPureUnitExpression(s)) {
      return makeWRunXml(s.replace(/[{}]/g, ''), { ...baseOpts, italic: false });
    }

    let xml = '';
    let i = 0;
    while (i < s.length) {
      const ch = s[i];

      // Bỏ dấu ngoặc nhóm LaTeX rỗng ở mức ngoài
      if (ch === '{' || ch === '}') {
        i++;
        continue;
      }

      // Chỉ số trên ^ và chỉ số dưới _
      if (ch === '^' || ch === '_') {
        const align = ch === '^' ? 'superscript' : 'subscript';
        const grp = readBraceGroup(s, i + 1);
        const inner = replaceLatexSymbols(grp.content).replace(/[{}]/g, '');
        if (inner) {
          xml += makeWRunXml(inner, { ...baseOpts, italic: false, vertAlign: align });
        }
        i = grp.nextIdx;
        continue;
      }

      // Số, dấu câu, toán tử, khoảng trắng -> in đứng
      if (/[\d.,+\-=<>()[\]/·×±≤≥≠≈⇒⇔→°%\s]/.test(ch)) {
        let j = i + 1;
        while (j < s.length && /[\d.,+\-=<>()[\]/·×±≤≥≠≈⇒⇔→°%\s]/.test(s[j])) j++;
        xml += makeWRunXml(s.slice(i, j), { ...baseOpts, italic: false });
        i = j;
        continue;
      }

      // Chuỗi chữ cái Latin
      if (/[a-zA-ZÀ-ỹ]/.test(ch)) {
        let j = i + 1;
        while (j < s.length && /[a-zA-ZÀ-ỹ]/.test(s[j])) j++;
        const word = s.slice(i, j);
        // Đơn vị đứng ngay sau số hoặc thuộc bảng đơn vị dài >= 2 ký tự (kg, mol, Pa, Hz...) -> in đứng
        const prevChar = i > 0 ? s[i - 1] : '';
        const isUnitAfterSpace = prevChar === ' ' && UNIT_WORDS.has(word);
        const isMultiUnit = word.length >= 2 && UNIT_WORDS.has(word);
        const isUnit = isUnitAfterSpace || isMultiUnit || word === 'C' && prevChar === '°';
        xml += makeWRunXml(word, { ...baseOpts, italic: !isUnit });
        i = j;
        continue;
      }

      // Ký tự Hy Lạp hoặc ký hiệu khác
      xml += makeWRunXml(ch, { ...baseOpts, italic: false });
      i++;
    }
    return xml;
  }

  // Chuyển cả đoạn văn có lẫn chữ thường và $...$ sang XML runs sạch (xóa dấu $ và xóa cách thừa trước dấu chấm)
  function buildRichRunsFromMixedText(rawText, baseOpts = {}) {
    let text = String(rawText || '');
    // Dọn khoảng trắng thừa giữa dấu $ đóng và dấu chấm/phẩy: "$J/K$ ." -> "$J/K$."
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
  // 2. XÂY DỰNG ĐẦU ĐỀ CHUẨN 40/60 (KHÔNG NHẢY DÒNG) & CHÂN TRANG ĐỨNG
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

    let foundCode = false;
    let foundHeader = false;
    const scanLimit = Math.min(children.length, 8);

    for (let i = 0; i < scanLimit; i++) {
      const el = children[i];
      const fullTxt = getPlainText(el).replace(/\s+/g, ' ').trim();
      if (!fullTxt) continue;

      // Dừng khi đã chạm phần nội dung đề
      if (/^(Cho:|PHẦN\s+[IVX]+|Câu\s+1\b)/i.test(fullTxt)) break;

      const lines = getParagraphLines(el);
      let isHeaderNode = false;

      for (const line of lines) {
        if (/SỞ\s+GD|PHÒNG\s+GD/i.test(line)) {
          meta.dept = line.replace(/TP\.(\S)/g, 'TP. $1').toUpperCase();
          foundHeader = true;
          isHeaderNode = true;
        } else if (/TRƯỜNG\s+/i.test(line)) {
          meta.school = line.toUpperCase();
          foundHeader = true;
          isHeaderNode = true;
        } else if (/Đề\s*(thi\s*)?có\s*(\d+)\s*trang/i.test(line)) {
          const m = line.match(/(\d+)/);
          if (m) meta.pageCount = m[1].padStart(2, '0');
          isHeaderNode = true;
        } else if (/KIỂM\s+TRA|ĐỀ\s+THI/i.test(line) && !/Mã đề/i.test(line)) {
          meta.examTitle = line.toUpperCase();
          foundHeader = true;
          isHeaderNode = true;
        } else if (/NĂM\s+HỌC/i.test(line)) {
          meta.schoolYear = line.replace(/\s*-\s*/g, ' – ').toUpperCase();
          isHeaderNode = true;
        } else if (/MÔN\s*:/i.test(line)) {
          meta.subjectGrade = line.replace(/\s*-\s*/g, ' – ').toUpperCase();
          isHeaderNode = true;
        } else if (/Thời\s+gian\s+làm\s+bài/i.test(line)) {
          // Chuẩn hóa bỏ ngoặc đơn rườm rà nếu quá dài để vừa khít 1 dòng như mẫu
          meta.duration = line
            .replace(/\(\s*không kể thời gian (giao|phát) đề\s*\)/i, ', không kể thời gian phát đề')
            .replace(/\s+,/g, ',');
          isHeaderNode = true;
        } else if (/Mã\s*đề\s*:?\s*([A-Za-z0-9]+)/i.test(line)) {
          const m = line.match(/Mã\s*đề\s*:?\s*([A-Za-z0-9]+)/i);
          if (m) {
            meta.examCode = m[1].trim();
            foundCode = true;
          }
          isHeaderNode = true;
        } else if (/Họ\s*,?\s*tên\s*(học sinh|thí sinh)/i.test(line) || /Số\s*báo\s*danh/i.test(line)) {
          isHeaderNode = true;
        }
      }

      if (isHeaderNode) {
        meta.headerEndIdx = i;
      }
    }

    if (!foundCode || !foundHeader || meta.headerEndIdx < 0) return null;
    return meta;
  }

  function buildStandardHeaderXml(meta) {
    const noBorders =
      `<w:tblBorders>` +
      `<w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
      `<w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
      `<w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
      `<w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
      `<w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
      `<w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
      `</w:tblBorders>`;

    const cellMar =
      `<w:tblCellMar>` +
      `<w:top w:w="0" w:type="dxa"/><w:left w:w="40" w:type="dxa"/>` +
      `<w:bottom w:w="0" w:type="dxa"/><w:right w:w="40" w:type="dxa"/>` +
      `</w:tblCellMar>`;

    // Khung "Đề có 04 Trang" dùng Paragraph Border (pBdr) thuần — KHÔNG dùng bảng lồng
    const pageBoxP =
      `<w:p>` +
      `<w:pPr>` +
      `<w:pBdr>` +
      `<w:top w:val="single" w:sz="6" w:space="4" w:color="000000"/>` +
      `<w:left w:val="single" w:sz="6" w:space="8" w:color="000000"/>` +
      `<w:bottom w:val="single" w:sz="6" w:space="4" w:color="000000"/>` +
      `<w:right w:val="single" w:sz="6" w:space="8" w:color="000000"/>` +
      `</w:pBdr>` +
      `<w:spacing w:before="100" w:after="40" w:line="240" w:lineRule="auto"/>` +
      `<w:ind w:left="680" w:right="680"/>` +
      `<w:jc w:val="center"/>` +
      `</w:pPr>` +
      makeWRunXml('Đề có ', { sizePt: 11.5 }) +
      `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>` +
      `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr><w:instrText xml:space="preserve"> NUMPAGES \\# "00" </w:instrText></w:r>` +
      `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>` +
      makeWRunXml(meta.pageCount, { sizePt: 11.5 }) +
      `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>` +
      makeWRunXml(' Trang', { sizePt: 11.5 }) +
      `</w:p>`;

    // Đường gạch ngang mảnh gọn dưới tên trường (dùng pBdr thay vì dấu gạch dưới _____)
    const schoolDividerP =
      `<w:p>` +
      `<w:pPr>` +
      `<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr>` +
      `<w:spacing w:before="0" w:after="60" w:line="60" w:lineRule="exact"/>` +
      `<w:ind w:left="760" w:right="760"/>` +
      `</w:pPr>` +
      `</w:p>`;

    const leftCell =
      `<w:tc>` +
      `<w:tcPr><w:tcW w:w="${LEFT_COL_W}" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>` +
      `<w:p><w:pPr><w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${makeWRunXml(meta.dept, { sizePt: 11.5 })}</w:p>` +
      `<w:p><w:pPr><w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${makeWRunXml(meta.school, { sizePt: 11.5, bold: true })}</w:p>` +
      schoolDividerP +
      pageBoxP +
      `</w:tc>`;

    // Cột phải 60%: Đề kiểm tra + Năm học + Môn + Thời gian (1 dòng) + Mã đề in đậm không khung
    const rightCell =
      `<w:tc>` +
      `<w:tcPr><w:tcW w:w="${RIGHT_COL_W}" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>` +
      `<w:p><w:pPr><w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${makeWRunXml(meta.examTitle, { sizePt: 11.5, bold: true })}</w:p>` +
      `<w:p><w:pPr><w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${makeWRunXml(meta.schoolYear, { sizePt: 11.5, bold: true })}</w:p>` +
      `<w:p><w:pPr><w:spacing w:before="0" w:after="30" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${makeWRunXml(meta.subjectGrade, { sizePt: 11.5, bold: true })}</w:p>` +
      `<w:p><w:pPr><w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${makeWRunXml(meta.duration, { sizePt: 11, italic: true })}</w:p>` +
      `<w:p><w:pPr><w:spacing w:before="20" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:right="420"/><w:jc w:val="right"/></w:pPr>${makeWRunXml(`Mã đề: ${meta.examCode}`, { sizePt: 11.5, bold: true })}</w:p>` +
      `</w:tc>`;

    const headerTbl =
      `<w:tbl>` +
      `<w:tblPr>` +
      `<w:tblW w:w="${USABLE_W}" w:type="dxa"/>` +
      `<w:tblLayout w:type="fixed"/>` +
      noBorders +
      cellMar +
      `</w:tblPr>` +
      `<w:tblGrid><w:gridCol w:w="${LEFT_COL_W}"/><w:gridCol w:w="${RIGHT_COL_W}"/></w:tblGrid>` +
      `<w:tr>${leftCell}${rightCell}</w:tr>` +
      `</w:tbl>`;

    // Dòng Họ, tên thí sinh & Số báo danh nằm TRỌN 1 DÒNG bằng Tab Leader + đường kẻ ngang tách biệt bên dưới
    const studentLineP =
      `<w:p>` +
      `<w:pPr>` +
      `<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="5" w:color="000000"/></w:pBdr>` +
      `<w:tabs>` +
      `<w:tab w:val="left" w:leader="dot" w:pos="6450"/>` +
      `<w:tab w:val="right" w:leader="dot" w:pos="${USABLE_W}"/>` +
      `</w:tabs>` +
      `<w:spacing w:before="80" w:after="140" w:line="240" w:lineRule="auto"/>` +
      `</w:pPr>` +
      makeWRunXml('Họ, tên thí sinh: ', { sizePt: 11.5 }) +
      `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr><w:tab/></w:r>` +
      makeWRunXml(' Số báo danh: ', { sizePt: 11.5 }) +
      `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr><w:tab/></w:r>` +
      `</w:p>`;

    return headerTbl + studentLineP;
  }

  function buildStandardFooterXml(examCode) {
    const rPr = `<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:color w:val="000000"/></w:rPr>`;
    const fld = (instr, fallback) =>
      `<w:r>${rPr}<w:fldChar w:fldCharType="begin"/></w:r>` +
      `<w:r>${rPr}<w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r>` +
      `<w:r>${rPr}<w:fldChar w:fldCharType="separate"/></w:r>` +
      `<w:r>${rPr}<w:t>${fallback}</w:t></w:r>` +
      `<w:r>${rPr}<w:fldChar w:fldCharType="end"/></w:r>`;

    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:ftr xmlns:w="${W_NS}" xmlns:r="${R_NS}">` +
      `<w:p>` +
      `<w:pPr>` +
      `<w:pBdr><w:top w:val="single" w:sz="6" w:space="4" w:color="000000"/></w:pBdr>` +
      `<w:spacing w:before="40" w:after="0" w:line="240" w:lineRule="auto"/>` +
      `<w:jc w:val="right"/>` +
      `</w:pPr>` +
      `<w:r>${rPr}<w:t xml:space="preserve">${escXml(`Mã đề: ${examCode} – Trang `)}</w:t></w:r>` +
      fld('PAGE', '1') +
      `<w:r>${rPr}<w:t>/</w:t></w:r>` +
      fld('NUMPAGES', '4') +
      `</w:p>` +
      `</w:ftr>`
    );
  }

  // ===================================================================
  // 3. CHUẨN HÓA NỘI DUNG CÂU HỎI & CĂN TAB ĐÁP ÁN LINH ĐỘNG (4 / 2 / 1)
  // ===================================================================
  function estimateDisplayLen(rawText) {
    let s = replaceLatexSymbols(rawText || '');
    const hasStackedFrac = /\\d?frac\b/.test(s);
    s = s.replace(/\$\$/g, '').replace(/\$/g, '');
    s = s.replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a, b) => (a.length > b.length ? a : b));
    s = s.replace(/\\sqrt\{([^{}]*)\}/g, '$1xx');
    s = s.replace(/[{}^_\\]/g, '').replace(/\s+/g, ' ').trim();
    return { len: s.length + (hasStackedFrac ? 4 : 0), hasStackedFrac };
  }

  function rebuildParagraphWithFormattedContent(doc, pNode, prefixBold, restText, pPrExtraXml = '', baseOpts = {}) {
    const newP =
      `<w:p>` +
      `<w:pPr>` +
      `<w:spacing w:before="${baseOpts.before ?? 40}" w:after="${baseOpts.after ?? 60}" w:line="260" w:lineRule="auto"/>` +
      pPrExtraXml +
      `</w:pPr>` +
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
      ? `<w:tabs>${tabPositions.map((pos) => `<w:tab w:val="left" w:pos="${pos}"/>`).join('')}</w:tabs>`
      : '';
    const tabRun = `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr><w:tab/></w:r>`;

    const runs = items
      .map((it, idx) => {
        const prefix = idx > 0 ? tabRun : '';
        return (
          prefix +
          makeWRunXml(it.label + ' ', { sizePt: 12, bold: true }) +
          buildRichRunsFromMixedText(it.body, { sizePt: 12 })
        );
      })
      .join('');

    return (
      `<w:p>` +
      `<w:pPr>${tabsXml}<w:spacing w:before="20" w:after="50" w:line="260" w:lineRule="auto"/></w:pPr>` +
      runs +
      `</w:p>`
    );
  }

  function formatBodyParagraphsAndOptions(doc, body, startAfterNode) {
    const allChildren = [...body.childNodes].filter((n) => n.nodeType === 1);
    let startIdx = 0;
    if (startAfterNode) {
      const idx = allChildren.indexOf(startAfterNode);
      if (idx >= 0) startIdx = idx + 1;
    }

    // Bước A: Gom nhóm 4 đoạn đáp án A. / B. / C. / D. liên tiếp để căn Tab linh động 4 / 2 / 1 cột
    let i = startIdx;
    while (i < allChildren.length) {
      const p0 = allChildren[i];
      if (p0.localName === 'p' && !hasProtectedRichContent(p0)) {
        const m0 = getPlainText(p0).trim().match(/^(A\.)\s*(.*)$/);
        if (m0 && i + 3 < allChildren.length) {
          const p1 = allChildren[i + 1];
          const p2 = allChildren[i + 2];
          const p3 = allChildren[i + 3];
          if (
            p1.localName === 'p' && !hasProtectedRichContent(p1) &&
            p2.localName === 'p' && !hasProtectedRichContent(p2) &&
            p3.localName === 'p' && !hasProtectedRichContent(p3)
          ) {
            const m1 = getPlainText(p1).trim().match(/^(B\.)\s*(.*)$/);
            const m2 = getPlainText(p2).trim().match(/^(C\.)\s*(.*)$/);
            const m3 = getPlainText(p3).trim().match(/^(D\.)\s*(.*)$/);
            if (m1 && m2 && m3) {
              const items = [
                { label: 'A.', body: m0[2] },
                { label: 'B.', body: m1[2] },
                { label: 'C.', body: m2[2] },
                { label: 'D.', body: m3[2] }
              ];
              let maxLen = 0;
              let anyFrac = false;
              items.forEach((it) => {
                const st = estimateDisplayLen(it.body);
                if (st.len > maxLen) maxLen = st.len;
                if (st.hasStackedFrac) anyFrac = true;
              });

              let replacementXml = '';
              if (maxLen <= 16 && !anyFrac) {
                // 4 đáp án trên 1 dòng (chia đều 4 cột Tab)
                replacementXml = buildTabbedOptionLineXml(items, [2510, 5020, 7530]);
              } else if (maxLen <= 38) {
                // 2 đáp án trên 1 dòng (chia 2 cột Tab thẳng hàng)
                replacementXml =
                  buildTabbedOptionLineXml([items[0], items[1]], [5020]) +
                  buildTabbedOptionLineXml([items[2], items[3]], [5020]);
              } else {
                // Từng đáp án trên 1 dòng (thụt lề treo sạch sẽ)
                replacementXml = items
                  .map(
                    (it) =>
                      `<w:p><w:pPr><w:ind w:left="360" w:hanging="360"/><w:spacing w:before="20" w:after="40" w:line="260" w:lineRule="auto"/></w:pPr>` +
                      makeWRunXml(it.label + ' ', { sizePt: 12, bold: true }) +
                      buildRichRunsFromMixedText(it.body, { sizePt: 12 }) +
                      `</w:p>`
                  )
                  .join('');
              }

              const newNodes = parseFragment(doc, replacementXml);
              if (newNodes.length > 0 && p0.parentNode) {
                newNodes.forEach((nn) => p0.parentNode.insertBefore(nn, p0));
                [p0, p1, p2, p3].forEach((old) => { if (old.parentNode) old.parentNode.removeChild(old); });
              }
              i += 4;
              continue;
            }
          }
        }
      }

      // Bước B: Định dạng đoạn câu hỏi, ý Đúng/Sai, tiêu đề Phần & chuyển $...$ còn sót
      if (p0.localName === 'p' && !hasProtectedRichContent(p0)) {
        const txt = getPlainText(p0);
        const trimmed = txt.trim();
        if (trimmed) {
          // 1. Tiêu đề Phần I / II / III / IV
          if (/^PHẦN\s+[IVX]+\b/i.test(trimmed)) {
            rebuildParagraphWithFormattedContent(doc, p0, '', trimmed, '<w:keepNext/>', { sizePt: 12, bold: true, before: 120, after: 60 });
          }
          // 2. Câu 1., Câu 2., ...
          else if (/^(Câu\s+\d+\.)\s*(.*)$/i.test(trimmed)) {
            const m = trimmed.match(/^(Câu\s+\d+\.)\s*(.*)$/i);
            rebuildParagraphWithFormattedContent(doc, p0, m[1] + ' ', m[2], '<w:keepNext/>', { sizePt: 12, before: 80, after: 40 });
          }
          // 3. Ý Đúng/Sai a), b), c), d) (in đậm nhãn + thụt lề treo như mẫu)
          else if (/^([a-d]\))\s*(.*)$/.test(trimmed)) {
            const m = trimmed.match(/^([a-d]\))\s*(.*)$/);
            rebuildParagraphWithFormattedContent(
              doc,
              p0,
              m[1] + ' ',
              m[2],
              '<w:ind w:left="480" w:hanging="300"/>',
              { sizePt: 12, before: 20, after: 40 }
            );
          }
          // 4. Phương án lẻ A./B./C./D. (trường hợp không đi thành bộ 4 liên tiếp)
          else if (/^([A-D]\.)\s*(.*)$/.test(trimmed)) {
            const m = trimmed.match(/^([A-D]\.)\s*(.*)$/);
            rebuildParagraphWithFormattedContent(
              doc,
              p0,
              m[1] + ' ',
              m[2],
              '<w:ind w:left="360" w:hanging="360"/>',
              { sizePt: 12, before: 20, after: 40 }
            );
          }
          // 5. Các đoạn thường khác có dính mã $...$
          else if (/\$[^$]+\$/.test(trimmed)) {
            const isItalicNote = /^Cho\s*:/i.test(trimmed);
            rebuildParagraphWithFormattedContent(doc, p0, '', trimmed, '', { sizePt: 12, italic: isItalicNote, before: 30, after: 50 });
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
    // Bảo đảm thẻ gốc w:document có đủ namespace r và m
    const docEl = doc.documentElement;
    if (!docEl.getAttribute('xmlns:r')) docEl.setAttribute('xmlns:r', R_NS);
    if (!docEl.getAttribute('xmlns:m')) docEl.setAttribute('xmlns:m', M_NS);

    const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
    if (!body) return;

    // 1. Tạo hoặc cập nhật word/footer1.xml
    const footerFile = 'word/footer1.xml';
    zip.file(footerFile, buildStandardFooterXml(examCode));

    // 2. Bảo đảm [Content_Types].xml khai báo Override cho /word/footer1.xml
    const ctEntry = zip.file('[Content_Types].xml');
    if (ctEntry) {
      const ctStr = await ctEntry.async('string');
      const ctDoc = new DOMParser().parseFromString(ctStr, 'application/xml');
      if (ctDoc.getElementsByTagName('parsererror').length === 0) {
        const overrides = [...ctDoc.getElementsByTagName('Override')];
        const hasFtr = overrides.some((o) => o.getAttribute('PartName') === '/word/footer1.xml');
        if (!hasFtr) {
          const ov = ctDoc.createElementNS(CT_NS, 'Override');
          ov.setAttribute('PartName', '/word/footer1.xml');
          ov.setAttribute('ContentType', 'application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml');
          ctDoc.documentElement.appendChild(ov);
          zip.file('[Content_Types].xml', new XMLSerializer().serializeToString(ctDoc));
        }
      }
    }

    // 3. Bảo đảm word/_rels/document.xml.rels có liên kết tới footer1.xml
    let footerRelId = 'rIdV35Footer1';
    const relsPath = 'word/_rels/document.xml.rels';
    const relsEntry = zip.file(relsPath);
    if (relsEntry) {
      const relsStr = await relsEntry.async('string');
      const relsDoc = new DOMParser().parseFromString(relsStr, 'application/xml');
      if (relsDoc.getElementsByTagName('parsererror').length === 0) {
        const rels = [...relsDoc.getElementsByTagName('Relationship')];
        const existing = rels.find(
          (r) => (r.getAttribute('Target') || '').replace(/^\/?word\//, '') === 'footer1.xml'
        );
        if (existing) {
          footerRelId = existing.getAttribute('Id');
        } else {
          const usedIds = new Set(rels.map((r) => r.getAttribute('Id')));
          while (usedIds.has(footerRelId)) footerRelId += 'x';
          const rel = relsDoc.createElementNS(REL_NS, 'Relationship');
          rel.setAttribute('Id', footerRelId);
          rel.setAttribute('Type', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer');
          rel.setAttribute('Target', 'footer1.xml');
          relsDoc.documentElement.appendChild(rel);
          zip.file(relsPath, new XMLSerializer().serializeToString(relsDoc));
        }
      }
    } else {
      const freshRels =
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="${REL_NS}">` +
        `<Relationship Id="${footerRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>` +
        `</Relationships>`;
      zip.file(relsPath, freshRels);
    }

    // 4. Cập nhật w:sectPr: liên kết footer mặc định + khổ giấy A4 chuẩn lề
    let sectPr = [...body.childNodes].find((n) => n.nodeType === 1 && n.localName === 'sectPr');
    if (!sectPr) {
      sectPr = doc.createElementNS(W_NS, 'w:sectPr');
      body.appendChild(sectPr);
    }

    // Xóa các footerReference cũ để tránh xung đột hiển thị 2 chân trang
    [...sectPr.childNodes]
      .filter((n) => n.nodeType === 1 && n.localName === 'footerReference')
      .forEach((n) => sectPr.removeChild(n));

    const ftrRef = parseFragment(doc, `<w:footerReference w:type="default" r:id="${escXml(footerRelId)}"/>`)[0];
    if (ftrRef) sectPr.insertBefore(ftrRef, sectPr.firstChild);

    // Chuẩn hóa kích thước A4 và lề (1.5cm trên/dưới/phải, 1.8cm trái -> vừa khít 10036 twips)
    let pgSz = [...sectPr.childNodes].find((n) => n.nodeType === 1 && n.localName === 'pgSz');
    if (!pgSz) {
      pgSz = doc.createElementNS(W_NS, 'w:pgSz');
      sectPr.appendChild(pgSz);
    }
    pgSz.setAttributeNS(W_NS, 'w:w', '11906');
    pgSz.setAttributeNS(W_NS, 'w:h', '16838');

    let pgMar = [...sectPr.childNodes].find((n) => n.nodeType === 1 && n.localName === 'pgMar');
    if (!pgMar) {
      pgMar = doc.createElementNS(W_NS, 'w:pgMar');
      sectPr.appendChild(pgMar);
    }
    pgMar.setAttributeNS(W_NS, 'w:top', '850');
    pgMar.setAttributeNS(W_NS, 'w:right', '850');
    pgMar.setAttributeNS(W_NS, 'w:bottom', '850');
    pgMar.setAttributeNS(W_NS, 'w:left', '1020');
    pgMar.setAttributeNS(W_NS, 'w:header', '450');
    pgMar.setAttributeNS(W_NS, 'w:footer', '450');
  }

  // ===================================================================
  // 5. ĐỘNG CƠ NÂNG CẤP FILE WORD ĐỀ THI TỰ ĐỘNG QUA JSZIP
  // ===================================================================
  async function upgradeExamDocxZip(zip) {
    const docEntry = zip.file('word/document.xml');
    if (!docEntry) return false;

    const xmlStr = await docEntry.async('string');
    if (!xmlStr) return false;

    // Bỏ qua nếu là file Đáp án & Hướng dẫn chấm (sẽ do Giai đoạn 3.2 v35-docx-key.js xử lý)
    if (/ĐÁP\s+ÁN\s+VÀ\s+HƯỚNG\s+DẪN\s+CHẤM|BẢNG\s+ĐÁP\s+ÁN/i.test(xmlStr.slice(0, 6000))) {
      return false;
    }

    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length > 0) return false;

    const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
    if (!body) return false;

    const meta = extractExamMetadata(body);
    if (!meta) return false;

    // 1. Thay thế cụm đầu đề cũ bằng đầu đề chuẩn 40/60 (không nhảy dòng, khung border không lồng bảng)
    const bodyChildren = [...body.childNodes].filter((n) => n.nodeType === 1);
    const nodesToRemove = bodyChildren.slice(0, meta.headerEndIdx + 1);
    const anchorAfter = bodyChildren[meta.headerEndIdx + 1] || null;

    const newHeaderNodes = parseFragment(doc, buildStandardHeaderXml(meta));
    let lastInsertedHeaderNode = null;
    if (newHeaderNodes.length > 0) {
      newHeaderNodes.forEach((n) => {
        body.insertBefore(n, anchorAfter);
        lastInsertedHeaderNode = n;
      });
      nodesToRemove.forEach((old) => {
        if (old.parentNode) old.parentNode.removeChild(old);
      });
    }

    // 2. Dọn sạch mã $...$, in đậm nhãn câu/ý & căn Tab đáp án 4/2/1 cột
    formatBodyParagraphsAndOptions(doc, body, lastInsertedHeaderNode);

    // 3. Gắn chân trang đứng có đường kẻ ngang phía trên & lề chuẩn A4
    await attachCleanFooterAndMargins(zip, doc, meta.examCode);

    // Ghi lại word/document.xml
    const finalXml = new XMLSerializer().serializeToString(doc);
    zip.file('word/document.xml', finalXml);
    return true;
  }

  function hookJSZip() {
    if (typeof window.JSZip === 'undefined' || !window.JSZip.prototype) return false;
    if (window.JSZip.prototype.generateAsync.__v35ExamPatched) return true;

    const origGen = window.JSZip.prototype.generateAsync;
    const wrappedGen = async function (options, onUpdate) {
      if (!this.__v35ExamDone && this.file && this.file('word/document.xml')) {
        this.__v35ExamDone = true;
        try {
          await upgradeExamDocxZip(this);
        } catch (err) {
          console.warn('[v35-docx-exam] Bỏ qua chuẩn hóa do lỗi ngoại lệ:', err);
        }
      }
      return origGen.apply(this, arguments);
    };
    wrappedGen.__v35ExamPatched = true;
    window.JSZip.prototype.generateAsync = wrappedGen;
    return true;
  }

  // Nối hook ngay khi JSZip sẵn sàng
  if (!hookJSZip()) {
    const iv = setInterval(() => {
      if (hookJSZip()) clearInterval(iv);
    }, 250);
    setTimeout(() => clearInterval(iv), 15000);
  }

  window.NP_V35_DOCX_EXAM = {
    __loaded: true,
    upgradeExamDocxZip,
    buildRichRunsFromMixedText
  };
})();
