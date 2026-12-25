// =====================================================================
// THẦY PHÚ VẬT LÝ — v35-excel-analytics.js (GIAI ĐOẠN 5.2)
// Báo cáo Excel (.xlsx) Phân tích Giáo dục & Dàn trang Chuyên nghiệp:
// - Đóng gói OOXML .xlsx chuẩn 100% (màu sắc, khung viền, font, freeze panes,
//   tự giãn độ rộng cột không cắt chữ, dàn khổ in A4 ngang)
// - Nhúng trực tiếp Biểu đồ Phổ điểm (Histogram) & So sánh các lớp
// - Đánh giá độ phù hợp đề thi, độ phân hóa (SD, D), phân tích từng câu hỏi
// - Theo dõi tiến bộ học sinh & lớp học (Δ so với kỳ kiểm tra trước)
// - Bảng điểm từng lớp bảo toàn 100% thứ tự STT sổ điểm vnEdu
// - Hỗ trợ đồng thời Chấm phiếu Camera (OMR) & Giám thị Thi trực tuyến
// =====================================================================

(function () {
  if (window.NP_V35_EXCEL && window.NP_V35_EXCEL.__loaded) return;

  const HISTORY_KEY = 'np_v35_grade_history_v1';

  // Bộ nhớ đệm thụ động dữ liệu Giám thị Online để xuất 1 chạm không cần gọi lại mạng
  const ONLINE_CACHE = {
    exam: null,
    rows: []
  };

  function hookMonitorRpc() {
    if (!window.NP || typeof window.NP.rpc !== 'function' || window.NP.rpc.__v35ExcelHooked) return;
    const origRpc = window.NP.rpc;
    const wrapped = async function (fnName) {
      const res = await origRpc.apply(this, arguments);
      try {
        if (fnName === 'rpc_teacher_get_exam_monitor_and_results' && res && res.rows) {
          ONLINE_CACHE.exam = res.exam || null;
          ONLINE_CACHE.rows = res.rows || [];
        }
      } catch (e) {}
      return res;
    };
    wrapped.__v35ExcelHooked = true;
    window.NP.rpc = wrapped;
  }

  // ===================================================================
  // 1. LỊCH SỬ ĐIỂM CỤC BỘ ĐỂ ĐÁNH GIÁ TIẾN BỘ QUA CÁC KỲ KIỂM TRA
  // ===================================================================
  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }

  function saveSnapshotToHistory(snapshot) {
    try {
      const list = loadHistory().filter((x) => x.key !== snapshot.key);
      list.push(snapshot);
      // Giữ tối đa 25 kỳ kiểm tra gần nhất để nhẹ bộ nhớ trình duyệt
      const trimmed = list.slice(-25);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
    } catch (e) {}
  }

  function findPreviousSnapshot(currentKey, subject) {
    const list = loadHistory().filter((x) => x.key !== currentKey);
    if (!list.length) return null;
    const normSub = String(subject || '').trim().toLowerCase();
    for (let i = list.length - 1; i >= 0; i--) {
      if (!normSub || String(list[i].subject || '').trim().toLowerCase() === normSub) {
        return list[i];
      }
    }
    return list[list.length - 1];
  }

  // ===================================================================
  // 2. TIỆN ÍCH THỐNG KÊ KHẢO THÍ & XẾP LOẠI THÔNG TƯ 22
  // ===================================================================
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

  function classifyTT22(score) {
    if (score === null || score === undefined || isNaN(score)) return '';
    const s = Number(score);
    if (s >= 8.0) return 'Tốt';
    if (s >= 6.5) return 'Khá';
    if (s >= 5.0) return 'Đạt';
    return 'Chưa đạt';
  }

  function scoreStyleIdx(score) {
    if (score === null || score === undefined || isNaN(score)) return 6;
    const s = Number(score);
    if (s >= 8.0) return 11;
    if (s >= 6.5) return 12;
    if (s >= 5.0) return 13;
    return 14;
  }

  function rankStyleIdx(rank) {
    if (rank === 'Tốt') return 15;
    if (rank === 'Khá') return 16;
    if (rank === 'Đạt') return 17;
    if (rank === 'Chưa đạt') return 18;
    return 6;
  }

  function computeStats(scores) {
    const arr = scores.filter((n) => typeof n === 'number' && !isNaN(n)).sort((a, b) => a - b);
    const n = arr.length;
    if (!n) {
      return {
        n: 0, mean: 0, median: 0, mode: 0, sd: 0, min: 0, max: 0,
        tot: 0, kha: 0, dat: 0, chuaDat: 0, passRate: 0, goodRate: 0,
        bins: new Array(10).fill(0)
      };
    }
    const mean = arr.reduce((a, b) => a + b, 0) / n;
    const median = n % 2 === 1 ? arr[(n - 1) / 2] : (arr[n / 2 - 1] + arr[n / 2]) / 2;
    const variance = arr.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / n;
    const sd = Math.sqrt(variance);

    // Tính Mốt (làm tròn 0,25)
    const freq = new Map();
    let mode = arr[0], modeCnt = 0;
    arr.forEach((v) => {
      const k = Math.round(v * 4) / 4;
      const c = (freq.get(k) || 0) + 1;
      freq.set(k, c);
      if (c > modeCnt) { modeCnt = c; mode = k; }
    });

    const bins = new Array(10).fill(0);
    let tot = 0, kha = 0, dat = 0, chuaDat = 0;
    arr.forEach((v) => {
      const bi = v >= 10 ? 9 : Math.max(0, Math.min(9, Math.floor(v)));
      bins[bi]++;
      if (v >= 8.0) tot++;
      else if (v >= 6.5) kha++;
      else if (v >= 5.0) dat++;
      else chuaDat++;
    });

    return {
      n,
      mean: r2(mean),
      median: r2(median),
      mode: r2(mode),
      sd: r2(sd),
      min: r2(arr[0]),
      max: r2(arr[n - 1]),
      tot, kha, dat, chuaDat,
      passRate: (tot + kha + dat) / n,
      goodRate: (tot + kha) / n,
      bins
    };
  }

  function generateExamDiagnosis(stats, prevStats, itemRows) {
    if (!stats.n) return ['Chưa đủ dữ liệu bài làm để phân tích chất lượng đề thi.'];
    const notes = [];

    // 1. Đánh giá độ khó & độ phù hợp với năng lực học sinh
    if (stats.mean >= 8.3 && stats.passRate >= 0.95) {
      notes.push(`• Độ khó đề thi: Đề TƯƠNG ĐỐI DỄ (TB = ${stats.mean.toFixed(2)}, tỷ lệ đạt ${(stats.passRate * 100).toFixed(1)}%). Cần tăng thêm câu Vận dụng / Vận dụng cao để phân loại nhóm học sinh khá giỏi tốt hơn.`);
    } else if (stats.mean >= 6.2 && stats.mean < 8.3 && stats.passRate >= 0.72) {
      notes.push(`• Độ khó đề thi: Đề VỪA SỨC & PHÙ HỢP với năng lực học sinh (TB = ${stats.mean.toFixed(2)}, Trung vị = ${stats.median.toFixed(2)}, tỷ lệ đạt ${(stats.passRate * 100).toFixed(1)}%).`);
    } else if (stats.mean >= 5.0) {
      notes.push(`• Độ khó đề thi: Đề HƠI KHÓ so với mặt bằng chung (TB = ${stats.mean.toFixed(2)}, Chưa đạt ${(100 - stats.passRate * 100).toFixed(1)}%). Nên rà soát các câu Vận dụng và tăng cường củng cố kiến thức cơ bản.`);
    } else {
      notes.push(`• Độ khó đề thi: Đề KHÓ / QUÁ SỨC so với năng lực hiện tại (TB = ${stats.mean.toFixed(2)}, dưới TB chiếm ${(100 - stats.passRate * 100).toFixed(1)}%). Cần điều chỉnh ma trận độ khó hoặc tổ chức phụ đạo lại trọng tâm chương.`);
    }

    // 2. Đánh giá độ phân hóa (SD)
    if (stats.sd < 0.95) {
      notes.push(`• Độ phân hóa: THẤP (SD = ${stats.sd.toFixed(2)}). Điểm học sinh co cụm hẹp quanh điểm trung bình, chưa tách rõ nhóm học sinh khá – giỏi và trung bình.`);
    } else if (stats.sd <= 1.85) {
      notes.push(`• Độ phân hóa: TỐT & CHUẨN KHẢO THÍ (SD = ${stats.sd.toFixed(2)}). Đề phân tách hợp lý giữa các nhóm năng lực Nhận biết – Thông hiểu – Vận dụng.`);
    } else {
      notes.push(`• Độ phân hóa: PHÂN CỰC MẠNH (SD = ${stats.sd.toFixed(2)}). Khoảng cách giữa nhóm học tốt và nhóm yếu khá lớn — nên chia nhóm ôn tập phân hóa trên lớp.`);
    }

    // 3. Đánh giá tiến bộ so với kỳ kiểm tra trước
    if (prevStats && prevStats.overallMean > 0) {
      const diff = r2(stats.mean - prevStats.overallMean);
      const sign = diff > 0 ? '+' : '';
      if (diff >= 0.3) {
        notes.push(`• Tiến bộ học tập: TĂNG RÕ RỆT (${sign}${diff.toFixed(2)} điểm so với kỳ "${prevStats.title}" đạt TB ${prevStats.overallMean.toFixed(2)}). Phương pháp ôn tập giai đoạn vừa qua phát huy hiệu quả tốt.`);
      } else if (diff <= -0.3) {
        notes.push(`• Tiến bộ học tập: GIẢM (${diff.toFixed(2)} điểm so với kỳ "${prevStats.title}" đạt TB ${prevStats.overallMean.toFixed(2)}). Cần đối chiếu độ khó hai đề và kiểm tra các nội dung kiến thức mới.`);
      } else {
        notes.push(`• Tiến bộ học tập: ỔN ĐỊNH (${sign}${diff.toFixed(2)} điểm so với kỳ "${prevStats.title}" đạt TB ${prevStats.overallMean.toFixed(2)}).`);
      }
    } else {
      notes.push(`• Tiến bộ học tập: Đã lưu mốc điểm kỳ này làm chuẩn đối chiếu. Từ lần xuất báo cáo tiếp theo cùng môn, hệ thống sẽ tự tính Δ tiến bộ của từng lớp và từng học sinh.`);
    }

    // 4. Chỉ rõ các câu học sinh sai nhiều nhất
    if (itemRows && itemRows.length) {
      const hard = itemRows.filter((q) => q.total >= 3 && q.correctRate < 0.45).sort((a, b) => a.correctRate - b.correctRate).slice(0, 5);
      if (hard.length) {
        const listStr = hard.map((q) => `${q.label} (${(q.correctRate * 100).toFixed(0)}% đúng)`).join(', ');
        notes.push(`• Trọng tâm cần chữa trên lớp: Các câu tỷ lệ đúng thấp nhất gồm ${listStr}.`);
      }
    }
    return notes;
  }

  // ===================================================================
  // 3. VẼ 2 BIỂU ĐỒ PNG SẮC NÉT (RETINA 2X) NHÚNG TRỰC TIẾP VÀO EXCEL
  // ===================================================================
  function canvasToPngBytes(canvas) {
    const b64 = canvas.toDataURL('image/png').split(',')[1] || '';
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function renderHistogramChartPng(stats, title) {
    const W = 860, H = 420;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');

    // Nền trắng + khung mảnh
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);

    // Tiêu đề
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BIỂU ĐỒ PHỔ ĐIỂM (HISTOGRAM)', W / 2, 34);
    ctx.fillStyle = '#475569';
    ctx.font = '14px Arial, sans-serif';
    ctx.fillText(`${title}  •  N = ${stats.n}  |  TB = ${stats.mean.toFixed(2)}  |  SD = ${stats.sd.toFixed(2)}`, W / 2, 56);

    const padL = 62, padR = 28, padT = 82, padB = 72;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxVal = Math.max(1, ...stats.bins);
    const stepY = Math.ceil(maxVal / 5);
    const axisMax = Math.max(5, stepY * 5);

    // Lưới ngang & trục Y
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.font = '13px Arial, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 5; i++) {
      const v = stepY * i;
      const y = padT + plotH - (v / axisMax) * plotH;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
      ctx.fillText(String(v), padL - 10, y + 5);
    }

    // Trục X & Y đậm
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + plotH); ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    // Vẽ 10 cột phổ điểm theo bảng màu Thông tư 22
    const labels = ['0–1', '1–2', '2–3', '3–4', '4–5', '5–6', '6–7', '7–8', '8–9', '9–10'];
    const colW = plotW / 10;
    const barW = colW * 0.64;

    stats.bins.forEach((cnt, idx) => {
      const h = (cnt / axisMax) * plotH;
      const x = padL + idx * colW + (colW - barW) / 2;
      const y = padT + plotH - h;

      // Màu theo ngưỡng điểm: <5 đỏ, 5-6 cam, 6-8 xanh teal, >=8 xanh lá
      ctx.fillStyle = idx < 5 ? '#EF4444' : idx === 5 ? '#F59E0B' : idx < 8 ? '#07A4B5' : '#16A34A';
      ctx.fillRect(x, y, barW, h);

      // Số lượng trên đỉnh cột
      if (cnt > 0) {
        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 13px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(cnt), x + barW / 2, y - 6);
      }

      // Nhãn khoảng điểm trục X
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 13px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(labels[idx], x + barW / 2, padT + plotH + 22);
    });

    // Chú thích màu chân biểu đồ
    const legends = [
      { c: '#EF4444', t: 'Chưa đạt (<5)' },
      { c: '#F59E0B', t: 'Đạt (5–6,4)' },
      { c: '#07A4B5', t: 'Khá (6,5–7,9)' },
      { c: '#16A34A', t: 'Tốt (≥8,0)' }
    ];
    let lx = padL + 40;
    const ly = H - 20;
    ctx.font = '13px Arial, sans-serif';
    ctx.textAlign = 'left';
    legends.forEach((lg) => {
      ctx.fillStyle = lg.c;
      ctx.fillRect(lx, ly - 11, 14, 14);
      ctx.fillStyle = '#334155';
      ctx.fillText(lg.t, lx + 20, ly);
      lx += 185;
    });

    return canvasToPngBytes(c);
  }

  function renderClassCompareChartPng(classSummaries, overallMean) {
    const W = 860, H = 360;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 19px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SO SÁNH ĐIỂM TRUNG BÌNH & TỶ LỆ ĐẠT GIỮA CÁC LỚP', W / 2, 34);

    const list = classSummaries.slice(0, 12);
    if (!list.length) return canvasToPngBytes(c);

    const padL = 62, padR = 32, padT = 68, padB = 56;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    // Lưới ngang 0..10
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.font = '13px Arial, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'right';
    for (let v = 0; v <= 10; v += 2) {
      const y = padT + plotH - (v / 10) * plotH;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
      ctx.fillText(String(v), padL - 10, y + 5);
    }

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + plotH); ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    const colW = plotW / list.length;
    const barW = Math.min(72, colW * 0.52);

    list.forEach((cs, idx) => {
      const h = (Math.min(10, cs.stats.mean) / 10) * plotH;
      const x = padL + idx * colW + (colW - barW) / 2;
      const y = padT + plotH - h;

      ctx.fillStyle = cs.stats.mean >= overallMean ? '#07A4B5' : '#6366F1';
      ctx.fillRect(x, y, barW, h);

      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 14px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cs.stats.mean.toFixed(2), x + barW / 2, y - 7);

      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 14px Arial, sans-serif';
      ctx.fillText(cs.classCode, x + barW / 2, padT + plotH + 20);

      ctx.fillStyle = '#64748B';
      ctx.font = '12px Arial, sans-serif';
      ctx.fillText(`Đạt ${(cs.stats.passRate * 100).toFixed(0)}%`, x + barW / 2, padT + plotH + 38);
    });

    // Đường kẻ nét đứt Điểm TB toàn khối
    if (overallMean > 0) {
      const yAvg = padT + plotH - (Math.min(10, overallMean) / 10) * plotH;
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(padL, yAvg); ctx.lineTo(padL + plotW, yAvg); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#DC2626';
      ctx.font = 'bold 12px Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`TB chung: ${overallMean.toFixed(2)}`, padL + plotW - 4, yAvg - 6);
    }

    return canvasToPngBytes(c);
  }

  // ===================================================================
  // 4. ĐỘNG CƠ SINH FILE EXCEL (.XLSX) CHUẨN OOXML CÓ STYLE + BIỂU ĐỒ
  // ===================================================================
  function escXml(v) {
    return String(v == null ? '' : v)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colLetters(idx0) {
    let n = idx0 + 1, s = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function safeSheetName(name, usedSet) {
    let base = String(name || 'Sheet').replace(/[:\\/?*\[\]]/g, '_').trim().slice(0, 31) || 'Sheet';
    let cand = base, k = 2;
    while (usedSet.has(cand.toLowerCase())) {
      const suf = `_${k++}`;
      cand = base.slice(0, 31 - suf.length) + suf;
    }
    usedSet.add(cand.toLowerCase());
    return cand;
  }

  function buildStylesXml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="4">
    <numFmt numFmtId="164" formatCode="0.00"/>
    <numFmt numFmtId="165" formatCode="0.0%"/>
    <numFmt numFmtId="166" formatCode="+0.00;-0.00;0.00"/>
    <numFmt numFmtId="167" formatCode="#,##0"/>
  </numFmts>
  <fonts count="8">
    <font><sz val="10.5"/><color rgb="FF111827"/><name val="Arial"/></font>
    <font><b/><sz val="10.5"/><color rgb="FF111827"/><name val="Arial"/></font>
    <font><i/><sz val="10"/><color rgb="FF475569"/><name val="Arial"/></font>
    <font><b/><sz val="10.5"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
    <font><b/><sz val="14"/><color rgb="FF0F172A"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FF056875"/><name val="Arial"/></font>
    <font><b/><sz val="10.5"/><color rgb="FF15803D"/><name val="Arial"/></font>
    <font><b/><sz val="10.5"/><color rgb="FFB91C1C"/><name val="Arial"/></font>
  </fonts>
  <fills count="10">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF076E7D"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE6F4F7"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE0F2FE"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEEF2F6"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FF94A3B8"/></left>
      <right style="thin"><color rgb="FF94A3B8"/></right>
      <top style="medium"><color rgb="FF076E7D"/></top>
      <bottom style="medium"><color rgb="FF076E7D"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="29">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="6" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="1" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="1" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="7" fillId="8" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="6" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="7" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="9" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="164" fontId="1" fillId="9" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="167" fontId="1" fillId="9" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="166" fontId="6" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="166" fontId="7" fillId="8" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
  }

  function buildWorksheetXml(sheetSpec) {
    // sheetSpec: { rows: [{ height, cells: [{ c, v, t, s }] }], colWidths: [..], merges: ['A1:H1'], freezeRow: 0, drawingRelId: null, landscape: true }
    const colWidths = sheetSpec.colWidths || [];
    const colsXml = colWidths.length
      ? `<cols>${colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(6, Math.min(68, w)).toFixed(1)}" customWidth="1"/>`).join('')}</cols>`
      : '';

    const rowsXml = (sheetSpec.rows || []).map((rowObj, rIdx) => {
      const rNum = rIdx + 1;
      const htAttr = rowObj.height ? ` ht="${rowObj.height}" customHeight="1"` : '';
      const cellsXml = (rowObj.cells || []).map((cell) => {
        const ref = `${colLetters(cell.c)}${rNum}`;
        const sAttr = cell.s !== undefined ? ` s="${cell.s}"` : '';
        if (cell.v === '' || cell.v === null || cell.v === undefined) {
          return `<c r="${ref}"${sAttr}/>`;
        }
        if (cell.t === 'n' && typeof cell.v === 'number' && Number.isFinite(cell.v)) {
          return `<c r="${ref}"${sAttr}><v>${cell.v}</v></c>`;
        }
        return `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${escXml(cell.v)}</t></is></c>`;
      }).join('');
      return `<row r="${rNum}"${htAttr}>${cellsXml}</row>`;
    }).join('');

    const mergesXml = (sheetSpec.merges && sheetSpec.merges.length)
      ? `<mergeCells count="${sheetSpec.merges.length}">${sheetSpec.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
      : '';

    const freezeXml = sheetSpec.freezeRow > 0
      ? `<pane ySplit="${sheetSpec.freezeRow}" topLeftCell="A${sheetSpec.freezeRow + 1}" activePane="bottomLeft" state="frozen"/>`
      : '';

    const drawingXml = sheetSpec.drawingRelId
      ? `<drawing r:id="${sheetSpec.drawingRelId}"/>`
      : '';

    const orient = sheetSpec.landscape === false ? 'portrait' : 'landscape';

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <sheetViews><sheetView workbookViewId="0">${freezeXml}</sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  ${colsXml}
  <sheetData>${rowsXml}</sheetData>
  ${mergesXml}
  <pageMargins left="0.45" right="0.45" top="0.55" bottom="0.55" header="0.3" footer="0.3"/>
  <pageSetup paperSize="9" orientation="${orient}" fitToWidth="1" fitToHeight="0"/>
  ${drawingXml}
</worksheet>`;
  }

  function buildDrawingXml(anchors) {
    // anchors: [{ rId, name, fromCol, fromRow, toCol, toRow }]
    const pics = anchors.map((a, idx) => `
  <xdr:twoCellAnchor editAs="oneCell">
    <xdr:from><xdr:col>${a.fromCol}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${a.fromRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
    <xdr:to><xdr:col>${a.toCol}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${a.toRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
    <xdr:pic>
      <xdr:nvPicPr>
        <xdr:cNvPr id="${idx + 2}" name="${escXml(a.name)}"/>
        <xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr>
      </xdr:nvPicPr>
      <xdr:blipFill>
        <a:blip r:embed="${a.rId}"/>
        <a:stretch><a:fillRect/></a:stretch>
      </xdr:blipFill>
      <xdr:spPr>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
      </xdr:spPr>
    </xdr:pic>
    <xdr:clientData/>
  </xdr:twoCellAnchor>`).join('');

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${pics}
</xdr:wsDr>`;
  }

  async function packageWorkbookXlsx(sheets, drawingsMedia) {
    if (typeof window.JSZip === 'undefined') {
      throw new Error('Thư viện JSZip chưa nạp xong, vui lòng thử lại sau 2 giây.');
    }
    const zip = new window.JSZip();
    const usedNames = new Set();
    const cleanSheets = sheets.map((s) => Object.assign({}, s, { name: safeSheetName(s.name, usedNames) }));

    // [Content_Types].xml
    const overrides = [
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`,
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`,
      ...cleanSheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    ];
    if (drawingsMedia && drawingsMedia.length) {
      overrides.push(`<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
    }

    zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  ${overrides.join('\n  ')}
</Types>`);

    zip.folder('_rels').file('.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`);

    // xl/workbook.xml & rels
    zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${cleanSheets.map((s, i) => `<sheet name="${escXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('\n    ')}
  </sheets>
</workbook>`);

    const wbRels = cleanSheets.map((_, i) =>
      `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    );
    wbRels.push(`<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`);
    zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${wbRels.join('\n  ')}
</Relationships>`);

    zip.file('xl/styles.xml', buildStylesXml());

    // Worksheets
    cleanSheets.forEach((s, i) => {
      zip.file(`xl/worksheets/sheet${i + 1}.xml`, buildWorksheetXml(s));
    });

    // Nhúng biểu đồ PNG vào Sheet 1 (TongQuan_PhoDiem)
    if (drawingsMedia && drawingsMedia.length) {
      zip.file('xl/worksheets/_rels/sheet1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`);

      const anchors = [];
      const drawRels = [];
      drawingsMedia.forEach((m, idx) => {
        const rId = `rId${idx + 1}`;
        zip.file(`xl/media/${m.fileName}`, m.bytes);
        drawRels.push(`<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${m.fileName}"/>`);
        anchors.push({ rId, name: m.name, fromCol: m.fromCol, fromRow: m.fromRow, toCol: m.toCol, toRow: m.toRow });
      });

      zip.file('xl/drawings/drawing1.xml', buildDrawingXml(anchors));
      zip.file('xl/drawings/_rels/drawing1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${drawRels.join('\n  ')}
</Relationships>`);
    }

    return await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
  }

  // ===================================================================
  // 5. PHÂN TÍCH TỪNG CÂU HỎI (ITEM ANALYSIS: TỶ LỆ ĐÚNG P% & PHÂN HÓA D)
  // ===================================================================
  function buildItemAnalysisFromOmrScans(scans) {
    const valid = (scans || []).filter((s) => s && s.graded_detail && typeof s.total_score === 'number');
    if (!valid.length) return [];

    // Phân nhóm 27% điểm cao nhất & 27% điểm thấp nhất để tính độ phân hóa D
    const sorted = [...valid].sort((a, b) => b.total_score - a.total_score);
    const kGroup = Math.max(1, Math.round(sorted.length * 0.27));
    const topSet = new Set(sorted.slice(0, kGroup).map((x) => x.id));
    const botSet = new Set(sorted.slice(-kGroup).map((x) => x.id));

    const map = new Map();
    const ensure = (key, part, label) => {
      if (!map.has(key)) {
        map.set(key, { key, part, label, total: 0, correct: 0, blank: 0, topRight: 0, botRight: 0, wrongChoices: {} });
      }
      return map.get(key);
    };

    valid.forEach((sc) => {
      const det = sc.graded_detail || {};
      const inTop = topSet.has(sc.id);
      const inBot = botSet.has(sc.id);

      // Phần I
      Object.entries(det.p1 || {}).forEach(([q, info]) => {
        const st = ensure(`1_${String(q).padStart(2, '0')}`, 'Phần I', `P.I - Câu ${q}`);
        st.total++;
        if (info.status === 'correct') {
          st.correct++;
          if (inTop) st.topRight++;
          if (inBot) st.botRight++;
        } else if (info.status === 'blank') {
          st.blank++;
        } else if (info.stu) {
          st.wrongChoices[info.stu] = (st.wrongChoices[info.stu] || 0) + 1;
        }
      });

      // Phần II (tính đạt nếu đúng >= 3/4 ý hoặc theo tỷ lệ ý đúng)
      Object.entries(det.p2 || {}).forEach(([q, info]) => {
        const st = ensure(`2_${String(q).padStart(2, '0')}`, 'Phần II', `P.II - Câu ${q}`);
        st.total++;
        const ratio = (Number(info.rightSub || 0)) / 4;
        st.correct += ratio;
        if (inTop) st.topRight += ratio;
        if (inBot) st.botRight += ratio;
      });

      // Phần III
      Object.entries(det.p3 || {}).forEach(([q, info]) => {
        const st = ensure(`3_${String(q).padStart(2, '0')}`, 'Phần III', `P.III - Câu ${q}`);
        st.total++;
        if (info.status === 'correct') {
          st.correct++;
          if (inTop) st.topRight++;
          if (inBot) st.botRight++;
        } else if (info.status === 'blank') {
          st.blank++;
        } else if (info.stu) {
          st.wrongChoices[info.stu] = (st.wrongChoices[info.stu] || 0) + 1;
        }
      });
    });

    return [...map.values()]
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((st) => {
        const pRate = st.total ? st.correct / st.total : 0;
        const dIndex = kGroup > 0 ? r2((st.topRight - st.botRight) / kGroup) : 0;
        const topWrong = Object.entries(st.wrongChoices).sort((a, b) => b[1] - a[1])[0];
        const diffLabel = pRate >= 0.8 ? 'Dễ' : pRate >= 0.5 ? 'Vừa sức' : pRate >= 0.3 ? 'Khó' : 'Rất khó';
        let note = 'Ổn định';
        if (pRate < 0.35) note = 'Sai rất nhiều — cần chữa kỹ trên lớp';
        else if (dIndex < 0.1 && st.total >= 6) note = 'Độ phân hóa thấp — kiểm tra lại độ rõ đề/đáp án';
        else if (dIndex >= 0.35) note = 'Câu phân loại học sinh giỏi tốt';

        return {
          part: st.part,
          label: st.label,
          total: st.total,
          correct: r2(st.correct),
          blank: st.blank,
          correctRate: pRate,
          dIndex,
          diffLabel,
          topDistractor: topWrong ? `${topWrong[0]} (${topWrong[1]} HS)` : '—',
          note
        };
      });
  }

  // ===================================================================
  // 6. DỰNG TOÀN BỘ WORKBOOK BÁO CÁO GIÁO DỤC (4 TẦNG SHEET)
  // ===================================================================
  function autoFitColWidths(rows, minWidths = []) {
    const maxCols = Math.max(minWidths.length, ...rows.map((r) => (r.cells || []).reduce((m, c) => Math.max(m, c.c + 1), 0)));
    const widths = new Array(maxCols).fill(10);
    for (let i = 0; i < maxCols; i++) {
      if (minWidths[i]) widths[i] = minWidths[i];
    }
    rows.forEach((r) => {
      if (r.skipAutoFit) return;
      (r.cells || []).forEach((c) => {
        if (c.skipAutoFit) return;
        const txt = String(c.v == null ? '' : c.v);
        const len = txt.length + 4;
        if (len > widths[c.c]) widths[c.c] = Math.min(46, len);
      });
    });
    return widths;
  }

  function makeRow(values, styles, height = 21, opts = {}) {
    return {
      height,
      skipAutoFit: !!opts.skipAutoFit,
      cells: values.map((v, idx) => ({
        c: idx,
        v,
        t: typeof v === 'number' && Number.isFinite(v) ? 'n' : 's',
        s: Array.isArray(styles) ? (styles[idx] ?? 5) : (styles ?? 5)
      }))
    };
  }

  async function buildAndDownloadAnalyticsExcel(payload) {
    // payload: { key, title, subject, school, teacher, dateStr, sourceType, studentsRows: [...], itemRows: [...] }
    const allRows = payload.studentsRows || [];
    if (!allRows.length) {
      if (window.NP?.toast) window.NP.toast('Chưa có dữ liệu điểm học sinh để xuất báo cáo Excel.', 'warn');
      return;
    }

    const gradedRows = allRows.filter((r) => typeof r.total_score === 'number' && !isNaN(r.total_score));
    const overallStats = computeStats(gradedRows.map((r) => r.total_score));

    // Nhóm theo từng lớp (giữ nguyên thứ tự STT gốc)
    const byClass = new Map();
    allRows.forEach((r) => {
      const cls = r.class_code || 'ChuaXepLop';
      if (!byClass.has(cls)) byClass.set(cls, []);
      byClass.get(cls).push(r);
    });
    const classKeys = [...byClass.keys()].sort();

    // Đối chiếu kỳ kiểm tra trước để đánh giá tiến bộ
    const prevSnap = findPreviousSnapshot(payload.key, payload.subject);
    const prevByStu = (prevSnap && prevSnap.byStudent) || {};
    const prevByCls = (prevSnap && prevSnap.byClassMean) || {};

    const classSummaries = classKeys.map((cls) => {
      const list = byClass.get(cls).sort((a, b) => (a.order_index || 9999) - (b.order_index || 9999));
      const sc = list.filter((r) => typeof r.total_score === 'number' && !isNaN(r.total_score)).map((r) => r.total_score);
      const st = computeStats(sc);
      const prevM = prevByCls[cls];
      const delta = (typeof prevM === 'number' && st.n > 0) ? r2(st.mean - prevM) : null;
      return { classCode: cls, rows: list, stats: st, delta };
    });

    const itemRows = payload.itemRows || [];
    const diagLines = generateExamDiagnosis(overallStats, prevSnap, itemRows);

    // Tạo 2 biểu đồ PNG sắc nét nhúng vào Sheet 1
    const histPng = renderHistogramChartPng(overallStats, payload.title);
    const classPng = renderClassCompareChartPng(classSummaries, overallStats.mean);

    // ----------------------------------------------------------------
    // SHEET 1: TỔNG QUAN, PHỔ ĐIỂM & ĐÁNH GIÁ ĐỀ THI
    // ----------------------------------------------------------------
    const s1Rows = [];
    const s1Merges = [];
    const pushMerged = (text, style, height = 24, endCol = 10) => {
      const rIdx = s1Rows.length + 1;
      const cells = [{ c: 0, v: text, t: 's', s: style }];
      for (let c = 1; c <= endCol; c++) cells.push({ c, v: '', t: 's', s: style });
      s1Rows.push({ height, skipAutoFit: true, cells });
      s1Merges.push(`A${rIdx}:${colLetters(endCol)}${rIdx}`);
    };

    pushMerged((payload.school || 'TRƯỜNG THPT CHU VĂN AN A').toUpperCase(), 2, 20, 10);
    pushMerged(`BÁO CÁO PHÂN TÍCH KẾT QUẢ KIỂM TRA — ${String(payload.title || '').toUpperCase()}`, 1, 28, 10);
    pushMerged(`Môn: ${payload.subject || 'Vật lí'}  |  Giáo viên: ${payload.teacher || 'Đặng Ngọc Phú'}  |  Nguồn: ${payload.sourceType}  |  Ngày xuất: ${payload.dateStr}`, 2, 20, 10);
    s1Rows.push({ height: 10, cells: [] });

    // Bảng 1: Chỉ số khảo thí tổng quan (Cột A-D) — để trống E-K nhúng Biểu đồ Phổ điểm
    pushMerged('I. CHỈ SỐ THỐNG KÊ KHẢO THÍ & XẾP LOẠI THÔNG TƯ 22', 3, 24, 3);
    s1Rows.push(makeRow(['Chỉ tiêu thống kê', 'Giá trị', 'Xếp loại (Thông tư 22)', 'Số HS / Tỷ lệ'], [4, 4, 4, 4], 24));
    const pStr = (cnt) => overallStats.n ? `${cnt} HS (${((cnt / overallStats.n) * 100).toFixed(1)}%)` : '0 HS';
    s1Rows.push(makeRow(['Tổng sĩ số danh sách', allRows.length, 'Tốt (8,0 – 10,0)', pStr(overallStats.tot)], [5, 7, 15, 15]));
    s1Rows.push(makeRow(['Số bài đã chấm / nộp', overallStats.n, 'Khá (6,5 – 7,99)', pStr(overallStats.kha)], [5, 7, 16, 16]));
    s1Rows.push(makeRow(['Chưa thi / Vắng', Math.max(0, allRows.length - overallStats.n), 'Đạt (5,0 – 6,49)', pStr(overallStats.dat)], [5, 7, 17, 17]));
    s1Rows.push(makeRow(['Điểm Trung bình (Mean)', overallStats.mean, 'Chưa đạt (< 5,0)', pStr(overallStats.chuaDat)], [26, 9, 18, 18]));
    s1Rows.push(makeRow(['Điểm Trung vị (Median)', overallStats.median, 'Tỷ lệ Đạt trở lên (≥ 5,0)', overallStats.passRate], [5, 8, 26, 10]));
    s1Rows.push(makeRow(['Điểm Mốt (Mode)', overallStats.mode, 'Tỷ lệ Khá – Tốt (≥ 6,5)', overallStats.goodRate], [5, 8, 26, 10]));
    s1Rows.push(makeRow(['Độ lệch chuẩn (SD)', overallStats.sd, 'Điểm Cao nhất (Max)', overallStats.max], [5, 8, 5, 11]));
    s1Rows.push(makeRow(['Điểm Thấp nhất (Min)', overallStats.min, 'Kỳ đối chiếu tiến bộ', prevSnap ? prevSnap.title : 'Chưa có kỳ trước'], [5, 14, 5, 6]));

    s1Rows.push({ height: 10, cells: [] });

    // Bảng 2: Bảng tần số Phổ điểm 10 khoảng (Cột A-D)
    pushMerged('II. PHÂN BỐ PHỔ ĐIỂM CHI TIẾT (10 KHOẢNG)', 3, 24, 3);
    s1Rows.push(makeRow(['Khoảng điểm', 'Số lượng HS', 'Tỷ lệ %', 'Mức đánh giá'], [4, 4, 4, 4], 24));
    const binLabels = ['[0,0 – 1,0)', '[1,0 – 2,0)', '[2,0 – 3,0)', '[3,0 – 4,0)', '[4,0 – 5,0)', '[5,0 – 6,0)', '[6,0 – 7,0)', '[7,0 – 8,0)', '[8,0 – 9,0)', '[9,0 – 10,0]'];
    overallStats.bins.forEach((cnt, bi) => {
      const rate = overallStats.n ? cnt / overallStats.n : 0;
      const tier = bi < 5 ? 'Chưa đạt' : bi < 6 ? 'Đạt' : bi < 8 ? 'Khá' : 'Tốt';
      s1Rows.push(makeRow([binLabels[bi], cnt, rate, tier], [6, 7, 10, rankStyleIdx(tier)]));
    });

    s1Rows.push({ height: 12, cells: [] });

    // Bảng 3: So sánh giữa các lớp & Tiến bộ
    pushMerged('III. SO SÁNH KẾT QUẢ & TIẾN BỘ GIỮA CÁC LỚP', 3, 24, 10);
    s1Rows.push(makeRow(
      ['Lớp', 'Sĩ số', 'Đã chấm', 'Điểm TB', 'SD', 'Cao nhất', 'Thấp nhất', 'Tốt (≥8)', 'Đạt (≥5)', 'Chưa đạt', 'Δ So kỳ trước'],
      [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
      26
    ));
    classSummaries.forEach((cs) => {
      const dStyle = cs.delta === null ? 6 : cs.delta > 0.05 ? 22 : cs.delta < -0.05 ? 23 : 24;
      s1Rows.push(makeRow(
        [
          cs.classCode, cs.rows.length, cs.stats.n, cs.stats.mean, cs.stats.sd,
          cs.stats.max, cs.stats.min, cs.stats.tot, cs.stats.passRate, cs.stats.chuaDat,
          cs.delta === null ? '—' : cs.delta
        ],
        [26, 7, 7, scoreStyleIdx(cs.stats.mean), 8, 11, 14, 15, 10, cs.stats.chuaDat > 0 ? 18 : 6, dStyle]
      ));
    });
    // Dòng Tổng toàn khối
    const overallDelta = (prevSnap && typeof prevSnap.overallMean === 'number' && overallStats.n)
      ? r2(overallStats.mean - prevSnap.overallMean) : null;
    s1Rows.push(makeRow(
      ['TOÀN KHỐI', allRows.length, overallStats.n, overallStats.mean, overallStats.sd, overallStats.max, overallStats.min, overallStats.tot, overallStats.passRate, overallStats.chuaDat, overallDelta === null ? '—' : overallDelta],
      [19, 21, 21, 20, 20, 20, 20, 21, 20, 21, overallDelta === null ? 21 : (overallDelta >= 0 ? 22 : 23)],
      24
    ));

    s1Rows.push({ height: 12, cells: [] });

    // Bảng 4: Nhận định chuyên gia về chất lượng đề & tiến bộ học sinh
    pushMerged('IV. NHẬN ĐỊNH CHUYÊN GIA VỀ CHẤT LƯỢNG ĐỀ THI & KHUYẾN NGHỊ SƯ PHẠM', 3, 24, 10);
    diagLines.forEach((line) => {
      pushMerged(line, 25, 34, 10);
    });

    const sheet1 = {
      name: 'TongQuan_PhoDiem',
      rows: s1Rows,
      merges: s1Merges,
      colWidths: [24, 14, 24, 18, 11, 11, 11, 11, 12, 12, 14],
      freezeRow: 0,
      drawingRelId: 'rId1',
      landscape: true
    };

    const drawingsMedia = [
      { fileName: 'chart_hist.png', name: 'PhoDiemHistogram', bytes: histPng, fromCol: 4, fromRow: 4, toCol: 11, toRow: 17 },
      { fileName: 'chart_class.png', name: 'SoSanhCacLop', bytes: classPng, fromCol: 4, fromRow: 18, toCol: 11, toRow: 28 }
    ];

    // ----------------------------------------------------------------
    // SHEET 2: PHÂN TÍCH TỪNG CÂU HỎI (ITEM ANALYSIS)
    // ----------------------------------------------------------------
    const s2Rows = [];
    const s2Merges = [];
    s2Rows.push({ height: 26, skipAutoFit: true, cells: [{ c: 0, v: `PHÂN TÍCH CHI TIẾT TỪNG CÂU HỎI — ${String(payload.title || '').toUpperCase()}`, t: 's', s: 1 }] });
    s2Merges.push('A1:I1');
    s2Rows.push(makeRow(['Phần', 'Câu hỏi', 'Lượt làm', 'Số đúng', 'Bỏ trống', 'Tỷ lệ đúng (P%)', 'Độ phân hóa (D)', 'Độ khó thực tế', 'Nhiễu chọn nhiều & Khuyến nghị'], [4, 4, 4, 4, 4, 4, 4, 4, 4], 26));

    if (itemRows.length) {
      itemRows.forEach((q, idx) => {
        const z = idx % 2 === 1;
        const pStyle = q.correctRate >= 0.75 ? 15 : q.correctRate < 0.4 ? 18 : 10;
        const dStyle = q.dIndex >= 0.3 ? 15 : q.dIndex < 0.1 ? 18 : 8;
        s2Rows.push(makeRow(
          [q.part, q.label, q.total, q.correct, q.blank, q.correctRate, q.dIndex, q.diffLabel, `${q.topDistractor !== '—' ? `Nhiễu: ${q.topDistractor} • ` : ''}${q.note}`],
          [z ? 28 : 6, z ? 27 : 26, 7, 8, 7, pStyle, dStyle, q.correctRate < 0.4 ? 18 : 6, z ? 27 : 5]
        ));
      });
    } else {
      s2Rows.push({
        height: 30,
        skipAutoFit: true,
        cells: [{ c: 0, v: 'Chưa có dữ liệu chi tiết từng câu của kỳ này (khi chấm phiếu bằng Camera Pro v3.5, bảng phân tích câu hỏi sẽ tự động tổng hợp đầy đủ).', t: 's', s: 25 }]
      });
      s2Merges.push('A3:I3');
    }

    const sheet2 = {
      name: 'PhanTich_CauHoi',
      rows: s2Rows,
      merges: s2Merges,
      colWidths: autoFitColWidths(s2Rows, [12, 16, 11, 11, 11, 16, 16, 15, 42]),
      freezeRow: 2,
      landscape: true
    };

    // ----------------------------------------------------------------
    // SHEET 3: THEO DÕI TIẾN BỘ HỌC SINH (SO VỚI KỲ TRƯỚC)
    // ----------------------------------------------------------------
    const s3Rows = [];
    const s3Merges = [];
    s3Rows.push({ height: 26, skipAutoFit: true, cells: [{ c: 0, v: `THEO DÕI TIẾN BỘ HỌC SINH${prevSnap ? ` (SO VỚI: ${prevSnap.title.toUpperCase()})` : ''}`, t: 's', s: 1 }] });
    s3Merges.push('A1:H1');
    s3Rows.push(makeRow(['Lớp', 'STT', 'Mã HS (vnEdu)', 'Họ và tên', 'Điểm kỳ trước', 'Điểm kỳ này', 'Chênh lệch (Δ)', 'Đánh giá tiến bộ'], [4, 4, 4, 4, 4, 4, 4, 4], 26));

    const sortedAll = [...allRows].sort((a, b) =>
      String(a.class_code || '').localeCompare(String(b.class_code || '')) || ((a.order_index || 9999) - (b.order_index || 9999))
    );
    sortedAll.forEach((r, idx) => {
      const stuKey = r.vnedu_code || r.sbd || r.full_name;
      const prevScore = prevByStu[stuKey];
      const curScore = typeof r.total_score === 'number' && !isNaN(r.total_score) ? r.total_score : null;
      let delta = null, status = 'Chưa có mốc so sánh';
      if (typeof prevScore === 'number' && curScore !== null) {
        delta = r2(curScore - prevScore);
        if (delta >= 1.0) status = 'Tiến bộ vượt bậc';
        else if (delta >= 0.25) status = 'Có tiến bộ';
        else if (delta <= -1.0) status = 'Sa sút rõ — cần kèm cặp';
        else if (delta <= -0.25) status = 'Giảm nhẹ — cần lưu ý';
        else status = 'Ổn định';
      } else if (curScore === null) {
        status = 'Chưa có điểm kỳ này';
      }
      const dStyle = delta === null ? 6 : delta >= 0.25 ? 22 : delta <= -0.25 ? 23 : 24;
      const stStyle = delta === null ? 6 : delta >= 0.25 ? 15 : delta <= -0.25 ? 18 : 16;
      const z = idx % 2 === 1;
      s3Rows.push(makeRow(
        [r.class_code || '', r.order_index || '', r.vnedu_code || r.sbd || '', r.full_name || '', typeof prevScore === 'number' ? prevScore : '—', curScore !== null ? curScore : '—', delta !== null ? delta : '—', status],
        [z ? 28 : 6, 7, z ? 28 : 6, z ? 27 : 5, typeof prevScore === 'number' ? 8 : 6, curScore !== null ? scoreStyleIdx(curScore) : 6, dStyle, stStyle]
      ));
    });

    const sheet3 = {
      name: 'TienBo_HocSinh',
      rows: s3Rows,
      merges: s3Merges,
      colWidths: autoFitColWidths(s3Rows, [10, 7, 16, 26, 15, 14, 15, 25]),
      freezeRow: 2,
      landscape: true
    };

    // ----------------------------------------------------------------
    // SHEET 4..N: BẢNG ĐIỂM TỪNG LỚP CHUẨN 100% THỨ TỰ STT VNEDU
    // ----------------------------------------------------------------
    const classSheets = classSummaries.map((cs) => {
      const rows = [];
      const merges = [];
      rows.push({ height: 25, skipAutoFit: true, cells: [{ c: 0, v: `BẢNG ĐIỂM LỚP ${cs.classCode} — ${String(payload.title || '').toUpperCase()}`, t: 's', s: 1 }] });
      merges.push('A1:N1');
      rows.push({ height: 19, skipAutoFit: true, cells: [{ c: 0, v: `Sĩ số: ${cs.rows.length} | Đã chấm: ${cs.stats.n} | Điểm TB: ${cs.stats.mean.toFixed(2)} | Tỷ lệ Đạt: ${(cs.stats.passRate * 100).toFixed(1)}% | Chuẩn 100% STT vnEdu`, t: 's', s: 2 }] });
      merges.push('A2:N2');

      rows.push(makeRow(
        ['STT', 'Mã HS (vnEdu)', 'Họ và tên đệm', 'Tên', 'Lớp', 'Mã đề', 'Điểm tổng', 'Phần I', 'Phần II', 'Phần III', 'Tự luận (P.IV)', 'Xếp loại', 'Δ Kỳ trước', 'Trạng thái / Ghi chú'],
        [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
        26
      ));

      cs.rows.forEach((r, idx) => {
        const z = idx % 2 === 1;
        const sc = typeof r.total_score === 'number' && !isNaN(r.total_score) ? r.total_score : null;
        const rank = sc !== null ? classifyTT22(sc) : '';
        const stuKey = r.vnedu_code || r.sbd || r.full_name;
        const prevSc = prevByStu[stuKey];
        const delta = (typeof prevSc === 'number' && sc !== null) ? r2(sc - prevSc) : null;
        const dStyle = delta === null ? 6 : delta >= 0.25 ? 22 : delta <= -0.25 ? 23 : 24;

        rows.push(makeRow(
          [
            r.order_index || (idx + 1),
            r.vnedu_code || r.sbd || '',
            r.last_name || '',
            r.first_name || '',
            r.class_code || cs.classCode,
            r.exam_code || '',
            sc !== null ? sc : '',
            typeof r.score_p1 === 'number' ? r.score_p1 : '',
            typeof r.score_p2 === 'number' ? r.score_p2 : '',
            typeof r.score_p3 === 'number' ? r.score_p3 : '',
            typeof r.score_p4 === 'number' ? r.score_p4 : '',
            rank,
            delta !== null ? delta : '',
            r.note || (sc !== null ? 'Đã chấm' : 'Chưa có bài')
          ],
          [
            z ? 28 : 6,
            z ? 28 : 6,
            z ? 27 : 5,
            z ? 27 : 26,
            z ? 28 : 6,
            z ? 28 : 6,
            sc !== null ? scoreStyleIdx(sc) : 6,
            8, 8, 8, 8,
            rankStyleIdx(rank),
            dStyle,
            z ? 27 : 5
          ]
        ));
      });

      // Dòng tổng kết lớp
      rows.push(makeRow(
        ['TỔNG', `Đã chấm: ${cs.stats.n}/${cs.rows.length}`, `TB lớp: ${cs.stats.mean.toFixed(2)}`, `Đạt: ${(cs.stats.passRate * 100).toFixed(1)}%`, cs.classCode, '', cs.stats.mean, '', '', '', '', `Tốt: ${cs.stats.tot}`, cs.delta !== null ? cs.delta : '', `Cao: ${cs.stats.max} | Thấp: ${cs.stats.min}`],
        [19, 19, 19, 19, 21, 19, 20, 19, 19, 19, 19, 21, cs.delta === null ? 19 : (cs.delta >= 0 ? 22 : 23), 19],
        24
      ));

      return {
        name: cs.classCode,
        rows,
        merges,
        colWidths: autoFitColWidths(rows, [6, 15, 22, 12, 8, 10, 12, 9, 9, 9, 13, 12, 12, 22]),
        freezeRow: 3,
        landscape: true
      };
    });

    // Lưu mốc lịch sử để so sánh tiến bộ ở kỳ tiếp theo
    const byStuMap = {};
    gradedRows.forEach((r) => {
      const k = r.vnedu_code || r.sbd || r.full_name;
      if (k) byStuMap[k] = r.total_score;
    });
    const byClsMap = {};
    classSummaries.forEach((cs) => { if (cs.stats.n > 0) byClsMap[cs.classCode] = cs.stats.mean; });
    if (overallStats.n > 0) {
      saveSnapshotToHistory({
        key: payload.key,
        title: payload.title,
        subject: payload.subject || 'Vật lí',
        overallMean: overallStats.mean,
        byClassMean: byClsMap,
        byStudent: byStuMap,
        savedAt: Date.now()
      });
    }

    const blob = await packageWorkbookXlsx([sheet1, sheet2, sheet3, ...classSheets], drawingsMedia);
    const cleanTitle = String(payload.title || 'BaoCao_KhaoThi')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd')
      .replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48);

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BaoCao_PhanTich_${cleanTitle}.xlsx`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2000);

    if (window.NP?.toast) {
      window.NP.toast(`Đã xuất Báo cáo Excel Phân tích Giáo dục (${classSummaries.length} lớp + Phổ điểm + Phân tích câu hỏi)!`, 'success');
    }
  }

  // ===================================================================
  // 7. CỔNG XUẤT CHO CHẤM PHIẾU CAMERA (OMR) & THI TRỰC TUYẾN (ONLINE)
  // ===================================================================
  function splitLastFirstName(fullName) {
    const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length <= 1) return { last: '', first: parts[0] || '' };
    return { last: parts.slice(0, -1).join(' '), first: parts[parts.length - 1] };
  }

  async function exportOmrAnalyticsExcel() {
    try {
      const omr = window.NP_V35_OMR_PRO;
      const sess = omr ? omr.getCurrentSession() : { id: 'omr', title: 'Chấm phiếu CV 1239', subject: 'Vật lí' };
      const scans = omr ? omr.getCurrentScans() : [];
      const students = omr ? await omr.getAllStudents() : (window.NP?.state?.students || []);

      const scanByStuId = new Map();
      const scanByLast8 = new Map();
      const orphanScans = [];

      scans.forEach((sc) => {
        if (sc.student_id) scanByStuId.set(String(sc.student_id), sc);
        const sbd8 = String(sc.sbd || '').replace(/\D/g, '').slice(-8);
        if (sbd8.length >= 6) scanByLast8.set(sbd8, sc);
      });

      const usedScanIds = new Set();
      const mergedRows = [];

      // Xác định danh sách lớp liên quan (nếu đã chấm em nào -> lấy đủ toàn bộ sĩ số các lớp có bài, hoặc toàn bộ lớp)
      const touchedClasses = new Set();
      scans.forEach((sc) => { if (sc.class_code) touchedClasses.add(sc.class_code); });

      const targetStudents = touchedClasses.size > 0
        ? students.filter((s) => touchedClasses.has(s.class_code))
        : students;

      targetStudents.forEach((st) => {
        const last8 = String(st.vnedu_code || '').replace(/\D/g, '').slice(-8);
        const sc = scanByStuId.get(String(st.id)) || (last8 ? scanByLast8.get(last8) : null);
        if (sc) usedScanIds.add(sc.id);
        mergedRows.push({
          order_index: st.order_index,
          vnedu_code: st.vnedu_code,
          last_name: st.last_name || splitLastFirstName(st.full_name).last,
          first_name: st.first_name || splitLastFirstName(st.full_name).first,
          full_name: st.full_name,
          class_code: st.class_code,
          sbd: sc ? sc.sbd : last8,
          exam_code: sc ? sc.exam_code : '',
          total_score: sc ? Number(sc.total_score) : null,
          score_p1: sc ? Number(sc.score_p1) : null,
          score_p2: sc ? Number(sc.score_p2) : null,
          score_p3: sc ? Number(sc.score_p3) : null,
          score_p4: sc && sc.score_p4 != null ? Number(sc.score_p4) : null,
          note: sc ? 'Đã chấm Camera' : 'Chưa chấm'
        });
      });

      // Các phiếu chưa khớp được vào danh sách lớp (quên tô SBD) -> xếp vào sheet riêng "ChuaKhớpSBD"
      scans.forEach((sc, i) => {
        if (!usedScanIds.has(sc.id)) {
          const sp = splitLastFirstName(sc.student_name);
          orphanScans.push({
            order_index: i + 1,
            vnedu_code: sc.vnedu_code || '',
            last_name: sp.last,
            first_name: sp.first,
            full_name: sc.student_name || `SBD ${sc.sbd || 'Trống'}`,
            class_code: sc.class_code || 'ChuaKhopSBD',
            sbd: sc.sbd || '',
            exam_code: sc.exam_code || '',
            total_score: Number(sc.total_score),
            score_p1: Number(sc.score_p1),
            score_p2: Number(sc.score_p2),
            score_p3: Number(sc.score_p3),
            score_p4: sc.score_p4 != null ? Number(sc.score_p4) : null,
            note: 'Cần xác nhận tên/SBD'
          });
        }
      });

      const allFinal = [...mergedRows, ...orphanScans];
      const itemRows = buildItemAnalysisFromOmrScans(scans);
      const u = window.NP?.state?.session?.user || {};

      await buildAndDownloadAnalyticsExcel({
        key: `omr_${sess.id || sess.title}`,
        title: sess.title || 'Kỳ chấm phiếu CV 1239',
        subject: sess.subject || u.subject || 'Vật lí',
        school: u.school_name || window.NP?.CONFIG?.SCHOOL_NAME || 'TRƯỜNG THPT CHU VĂN AN A',
        teacher: u.full_name || 'Đặng Ngọc Phú',
        dateStr: new Date().toLocaleDateString('vi-VN'),
        sourceType: 'Chấm phiếu Camera (OMR CV 1239)',
        studentsRows: allFinal,
        itemRows
      });
    } catch (err) {
      if (window.NP?.toast) window.NP.toast('Lỗi xuất Excel Phân tích: ' + err.message, 'error');
    }
  }

  async function exportOnlineAnalyticsExcel() {
    try {
      const ex = ONLINE_CACHE.exam;
      const rows = ONLINE_CACHE.rows || [];
      if (!ex || !rows.length) {
        if (window.NP?.toast) window.NP.toast('Hãy chọn 1 đề thi ở mục Giám thị & Bảng điểm trước khi xuất.', 'warn');
        return;
      }

      const mapped = rows.map((r) => {
        const sc = r.section_scores || {};
        const done = ['submitted', 'graded', 'force_submitted'].includes(r.attempt_status);
        return {
          order_index: r.order_index,
          vnedu_code: r.vnedu_code,
          last_name: r.last_name,
          first_name: r.first_name,
          full_name: r.full_name,
          class_code: r.class_code,
          sbd: String(r.vnedu_code || '').slice(-8),
          exam_code: ex.short_code || '',
          total_score: done && r.total_score !== null ? Number(r.total_score) : null,
          score_p1: sc['1'] !== undefined ? Number(sc['1']) : null,
          score_p2: sc['2'] !== undefined ? Number(sc['2']) : null,
          score_p3: sc['3'] !== undefined ? Number(sc['3']) : null,
          score_p4: sc['4'] !== undefined ? Number(sc['4']) : null,
          note: r.teacher_comment || (done ? 'Đã nộp Online' : r.attempt_status === 'in_progress' ? 'Đang làm bài' : 'Vắng / Chưa thi')
        };
      });

      const u = window.NP?.state?.session?.user || {};
      await buildAndDownloadAnalyticsExcel({
        key: `online_${ex.id || ex.short_code}`,
        title: ex.title || 'Kiểm tra trực tuyến',
        subject: ex.subject || 'Vật lí',
        school: u.school_name || window.NP?.CONFIG?.SCHOOL_NAME || 'TRƯỜNG THPT CHU VĂN AN A',
        teacher: u.full_name || 'Đặng Ngọc Phú',
        dateStr: new Date().toLocaleDateString('vi-VN'),
        sourceType: 'Thi trực tuyến Online',
        studentsRows: mapped,
        itemRows: []
      });
    } catch (err) {
      if (window.NP?.toast) window.NP.toast('Lỗi xuất Excel Phân tích: ' + err.message, 'error');
    }
  }

  // ===================================================================
  // 8. GẮN NÚT "EXCEL PHÂN TÍCH PRO" VÀO GIÁM THỊ & CHẤM CAMERA
  // ===================================================================
  function injectAnalyticsButton() {
    // 1. Gắn cạnh nút "Xuất Excel chuẩn vnEdu" trong Giám thị & Bảng điểm
    const monBtn = document.getElementById('btn-mon-export-excel');
    if (monBtn && !document.getElementById('v35-btn-mon-excel-pro')) {
      const proBtn = document.createElement('button');
      proBtn.id = 'v35-btn-mon-excel-pro';
      proBtn.type = 'button';
      proBtn.className = 'btn btn-soft btn-sm';
      proBtn.title = 'Xuất Excel định dạng đẹp kèm Biểu đồ Phổ điểm, Đánh giá Đề & Tiến bộ học sinh';
      proBtn.textContent = '📊 Excel Phân tích Pro';
      proBtn.onclick = exportOnlineAnalyticsExcel;
      monBtn.parentNode.insertBefore(proBtn, monBtn.nextSibling);
    }

    // 2. Gắn cạnh nút xuất Excel trong tab "Xuất kết quả" của OMR (nếu có)
    if (window.NP?.state?.teacherTab === 'omr') {
      const omrExpBtns = [...document.querySelectorAll('main button, .main-content button')];
      const legacyExcel = omrExpBtns.find((b) =>
        b.id !== 'v35-hub-excel-pro' &&
        b.id !== 'v35-omr-excel-pro-btn' &&
        /xuất excel/i.test(b.textContent || '')
      );
      if (legacyExcel && !document.getElementById('v35-omr-excel-pro-btn')) {
        const pro = document.createElement('button');
        pro.id = 'v35-omr-excel-pro-btn';
        pro.type = 'button';
        pro.className = 'btn btn-primary btn-sm';
        pro.textContent = '📊 Xuất Excel Phân tích + Biểu đồ (v3.5)';
        pro.onclick = exportOmrAnalyticsExcel;
        legacyExcel.parentNode.insertBefore(pro, legacyExcel);
      }
    }
  }

  function boot() {
    hookMonitorRpc();
    injectAnalyticsButton();
    const obs = new MutationObserver(() => {
      hookMonitorRpc();
      injectAnalyticsButton();
    });
    obs.observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
  }

  window.NP_V35_EXCEL = {
    __loaded: true,
    version: '3.5',
    exportOmrAnalyticsExcel,
    exportOnlineAnalyticsExcel,
    buildAndDownloadAnalyticsExcel
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
