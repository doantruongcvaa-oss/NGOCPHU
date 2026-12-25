// =====================================================================
// THẦY PHÚ VẬT LÝ — v35-export-work.js (GIAI ĐOẠN 2.2)
// 1. Cô lập hoàn toàn lệnh in (chấm dứt lỗi in dính giao diện màn hình)
// 2. Thêm lựa chọn xuất Word (.docx) hoặc PDF sạch cho bài làm học sinh
//    (hỗ trợ cả xuất 1 học sinh, 1 lớp hoặc gộp nhiều lớp có ngắt trang)
// 3. Tự động lọc công thức KaTeX/LaTeX sang ký hiệu chuẩn khi xuất Word
// =====================================================================

(function () {
  if (window.NP_V35_EXPORT && window.NP_V35_EXPORT.__loaded) return;

  const origWindowPrint = window.print ? window.print.bind(window) : () => {};

  // ===================================================================
  // 1. TIỆN ÍCH CHUẨN HÓA VĂN BẢN & CÔNG THỨC VẬT LÍ SANG WORD
  // ===================================================================
  function escXml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function sanitizeFilename(name) {
    return String(name || 'Bai_lam_hoc_sinh')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, (m) => (m === 'đ' ? 'd' : 'D'))
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 70) || 'Bai_lam_hoc_sinh';
  }

  function mathToReadableUnicode(text) {
    if (!text) return '';
    let s = String(text);
    // Loại bỏ cặp dấu $ và thẻ môi trường LaTeX cơ bản
    s = s.replace(/\$\$/g, '').replace(/\$/g, '');
    s = s.replace(/\\(left|right|displaystyle|text|mathrm|mathbf|mathit|rm)\b/g, '');
    // Phân số đơn giản \frac{a}{b} -> (a)/(b)
    for (let i = 0; i < 3; i++) {
      s = s.replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
    }
    const map = [
      [/\\Delta/g, 'Δ'], [/\\delta/g, 'δ'], [/\\mu/g, 'μ'], [/\\lambda/g, 'λ'],
      [/\\omega/g, 'ω'], [/\\Omega/g, 'Ω'], [/\\pi/g, 'π'], [/\\alpha/g, 'α'],
      [/\\beta/g, 'β'], [/\\gamma/g, 'γ'], [/\\varphi|\\phi/g, 'φ'], [/\\rho/g, 'ρ'],
      [/\\eta/g, 'η'], [/\\theta/g, 'θ'], [/\\circ/g, '°'], [/\\cdot/g, '·'],
      [/\\times/g, '×'], [/\\pm/g, '±'], [/\\leq|\\le/g, '≤'], [/\\geq|\\ge/g, '≥'],
      [/\\neq/g, '≠'], [/\\approx/g, '≈'], [/\\Rightarrow/g, '⇒'], [/\\rightarrow|\\to/g, '→'],
      [/\\infty/g, '∞'], [/\\sqrt\{([^{}]+)\}/g, '√($1)'],
      [/\^\{?-1\}?/g, '⁻¹'], [/\^\{?2\}?/g, '²'], [/\^\{?3\}?/g, '³'],
      [/\^\{?0\}?/g, '⁰'], [/\^\{?°\}?/g, '°']
    ];
    map.forEach(([re, rep]) => { s = s.replace(re, rep); });
    s = s.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
    return s;
  }

  // Trích xuất văn bản sạch từ phần tử DOM (xử lý đặc biệt để KaTeX không bị lặp 2 lần)
  function extractCleanText(el) {
    if (!el) return '';
    const clone = el.cloneNode(true);
    // KaTeX render song song MathML ẩn + HTML hiển thị -> chỉ giữ annotation/MathML sạch để tránh lặp chữ
    clone.querySelectorAll('.katex').forEach((kx) => {
      const ann = kx.querySelector('annotation');
      const raw = ann ? mathToReadableUnicode(ann.textContent) : kx.querySelector('.katex-html')?.textContent || kx.textContent;
      kx.replaceWith(document.createTextNode(raw.trim()));
    });
    clone.querySelectorAll('button.no-print, .no-print, svg').forEach((n) => n.remove());
    return mathToReadableUnicode(clone.textContent || '');
  }

  // ===================================================================
  // 2. BỘ ĐÓNG GÓI FILE WORD (.DOCX) NHẸ — SỬ DỤNG JSZIP CÓ SẴN
  // ===================================================================
  function xmlNode(tag, attrs, inner) {
    const aStr = attrs
      ? ' ' + Object.entries(attrs).map(([k, v]) => `${k}="${escXml(v)}"`).join(' ')
      : '';
    if (inner === null || inner === undefined) return `<${tag}${aStr}/>`;
    return `<${tag}${aStr}>${inner}</${tag}>`;
  }

  function wParagraph(text, opts = {}) {
    const pPrParts = [];
    if (opts.align) pPrParts.push(xmlNode('w:jc', { 'w:val': opts.align }));
    pPrParts.push(
      xmlNode('w:spacing', {
        'w:before': opts.before ?? 40,
        'w:after': opts.after ?? 80,
        'w:line': opts.line ?? 276,
        'w:lineRule': 'auto'
      })
    );
    if (opts.indentLeft) {
      pPrParts.push(xmlNode('w:ind', { 'w:left': opts.indentLeft }));
    }
    if (opts.bottomBorder) {
      pPrParts.push(
        xmlNode('w:pBdr', null, xmlNode('w:bottom', { 'w:val': 'single', 'w:sz': '6', 'w:space': '4', 'w:color': '334155' }))
      );
    }

    const rPrParts = [
      xmlNode('w:rFonts', { 'w:ascii': 'Times New Roman', 'w:hAnsi': 'Times New Roman', 'w:cs': 'Times New Roman' }),
      xmlNode('w:sz', { 'w:val': String((opts.sizePt || 12) * 2) }),
      xmlNode('w:szCs', { 'w:val': String((opts.sizePt || 12) * 2) })
    ];
    if (opts.bold) rPrParts.push(xmlNode('w:b'));
    if (opts.italic) rPrParts.push(xmlNode('w:i'));
    if (opts.color) rPrParts.push(xmlNode('w:color', { 'w:val': opts.color }));

    const run = xmlNode(
      'w:r',
      null,
      xmlNode('w:rPr', null, rPrParts.join('')) +
        xmlNode('w:t', { 'xml:space': 'preserve' }, escXml(text))
    );

    return xmlNode('w:p', null, xmlNode('w:pPr', null, pPrParts.join('')) + run);
  }

  function wPageBreak() {
    return xmlNode('w:p', null, xmlNode('w:r', null, xmlNode('w:br', { 'w:type': 'page' })));
  }

  function parseHtmlContainerToBlocks(container) {
    const pages = [...container.querySelectorAll('.pdf-student-page, .student-export-page')];
    const pageNodes = pages.length ? pages : [container];

    return pageNodes.map((pageEl) => {
      const blocks = [];
      const walk = (node) => {
        if (!node || node.nodeType !== 1) return;
        if (node.classList.contains('no-print') || node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return;

        // Tiêu đề đầu trang / Tiêu đề phần
        if (/^H[1-4]$/.test(node.tagName) || node.classList.contains('exam-section-title')) {
          const txt = extractCleanText(node);
          if (txt) {
            blocks.push({
              text: txt,
              bold: true,
              sizePt: node.tagName === 'H1' ? 14 : (node.tagName === 'H2' ? 13 : 12),
              align: node.tagName === 'H1' ? 'center' : 'left',
              before: 120,
              after: 80
            });
          }
          return;
        }

        // Bảng thông tin / bảng điểm
        if (node.tagName === 'TABLE') {
          node.querySelectorAll('tr').forEach((tr) => {
            const cells = [...tr.querySelectorAll('th, td')].map((td) => extractCleanText(td)).filter(Boolean);
            if (cells.length) {
              const isHead = !!tr.querySelector('th');
              blocks.push({ text: cells.join('   |   '), bold: isHead, sizePt: 11.5, after: 40 });
            }
          });
          return;
        }

        // Khối từng câu hỏi
        if (node.classList.contains('q-block') || node.classList.contains('review-q-item')) {
          const numEl = node.querySelector('.q-num-label, .q-title');
          const stemEl = node.querySelector('.q-stem');
          const headTxt = [extractCleanText(numEl), extractCleanText(stemEl)].filter(Boolean).join(' ');
          if (headTxt) {
            blocks.push({ text: headTxt, bold: true, sizePt: 12, before: 100, after: 40 });
          }

          // Phương án ABCD
          node.querySelectorAll('.mcq-opt').forEach((opt) => {
            const lb = extractCleanText(opt.querySelector('.mcq-opt-label'));
            const ct = extractCleanText(opt.querySelector('.q-content')) || extractCleanText(opt);
            const isCorrect = opt.classList.contains('is-correct') || opt.classList.contains('correct');
            const isWrong = opt.classList.contains('is-wrong') || opt.classList.contains('wrong');
            const isPicked = opt.classList.contains('selected') || opt.classList.contains('is-selected') || isWrong;
            let tag = '';
            if (isCorrect && isPicked) tag = '  [HS chọn — ĐÚNG]';
            else if (isWrong) tag = '  [HS chọn — SAI]';
            else if (isCorrect) tag = '  [Đáp án đúng]';
            const line = lb && !ct.startsWith(lb) ? `${lb} ${ct}${tag}` : `${ct}${tag}`;
            blocks.push({
              text: line,
              bold: isCorrect || isWrong,
              color: isWrong ? 'B91C1C' : (isCorrect ? '0F766E' : '000000'),
              indentLeft: 320,
              sizePt: 11.5,
              after: 30
            });
          });

          // Đúng / Sai
          node.querySelectorAll('.tf-row').forEach((row) => {
            const txt = extractCleanText(row);
            if (txt) blocks.push({ text: txt, indentLeft: 320, sizePt: 11.5, after: 30 });
          });

          // Trả lời ngắn / Tự luận / Lời giải
          node.querySelectorAll('.short-answer-wrap, .explanation-box, .q-explanation, .student-ans-line').forEach((box) => {
            const txt = extractCleanText(box);
            if (txt) {
              const isExpl = box.classList.contains('explanation-box') || box.classList.contains('q-explanation');
              blocks.push({
                text: txt,
                italic: isExpl,
                indentLeft: 240,
                sizePt: 11.5,
                color: isExpl ? '334155' : '000000',
                after: 50
              });
            }
          });
          return;
        }

        // Đoạn thông thường nếu không có phần tử con cấu trúc lớn
        const hasComplexChild = node.querySelector('h1, h2, h3, h4, table, .q-block, .review-q-item, .exam-section-title');
        if (!hasComplexChild) {
          const txt = extractCleanText(node);
          if (txt) {
            const isHeader = node.classList.contains('pdf-header') || node.classList.contains('student-meta');
            blocks.push({
              text: txt,
              bold: isHeader,
              bottomBorder: isHeader,
              sizePt: 12,
              after: 60
            });
          }
          return;
        }

        [...node.children].forEach(walk);
      };

      walk(pageEl);
      return blocks;
    });
  }

  async function exportHtmlToDocx(htmlContent, fileBaseName) {
    const temp = document.createElement('div');
    temp.innerHTML = htmlContent;
    const pagesBlocks = parseHtmlContainerToBlocks(temp);

    // Nếu JSZip chưa nạp kịp, rơi về định dạng Word HTML sạch (.doc)
    if (typeof window.JSZip === 'undefined') {
      const docHtml = `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><style>body{font-family:"Times New Roman",serif;font-size:12pt;line-height:1.45;color:#000;}</style></head><body>${htmlContent}</body></html>`;
      const blob = new Blob(['\ufeff' + docHtml], { type: 'application/msword;charset=utf-8' });
      triggerDownload(blob, sanitizeFilename(fileBaseName) + '.doc');
      return;
    }

    const bodyParagraphs = [];
    pagesBlocks.forEach((blocks, pIdx) => {
      if (pIdx > 0) bodyParagraphs.push(wPageBreak());
      if (!blocks.length) {
        bodyParagraphs.push(wParagraph('(Trống)', { italic: true }));
      } else {
        blocks.forEach((b) => bodyParagraphs.push(wParagraph(b.text, b)));
      }
    });

    // Khổ giấy A4 chuẩn (11906 x 16838 twips), lề 18mm
    const sectPr = xmlNode(
      'w:sectPr',
      null,
      xmlNode('w:pgSz', { 'w:w': '11906', 'w:h': '16838' }) +
        xmlNode('w:pgMar', { 'w:top': '1020', 'w:right': '1020', 'w:bottom': '1020', 'w:left': '1134', 'w:header': '567', 'w:footer': '567' })
    );

    const nsWord = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const nsRel = 'http://schemas.openxmlformats.org/package/2006/relationships';
    const nsCt = 'http://schemas.openxmlformats.org/package/2006/content-types';

    const documentXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      xmlNode('w:document', { 'xmlns:w': nsWord }, xmlNode('w:body', null, bodyParagraphs.join('') + sectPr));

    const contentTypesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      xmlNode(
        'Types',
        { xmlns: nsCt },
        xmlNode('Default', { Extension: 'rels', ContentType: 'application/vnd.openxmlformats-package.relationships+xml' }) +
          xmlNode('Default', { Extension: 'xml', ContentType: 'application/xml' }) +
          xmlNode('Override', {
            PartName: '/word/document.xml',
            ContentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'
          })
      );

    const rootRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      xmlNode(
        'Relationships',
        { xmlns: nsRel },
        xmlNode('Relationship', {
          Id: 'rId1',
          Type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument',
          Target: 'word/document.xml'
        })
      );

    const docRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      xmlNode('Relationships', { xmlns: nsRel }, '');

    const zip = new window.JSZip();
    zip.file('[Content_Types].xml', contentTypesXml);
    zip.folder('_rels').file('.rels', rootRelsXml);
    const wordDir = zip.folder('word');
    wordDir.file('document.xml', documentXml);
    wordDir.folder('_rels').file('document.xml.rels', docRelsXml);

    const blob = await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
    triggerDownload(blob, sanitizeFilename(fileBaseName) + '.docx');
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1500);
  }

  // ===================================================================
  // 3. HỘP THOẠI CHỌN ĐỊNH DẠNG XUẤT BÀI LÀM (PDF SẠCH / WORD .DOCX)
  // ===================================================================
  const WORK_PRINT_CSS = `
    .pdf-student-page { page-break-after: always; padding-bottom: 8px; }
    .pdf-student-page:last-child { page-break-after: auto; }
    .pdf-header, .student-meta { border-bottom: 1.5px solid #1e293b; padding-bottom: 8px; margin-bottom: 12px; }
    .exam-section-title { font-weight: 700; text-transform: uppercase; margin: 12px 0 6px; padding: 4px 8px; background: #f1f5f9; border-left: 3px solid #07A4B5; }
    .q-block { margin-bottom: 10px; padding: 8px 10px; border: 1px solid #e2e8f0; border-radius: 6px; page-break-inside: avoid; }
    .q-num-label { font-weight: 700; color: #0f766e; }
    .mcq-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; margin-top: 6px; }
    .mcq-opt { padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 4px; display: flex; gap: 6px; }
    .mcq-opt.is-correct, .mcq-opt.correct { border-color: #16a34a; background: #f0fdf4; font-weight: 700; }
    .mcq-opt.is-wrong, .mcq-opt.wrong { border-color: #dc2626; background: #fef2f2; color: #991b1b; }
    .tf-row { display: flex; justify-content: space-between; gap: 8px; padding: 3px 0; border-bottom: 1px dashed #e2e8f0; }
    .explanation-box, .q-explanation { margin-top: 6px; padding: 6px 8px; background: #f8fafc; border-left: 2.5px solid #64748b; font-style: italic; font-size: 11pt; }
    .no-print { display: none !important; }
  `;

  function printCleanWork(html, title, isOmrSheet) {
    const css = isOmrSheet
      ? `@page { size: A4 portrait; margin: 0; } body { margin: 0; padding: 0; } svg, img, canvas { display: block; width: 210mm; height: 297mm; max-width: 100%; }`
      : WORK_PRINT_CSS;

    if (window.NP_V35 && typeof window.NP_V35.printHtmlClean === 'function') {
      window.NP_V35.printHtmlClean(html, title, css);
    } else {
      origWindowPrint();
    }
  }

  function openExportFormatChooser(html, defaultTitle) {
    const title = defaultTitle || 'Bai_lam_chi_tiet';
    const pageCount = (html.match(/pdf-student-page/g) || []).length || 1;
    const desc = pageCount > 1
      ? `Đã chuẩn bị sẵn <strong>${pageCount} bài làm học sinh</strong> (tự ngắt trang riêng từng em, sạch 100% không dính giao diện màn hình).`
      : `Đã chuẩn bị sẵn <strong>chi tiết bài làm học sinh</strong> (sạch 100%, không dính thanh công cụ hay màn hình web).`;

    if (window.NP && typeof window.NP.openModal === 'function') {
      window.NP.openModal({
        title: 'Chọn định dạng xuất bài làm',
        icon: 'download',
        bodyHtml: `
          <div style="font-size:13.5px; line-height:1.55; color:var(--text-sub,#475569); margin-bottom:14px;">${desc}</div>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(190px, 1fr)); gap:10px;">
            <button type="button" id="v35-pick-pdf" class="btn btn-primary" style="height:auto; padding:14px 12px; flex-direction:column; gap:6px; border-radius:14px;">
              <strong style="font-size:14.5px;">Xuất / In PDF sạch (A4)</strong>
              <span style="font-size:12px; opacity:0.9; font-weight:400;">Giữ nguyên công thức &amp; màu đúng/sai</span>
            </button>
            <button type="button" id="v35-pick-docx" class="btn btn-soft" style="height:auto; padding:14px 12px; flex-direction:column; gap:6px; border-radius:14px;">
              <strong style="font-size:14.5px;">Tải file Word (.docx)</strong>
              <span style="font-size:12px; opacity:0.85; font-weight:400;">Chỉnh sửa trực tiếp, lưu hồ sơ chuyên môn</span>
            </button>
          </div>
        `,
        footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
      });

      const pdfBtn = document.getElementById('v35-pick-pdf');
      const docxBtn = document.getElementById('v35-pick-docx');

      if (pdfBtn) {
        pdfBtn.onclick = () => {
          window.NP.closeModal();
          printCleanWork(html, title, false);
        };
      }
      if (docxBtn) {
        docxBtn.onclick = async () => {
          docxBtn.disabled = true;
          docxBtn.innerHTML = '<strong>Đang đóng gói Word (.docx)...</strong>';
          try {
            await exportHtmlToDocx(html, title);
            window.NP.closeModal();
            if (window.NP.toast) window.NP.toast('Đã xuất file Word (.docx) bài làm thành công!', 'success');
          } catch (err) {
            docxBtn.disabled = false;
            if (window.NP.toast) window.NP.toast('Lỗi xuất Word: ' + err.message, 'error');
          }
        };
      }
    } else {
      printCleanWork(html, title, false);
    }
  }

  // ===================================================================
  // 4. CHẶN WINDOW.PRINT() ĐỂ KHÔNG BAO GIỜ IN RA CẢ MÀN HÌNH
  // ===================================================================
  function isOmrSheetMarkup(rootEl) {
    if (!rootEl) return false;
    const html = rootEl.innerHTML || '';
    return /cv\s*1239|omr-sheet|phieu-to|phiếu trả lời trắc nghiệm/i.test(html) &&
      (!!rootEl.querySelector('svg, canvas') || html.includes('data:image/svg') || html.includes('data:image/png'));
  }

  function extractVisibleWorkFallback() {
    const modalBody = document.querySelector('#modal-root .modal-body');
    if (modalBody && modalBody.querySelector('.q-block, .review-q-item, .exam-paper')) {
      const mTitle = document.querySelector('#modal-root .modal-title')?.textContent?.trim() || 'Bai_lam_hoc_sinh';
      return { html: `<h2>${mTitle}</h2>` + modalBody.innerHTML, title: mTitle };
    }
    const paper = document.querySelector('.exam-paper');
    if (paper) {
      const pTitle = document.querySelector('.page-title, .exam-title')?.textContent?.trim() || 'Bai_lam_chi_tiet';
      return { html: `<h2>${pTitle}</h2>` + paper.innerHTML, title: pTitle };
    }
    return null;
  }

  window.print = function () {
    const printRoot = document.getElementById('print-root');
    if (printRoot && printRoot.innerHTML.trim().length > 20) {
      const html = printRoot.innerHTML;
      const isOmr = isOmrSheetMarkup(printRoot);
      const firstH = printRoot.querySelector('h1, h2, h3, strong')?.textContent?.trim() || 'Bai_lam_hoc_sinh';
      // Dọn sạch print-root sau khi lấy xong nội dung để không làm rác DOM
      printRoot.innerHTML = '';

      if (isOmr) {
        printCleanWork(html, 'Phieu_tra_loi_trac_nghiem_CV1239', true);
      } else {
        openExportFormatChooser(html, firstH);
      }
      return;
    }

    // Dự phòng: trường hợp nút in trên màn hình xem bài làm gọi trực tiếp window.print()
    const fallback = extractVisibleWorkFallback();
    if (fallback) {
      openExportFormatChooser(fallback.html, fallback.title);
      return;
    }

    origWindowPrint();
  };

  // Gắn thêm nhãn gợi ý rõ ràng trên nút Xuất PDF bài làm (nếu có)
  function enhanceExportButtons() {
    document.querySelectorAll('button').forEach((btn) => {
      if (btn.dataset.v35ExportLabeled === '1') return;
      const txt = (btn.textContent || '').trim();
      if (/^Xuất PDF bài làm$/i.test(txt) || /^In \/ Lưu PDF bài làm$/i.test(txt)) {
        btn.dataset.v35ExportLabeled = '1';
        btn.title = 'Hỗ trợ chọn xuất PDF sạch (A4) hoặc file Word (.docx)';
      }
    });
  }

  function boot() {
    enhanceExportButtons();
    const obs = new MutationObserver(() => enhanceExportButtons());
    obs.observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
  }

  window.NP_V35_EXPORT = {
    __loaded: true,
    exportHtmlToDocx,
    openExportFormatChooser,
    printCleanWork
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
