// =====================================================================
// NGỌC PHÚ PHYSICS — v5.1.2 Pro: v35-excel-analytics.js
// Báo cáo Excel Chuyên nghiệp (.xlsx):
// - Đọc trực tiếp dữ liệu từ tham số hoặc NP.Modules.omr / NP_V35_OMR_PRO
// - Gom lớp thông minh kể cả khi chưa nạp danh bạ trường vào bộ nhớ
// - Thống kê toàn khối + Biểu đồ Phổ điểm + Biểu đồ Xếp loại (TT 22)
// - Tách riêng từng sheet lớp đúng STT vnEdu + Biểu đồ phổ điểm riêng từng lớp
// - Đóng băng tiêu đề, AutoFilter, tự tính đúng ngưỡng theo thang /7 hoặc /10
// - Tương thích 100% Microsoft Excel Desktop/Mobile, Google Sheets & LibreOffice
// =====================================================================

(function () {
  if (window.NP_V35_EXCEL && window.NP_V35_EXCEL.__loaded && window.NP_V35_EXCEL.version === '5.1.2') return;

  function escXml(s) {
    return String(s == null ? '' : s)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  function sanitizeName(name) {
    return String(name || 'BaoCao').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, (m) => (m === 'đ' ? 'd' : 'D')).replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '').slice(0, 64) || 'BaoCao';
  }
  function colLetter(n) {
    let s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }
  function cellRef(r, c) { return colLetter(c) + r; }
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  function calcRankThresholds(maxScale = 10) {
    const m = Math.max(1, Number(maxScale) || 10);
    return { max: m, tot: r2(m * 0.8), kha: r2(m * 0.65), dat: r2(m * 0.5) };
  }
  function classifyScore(sc, thr) {
    if (sc === '' || sc === null || sc === undefined || isNaN(Number(sc))) return '';
    const v = Number(sc);
    if (v >= thr.tot) return 'Tốt';
    if (v >= thr.kha) return 'Khá';
    if (v >= thr.dat) return 'Đạt';
    return 'Chưa đạt';
  }
  function rankStyleIdx(rk) {
    if (rk === 'Tốt') return 9;
    if (rk === 'Khá') return 10;
    if (rk === 'Đạt') return 11;
    if (rk === 'Chưa đạt') return 12;
    return 4;
  }

  function buildStylesXml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="0.00"/>
    <numFmt numFmtId="165" formatCode="0.0%"/>
  </numFmts>
  <fonts count="10">
    <font><sz val="11"/><name val="Times New Roman"/><color rgb="FF0F172A"/></font>
    <font><b/><sz val="14"/><name val="Times New Roman"/><color rgb="FFFFFFFF"/></font>
    <font><i/><sz val="11"/><name val="Times New Roman"/><color rgb="FF334155"/></font>
    <font><b/><sz val="11"/><name val="Times New Roman"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="11"/><name val="Times New Roman"/><color rgb="FF0F172A"/></font>
    <font><b/><sz val="11"/><name val="Times New Roman"/><color rgb="FF166534"/></font>
    <font><b/><sz val="11"/><name val="Times New Roman"/><color rgb="FF075985"/></font>
    <font><b/><sz val="11"/><name val="Times New Roman"/><color rgb="FF92400E"/></font>
    <font><b/><sz val="11"/><name val="Times New Roman"/><color rgb="FF991B1B"/></font>
    <font><b/><sz val="12"/><name val="Times New Roman"/><color rgb="FF0F4C5C"/></font>
  </fonts>
  <fills count="11">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F4C5C"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF07A4B5"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE0F2FE"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE0F7FA"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="15">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="10" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="4" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="6" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="7" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="9" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
  }

  function buildBarChartXml(title, sheetName, catRange, valRange, barColorHex = '07A4B5') {
    const safeSh = `'${String(sheetName).replace(/'/g, "''")}'`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:roundedCorners val="0"/>
  <c:chart>
    <c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1150" b="1"><a:solidFill><a:srgbClr val="0F4C5C"/></a:solidFill></a:defRPr></a:pPr><a:r><a:rPr lang="vi-VN" sz="1150" b="1"/><a:t>${escXml(title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>
    <c:autoTitleDeleted val="0"/>
    <c:plotArea>
      <c:layout/>
      <c:barChart>
        <c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>
        <c:ser>
          <c:idx val="0"/><c:order val="0"/>
          <c:spPr><a:solidFill><a:srgbClr val="${barColorHex}"/></a:solidFill></c:spPr>
          <c:dLbls><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>
          <c:cat><c:strRef><c:f>${safeSh}!${catRange}</c:f></c:strRef></c:cat>
          <c:val><c:numRef><c:f>${safeSh}!${valRange}</c:f></c:numRef></c:val>
        </c:ser>
        <c:gapWidth val="80"/>
        <c:axId val="111111"/><c:axId val="222222"/>
      </c:barChart>
      <c:catAx><c:axId val="111111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:tickLblPos val="nextTo"/><c:crossAx val="222222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/></c:catAx>
      <c:valAx><c:axId val="222222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines/><c:tickLblPos val="nextTo"/><c:crossAx val="111111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>
    </c:plotArea>
    <c:plotVisOnly val="1"/>
    <c:dispBlanksAs val="gap"/>
  </c:chart>
</c:chartSpace>`;
  }

  function buildDrawingXml(anchors) {
    const body = anchors.map((a, idx) => `
      <xdr:twoCellAnchor>
        <xdr:from><xdr:col>${a.c1}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${a.r1}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
        <xdr:to><xdr:col>${a.c2}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${a.r2}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
        <xdr:graphicFrame macro="">
          <xdr:nvGraphicFramePr><xdr:cNvPr id="${idx + 2}" name="Chart ${idx + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>
          <xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>
          <xdr:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">
            <c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${idx + 1}"/>
          </a:graphicData></xdr:graphic>
        </xdr:graphicFrame>
        <xdr:clientData/>
      </xdr:twoCellAnchor>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${body}</xdr:wsDr>`;
  }

  function buildSheetXml(spec, hasDrawing) {
    const colsXml = spec.cols && spec.cols.length
      ? `<cols>${spec.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    const rowsXml = spec.rows.map((row, rIdx) => {
      const rNum = rIdx + 1;
      const ht = row.ht ? ` ht="${row.ht}" customHeight="1"` : '';
      const cellsList = (row.cells || [])
        .map((cell, cIdx) => (cell ? Object.assign({ _col: cell.c || (cIdx + 1) }, cell) : null))
        .filter(Boolean)
        .sort((a, b) => a._col - b._col);
      const cellsXml = cellsList.map((cell) => {
        const ref = cellRef(rNum, cell._col);
        const sAttr = cell.s !== undefined ? ` s="${cell.s}"` : '';
        if (cell.f) {
          const vTag = (typeof cell.v === 'number' && isFinite(cell.v)) ? `<v>${cell.v}</v>` : '';
          return `<c r="${ref}"${sAttr}><f>${escXml(cell.f)}</f>${vTag}</c>`;
        }
        const v = cell.v;
        if (v === '' || v === null || v === undefined) return `<c r="${ref}"${sAttr}/>`;
        if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${sAttr}><v>${v}</v></c>`;
        return `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${escXml(v)}</t></is></c>`;
      }).join('');
      return `<row r="${rNum}"${ht}>${cellsXml}</row>`;
    }).join('');

    const freezeXml = spec.freezeRow
      ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${spec.freezeRow}" topLeftCell="A${spec.freezeRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;
    const afXml = spec.autoFilter ? `<autoFilter ref="${spec.autoFilter}"/>` : '';
    const mergesXml = spec.merges && spec.merges.length
      ? `<mergeCells count="${spec.merges.length}">${spec.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
    const drwXml = hasDrawing ? `<drawing r:id="rId1"/>` : '';

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  ${freezeXml}
  <sheetFormatPr defaultRowHeight="20"/>
  ${colsXml}
  <sheetData>${rowsXml}</sheetData>
  ${afXml}${mergesXml}
  <pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>
  <pageSetup orientation="landscape" paperSize="9"/>
  ${drwXml}
</worksheet>`;
  }

  async function buildAndDownloadXlsx(sheets, filename) {
    if (typeof window.JSZip === 'undefined') throw new Error('Thư viện đóng gói Excel chưa tải xong, vui lòng đợi 2 giây rồi thử lại.');
    const zip = new window.JSZip();
    const chartOverrides = [], drawingOverrides = [];
    let chartCounter = 0, drawingCounter = 0;

    const usedNames = new Set();
    const makeUniqueSheetName = (raw, idx) => {
      let base = String(raw || `Sheet${idx + 1}`).replace(/[\\/?*[\]:']/g, '').trim().slice(0, 31) || `Sheet${idx + 1}`;
      let name = base, k = 2;
      while (usedNames.has(name.toLowerCase())) {
        const suf = `_${k++}`;
        name = base.slice(0, 31 - suf.length) + suf;
      }
      usedNames.add(name.toLowerCase());
      return name;
    };

    const wbSheetsXml = [];
    const wbRelsXml = [
      `<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
    ];
    const sheetOverrides = [];

    sheets.forEach((sh, idx) => {
      const shId = idx + 1;
      const safeTitle = makeUniqueSheetName(sh.name, idx);
      wbSheetsXml.push(`<sheet name="${escXml(safeTitle)}" sheetId="${shId}" r:id="rIdSh${shId}"/>`);
      wbRelsXml.push(`<Relationship Id="rIdSh${shId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${shId}.xml"/>`);
      sheetOverrides.push(`<Override PartName="/xl/worksheets/sheet${shId}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);

      const hasCharts = Array.isArray(sh.charts) && sh.charts.length > 0;
      zip.file(`xl/worksheets/sheet${shId}.xml`, buildSheetXml(sh, hasCharts));

      if (hasCharts) {
        drawingCounter++;
        const dId = drawingCounter;
        drawingOverrides.push(`<Override PartName="/xl/drawings/drawing${dId}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
        zip.file(`xl/worksheets/_rels/sheet${shId}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${dId}.xml"/></Relationships>`);

        const dRels = [];
        const anchors = [];
        sh.charts.forEach((ch, cIdx) => {
          chartCounter++;
          const cid = chartCounter;
          chartOverrides.push(`<Override PartName="/xl/charts/chart${cid}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`);
          zip.file(`xl/charts/chart${cid}.xml`, buildBarChartXml(ch.title, safeTitle, ch.catRange, ch.valRange, ch.color || '07A4B5'));
          dRels.push(`<Relationship Id="rId${cIdx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${cid}.xml"/>`);
          anchors.push(ch.anchor);
        });
        zip.file(`xl/drawings/drawing${dId}.xml`, buildDrawingXml(anchors));
        zip.file(`xl/drawings/_rels/drawing${dId}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${dRels.join('')}</Relationships>`);
      }
    });

    zip.file('xl/styles.xml', buildStylesXml());
    zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${wbSheetsXml.join('')}</sheets><calcPr calcId="124519" fullCalcOnLoad="1"/></workbook>`);
    zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${wbRelsXml.join('')}</Relationships>`);
    zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
    zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheetOverrides.join('')}${drawingOverrides.join('')}${chartOverrides.join('')}</Types>`);

    const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = sanitizeName(filename) + '.xlsx';
    document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1800);
  }

  function buildHistogramBins(scores, maxScale = 10) {
    const topMax = Math.max(1, Math.ceil(Number(maxScale) || 10));
    const bins = Array.from({ length: topMax }, (_, i) => ({ label: `${i}-${i + 1}`, cnt: 0 }));
    scores.forEach((v) => {
      const idx = v >= topMax ? (topMax - 1) : Math.max(0, Math.min(topMax - 1, Math.floor(v)));
      bins[idx].cnt++;
    });
    return bins;
  }

  function buildOverviewSheet(meta, allScores, byClassStats, maxScale) {
    const thr = calcRankThresholds(maxScale);
    const n = allScores.length;
    const avg = n ? r2(allScores.reduce((a, b) => a + b, 0) / n) : 0;
    const hi = n ? Math.max(...allScores) : 0;
    const lo = n ? Math.min(...allScores) : 0;
    const bins = buildHistogramBins(allScores, maxScale);
    const rTot = allScores.filter((x) => x >= thr.tot).length;
    const rKha = allScores.filter((x) => x >= thr.kha && x < thr.tot).length;
    const rDat = allScores.filter((x) => x >= thr.dat && x < thr.kha).length;
    const rYeu = allScores.filter((x) => x < thr.dat).length;
    const pct = (c) => (n ? c / n : 0);

    const rows = [
      { ht: 28, cells: [{ v: `${meta.school} — BÁO CÁO PHÂN TÍCH KẾT QUẢ`, s: 1 }] },
      { ht: 20, cells: [{ v: `${meta.title} • Môn: ${meta.subject} • Thang điểm: ${thr.max} • Xuất ngày ${new Date().toLocaleDateString('vi-VN')}`, s: 2 }] },
      { ht: 10, cells: [] },
      { ht: 22, cells: [{ v: '1. CHỈ SỐ TỔNG HỢP TOÀN KHỐI', s: 13 }] },
      { ht: 24, cells: [{ v: 'Tổng số bài', s: 3 }, { v: 'Điểm TB', s: 3 }, { v: 'Cao nhất', s: 3 }, { v: 'Thấp nhất', s: 3 }, { v: `Tốt (≥${thr.tot})`, s: 3 }, { v: `Khá (≥${thr.kha})`, s: 3 }, { v: `Đạt (≥${thr.dat})`, s: 3 }, { v: `Chưa đạt (<${thr.dat})`, s: 3 }] },
      { ht: 22, cells: [{ v: n, s: 8 }, { v: avg, s: 14 }, { v: hi, s: 14 }, { v: lo, s: 14 }, { v: rTot, s: 9 }, { v: rKha, s: 10 }, { v: rDat, s: 11 }, { v: rYeu, s: 12 }] },
      { ht: 10, cells: [] },
      { ht: 22, cells: [{ v: '2. BẢNG PHỔ ĐIỂM TOÀN KHỐI', s: 13 }, null, null, null, { v: '3. PHÂN LOẠI HỌC LỰC (TT 22)', s: 13 }] },
      { ht: 24, cells: [{ v: 'Khoảng điểm', s: 3 }, { v: 'Số HS', s: 3 }, { v: 'Tỷ lệ', s: 3 }, null, { v: 'Xếp loại', s: 3 }, { v: 'Số HS', s: 3 }, { v: 'Tỷ lệ', s: 3 }] }
    ];

    const ranks = [
      { label: `Tốt (≥${thr.tot})`, cnt: rTot, st: 9 },
      { label: `Khá (${thr.kha}–${r2(thr.tot - 0.01)})`, cnt: rKha, st: 10 },
      { label: `Đạt (${thr.dat}–${r2(thr.kha - 0.01)})`, cnt: rDat, st: 11 },
      { label: `Chưa đạt (<${thr.dat})`, cnt: rYeu, st: 12 }
    ];
    const maxLen = Math.max(bins.length, ranks.length);
    for (let i = 0; i < maxLen; i++) {
      const b = bins[i], rk = ranks[i];
      rows.push({
        ht: 20,
        cells: [
          b ? { v: b.label, s: 4 } : null,
          b ? { v: b.cnt, s: 4 } : null,
          b ? { v: pct(b.cnt), s: 7 } : null,
          null,
          rk ? { v: rk.label, s: rk.st } : null,
          rk ? { v: rk.cnt, s: 4 } : null,
          rk ? { v: pct(rk.cnt), s: 7 } : null
        ]
      });
    }

    const binStartRow = 10, binEndRow = 9 + bins.length;
    const rankStartRow = 10, rankEndRow = 13;
    const merges = ['A1:H1', 'A2:H2', 'A4:H4', 'A8:C8', 'E8:G8'];

    if (byClassStats.length) {
      rows.push({ ht: 12, cells: [] });
      const clsTitleRow = rows.length + 1;
      rows.push({ ht: 22, cells: [{ v: '4. SO SÁNH KẾT QUẢ GIỮA CÁC LỚP', s: 13 }] });
      rows.push({ ht: 24, cells: [{ v: 'Lớp', s: 3 }, { v: 'Số bài', s: 3 }, { v: 'Điểm TB', s: 3 }, { v: 'Cao nhất', s: 3 }, { v: 'Thấp nhất', s: 3 }, { v: 'Tốt', s: 3 }, { v: 'Khá', s: 3 }, { v: 'Đạt / Chưa đạt', s: 3 }] });
      byClassStats.forEach((cs) => {
        rows.push({
          ht: 20,
          cells: [
            { v: cs.cls, s: 8 }, { v: cs.n, s: 4 }, { v: cs.avg, s: 6 }, { v: cs.hi, s: 6 }, { v: cs.lo, s: 6 },
            { v: cs.tot, s: 9 }, { v: cs.kha, s: 10 }, { v: `${cs.dat} / ${cs.yeu}`, s: 4 }
          ]
        });
      });
      merges.push(`A${clsTitleRow}:H${clsTitleRow}`);
    }

    return {
      name: 'TongQuan_BieuDo',
      cols: [15, 11, 11, 4, 22, 11, 11, 15],
      merges,
      rows,
      charts: [
        { title: `Biểu đồ Phổ điểm toàn khối (Thang ${thr.max})`, catRange: `$A$${binStartRow}:$A$${binEndRow}`, valRange: `$B$${binStartRow}:$B$${binEndRow}`, color: '07A4B5', anchor: { c1: 8, r1: 3, c2: 15, r2: 16 } },
        { title: 'Biểu đồ Phân loại học lực (TT 22)', catRange: `$E$${rankStartRow}:$E$${rankEndRow}`, valRange: `$F$${rankStartRow}:$F$${rankEndRow}`, color: '0F4C5C', anchor: { c1: 8, r1: 17, c2: 15, r2: 29 } }
      ]
    };
  }

  function buildClassSheetWithChart(clsName, title, records, maxScale, isOmr) {
    const thr = calcRankThresholds(maxScale);
    const cols = isOmr ? [6, 15, 13, 24, 9, 11, 9, 9, 9, 9, 12] : [6, 15, 24, 11, 12, 14, 12];
    const headers = isOmr
      ? ['STT', 'Mã vnEdu', 'SBD', 'Họ và tên', 'Mã đề', `Điểm (/${thr.max})`, 'Phần I', 'Phần II', 'Phần III', 'Tự luận', 'Xếp loại']
      : ['STT', 'Mã vnEdu', 'Họ và tên', `Điểm (/${thr.max})`, 'Xếp loại', 'Trạng thái', 'Vi phạm'];
    const lastColL = colLetter(headers.length);

    const rows = [
      { ht: 26, cells: [{ v: `BẢNG ĐIỂM LỚP ${clsName} — ${title}`, s: 1 }] },
      { ht: 19, cells: [{ v: `Sĩ số: ${records.length} • Thang điểm: ${thr.max} • Chuẩn Thông tư 22`, s: 2 }] },
      { ht: 24, cells: headers.map((h) => ({ v: h, s: 3 })) }
    ];

    const scores = [];
    records.forEach((r, idx) => {
      const hasSc = r.score !== '' && r.score !== null && r.score !== undefined && !isNaN(Number(r.score));
      const scNum = hasSc ? r2(Number(r.score)) : '';
      if (hasSc) scores.push(scNum);
      const rk = hasSc ? classifyScore(scNum, thr) : '';
      const rkS = rankStyleIdx(rk);

      if (isOmr) {
        rows.push({
          ht: 20,
          cells: [
            { v: r.stt || (idx + 1), s: 4 }, { v: r.vnedu || '', s: 4 }, { v: r.sbd || '', s: 4 },
            { v: r.name || '', s: 5 }, { v: r.examCode || '', s: 4 },
            { v: scNum, s: hasSc ? 6 : 4 },
            { v: r.p1 ?? '', s: 4 }, { v: r.p2 ?? '', s: 4 }, { v: r.p3 ?? '', s: 4 }, { v: r.p4 ?? '', s: 4 },
            { v: rk, s: rkS }
          ]
        });
      } else {
        rows.push({
          ht: 20,
          cells: [
            { v: r.stt || (idx + 1), s: 4 }, { v: r.vnedu || '', s: 4 }, { v: r.name || '', s: 5 },
            { v: scNum, s: hasSc ? 6 : 4 }, { v: rk, s: rkS },
            { v: r.status || '', s: 4 }, { v: r.violations ?? 0, s: 4 }
          ]
        });
      }
    });

    const dataEndRow = Math.max(4, 3 + records.length);
    const scoreColL = isOmr ? 'F' : 'D';
    const avgVal = scores.length ? r2(scores.reduce((a, b) => a + b, 0) / scores.length) : '';
    rows.push({
      ht: 22,
      cells: [
        { v: 'TB LỚP', s: 8 }, { v: '', s: 8 }, { v: `Đã chấm: ${scores.length}/${records.length} HS`, s: 8 },
        ...(isOmr
          ? [{ v: '', s: 8 }, { v: '', s: 8 }, { f: scores.length ? `AVERAGE(${scoreColL}4:${scoreColL}${dataEndRow})` : '', v: avgVal, s: 14 }, { v: '', s: 8 }, { v: '', s: 8 }, { v: '', s: 8 }, { v: '', s: 8 }, { v: '', s: 8 }]
          : [{ f: scores.length ? `AVERAGE(${scoreColL}4:${scoreColL}${dataEndRow})` : '', v: avgVal, s: 14 }, { v: '', s: 8 }, { v: '', s: 8 }, { v: '', s: 8 }])
      ]
    });

    // Bảng phổ điểm nhỏ đặt bên phải bảng điểm để vẽ biểu đồ riêng từng lớp
    const bins = buildHistogramBins(scores, maxScale);
    const statCol1 = headers.length + 2;
    const statCol2 = statCol1 + 1;
    const sc1L = colLetter(statCol1), sc2L = colLetter(statCol2);
    while (cols.length < statCol2) cols.push(11);
    cols[statCol1 - 2] = 3; cols[statCol1 - 1] = 12; cols[statCol2 - 1] = 10;

    while (rows.length < Math.max(rows.length, 4 + bins.length)) rows.push({ ht: 20, cells: [] });
    rows[2].cells.push({ c: statCol1, v: 'Phổ điểm', s: 3 }, { c: statCol2, v: 'Số HS', s: 3 });
    bins.forEach((b, i) => {
      rows[3 + i].cells.push({ c: statCol1, v: b.label, s: 4 }, { c: statCol2, v: b.cnt, s: 4 });
    });

    return {
      name: `Lop_${clsName}`,
      cols,
      freezeRow: 3,
      autoFilter: `A3:${lastColL}${dataEndRow}`,
      merges: [`A1:${lastColL}1`, `A2:${lastColL}2`],
      rows,
      charts: scores.length ? [{
        title: `Phổ điểm lớp ${clsName} (N=${scores.length})`,
        catRange: `$${sc1L}$4:$${sc1L}$${3 + bins.length}`,
        valRange: `$${sc2L}$4:$${sc2L}$${3 + bins.length}`,
        color: '0EA5E9',
        anchor: { c1: statCol1 - 1, r1: 4 + bins.length, c2: statCol1 + 5, r2: 18 + bins.length }
      }] : []
    };
  }

  function normalizeOmrRecord(r) {
    return {
      id: r.id,
      vnedu_code: r.vnedu_code || '',
      exam_sbd: r.exam_sbd || r.sbd_scanned || r.sbd || '',
      sbd_scanned: r.sbd_scanned || r.sbd || '',
      class_code: r.class_code || '',
      student_full_name: r.student_full_name || r.student_name || r.student_name_manual || '',
      exam_code_scanned: r.exam_code_scanned || r.exam_code || '',
      total_score: Number(r.total_score),
      score_p1: r.score_p1 != null ? Number(r.score_p1) : '',
      score_p2: r.score_p2 != null ? Number(r.score_p2) : '',
      score_p3: r.score_p3 != null ? Number(r.score_p3) : '',
      score_p4: r.score_p4 != null ? Number(r.score_p4) : 0
    };
  }

  async function exportOmrAnalyticsExcel(sessionArg, resultsArg) {
    const NP = window.NP;
    try {
      const omrMod = NP?.Modules?.omr;
      const omrPro = window.NP_V35_OMR_PRO;
      const session = sessionArg || omrMod?.getCurrentSession?.() || omrPro?.getCurrentSession?.() || { title: 'Ky_Cham_OMR', subject: 'Vật lí' };
      const rawResults = (Array.isArray(resultsArg) && resultsArg.length)
        ? resultsArg
        : (omrMod?.getCurrentResults?.() || omrPro?.getCurrentResults?.() || omrPro?.getCurrentScans?.() || []);
      const results = rawResults.map(normalizeOmrRecord);

      if (!results.length) return NP?.toast?.('Chưa có bài chấm OMR để xuất báo cáo.', 'warn');

      const scaleInfo = omrMod?.getScaleInfo?.() || omrPro?.getScaleInfo?.() || (() => {
        const mx = NP?.OMR?.calcMaxScores?.(session?.structure_config || {});
        const anyP4 = results.some((r) => Number(r.score_p4 || 0) > 0);
        if (mx && mx.hasEssay && !anyP4) return { activeMax: mx.maxTN };
        return { activeMax: mx?.maxAll || 10 };
      })();
      const maxScale = scaleInfo.activeMax || 10;
      const thr = calcRankThresholds(maxScale);

      const pool = NP?.Roster ? NP.Roster.getCombinedStudentsForOmr() : (NP?.state?.students || []).filter((x) => !x.is_archived);
      const resByVn = new Map(), resBySbd = new Map(), used = new Set();
      results.forEach((r) => {
        if (r.vnedu_code) resByVn.set(String(r.vnedu_code), r);
        const s8 = String(r.exam_sbd || r.sbd_scanned || '').replace(/\D/g, '');
        if (s8.length >= 6) resBySbd.set(s8, r);
      });

      const touchedCls = new Set(results.map((r) => r.class_code).filter(Boolean));
      const byCls = new Map();
      pool.forEach((st) => {
        if (touchedCls.size && !touchedCls.has(st.class_code)) return;
        if (!byCls.has(st.class_code)) byCls.set(st.class_code, []);
        byCls.get(st.class_code).push(st);
      });

      const classSheets = [], byClassStats = [];
      const pushClassStats = (clsCode, recs) => {
        const sc = recs.map((x) => x.score).filter((x) => x !== '' && !isNaN(x));
        if (sc.length) {
          byClassStats.push({
            cls: clsCode, n: sc.length, avg: r2(sc.reduce((a, b) => a + b, 0) / sc.length),
            hi: Math.max(...sc), lo: Math.min(...sc),
            tot: sc.filter((x) => x >= thr.tot).length, kha: sc.filter((x) => x >= thr.kha && x < thr.tot).length,
            dat: sc.filter((x) => x >= thr.dat && x < thr.kha).length, yeu: sc.filter((x) => x < thr.dat).length
          });
        }
      };

      [...byCls.keys()].sort().forEach((clsCode) => {
        const stuList = byCls.get(clsCode).sort((a, b) => (a.order_index || 999) - (b.order_index || 999));
        const recs = stuList.map((st, idx) => {
          const r = (st.vnedu_code && resByVn.get(String(st.vnedu_code))) || (st.exam_sbd && resBySbd.get(String(st.exam_sbd))) || null;
          if (r) used.add(r.id);
          return {
            stt: st.order_index || (idx + 1), vnedu: st.vnedu_code || '', sbd: st.exam_sbd || r?.sbd_scanned || '',
            name: st.full_name || `${st.last_name || ''} ${st.first_name || ''}`.trim(),
            examCode: r ? r.exam_code_scanned : '', score: r ? Number(r.total_score) : '',
            p1: r ? r.score_p1 : '', p2: r ? r.score_p2 : '',
            p3: r ? r.score_p3 : '', p4: r ? r.score_p4 : ''
          };
        });
        pushClassStats(clsCode, recs);
        classSheets.push(buildClassSheetWithChart(clsCode, session.title, recs, maxScale, true));
      });

      // Gom các phiếu còn lại theo chính class_code (khi danh bạ lớp chưa tải cục bộ) hoặc ChuaGanTen
      const leftoverByCls = new Map();
      results.forEach((r) => {
        if (used.has(r.id)) return;
        const c = r.class_code || 'ChuaGanTen';
        if (!leftoverByCls.has(c)) leftoverByCls.set(c, []);
        leftoverByCls.get(c).push(r);
      });
      [...leftoverByCls.keys()].sort().forEach((clsCode) => {
        const recs = leftoverByCls.get(clsCode).map((r, i) => ({
          stt: i + 1, vnedu: r.vnedu_code || '', sbd: r.sbd_scanned || '',
          name: r.student_full_name || 'Chưa gắn tên',
          examCode: r.exam_code_scanned || '', score: Number(r.total_score),
          p1: r.score_p1, p2: r.score_p2, p3: r.score_p3, p4: r.score_p4
        }));
        if (clsCode !== 'ChuaGanTen') pushClassStats(clsCode, recs);
        classSheets.push(buildClassSheetWithChart(clsCode, session.title, recs, maxScale, true));
      });

      const allScores = results.map((r) => Number(r.total_score)).filter((n) => !isNaN(n));
      const school = NP?.normalizeSchoolName?.(NP?.state?.session?.user?.school_name) || NP?.CONFIG?.SCHOOL_NAME || 'TRƯỜNG THPT CHU VĂN AN A';
      const overview = buildOverviewSheet({ school, title: session.title, subject: session.subject || 'Vật lí' }, allScores, byClassStats, maxScale);

      NP?.toast?.(`Đang tạo Báo cáo Excel (${results.length} bài • ${classSheets.length} lớp)...`, 'info');
      await buildAndDownloadXlsx([overview, ...classSheets], `BaoCao_OMR_${session.title}`);
      NP?.toast?.('Đã xuất Báo cáo Excel Chuyên nghiệp thành công!', 'success');
    } catch (err) {
      console.error('[v35-excel-analytics]', err);
      NP?.toast?.('Lỗi xuất Excel: ' + (err?.message || err), 'error');
    }
  }

  async function exportOnlineAnalyticsExcel(exam, rowsData) {
    const NP = window.NP;
    try {
      const rows = Array.isArray(rowsData) ? rowsData : [];
      if (!rows.length) return NP?.toast?.('Chưa có dữ liệu học sinh để xuất.', 'warn');
      const maxScale = Number(exam?.total_points || 10) || 10;
      const thr = calcRankThresholds(maxScale);

      const byCls = new Map();
      rows.forEach((r) => {
        const c = r.class_code || 'Chung';
        if (!byCls.has(c)) byCls.set(c, []);
        byCls.get(c).push(r);
      });

      const classSheets = [], byClassStats = [], allScores = [];
      [...byCls.keys()].sort().forEach((clsCode) => {
        const list = byCls.get(clsCode).sort((a, b) => (a.order_index || 999) - (b.order_index || 999));
        const recs = list.map((r, idx) => {
          const stRaw = r.attempt_status || r.status || '';
          const done = ['submitted', 'graded', 'force_submitted'].includes(stRaw);
          const sc = done && r.total_score != null ? Number(r.total_score) : '';
          if (sc !== '' && !isNaN(sc)) allScores.push(sc);
          return {
            stt: r.order_index || (idx + 1), vnedu: r.vnedu_code || '',
            name: r.full_name || r.student_name || `${r.last_name || ''} ${r.first_name || ''}`.trim(),
            score: sc,
            status: done ? 'Đã nộp' : (stRaw === 'in_progress' ? 'Đang làm' : 'Chưa vào'),
            violations: r.violation_count || 0
          };
        });
        const sc = recs.map((x) => x.score).filter((x) => x !== '' && !isNaN(x));
        if (sc.length) {
          byClassStats.push({
            cls: clsCode, n: sc.length, avg: r2(sc.reduce((a, b) => a + b, 0) / sc.length),
            hi: Math.max(...sc), lo: Math.min(...sc),
            tot: sc.filter((x) => x >= thr.tot).length, kha: sc.filter((x) => x >= thr.kha && x < thr.tot).length,
            dat: sc.filter((x) => x >= thr.dat && x < thr.kha).length, yeu: sc.filter((x) => x < thr.dat).length
          });
        }
        classSheets.push(buildClassSheetWithChart(clsCode, exam?.title || 'KiemTra', recs, maxScale, false));
      });

      const school = NP?.normalizeSchoolName?.(NP?.state?.session?.user?.school_name) || NP?.CONFIG?.SCHOOL_NAME || 'TRƯỜNG THPT CHU VĂN AN A';
      const overview = buildOverviewSheet({ school, title: exam?.title || 'Kiểm tra trực tuyến', subject: exam?.subject || 'Vật lí' }, allScores, byClassStats, maxScale);

      NP?.toast?.('Đang tạo Báo cáo Excel Chuyên nghiệp...', 'info');
      await buildAndDownloadXlsx([overview, ...classSheets], `BaoCao_KT_${exam?.title || 'TrucTuyen'}`);
      NP?.toast?.('Đã xuất Báo cáo Excel Chuyên nghiệp thành công!', 'success');
    } catch (err) {
      console.error('[v35-excel-analytics]', err);
      NP?.toast?.('Lỗi xuất Excel: ' + (err?.message || err), 'error');
    }
  }

  window.NP_V35_EXCEL = {
    __loaded: true,
    version: '5.1.2',
    exportOmrAnalyticsExcel,
    exportOnlineAnalyticsExcel
  };
})();
