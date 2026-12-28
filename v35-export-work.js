// =====================================================================
// NGỌC PHÚ PHYSICS — v4.0: v35-export-work.js (BƯỚC 5.1)
// Khôi phục & Nâng cấp mô-đun Xuất Bài Làm Sạch (PDF & Word .docx):
// 1. Khắc phục lỗi cũ ghi nhầm thành v35-ui.js (dùng khóa NP_V35_EXPORT)
// 2. Cô lập lệnh in #print-root qua iframe A4 sạch (0% dính Topbar/Sidebar,
//    giữ công thức KaTeX sắc nét trên cả Android, iOS & máy tính)
// 3. Xuất trực tiếp file Word (.docx) thật bài làm của 1 HS hoặc gộp cả lớp
//    (mỗi HS 1 trang A4 riêng, đủ Mã vnEdu / SBD, điểm từng phần, tô màu
//    ĐÚNG/SAI, lời giải & nhận xét GV, chia sẻ được qua Zalo trên mobile)
// 4. Tự gắn nút Xuất Word cạnh nút PDF ở Màn Xem lại HS, Chi tiết GV & In gộp
// =====================================================================

(function () {
  if (window.NP_V35_EXPORT && window.NP_V35_EXPORT.__loaded) return;

  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const CT_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';

  const CACHE = {
    lastReview: null,       // { data, user }
    lastAttemptDetail: null // { student, attempt, items, proctoring_logs, exam_title }
  };

  function escXml(s) {
    return String(s ?? '')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function safeFilename(s) {
    return String(s || 'BaiLam_HocSinh')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, (m) => (m === 'đ' ? 'd' : 'D'))
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || 'BaiLam_HocSinh';
  }

  function stripHtmlKeepBreaks(raw) {
    return String(raw ?? '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<img[^>]*alt="([^"]*)"[^>]*>/gi, '[Hình minh họa: $1]')
      .replace(/<img[^>]*>/gi, '[Hình minh họa]')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&amp;/gi, '&')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s+/g, '\n')
      .trim();
  }

  function cleanMathTextFallback(str) {
    let s = String(str || '');
    const map = [
      [/\\Delta\b/g, 'Δ'], [/\\delta\b/g, 'δ'], [/\\Omega\b/g, 'Ω'], [/\\omega\b/g, 'ω'],
      [/\\Phi\b/g, 'Φ'], [/\\varphi\b|\\phi\b/g, 'φ'], [/\\lambda\b/g, 'λ'], [/\\mu\b/g, 'μ'],
      [/\\pi\b/g, 'π'], [/\\alpha\b/g, 'α'], [/\\beta\b/g, 'β'], [/\\gamma\b/g, 'γ'],
      [/\\rho\b/g, 'ρ'], [/\\eta\b/g, 'η'], [/\\theta\b/g, 'θ'], [/\\varepsilon\b|\\epsilon\b/g, 'ε'],
      [/\\cdot\b/g, '·'], [/\\times\b/g, '×'], [/\\pm\b/g, '±'], [/\\leq\b|\\le\b/g, '≤'],
      [/\\geq\b|\\ge\b/g, '≥'], [/\\neq\b|\\ne\b/g, '≠'], [/\\approx\b/g, '≈'],
      [/\\Rightarrow\b/g, '⇒'], [/\\Leftrightarrow\b/g, '⇔'], [/\\rightarrow\b|\\to\b/g, '→'],
      [/\\infty\b/g, '∞'], [/\\circ\b/g, '°'], [/\\,/g, ' '], [/\\;/g, ' ']
    ];
    s = s.replace(/\$\$/g, '').replace(/\$/g, '');
    s = s.replace(/\\(left|right|displaystyle|limits)\b/g, '');
    s = s.replace(/\\(text|mathrm|mathbf|rm)\s*\{([^{}]*)\}/g, '$2');
    s = s.replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)');
    s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)');
    for (const [re, rep] of map) s = s.replace(re, rep);
    return s.replace(/[{}]/g, '').trim();
  }

  function makeRunXml(text, opts = {}) {
    if (text === '' || text === null || text === undefined) return '';
    const sz = String(Math.round((opts.sizePt || 11.5) * 2));
    let rPr =
      `<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>` +
      `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`;
    if (opts.bold) rPr += '<w:b/>';
    if (opts.italic) rPr += '<w:i/>';
    if (opts.color) rPr += `<w:color w:val="${opts.color}"/>`;
    return `<w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${escXml(text)}</w:t></w:r>`;
  }

  function buildRichRuns(rawText, opts = {}) {
    const plain = stripHtmlKeepBreaks(rawText);
    if (!plain) return '';
    if (window.NP_V35_DOCX_EXAM && typeof window.NP_V35_DOCX_EXAM.buildRichRunsFromMixedText === 'function') {
      try {
        return window.NP_V35_DOCX_EXAM.buildRichRunsFromMixedText(plain, opts);
      } catch (e) {}
    }
    return makeRunXml(cleanMathTextFallback(plain), opts);
  }

  function makeParaXml(runsXml, opts = {}) {
    const jc = opts.align ? `<w:jc w:val="${opts.align}"/>` : '';
    const bdr = opts.borderBottom
      ? `<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="${opts.borderColor || '0E5A6D'}"/></w:pBdr>`
      : opts.leftBar
        ? `<w:pBdr><w:left w:val="single" w:sz="16" w:space="8" w:color="${opts.leftBar}"/></w:pBdr>`
        : '';
    const shd = opts.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.fill}"/>` : '';
    const ind = opts.indentLeft ? `<w:ind w:left="${opts.indentLeft}"/>` : '';
    const keepNext = opts.keepNext ? '<w:keepNext/>' : '';
    return (
      `<w:p><w:pPr>${bdr}${shd}${ind}${keepNext}${jc}` +
      `<w:spacing w:before="${opts.before ?? 30}" w:after="${opts.after ?? 40}" w:line="${opts.line ?? 260}" w:lineRule="auto"/>` +
      `</w:pPr>${runsXml}</w:p>`
    );
  }

  function makePageBreakXml() {
    return `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
  }

  function buildCellXml(wTwips, contentXml, opts = {}) {
    const shd = opts.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.fill}"/>` : '';
    return `<w:tc><w:tcPr><w:tcW w:w="${wTwips}" w:type="dxa"/>${shd}<w:vAlign w:val="${opts.vAlign || 'center'}"/></w:tcPr>${contentXml}</w:tc>`;
  }

  // ===================================================================
  // 1. DỰNG NỘI DUNG WORD (.DOCX) CHO 1 HOẶC NHIỀU BÀI LÀM HỌC SINH
  // ===================================================================
  function formatStudentAndKeySummary(it) {
    const stu = it.student_answer || {};
    const key = it.correct_answer || null;
    const keyHidden = key === null || key === undefined;
    let stuTxt = 'Bỏ trống', keyTxt = keyHidden ? 'Đang ẩn' : '—';

    if (it.q_type === 'mcq') {
      stuTxt = stu.selected || 'Bỏ trống';
      if (!keyHidden) keyTxt = key.correct || '—';
    } else if (it.q_type === 'multi_select') {
      stuTxt = (Array.isArray(stu.selected_list) && stu.selected_list.length) ? stu.selected_list.join(', ') : 'Bỏ trống';
      if (!keyHidden) keyTxt = (Array.isArray(key.correct) && key.correct.length) ? key.correct.join(', ') : '—';
    } else if (it.q_type === 'true_false') {
      const ch = stu.choices || {};
      stuTxt = ['a', 'b', 'c', 'd'].map((k) => `${k}:${ch[k] === true ? 'Đ' : ch[k] === false ? 'S' : '-'}`).join('  ');
      if (!keyHidden) keyTxt = ['a', 'b', 'c', 'd'].map((k) => `${k}:${key[k] === true ? 'Đ' : key[k] === false ? 'S' : '-'}`).join('  ');
    } else if (it.q_type === 'short_answer') {
      stuTxt = stu.text ? String(stu.text) : 'Bỏ trống';
      if (!keyHidden) keyTxt = (Array.isArray(key.accepted) && key.accepted.length) ? key.accepted.join(' | ') : '—';
    } else {
      stuTxt = stu.text ? String(stu.text) : '(Chưa nhập bài tự luận)';
      keyTxt = 'Tự luận (GV chấm)';
    }
    return { stuTxt, keyTxt };
  }

  function buildStudentPageXml(bundle, meta, includeExplanations) {
    const st = bundle.student || {};
    const att = bundle.attempt || {};
    const items = [...(bundle.items || [])];
    const logs = bundle.proctoring_logs || [];
    const cfg = (window.NP && window.NP.CONFIG) || {};
    const school = meta.school_name || cfg.SCHOOL_NAME || 'TRƯỜNG THPT CHU VĂN AN A';
    const examTitle = meta.exam_title || bundle.exam_title || 'BÀI KIỂM TRA TRỰC TUYẾN';

    const sc = att.section_scores || {};
    const scParts = Object.keys(sc).sort().map((k) => `P.${k}: ${sc[k]}đ`).join('  |  ');
    const scoreStr = att.total_score !== null && att.total_score !== undefined ? `${att.total_score}/10` : 'Chờ công bố';
    const sbdTxt = st.exam_sbd ? `  •  SBD: ${st.exam_sbd}` : '';
    const submittedStr = window.NP?.fmtDateTime ? window.NP.fmtDateTime(att.submitted_at) : (att.submitted_at || '—');

    const tblBorders =
      `<w:tblBorders>` +
      `<w:top w:val="single" w:sz="8" w:space="0" w:color="07A4B5"/>` +
      `<w:left w:val="single" w:sz="8" w:space="0" w:color="07A4B5"/>` +
      `<w:bottom w:val="single" w:sz="8" w:space="0" w:color="07A4B5"/>` +
      `<w:right w:val="single" w:sz="8" w:space="0" w:color="07A4B5"/>` +
      `<w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
      `<w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>` +
      `</w:tblBorders>`;

    const headerTbl =
      `<w:tbl><w:tblPr><w:tblW w:w="10036" w:type="dxa"/><w:tblLayout w:type="fixed"/>${tblBorders}` +
      `<w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
      `<w:tblGrid><w:gridCol w:w="5600"/><w:gridCol w:w="4436"/></w:tblGrid>` +
      `<w:tr>` +
      buildCellXml(5600,
        makeParaXml(makeRunXml(cfg.APP_BRAND_EN || 'NGỌC PHÚ PHYSICS', { sizePt: 11, bold: true, color: '058391' }), { before: 0, after: 15 }) +
        makeParaXml(makeRunXml(school, { sizePt: 10.5, bold: true }), { before: 0, after: 15 }) +
        makeParaXml(makeRunXml(examTitle, { sizePt: 11, italic: true, color: '475569' }), { before: 0, after: 0 }),
        { fill: 'F0FAFC', vAlign: 'center' }
      ) +
      buildCellXml(4436,
        makeParaXml(makeRunXml(`${st.order_index ? `STT ${st.order_index}. ` : ''}${st.full_name || 'Học sinh'}${st.class_code ? ` — Lớp ${st.class_code}` : ''}`, { sizePt: 11, bold: true }), { align: 'right', before: 0, after: 15 }) +
        makeParaXml(makeRunXml(`Mã vnEdu: ${st.vnedu_code || '—'}${sbdTxt}`, { sizePt: 9.8, color: '334155' }), { align: 'right', before: 0, after: 15 }) +
        makeParaXml(makeRunXml(`Điểm: ${scoreStr}`, { sizePt: 12.5, bold: true, color: 'D92D20' }), { align: 'right', before: 0, after: 10 }) +
        (scParts ? makeParaXml(makeRunXml(scParts, { sizePt: 9.2, color: '058391' }), { align: 'right', before: 0, after: 0 }) : ''),
        { fill: 'F0FAFC', vAlign: 'center' }
      ) +
      `</w:tr></w:tbl>`;

    const subInfo = makeParaXml(
      makeRunXml(`Nộp bài lúc: ${submittedStr}`, { sizePt: 9.8, italic: true, color: '475569' }) +
      (logs.length > 0 ? makeRunXml(`  •  Cảnh báo giám sát: ${logs.length} lượt`, { sizePt: 9.8, bold: true, color: 'D92D20' }) : ''),
      { before: 60, after: 60 }
    );

    const cmtXml = att.teacher_comment
      ? makeParaXml(
          makeRunXml('Nhận xét của giáo viên: ', { sizePt: 10.5, bold: true, color: '058391' }) +
          makeRunXml(att.teacher_comment, { sizePt: 10.5, italic: true }),
          { fill: 'FFFBEB', leftBar: 'D97706', before: 30, after: 80 }
        )
      : '';

    const secSeq = { 1: 0, 2: 0, 3: 0, 4: 0 };
    let lastSec = null;
    const bodyParts = items.map((it) => {
      let secHdr = '';
      if (it.section_number !== lastSec) {
        lastSec = it.section_number;
        const secTitle = it.section_title || `PHẦN ${it.section_number}`;
        secHdr = makeParaXml(makeRunXml(secTitle, { sizePt: 11, bold: true, color: '0E5A6D' }), { fill: 'E8F8FC', leftBar: '07A4B5', before: 90, after: 45, keepNext: true });
      }
      secSeq[it.section_number] = (secSeq[it.section_number] || 0) + 1;
      const qNo = secSeq[it.section_number];
      const { stuTxt, keyTxt } = formatStudentAndKeySummary(it);

      const statusLabel = it.is_correct ? 'ĐÚNG' : it.is_partial ? 'ĐÚNG 1 PHẦN' : 'SAI';
      const statusColor = it.is_correct ? '067647' : it.is_partial ? 'B45309' : 'D92D20';
      const ptsInfo = (it.earned_points !== undefined && it.points !== undefined) ? ` (+${it.earned_points}/${it.points}đ)` : '';

      const headP = makeParaXml(
        makeRunXml(`Câu ${qNo}. `, { sizePt: 11, bold: true, color: '058391' }) +
        makeRunXml(`[${statusLabel}${ptsInfo}]`, { sizePt: 10, bold: true, color: statusColor }),
        { before: 55, after: 20, keepNext: true }
      );

      const stemLines = stripHtmlKeepBreaks(it.content_md).split('\n').filter(Boolean);
      const stemXml = stemLines.map((ln) => makeParaXml(buildRichRuns(ln, { sizePt: 10.8 }), { before: 10, after: 20, indentLeft: 160 })).join('');

      let optsXml = '';
      if (Array.isArray(it.options) && it.options.length > 0 && (it.q_type === 'mcq' || it.q_type === 'multi_select' || it.q_type === 'true_false')) {
        const isTf = it.q_type === 'true_false';
        const order = Array.isArray(it.option_order) && it.option_order.length ? it.option_order : it.options.map((o) => o.id);
        const byId = {};
        it.options.forEach((o) => { byId[String(o.id)] = o; });
        const ordered = order.map((id) => byId[String(id)]).filter(Boolean);
        const labels = isTf ? ['a)', 'b)', 'c)', 'd)', 'e)', 'f)'] : ['A.', 'B.', 'C.', 'D.', 'E.', 'F.'];
        optsXml = ordered.map((o, oi) =>
          makeParaXml(
            makeRunXml(`${labels[oi] || o.id} `, { sizePt: 10.4, bold: true }) +
            buildRichRuns(o.text, { sizePt: 10.4 }),
            { before: 5, after: 12, indentLeft: 320 }
          )
        ).join('');
      }

      const ansP = makeParaXml(
        makeRunXml('Học sinh chọn: ', { sizePt: 10.2, bold: true }) +
        makeRunXml(stuTxt, { sizePt: 10.2, bold: true, color: statusColor }) +
        makeRunXml('    |    Đáp án đúng: ', { sizePt: 10.2 }) +
        makeRunXml(keyTxt, { sizePt: 10.2, bold: true, color: '058391' }),
        { before: 15, after: 25, indentLeft: 160, borderBottom: !(includeExplanations && it.explanation_md), borderColor: 'DCEBF0' }
      );

      let explXml = '';
      if (includeExplanations && it.explanation_md) {
        explXml = makeParaXml(
          makeRunXml('Hướng dẫn giải: ', { sizePt: 10, bold: true, color: '0E5A6D' }) +
          buildRichRuns(it.explanation_md, { sizePt: 10, italic: true, color: '334155' }),
          { fill: 'F8FAFC', leftBar: '07A4B5', indentLeft: 160, before: 10, after: 35, borderBottom: true, borderColor: 'DCEBF0' }
        );
      }

      return secHdr + headP + stemXml + optsXml + ansP + explXml;
    }).join('');

    return headerTbl + subInfo + cmtXml + bodyParts;
  }

  async function buildWorkDocxBlob(bundles, meta = {}, includeExplanations = true) {
    if (typeof window.JSZip === 'undefined') {
      throw new Error('Thư viện tạo file Word (JSZip) đang tải, thầy thử lại sau 2 giây.');
    }
    const innerBody = bundles
      .map((b, idx) => (idx > 0 ? makePageBreakXml() : '') + buildStudentPageXml(b, meta, includeExplanations))
      .join('');

    const sectPr =
      `<w:sectPr>` +
      `<w:pgSz w:w="11906" w:h="16838"/>` +
      `<w:pgMar w:top="750" w:right="850" w:bottom="750" w:left="1020" w:header="360" w:footer="360"/>` +
      `</w:sectPr>`;

    const docXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:document xmlns:w="${W_NS}" xmlns:r="${R_NS}"><w:body>${innerBody}${sectPr}</w:body></w:document>`;

    const zip = new window.JSZip();
    zip.__v35ExamDone = true; // Không để bộ chuẩn hóa đề thi can thiệp vào file bài làm HS
    zip.__v35KeyDone = true;

    zip.file('[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="${CT_NS}">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
      `</Types>`
    );
    zip.file('_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="${REL_NS}">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
      `</Relationships>`
    );
    zip.file('word/_rels/document.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="${REL_NS}"/>`
    );
    zip.file('word/document.xml', docXml);

    return await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
  }

  async function saveOrShareDocx(blob, filename, title) {
    if (window.NP?.CV1239 && typeof window.NP.CV1239.shareOrDownloadFile === 'function') {
      const res = await window.NP.CV1239.shareOrDownloadFile(blob, filename, title);
      if (res.downloaded && window.NP?.toast) window.NP.toast(`Đã tải xong ${filename}!`, 'success');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2500);
    if (window.NP?.toast) window.NP.toast(`Đã tải xong ${filename}!`, 'success');
  }

  // ===================================================================
  // 2. HÀM XUẤT WORD CHO TỪNG NGỮ CẢNH (HỌC SINH / GIÁO VIÊN / GỘP LỚP)
  // ===================================================================
  async function exportCurrentStudentReviewDocx() {
    if (!CACHE.lastReview) {
      return window.NP?.toast && window.NP.toast('Hãy mở lại trang xem bài làm trước khi tải Word.', 'warn');
    }
    const { data, user } = CACHE.lastReview;
    const bundle = {
      student: {
        order_index: user.order_index || '',
        full_name: user.full_name || 'HocSinh',
        class_code: user.class_code || '',
        vnedu_code: user.vnedu_code || '',
        exam_sbd: user.exam_sbd || ''
      },
      attempt: {
        submitted_at: data.submitted_at,
        total_score: data.total_score,
        section_scores: data.section_scores || {},
        teacher_comment: data.teacher_comment || ''
      },
      items: data.items || []
    };
    const meta = { exam_title: data.exam_title, school_name: window.NP?.CONFIG?.SCHOOL_NAME };
    const blob = await buildWorkDocxBlob([bundle], meta, !!data.can_view_answers);
    const fname = safeFilename(`BaiLam_${user.class_code || ''}_${user.full_name || ''}`) + '.docx';
    await saveOrShareDocx(blob, fname, `Bài làm ${user.full_name || ''}`);
  }

  async function exportCurrentTeacherDetailDocx() {
    if (!CACHE.lastAttemptDetail) {
      return window.NP?.toast && window.NP.toast('Chưa có dữ liệu chi tiết bài làm để xuất Word.', 'warn');
    }
    const d = CACHE.lastAttemptDetail;
    const meta = {
      exam_title: d.exam_title || d.exam?.title || (document.getElementById('mon-exam-select')?.selectedOptions?.[0]?.textContent || 'Bài kiểm tra trực tuyến'),
      school_name: window.NP?.state?.session?.user?.school_name || window.NP?.CONFIG?.SCHOOL_NAME
    };
    const blob = await buildWorkDocxBlob([d], meta, true);
    const st = d.student || {};
    const fname = safeFilename(`BaiLam_${st.class_code || ''}_${st.order_index || ''}_${st.full_name || ''}`) + '.docx';
    await saveOrShareDocx(blob, fname, `Bài làm ${st.full_name || ''}`);
  }

  async function exportBulkModalDocx() {
    const examSel = document.getElementById('mon-exam-select');
    const examId = examSel ? examSel.value : null;
    if (!examId) return window.NP?.toast && window.NP.toast('Không tìm thấy mã đề thi đang chọn.', 'warn');

    const incExpl = !!document.getElementById('pdf-inc-expl')?.checked;
    const byClassTab = document.querySelector('[data-pdfmode="by_class"]');
    const isByClass = byClassTab ? byClassTab.classList.contains('active') : true;

    let classIds = null, studentIds = null;
    if (isByClass) {
      classIds = [...document.querySelectorAll('.pdf-cls-chk:checked')].map((c) => c.value);
      if (!classIds.length) return window.NP?.toast && window.NP.toast('Vui lòng chọn ít nhất 1 lớp.', 'warn');
    } else {
      studentIds = [...document.querySelectorAll('.pdf-stu-chk:checked')].map((c) => c.value);
      if (!studentIds.length) return window.NP?.toast && window.NP.toast('Vui lòng tick chọn ít nhất 1 học sinh.', 'warn');
    }

    window.NP?.toast && window.NP.toast('Đang tổng hợp bài làm xuất file Word (.docx)...', 'info');
    try {
      const data = await window.NP.rpc('rpc_teacher_get_bulk_attempts_pdf', {
        p_token: window.NP.state.session.token,
        p_exam_id: examId,
        p_class_ids: classIds,
        p_student_ids: studentIds
      });
      const bundles = data.bundles || [];
      if (!bundles.length) return window.NP?.toast && window.NP.toast('Không có bài làm đã nộp nào trong phạm vi chọn.', 'warn');
      window.NP.closeModal();
      const meta = { exam_title: data.exam?.title || 'Kiểm tra trực tuyến', school_name: data.school_name || window.NP?.CONFIG?.SCHOOL_NAME };
      const blob = await buildWorkDocxBlob(bundles, meta, incExpl);
      const fname = safeFilename(`BaiLam_${data.exam?.short_code || 'Lop'}_${bundles.length}HS`) + '.docx';
      await saveOrShareDocx(blob, fname, `Hồ sơ bài làm ${bundles.length} HS`);
    } catch (err) {
      window.NP?.toast && window.NP.toast('Lỗi xuất Word: ' + err.message, 'error');
    }
  }

  // ===================================================================
  // 3. CÔ LẬP IN PDF SẠCH TỰ ĐỘNG CHO #print-root (0% DÍNH GIAO DIỆN WEB)
  // ===================================================================
  function installCleanPrintInterceptor() {
    if (typeof window.print !== 'function' || window.print.__v4CleanWrapped) return;
    const origPrint = window.print.bind(window);

    const cleanPrint = function () {
      const printRoot = document.getElementById('print-root');
      if (!printRoot || !printRoot.innerHTML.trim()) {
        return origPrint();
      }
      const htmlContent = printRoot.innerHTML;
      const printer = window.NP?.printCleanHtml || window.NP_V35?.printHtmlClean;
      if (typeof printer === 'function') {
        const extraCss = `
          @page { size: A4 portrait; margin: 12mm 13mm; }
          .pdf-student-page { page-break-after: always; break-after: page; }
          .pdf-student-page:last-child { page-break-after: auto; break-after: auto; }
          .pdf-page-header { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:1.5px solid #0E5A6D; padding-bottom:6px; margin-bottom:10px; }
          .pdf-q-item { break-inside: avoid; page-break-inside: avoid; margin-bottom:9px; padding-bottom:6px; border-bottom:1px dashed #CBD5E1; }
          .exam-section-title { font-weight:800; font-size:11.5pt; background:#E8F8FC; border-left:3.5px solid #07A4B5; padding:5px 9px; margin:10px 0 6px; }
          .q-block { break-inside:avoid; page-break-inside:avoid; margin-bottom:8px; padding:7px 9px; border:1px solid #E2E8F0; border-radius:6px; }
          .mcq-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:4px 10px; margin-top:4px; }
          .mcq-opt { display:flex; gap:5px; padding:3px 6px; border:1px solid #E2E8F0; border-radius:4px; font-size:10.5pt; }
          .mcq-opt.is-correct { background:#ECFDF3; border-color:#16A34A; font-weight:700; }
          .mcq-opt.is-wrong { background:#FEF2F2; border-color:#DC2626; }
          .mcq-opt.is-key-hint { border:1.5px dashed #D97706; background:#FFFBEB; }
          .tf-row { display:flex; justify-content:space-between; align-items:center; gap:8px; padding:3px 0; border-bottom:1px dotted #E2E8F0; font-size:10.5pt; }
          .badge { display:inline-block; padding:1px 6px; border-radius:99px; font-size:9pt; font-weight:700; border:1px solid #CBD5E1; }
          .badge-success { background:#ECFDF3; color:#067647; border-color:#ABEFC6; }
          .badge-danger { background:#FEF2F2; color:#D92D20; border-color:#FECACA; }
          .badge-warm { background:#FFF7ED; color:#B45309; border-color:#FED7AA; }
          .badge-teal { background:#E8F8FC; color:#058391; border-color:#B8DCE7; }
          img { max-width:100%; height:auto; }
        `;
        printer(htmlContent, document.title || 'BaiLam_HocSinh', extraCss);
        setTimeout(() => { printRoot.innerHTML = ''; }, 600);
        return;
      }
      return origPrint();
    };
    cleanPrint.__v4CleanWrapped = true;
    window.print = cleanPrint;
  }

  // ===================================================================
  // 4. BẮT THỤ ĐỘNG DỮ LIỆU TỪ NP.RPC & GẮN NÚT "XUẤT WORD (.DOCX)"
  // ===================================================================
  function hookRpc() {
    if (!window.NP || typeof window.NP.rpc !== 'function' || window.NP.rpc.__v35ExportHooked) return;
    const origRpc = window.NP.rpc;
    const wrapped = async function (fnName) {
      const res = await origRpc.apply(this, arguments);
      try {
        if (fnName === 'rpc_student_get_attempt_review' && res) {
          CACHE.lastReview = { data: res, user: window.NP.state?.session?.user || {} };
        } else if (fnName === 'rpc_teacher_get_attempt_detail' && res) {
          CACHE.lastAttemptDetail = res;
        }
      } catch (e) {}
      return res;
    };
    wrapped.__v35ExportHooked = true;
    window.NP.rpc = wrapped;
  }

  function injectDocxButtons() {
    // 1. Nút tải Word cạnh nút "Lưu PDF" ở màn Xem lại bài làm học sinh
    const revPdf = document.getElementById('btn-rev-pdf');
    if (revPdf && !document.getElementById('v4-btn-rev-docx')) {
      const b = document.createElement('button');
      b.id = 'v4-btn-rev-docx';
      b.type = 'button';
      b.className = 'btn btn-outline btn-sm';
      b.title = 'Tải bài làm dạng Word (.docx)';
      b.innerHTML = `${window.NP?.icon ? window.NP.icon('fileText', 'ico-sm') : ''} <span class="hide-on-mobile">Word</span>`;
      b.onclick = () => exportCurrentStudentReviewDocx().catch((e) => window.NP?.toast?.(e.message, 'error'));
      revPdf.parentNode.insertBefore(b, revPdf.nextSibling);
    }

    // 2. Nút xuất Word trong hộp thoại chi tiết bài làm 1 HS (Giáo viên)
    const detPdf = document.getElementById('btn-det-pdf');
    if (detPdf && !document.getElementById('v4-btn-det-docx')) {
      const b = document.createElement('button');
      b.id = 'v4-btn-det-docx';
      b.type = 'button';
      b.className = 'btn btn-outline btn-sm';
      b.innerHTML = `${window.NP?.icon ? window.NP.icon('fileText', 'ico-sm') : ''} Xuất Word (.docx)`;
      b.onclick = () => exportCurrentTeacherDetailDocx().catch((e) => window.NP?.toast?.(e.message, 'error'));
      detPdf.parentNode.insertBefore(b, detPdf.nextSibling);
    }

    // 3. Nút tải Word gộp trong hộp thoại "Xuất PDF bài làm hàng loạt"
    const bulkPdf = document.getElementById('btn-go-bulk-pdf');
    if (bulkPdf && !document.getElementById('v4-btn-bulk-docx')) {
      const b = document.createElement('button');
      b.id = 'v4-btn-bulk-docx';
      b.type = 'button';
      b.className = 'btn btn-soft btn-sm';
      b.innerHTML = `${window.NP?.icon ? window.NP.icon('fileText', 'ico-sm') : ''} Tải Word gộp (.docx)`;
      b.onclick = exportBulkModalDocx;
      bulkPdf.parentNode.insertBefore(b, bulkPdf);
    }
  }

  function boot() {
    hookRpc();
    installCleanPrintInterceptor();
    injectDocxButtons();
    let tDeb = null;
    const obs = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.target?.closest?.('#floating-exam-timer, .toast-container, #v45-bottom-dock, #v46-quick-strip')) continue;
        clearTimeout(tDeb);
        tDeb = setTimeout(() => { hookRpc(); injectDocxButtons(); }, 140);
        return;
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  window.NP_V35_EXPORT = {
    __loaded: true,
    version: '4.6',
    buildWorkDocxBlob,
    exportCurrentStudentReviewDocx,
    exportCurrentTeacherDetailDocx,
    exportBulkModalDocx
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
