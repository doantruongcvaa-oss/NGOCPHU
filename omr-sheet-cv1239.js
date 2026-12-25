// =====================================================================
// THẦY PHÚ VẬT LÝ — ĐỢT 5.1: omr-sheet-cv1239.js
// Bộ sinh Phiếu Trả Lời Trắc Nghiệm chuẩn 100% mẫu "QM 2025 - CV 1239"
// (Khổ A4 595 x 842 pt, mã đề 4 số, SBD 8 số, 4 mốc góc + 27 mốc định vị)
// Dùng chung tọa độ chuẩn xác tuyệt đối cho cả In PDF & Chấm Camera OMR (Đợt 6)
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  // BẢN ĐỒ TỌA ĐỘ CHUẨN 100% MẪU QM 2025 - CV 1239 (Đơn vị: pt, khổ A4 595 x 842)
  const LAYOUT = {
    W: 595,
    H: 842,
    BORDER: { x: 19.2, y: 28.0, w: 555.8, h: 786.0 },
    // 4 mốc định vị góc lớn (Bullseye) để Camera OMR duỗi phối cảnh Homography
    CORNERS: {
      tl: { x: 33.9, y: 49.8, r: 6.8 },
      tr: { x: 560.3, y: 49.8, r: 6.8 },
      bl: { x: 33.9, y: 792.1, r: 6.8 },
      br: { x: 560.3, y: 792.1, r: 6.8 }
    },
    // 27 mốc ô vuông đen nội bộ (7.6 x 7.6 pt) giống tuyệt đối mẫu CV 1239
    FIDUCIALS: [
      [391.3, 93.7], [501.4, 93.7], [391.3, 264.5], [501.4, 264.5],
      [30.1, 278.2], [161.7, 278.2], [293.4, 278.2], [556.5, 278.2],
      [30.1, 453.6], [161.7, 453.6], [293.4, 453.6], [424.9, 453.6], [556.5, 453.6],
      [30.1, 564.2], [117.8, 564.2], [161.7, 564.2], [205.5, 564.2], [293.4, 564.2],
      [381.1, 564.2], [424.9, 564.2], [468.8, 564.2], [556.5, 564.2],
      [117.8, 788.3], [205.5, 788.3], [293.4, 788.3], [381.1, 788.3], [468.8, 788.3]
    ],
    // Vùng cắt ảnh tên thí sinh viết tay (hiển thị trong danh sách bài đã chấm OMR)
    NAME_CROP: { x: 145, y: 128, w: 238, h: 66 },
    // 7. Số báo danh: 8 cột x 10 hàng (0..9)
    SBD: {
      colsX: [410.9, 421.3, 431.9, 442.5, 452.9, 463.5, 473.9, 484.5],
      rowsY: [115.9, 130.7, 145.6, 160.5, 175.4, 190.3, 205.1, 220.0, 234.9, 249.8],
      r: 3.85
    },
    // 8. Mã đề thi: 4 cột (VD: 0201) x 10 hàng (0..9)
    EXAM_CODE: {
      colsX: [520.2, 530.8, 541.2, 551.8],
      rowsY: [115.9, 130.7, 145.6, 160.5, 175.4, 190.3, 205.1, 220.0, 234.9, 249.8],
      r: 3.85
    },
    // PHẦN I: 40 câu (4 khối x 10 câu), mỗi câu 4 phương án A, B, C, D
    P1: {
      blocksX: [
        [64.9, 92.4, 119.9, 147.4],
        [196.6, 224.1, 251.5, 278.9],
        [328.2, 355.6, 383.1, 410.5],
        [459.7, 487.2, 514.7, 542.2]
      ],
      rowsY: [317.8, 330.7, 343.5, 356.3, 369.1, 381.9, 394.7, 407.6, 420.4, 433.3],
      r: 4.55
    },
    // PHẦN II: 8 câu x 4 ý (a, b, c, d), mỗi ý 2 ô [Đúng, Sai]
    P2: {
      questionsX: [
        [64.9, 92.4], [119.9, 147.4],
        [196.6, 224.1], [251.5, 278.9],
        [328.2, 355.6], [383.1, 410.5],
        [459.7, 487.2], [514.7, 542.2]
      ],
      rowsY: [509.5, 522.3, 535.1, 548.0],
      r: 4.55
    },
    // PHẦN III: 6 câu trả lời ngắn x 4 cột (hàng 0: '-', hàng 1: ',', hàng 2..11: '0'..'9')
    P3: {
      questionsX: [
        [64.9, 77.8, 90.6, 103.5],
        [152.8, 165.5, 178.3, 191.2],
        [240.5, 253.3, 266.1, 278.9],
        [328.2, 341.1, 353.8, 366.6],
        [415.9, 428.75, 441.6, 454.3],
        [503.7, 516.5, 529.3, 542.2]
      ],
      rowsY: [625.7, 638.6, 651.3, 664.1, 677.0, 689.8, 702.7, 715.5, 728.3, 741.1, 753.9, 766.7],
      rowLabels: ['-', ',', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
      // Cột 0: có '-', 0..9; Cột 1 & 2: có ',', 0..9; Cột 3: chỉ 0..9 (đúng 100% mẫu CV 1239)
      colValidRowIdx: [
        [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
      ],
      r: 4.45
    }
  };

  function escSvg(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Sinh SVG Vector chuẩn A4 cho Mặt 1 (Phiếu Trắc nghiệm CV 1239)
  function buildFrontSvg(meta = {}) {
    const L = LAYOUT;
    const examTitle = meta.examTitle || '';
    const subject = meta.subject || '';
    const examDate = meta.examDate || '......./......./20.....';
    const council = meta.council || '';
    const school = meta.school || '';
    const prefillCode = String(meta.prefillCode || '').replace(/\D/g, '').slice(0, 4);

    const parts = [];
    const add = (s) => parts.push(s);

    // Nền trắng & Khung viền ngoài
    add(`<rect x="0" y="0" width="${L.W}" height="${L.H}" fill="#FFFFFF"/>`);
    add(`<rect x="${L.BORDER.x}" y="${L.BORDER.y}" width="${L.BORDER.w}" height="${L.BORDER.h}" fill="none" stroke="#111" stroke-width="0.9"/>`);

    // 4 Mốc định vị góc lớn (Bullseye vòng đen + chấm tâm đen chuẩn QM 2025)
    Object.values(L.CORNERS).forEach((c) => {
      add(`<circle cx="${c.x}" cy="${c.y}" r="${c.r}" fill="#000"/>`);
      add(`<circle cx="${c.x}" cy="${c.y}" r="${(c.r * 0.56).toFixed(2)}" fill="#FFF"/>`);
      add(`<circle cx="${c.x}" cy="${c.y}" r="${(c.r * 0.28).toFixed(2)}" fill="#000"/>`);
    });

    // 27 Ô vuông đen định vị vùng (7.6 x 7.6 pt)
    L.FIDUCIALS.forEach(([fx, fy]) => {
      add(`<rect x="${fx}" y="${fy}" width="7.6" height="7.6" fill="#000"/>`);
    });

    // Tiêu đề phiếu
    add(`<text x="297.5" y="54" text-anchor="middle" font-family="Times New Roman, serif" font-size="14.5" font-weight="bold" fill="#000">PHIẾU TRẢ LỜI TRẮC NGHIỆM</text>`);
    add(`<text x="58" y="73" font-family="Times New Roman, serif" font-size="9.5" font-weight="bold" fill="#000">Kỳ thi: <tspan font-weight="normal">${escSvg(examTitle || '....................................................................................')}</tspan></text>`);
    add(`<text x="58" y="86" font-family="Times New Roman, serif" font-size="9.5" font-weight="bold" fill="#000">Môn thi: <tspan font-weight="normal">${escSvg(subject || '........................................')}</tspan></text>`);
    add(`<text x="265" y="86" font-family="Times New Roman, serif" font-size="9.5" font-weight="bold" fill="#000">Ngày thi: <tspan font-weight="normal">${escSvg(examDate)}</tspan></text>`);

    // Ô Chữ ký Giám thị 1 & 2 (bên trái)
    add(`<rect x="41.7" y="94.7" width="97.7" height="77.5" fill="none" stroke="#111" stroke-width="0.7"/>`);
    add(`<text x="90.5" y="106" text-anchor="middle" font-family="Times New Roman, serif" font-size="8.2" font-weight="bold" fill="#000">Họ tên, chữ ký</text>`);
    add(`<text x="90.5" y="116" text-anchor="middle" font-family="Times New Roman, serif" font-size="8.2" font-weight="bold" fill="#000">của giám thị 1</text>`);

    add(`<rect x="41.7" y="172.2" width="97.7" height="77.5" fill="none" stroke="#111" stroke-width="0.7"/>`);
    add(`<text x="90.5" y="183.5" text-anchor="middle" font-family="Times New Roman, serif" font-size="8.2" font-weight="bold" fill="#000">Họ tên, chữ ký</text>`);
    add(`<text x="90.5" y="193.5" text-anchor="middle" font-family="Times New Roman, serif" font-size="8.2" font-weight="bold" fill="#000">của giám thị 2</text>`);

    // Khung thông tin thí sinh (giữa)
    add(`<rect x="144.8" y="94.7" width="238.6" height="155.0" fill="none" stroke="#111" stroke-width="0.7"/>`);
    const infoLines = [
      `1. Hội đồng thi: ${council || '......................................................'}`,
      `2. Điểm thi: ${school || '............................................................'}`,
      `3. Phòng thi số: ......................................................`,
      `4. Họ và tên thí sinh: ............................................`,
      `.................................................................................`,
      `5. Ngày sinh: ......./......./20...... (Nam / Nữ)...........`,
      `6. Chữ ký của thí sinh: .........................................`
    ];
    infoLines.forEach((txt, idx) => {
      add(`<text x="150" y="${111 + idx * 20.5}" font-family="Times New Roman, serif" font-size="8.7" fill="#000">${escSvg(txt)}</text>`);
    });
    add(`<text x="42" y="263" font-family="Times New Roman, serif" font-size="8.3" font-style="italic" fill="#000">Chú ý: Thí sinh tô đậm, kín ô tròn bằng bút chì đen. Đọc kỹ hướng dẫn ở mặt sau.</text>`);

    // 7. SỐ BÁO DANH (8 cột)
    add(`<text x="447.7" y="79" text-anchor="middle" font-family="Times New Roman, serif" font-size="9" font-weight="bold" fill="#000">7. Số báo danh</text>`);
    add(`<rect x="404.8" y="84" width="85.8" height="18" fill="none" stroke="#111" stroke-width="0.7"/>`);
    add(`<rect x="404.8" y="106" width="85.8" height="153" fill="none" stroke="#111" stroke-width="0.7"/>`);
    L.SBD.colsX.forEach((cx, ci) => {
      if (ci > 0) {
        const lx = ((L.SBD.colsX[ci - 1] + cx) / 2).toFixed(1);
        add(`<line x1="${lx}" y1="84" x2="${lx}" y2="102" stroke="#111" stroke-width="0.5"/>`);
      }
      L.SBD.rowsY.forEach((cy, digit) => {
        if (ci === 0) {
          add(`<text x="399.5" y="${(cy + 2.8).toFixed(1)}" text-anchor="end" font-family="Arial, sans-serif" font-size="7.2" fill="#000">${digit}</text>`);
        }
        add(`<circle cx="${cx}" cy="${cy}" r="${L.SBD.r}" fill="#FFF" stroke="#111" stroke-width="0.65"/>`);
        add(`<text x="${cx}" y="${(cy + 2.3).toFixed(1)}" text-anchor="middle" font-family="Arial, sans-serif" font-size="6.2" fill="#555">${digit}</text>`);
      });
    });

    // 8. MÃ ĐỀ THI (4 cột — hỗ trợ in sẵn mã đề 0201 nếu chọn)
    add(`<text x="536.0" y="79" text-anchor="middle" font-family="Times New Roman, serif" font-size="9" font-weight="bold" fill="#000">8. Mã đề thi</text>`);
    add(`<rect x="514.2" y="84" width="43.6" height="18" fill="none" stroke="#111" stroke-width="0.7"/>`);
    add(`<rect x="514.2" y="106" width="43.6" height="153" fill="none" stroke="#111" stroke-width="0.7"/>`);
    L.EXAM_CODE.colsX.forEach((cx, ci) => {
      if (ci > 0) {
        const lx = ((L.EXAM_CODE.colsX[ci - 1] + cx) / 2).toFixed(1);
        add(`<line x1="${lx}" y1="84" x2="${lx}" y2="102" stroke="#111" stroke-width="0.5"/>`);
      }
      const preDigit = prefillCode.length === 4 ? Number(prefillCode[ci]) : -1;
      if (preDigit >= 0) {
        add(`<text x="${cx}" y="96.5" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#000">${preDigit}</text>`);
      }
      L.EXAM_CODE.rowsY.forEach((cy, digit) => {
        if (ci === 0) {
          add(`<text x="509.5" y="${(cy + 2.8).toFixed(1)}" text-anchor="end" font-family="Arial, sans-serif" font-size="7.2" fill="#000">${digit}</text>`);
        }
        const filled = preDigit === digit;
        add(`<circle cx="${cx}" cy="${cy}" r="${L.EXAM_CODE.r}" fill="${filled ? '#000' : '#FFF'}" stroke="#111" stroke-width="0.65"/>`);
        if (!filled) add(`<text x="${cx}" y="${(cy + 2.3).toFixed(1)}" text-anchor="middle" font-family="Arial, sans-serif" font-size="6.2" fill="#555">${digit}</text>`);
      });
    });

    // =================================================================
    // PHẦN I: 40 CÂU TRẮC NGHIỆM NHIỀU LỰA CHỌN (4 CỘT x 10 CÂU)
    // =================================================================
    add(`<text x="40" y="288" font-family="Times New Roman, serif" font-size="10.2" font-weight="bold" fill="#000">PHẦN I</text>`);
    const p1BoxX = [38.7, 170.4, 301.9, 433.6];
    const p1Letters = ['A', 'B', 'C', 'D'];
    L.P1.blocksX.forEach((cols, bIdx) => {
      add(`<rect x="${p1BoxX[bIdx]}" y="293.6" width="121.1" height="149.4" fill="none" stroke="#111" stroke-width="0.7"/>`);
      cols.forEach((cx, li) => {
        add(`<text x="${cx}" y="305.5" text-anchor="middle" font-family="Arial, sans-serif" font-size="8.2" font-weight="bold" fill="#000">${p1Letters[li]}</text>`);
      });
      L.P1.rowsY.forEach((cy, rIdx) => {
        const qNum = bIdx * 10 + rIdx + 1;
        add(`<text x="${(cols[0] - 11).toFixed(1)}" y="${(cy + 2.9).toFixed(1)}" text-anchor="end" font-family="Arial, sans-serif" font-size="7.8" font-weight="bold" fill="#000">${qNum}</text>`);
        cols.forEach((cx, li) => {
          add(`<circle cx="${cx}" cy="${cy}" r="${L.P1.r}" fill="#FFF" stroke="#111" stroke-width="0.68"/>`);
          add(`<text x="${cx}" y="${(cy + 2.3).toFixed(1)}" text-anchor="middle" font-family="Arial, sans-serif" font-size="6.4" fill="#666">${p1Letters[li]}</text>`);
        });
      });
    });

    // =================================================================
    // PHẦN II: 8 CÂU ĐÚNG / SAI (4 CẶP x 2 CÂU)
    // =================================================================
    add(`<text x="40" y="467" font-family="Times New Roman, serif" font-size="10.2" font-weight="bold" fill="#000">PHẦN II</text>`);
    const p2Sub = ['a)', 'b)', 'c)', 'd)'];
    for (let g = 0; g < 4; g++) {
      const gx = p1BoxX[g];
      add(`<rect x="${gx}" y="471.6" width="121.1" height="84.4" fill="none" stroke="#111" stroke-width="0.7"/>`);
      add(`<line x1="${(gx + 69.6).toFixed(1)}" y1="471.6" x2="${(gx + 69.6).toFixed(1)}" y2="556.0" stroke="#111" stroke-width="0.55"/>`);
      add(`<line x1="${gx}" y1="486" x2="${(gx + 121.1).toFixed(1)}" y2="486" stroke="#111" stroke-width="0.55"/>`);
      add(`<line x1="${gx}" y1="499.5" x2="${(gx + 121.1).toFixed(1)}" y2="499.5" stroke="#111" stroke-width="0.55"/>`);

      [0, 1].forEach((slot) => {
        const qIdx = g * 2 + slot;
        const [xT, xF] = L.P2.questionsX[qIdx];
        const mid = ((xT + xF) / 2).toFixed(1);
        add(`<text x="${mid}" y="481.8" text-anchor="middle" font-family="Times New Roman, serif" font-size="8.2" font-weight="bold" fill="#000">Câu ${qIdx + 1}</text>`);
        add(`<text x="${xT}" y="495.2" text-anchor="middle" font-family="Arial, sans-serif" font-size="7" font-weight="bold" fill="#000">Đúng</text>`);
        add(`<text x="${xF}" y="495.2" text-anchor="middle" font-family="Arial, sans-serif" font-size="7" font-weight="bold" fill="#000">Sai</text>`);

        L.P2.rowsY.forEach((cy, rIdx) => {
          if (slot === 0) {
            add(`<text x="${(xT - 11.5).toFixed(1)}" y="${(cy + 2.8).toFixed(1)}" text-anchor="end" font-family="Arial, sans-serif" font-size="7.6" font-weight="bold" fill="#000">${p2Sub[rIdx]}</text>`);
          }
          add(`<circle cx="${xT}" cy="${cy}" r="${L.P2.r}" fill="#FFF" stroke="#111" stroke-width="0.68"/>`);
          add(`<circle cx="${xF}" cy="${cy}" r="${L.P2.r}" fill="#FFF" stroke="#111" stroke-width="0.68"/>`);
        });
      });
    }

    // =================================================================
    // PHẦN III: 6 CÂU TRẢ LỜI NGẮN (MỖI CÂU 4 CỘT: '-', ',', 0..9)
    // =================================================================
    add(`<text x="40" y="582" font-family="Times New Roman, serif" font-size="10.2" font-weight="bold" fill="#000">PHẦN III</text>`);
    const p3BoxX = [38.7, 124.6, 210.7, 296.6, 384.3, 472.1];
    L.P3.questionsX.forEach((cols, qIdx) => {
      const bx = p3BoxX[qIdx];
      const bw = 85.9;
      add(`<rect x="${bx}" y="589.9" width="${bw}" height="185.6" fill="none" stroke="#111" stroke-width="0.7"/>`);
      add(`<text x="${(bx + bw / 2).toFixed(1)}" y="599.5" text-anchor="middle" font-family="Times New Roman, serif" font-size="8.4" font-weight="bold" fill="#000">Câu ${qIdx + 1}</text>`);
      // 4 ô vuông viết chữ số đáp án trên đầu mỗi câu
      cols.forEach((cx) => {
        add(`<rect x="${(cx - 5.6).toFixed(1)}" y="603.5" width="11.2" height="13.5" fill="none" stroke="#111" stroke-width="0.55"/>`);
      });
      // Nhãn hàng bên trái (chỉ vẽ ở cột ngoài mỗi câu)
      L.P3.rowsY.forEach((cy, rIdx) => {
        const lb = L.P3.rowLabels[rIdx];
        add(`<text x="${(cols[0] - 10).toFixed(1)}" y="${(cy + 2.7).toFixed(1)}" text-anchor="end" font-family="Arial, sans-serif" font-size="7.4" font-weight="bold" fill="#000">${lb}</text>`);
      });
      // Các ô tròn theo đúng vị trí hợp lệ của mẫu CV 1239
      cols.forEach((cx, ci) => {
        L.P3.colValidRowIdx[ci].forEach((rIdx) => {
          const cy = L.P3.rowsY[rIdx];
          const lb = L.P3.rowLabels[rIdx];
          add(`<circle cx="${cx}" cy="${cy}" r="${L.P3.r}" fill="#FFF" stroke="#111" stroke-width="0.65"/>`);
          add(`<text x="${cx}" y="${(cy + 2.3).toFixed(1)}" text-anchor="middle" font-family="Arial, sans-serif" font-size="6.1" fill="#666">${lb}</text>`);
        });
      });
    });

    // Chân trang nhận diện chuẩn QM 2025 - CV 1239 & thương hiệu THẦY PHÚ VẬT LÝ
    add(`<text x="42" y="806" font-family="Arial, sans-serif" font-size="7.8" font-weight="bold" fill="#000">QM 2025 - CV 1239 (Mã đề 4 số)</text>`);
    add(`<text x="553" y="806" text-anchor="end" font-family="Arial, sans-serif" font-size="7.5" fill="#444">THẦY PHÚ VẬT LÝ • Chuẩn OMR</text>`);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.W} ${L.H}" width="100%" style="display:block; background:#fff;">${parts.join('')}</svg>`;
  }

  // Sinh SVG Vector chuẩn A4 cho Mặt 2 (PHẦN IV. Tự luận — Tùy chọn in 2 mặt)
  function buildEssayBackSvg(meta = {}) {
    const L = LAYOUT;
    const lines = [];
    for (let y = 96; y <= 786; y += 22.5) {
      lines.push(`<line x1="36" y1="${y}" x2="559" y2="${y}" stroke="#94A3B8" stroke-width="0.6" stroke-dasharray="2,2"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.W} ${L.H}" width="100%" style="display:block; background:#fff;">
      <rect x="0" y="0" width="${L.W}" height="${L.H}" fill="#FFFFFF"/>
      <rect x="${L.BORDER.x}" y="${L.BORDER.y}" width="${L.BORDER.w}" height="${L.BORDER.h}" fill="none" stroke="#111" stroke-width="0.9"/>
      <text x="38" y="54" font-family="Times New Roman, serif" font-size="12" font-weight="bold" fill="#000">PHẦN IV. Tự luận</text>
      <text x="557" y="54" text-anchor="end" font-family="Times New Roman, serif" font-size="9" font-style="italic" fill="#333">${escSvg(meta.examTitle || 'Thí sinh trình bày lời giải chi tiết vào khung dưới đây')}</text>
      <line x1="36" y1="64" x2="559" y2="64" stroke="#111" stroke-width="0.8"/>
      ${lines.join('')}
      <text x="297.5" y="806" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" fill="#555">Mặt sau Phiếu trả lời QM 2025 - CV 1239 • THẦY PHÚ VẬT LÝ</text>
    </svg>`;
  }

  // In / Xuất PDF trực tiếp (hỗ trợ 1 mặt hoặc 2 mặt, hoặc in nhiều tờ kèm sẵn từng mã đề 0201..0204)
  function printSheetPdf(meta = {}) {
    const printRoot = document.getElementById('print-root');
    if (!printRoot) return NP.toast('Không tìm thấy vùng in PDF.', 'error');

    const includeBack = meta.includeBack !== false;
    const codes = (Array.isArray(meta.codes) && meta.codes.length) ? meta.codes : [''];
    const pagesHtml = codes.map((code) => {
      const m = Object.assign({}, meta, { prefillCode: code });
      const front = `<div class="pdf-student-page" style="padding:0; margin:0;">${buildFrontSvg(m)}</div>`;
      const back = includeBack ? `<div class="pdf-student-page" style="padding:0; margin:0;">${buildEssayBackSvg(m)}</div>` : '';
      return front + back;
    }).join('');

    const styleId = 'np-cv1239-print-style';
    let stEl = document.getElementById(styleId);
    if (!stEl) {
      stEl = document.createElement('style');
      stEl.id = styleId;
      document.head.appendChild(stEl);
    }
    stEl.textContent = `@media print { @page { size: A4 portrait; margin: 0mm; } }`;

    printRoot.innerHTML = pagesHtml;
    setTimeout(() => { window.print(); }, 200);
    window.addEventListener('afterprint', () => {
      printRoot.innerHTML = '';
      if (stEl) stEl.textContent = '';
    }, { once: true });
  }

  NP.CV1239 = {
    LAYOUT,
    buildFrontSvg,
    buildEssayBackSvg,
    printSheetPdf
  };
})();
