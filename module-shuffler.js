// =====================================================================
// THẦY PHÚ VẬT LÝ — ĐỢT 5.2: module-shuffler.js (V3)
// - Đảo đề trực tuyến & Offline (giữ nguyên 100% công thức OMML & ảnh Word)
// - Tiêu đề chuẩn THPT Chu Văn An A, tự gán mã đề 4 số (0201–0204)
// - Cân bằng mật độ đáp án A-B-C-D & chống trùng 3 đáp án liên tiếp
// - Xuất trọn bộ .ZIP (các file .docx mã đề + 1 file Bảng đáp án & HDC)
// - Đồng bộ 1 chạm sang Chấm phiếu Camera OMR, Google Sheets & In Phiếu CV 1239
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  function loadScriptOnce(src, checkFn) {
    if (checkFn()) return Promise.resolve(true);
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => (checkFn() ? resolve(true) : reject(new Error(`Không khởi tạo được ${src}.`)));
      s.onerror = () => reject(new Error(`Chưa tìm thấy tệp ${src} trên GitHub.`));
      document.head.appendChild(s);
    });
  }

  const ensureParser = () => loadScriptOnce('docx-parser.js', () => !!NP.DocxParser);
  const ensureSheet = () => loadScriptOnce('omr-sheet-cv1239.js', () => !!NP.CV1239);

  const SHF = {
    tab: 'shuffle',
    sourceType: null,
    sourceFileName: '',
    sourceArrayBuffer: null,
    xmlBlueprint: null,
    questions: [],
    preNoteText: '',
    teacherExams: [],
    variants: [],
    answerKeyBlob: null,
    answerKeyName: '',
    zipBlob: null,
    cfg: {
      deptName: '',
      schoolName: '',
      pageCountText: '04',
      examTitle: 'ĐỀ KIỂM TRA, ĐÁNH GIÁ CUỐI HỌC KÌ I',
      schoolYear: '2026 - 2027',
      subject: 'Vật lí',
      grade: '12',
      duration: '45',
      codesRaw: '0201, 0202, 0203, 0204',
      shuffleQ: true,
      shuffleOpt: true,
      keepLevelOrder: false,
      balanceMcq: true,
      keepEssayFixed: true,
      p1Total: 3.0,
      p2Total: 2.0,
      p3Total: 2.0,
      p4Total: 3.0,
      p2RuleText: 'Mỗi ý trả lời đúng được 0,25 điểm (1 ý: 0,25đ; 2 ý: 0,50đ; 3 ý: 0,75đ; 4 ý: 1,0đ).',
      driveEssayUrl: ''
    },
    sheetMeta: {
      examTitle: 'KIỂM TRA, ĐÁNH GIÁ CUỐI HỌC KÌ I',
      subject: 'Vật lí 12',
      examDate: '......./......./2026',
      council: 'SỞ GD&ĐT TP. ĐỒNG NAI',
      school: 'TRƯỜNG THPT CHU VĂN AN A',
      includeBack: true,
      prefillCodes: false,
      codesText: '0201, 0202, 0203, 0204'
    },
    container: null
  };

  function initDefaultsFromUser() {
    const u = NP.state?.session?.user || {};
    if (!SHF.cfg.deptName) SHF.cfg.deptName = u.department_name || NP.CONFIG.DEPARTMENT_NAME;
    if (!SHF.cfg.schoolName) SHF.cfg.schoolName = u.school_name || NP.CONFIG.SCHOOL_NAME;
    if (!SHF.cfg.driveEssayUrl && u.google_drive_folder_url) SHF.cfg.driveEssayUrl = u.google_drive_folder_url;
    if (u.subject_specialty) {
      SHF.cfg.subject = u.subject_specialty;
      SHF.sheetMeta.subject = `${u.subject_specialty} ${SHF.cfg.grade}`;
    }
    SHF.sheetMeta.council = SHF.cfg.deptName;
    SHF.sheetMeta.school = SHF.cfg.schoolName;
  }

  function parseCodesList(raw) {
    const arr = String(raw || '').split(/[\s,;|]+/).map((x) => x.trim()).filter(Boolean);
    return arr.length ? arr : ['0201', '0202', '0203', '0204'];
  }

  function shuffleArray(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ===================================================================
  // BỘ TRỘN XML GỐC TRỰC TIẾP TRÊN .DOCX (GIỮ NGUYÊN 100% OMML & ẢNH)
  // ===================================================================
  const OOXML_BASE = 'http://schemas.' + 'openxmlformats.org/';
  const W_NS = OOXML_BASE + 'wordprocessingml/2006/main';
  const R_NS = OOXML_BASE + 'officeDocument/2006/relationships';
  const M_NS = OOXML_BASE + 'officeDocument/2006/math';

  function xmlEsc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function xt(name, attrs, inner) {
    const a = Object.keys(attrs || {}).map((k) => ` ${k}="${attrs[k]}"`).join('');
    return inner !== undefined && inner !== '' ? `<${name}${a}>${inner}</${name}>` : `<${name}${a}/>`;
  }

  function nodeText(el) {
    if (!el) return '';
    let out = '';
    const ts = el.getElementsByTagNameNS('*', 't');
    for (let i = 0; i < ts.length; i++) out += ts[i].textContent || '';
    return out.replace(/\u00A0/g, ' ').trim();
  }

  function detectSecFromText(t) {
    if (!t || t.length > 240) return null;
    if (/^PHẦN\s+(IV|4)\b/i.test(t) || /^PHẦN\s+[A-Z0-9\s.:-]*TỰ\s+LUẬN/i.test(t) || /^IV\.\s*(\(|Câu|Phần|Tự luận)/i.test(t)) return 4;
    if (/^PHẦN\s+(III|3)\b/i.test(t) || /^III\.\s*(\(|Câu|Phần|Trắc nghiệm)/i.test(t)) return 3;
    if (/^PHẦN\s+(II|2)\b/i.test(t) || /^II\.\s*(\(|Câu|Phần|Trắc nghiệm)/i.test(t)) return /TỰ\s+LUẬN/i.test(t) ? 4 : 2;
    if (/^PHẦN\s+(I|1)\b/i.test(t) || /^I\.\s*(\(|Câu|Phần|Trắc nghiệm)/i.test(t)) {
      if (/PHẦN\s+TRẮC\s+NGHIỆM\s*\(/i.test(t) && !/nhiều phương án/i.test(t)) return null;
      return 1;
    }
    return null;
  }

  async function extractXmlBlueprint(arrayBuffer) {
    const zip = await window.JSZip.loadAsync(arrayBuffer);
    const docEntry = zip.file('word/document.xml');
    if (!docEntry) return null;
    const docXml = await docEntry.async('string');
    const xmlDoc = new DOMParser().parseFromString(docXml, 'application/xml');
    const body = xmlDoc.getElementsByTagNameNS('*', 'body')[0];
    if (!body) return null;

    const ser = new XMLSerializer();
    const children = Array.from(body.childNodes).filter((n) => n.nodeType === 1);
    const preNotes = [];
    const sections = { 1: { intro: [], blocks: [] }, 2: { intro: [], blocks: [] }, 3: { intro: [], blocks: [] }, 4: { intro: [], blocks: [] } };
    let sectPrXml = '';
    let curSec = 0;
    let curBlock = null;
    let stopped = false;

    const flush = () => {
      if (curBlock && curSec >= 1 && curSec <= 4) {
        sections[curSec].blocks.push(curBlock);
        curBlock = null;
      }
    };

    for (const node of children) {
      const ln = (node.localName || '').toLowerCase();
      if (ln === 'sectpr') {
        sectPrXml = ser.serializeToString(node);
        continue;
      }
      if (stopped) continue;

      const txt = nodeText(node);
      if (/^[-–—\s]*HẾT[-–—\s]*$/i.test(txt) || /^BẢNG\s+ĐÁP\s+ÁN/i.test(txt) || /^ĐÁP\s+ÁN\s+VÀ\s+HƯỚNG\s+DẪN/i.test(txt)) {
        flush();
        stopped = true;
        continue;
      }
      if (/^[-–—•]\s*(Thí sinh không được sử dụng tài liệu|Cán bộ coi thi không giải thích)/i.test(txt)) {
        continue;
      }
      if (curSec === 0 && ln === 'tbl' && /SỞ\s+G|ĐỀ\s+KIỂM\s+TRA|TRƯỜNG\s+THPT/i.test(txt)) {
        continue;
      }

      const secFound = ln === 'p' ? detectSecFromText(txt) : null;
      if (secFound) {
        flush();
        curSec = secFound;
        sections[curSec].intro.push(ser.serializeToString(node));
        continue;
      }

      const isQStart = /^Câu\s+\d+\s*(?:\([^)]*\))?\s*[:.]/i.test(txt);
      if (isQStart) {
        flush();
        if (curSec === 0) curSec = 1;
        curBlock = { section: curSec, nodesXml: [ser.serializeToString(node)] };
        continue;
      }

      if (curBlock) {
        if (ln === 'p' && /^(Lời giải|Hướng dẫn giải|Đáp án)\s*[:.]/i.test(txt)) continue;
        curBlock.nodesXml.push(ser.serializeToString(node));
      } else if (curSec === 0) {
        if (txt && /Cho\s+biết/i.test(txt)) preNotes.push(ser.serializeToString(node));
      } else if (txt) {
        sections[curSec].intro.push(ser.serializeToString(node));
      }
    }
    flush();

    return { preNotes, sections, sectPrXml };
  }

  function renumberQuestionXmlNode(node, newNum) {
    const ts = node.getElementsByTagNameNS('*', 't');
    let acc = '';
    const runs = [];
    for (let i = 0; i < ts.length; i++) {
      runs.push(ts[i]);
      acc += ts[i].textContent || '';
      if (acc.length > 24) break;
    }
    const m = acc.match(/^(\s*Câu\s+)(\d+)(\s*(?:\([^)]*\))?\s*[:.])/i);
    if (!m) return;
    const newPrefix = m[1] + String(newNum) + m[3];
    let targetLen = m[0].length;
    for (let i = 0; i < runs.length && targetLen > 0; i++) {
      const cur = runs[i].textContent || '';
      if (i === 0) {
        if (cur.length >= targetLen) { runs[i].textContent = newPrefix + cur.slice(targetLen); targetLen = 0; }
        else { runs[i].textContent = newPrefix; targetLen -= cur.length; }
      } else {
        if (cur.length >= targetLen) { runs[i].textContent = cur.slice(targetLen); targetLen = 0; }
        else { runs[i].textContent = ''; targetLen -= cur.length; }
      }
    }
  }

  function relabelOptionXmlNode(containerNode, newLabel, isTf) {
    const ts = containerNode.getElementsByTagNameNS('*', 't');
    let acc = '';
    const runs = [];
    for (let i = 0; i < ts.length; i++) {
      runs.push(ts[i]);
      acc += ts[i].textContent || '';
      if (acc.length > 10) break;
    }
    const re = isTf ? /^(\s*)(?:\*?#?\s*)([a-d])(\)\s*)/i : /^(\s*)(?:\*?#?\s*)([A-D])(\.\s*)/;
    const m = acc.match(re);
    if (!m) return;
    const rep = m[1] + newLabel + m[3];
    let need = m[0].length;
    for (let i = 0; i < runs.length && need > 0; i++) {
      const cur = runs[i].textContent || '';
      const rNode = runs[i].parentNode;
      if (rNode) {
        const rPr = Array.from(rNode.childNodes).find((c) => (c.localName || '').toLowerCase() === 'rpr');
        if (rPr) {
          Array.from(rPr.childNodes).forEach((pr) => {
            const pln = (pr.localName || '').toLowerCase();
            if (pln === 'u' || pln === 'color') rPr.removeChild(pr);
          });
        }
      }
      if (i === 0) {
        if (cur.length >= need) { runs[i].textContent = rep + cur.slice(need); need = 0; }
        else { runs[i].textContent = rep; need -= cur.length; }
      } else {
        if (cur.length >= need) { runs[i].textContent = cur.slice(need); need = 0; }
        else { runs[i].textContent = ''; need -= cur.length; }
      }
    }
  }

  function transformQuestionXmlBlock(nodesXml, newNum, optPermIds, qType) {
    const parser = new DOMParser();
    const ser = new XMLSerializer();
    const wrapped = xt('w:root', { 'xmlns:w': W_NS, 'xmlns:m': M_NS, 'xmlns:r': R_NS }, nodesXml.join(''));
    const doc = parser.parseFromString(wrapped, 'application/xml');
    const nodes = Array.from(doc.documentElement.childNodes).filter((n) => n.nodeType === 1);
    if (!nodes.length) return '';

    renumberQuestionXmlNode(nodes[0], newNum);

    if (optPermIds && optPermIds.length >= 2 && (qType === 'mcq' || qType === 'true_false')) {
      const isTf = qType === 'true_false';
      const newLabels = isTf ? ['a', 'b', 'c', 'd'] : ['A', 'B', 'C', 'D'];
      const optRegex = isTf ? /^\s*\*?#?\s*([a-d])\)/i : /^\s*\*?#?\s*([A-D])\./;

      let doneTableOpt = false;
      if (!isTf) {
        for (const n of nodes) {
          if ((n.localName || '').toLowerCase() !== 'tbl') continue;
          const cells = Array.from(n.getElementsByTagNameNS('*', 'tc'));
          const byId = {};
          cells.forEach((tc) => {
            const m = nodeText(tc).match(optRegex);
            if (m) byId[m[1].toUpperCase()] = tc;
          });
          if (Object.keys(byId).length >= 2) {
            const clones = {};
            Object.keys(byId).forEach((k) => { clones[k] = byId[k].cloneNode(true); });
            const orderedCells = cells.filter((tc) => optRegex.test(nodeText(tc)));
            optPermIds.forEach((origId, slotIdx) => {
              const targetCell = orderedCells[slotIdx];
              const srcClone = clones[String(origId).toUpperCase()];
              if (!targetCell || !srcClone) return;
              const tcPr = Array.from(targetCell.childNodes).find((c) => (c.localName || '').toLowerCase() === 'tcpr');
              while (targetCell.firstChild) targetCell.removeChild(targetCell.firstChild);
              if (tcPr) targetCell.appendChild(tcPr);
              Array.from(srcClone.childNodes).forEach((ch) => {
                if ((ch.localName || '').toLowerCase() !== 'tcpr') targetCell.appendChild(ch.cloneNode(true));
              });
              relabelOptionXmlNode(targetCell, newLabels[slotIdx], false);
            });
            doneTableOpt = true;
            break;
          }
        }
      }

      if (!doneTableOpt) {
        const optIndices = [];
        const byId = {};
        nodes.forEach((n, idx) => {
          if ((n.localName || '').toLowerCase() !== 'p') return;
          const m = nodeText(n).match(optRegex);
          if (m) {
            const k = isTf ? m[1].toLowerCase() : m[1].toUpperCase();
            if (!byId[k]) { byId[k] = n; optIndices.push(idx); }
          }
        });
        if (optIndices.length >= 2) {
          const clones = {};
          Object.keys(byId).forEach((k) => { clones[k] = byId[k].cloneNode(true); });
          optPermIds.forEach((origId, slotIdx) => {
            const targetIdx = optIndices[slotIdx];
            const k = isTf ? String(origId).toLowerCase() : String(origId).toUpperCase();
            if (targetIdx === undefined || !clones[k]) return;
            const cloned = clones[k].cloneNode(true);
            relabelOptionXmlNode(cloned, newLabels[slotIdx], isTf);
            nodes[targetIdx] = cloned;
          });
        }
      }
    }

    return nodes.map((n) => ser.serializeToString(n)).join('');
  }

  // Tạo khối XML đầu đề chuẩn 100% TRƯỜNG THPT CHU VĂN AN A
  function buildOfficialHeaderXml(cfg, examCode) {
    const p = (txt, o = {}) => {
      const sz = String(o.size || 24);
      const rPr = xt('w:rFonts', { 'w:ascii': 'Times New Roman', 'w:hAnsi': 'Times New Roman' })
        + xt('w:sz', { 'w:val': sz })
        + (o.bold ? xt('w:b') : '')
        + (o.italic ? xt('w:i') : '');
      const pPr = xt('w:spacing', { 'w:before': String(o.before || 20), 'w:after': String(o.after || 40) })
        + (o.align ? xt('w:jc', { 'w:val': o.align }) : '');
      return xt('w:p', {}, xt('w:pPr', {}, pPr) + xt('w:r', {}, xt('w:rPr', {}, rPr) + xt('w:t', { 'xml:space': 'preserve' }, xmlEsc(txt))));
    };

    const noBorders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
      .map((sd) => xt('w:' + sd, { 'w:val': 'none', 'w:sz': '0', 'w:space': '0', 'w:color': 'auto' })).join('');
    const boxBorders = ['top', 'left', 'bottom', 'right']
      .map((sd) => xt('w:' + sd, { 'w:val': 'single', 'w:sz': '8', 'w:space': '0', 'w:color': '000000' })).join('');

    const codeBox = xt('w:tbl', {},
      xt('w:tblPr', {}, xt('w:jc', { 'w:val': 'right' }) + xt('w:tblW', { 'w:w': '2200', 'w:type': 'dxa' }) + xt('w:tblBorders', {}, boxBorders)) +
      xt('w:tr', {}, xt('w:tc', {}, xt('w:tcPr', {}, xt('w:tcW', { 'w:w': '2200', 'w:type': 'dxa' })) + p(`Mã đề: ${examCode}`, { bold: true, size: 24, align: 'center', before: 30, after: 30 })))
    );

    const leftCell = xt('w:tc', {},
      xt('w:tcPr', {}, xt('w:tcW', { 'w:w': '4000', 'w:type': 'dxa' })) +
      p(cfg.deptName.toUpperCase(), { bold: false, size: 22, align: 'center', after: 20 }) +
      p(cfg.schoolName.toUpperCase(), { bold: true, size: 22, align: 'center', after: 20 }) +
      p('——————————', { bold: false, size: 18, align: 'center', before: 0, after: 30 }) +
      p(`(Đề thi có ${cfg.pageCountText || '...'} trang)`, { bold: false, italic: true, size: 22, align: 'center', after: 40 })
    );

    const rightCell = xt('w:tc', {},
      xt('w:tcPr', {}, xt('w:tcW', { 'w:w': '5600', 'w:type': 'dxa' })) +
      p(cfg.examTitle.toUpperCase(), { bold: true, size: 22, align: 'center', after: 20 }) +
      p(`NĂM HỌC ${cfg.schoolYear}`, { bold: true, size: 22, align: 'center', after: 20 }) +
      p(`MÔN: ${cfg.subject.toUpperCase()} – LỚP ${cfg.grade}`, { bold: true, size: 22, align: 'center', after: 20 }) +
      p(`Thời gian làm bài: ${cfg.duration} phút (không kể thời gian giao đề)`, { bold: false, italic: true, size: 21, align: 'center', after: 60 })
    );

    const hdrTbl = xt('w:tbl', {},
      xt('w:tblPr', {}, xt('w:tblW', { 'w:w': '9600', 'w:type': 'dxa' }) + xt('w:tblBorders', {}, noBorders)) +
      xt('w:tr', {}, leftCell + rightCell)
    );

    const stuLine = xt('w:tbl', {},
      xt('w:tblPr', {}, xt('w:tblW', { 'w:w': '9600', 'w:type': 'dxa' }) + xt('w:tblBorders', {}, noBorders)) +
      xt('w:tr', {},
        xt('w:tc', {}, xt('w:tcPr', {}, xt('w:tcW', { 'w:w': '7200', 'w:type': 'dxa' })) + p('Họ, tên học sinh: ........................................................................ Số báo danh: ............................', { bold: false, size: 23, before: 80, after: 80 })) +
        xt('w:tc', {}, xt('w:tcPr', {}, xt('w:tcW', { 'w:w': '2400', 'w:type': 'dxa' })) + codeBox)
      )
    );

    return hdrTbl + stuLine;
  }

  function buildFooterXml(examCode) {
    const hdr = '<' + '?xml version="1.0" encoding="UTF-8" standalone="yes"?' + '>';
    const rPr = xt('w:rPr', {}, xt('w:rFonts', { 'w:ascii': 'Times New Roman', 'w:hAnsi': 'Times New Roman' }) + xt('w:sz', { 'w:val': '21' }) + xt('w:i'));
    const txtRun = (t) => xt('w:r', {}, rPr + xt('w:t', { 'xml:space': 'preserve' }, xmlEsc(t)));
    const fieldRun = (fld) =>
      xt('w:r', {}, rPr + xt('w:fldChar', { 'w:fldCharType': 'begin' })) +
      xt('w:r', {}, rPr + xt('w:instrText', { 'xml:space': 'preserve' }, ` ${fld} `)) +
      xt('w:r', {}, rPr + xt('w:fldChar', { 'w:fldCharType': 'separate' })) +
      xt('w:r', {}, rPr + xt('w:t', {}, '1')) +
      xt('w:r', {}, rPr + xt('w:fldChar', { 'w:fldCharType': 'end' }));
    const p = xt('w:p', {}, xt('w:pPr', {}, xt('w:jc', { 'w:val': 'right' })) +
      txtRun('Trang ') + fieldRun('PAGE') + txtRun('/') + fieldRun('NUMPAGES') + txtRun(` - Mã đề ${examCode}`));
    return hdr + xt('w:ftr', { 'xmlns:w': W_NS }, p);
  }

  async function generateVariantDocx(examCode, plan) {
    const cfg = SHF.cfg;
    const endSign =
      NP.DocxParser.makeWordPara('------ HẾT ------', { bold: true, align: 'center', before: 160, after: 40 }) +
      NP.DocxParser.makeWordPara('– Thí sinh không được sử dụng tài liệu. Cán bộ coi thi không giải thích gì thêm!', { italic: true, size: 21, align: 'center', after: 40 });

    const headerXml = buildOfficialHeaderXml(cfg, examCode);

    if (SHF.sourceType === 'docx' && SHF.sourceArrayBuffer && SHF.xmlBlueprint) {
      const zip = await window.JSZip.loadAsync(SHF.sourceArrayBuffer);
      const docXml = await zip.file('word/document.xml').async('string');
      const bp = SHF.xmlBlueprint;

      let bodyInner = headerXml + bp.preNotes.join('');
      [1, 2, 3, 4].forEach((sec) => {
        const items = plan.bySec[sec] || [];
        if (!items.length) return;
        const secBp = bp.sections[sec];
        if (secBp && secBp.intro.length) {
          bodyInner += secBp.intro.join('');
        } else {
          const defTitles = {
            1: `PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (${cfg.p1Total} điểm)`,
            2: `PHẦN II. Câu trắc nghiệm đúng sai (${cfg.p2Total} điểm)`,
            3: `PHẦN III. Câu trắc nghiệm trả lời ngắn (${cfg.p3Total} điểm)`,
            4: `PHẦN IV. Tự luận (${cfg.p4Total} điểm)`
          };
          bodyInner += NP.DocxParser.makeWordPara(defTitles[sec], { bold: true, before: 140, after: 60 });
        }

        items.forEach((it, idx) => {
          const xmlBlk = secBp && secBp.blocks[it.origSecIdx];
          if (xmlBlk) {
            bodyInner += transformQuestionXmlBlock(xmlBlk.nodesXml, idx + 1, it.optPermIds, it.q.q_type);
          } else {
            bodyInner += renderPlainQuestionWordXml(it.q, idx + 1, it.optPermIds);
          }
        });
      });

      bodyInner += endSign;

      const ftrRid = 'rIdNpFtr1';
      zip.file('word/footer1.xml', buildFooterXml(examCode));

      const ctXml = await zip.file('[Content_Types].xml').async('string');
      if (!ctXml.includes('/word/footer1.xml')) {
        const ftrMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml';
        const closeT = '<' + '/Types>';
        zip.file('[Content_Types].xml', ctXml.replace(closeT, xt('Override', { PartName: '/word/footer1.xml', ContentType: ftrMime }) + closeT));
      }

      const relsPath = 'word/_rels/document.xml.rels';
      const relsXml = await zip.file(relsPath).async('string');
      if (!relsXml.includes(ftrRid)) {
        const ftrType = OOXML_BASE + 'officeDocument/2006/relationships/footer';
        const closeR = '<' + '/Relationships>';
        zip.file(relsPath, relsXml.replace(closeR, xt('Relationship', { Id: ftrRid, Type: ftrType, Target: 'footer1.xml' }) + closeR));
      }

      let sectPr = bp.sectPrXml || xt('w:sectPr', {}, xt('w:pgSz', { 'w:w': '11906', 'w:h': '16838' }) + xt('w:pgMar', { 'w:top': '950', 'w:right': '950', 'w:bottom': '950', 'w:left': '1050' }));
      sectPr = sectPr.replace(/<w:footerReference[^>]*\/>/g, '');
      sectPr = sectPr.replace(/<w:sectPr([^>]*)>/, `<w:sectPr$1>` + xt('w:footerReference', { 'w:type': 'default', 'r:id': ftrRid }));

      const newDocXml = docXml.replace(/<w:body>[\s\S]*<\/w:body>/, `<w:body>${bodyInner}${sectPr}</w:body>`);
      zip.file('word/document.xml', newDocXml);

      return await zip.generateAsync({
        type: 'blob',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
    }

    let bodyInner = headerXml;
    if (SHF.preNoteText) bodyInner += NP.DocxParser.makeWordPara(SHF.preNoteText, { italic: true, size: 22 });
    const defTitles = {
      1: `PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (${cfg.p1Total} điểm)`,
      2: `PHẦN II. Câu trắc nghiệm đúng sai (${cfg.p2Total} điểm)`,
      3: `PHẦN III. Câu trắc nghiệm trả lời ngắn (${cfg.p3Total} điểm)`,
      4: `PHẦN IV. Tự luận (${cfg.p4Total} điểm)`
    };
    [1, 2, 3, 4].forEach((sec) => {
      const items = plan.bySec[sec] || [];
      if (!items.length) return;
      bodyInner += NP.DocxParser.makeWordPara(defTitles[sec], { bold: true, before: 140, after: 60 });
      items.forEach((it, idx) => { bodyInner += renderPlainQuestionWordXml(it.q, idx + 1, it.optPermIds); });
    });
    bodyInner += endSign;
    return await NP.DocxParser.buildDocxBlob(bodyInner);
  }

  function renderPlainQuestionWordXml(q, num, optPermIds) {
    const clean = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    let out = NP.DocxParser.makeWordPara(`Câu ${num}. ${clean(q.content_md)}`, { before: 80, after: 40 });
    const byId = {};
    (q.options || []).forEach((o) => { byId[String(o.id).toUpperCase()] = o; byId[String(o.id).toLowerCase()] = o; });
    const order = (optPermIds && optPermIds.length) ? optPermIds : (q.options || []).map((o) => o.id);
    if (q.q_type === 'mcq' || q.q_type === 'multi_select') {
      const lbs = ['A', 'B', 'C', 'D'];
      order.forEach((oid, i) => {
        const o = byId[oid];
        if (o) out += NP.DocxParser.makeWordPara(`${lbs[i] || oid}. ${clean(o.text)}`, { before: 20, after: 20 });
      });
    } else if (q.q_type === 'true_false') {
      const lbs = ['a', 'b', 'c', 'd'];
      order.forEach((oid, i) => {
        const o = byId[oid];
        if (o) out += NP.DocxParser.makeWordPara(`${lbs[i] || oid}) ${clean(o.text)}`, { before: 20, after: 20 });
      });
    }
    return out;
  }

  function buildShufflePlanForVariant() {
    const cfg = SHF.cfg;
    const lvlRank = { nhan_biet: 1, thong_hieu: 2, van_dung: 3, van_dung_cao: 4 };
    const bySec = { 1: [], 2: [], 3: [], 4: [] };
    const secOrigIdx = { 1: 0, 2: 0, 3: 0, 4: 0 };

    SHF.questions.forEach((q) => {
      const s = q.section_number >= 1 && q.section_number <= 4 ? q.section_number : 1;
      bySec[s].push({ q, origSecIdx: secOrigIdx[s]++ });
    });

    const keys = { p1: {}, p2: {}, p3: {} };
    const stats = { A: 0, B: 0, C: 0, D: 0 };
    const lastTwo = [];

    [1, 2, 3, 4].forEach((sec) => {
      let arr = [...bySec[sec]];
      const shouldShuffleQ = cfg.shuffleQ && !(sec === 4 && cfg.keepEssayFixed);

      if (shouldShuffleQ && arr.length > 1) {
        if (cfg.keepLevelOrder) {
          const groups = {};
          arr.forEach((it) => {
            const r = lvlRank[it.q.cognitive_level] || 1;
            if (!groups[r]) groups[r] = [];
            groups[r].push(it);
          });
          arr = Object.keys(groups).sort().flatMap((r) => shuffleArray(groups[r]));
        } else {
          const unpinned = shuffleArray(arr.filter((it) => !it.q.is_pinned));
          let uIdx = 0;
          arr = arr.map((it) => (it.q.is_pinned ? it : unpinned[uIdx++]));
        }
      }

      bySec[sec] = arr.map((it, newIdx) => {
        const q = it.q;
        const qNum = newIdx + 1;
        let optPermIds = (q.options || []).map((o) => o.id);

        if (q.q_type === 'mcq' && optPermIds.length >= 2) {
          const origKey = String(q.correct_answer?.correct || '').toUpperCase();
          const letters = ['A', 'B', 'C', 'D'].slice(0, optPermIds.length);
          if (cfg.shuffleOpt && origKey && optPermIds.includes(origKey)) {
            if (cfg.balanceMcq) {
              let candidates = [...letters];
              if (lastTwo.length === 2 && lastTwo[0] === lastTwo[1]) {
                candidates = candidates.filter((l) => l !== lastTwo[0]);
              }
              const minCount = Math.min(...candidates.map((l) => stats[l] || 0));
              const best = candidates.filter((l) => (stats[l] || 0) === minCount);
              const targetLetter = best[Math.floor(Math.random() * best.length)];
              const targetIdx = letters.indexOf(targetLetter);
              const others = shuffleArray(optPermIds.filter((id) => id !== origKey));
              optPermIds = [];
              let oi = 0;
              for (let k = 0; k < letters.length; k++) {
                optPermIds.push(k === targetIdx ? origKey : others[oi++]);
              }
            } else {
              optPermIds = shuffleArray(optPermIds);
            }
          }
          const newKeyIdx = optPermIds.indexOf(origKey);
          const newLetter = newKeyIdx >= 0 ? letters[newKeyIdx] : origKey;
          if (newLetter) {
            keys.p1[String(qNum)] = newLetter;
            if (stats[newLetter] !== undefined) stats[newLetter]++;
            lastTwo.push(newLetter);
            if (lastTwo.length > 2) lastTwo.shift();
          }
        } else if (q.q_type === 'true_false' && optPermIds.length >= 2) {
          if (cfg.shuffleOpt) optPermIds = shuffleArray(optPermIds);
          const subL = ['a', 'b', 'c', 'd'];
          const tfObj = {};
          optPermIds.forEach((origId, slotIdx) => {
            const origVal = q.correct_answer ? q.correct_answer[String(origId).toLowerCase()] : undefined;
            if (origVal !== undefined) tfObj[subL[slotIdx]] = !!origVal;
          });
          keys.p2[String(qNum)] = tfObj;
        } else if (q.q_type === 'short_answer') {
          const acc = q.correct_answer?.accepted || [];
          keys.p3[String(qNum)] = acc[0] || '';
        }

        return { ...it, optPermIds };
      });
    });

    return { bySec, keys, stats };
  }

  async function generateMasterAnswerKeyDocx(variants) {
    const cfg = SHF.cfg;
    const mp = NP.DocxParser.makeWordPara;
    const mt = NP.DocxParser.makeWordTable;
    const codesStr = variants.map((v) => v.code).join(', ');
    const parts = [
      mp(cfg.deptName.toUpperCase(), { size: 22, align: 'center', after: 20 }),
      mp(cfg.schoolName.toUpperCase(), { bold: true, size: 22, align: 'center', after: 60 }),
      mp(`ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM — ${cfg.examTitle.toUpperCase()} (${variants.length} MÃ ĐỀ)`, { bold: true, size: 25, align: 'center', color: '058391' }),
      mp(`Môn: ${cfg.subject} – Lớp ${cfg.grade} | Năm học: ${cfg.schoolYear} | Mã đề: ${codesStr}`, { italic: true, size: 22, align: 'center', after: 140 })
    ];

    const p1Count = SHF.questions.filter((q) => q.section_number === 1).length;
    if (p1Count > 0) {
      parts.push(mp(`I. PHẦN TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN (${cfg.p1Total} điểm)`, { bold: true, before: 100 }));
      const hdr = ['Mã đề \\ Câu', ...Array.from({ length: p1Count }, (_, i) => String(i + 1))];
      const rows = [hdr, ...variants.map((v) => [v.code, ...Array.from({ length: p1Count }, (_, i) => v.keys.p1[String(i + 1)] || '')])];
      parts.push(mt(rows));
    }

    const p2Count = SHF.questions.filter((q) => q.section_number === 2).length;
    if (p2Count > 0) {
      parts.push(mp(`II. PHẦN TRẮC NGHIỆM ĐÚNG – SAI (${cfg.p2Total} điểm)`, { bold: true, before: 140 }));
      parts.push(mp(`Quy tắc chấm: ${cfg.p2RuleText}`, { italic: true, size: 21 }));
      const hdr = ['Mã đề', ...Array.from({ length: p2Count }, (_, i) => `Câu ${i + 1} (a-b-c-d)`)];
      const rows = [hdr, ...variants.map((v) => [
        v.code,
        ...Array.from({ length: p2Count }, (_, i) => {
          const o = v.keys.p2[String(i + 1)] || {};
          return ['a', 'b', 'c', 'd'].map((k) => (o[k] === true ? 'Đ' : o[k] === false ? 'S' : '-')).join('');
        })
      ])];
      parts.push(mt(rows));
    }

    const p3Count = SHF.questions.filter((q) => q.section_number === 3).length;
    if (p3Count > 0) {
      parts.push(mp(`III. PHẦN TRẮC NGHIỆM TRẢ LỜI NGẮN (${cfg.p3Total} điểm)`, { bold: true, before: 140 }));
      const hdr = ['Mã đề', ...Array.from({ length: p3Count }, (_, i) => `Câu ${i + 1}`)];
      const rows = [hdr, ...variants.map((v) => [v.code, ...Array.from({ length: p3Count }, (_, i) => v.keys.p3[String(i + 1)] || '')])];
      parts.push(mt(rows));
    }

    const p4Qs = SHF.questions.filter((q) => q.section_number === 4);
    if (p4Qs.length > 0 || cfg.driveEssayUrl) {
      parts.push(mp(`IV. PHẦN TỰ LUẬN (${cfg.p4Total} điểm — Chung cho tất cả mã đề)`, { bold: true, before: 140 }));
      if (cfg.driveEssayUrl) {
        parts.push(mp(`Link Google Drive file Hướng dẫn chấm Tự luận chi tiết: ${cfg.driveEssayUrl}`, { italic: true, color: '058391' }));
      }
      if (p4Qs.length > 0) {
        const rows = [['Câu', 'Nội dung đáp án & Hướng dẫn chấm chi tiết', 'Điểm']];
        p4Qs.forEach((q, idx) => {
          rows.push([`Câu ${idx + 1}`, (q.explanation_md || q.content_md || '').replace(/<[^>]+>/g, ' '), `${q.points}đ`]);
        });
        parts.push(mt(rows, [1200, 7200, 1200]));
      }
    }

    return await NP.DocxParser.buildDocxBlob(parts.join(''));
  }

  // ===================================================================
  // GIAO DIỆN CHÍNH (2 TAB: ĐẢO ĐỀ TRỰC TUYẾN & XUẤT PHIẾU CV 1239)
  // ===================================================================
  async function render(container) {
    SHF.container = container;
    initDefaultsFromUser();
    NP.setGhostFooterActions('');
    container.innerHTML = `<div class="card"><div class="empty-state"><div class="spinner-ring" style="margin:0 auto 12px;"></div><p>Đang khởi động trình Đảo đề &amp; Phiếu CV 1239...</p></div></div>`;

    try {
      await Promise.all([
        ensureParser().catch(() => {}),
        ensureSheet().catch(() => {}),
        NP.rpc('rpc_teacher_list_exams', { p_token: NP.state.session.token }).then((r) => { SHF.teacherExams = r.exams || []; }).catch(() => {})
      ]);
      renderShell(container);
    } catch (err) {
      NP.toast(err.message, 'error');
    }
  }

  function renderShell(container) {
    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Đảo đề Trực tuyến &amp; Xuất Phiếu Tô CV 1239</h1>
          <p class="page-sub">Đảo trực tiếp trên file Word gốc (bảo toàn 100% công thức OMML &amp; hình vẽ), xuất gói .ZIP, đồng bộ 1 chạm sang Chấm phiếu Camera.</p>
        </div>
        <div class="toolbar-right">
          <button class="btn btn-soft btn-sm" id="btn-shf-dl-sample">${NP.icon('download', 'ico-sm')} File đề mẫu (.docx)</button>
        </div>
      </div>

      <div class="class-pills">
        <button class="class-pill ${SHF.tab === 'shuffle' ? 'active' : ''}" data-stab="shuffle">${NP.icon('shuffle', 'ico-sm')} 1. Đảo đề Word chuyên nghiệp</button>
        <button class="class-pill ${SHF.tab === 'sheet' ? 'active' : ''}" data-stab="sheet">${NP.icon('printer', 'ico-sm')} 2. Xuất Phiếu tô A4 (QM 2025 - CV 1239)</button>
      </div>

      <div id="shf-body"></div>
    `;

    document.getElementById('btn-shf-dl-sample').onclick = () => NP.DocxParser?.downloadSampleDocx();
    container.querySelectorAll('[data-stab]').forEach((b) => {
      b.onclick = () => {
        if (SHF.tab === 'shuffle') collectShufflerForm();
        else collectSheetForm();
        SHF.tab = b.dataset.stab;
        renderShell(container);
      };
    });

    const body = document.getElementById('shf-body');
    if (SHF.tab === 'shuffle') renderShufflerTab(body);
    else renderSheetTab(body);
  }

  function renderShufflerTab(body) {
    const c = SHF.cfg;
    const cnt = (n) => SHF.questions.filter((q) => q.section_number === n).length;
    const missingKeys = SHF.questions.filter((q) => !NP.DocxParser?.hasValidKey(q)).length;

    body.innerHTML = `
      <div class="form-grid-2" style="align-items:start; margin-bottom:16px;">
        <div class="card">
          <div class="card-header"><strong>Bước 1: Nạp đề gốc (.docx sạch hoặc từ Kho đề)</strong></div>
          <div class="card-body">
            <label class="dropzone" id="shf-dropzone" for="shf-docx-inp" style="display:block; margin-bottom:12px;">
              <div style="color:var(--primary); margin-bottom:6px;">${NP.icon('upload', 'ico-lg')}</div>
              <div style="font-weight:800;">Kéo thả file đề Word (.docx) vào đây hoặc bấm chọn</div>
              <div style="font-size:12px; color:var(--text-sub);">Đảo trực tiếp trên XML gốc — giữ nguyên 100% công thức Word Equation &amp; đồ thị</div>
              <input id="shf-docx-inp" type="file" accept=".docx" style="display:none;" />
            </label>

            <div style="display:flex; gap:8px; align-items:center; margin-bottom:12px;">
              <select id="shf-db-exam" class="form-control" style="flex:1;">
                <option value="">-- Hoặc chọn đề có sẵn từ Kho đề của tôi --</option>
                ${SHF.teacherExams.map((e) => `<option value="${e.id}">${NP.esc(e.title)} (${e.question_count} câu)</option>`).join('')}
              </select>
              <button class="btn btn-outline btn-sm" id="btn-shf-load-db">Nạp đề</button>
            </div>

            ${SHF.questions.length ? `
              <div class="info-banner ${missingKeys ? 'warm' : 'success'}" style="margin-bottom:10px;">
                ${NP.icon(missingKeys ? 'alert' : 'check', 'ico-sm')}
                <div>
                  <strong>${NP.esc(SHF.sourceFileName || 'Đề đã nạp')}</strong> (${SHF.sourceType === 'docx' ? 'Chế độ bảo toàn XML gốc 100%' : 'Từ Kho đề'})<br/>
                  Tổng <strong>${SHF.questions.length} câu</strong>: P.I = ${cnt(1)} • P.II = ${cnt(2)} • P.III = ${cnt(3)} • P.IV = ${cnt(4)}
                  ${missingKeys ? `<br/><strong style="color:var(--danger);">Còn ${missingKeys} câu chưa có đáp án</strong> — dán nhanh ở khung bên dưới để tạo bảng đáp án chuẩn!` : ' • Đủ 100% đáp án!'}
                </div>
              </div>
              <details ${missingKeys ? 'open' : ''} style="background:var(--bg-main); padding:10px 12px; border-radius:10px; border:1px solid var(--border);">
                <summary style="cursor:pointer; font-weight:700; font-size:13px; color:var(--primary-hover);">Dán bảng đáp án nhanh cho đề sạch (nếu file chưa kèm đáp án)</summary>
                <div style="margin-top:10px; display:flex; flex-direction:column; gap:8px;">
                  <input id="shf-qk-1" class="form-control code-mono" placeholder="Phần I: VD 1B 2D 3A 4C... hoặc BDAC..." />
                  <input id="shf-qk-2" class="form-control code-mono" placeholder="Phần II: VD 1:ĐSĐĐ 2:ĐĐĐS" />
                  <input id="shf-qk-3" class="form-control code-mono" placeholder="Phần III: VD 48 | 2,2 | 105 | 3,75" />
                  <button type="button" class="btn btn-soft btn-sm" id="btn-shf-apply-qk">${NP.icon('check', 'ico-sm')} Áp dụng bảng đáp án</button>
                </div>
              </details>
            ` : ''}
          </div>
        </div>

        <div class="card">
          <div class="card-header"><strong>Bước 2: Tiêu đề chuẩn &amp; Mã đề tự gán</strong></div>
          <div class="card-body">
            <div class="form-grid-2">
              <div class="form-group"><label class="form-label">Sở GD&amp;ĐT (không đậm)</label><input id="sc-dept" class="form-control" value="${NP.esc(c.deptName)}" /></div>
              <div class="form-group"><label class="form-label">Tên trường (in đậm)</label><input id="sc-school" class="form-control" value="${NP.esc(c.schoolName)}" /></div>
            </div>
            <div class="form-group">
              <label class="form-label">Tên kỳ kiểm tra (Chọn hoặc tự gõ — in đậm)</label>
              <input id="sc-title" class="form-control" list="sc-title-list" value="${NP.esc(c.examTitle)}" />
              <datalist id="sc-title-list">${NP.PRESETS.PURPOSES.map((p) => `<option value="ĐỀ ${NP.esc(p.toUpperCase())}"></option>`).join('')}</datalist>
            </div>
            <div class="form-grid-4">
              <div class="form-group"><label class="form-label">Môn học</label><input id="sc-sub" class="form-control" list="sc-sub-l" value="${NP.esc(c.subject)}" /><datalist id="sc-sub-l">${NP.PRESETS.SUBJECTS.map((s) => `<option value="${NP.esc(s)}"></option>`).join('')}</datalist></div>
              <div class="form-group"><label class="form-label">Lớp</label><input id="sc-grade" class="form-control" value="${NP.esc(c.grade)}" /></div>
              <div class="form-group"><label class="form-label">Thời gian (p)</label><input id="sc-dur" class="form-control" value="${NP.esc(c.duration)}" /></div>
              <div class="form-group"><label class="form-label">Số trang</label><input id="sc-pages" class="form-control" value="${NP.esc(c.pageCountText)}" placeholder="04" /></div>
            </div>
            <div class="form-grid-2">
              <div class="form-group"><label class="form-label">Năm học</label><input id="sc-year" class="form-control" value="${NP.esc(c.schoolYear)}" /></div>
              <div class="form-group"><label class="form-label">Link Google Drive đáp án Tự luận</label><input id="sc-drive" class="form-control" type="url" value="${NP.esc(c.driveEssayUrl)}" placeholder="https://drive.google.com/..." /></div>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                <label class="form-label" style="margin:0;">Danh sách Mã đề 4 số tự gán *</label>
                <div style="display:flex; gap:5px;">
                  <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px; font-size:11.5px;" id="btn-gen-4">4 mã (0201–0204)</button>
                  <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px; font-size:11.5px;" id="btn-gen-6">6 mã (0201–0206)</button>
                </div>
              </div>
              <input id="sc-codes" class="form-control code-mono" value="${NP.esc(c.codesRaw)}" placeholder="VD: 0201, 0202, 0203, 0204" />
            </div>
          </div>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px;">
        <div class="card-header">
          <strong>Bước 3: Tùy chọn Trộn chuyên nghiệp &amp; Xuất bản hàng loạt</strong>
          <button class="btn btn-primary" id="btn-run-shuffle" ${SHF.questions.length ? '' : 'disabled'}>
            ${NP.icon('shuffle', 'ico-sm')} Trộn &amp; Xuất tất cả mã đề ngay
          </button>
        </div>
        <div class="card-body">
          <div class="form-grid-3" style="margin-bottom:12px;">
            <label class="switch-row"><span><strong>Trộn câu hỏi</strong> trong từng phần</span><input type="checkbox" id="sc-shuf-q" ${c.shuffleQ ? 'checked' : ''} /></label>
            <label class="switch-row"><span><strong>Trộn phương án</strong> A-B-C-D &amp; a-b-c-d</span><input type="checkbox" id="sc-shuf-o" ${c.shuffleOpt ? 'checked' : ''} /></label>
            <label class="switch-row"><span><strong>Cân bằng mật độ</strong> A-B-C-D (chống lặp 3)</span><input type="checkbox" id="sc-bal" ${c.balanceMcq ? 'checked' : ''} /></label>
            <label class="switch-row"><span><strong>Giữ thứ tự mức độ</strong> (Biết→Hiểu→VD)</span><input type="checkbox" id="sc-lvl" ${c.keepLevelOrder ? 'checked' : ''} /></label>
            <label class="switch-row"><span><strong>Giữ nguyên Phần IV Tự luận</strong> chung</span><input type="checkbox" id="sc-essay" ${c.keepEssayFixed ? 'checked' : ''} /></label>
            <div style="display:flex; gap:6px; align-items:center; padding:6px 10px; background:var(--bg-main); border:1px solid var(--border); border-radius:10px; font-size:12px;">
              <strong>Điểm 4 phần:</strong>
              <input id="sc-p1t" type="number" step="0.5" value="${c.p1Total}" style="width:46px; border:1px solid var(--border); border-radius:5px; text-align:center;" title="Điểm P1" />
              <input id="sc-p2t" type="number" step="0.5" value="${c.p2Total}" style="width:46px; border:1px solid var(--border); border-radius:5px; text-align:center;" title="Điểm P2" />
              <input id="sc-p3t" type="number" step="0.5" value="${c.p3Total}" style="width:46px; border:1px solid var(--border); border-radius:5px; text-align:center;" title="Điểm P3" />
              <input id="sc-p4t" type="number" step="0.5" value="${c.p4Total}" style="width:46px; border:1px solid var(--border); border-radius:5px; text-align:center;" title="Điểm P4" />
            </div>
          </div>
          <div id="shf-progress-box" style="display:none;"></div>
        </div>
      </div>

      ${SHF.variants.length ? renderShuffleResultsHtml() : ''}
    `;

    const dz = document.getElementById('shf-dropzone');
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); dz.classList.add('drag-over'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); dz.classList.remove('drag-over'); }));
    dz.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) handleUploadSourceDocx(f); });
    document.getElementById('shf-docx-inp').onchange = (e) => { const f = e.target.files[0]; if (f) handleUploadSourceDocx(f); };

    document.getElementById('btn-shf-load-db').onclick = async () => {
      const eid = document.getElementById('shf-db-exam').value;
      if (!eid) return NP.toast('Thầy chọn 1 đề trong danh sách.', 'warn');
      try {
        const res = await NP.rpc('rpc_teacher_get_exam_detail', { p_token: NP.state.session.token, p_exam_id: eid });
        SHF.sourceType = 'db';
        SHF.sourceFileName = res.exam.title;
        SHF.sourceArrayBuffer = null;
        SHF.xmlBlueprint = null;
        SHF.questions = res.questions || [];
        SHF.preNoteText = res.exam.display_config?.header_note || '';
        SHF.cfg.examTitle = res.exam.title.toUpperCase();
        SHF.cfg.subject = res.exam.subject || SHF.cfg.subject;
        SHF.cfg.grade = String(res.exam.grade || 12);
        SHF.cfg.duration = String(res.exam.duration_minutes || 45);
        SHF.variants = [];
        NP.toast(`Đã nạp ${SHF.questions.length} câu từ Kho đề!`, 'success');
        renderShell(SHF.container);
      } catch (err) { NP.toast(err.message, 'error'); }
    };

    const qkBtn = document.getElementById('btn-shf-apply-qk');
    if (qkBtn) {
      qkBtn.onclick = () => {
        const upd = NP.DocxParser.applyQuickKeys(
          SHF.questions,
          document.getElementById('shf-qk-1').value.trim(),
          document.getElementById('shf-qk-2').value.trim(),
          document.getElementById('shf-qk-3').value.trim()
        );
        NP.toast(`Đã áp dụng đáp án cho ${upd} câu!`, 'success');
        renderShell(SHF.container);
      };
    }

    document.getElementById('btn-gen-4').onclick = () => { document.getElementById('sc-codes').value = '0201, 0202, 0203, 0204'; };
    document.getElementById('btn-gen-6').onclick = () => { document.getElementById('sc-codes').value = '0201, 0202, 0203, 0204, 0205, 0206'; };
    document.getElementById('btn-run-shuffle').onclick = runShuffleAllVariants;

    if (SHF.variants.length) bindShuffleResultActions();
  }

  async function handleUploadSourceDocx(file) {
    if (!/\.docx$/i.test(file.name)) return NP.toast('Vui lòng chọn tệp Word (.docx).', 'warn');
    try {
      NP.toast('Đang đọc cấu trúc XML đề Word gốc...', 'info');
      await ensureParser();
      const buf = await file.arrayBuffer();
      const [parsedRes, bp] = await Promise.all([
        NP.DocxParser.parseDocxFile(file),
        extractXmlBlueprint(buf)
      ]);
      const parsed = NP.DocxParser.parseExamText(parsedRes.rawText);
      if (!parsed.questions.length) return NP.toast('Không tìm thấy câu hỏi (Câu 1., Câu 2....) trong file Word.', 'error');
      SHF.sourceType = 'docx';
      SHF.sourceFileName = file.name;
      SHF.sourceArrayBuffer = buf;
      SHF.xmlBlueprint = bp;
      SHF.questions = parsed.questions;
      SHF.variants = [];
      NP.toast(`Đã nạp ${parsed.questions.length} câu hỏi (chế độ bảo toàn 100% OMML & hình ảnh gốc)!`, 'success');
      renderShell(SHF.container);
    } catch (err) {
      NP.toast(err.message, 'error');
    }
  }

  function collectShufflerForm() {
    const el = document.getElementById('sc-title');
    if (!el) return;
    const c = SHF.cfg;
    c.deptName = document.getElementById('sc-dept').value.trim();
    c.schoolName = document.getElementById('sc-school').value.trim();
    c.examTitle = el.value.trim();
    c.subject = document.getElementById('sc-sub').value.trim();
    c.grade = document.getElementById('sc-grade').value.trim();
    c.duration = document.getElementById('sc-dur').value.trim();
    c.pageCountText = document.getElementById('sc-pages').value.trim();
    c.schoolYear = document.getElementById('sc-year').value.trim();
    c.driveEssayUrl = document.getElementById('sc-drive').value.trim();
    c.codesRaw = document.getElementById('sc-codes').value.trim();
    c.shuffleQ = document.getElementById('sc-shuf-q').checked;
    c.shuffleOpt = document.getElementById('sc-shuf-o').checked;
    c.balanceMcq = document.getElementById('sc-bal').checked;
    c.keepLevelOrder = document.getElementById('sc-lvl').checked;
    c.keepEssayFixed = document.getElementById('sc-essay').checked;
    c.p1Total = Number(document.getElementById('sc-p1t').value) || 0;
    c.p2Total = Number(document.getElementById('sc-p2t').value) || 0;
    c.p3Total = Number(document.getElementById('sc-p3t').value) || 0;
    c.p4Total = Number(document.getElementById('sc-p4t').value) || 0;
  }

  async function runShuffleAllVariants() {
    collectShufflerForm();
    const codes = parseCodesList(SHF.cfg.codesRaw);
    const prog = document.getElementById('shf-progress-box');
    const btn = document.getElementById('btn-run-shuffle');
    btn.disabled = true;
    prog.style.display = 'block';
    prog.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div id="shf-prog-txt">Đang khởi tạo ${codes.length} mã đề...</div></div>`;

    try {
      const variants = [];
      const packZip = new window.JSZip();
      for (let i = 0; i < codes.length; i++) {
        const code = codes[i];
        document.getElementById('shf-prog-txt').textContent = `Đang tạo file Word mã đề ${code} (${i + 1}/${codes.length})...`;
        const plan = buildShufflePlanForVariant();
        const blob = await generateVariantDocx(code, plan);
        const fileName = `MaDe_${code}_${SHF.cfg.subject.replace(/\s+/g, '')}${SHF.cfg.grade}.docx`;
        variants.push({ code, blob, fileName, keys: plan.keys, stats: plan.stats });
        packZip.file(fileName, blob);
      }

      document.getElementById('shf-prog-txt').textContent = 'Đang tạo file Bảng Đáp án & Hướng dẫn chấm chuẩn 4 bảng...';
      const ansBlob = await generateMasterAnswerKeyDocx(variants);
      const ansName = `BangDapAn_HuongDanCham_${codes[0]}_${codes[codes.length - 1]}.docx`;
      packZip.file(ansName, ansBlob);

      const zipBlob = await packZip.generateAsync({ type: 'blob' });
      SHF.variants = variants;
      SHF.answerKeyBlob = ansBlob;
      SHF.answerKeyName = ansName;
      SHF.zipBlob = zipBlob;

      NP.toast(`Đã đảo thành công ${variants.length} mã đề + 1 file Bảng đáp án!`, 'success');
      renderShell(SHF.container);
    } catch (err) {
      prog.innerHTML = `<div class="info-banner danger">${NP.icon('alert', 'ico-sm')}<div>${NP.esc(err.message)}</div></div>`;
      btn.disabled = false;
    }
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function renderShuffleResultsHtml() {
    const p1Count = SHF.questions.filter((q) => q.section_number === 1).length;
    return `
      <div class="card" style="border-color:var(--primary);">
        <div class="card-header" style="background:var(--bg-soft-light);">
          <strong>Kết quả Đảo đề (${SHF.variants.length} mã đề + 1 file Đáp án &amp; Hướng dẫn chấm)</strong>
          <div style="display:flex; gap:7px; flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" id="btn-dl-all-zip">${NP.icon('download', 'ico-sm')} Tải trọn bộ (.ZIP)</button>
            <button class="btn btn-soft btn-sm" id="btn-sync-to-omr">${NP.icon('camera', 'ico-sm')} Đẩy sang Chấm Camera (OMR)</button>
            <button class="btn btn-outline btn-sm" id="btn-goto-print-sheet">${NP.icon('printer', 'ico-sm')} In Phiếu CV 1239</button>
            <button class="btn btn-outline btn-sm" id="btn-push-key-sheet">${NP.icon('sheet', 'ico-sm')} Google Sheets</button>
          </div>
        </div>
        <div class="card-body">
          <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:14px;">
            ${SHF.variants.map((v, i) => `
              <button type="button" class="btn btn-outline btn-sm" data-dl-var="${i}">${NP.icon('fileText', 'ico-sm')} Mã ${NP.esc(v.code)} (.docx)</button>
            `).join('')}
            <button type="button" class="btn btn-warm btn-sm" id="btn-dl-master-key">${NP.icon('download', 'ico-sm')} Bảng Đáp án &amp; HDC (.docx)</button>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Mã đề</th>
                  <th>Cân bằng A / B / C / D</th>
                  ${Array.from({ length: Math.min(p1Count, 18) }, (_, i) => `<th>${i + 1}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${SHF.variants.map((v) => `
                  <tr>
                    <td><strong class="code-mono" style="color:var(--primary-hover);">${NP.esc(v.code)}</strong></td>
                    <td style="font-size:12px; white-space:nowrap;">A:${v.stats.A} • B:${v.stats.B} • C:${v.stats.C} • D:${v.stats.D}</td>
                    ${Array.from({ length: Math.min(p1Count, 18) }, (_, i) => `<td><strong>${NP.esc(v.keys.p1[String(i + 1)] || '—')}</strong></td>`).join('')}
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  function bindShuffleResultActions() {
    document.getElementById('btn-dl-all-zip').onclick = () => {
      const zipName = `TronBo_DaoDe_${SHF.variants[0].code}_${SHF.variants[SHF.variants.length - 1].code}.zip`;
      triggerBlobDownload(SHF.zipBlob, zipName);
      NP.toast('Đang tải gói ZIP chứa đầy đủ các mã đề & bảng đáp án!', 'success');
    };
    document.getElementById('btn-dl-master-key').onclick = () => triggerBlobDownload(SHF.answerKeyBlob, SHF.answerKeyName);
    document.querySelectorAll('[data-dl-var]').forEach((b) => {
      b.onclick = () => { const v = SHF.variants[Number(b.dataset.dlVar)]; if (v) triggerBlobDownload(v.blob, v.fileName); };
    });

    document.getElementById('btn-sync-to-omr').onclick = async () => {
      const p1Cnt = SHF.questions.filter((q) => q.section_number === 1).length;
      const p2Cnt = SHF.questions.filter((q) => q.section_number === 2).length;
      const p3Cnt = SHF.questions.filter((q) => q.section_number === 3).length;
      const answerKeys = {};
      SHF.variants.forEach((v) => { answerKeys[v.code] = v.keys; });

      try {
        await NP.rpc('rpc_omr_save_session', {
          p_token: NP.state.session.token,
          p_payload: {
            title: `${SHF.cfg.examTitle} (${SHF.cfg.subject} ${SHF.cfg.grade})`,
            subject: SHF.cfg.subject,
            grade: Number(SHF.cfg.grade) || 12,
            sheet_template: 'QM2025_CV1239',
            target_class_ids: (NP.state.classes || []).map((c) => c.id),
            structure_config: {
              parts: ['I', 'II', 'III', 'IV'],
              p1_count: p1Cnt, p1_pts: p1Cnt > 0 ? Number((SHF.cfg.p1Total / p1Cnt).toFixed(2)) : 0.25,
              p2_count: p2Cnt, p2_scale: [0.1, 0.25, 0.5, 1.0],
              p3_count: p3Cnt, p3_pts: p3Cnt > 0 ? Number((SHF.cfg.p3Total / p3Cnt).toFixed(2)) : 0.5,
              p4_max: SHF.cfg.p4Total, scan_sbd: true
            },
            answer_keys: answerKeys,
            essay_key_drive_url: SHF.cfg.driveEssayUrl
          }
        });
        NP.toast(`Đã đồng bộ trọn bộ ${SHF.variants.length} mã đề sang Chấm phiếu Camera OMR!`, 'success');
      } catch (err) { NP.toast(err.message, 'error'); }
    };

    document.getElementById('btn-goto-print-sheet').onclick = () => {
      SHF.sheetMeta.examTitle = SHF.cfg.examTitle;
      SHF.sheetMeta.subject = `${SHF.cfg.subject} ${SHF.cfg.grade}`;
      SHF.sheetMeta.council = SHF.cfg.deptName;
      SHF.sheetMeta.school = SHF.cfg.schoolName;
      SHF.sheetMeta.codesText = SHF.variants.map((v) => v.code).join(', ');
      SHF.tab = 'sheet';
      renderShell(SHF.container);
    };

    document.getElementById('btn-push-key-sheet').onclick = async () => {
      const hook = NP.state?.session?.user?.google_sheet_webhook;
      if (!hook) return NP.toast('Thầy gắn link Web App Google Sheets ở mục "Tài khoản & Drive" trước nhé!', 'warn');
      const p1Cnt = SHF.questions.filter((q) => q.section_number === 1).length;
      const headers = ['Mã đề', ...Array.from({ length: p1Cnt }, (_, i) => `P1_C${i + 1}`)];
      const rows = SHF.variants.map((v) => [v.code, ...Array.from({ length: p1Cnt }, (_, i) => v.keys.p1[String(i + 1)] || '')]);
      try {
        await NP.pushToGoogleSheet(hook, `DapAn_${SHF.variants[0].code}`, headers, rows);
        NP.toast('Đã đẩy bảng đáp án các mã đề sang Google Sheets!', 'success');
      } catch (err) { NP.toast(err.message, 'error'); }
    };
  }

  function renderSheetTab(body) {
    const m = SHF.sheetMeta;
    const previewSvg = NP.CV1239
      ? NP.CV1239.buildFrontSvg({
          examTitle: m.examTitle,
          subject: m.subject,
          examDate: m.examDate,
          council: m.council,
          school: m.school,
          prefillCode: m.prefillCodes ? parseCodesList(m.codesText)[0] : ''
        })
      : `<div class="empty-state"><p>Đang tải tệp omr-sheet-cv1239.js...</p></div>`;

    body.innerHTML = `
      <div class="form-grid-2" style="align-items:start;">
        <div class="card">
          <div class="card-header"><strong>Cấu hình Phiếu trả lời chuẩn QM 2025 - CV 1239</strong></div>
          <div class="card-body">
            <div class="info-banner teal">
              ${NP.icon('check', 'ico-sm')}
              <div>Khớp tuyệt đối 100% tọa độ 4 mốc tròn góc + 27 mốc vuông đen của mẫu <strong>CV 1239 (Mã đề 4 số)</strong> để Camera điện thoại ở Đợt 6 quét chấm siêu nhanh và chính xác.</div>
            </div>
            <div class="form-group"><label class="form-label">Kỳ thi (Để trống nếu muốn phiếu trắng)</label><input id="sm-title" class="form-control" value="${NP.esc(m.examTitle)}" /></div>
            <div class="form-grid-2">
              <div class="form-group"><label class="form-label">Môn thi</label><input id="sm-sub" class="form-control" value="${NP.esc(m.subject)}" /></div>
              <div class="form-group"><label class="form-label">Ngày thi</label><input id="sm-date" class="form-control" value="${NP.esc(m.examDate)}" /></div>
            </div>
            <div class="form-grid-2">
              <div class="form-group"><label class="form-label">1. Hội đồng thi</label><input id="sm-council" class="form-control" value="${NP.esc(m.council)}" /></div>
              <div class="form-group"><label class="form-label">2. Điểm thi / Trường</label><input id="sm-school" class="form-control" value="${NP.esc(m.school)}" /></div>
            </div>
            <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:14px;">
              <label class="switch-row"><span><strong>In 2 mặt (Kèm trang PHẦN IV. Tự luận)</strong></span><input type="checkbox" id="sm-back" ${m.includeBack ? 'checked' : ''} /></label>
              <label class="switch-row"><span><strong>Tô đen sẵn Mã đề 4 số lên phiếu</strong> (Chống học sinh tô sai mã đề)</span><input type="checkbox" id="sm-prefill" ${m.prefillCodes ? 'checked' : ''} /></label>
            </div>
            <div class="form-group" id="sm-codes-wrap" style="${m.prefillCodes ? '' : 'display:none;'}">
              <label class="form-label">Danh sách mã đề 4 số cần in sẵn</label>
              <input id="sm-codes" class="form-control code-mono" value="${NP.esc(m.codesText)}" placeholder="0201, 0202, 0203, 0204" />
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" id="btn-sm-refresh">${NP.icon('refresh', 'ico-sm')} Cập nhật xem trước</button>
              <button class="btn btn-primary" id="btn-sm-print" style="flex:1;">${NP.icon('printer', 'ico-sm')} In / Lưu file PDF Vector A4</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><strong>Xem trước Phiếu tô A4 (Vector sắc nét)</strong></div>
          <div class="card-body" style="background:#EEF5F8; padding:14px;">
            <div style="max-width:440px; margin:0 auto; box-shadow:var(--shadow-md); border:1px solid var(--border); background:#fff;">
              ${previewSvg}
            </div>
          </div>
        </div>
      </div>`;

    document.getElementById('sm-prefill').onchange = (e) => {
      document.getElementById('sm-codes-wrap').style.display = e.target.checked ? '' : 'none';
    };
    document.getElementById('btn-sm-refresh').onclick = () => { collectSheetForm(); renderShell(SHF.container); };
    document.getElementById('btn-sm-print').onclick = () => {
      collectSheetForm();
      if (!NP.CV1239) return NP.toast('Chưa tìm thấy omr-sheet-cv1239.js.', 'error');
      const codes = SHF.sheetMeta.prefillCodes ? parseCodesList(SHF.sheetMeta.codesText) : [''];
      NP.toast('Chọn khổ giấy A4, tỷ lệ 100%, Lề: Không (None) rồi Lưu PDF!', 'info');
      NP.CV1239.printSheetPdf({
        examTitle: SHF.sheetMeta.examTitle,
        subject: SHF.sheetMeta.subject,
        examDate: SHF.sheetMeta.examDate,
        council: SHF.sheetMeta.council,
        school: SHF.sheetMeta.school,
        includeBack: SHF.sheetMeta.includeBack,
        codes
      });
    };
  }

  function collectSheetForm() {
    const el = document.getElementById('sm-title');
    if (!el) return;
    SHF.sheetMeta.examTitle = el.value.trim();
    SHF.sheetMeta.subject = document.getElementById('sm-sub').value.trim();
    SHF.sheetMeta.examDate = document.getElementById('sm-date').value.trim();
    SHF.sheetMeta.council = document.getElementById('sm-council').value.trim();
    SHF.sheetMeta.school = document.getElementById('sm-school').value.trim();
    SHF.sheetMeta.includeBack = document.getElementById('sm-back').checked;
    SHF.sheetMeta.prefillCodes = document.getElementById('sm-prefill').checked;
    SHF.sheetMeta.codesText = document.getElementById('sm-codes').value.trim();
  }

  NP.Modules.shuffler = { render };
})();
