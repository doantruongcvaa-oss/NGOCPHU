// =====================================================================
// THẦY PHÚ VẬT LÝ — v35-docx-key.js (GIAI ĐOẠN 3.2)
// Chuẩn hóa file Word (.docx) Đáp án & Hướng dẫn chấm khi đảo đề:
// 1. Bảng dọc gộp 3 phần chuẩn mẫu (Phần | Câu | Mã 0201 | Mã 0202...)
//    căn giữa ngang & dọc, lặp hàng tiêu đề qua trang, chữ đen chuẩn in.
// 2. Phân cấp Đậm – Nhạt – Nghiêng theo chuẩn Nghị định 30 – Khảo thí –
//    Dàn trang – Pháp chế (tách chỉ mục Câu thường với Đáp án đậm).
// 3. Tự động khôi phục dữ liệu Phần II Đúng – Sai nếu bản cũ bị xuất "----",
//    tách thoáng "Đ - Đ - S - S" & đồng bộ thang điểm CV 7991 / chia đều.
// 4. Hỗ trợ định dạng Bảng hướng dẫn chấm Tự luận + Lưu ý pháp chế &
//    Chân trang chữ đứng có đường kẻ ngang phía trên.
// =====================================================================

(function () {
  if (window.NP_V35_DOCX_KEY && window.NP_V35_DOCX_KEY.__loaded) return;

  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const M_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
  const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const CT_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';

  // Khổ giấy A4 (11906 x 16838 twips), lề Trái 1.8cm (1020), Phải 1.5cm (850)
  const USABLE_W = 10036;

  // Bộ nhớ đệm nhẹ phục vụ khôi phục đáp án Phần II (Đúng/Sai) & Tự luận
  const cache = {
    tfTruthByNormText: new Map(), // norm(mệnh đề) -> true/false
    tfScale: null,                // { '1': 10, '2': 25, '3': 50, '4': 100 }
    essayQuestions: [],           // [{ title, content, explanation, points }]
    recoveredTfByCode: {}         // { '0201': ['Đ - Đ - S - S', ...], ... }
  };

  function escXml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function normKey(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .replace(/\$\$?/g, '')
      .replace(/\\[a-zA-Z]+/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '')
      .toLowerCase()
      .slice(0, 120);
  }

  function getPlainText(node) {
    if (!node) return '';
    const tNodes = node.getElementsByTagNameNS(W_NS, 't');
    let out = '';
    for (let i = 0; i < tNodes.length; i++) out += tNodes[i].textContent || '';
    return out;
  }

  function getRichRunsXml(text, opts = {}) {
    if (window.NP_V35_DOCX_EXAM && typeof window.NP_V35_DOCX_EXAM.buildRichRunsFromMixedText === 'function') {
      return window.NP_V35_DOCX_EXAM.buildRichRunsFromMixedText(text, opts);
    }
    const sz = String(Math.round((opts.sizePt || 12) * 2));
    let rPr =
      `<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>` +
      `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`;
    if (opts.bold) rPr += '<w:b/>';
    if (opts.italic) rPr += '<w:i/>';
    rPr += `<w:color w:val="${opts.color || '000000'}"/>`;
    return `<w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${escXml(text)}</w:t></w:r>`;
  }

  function makeP(runsXml, opts = {}) {
    const jc = opts.align ? `<w:jc w:val="${opts.align}"/>` : '';
    const keepNext = opts.keepNext ? '<w:keepNext/>' : '';
    const ind = opts.indentLeft ? `<w:ind w:left="${opts.indentLeft}"/>` : '';
    const bdr = opts.boxBorder
      ? `<w:pBdr>` +
        `<w:top w:val="single" w:sz="4" w:space="5" w:color="94A3B8"/>` +
        `<w:left w:val="single" w:sz="12" w:space="8" w:color="334155"/>` +
        `<w:bottom w:val="single" w:sz="4" w:space="5" w:color="94A3B8"/>` +
        `<w:right w:val="single" w:sz="4" w:space="8" w:color="94A3B8"/>` +
        `</w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>`
      : '';
    return (
      `<w:p>` +
      `<w:pPr>` +
      bdr +
      `<w:spacing w:before="${opts.before ?? 30}" w:after="${opts.after ?? 40}" w:line="${opts.line ?? 260}" w:lineRule="auto"/>` +
      ind +
      keepNext +
      jc +
      `</w:pPr>` +
      runsXml +
      `</w:p>`
    );
  }

  // ===================================================================
  // 1. GHI NHỚ DỮ LIỆU PHẦN II & TỰ LUẬN ĐỂ CỨU LỖI "----"
  // ===================================================================
  function ingestQuestionsForRecovery(questions, examMeta) {
    if (examMeta && examMeta.true_false_scale) {
      cache.tfScale = examMeta.true_false_scale;
    }
    if (!Array.isArray(questions) || !questions.length) return;

    const essays = [];
    questions.forEach((q, idx) => {
      if (!q) return;

      // Ghi nhớ chân trị từng mệnh đề Đúng/Sai
      if (q.q_type === 'true_false' || q.section_number === 2) {
        const ca = q.correct_answer || {};
        const opts = Array.isArray(q.options) ? q.options : [];
        opts.forEach((o) => {
          if (!o || !o.id) return;
          const idLow = String(o.id).toLowerCase();
          const idUp = idLow.toUpperCase();
          let val = ca[idLow];
          if (val === undefined) val = ca[idUp];
          if (val === undefined && typeof o.is_correct === 'boolean') val = o.is_correct;
          if (val === undefined && typeof o.isCorrect === 'boolean') val = o.isCorrect;
          if (val === undefined && typeof o.correct === 'boolean') val = o.correct;

          if (typeof val === 'boolean') {
            // Đồng bộ luôn cờ is_correct/isCorrect lên option để module-shuffler đọc được ngay
            o.is_correct = val;
            o.isCorrect = val;
            o.correct = val;
            const nk = normKey(o.text);
            if (nk.length >= 6) cache.tfTruthByNormText.set(nk, val);
          }
        });
      }

      // Ghi nhớ câu Tự luận (nếu có)
      if (q.q_type === 'essay' || q.section_number === 4) {
        essays.push({
          num: essays.length + 1,
          points: Number(q.points || 0),
          content: q.content_md || '',
          explanation: q.explanation_md || ''
        });
      }
    });

    if (essays.length) cache.essayQuestions = essays;
  }

  function hookDataSources() {
    if (!window.NP) return;

    // 1. Hook NP.DocxParser.parseExamText & applyQuickKeys
    if (window.NP.DocxParser) {
      if (typeof window.NP.DocxParser.parseExamText === 'function' && !window.NP.DocxParser.parseExamText.__v35KeyHooked) {
        const origParse = window.NP.DocxParser.parseExamText;
        const wrapped = function () {
          const res = origParse.apply(this, arguments);
          try { if (res && res.questions) ingestQuestionsForRecovery(res.questions, null); } catch (e) {}
          return res;
        };
        wrapped.__v35KeyHooked = true;
        window.NP.DocxParser.parseExamText = wrapped;
      }
      if (typeof window.NP.DocxParser.applyQuickKeys === 'function' && !window.NP.DocxParser.applyQuickKeys.__v35KeyHooked) {
        const origQuick = window.NP.DocxParser.applyQuickKeys;
        const wrappedQ = function (questions) {
          const r = origQuick.apply(this, arguments);
          try { ingestQuestionsForRecovery(questions, null); } catch (e) {}
          return r;
        };
        wrappedQ.__v35KeyHooked = true;
        window.NP.DocxParser.applyQuickKeys = wrappedQ;
      }
    }

    // 2. Hook NP.rpc để bắt chi tiết đề tải từ kho Supabase
    if (typeof window.NP.rpc === 'function' && !window.NP.rpc.__v35KeyHooked) {
      const origRpc = window.NP.rpc;
      const wrappedRpc = async function (fnName) {
        const res = await origRpc.apply(this, arguments);
        try {
          if (fnName === 'rpc_teacher_get_exam_detail' && res && res.questions) {
            ingestQuestionsForRecovery(res.questions, res.exam || null);
          }
        } catch (e) {}
        return res;
      };
      wrappedRpc.__v35KeyHooked = true;
      window.NP.rpc = wrappedRpc;
    }
  }

  // Quét thụ động từng file MaDe_XXXX.docx vừa sinh để đối chiếu chính xác thứ tự a,b,c,d sau khi đảo
  async function scanShuffledExamForTfRecovery(zip) {
    if (cache.tfTruthByNormText.size === 0) return;
    const docEntry = zip.file('word/document.xml');
    if (!docEntry) return;
    const xmlStr = await docEntry.async('string');
    if (!xmlStr || /ĐÁP\s+ÁN\s+VÀ\s+HƯỚNG\s+DẪN\s+CHẤM|BẢNG\s+ĐÁP\s+ÁN/i.test(xmlStr.slice(0, 6000))) return;

    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length > 0) return;
    const pNodes = [...doc.getElementsByTagNameNS(W_NS, 'p')];

    let examCode = '';
    let inSection2 = false;
    const qTfList = [];
    let curMap = null;

    const flushCur = () => {
      if (!curMap) return;
      const letters = ['a', 'b', 'c', 'd'].map((k) => {
        if (curMap[k] === true) return 'Đ';
        if (curMap[k] === false) return 'S';
        return '—';
      });
      qTfList.push(letters.join(' - '));
      curMap = null;
    };

    for (const p of pNodes) {
      const txt = getPlainText(p).replace(/\s+/g, ' ').trim();
      if (!txt) continue;

      if (!examCode) {
        const mc = txt.match(/Mã\s*đề\s*:?\s*([A-Za-z0-9]+)/i);
        if (mc) examCode = mc[1].trim();
      }

      if (/^PHẦN\s+(II|2)\b/i.test(txt) && /ĐÚNG/i.test(txt)) {
        inSection2 = true;
        continue;
      }
      if (inSection2 && /^PHẦN\s+(III|IV|3|4)\b/i.test(txt)) {
        flushCur();
        inSection2 = false;
        break;
      }

      if (inSection2) {
        if (/^Câu\s+\d+/i.test(txt)) {
          flushCur();
          curMap = {};
          continue;
        }
        const mOpt = txt.match(/^([a-d])\)\s*(.+)$/);
        if (mOpt && curMap) {
          const id = mOpt[1].toLowerCase();
          const nk = normKey(mOpt[2]);
          if (cache.tfTruthByNormText.has(nk)) {
            curMap[id] = cache.tfTruthByNormText.get(nk);
          } else {
            // So khớp gần đúng theo tiền tố 32 ký tự đầu (phòng trường hợp khác nhẹ dấu câu)
            const prefix = nk.slice(0, 32);
            for (const [k, v] of cache.tfTruthByNormText.entries()) {
              if (prefix.length >= 12 && (k.startsWith(prefix) || nk.startsWith(k.slice(0, 32)))) {
                curMap[id] = v;
                break;
              }
            }
          }
        }
      }
    }
    flushCur();

    if (examCode && qTfList.length > 0) {
      cache.recoveredTfByCode[examCode] = qTfList;
    }
  }

  // ===================================================================
  // 2. PHÂN TÍCH FILE ĐÁP ÁN CŨ (BẢNG NGANG -> DỮ LIỆU CHUẨN HÓA)
  // ===================================================================
  function formatTfCell(raw, code, qIndex) {
    const s = String(raw || '').trim();
    const cleaned = s.toUpperCase().replace(/[^ĐSDTF]/g, '');

    // Nếu bản gốc có đủ dữ liệu Đ/S hợp lệ -> tách thoáng "Đ - Đ - S - S"
    if (cleaned.length >= 2) {
      return cleaned
        .split('')
        .map((ch) => (ch === 'D' || ch === 'T' || ch === 'Đ' ? 'Đ' : 'S'))
        .join(' - ');
    }

    // Nếu bản gốc bị lỗi "----" -> lấy từ dữ liệu đã khôi phục theo đúng mã đề
    const rec = cache.recoveredTfByCode[code];
    if (rec && rec[qIndex] && /[ĐS]/.test(rec[qIndex])) {
      return rec[qIndex];
    }

    return '—  —  —  —';
  }

  function extractKeyDataFromDocument(doc) {
    const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
    if (!body) return null;

    const cfg = (window.NP && window.NP.CONFIG) || {};
    const info = {
      dept: (cfg.DEPARTMENT_NAME || 'SỞ GIÁO DỤC VÀ ĐÀO TẠO TP. ĐỒNG NAI').replace(/^SỞ\s+GD&ĐT/i, 'SỞ GIÁO DỤC VÀ ĐÀO TẠO'),
      school: cfg.SCHOOL_NAME || 'TRƯỜNG THPT CHU VĂN AN A',
      examTitle: 'ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM',
      subjectLine: '',
      schoolYear: '',
      codes: [],
      p1Score: '',
      p2Score: '',
      p3Score: '',
      p2RuleText: '',
      sections: {
        1: [], // [{ qNum, byCode: { '0201': 'B', ... } }]
        2: [],
        3: []
      },
      extraEssayParagraphs: []
    };

    const children = [...body.childNodes].filter((n) => n.nodeType === 1);
    let currentSection = 0;
    let inEssaySection = false;

    for (const el of children) {
      if (el.localName === 'p') {
        const txt = getPlainText(el).replace(/\s+/g, ' ').trim();
        if (!txt) continue;

        if (/SỞ\s+(GD|GIÁO DỤC)/i.test(txt) && !info.seenDept) {
          info.dept = txt.replace(/TP\.(\S)/g, 'TP. $1').toUpperCase();
          info.seenDept = true;
          continue;
        }
        if (/TRƯỜNG\s+/i.test(txt) && currentSection === 0) {
          info.school = txt.toUpperCase();
          continue;
        }
        if (/ĐÁP\s+ÁN\s+VÀ\s+HƯỚNG\s+DẪN\s+CHẤM/i.test(txt) && currentSection === 0) {
          info.examTitle = txt.replace(/\s*\(\d+\s*MÃ\s*ĐỀ\)\s*/i, '').trim().toUpperCase();
          continue;
        }
        if (/Môn\s*:|Năm\s*học\s*:|Mã\s*đề\s*:/i.test(txt) && currentSection === 0) {
          const mSub = txt.match(/Môn\s*:\s*([^|]+)/i);
          const mYr = txt.match(/Năm\s*học\s*:\s*([^|]+)/i);
          const mCodes = txt.match(/Mã\s*đề\s*:\s*(.+)$/i);
          if (mSub) info.subjectLine = 'MÔN: ' + mSub[1].replace(/\s*-\s*/g, ' – ').trim().toUpperCase();
          if (mYr) info.schoolYear = 'NĂM HỌC ' + mYr[1].replace(/\s*-\s*/g, ' – ').trim().toUpperCase();
          if (mCodes) {
            info.codes = mCodes[1].split(/[,;|]+/).map((x) => x.trim()).filter(Boolean);
          }
          continue;
        }

        // Nhận diện chuyển phần
        if (/^(I\.|PHẦN\s+I\b)/i.test(txt) && /NHIỀU\s+PHƯƠNG\s+ÁN|LỰA\s+CHỌN/i.test(txt)) {
          currentSection = 1;
          const ms = txt.match(/\(([^)]*điểm[^)]*)\)/i);
          if (ms) info.p1Score = ms[1];
          continue;
        }
        if (/^(II\.|PHẦN\s+II\b)/i.test(txt) && /ĐÚNG\s*[–\-]?\s*SAI/i.test(txt)) {
          currentSection = 2;
          const ms = txt.match(/\(([^)]*điểm[^)]*)\)/i);
          if (ms) info.p2Score = ms[1];
          continue;
        }
        if (/^(III\.|PHẦN\s+III\b)/i.test(txt) && /TRẢ\s+LỜI\s+NGẮN/i.test(txt)) {
          currentSection = 3;
          const ms = txt.match(/\(([^)]*điểm[^)]*)\)/i);
          if (ms) info.p3Score = ms[1];
          continue;
        }
        if (/^(IV\.|PHẦN\s+(IV|II\s*[–\-]\s*TỰ\s+LUẬN)|B\.\s*TỰ\s+LUẬN)/i.test(txt) || (/TỰ\s+LUẬN/i.test(txt) && txt.length < 90)) {
          currentSection = 4;
          inEssaySection = true;
          continue;
        }
        if (/^Quy\s+tắc\s+chấm/i.test(txt)) {
          info.p2RuleText = txt;
          continue;
        }
        if (inEssaySection) {
          info.extraEssayParagraphs.push(txt);
        }
      } else if (el.localName === 'tbl' && currentSection >= 1 && currentSection <= 3) {
        const rows = [...el.getElementsByTagNameNS(W_NS, 'tr')];
        if (rows.length < 2) continue;

        const matrix = rows.map((tr) =>
          [...tr.getElementsByTagNameNS(W_NS, 'tc')].map((tc) => getPlainText(tc).replace(/\s+/g, ' ').trim())
        );

        const header = matrix[0];
        const qCols = header.slice(1).map((h, i) => {
          const m = h.match(/(\d+)/);
          return m ? m[1] : String(i + 1);
        });

        const codeSet = new Set(info.codes);
        const byQ = qCols.map((qn) => ({ qNum: qn, byCode: {} }));

        for (let r = 1; r < matrix.length; r++) {
          const row = matrix[r];
          const code = (row[0] || '').replace(/^Mã\s*(đề)?\s*:?\s*/i, '').trim();
          if (!code) continue;
          codeSet.add(code);
          for (let c = 1; c < row.length && c - 1 < byQ.length; c++) {
            byQ[c - 1].byCode[code] = (row[c] || '').trim();
          }
        }

        info.codes = [...codeSet];
        info.sections[currentSection] = byQ;
      }
    }

    const totalQ = info.sections[1].length + info.sections[2].length + info.sections[3].length;
    if (totalQ === 0 || info.codes.length === 0) return null;

    // Chuẩn hóa dòng quy tắc chấm Phần II theo đúng thang điểm đang dùng (nếu có trong cache)
    if (cache.tfScale && cache.tfScale['1'] !== undefined) {
      const s = cache.tfScale;
      const fmtPt = (pct) => (Number(pct || 0) / 100).toFixed(2).replace('.', ',');
      info.p2RuleText = `Quy tắc chấm Phần II (chuẩn điểm/câu 1,0đ): Đúng 1 ý: ${fmtPt(s['1'])}đ; Đúng 2 ý: ${fmtPt(s['2'])}đ; Đúng 3 ý: ${fmtPt(s['3'])}đ; Đúng 4 ý: ${fmtPt(s['4'])}đ.`;
    }

    return info;
  }

  // ===================================================================
  // 3. DỰNG BẢNG DỌC GỘP 3 PHẦN & HƯỚNG DẪN CHẤM CHUẨN ĐA CHUYÊN GIA
  // ===================================================================
  function buildCellXml(widthTwips, contentXml, opts = {}) {
    let tcPr = `<w:tcW w:w="${widthTwips}" w:type="dxa"/>`;
    if (opts.vMerge === 'restart') tcPr += `<w:vMerge w:val="restart"/>`;
    else if (opts.vMerge === 'continue') tcPr += `<w:vMerge/>`;
    if (opts.fill) tcPr += `<w:shd w:val="clear" w:color="auto" w:fill="${opts.fill}"/>`;
    tcPr += `<w:vAlign w:val="${opts.vAlign || 'center'}"/>`;
    return `<w:tc><w:tcPr>${tcPr}</w:tcPr>${contentXml}</w:tc>`;
  }

  function buildUnifiedAnswerTableXml(info) {
    const nCodes = info.codes.length;
    const colPartW = nCodes > 6 ? 1950 : 2450;
    const colNumW = nCodes > 6 ? 700 : 850;
    const remainW = USABLE_W - colPartW - colNumW;
    const colCodeW = Math.floor(remainW / nCodes);
    const lastColW = remainW - colCodeW * (nCodes - 1);
    const codeWidths = info.codes.map((_, i) => (i === nCodes - 1 ? lastColW : colCodeW));
    const cellPt = nCodes > 6 ? 10.5 : 11.5;

    const tblBorders =
      `<w:tblBorders>` +
      `<w:top w:val="single" w:sz="8" w:space="0" w:color="000000"/>` +
      `<w:left w:val="single" w:sz="8" w:space="0" w:color="000000"/>` +
      `<w:bottom w:val="single" w:sz="8" w:space="0" w:color="000000"/>` +
      `<w:right w:val="single" w:sz="8" w:space="0" w:color="000000"/>` +
      `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="475569"/>` +
      `<w:insideV w:val="single" w:sz="4" w:space="0" w:color="475569"/>` +
      `</w:tblBorders>`;

    const tblCellMar =
      `<w:tblCellMar>` +
      `<w:top w:w="55" w:type="dxa"/><w:left w:w="65" w:type="dxa"/>` +
      `<w:bottom w:w="55" w:type="dxa"/><w:right w:w="65" w:type="dxa"/>` +
      `</w:tblCellMar>`;

    const gridCols =
      `<w:gridCol w:w="${colPartW}"/><w:gridCol w:w="${colNumW}"/>` +
      codeWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');

    // Hàng tiêu đề (lặp lại tự động nếu bảng kéo sang trang 2)
    const headerRow =
      `<w:tr>` +
      `<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>` +
      buildCellXml(colPartW, makeP(getRichRunsXml('Phần', { sizePt: cellPt, bold: true }), { align: 'center', before: 20, after: 20 }), { fill: 'EEF2F6' }) +
      buildCellXml(colNumW, makeP(getRichRunsXml('Câu', { sizePt: cellPt, bold: true }), { align: 'center', before: 20, after: 20 }), { fill: 'EEF2F6' }) +
      info.codes
        .map((c, idx) =>
          buildCellXml(
            codeWidths[idx],
            makeP(getRichRunsXml(`Mã ${c}`, { sizePt: cellPt, bold: true }), { align: 'center', before: 20, after: 20 }),
            { fill: 'EEF2F6' }
          )
        )
        .join('') +
      `</w:tr>`;

    const sectionSpecs = [
      {
        num: 1,
        label: 'I. Trắc nghiệm nhiều lựa chọn',
        sub: info.p1Score ? `(${info.p1Score})` : ''
      },
      {
        num: 2,
        label: 'II. Trắc nghiệm đúng – sai',
        sub: info.p2Score ? `(${info.p2Score})` : ''
      },
      {
        num: 3,
        label: 'III. Trả lời ngắn',
        sub: info.p3Score ? `(${info.p3Score})` : ''
      }
    ];

    let anyMissingTf = false;
    const rowsXml = [];

    for (const sec of sectionSpecs) {
      const items = info.sections[sec.num] || [];
      if (!items.length) continue;

      items.forEach((item, rIdx) => {
        // Cột 0: Tên phần (gộp dọc vMerge, in Đậm, căn giữa)
        let partCell = '';
        if (rIdx === 0) {
          const partInner =
            makeP(getRichRunsXml(sec.label, { sizePt: 11, bold: true }), { align: 'center', before: 15, after: sec.sub ? 10 : 15 }) +
            (sec.sub ? makeP(getRichRunsXml(sec.sub, { sizePt: 10.5, italic: true }), { align: 'center', before: 0, after: 15 }) : '');
          partCell = buildCellXml(colPartW, partInner, { vMerge: 'restart', fill: 'FAFAFA' });
        } else {
          partCell = buildCellXml(colPartW, '<w:p/>', { vMerge: 'continue', fill: 'FAFAFA' });
        }

        // Cột 1: Số thứ tự câu — CHỮ THƯỜNG (không in đậm để tách biệt với đáp án)
        const numCell = buildCellXml(
          colNumW,
          makeP(getRichRunsXml(String(item.qNum), { sizePt: cellPt, bold: false }), { align: 'center', before: 15, after: 15 })
        );

        // Các cột Mã đề: ĐÁP ÁN IN ĐẬM, CĂN GIỮA NGANG & DỌC
        const codeCells = info.codes
          .map((code, cIdx) => {
            let val = item.byCode[code] || '';
            if (sec.num === 2) {
              val = formatTfCell(val, code, rIdx);
              if (!/[ĐS]/.test(val)) anyMissingTf = true;
            }
            const isPlaceholder = val === '—  —  —  —' || !val;
            return buildCellXml(
              codeWidths[cIdx],
              makeP(
                getRichRunsXml(val || '—', {
                  sizePt: cellPt,
                  bold: !isPlaceholder,
                  color: isPlaceholder ? '64748B' : '000000'
                }),
                { align: 'center', before: 15, after: 15 }
              )
            );
          })
          .join('');

        rowsXml.push(`<w:tr><w:trPr><w:cantSplit/></w:trPr>${partCell}${numCell}${codeCells}</w:tr>`);
      });
    }

    if (anyMissingTf && window.NP && typeof window.NP.toast === 'function') {
      setTimeout(() => {
        window.NP.toast('Lưu ý: Đề gốc chưa đánh dấu đáp án Đ/S ở Phần II nên cột Phần II đang để trống chờ điền.', 'warn');
      }, 300);
    }

    return (
      `<w:tbl>` +
      `<w:tblPr>` +
      `<w:tblW w:w="${USABLE_W}" w:type="dxa"/>` +
      `<w:tblLayout w:type="fixed"/>` +
      tblBorders +
      tblCellMar +
      `</w:tblPr>` +
      `<w:tblGrid>${gridCols}</w:tblGrid>` +
      headerRow +
      rowsXml.join('') +
      `</w:tbl>`
    );
  }

  function buildEssaySectionXml(info) {
    const hasCachedEssays = cache.essayQuestions && cache.essayQuestions.length > 0;
    const hasDocEssays = info.extraEssayParagraphs && info.extraEssayParagraphs.length > 0;
    if (!hasCachedEssays && !hasDocEssays) return '';

    const colContentW = 8336;
    const colPtW = USABLE_W - colContentW; // 1700 twips

    const tblBorders =
      `<w:tblBorders>` +
      `<w:top w:val="single" w:sz="8" w:space="0" w:color="000000"/>` +
      `<w:left w:val="single" w:sz="8" w:space="0" w:color="000000"/>` +
      `<w:bottom w:val="single" w:sz="8" w:space="0" w:color="000000"/>` +
      `<w:right w:val="single" w:sz="8" w:space="0" w:color="000000"/>` +
      `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="475569"/>` +
      `<w:insideV w:val="single" w:sz="4" w:space="0" w:color="475569"/>` +
      `</w:tblBorders>`;

    const tblCellMar =
      `<w:tblCellMar>` +
      `<w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/>` +
      `<w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/>` +
      `</w:tblCellMar>`;

    const headRow =
      `<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>` +
      buildCellXml(colContentW, makeP(getRichRunsXml('Nội dung đáp án & Các bước giải chi tiết', { sizePt: 11.5, bold: true }), { align: 'center' }), { fill: 'EEF2F6' }) +
      buildCellXml(colPtW, makeP(getRichRunsXml('Điểm chi tiết', { sizePt: 11.5, bold: true }), { align: 'center' }), { fill: 'EEF2F6' }) +
      `</w:tr>`;

    const bodyRows = [];

    if (hasCachedEssays) {
      cache.essayQuestions.forEach((eq) => {
        const ptsTxt = eq.points ? eq.points.toFixed(2).replace('.', ',').replace(/,00$/, ',0') + ' đ' : '';
        // Dòng tiêu đề Bài (in Đậm)
        bodyRows.push(
          `<w:tr><w:trPr><w:cantSplit/></w:trPr>` +
          buildCellXml(
            colContentW,
            makeP(getRichRunsXml(`BÀI ${eq.num}${ptsTxt ? ` (${ptsTxt})` : ''}`, { sizePt: 11.5, bold: true }), { before: 30, after: 30 }),
            { fill: 'F8FAFC', vAlign: 'center' }
          ) +
          buildCellXml(
            colPtW,
            makeP(getRichRunsXml(ptsTxt, { sizePt: 11.5, bold: true }), { align: 'center', before: 30, after: 30 }),
            { fill: 'F8FAFC', vAlign: 'center' }
          ) +
          `</w:tr>`
        );

        // Các dòng hướng dẫn giải: ý a), b), kết quả cuối đậm; bước trung gian chữ thường
        const explLines = String(eq.explanation || eq.content || '(Giáo viên bổ sung hướng dẫn chấm chi tiết)')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);

        const contentPs = explLines
          .map((line) => {
            const isSubHead = /^([a-d]\)|Ý\s+\d+|Đáp\s+số|Kết\s+quả|Tính\s+đúng)/i.test(line);
            return makeP(getRichRunsXml(line, { sizePt: 11.5, bold: isSubHead }), { before: 20, after: 30, line: 270 });
          })
          .join('');

        bodyRows.push(
          `<w:tr><w:trPr><w:cantSplit/></w:trPr>` +
          buildCellXml(colContentW, contentPs || '<w:p/>', { vAlign: 'top' }) +
          buildCellXml(colPtW, makeP(getRichRunsXml(ptsTxt, { sizePt: 11.5, bold: true }), { align: 'center' }), { vAlign: 'center' }) +
          `</w:tr>`
        );
      });
    } else {
      const contentPs = info.extraEssayParagraphs
        .map((line) => {
          const isBold = /^(BÀI\s+\d+|Câu\s+\d+|[a-d]\)|Đáp\s+số|Tính\s+đúng)/i.test(line);
          return makeP(getRichRunsXml(line, { sizePt: 11.5, bold: isBold }), { before: 20, after: 30, line: 270 });
        })
        .join('');
      bodyRows.push(
        `<w:tr><w:trPr><w:cantSplit/></w:trPr>` +
        buildCellXml(colContentW, contentPs || '<w:p/>', { vAlign: 'top' }) +
        buildCellXml(colPtW, '<w:p/>', { vAlign: 'center' }) +
        `</w:tr>`
      );
    }

    const titleP = makeP(getRichRunsXml('B. HƯỚNG DẪN CHẤM PHẦN TỰ LUẬN', { sizePt: 12, bold: true }), {
      before: 180,
      after: 80,
      keepNext: true
    });

    const tbl =
      `<w:tbl>` +
      `<w:tblPr><w:tblW w:w="${USABLE_W}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${tblBorders}${tblCellMar}</w:tblPr>` +
      `<w:tblGrid><w:gridCol w:w="${colContentW}"/><w:gridCol w:w="${colPtW}"/></w:tblGrid>` +
      headRow +
      bodyRows.join('') +
      `</w:tbl>`;

    const noteP =
      makeP(
        getRichRunsXml('LƯU Ý KHI CHẤM TỰ LUẬN: ', { sizePt: 11, bold: true, italic: true }) +
          getRichRunsXml(
            '1) Thí sinh giải theo cách khác đúng bản chất vật lí và toán học vẫn cho điểm tối đa tương ứng từng phần. ' +
              '2) Sai hoặc thiếu đơn vị ở kết quả cuối cùng trừ 0,25 điểm/câu (không trừ quá 0,5 điểm toàn bài tự luận).',
            { sizePt: 11, italic: true }
          ),
        { before: 120, after: 60, boxBorder: true, line: 260 }
      );

    return titleP + tbl + noteP;
  }

  function buildFullAnswerKeyDocumentXml(info) {
    const subMeta = [info.schoolYear, info.subjectLine].filter(Boolean).join('  |  ');
    const codeCountStr = String(info.codes.length).padStart(2, '0');
    const scopeLine = `(Áp dụng cho ${codeCountStr} mã đề: ${info.codes.join(', ')} – Thang điểm 10,0)`;

    const headerXml =
      // Cơ quan cấp trên: In hoa, THƯỜNG (chuẩn Nghị định 30)
      makeP(getRichRunsXml(info.dept, { sizePt: 11.5, bold: false }), { align: 'center', before: 0, after: 20 }) +
      // Đơn vị ban hành: In hoa, ĐẬM
      makeP(getRichRunsXml(info.school, { sizePt: 12, bold: true }), { align: 'center', before: 0, after: 60 }) +
      // Tên văn bản: In hoa, ĐẬM, đen thuần #000
      makeP(getRichRunsXml(info.examTitle, { sizePt: 13, bold: true }), { align: 'center', before: 20, after: 30 }) +
      // Năm học & Môn: In hoa, ĐẬM
      (subMeta ? makeP(getRichRunsXml(subMeta, { sizePt: 11.5, bold: true }), { align: 'center', before: 0, after: 30 }) : '') +
      // Phạm vi áp dụng: NGHIÊNG, thường
      makeP(getRichRunsXml(scopeLine, { sizePt: 11, italic: true }), { align: 'center', before: 0, after: 140 });

    const sectionATitle = makeP(
      getRichRunsXml('A. BẢNG ĐÁP ÁN CÁC MÃ ĐỀ TRẮC NGHIỆM (PHẦN I, II, III)', { sizePt: 12, bold: true }),
      { before: 40, after: 80, keepNext: true }
    );

    const unifiedTable = buildUnifiedAnswerTableXml(info);

    // Quy tắc chấm Phần II (Đậm-Nghiêng nhãn, Nghiêng nội dung)
    const ruleXml =
      info.sections[2].length > 0 && info.p2RuleText
        ? makeP(
            getRichRunsXml('Quy tắc chấm Phần II: ', { sizePt: 11, bold: true, italic: true }) +
              getRichRunsXml(info.p2RuleText.replace(/^Quy\s+tắc\s+chấm[^:]*:\s*/i, ''), { sizePt: 11, italic: true }),
            { before: 100, after: 60 }
          )
        : '';

    const essayXml = buildEssaySectionXml(info);

    const sectPr =
      `<w:sectPr>` +
      `<w:footerReference w:type="default" r:id="rIdV35KeyFtr"/>` +
      `<w:pgSz w:w="11906" w:h="16838"/>` +
      `<w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="1020" w:header="450" w:footer="450"/>` +
      `</w:sectPr>`;

    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:document xmlns:w="${W_NS}" xmlns:r="${R_NS}" xmlns:m="${M_NS}">` +
      `<w:body>` +
      headerXml +
      sectionATitle +
      unifiedTable +
      ruleXml +
      essayXml +
      sectPr +
      `</w:body>` +
      `</w:document>`
    );
  }

  function buildKeyFooterXml() {
    const rPr = `<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:color w:val="000000"/></w:rPr>`;
    const fld = (instr, fb) =>
      `<w:r>${rPr}<w:fldChar w:fldCharType="begin"/></w:r>` +
      `<w:r>${rPr}<w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r>` +
      `<w:r>${rPr}<w:fldChar w:fldCharType="separate"/></w:r>` +
      `<w:r>${rPr}<w:t>${fb}</w:t></w:r>` +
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
      `<w:r>${rPr}<w:t xml:space="preserve">Đáp án &amp; Hướng dẫn chấm – Trang </w:t></w:r>` +
      fld('PAGE', '1') +
      `<w:r>${rPr}<w:t>/</w:t></w:r>` +
      fld('NUMPAGES', '1') +
      `</w:p>` +
      `</w:ftr>`
    );
  }

  async function ensureFooterPackaging(zip) {
    zip.file('word/footer1.xml', buildKeyFooterXml());

    // [Content_Types].xml
    const ctEntry = zip.file('[Content_Types].xml');
    if (ctEntry) {
      const ctStr = await ctEntry.async('string');
      const ctDoc = new DOMParser().parseFromString(ctStr, 'application/xml');
      if (ctDoc.getElementsByTagName('parsererror').length === 0) {
        const hasFtr = [...ctDoc.getElementsByTagName('Override')].some(
          (o) => o.getAttribute('PartName') === '/word/footer1.xml'
        );
        if (!hasFtr) {
          const ov = ctDoc.createElementNS(CT_NS, 'Override');
          ov.setAttribute('PartName', '/word/footer1.xml');
          ov.setAttribute('ContentType', 'application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml');
          ctDoc.documentElement.appendChild(ov);
          zip.file('[Content_Types].xml', new XMLSerializer().serializeToString(ctDoc));
        }
      }
    }

    // word/_rels/document.xml.rels
    const relsPath = 'word/_rels/document.xml.rels';
    const relsEntry = zip.file(relsPath);
    if (relsEntry) {
      const relsStr = await relsEntry.async('string');
      const relsDoc = new DOMParser().parseFromString(relsStr, 'application/xml');
      if (relsDoc.getElementsByTagName('parsererror').length === 0) {
        const rels = [...relsDoc.getElementsByTagName('Relationship')];
        const exist = rels.find((r) => r.getAttribute('Id') === 'rIdV35KeyFtr');
        if (!exist) {
          const rel = relsDoc.createElementNS(REL_NS, 'Relationship');
          rel.setAttribute('Id', 'rIdV35KeyFtr');
          rel.setAttribute('Type', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer');
          rel.setAttribute('Target', 'footer1.xml');
          relsDoc.documentElement.appendChild(rel);
          zip.file(relsPath, new XMLSerializer().serializeToString(relsDoc));
        }
      }
    } else {
      zip.file(
        relsPath,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Relationships xmlns="${REL_NS}">` +
          `<Relationship Id="rIdV35KeyFtr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>` +
          `</Relationships>`
      );
    }
  }

  // ===================================================================
  // 4. ĐỘNG CƠ NÂNG CẤP FILE ĐÁP ÁN TỰ ĐỘNG QUA JSZIP
  // ===================================================================
  async function upgradeAnswerKeyDocxZip(zip) {
    const docEntry = zip.file('word/document.xml');
    if (!docEntry) return false;
    const xmlStr = await docEntry.async('string');
    if (!xmlStr) return false;

    const headSample = xmlStr.slice(0, 6000);
    const isKeyDoc = /ĐÁP\s+ÁN\s+VÀ\s+HƯỚNG\s+DẪN\s+CHẤM|BẢNG\s+ĐÁP\s+ÁN/i.test(headSample);

    if (!isKeyDoc) {
      // File đề thi -> chỉ quét thụ động Phần II để khôi phục đáp án Đ/S
      await scanShuffledExamForTfRecovery(zip);
      return false;
    }

    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length > 0) return false;

    const info = extractKeyDataFromDocument(doc);
    if (!info) return false;

    const rebuiltXml = buildFullAnswerKeyDocumentXml(info);
    zip.file('word/document.xml', rebuiltXml);
    await ensureFooterPackaging(zip);
    return true;
  }

  function hookJSZip() {
    if (typeof window.JSZip === 'undefined' || !window.JSZip.prototype) return false;
    if (window.JSZip.prototype.generateAsync.__v35KeyPatched) return true;

    const prevGen = window.JSZip.prototype.generateAsync;
    const wrappedGen = async function () {
      if (!this.__v35KeyDone && this.file && this.file('word/document.xml')) {
        this.__v35KeyDone = true;
        try {
          await upgradeAnswerKeyDocxZip(this);
        } catch (err) {
          console.warn('[v35-docx-key] Bỏ qua chuẩn hóa đáp án:', err);
        }
      }
      return prevGen.apply(this, arguments);
    };
    wrappedGen.__v35KeyPatched = true;
    window.JSZip.prototype.generateAsync = wrappedGen;
    return true;
  }

  function boot() {
    hookDataSources();
    hookJSZip();
    const iv = setInterval(() => {
      hookDataSources();
      if (hookJSZip() && window.NP && window.NP.DocxParser) clearInterval(iv);
    }, 300);
    setTimeout(() => clearInterval(iv), 15000);
  }

  window.NP_V35_DOCX_KEY = {
    __loaded: true,
    upgradeAnswerKeyDocxZip,
    ingestQuestionsForRecovery,
    _cache: cache
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
