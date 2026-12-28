// =====================================================================
// NGỌC PHÚ PHYSICS — v4.0: omr-sheet-cv1239.js (BƯỚC 3.1)
// Bộ sinh Phiếu Trả Lời Trắc Nghiệm chuẩn 100% mẫu "QM 2025 - CV 1239"
// (Khổ A4 595 x 842 pt, 4 mốc Bullseye góc + 27 mốc vuông, SBD 8 số, Mã đề 4 số)
// Nâng cấp v4.0:
// - Tinh chỉnh khung cắt tên NAME_CROP bám sát dòng Phòng thi & Họ tên thí sinh
// - Cấu hình linh hoạt hướng dẫn tô SBD: SBD 8 số riêng / 8 số cuối vnEdu / Tự động
// - Đóng gói PDF 1.4 nhị phân A4 chuẩn 100% (không co trang, không dính web)
// - Tích hợp chia sẻ 1 chạm lên Zalo/Drive (Web Share API Level 2 + tải dự phòng)
// - Sửa dọn iframe in an toàn bằng sự kiện afterprint (không cắt ngang bản in chậm)
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  // BẢN ĐỒ TỌA ĐỘ CHUẨN 100% MẪU QM 2025 - CV 1239 (Đơn vị: pt, khổ A4 595 x 842)
  const LAYOUT = {
    W: 595,
    H: 842,
    BORDER: { x: 19.2, y: 28.0, w: 555.8, h: 786.0 },
    // 4 mốc định vị góc lớn (Bullseye đồng tâm) để Camera OMR duỗi phối cảnh Homography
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
    // Vùng cắt ảnh tên thí sinh viết tay bám sát dòng 3 (Phòng thi/Lớp) & dòng 4 (Họ và tên)
    NAME_CROP: { x: 146, y: 140, w: 236, h: 58 },
    // 7. Số báo danh: 8 cột (SBD 8 số hoặc 8 số cuối mã vnEdu) x 10 hàng (0..9)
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

  function sanitizeName(s) {
    return String(s || 'Phieu_CV1239')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, (m) => (m === 'đ' ? 'd' : 'D'))
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || 'Phieu_CV1239';
  }

  function getSbdHintLine(idMode) {
    if (idMode === 'sbd') {
      return 'Chú ý: Ghi và tô đủ Số báo danh (8 chữ số) theo phòng kiểm tra; tô đậm, kín ô tròn bằng bút chì đen.';
    }
    if (idMode === 'vnedu') {
      return 'Chú ý: Ghi và tô đủ 8 số cuối mã HS vnEdu vào mục Số báo danh; tô đậm, kín ô tròn bằng bút chì đen.';
    }
    return 'Chú ý: Ghi và tô đủ 8 chữ số SBD (hoặc 8 số cuối mã vnEdu) vào mục Số báo danh; tô đậm, kín ô tròn bằng bút chì đen.';
  }

  // ===================================================================
  // 1. SINH SVG VECTOR CHUẨN A4 (MẶT 1 & MẶT 2)
  // ===================================================================
  function buildFrontSvg(meta = {}) {
    const L = LAYOUT;
    const examTitle = meta.examTitle || '';
    const subject = meta.subject || '';
    const examDate = meta.examDate || '......./......./20.....';
    const council = meta.council || '';
    const school = meta.school || '';
    const idMode = meta.idMode || 'auto';
    const prefillCode = String(meta.prefillCode || '').replace(/\D/g, '').slice(0, 4);

    const parts = [];
    const add = (s) => parts.push(s);

    // Nền trắng & Khung viền ngoài
    add(`<rect x="0" y="0" width="${L.W}" height="${L.H}" fill="#FFFFFF"/>`);
    add(`<rect x="${L.BORDER.x}" y="${L.BORDER.y}" width="${L.BORDER.w}" height="${L.BORDER.h}" fill="none" stroke="#111" stroke-width="0.9"/>`);

    // 4 Mốc định vị góc lớn (Bullseye vòng đen + vòng trắng + chấm tâm đen chuẩn QM 2025)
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
      `3. Phòng thi / Lớp: .................................................`,
      `4. Họ và tên thí sinh: ............................................`,
      `.................................................................................`,
      `5. Ngày sinh: ......./......./20...... (Nam / Nữ)...........`,
      `6. Chữ ký của thí sinh: .........................................`
    ];
    infoLines.forEach((txt, idx) => {
      add(`<text x="150" y="${111 + idx * 20.5}" font-family="Times New Roman, serif" font-size="8.7" fill="#000">${escSvg(txt)}</text>`);
    });
    add(`<text x="42" y="263" font-family="Times New Roman, serif" font-size="7.9" font-style="italic" fill="#000">${escSvg(getSbdHintLine(idMode))}</text>`);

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

    // PHẦN I: 40 CÂU TRẮC NGHIỆM NHIỀU LỰA CHỌN (4 CỘT x 10 CÂU)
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

    // PHẦN II: 8 CÂU ĐÚNG / SAI (4 CẶP x 2 CÂU)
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

    // PHẦN III: 6 CÂU TRẢ LỜI NGẮN (MỖI CÂU 4 CỘT: '-', ',', 0..9)
    add(`<text x="40" y="582" font-family="Times New Roman, serif" font-size="10.2" font-weight="bold" fill="#000">PHẦN III</text>`);
    const p3BoxX = [38.7, 124.6, 210.7, 296.6, 384.3, 472.1];
    L.P3.questionsX.forEach((cols, qIdx) => {
      const bx = p3BoxX[qIdx];
      const bw = 85.9;
      add(`<rect x="${bx}" y="589.9" width="${bw}" height="185.6" fill="none" stroke="#111" stroke-width="0.7"/>`);
      add(`<text x="${(bx + bw / 2).toFixed(1)}" y="599.5" text-anchor="middle" font-family="Times New Roman, serif" font-size="8.4" font-weight="bold" fill="#000">Câu ${qIdx + 1}</text>`);
      cols.forEach((cx) => {
        add(`<rect x="${(cx - 5.6).toFixed(1)}" y="603.5" width="11.2" height="13.5" fill="none" stroke="#111" stroke-width="0.55"/>`);
      });
      L.P3.rowsY.forEach((cy, rIdx) => {
        const lb = L.P3.rowLabels[rIdx];
        add(`<text x="${(cols[0] - 10).toFixed(1)}" y="${(cy + 2.7).toFixed(1)}" text-anchor="end" font-family="Arial, sans-serif" font-size="7.4" font-weight="bold" fill="#000">${lb}</text>`);
      });
      cols.forEach((cx, ci) => {
        L.P3.colValidRowIdx[ci].forEach((rIdx) => {
          const cy = L.P3.rowsY[rIdx];
          const lb = L.P3.rowLabels[rIdx];
          add(`<circle cx="${cx}" cy="${cy}" r="${L.P3.r}" fill="#FFF" stroke="#111" stroke-width="0.65"/>`);
          add(`<text x="${cx}" y="${(cy + 2.3).toFixed(1)}" text-anchor="middle" font-family="Arial, sans-serif" font-size="6.1" fill="#666">${lb}</text>`);
        });
      });
    });

    // Chân trang chuẩn QM 2025 - CV 1239
    add(`<text x="42" y="806" font-family="Arial, sans-serif" font-size="7.8" font-weight="bold" fill="#000">QM 2025 - CV 1239 (SBD 8 số • Mã đề 4 số)</text>`);
    add(`<text x="553" y="806" text-anchor="end" font-family="Arial, sans-serif" font-size="7.5" fill="#444">NGỌC PHÚ PHYSICS • Chuẩn OMR</text>`);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.W} ${L.H}" width="${L.W}" height="${L.H}" style="display:block; width:100%; height:auto; background:#fff;">${parts.join('')}</svg>`;
  }

  function buildEssayBackSvg(meta = {}) {
    const L = LAYOUT;
    const lines = [];
    for (let y = 96; y <= 786; y += 22.5) {
      lines.push(`<line x1="36" y1="${y}" x2="559" y2="${y}" stroke="#94A3B8" stroke-width="0.6" stroke-dasharray="2,2"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.W} ${L.H}" width="${L.W}" height="${L.H}" style="display:block; width:100%; height:auto; background:#fff;">
      <rect x="0" y="0" width="${L.W}" height="${L.H}" fill="#FFFFFF"/>
      <rect x="${L.BORDER.x}" y="${L.BORDER.y}" width="${L.BORDER.w}" height="${L.BORDER.h}" fill="none" stroke="#111" stroke-width="0.9"/>
      <text x="38" y="54" font-family="Times New Roman, serif" font-size="12" font-weight="bold" fill="#000">PHẦN IV. Tự luận</text>
      <text x="557" y="54" text-anchor="end" font-family="Times New Roman, serif" font-size="9" font-style="italic" fill="#333">${escSvg(meta.examTitle || 'Thí sinh trình bày lời giải chi tiết vào khung dưới đây')}</text>
      <line x1="36" y1="64" x2="559" y2="64" stroke="#111" stroke-width="0.8"/>
      ${lines.join('')}
      <text x="297.5" y="806" text-anchor="middle" font-family="Arial, sans-serif" font-size="7.5" fill="#555">Mặt sau Phiếu trả lời QM 2025 - CV 1239 • NGỌC PHÚ PHYSICS</text>
    </svg>`;
  }

  // ===================================================================
  // 2. BỘ ĐÓNG GÓI FILE PDF 1.4 NHỊ PHÂN CHUẨN A4 (595 x 842 pt)
  // ===================================================================
  function asciiBytes(str) {
    const arr = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) arr[i] = str.charCodeAt(i) & 0xff;
    return arr;
  }

  function dataUrlToUint8Array(dataUrl) {
    const base64 = String(dataUrl || '').split(',')[1] || '';
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function readJpegDimensions(bytes) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) { i++; continue; }
      const marker = bytes[i + 1];
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        const h = (bytes[i + 5] << 8) | bytes[i + 6];
        const w = (bytes[i + 7] << 8) | bytes[i + 8];
        return { width: w, height: h };
      }
      const len = (bytes[i + 2] << 8) | bytes[i + 3];
      if (len < 2) break;
      i += 2 + len;
    }
    return { width: 1190, height: 1684 };
  }

  // Đóng gói danh sách ảnh JPEG thành 1 file PDF A4 duy nhất (giữ đúng tỷ lệ, 0% cắt trang)
  function buildImagesPdfBlob(pagesInput) {
    const pages = pagesInput.map((p) => {
      if (typeof p === 'string') {
        const bytes = dataUrlToUint8Array(p);
        const dim = readJpegDimensions(bytes);
        return { bytes, width: dim.width, height: dim.height };
      }
      return p;
    });

    const chunks = [];
    let offset = 0;
    const pushBytes = (u8) => { chunks.push(u8); offset += u8.length; };
    const pushStr = (s) => pushBytes(asciiBytes(s));

    pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    const totalObjs = 2 + pages.length * 3;
    const objOffsets = new Array(totalObjs + 1).fill(0);

    objOffsets[1] = offset;
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
    objOffsets[2] = offset;
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>\nendobj\n`);

    pages.forEach((pg, i) => {
      const pageId = 3 + i * 3;
      const imgId = 4 + i * 3;
      const cntId = 5 + i * 3;

      // Tự căn giữa vừa khít trang A4 (595 x 842 pt) giữ đúng tỷ lệ gốc
      const scale = Math.min(595 / Math.max(1, pg.width), 842 / Math.max(1, pg.height));
      const drawW = (pg.width * scale).toFixed(2);
      const drawH = (pg.height * scale).toFixed(2);
      const tx = ((595 - pg.width * scale) / 2).toFixed(2);
      const ty = ((842 - pg.height * scale) / 2).toFixed(2);
      const streamCmd = `q\n${drawW} 0 0 ${drawH} ${tx} ${ty} cm\n/Im0 Do\nQ\n`;

      objOffsets[pageId] = offset;
      pushStr(
        `${pageId} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ` +
        `/Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${cntId} 0 R >>\n` +
        `endobj\n`
      );

      objOffsets[imgId] = offset;
      pushStr(
        `${imgId} 0 obj\n` +
        `<< /Type /XObject /Subtype /Image /Width ${pg.width} /Height ${pg.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.bytes.length} >>\n` +
        `stream\n`
      );
      pushBytes(pg.bytes);
      pushStr('\nendstream\nendobj\n');

      objOffsets[cntId] = offset;
      pushStr(
        `${cntId} 0 obj\n<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}endstream\nendobj\n`
      );
    });

    const xrefOffset = offset;
    pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
    for (let id = 1; id <= totalObjs; id++) {
      pushStr(`${String(objOffsets[id]).padStart(10, '0')} 00000 n \n`);
    }

    pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
    return new Blob(chunks, { type: 'application/pdf' });
  }

  // Chia sẻ trực tiếp file Blob (PDF / ZIP / JPG) lên Zalo, Drive bằng Web Share API (tự tải xuống nếu máy tính/trình duyệt không hỗ trợ)
  async function shareOrDownloadFile(blob, filename, title = 'Hồ sơ bài làm') {
    const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
    try {
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title });
        return { shared: true };
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return { shared: false, cancelled: true };
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2500);
    return { shared: false, downloaded: true };
  }

  // Chuyển 1 trang SVG A4 sang JPEG sắc nét 216 DPI để đóng gói PDF
  function rasterizeSvgToJpeg(svgStr, dpiScale = 3) {
    return new Promise((resolve, reject) => {
      const W = Math.round(LAYOUT.W * dpiScale);
      const H = Math.round(LAYOUT.H * dpiScale);
      const sizedSvg = svgStr.replace(
        /<svg([^>]*)>/,
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LAYOUT.W} ${LAYOUT.H}" width="${W}" height="${H}">`
      );

      const blob = new Blob([sizedSvg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = W;
          canvas.height = H;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, W, H);
          ctx.drawImage(img, 0, 0, W, H);
          URL.revokeObjectURL(url);

          const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
          canvas.width = 1;
          canvas.height = 1;
          resolve({ bytes: dataUrlToUint8Array(dataUrl), width: W, height: H });
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Không dựng được ảnh trang phiếu CV 1239.'));
      };
      img.src = url;
    });
  }

  function buildSheetSvgList(meta = {}) {
    const includeBack = meta.includeBack !== false;
    const codes = (Array.isArray(meta.codes) && meta.codes.length) ? meta.codes : [''];
    const svgs = [];
    codes.forEach((code) => {
      const m = Object.assign({}, meta, { prefillCode: code });
      svgs.push(buildFrontSvg(m));
      if (includeBack) svgs.push(buildEssayBackSvg(m));
    });
    return svgs;
  }

  // ===================================================================
  // 3. TẢI / CHIA SẺ FILE PDF CHUẨN A4 & IN TRỰC TIẾP VECTOR SVG SẠCH
  // ===================================================================
  async function generateSheetPdfBlob(meta = {}) {
    const svgs = buildSheetSvgList(meta);
    const pages = [];
    for (const s of svgs) {
      pages.push(await rasterizeSvgToJpeg(s, 3));
    }
    const pdfBlob = buildImagesPdfBlob(pages);
    const fname = sanitizeName(meta.filename || (meta.examTitle ? `Phieu_CV1239_${meta.examTitle}` : 'Phieu_tra_loi_CV1239')) + '.pdf';
    return { pdfBlob, fname, pageCount: pages.length };
  }

  async function downloadSheetPdf(meta = {}, doShare = false) {
    try {
      if (NP.toast) NP.toast('Đang xuất file PDF phiếu tô chuẩn A4 (tỷ lệ 100%)...', 'info');
      const { pdfBlob, fname, pageCount } = await generateSheetPdfBlob(meta);
      if (doShare) {
        const res = await shareOrDownloadFile(pdfBlob, fname, 'Phiếu trả lời CV 1239');
        if (res.downloaded && NP.toast) NP.toast(`Đã tải xong ${fname} (${pageCount} trang A4)!`, 'success');
      } else {
        const url = URL.createObjectURL(pdfBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fname;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2500);
        if (NP.toast) NP.toast(`Đã tải xong ${fname} (${pageCount} trang A4 chuẩn 100%)!`, 'success');
      }
      return true;
    } catch (err) {
      if (NP.toast) NP.toast('Lỗi xuất PDF: ' + err.message, 'error');
      return false;
    }
  }

  function printSheetVectorClean(meta = {}) {
    const svgs = buildSheetSvgList(meta);
    const old = document.getElementById('v35-cv1239-print-frame');
    if (old) old.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'v35-cv1239-print-frame';
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    document.body.appendChild(iframe);

    const pagesHtml = svgs.map((s) => `<div class="cv1239-page">${s}</div>`).join('');
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Phiếu trả lời trắc nghiệm QM 2025 - CV 1239</title>
  <style>
    @page { size: A4 portrait; margin: 0mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 210mm; background: #fff; }
    .cv1239-page { width: 210mm; height: 297mm; overflow: hidden; page-break-after: always; break-after: page; }
    .cv1239-page:last-child { page-break-after: auto; break-after: auto; }
    .cv1239-page svg { display: block; width: 210mm !important; height: 297mm !important; }
  </style>
</head>
<body>${pagesHtml}</body>
</html>`);
    doc.close();

    const cleanup = () => { try { iframe.remove(); } catch (e) {} };
    setTimeout(() => {
      try {
        iframe.contentWindow.addEventListener('afterprint', cleanup, { once: true });
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (e) {}
      setTimeout(cleanup, 15000);
    }, 280);
  }

  function printSheetPdf(meta = {}) {
    if (meta.directAction === 'download') return downloadSheetPdf(meta, false);
    if (meta.directAction === 'share') return downloadSheetPdf(meta, true);
    if (meta.directAction === 'print') return printSheetVectorClean(meta);

    if (NP && typeof NP.openModal === 'function') {
      const defaultBack = meta.includeBack !== false;
      const defMode = meta.idMode || 'auto';
      NP.openModal({
        title: 'Xuất / In Phiếu tô trắc nghiệm (Chuẩn CV 1239)',
        icon: 'printer',
        bodyHtml: `
          <div style="font-size:13px; line-height:1.5; color:var(--text-sub,#475569); margin-bottom:10px;">
            Khổ <strong>A4 chuẩn 100% tỷ lệ</strong> (4 mốc Bullseye góc + 27 ô vuông định vị, SBD 8 số, Mã đề 4 số). Hoàn toàn sạch, không dính giao diện màn hình.
          </div>
          <div class="form-group" style="margin-bottom:10px;">
            <label class="form-label">Dòng chú thích hướng dẫn tô Số báo danh trên phiếu</label>
            <select id="v35-cv-id-mode" class="form-control">
              <option value="auto" ${defMode === 'auto' ? 'selected' : ''}>Linh hoạt (SBD 8 số hoặc 8 số cuối vnEdu)</option>
              <option value="sbd" ${defMode === 'sbd' ? 'selected' : ''}>Kiểm tra Giữa kỳ / Cuối kỳ (SBD 8 số riêng)</option>
              <option value="vnedu" ${defMode === 'vnedu' ? 'selected' : ''}>Kiểm tra thường xuyên (8 số cuối mã vnEdu)</option>
            </select>
          </div>
          <label class="switch-row" style="margin-bottom:12px;">
            <span>Kèm Mặt sau — <strong>PHẦN IV. Tự luận</strong> (In 2 mặt)</span>
            <input type="checkbox" id="v35-cv-inc-back" ${defaultBack ? 'checked' : ''} />
          </label>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:8px;">
            <button type="button" id="v35-cv-dl-pdf" class="btn btn-primary" style="height:auto; padding:11px 10px; flex-direction:column; gap:3px; border-radius:12px;">
              <strong>Tải file PDF A4</strong>
              <span style="font-size:11.5px; opacity:0.9; font-weight:400;">In tiệm photo đúng 100%</span>
            </button>
            <button type="button" id="v35-cv-share-pdf" class="btn btn-soft" style="height:auto; padding:11px 10px; flex-direction:column; gap:3px; border-radius:12px;">
              <strong>Chia sẻ Zalo / Drive</strong>
              <span style="font-size:11.5px; opacity:0.85; font-weight:400;">Gửi file PDF 1 chạm</span>
            </button>
            <button type="button" id="v35-cv-print-vec" class="btn btn-outline" style="height:auto; padding:11px 10px; flex-direction:column; gap:3px; border-radius:12px;">
              <strong>In Vector trực tiếp</strong>
              <span style="font-size:11.5px; opacity:0.8; font-weight:400;">Tỷ lệ 100% / Actual Size</span>
            </button>
          </div>
        `,
        footerHtml: `<button type="button" class="btn btn-outline btn-sm" onclick="window.NP.closeModal()">Đóng</button>`
      });

      const getMeta = () => Object.assign({}, meta, {
        includeBack: !!document.getElementById('v35-cv-inc-back')?.checked,
        idMode: document.getElementById('v35-cv-id-mode')?.value || 'auto'
      });

      const dlBtn = document.getElementById('v35-cv-dl-pdf');
      if (dlBtn) dlBtn.onclick = async () => {
        dlBtn.disabled = true; dlBtn.innerHTML = '<strong>Đang tạo PDF...</strong>';
        await downloadSheetPdf(getMeta(), false);
        NP.closeModal();
      };
      const shBtn = document.getElementById('v35-cv-share-pdf');
      if (shBtn) shBtn.onclick = async () => {
        shBtn.disabled = true; shBtn.innerHTML = '<strong>Đang tạo PDF...</strong>';
        await downloadSheetPdf(getMeta(), true);
        NP.closeModal();
      };
      const prBtn = document.getElementById('v35-cv-print-vec');
      if (prBtn) prBtn.onclick = () => {
        const m = getMeta();
        NP.closeModal();
        printSheetVectorClean(m);
      };
    } else {
      downloadSheetPdf(meta, false);
    }
  }

  NP.CV1239 = {
    version: '4.0',
    LAYOUT,
    buildFrontSvg,
    buildEssayBackSvg,
    buildImagesPdfBlob,
    shareOrDownloadFile,
    generateSheetPdfBlob,
    downloadSheetPdf,
    printSheetVectorClean,
    printSheetPdf
  };
})();
