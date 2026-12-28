// =====================================================================
// NGỌC PHÚ PHYSICS — v4.0: v35-docx-key.js (BƯỚC 5.4B)
// Chuẩn hóa file Word (.docx) Đáp án & Hướng dẫn chấm chuẩn Khảo thí:
// 1. Dọn sạch trạng thái giữa các lần đảo đề (stateless theo từng zip)
// 2. Bảo toàn 100% bảng Tự luận Phần IV & bảng đáp án Phần I–II–III
// 3. Làm đẹp đồng bộ: đường viền sắc nét, nền đầu bảng xanh ngọc #E6F4F7,
//    lặp tiêu đề bảng qua trang (tblHeader), chống cắt ngang dòng (cantSplit),
//    nền sọc nhẹ xen kẽ & chuyển sạch công thức $...$ trong hướng dẫn giải
// 4. Gắn chân trang chuẩn "Đáp án & Hướng dẫn chấm – Trang X/Y" & lề A4
// =====================================================================

(function () {
  if (window.NP_V35_DOCX_KEY && window.NP_V35_DOCX_KEY.__loaded) return;

  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const M_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
  const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const CT_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';

  const USABLE_W = 10036;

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
    const ts = node.getElementsByTagNameNS(W_NS, 't');
    let out = '';
    for (let i = 0; i < ts.length; i++) out += ts[i].textContent || '';
    return out;
  }

  function styleAnswerTable(doc, tbl) {
    let tblPr = [...tbl.childNodes].find((n) => n.nodeType === 1 && n.localName === 'tblPr');
    if (!tblPr) {
      tblPr = doc.createElementNS(W_NS, 'w:tblPr');
      tbl.insertBefore(tblPr, tbl.firstChild);
    }

    const replaceChildByLocal = (parent, localName, xmlStr) => {
      [...parent.childNodes].filter((n) => n.nodeType === 1 && n.localName === localName).forEach((n) => parent.removeChild(n));
      const el = parseFragment(doc, xmlStr)[0];
      if (el) parent.appendChild(el);
    };

    replaceChildByLocal(tblPr, 'tblW', `<w:tblW w:w="${USABLE_W}" w:type="dxa"/>`);
    replaceChildByLocal(tblPr, 'tblBorders',
      `<w:tblBorders>` +
      `<w:top w:val="single" w:sz="8" w:space="0" w:color="0E5A6D"/>` +
      `<w:left w:val="single" w:sz="6" w:space="0" w:color="334155"/>` +
      `<w:bottom w:val="single" w:sz="8" w:space="0" w:color="0E5A6D"/>` +
      `<w:right w:val="single" w:sz="6" w:space="0" w:color="334155"/>` +
      `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>` +
      `<w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>` +
      `</w:tblBorders>`
    );
    replaceChildByLocal(tblPr, 'tblCellMar',
      `<w:tblCellMar><w:top w:w="55" w:type="dxa"/><w:bottom w:w="55" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar>`
    );

    const rows = [...tbl.childNodes].filter((n) => n.nodeType === 1 && n.localName === 'tr');
    rows.forEach((tr, rIdx) => {
      let trPr = [...tr.childNodes].find((n) => n.nodeType === 1 && n.localName === 'trPr');
      if (!trPr) { trPr = doc.createElementNS(W_NS, 'w:trPr'); tr.insertBefore(trPr, tr.firstChild); }
      if (![...trPr.childNodes].some((n) => n.nodeType === 1 && n.localName === 'cantSplit')) {
        trPr.appendChild(doc.createElementNS(W_NS, 'w:cantSplit'));
      }
      if (rIdx === 0 && ![...trPr.childNodes].some((n) => n.nodeType === 1 && n.localName === 'tblHeader')) {
        trPr.appendChild(doc.createElementNS(W_NS, 'w:tblHeader'));
      }

      const cells = [...tr.childNodes].filter((n) => n.nodeType === 1 && n.localName === 'tc');
      cells.forEach((tc) => {
        let tcPr = [...tc.childNodes].find((n) => n.nodeType === 1 && n.localName === 'tcPr');
        if (!tcPr) { tcPr = doc.createElementNS(W_NS, 'w:tcPr'); tc.insertBefore(tcPr, tc.firstChild); }
        if (![...tcPr.childNodes].some((n) => n.nodeType === 1 && n.localName === 'vAlign')) {
          const va = parseFragment(doc, '<w:vAlign w:val="center"/>')[0];
          if (va) tcPr.appendChild(va);
        }
        if (rIdx === 0) {
          replaceChildByLocal(tcPr, 'shd', '<w:shd w:val="clear" w:color="auto" w:fill="E6F4F7"/>');
        } else if (rIdx % 2 === 0) {
          if (![...tcPr.childNodes].some((n) => n.nodeType === 1 && n.localName === 'shd')) {
            const shd = parseFragment(doc, '<w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>')[0];
            if (shd) tcPr.appendChild(shd);
          }
        }

        if (window.NP_V35_DOCX_EXAM && typeof window.NP_V35_DOCX_EXAM.buildRichRunsFromMixedText === 'function') {
          const ps = [...tc.childNodes].filter((n) => n.nodeType === 1 && n.localName === 'p');
          ps.forEach((p) => {
            const runs = [...p.childNodes].filter((n) => n.nodeType === 1 && n.localName === 'r');
            runs.forEach((r) => {
              if (r.getElementsByTagNameNS(W_NS, 'drawing').length || r.getElementsByTagNameNS(W_NS, 'pict').length) return;
              const txt = getPlainText(r);
              if (!/\$[^$]+\$/.test(txt)) return;
              const rPr = r.getElementsByTagNameNS(W_NS, 'rPr')[0];
              const isBold = !!(rPr && rPr.getElementsByTagNameNS(W_NS, 'b')[0]);
              const isItalic = !!(rPr && rPr.getElementsByTagNameNS(W_NS, 'i')[0]);
              const newNodes = parseFragment(doc, window.NP_V35_DOCX_EXAM.buildRichRunsFromMixedText(txt, { sizePt: 11, bold: isBold, italic: isItalic }));
              if (newNodes.length && r.parentNode) {
                newNodes.forEach((nn) => r.parentNode.insertBefore(nn, r));
                r.parentNode.removeChild(r);
              }
            });
          });
        }
      });
    });
  }

  function buildKeyFooterXml() {
    const rPr = `<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:color w:val="334155"/></w:rPr>`;
    const fld = (instr, fb) =>
      `<w:r>${rPr}<w:fldChar w:fldCharType="begin"/></w:r>` +
      `<w:r>${rPr}<w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r>` +
      `<w:r>${rPr}<w:fldChar w:fldCharType="separate"/></w:r>` +
      `<w:r>${rPr}<w:t>${fb}</w:t></w:r>` +
      `<w:r>${rPr}<w:fldChar w:fldCharType="end"/></w:r>`;

    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:ftr xmlns:w="${W_NS}" xmlns:r="${R_NS}">` +
      `<w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="6" w:space="4" w:color="0E5A6D"/></w:pBdr>` +
      `<w:spacing w:before="40" w:after="0"/><w:jc w:val="right"/></w:pPr>` +
      `<w:r>${rPr}<w:t xml:space="preserve">${escXml('Đáp án & Hướng dẫn chấm – Trang ')}</w:t></w:r>` +
      fld('PAGE', '1') + `<w:r>${rPr}<w:t>/</w:t></w:r>` + fld('NUMPAGES', '1') +
      `</w:p></w:ftr>`
    );
  }

  async function attachKeyFooterAndMargins(zip, doc) {
    const docEl = doc.documentElement;
    if (!docEl.getAttribute('xmlns:r')) docEl.setAttribute('xmlns:r', R_NS);
    if (!docEl.getAttribute('xmlns:m')) docEl.setAttribute('xmlns:m', M_NS);

    const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
    if (!body) return;

    zip.file('word/footer_key.xml', buildKeyFooterXml());

    const ctEntry = zip.file('[Content_Types].xml');
    if (ctEntry) {
      const ctDoc = new DOMParser().parseFromString(await ctEntry.async('string'), 'application/xml');
      if (ctDoc.getElementsByTagName('parsererror').length === 0) {
        const hasF = [...ctDoc.getElementsByTagName('Override')].some((o) => o.getAttribute('PartName') === '/word/footer_key.xml');
        if (!hasF) {
          const ov = ctDoc.createElementNS(CT_NS, 'Override');
          ov.setAttribute('PartName', '/word/footer_key.xml');
          ov.setAttribute('ContentType', 'application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml');
          ctDoc.documentElement.appendChild(ov);
          zip.file('[Content_Types].xml', new XMLSerializer().serializeToString(ctDoc));
        }
      }
    }

    let relId = 'rIdV4KeyFtr';
    const relsPath = 'word/_rels/document.xml.rels';
    const relsEntry = zip.file(relsPath);
    if (relsEntry) {
      const relsDoc = new DOMParser().parseFromString(await relsEntry.async('string'), 'application/xml');
      if (relsDoc.getElementsByTagName('parsererror').length === 0) {
        const rels = [...relsDoc.getElementsByTagName('Relationship')];
        const ex = rels.find((r) => (r.getAttribute('Target') || '').replace(/^\/?word\//, '') === 'footer_key.xml');
        if (ex) relId = ex.getAttribute('Id');
        else {
          const used = new Set(rels.map((r) => r.getAttribute('Id')));
          while (used.has(relId)) relId += 'x';
          const rel = relsDoc.createElementNS(REL_NS, 'Relationship');
          rel.setAttribute('Id', relId);
          rel.setAttribute('Type', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer');
          rel.setAttribute('Target', 'footer_key.xml');
          relsDoc.documentElement.appendChild(rel);
          zip.file(relsPath, new XMLSerializer().serializeToString(relsDoc));
        }
      }
    } else {
      zip.file(relsPath, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${REL_NS}"><Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer_key.xml"/></Relationships>`);
    }

    let sectPr = [...body.childNodes].find((n) => n.nodeType === 1 && n.localName === 'sectPr');
    if (!sectPr) { sectPr = doc.createElementNS(W_NS, 'w:sectPr'); body.appendChild(sectPr); }
    [...sectPr.childNodes].filter((n) => n.nodeType === 1 && n.localName === 'footerReference').forEach((n) => sectPr.removeChild(n));

    const fRef = parseFragment(doc, `<w:footerReference w:type="default" r:id="${escXml(relId)}"/>`)[0];
    if (fRef) sectPr.insertBefore(fRef, sectPr.firstChild);

    let pgSz = [...sectPr.childNodes].find((n) => n.nodeType === 1 && n.localName === 'pgSz');
    if (!pgSz) { pgSz = doc.createElementNS(W_NS, 'w:pgSz'); sectPr.appendChild(pgSz); }
    pgSz.setAttributeNS(W_NS, 'w:w', '11906'); pgSz.setAttributeNS(W_NS, 'w:h', '16838');

    let pgMar = [...sectPr.childNodes].find((n) => n.nodeType === 1 && n.localName === 'pgMar');
    if (!pgMar) { pgMar = doc.createElementNS(W_NS, 'w:pgMar'); sectPr.appendChild(pgMar); }
    pgMar.setAttributeNS(W_NS, 'w:top', '850'); pgMar.setAttributeNS(W_NS, 'w:right', '850');
    pgMar.setAttributeNS(W_NS, 'w:bottom', '850'); pgMar.setAttributeNS(W_NS, 'w:left', '1020');
    pgMar.setAttributeNS(W_NS, 'w:header', '450'); pgMar.setAttributeNS(W_NS, 'w:footer', '450');
  }

  async function upgradeKeyDocxZip(zip) {
    const docEntry = zip.file('word/document.xml');
    if (!docEntry) return false;
    const xmlStr = await docEntry.async('string');
    if (!xmlStr) return false;

    // Chỉ xử lý file Đáp án & Hướng dẫn chấm (tuyệt đối không chạm vào Đề thi hoặc Bài làm HS)
    if (!/BẢNG\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN\s+VÀ\s+HƯỚNG\s+DẪN\s+CHẤM/i.test(xmlStr.slice(0, 6000))) {
      return false;
    }

    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length > 0) return false;
    const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
    if (!body) return false;

    const tables = [...body.childNodes].filter((n) => n.nodeType === 1 && n.localName === 'tbl');
    tables.forEach((tbl) => styleAnswerTable(doc, tbl));

    const paras = [...body.childNodes].filter((n) => n.nodeType === 1 && n.localName === 'p');
    paras.forEach((p) => {
      const txt = getPlainText(p).trim();
      if (/^PHẦN\s+[IVX]+\b/i.test(txt)) {
        let pPr = [...p.childNodes].find((n) => n.nodeType === 1 && n.localName === 'pPr');
        if (!pPr) { pPr = doc.createElementNS(W_NS, 'w:pPr'); p.insertBefore(pPr, p.firstChild); }
        if (![...pPr.childNodes].some((n) => n.nodeType === 1 && n.localName === 'keepNext')) {
          pPr.appendChild(doc.createElementNS(W_NS, 'w:keepNext'));
        }
        [...p.getElementsByTagNameNS(W_NS, 'r')].forEach((r) => {
          let rPr = r.getElementsByTagNameNS(W_NS, 'rPr')[0];
          if (!rPr) { rPr = doc.createElementNS(W_NS, 'w:rPr'); r.insertBefore(rPr, r.firstChild); }
          if (!rPr.getElementsByTagNameNS(W_NS, 'color')[0]) {
            const col = parseFragment(doc, '<w:color w:val="0E5A6D"/>')[0];
            if (col) rPr.appendChild(col);
          }
        });
      }
    });

    await attachKeyFooterAndMargins(zip, doc);
    zip.file('word/document.xml', new XMLSerializer().serializeToString(doc));
    return true;
  }

  function hookJSZip() {
    if (typeof window.JSZip === 'undefined' || !window.JSZip.prototype) return false;
    if (window.JSZip.prototype.generateAsync.__v35KeyPatched) return true;

    const origGen = window.JSZip.prototype.generateAsync;
    const wrappedGen = async function () {
      if (!this.__v35KeyDone && this.file && this.file('word/document.xml')) {
        this.__v35KeyDone = true;
        try { await upgradeKeyDocxZip(this); } catch (err) { console.warn('[v35-docx-key]', err); }
      }
      return origGen.apply(this, arguments);
    };
    wrappedGen.__v35KeyPatched = true;
    window.JSZip.prototype.generateAsync = wrappedGen;
    return true;
  }

  if (!hookJSZip()) {
    const iv = setInterval(() => { if (hookJSZip()) clearInterval(iv); }, 250);
    setTimeout(() => clearInterval(iv), 15000);
  }

  window.NP_V35_DOCX_KEY = {
    __loaded: true,
    version: '4.0',
    upgradeKeyDocxZip
  };
})();
