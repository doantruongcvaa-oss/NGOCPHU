// =====================================================================
// NGỌC PHÚ PHYSICS — v4.6 Pro: omr-cam-export.js (BƯỚC 6.5A)
// Động cơ Camera OMR Toàn màn hình 100dvh, Chấm Offline hoàn toàn &
// Chia sẻ hồ sơ bài chấm lên Zalo / Máy tính (PDF / ZIP / JPG / Excel):
// 1. Đồng bộ 6 Lớp Khóa Vân tay Phiếu Thật (ổn định 3 khung <= 14px,
//    từ chối tuyệt đối bàn phím, áo đen, công tắc đen, giấy sai mẫu)
// 2. Chế độ CHẤM OFFLINE 100%: mất mạng vẫn quét, chấm điểm, lưu ảnh
//    vào máy & hiện thẻ chép điểm 3 giây; có mạng tự đồng bộ 1 chạm
// 3. Chia sẻ 1 file PDF gộp lên Zalo hoặc lưu máy tính phục vụ thanh tra
// 4. Ngôn ngữ ngắn gọn, sạch chữ thừa, Đồ thị Phổ điểm SVG trực quan
// =====================================================================

(function () {
  const NP = window.NP;
  if (!NP) return;

  const CAM_CFG_KEY = 'np_omr_cam_cfg_v4';
  const OFFLINE_Q_KEY = 'np_omr_offline_results_v4';
  const DEFAULT_CAM = {
    beep: true,
    vibrate: true,
    holdSec: 1.5, // 1 | 1.5 | 2 | 3 | 4 | 0 (0 = dừng tới khi chạm)
    sensitivity: 'normal',
    requireSbdMatch: true,
    overwriteDuplicate: true,
    syncCloudImages: true
  };

  function loadCamCfg() {
    try { return Object.assign({}, DEFAULT_CAM, JSON.parse(localStorage.getItem(CAM_CFG_KEY) || '{}')); }
    catch (e) { return Object.assign({}, DEFAULT_CAM); }
  }
  function saveCamCfg(c) {
    try { localStorage.setItem(CAM_CFG_KEY, JSON.stringify(c)); } catch (e) {}
  }

  // ===================================================================
  // 1. HÀNG ĐỢI CHẤM OFFLINE (LƯU CỤC BỘ KHI MẤT MẠNG + ĐỒNG BỘ 1 CHẠM)
  // ===================================================================
  function loadOfflineResults(sessionId = null) {
    try {
      const all = JSON.parse(localStorage.getItem(OFFLINE_Q_KEY) || '[]');
      if (!Array.isArray(all)) return [];
      return sessionId ? all.filter((x) => x.session_id === sessionId) : all;
    } catch (e) { return []; }
  }

  function saveOfflineResultRecord(rec) {
    try {
      const all = loadOfflineResults(null);
      const idx = all.findIndex((x) => x.id === rec.id);
      if (idx >= 0) all[idx] = rec;
      else all.unshift(rec);
      localStorage.setItem(OFFLINE_Q_KEY, JSON.stringify(all));
      window.dispatchEvent(new CustomEvent('np:omr-offline-changed', { detail: { count: all.length } }));
      return true;
    } catch (e) { return false; }
  }

  function removeOfflineResultRecord(id) {
    try {
      const all = loadOfflineResults(null).filter((x) => x.id !== id);
      localStorage.setItem(OFFLINE_Q_KEY, JSON.stringify(all));
      window.dispatchEvent(new CustomEvent('np:omr-offline-changed', { detail: { count: all.length } }));
    } catch (e) {}
  }

  async function syncOfflineResults(sessionId) {
    const pending = loadOfflineResults(sessionId);
    if (!pending.length) return { synced: 0, remaining: 0 };
    let synced = 0;
    for (const rec of pending) {
      try {
        const imgs = await NP.OMR.ImageVault.get(rec.id);
        const res = await NP.rpc('rpc_omr_save_result', {
          p_token: NP.state.session.token,
          p_payload: {
            session_id: rec.session_id,
            student_id: rec.student_id || null,
            roster_student_id: rec.roster_student_id || null,
            student_name_manual: rec.student_name_manual || '',
            sbd_scanned: rec.sbd_scanned || '',
            sbd_mode_matched: rec.sbd_mode_matched || '',
            exam_code_scanned: rec.exam_code_scanned || '0000',
            id_mode: rec._id_mode || 'auto',
            overwrite_duplicate: true,
            answers_json: rec.answers_json || {},
            score_p1: rec.score_p1,
            score_p2: rec.score_p2,
            score_p3: rec.score_p3,
            score_p4: rec.score_p4 || 0,
            total_score: rec.total_score
          }
        });
        if (imgs && imgs.sheetDataUrl) {
          await NP.OMR.ImageVault.put(res.id, imgs.sheetDataUrl, imgs.nameCropDataUrl || '');
          if (loadCamCfg().syncCloudImages !== false) NP.OMR.ImageVault.uploadToCloud(rec.session_id, res.id, imgs.sheetDataUrl, imgs.nameCropDataUrl || '').then((urls) => {
            if (urls.image_url) {
              NP.rpc('rpc_omr_save_result', {
                p_token: NP.state.session.token,
                p_payload: { id: res.id, session_id: rec.session_id, image_url: urls.image_url, name_crop_url: urls.name_crop_url }
              }).catch(() => {});
            }
          }).catch(() => {});
          if (res.id !== rec.id) await NP.OMR.ImageVault.remove(rec.id);
        }
        removeOfflineResultRecord(rec.id);
        synced++;
      } catch (e) {
        // Mạng vẫn gián đoạn -> giữ nguyên bản ghi Offline để đồng bộ sau
      }
    }
    return { synced, remaining: loadOfflineResults(sessionId).length };
  }

  const FS = {
    open: false, stream: null, timer: null, torchOn: false,
    paused: false, processing: false, stabilizer: null, holdTimer: null,
    lastSig: '', sawBlank: true
  };

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2000);
  }

  function dataUrlToBase64(dataUrl) {
    return String(dataUrl || '').split(',')[1] || '';
  }

  function closeFullscreenCamera() {
    FS.open = false; FS.paused = false; FS.processing = false; FS.torchOn = false;
    if (FS.timer) { clearInterval(FS.timer); FS.timer = null; }
    if (FS.holdTimer) { clearTimeout(FS.holdTimer); FS.holdTimer = null; }
    const v = document.getElementById('omr-fs-vid');
    if (NP.OMR) NP.OMR.stopCameraStream(FS.stream, v);
    FS.stream = null;
    const ov = document.getElementById('omr-fs-overlay');
    if (ov) ov.remove();
    document.body.classList.remove('v35-omr-fullscreen');
  }

  function computeVideoRois(videoEl, guideEl, dstW = 0, dstH = 0) {
    const vw = videoEl.videoWidth, vh = videoEl.videoHeight;
    if (!vw || !vh || !guideEl) return null;
    const tw = dstW || vw, th = dstH || vh;
    const sx = tw / vw, sy = th / vh;
    const vR = videoEl.getBoundingClientRect(), gR = guideEl.getBoundingClientRect();
    const sc = Math.min(vR.width / vw, vR.height / vh);
    const offX = (vw * sc - vR.width) / 2, offY = (vh * sc - vR.height) / 2;
    const map = (l, t, w, h) => {
      const x = Math.max(0, ((l - vR.left + offX) / sc) * sx);
      const y = Math.max(0, ((t - vR.top + offY) / sc) * sy);
      return {
        x, y,
        w: Math.min(tw - x, (w / sc) * sx),
        h: Math.min(th - y, (h / sc) * sy)
      };
    };
    // V5.6 Pro: Mở rộng nhẹ ra ngoài viền khung trắng (+7% mỗi chiều) để ô đen chạm mép vẫn khóa ngay!
    const padX = gR.width * 0.07, padY = gR.height * 0.06;
    const rw = gR.width * 0.35, rh = gR.height * 0.28;
    return {
      tl: map(gR.left - padX, gR.top - padY, rw, rh),
      tr: map(gR.left + gR.width + padX - rw, gR.top - padY, rw, rh),
      bl: map(gR.left - padX, gR.top + gR.height + padY - rh, rw, rh),
      br: map(gR.left + gR.width + padX - rw, gR.top + gR.height + padY - rh, rw, rh)
    };
  }

  // ===================================================================
  // 2. LƯU BÀI CHẤM 2 TẦNG (ONLINE + TỰ CHUYỂN OFFLINE KHI MẤT MẠNG)
  // ===================================================================
  async function saveGradedOutcome(ctx, out, overrideStudent = null, forcedCodeOverride = '') {
    const s = ctx.session, st = ctx.struct, camCfg = ctx.camCfg;
    const matched = overrideStudent || out.studentMatch?.matched || null;
    let graded = out.graded, sheetUrl = out.sheetDataUrl, cropUrl = out.nameCropDataUrl;

    if (forcedCodeOverride && forcedCodeOverride !== graded.examCodeUsed) {
      graded = NP.OMR.gradeScannedSheet(out.scanned, s.answer_keys || {}, st, forcedCodeOverride);
    }
    if (overrideStudent || forcedCodeOverride) {
      const imgs = NP.OMR.renderAnnotatedSheet(out.warpedCanvas, out.scanned, graded, st, matched, 0);
      sheetUrl = imgs.sheetDataUrl;
      cropUrl = imgs.nameCropDataUrl;
    }

    const basePayload = {
      session_id: s.id,
      student_id: matched && matched.id ? matched.id : null,
      roster_student_id: matched && matched.roster_id ? matched.roster_id : null,
      student_name_manual: matched ? (matched.full_name || '') : '',
      sbd_scanned: out.scanned.sbd || '',
      sbd_mode_matched: out.studentMatch?.matchedMode || '',
      exam_code_scanned: graded.examCodeUsed,
      id_mode: st.id_mode || 'auto',
      overwrite_duplicate: !!camCfg.overwriteDuplicate,
      answers_json: { p1: out.scanned.p1, p2: out.scanned.p2, p3: out.scanned.p3 },
      score_p1: graded.score_p1,
      score_p2: graded.score_p2,
      score_p3: graded.score_p3,
      score_p4: 0,
      total_score: graded.total_score
    };

    let savedId = null;
    let savedOffline = false;

    if (navigator.onLine !== false) {
      try {
        const res = await NP.rpc('rpc_omr_save_result', {
          p_token: NP.state.session.token,
          p_payload: basePayload
        }, 8000);
        savedId = res.id;
      } catch (e) {
        savedOffline = true;
      }
    } else {
      savedOffline = true;
    }

    if (savedOffline || !savedId) {
      savedOffline = true;
      savedId = `offline_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const offlineRec = {
        id: savedId,
        session_id: s.id,
        student_id: basePayload.student_id,
        roster_student_id: basePayload.roster_student_id,
        student_full_name: matched?.full_name || '',
        student_name_manual: basePayload.student_name_manual,
        class_code: matched?.class_code || '',
        order_index: matched?.order_index || null,
        vnedu_code: matched?.vnedu_code || '',
        exam_sbd: matched?.exam_sbd || '',
        sbd_scanned: basePayload.sbd_scanned,
        sbd_mode_matched: basePayload.sbd_mode_matched,
        exam_code_scanned: basePayload.exam_code_scanned,
        answers_json: basePayload.answers_json,
        score_p1: basePayload.score_p1,
        score_p2: basePayload.score_p2,
        score_p3: basePayload.score_p3,
        score_p4: 0,
        total_score: basePayload.total_score,
        scanned_at: new Date().toISOString(),
        _offline: true,
        _id_mode: basePayload.id_mode
      };
      await NP.OMR.ImageVault.put(savedId, sheetUrl, cropUrl);
      saveOfflineResultRecord(offlineRec);
      const results = await ctx.reloadResults();
      return { savedRec: offlineRec, graded, sheetUrl, cropUrl, totalCount: results.length, savedOffline: true, faintAlerts: out.scanned?.faintAlerts || [] };
    }

    await NP.OMR.ImageVault.put(savedId, sheetUrl, cropUrl);
    if (camCfg.syncCloudImages !== false) NP.OMR.ImageVault.uploadToCloud(s.id, savedId, sheetUrl, cropUrl).then((urls) => {
      if (urls.image_url) {
        NP.rpc('rpc_omr_save_result', {
          p_token: NP.state.session.token,
          p_payload: { id: savedId, session_id: s.id, image_url: urls.image_url, name_crop_url: urls.name_crop_url }
        }).catch(() => {});
      }
    }).catch(() => {});

    const results = await ctx.reloadResults();
    const savedRec = results.find((r) => r.id === savedId) || {
      id: savedId, total_score: graded.total_score,
      student_full_name: matched?.full_name || '', class_code: matched?.class_code || '',
      order_index: matched?.order_index || '', vnedu_code: matched?.vnedu_code || '',
      exam_sbd: matched?.exam_sbd || '', sbd_scanned: out.scanned.sbd,
      exam_code_scanned: graded.examCodeUsed
    };
    return { savedRec, graded, sheetUrl, cropUrl, totalCount: results.length, savedOffline: false, faintAlerts: out.scanned?.faintAlerts || [] };
  }

  // ===================================================================
  // 3. CAMERA TOÀN MÀN HÌNH 100DVH (6 LỚP KHÓA + THẺ CHÉP ĐIỂM 3 GIÂY)
  // ===================================================================
  async function openFullscreenScanner(ctx) {
    if (FS.open) return;
    NP.OMR.unlockAudio();
    FS.open = true; FS.paused = false; FS.processing = false;
    FS.lastSig = ''; FS.sawBlank = true;
    FS.stabilizer = NP.OMR.createCornerStabilizer(2, 0.048);
    document.body.classList.add('v35-omr-fullscreen');

    const s = ctx.session, st = ctx.struct, camCfg = ctx.camCfg;
    const ov = document.createElement('div');
    ov.id = 'omr-fs-overlay';
    ov.className = 'omr-fs-ov';
    ov.innerHTML = `
      <video id="omr-fs-vid" class="omr-fs-vid" playsinline autoplay muted></video>
      <canvas id="omr-fs-ar" class="omr-fs-ar"></canvas>
      <div id="omr-fs-focus-ring" class="omr-fs-focus-ring"></div>
      <div class="omr-fs-hud">
        <div class="omr-fs-top">
          <span class="omr-fs-pill" id="fs-corner-pill">Canh 4 góc phiếu: 0/4</span>
          <span class="omr-fs-pill">Đã chấm: <strong id="fs-cnt">${ctx.getCount()}</strong></span>
        </div>
        <div class="omr-fs-lens-row" id="fs-lens-row"></div>
        <div id="fs-light-pill" class="omr-fs-pill warn" style="display:none; align-self:flex-start;">Thiếu sáng — Bật Đèn Flash</div>
      </div>
      <div class="omr-fs-stage">
        <div class="omr-fs-guide" id="omr-fs-guide">
          <div class="omr-fs-c tl" id="fsc-tl"></div>
          <div class="omr-fs-c tr" id="fsc-tr"></div>
          <div class="omr-fs-c bl" id="fsc-bl"></div>
          <div class="omr-fs-c br" id="fsc-br"></div>
        </div>
      </div>
      <div id="omr-fs-hold-slot"></div>
      <div class="omr-fs-bar">
        <button type="button" class="omr-fs-btn" id="fs-exit">${NP.icon('x')}<span>Thoát</span></button>
        <button type="button" class="omr-fs-btn" id="fs-flash">${NP.icon('alert')}<span>Flash</span></button>
        <div><button type="button" class="omr-fs-snap" id="fs-snap" title="Chụp &amp; chấm ngay">${NP.icon('camera', 'ico-lg')}</button></div>
        <button type="button" class="omr-fs-btn" id="fs-list">${NP.icon('fileText')}<span>Đã chấm</span></button>
        <button type="button" class="omr-fs-btn" id="fs-hold-toggle">${NP.icon('clock')}<span id="fs-hold-lbl">${camCfg.holdSec ? String(camCfg.holdSec).replace('.', ',') + 's' : 'Chạm'}</span></button>
      </div>
    `;
    document.body.appendChild(ov);

    const videoEl = ov.querySelector('#omr-fs-vid');
    const guideEl = ov.querySelector('#omr-fs-guide');
    const cPill = ov.querySelector('#fs-corner-pill');
    const lPill = ov.querySelector('#fs-light-pill');
    const holdSlot = ov.querySelector('#omr-fs-hold-slot');
    const arCanvas = ov.querySelector('#omr-fs-ar');
    const arCtx = arCanvas ? arCanvas.getContext('2d') : null;
    const focusRing = ov.querySelector('#omr-fs-focus-ring');
    // V5.6 Pro: Tách 2 canvas cố định (trackCanvas nhẹ 560px chạy mượt 12ms + hdCanvas chỉ vẽ khi chụp thật)
    const trackCanvas = document.createElement('canvas');
    const trackCtx = trackCanvas.getContext('2d', { willReadFrequently: true });
    const hdCanvas = document.createElement('canvas');
    const hdCtx = hdCanvas.getContext('2d', { willReadFrequently: true });
    const hdCanvas2 = document.createElement('canvas');
    const hdCtx2 = hdCanvas2.getContext('2d', { willReadFrequently: true });
    let lastTrackW = 0, lastTrackH = 0;

    const clearAr = () => {
      if (arCanvas && arCtx) arCtx.clearRect(0, 0, arCanvas.width, arCanvas.height);
    };

    const drawArOverlay = (det, tW, tH) => {
      if (!arCanvas || !arCtx || !videoEl.videoWidth || !tW || !tH) return;
      const vR = videoEl.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.max(1, Math.round(vR.width * dpr)), ch = Math.max(1, Math.round(vR.height * dpr));
      if (arCanvas.width !== cw || arCanvas.height !== ch) { arCanvas.width = cw; arCanvas.height = ch; }
      arCtx.clearRect(0, 0, cw, ch);
      if (!det || !det.corners) return;

      const vw = videoEl.videoWidth, vh = videoEl.videoHeight;
      const sc = Math.min(vR.width / vw, vR.height / vh);
      const offX = (vw * sc - vR.width) / 2, offY = (vh * sc - vR.height) / 2;
      const toScreen = (pt) => pt ? {
        x: ((pt.x * (vw / tW)) * sc - offX) * dpr,
        y: ((pt.y * (vh / tH)) * sc - offY) * dpr,
        inferred: !!pt.inferred
      } : null;

      const p = { tl: toScreen(det.corners.tl), tr: toScreen(det.corners.tr), br: toScreen(det.corners.br), bl: toScreen(det.corners.bl) };
      if (det.foundAll && p.tl && p.tr && p.br && p.bl) {
        const is3 = !!det.is3CornerLock;
        arCtx.save();
        arCtx.fillStyle = is3 ? 'rgba(245, 158, 11, 0.11)' : 'rgba(34, 197, 94, 0.14)';
        arCtx.beginPath();
        arCtx.moveTo(p.tl.x, p.tl.y); arCtx.lineTo(p.tr.x, p.tr.y);
        arCtx.lineTo(p.br.x, p.br.y); arCtx.lineTo(p.bl.x, p.bl.y);
        arCtx.closePath();
        arCtx.fill();

        const edges = [[p.tl, p.tr], [p.tr, p.br], [p.br, p.bl], [p.bl, p.tl]];
        arCtx.lineWidth = 3 * dpr;
        edges.forEach(([a, b]) => {
          const isInfEdge = a.inferred || b.inferred;
          arCtx.strokeStyle = isInfEdge ? '#F59E0B' : '#22C55E';
          arCtx.setLineDash(isInfEdge ? [8 * dpr, 6 * dpr] : []);
          arCtx.beginPath(); arCtx.moveTo(a.x, a.y); arCtx.lineTo(b.x, b.y); arCtx.stroke();
        });
        arCtx.setLineDash([]);
        arCtx.restore();
      }

      ['tl', 'tr', 'bl', 'br'].forEach((k) => {
        const pt = p[k];
        if (!pt) return;
        arCtx.save();
        arCtx.beginPath();
        arCtx.arc(pt.x, pt.y, (pt.inferred ? 9 : 7) * dpr, 0, Math.PI * 2);
        arCtx.fillStyle = pt.inferred ? 'rgba(245, 158, 11, 0.35)' : 'rgba(34, 197, 94, 0.92)';
        arCtx.fill();
        arCtx.lineWidth = 2.5 * dpr;
        arCtx.strokeStyle = pt.inferred ? '#F59E0B' : '#FFFFFF';
        arCtx.stroke();
        arCtx.restore();
      });
    };

    // Chạm trực tiếp vào màn hình camera để lấy nét & đo sáng lại ngay
    videoEl.addEventListener('pointerdown', async (ev) => {
      if (FS.paused || FS.processing) return;
      if (focusRing) {
        focusRing.style.left = ev.clientX + 'px';
        focusRing.style.top = ev.clientY + 'px';
        focusRing.classList.remove('show');
        void focusRing.offsetWidth;
        focusRing.classList.add('show');
      }
      try {
        const track = FS.stream?.getVideoTracks?.()[0];
        const caps = track?.getCapabilities?.();
        if (caps?.focusMode?.includes('single-shot')) {
          await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] }).catch(() => {});
          setTimeout(() => {
            if (caps.focusMode.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
          }, 450);
        }
      } catch (e) {}
    });

    const resumeScan = (waitRemoveOld = true) => {
      if (FS.holdTimer) { clearTimeout(FS.holdTimer); FS.holdTimer = null; }
      holdSlot.innerHTML = '';
      clearAr();
      FS.paused = false;
      FS.stabilizer.reset();
      if (waitRemoveOld) FS.sawBlank = false;
    };

    const shouldPauseForSbd = (outObj) => {
      if (!camCfg.requireSbdMatch) return false;
      if (outObj?.studentMatch?.matched) return false;
      const poolNow = NP.Roster ? NP.Roster.getCombinedStudentsForOmr() : (NP.state.students || []);
      // V5.7 Pro: Nếu máy giáo viên chưa nạp danh bạ lớp (0 HS) -> tự động chấm tự do toàn quốc, không dừng hỏi tên!
      if (!poolNow || poolNow.length === 0) return false;
      return true;
    };

    const showScoreHoldCard = ({ savedRec, graded, cropUrl, totalCount, savedOffline, faintAlerts = [] }) => {
      FS.paused = true;
      ov.querySelector('#fs-cnt').textContent = totalCount;
      const baseSec = Number(camCfg.holdSec);
      const hasWarn = (graded.multiCount > 0) || (graded.formatErrorCount > 0) || (Array.isArray(faintAlerts) && faintAlerts.length > 0);
      const sec = baseSec > 0 ? (hasWarn ? baseSec + 1 : baseSec) : 0;
      const fallbackName = savedRec.sbd_scanned ? `SBD ${savedRec.sbd_scanned}` : `Phiếu #${totalCount} (Chấm tự do)`;
      const stuName = savedRec.student_full_name || savedRec.student_name_manual || fallbackName;
      const clsStr = savedRec.class_code ? ` — ${savedRec.class_code}` : '';
      const sttStr = savedRec.order_index ? `${savedRec.order_index}. ` : '';
      const idStr = savedRec.exam_sbd ? `SBD: ${savedRec.exam_sbd}` : (savedRec.sbd_scanned ? `SBD quét: ${savedRec.sbd_scanned}` : `Mã đề: ${graded.examCodeUsed}`);

      holdSlot.innerHTML = `
        <div class="omr-hold-card">
          <div class="omr-hold-box">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
              <span class="badge ${savedOffline ? 'badge-warm' : 'badge-success'}">${savedOffline ? '✓ Lưu Offline' : '✓ Đã lưu bài'}</span>
              <span class="badge badge-teal code-mono">Mã đề: ${NP.esc(graded.examCodeUsed)}</span>
            </div>
            <div class="omr-hold-score">${Number(graded.total_score).toFixed(2)}<span style="font-size:20px; color:#64748B; font-weight:800;"> / ${String(NP.OMR.calcMaxScores ? (NP.OMR.calcMaxScores(st).hasEssay ? NP.OMR.calcMaxScores(st).maxTN : NP.OMR.calcMaxScores(st).maxAll) : 10).replace(/\.00$/, '')}</span></div>
            <div style="font-size:12.5px; font-weight:700; color:#475569;">
              P1: ${graded.p1Correct}/${graded.p1Count} (${graded.score_p1}đ) • P2: ${graded.p2SummaryText || '0'} (${graded.score_p2}đ) • P3: ${graded.p3Correct}/${graded.p3Count} (${graded.score_p3}đ)
            </div>
            <div class="omr-hold-name">${NP.esc(sttStr + stuName + clsStr)}</div>
            <div style="font-size:12.5px; color:#058391; font-weight:700; margin-top:2px;">
              ${NP.esc(idStr)}${savedRec.vnedu_code ? ` • vnEdu: ${NP.esc(savedRec.vnedu_code)}` : ''}
            </div>
            ${graded.multiCount > 0 ? `<div style="margin-top:6px; font-size:12px; font-weight:800; color:#DC2626;">⚠ ${graded.multiCount} vị trí tô đúp (0 điểm)</div>` : ''}
            ${graded.formatErrorCount > 0 ? `<div style="margin-top:5px; font-size:12px; font-weight:800; color:#DC2626;">⚠ ${graded.formatErrorCount} câu Phần III tô lệch cột (0 điểm)</div>` : ''}
            ${faintAlerts && faintAlerts.length ? `<div style="margin-top:5px; font-size:12px; font-weight:800; color:#D97706;">⚠ Tô mờ cần kiểm tra: ${NP.esc(faintAlerts.slice(0, 6).join(', '))}</div>` : ''}
            ${cropUrl ? `<img src="${cropUrl}" style="height:44px; max-width:100%; object-fit:contain; border:1px solid #CBD5E1; border-radius:6px; margin-top:8px;" />` : ''}
            <div class="omr-hold-prog"><div class="omr-hold-fill" id="omr-hold-bar"></div></div>
            <div style="display:flex; gap:8px;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-hold-pin" style="flex:1;">Giữ xem lâu</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-hold-next" style="flex:1.4;">Tờ tiếp theo →</button>
            </div>
          </div>
        </div>`;

      const bar = document.getElementById('omr-hold-bar');
      if (sec > 0 && bar) {
        bar.style.transition = `transform ${sec}s linear`;
        requestAnimationFrame(() => { bar.style.transform = 'scaleX(0)'; });
        FS.holdTimer = setTimeout(() => resumeScan(true), sec * 1000);
      }
      document.getElementById('btn-hold-pin').onclick = (e) => {
        if (FS.holdTimer) { clearTimeout(FS.holdTimer); FS.holdTimer = null; }
        if (bar) { bar.style.transition = 'none'; bar.style.transform = 'scaleX(1)'; }
        e.currentTarget.textContent = 'Đang giữ';
        e.currentTarget.disabled = true;
      };
      document.getElementById('btn-hold-next').onclick = () => resumeScan(true);
    };

    const showInvalidCodePause = (out) => {
      FS.paused = true;
      if (camCfg.beep) NP.OMR.playBeep('error');
      if (camCfg.vibrate) NP.OMR.vibrateFeedback('error');
      const validCodes = Object.keys(s.answer_keys || {}).sort();
      holdSlot.innerHTML = `
        <div class="omr-hold-card">
          <div class="omr-hold-box" style="text-align:left;">
            <div style="font-size:15.5px; font-weight:900; color:#DC2626; margin-bottom:6px;">⚠ Mã đề "${NP.esc(out.examCodeScanned)}" chưa có đáp án</div>
            ${out.codeCropDataUrl ? `<div style="display:flex; align-items:center; gap:10px; margin-bottom:10px; padding:6px 8px; border-radius:9px; background:#F8FAFC; border:1px solid #CBD5E1;"><img src="${out.codeCropDataUrl}" style="height:46px; border-radius:5px; border:1px solid #CBD5E1;" /><span style="font-size:12.5px; color:#334155;">Đối chiếu ô <strong>8. Mã đề thi</strong> rồi chạm đúng mã đề bên dưới:</span></div>` : `<div style="font-size:12.5px; color:#475569; margin-bottom:10px;">Chọn đúng mã đề cho tờ phiếu này hoặc quét lại:</div>`}
            <div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px; margin-bottom:12px;">
              ${validCodes.map((cd) => `<button type="button" class="btn btn-primary" style="min-height:48px; font-size:15px; font-weight:900;" data-pick-cd="${NP.esc(cd)}">Mã ${NP.esc(cd)}</button>`).join('')}
            </div>
            <button type="button" class="btn btn-outline btn-block btn-sm" style="min-height:40px;" id="btn-inv-retry">Quét lại tờ này</button>
          </div>
        </div>`;
      holdSlot.querySelectorAll('[data-pick-cd]').forEach((b) => {
        b.onclick = async (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          const pickedCode = b.dataset.pickCd;
          holdSlot.querySelectorAll('[data-pick-cd]').forEach((x) => { x.disabled = true; });
          b.innerHTML = `<span class="spinner-sm"></span> Đang chấm...`;
          try {
            const reGraded = NP.OMR.gradeScannedSheet(out.scanned, s.answer_keys || {}, st, pickedCode);
            out.graded = reGraded;
            out.forcedCodePicked = pickedCode;
            if (shouldPauseForSbd(out)) {
              showConfirmSbdPause(out, pickedCode);
              return;
            }
            const saved = await saveGradedOutcome(ctx, out, null, pickedCode);
            FS.lastSig = out.scanned.signature;
            if (camCfg.beep) NP.OMR.playBeep('success');
            if (camCfg.vibrate) NP.OMR.vibrateFeedback('success');
            showScoreHoldCard(saved);
          } catch (err) {
            NP.toast('Lỗi chấm lại mã đề: ' + err.message, 'error');
            holdSlot.querySelectorAll('[data-pick-cd]').forEach((x) => { x.disabled = false; });
            b.textContent = 'Mã ' + pickedCode;
          }
        };
      });
      const rBtn = holdSlot.querySelector('#btn-inv-retry');
      if (rBtn) rBtn.onclick = () => resumeScan(false);
    };

    const showConfirmSbdPause = (out, forcedCode = '') => {
      FS.paused = true;
      if (camCfg.beep) NP.OMR.playBeep('warn');
      if (camCfg.vibrate) NP.OMR.vibrateFeedback('warn');
      const sugg = out.studentMatch?.suggestions || [];
      const pool = NP.Roster ? NP.Roster.getCombinedStudentsForOmr() : (NP.state.students || []);

      holdSlot.innerHTML = `
        <div class="omr-hold-card">
          <div class="omr-hold-box" style="text-align:left;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <strong style="color:#B45309; font-size:14px;">Chưa khớp SBD (${NP.esc(out.scanned.sbd || 'Trống')})</strong>
              <strong style="color:#DC2626; font-size:18px;">${out.graded.total_score.toFixed(2)}đ</strong>
            </div>
            <img src="${out.nameCropDataUrl}" style="width:100%; height:56px; object-fit:contain; border:1px solid #CBD5E1; border-radius:8px; background:#F8FAFC; margin-bottom:8px;" />
            ${sugg.length ? `
              <div style="font-size:11.5px; font-weight:700; color:#475569; margin-bottom:4px;">Gợi ý gần khớp (chạm để lưu):</div>
              <div style="display:flex; flex-direction:column; gap:5px; margin-bottom:8px;">
                ${sugg.map((stItem, idx) => `<button type="button" class="btn btn-soft btn-sm" style="justify-content:space-between;" data-sugg-idx="${idx}"><span>${NP.esc(stItem.full_name)} (${NP.esc(stItem.class_code)})</span><span class="code-mono">${NP.esc(stItem.exam_sbd || stItem.vnedu_last8 || '')}</span></button>`).join('')}
              </div>` : ''}
            <div style="display:flex; gap:6px; margin-bottom:6px;">
              <input id="fs-stu-search" class="form-control" placeholder="Gõ hoặc bấm Micro đọc tên / 4 số cuối..." style="font-size:13px; flex:1;" />
              <button type="button" class="btn btn-soft btn-sm" id="fs-stu-mic" title="Đọc tên hoặc 4 số cuối bằng giọng nói" style="flex-shrink:0; padding:0 10px;">${NP.icon('mic', 'ico-sm')}</button>
            </div>
            <div id="fs-stu-hits" style="max-height:110px; overflow-y:auto; display:flex; flex-direction:column; gap:4px; margin-bottom:10px;"></div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-sbd-retry" style="flex:1;">Quét lại</button>
              <button type="button" class="btn btn-warm btn-sm" id="btn-sbd-save-anon" style="flex:1.2;">Lưu chưa gắn tên</button>
            </div>
          </div>
        </div>`;

      const pickAndSave = async (stuObj) => {
        const saved = await saveGradedOutcome(ctx, out, stuObj, forcedCode || out.forcedCodePicked || '');
        FS.lastSig = out.scanned.signature;
        if (camCfg.beep) NP.OMR.playBeep('success');
        showScoreHoldCard(saved);
      };
      holdSlot.querySelectorAll('[data-sugg-idx]').forEach((b) => { b.onclick = () => pickAndSave(sugg[Number(b.dataset.suggIdx)]); });
      const sInp = document.getElementById('fs-stu-search'), hitsBox = document.getElementById('fs-stu-hits'), micBtn = document.getElementById('fs-stu-mic');
      const runStuSearch = () => {
        const q = NP.removeAccents(sInp.value.trim());
        if (q.length < 2) { hitsBox.innerHTML = ''; return; }
        const hits = pool.filter((x) => NP.removeAccents(`${x.full_name} ${x.class_code} ${x.exam_sbd || ''} ${x.vnedu_code || ''}`).includes(q)).slice(0, 6);
        hitsBox.innerHTML = hits.map((x, i) => `<button type="button" class="btn btn-outline btn-sm" style="justify-content:space-between; font-size:12px;" data-hit-i="${i}"><span>${NP.esc(x.full_name)} (${NP.esc(x.class_code)})</span><span class="code-mono">${NP.esc(x.exam_sbd || x.vnedu_last8 || '')}</span></button>`).join('');
        hitsBox.querySelectorAll('[data-hit-i]').forEach((b) => { b.onclick = () => pickAndSave(hits[Number(b.dataset.hitI)]); });
      };
      sInp.oninput = runStuSearch;
      if (micBtn) {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) micBtn.style.display = 'none';
        else micBtn.onclick = () => {
          try {
            const rec = new SR();
            rec.lang = 'vi-VN'; rec.interimResults = false; rec.maxAlternatives = 1;
            micBtn.style.background = '#DC2626'; micBtn.style.color = '#fff';
            rec.onresult = (ev) => {
              const txt = (ev.results?.[0]?.[0]?.transcript || '').trim();
              if (txt) { sInp.value = txt; runStuSearch(); }
            };
            rec.onend = () => { micBtn.style.background = ''; micBtn.style.color = ''; };
            rec.onerror = () => { micBtn.style.background = ''; micBtn.style.color = ''; };
            rec.start();
          } catch (e) {}
        };
      }
      document.getElementById('btn-sbd-retry').onclick = () => resumeScan(false);
      document.getElementById('btn-sbd-save-anon').onclick = () => pickAndSave(null);
    };

    let lastGuideKey = '';
    const syncGuideToVideo = (vw, vh) => {
      if (!vw || !vh || !guideEl) return;
      const vR = videoEl.getBoundingClientRect();
      const key = `${vw}x${vh}@${Math.round(vR.width)}x${Math.round(vR.height)}`;
      if (key === lastGuideKey) return;
      lastGuideKey = key;
      const sc = Math.min(vR.width / vw, vR.height / vh);
      const dispW = vw * sc, dispH = vh * sc;
      // Khớp khung hướng dẫn A4 (1 : 1.410) nằm trọn 100% bên trong vùng hình thật của cảm biến 4:3!
      const gH = Math.max(180, Math.min(dispH * 0.90, dispW * 0.92 * 1.410, vR.height - 148));
      const gW = gH / 1.410;
      guideEl.style.width = Math.round(gW) + 'px';
      guideEl.style.height = Math.round(gH) + 'px';
    };

    const tickFrame = async (manual = false) => {
      if (!FS.open || FS.paused || FS.processing || !videoEl.videoWidth) return;
      const vw = videoEl.videoWidth, vh = videoEl.videoHeight;
      syncGuideToVideo(vw, vh);
      const tScale = Math.min(1, 720 / Math.max(vw, vh));
      const tw = Math.max(160, Math.round(vw * tScale)), th = Math.max(160, Math.round(vh * tScale));
      if (lastTrackW !== tw || lastTrackH !== th) {
        trackCanvas.width = tw; trackCanvas.height = th;
        lastTrackW = tw; lastTrackH = th;
      }
      trackCtx.drawImage(videoEl, 0, 0, tw, th);

      const trackRois = computeVideoRois(videoEl, guideEl, tw, th);
      const det = NP.OMR.detectFourCorners(trackCanvas, trackRois);
      drawArOverlay(det, tw, th);

      ['tl', 'tr', 'bl', 'br'].forEach((k) => {
        const el = ov.querySelector(`#fsc-${k}`);
        if (!el) return;
        const cPt = det.corners && det.corners[k];
        el.classList.toggle('hit', !!(cPt && !cPt.inferred));
        el.classList.toggle('inferred', !!(cPt && cPt.inferred));
      });
      lPill.style.display = (det.lighting === 'too_dark' || det.lighting === 'dim') ? 'inline-flex' : 'none';
      lPill.textContent = det.lighting === 'too_dark' ? 'Quá tối — Bật Đèn Flash' : 'Hơi thiếu sáng — Có thể bật Flash';

      if (!det.foundAll) {
        FS.sawBlank = true;
        cPill.className = 'omr-fs-pill';
        cPill.textContent = det.lighting === 'too_dark' ? 'Đưa vào tờ phiếu đủ sáng' : `Canh góc phiếu: ${det.foundCount}/4`;
        FS.stabilizer.reset();
        if (manual) {
          if (camCfg.beep) NP.OMR.playBeep('error');
          NP.toast(`Mới thấy ${det.foundCount}/4 góc phiếu — đưa tối thiểu 3 ô đen vào khung trắng!`, 'warn');
        }
        return;
      }

      const stab = FS.stabilizer.push(det);
      cPill.className = 'omr-fs-pill ok';
      if (stab.ready || manual) {
        cPill.textContent = det.is3CornerLock ? '✓ Khóa 3/4 góc — Đang chấm...' : '✓ Khóa 4/4 góc — Đang chấm...';
      } else {
        cPill.textContent = det.is3CornerLock
          ? `✓ Khớp 3/4 góc (tự suy góc 4) — Giữ yên (${stab.streak}/2)`
          : `✓ Khớp 4/4 góc — Giữ yên (${stab.streak}/2)`;
      }
      if (!manual && !stab.ready) return;

      FS.processing = true;
      try {
        // Chuyển sang chụp HD (tái sử dụng hdCanvas, không cấp phát lại bộ nhớ!)
        if (hdCanvas.width !== vw || hdCanvas.height !== vh) { hdCanvas.width = vw; hdCanvas.height = vh; }
        hdCtx.drawImage(videoEl, 0, 0, vw, vh);

        const invX = vw / tw, invY = vh / th;
        const scalePt = (pt) => pt ? { x: pt.x * invX, y: pt.y * invY, inferred: !!pt.inferred } : null;
        const hdHintCorners = {
          tl: scalePt(det.corners.tl), tr: scalePt(det.corners.tr),
          bl: scalePt(det.corners.bl), br: scalePt(det.corners.br)
        };
        const hdRois = computeVideoRois(videoEl, guideEl, vw, vh);

        let primaryCanvas = hdCanvas;
        const extraCanvases = [];
        if (!manual && videoEl.videoWidth) {
          const sh1 = NP.OMR.measureCanvasSharpness ? NP.OMR.measureCanvasSharpness(hdCanvas, hdHintCorners) : 10;
          await new Promise((r) => setTimeout(r, 55));
          if (FS.open && !FS.paused && videoEl.videoWidth) {
            if (hdCanvas2.width !== vw || hdCanvas2.height !== vh) { hdCanvas2.width = vw; hdCanvas2.height = vh; }
            hdCtx2.drawImage(videoEl, 0, 0, vw, vh);
            const sh2 = NP.OMR.measureCanvasSharpness ? NP.OMR.measureCanvasSharpness(hdCanvas2, hdHintCorners) : 10;
            if (sh2 > sh1 * 1.08) {
              primaryCanvas = hdCanvas2;
              if (sh1 >= sh2 * 0.80) extraCanvases.push(hdCanvas);
            } else if (sh2 >= sh1 * 0.80) {
              extraCanvases.push(hdCanvas2);
            }
          }
        }

        const out = NP.OMR.processCanvas(primaryCanvas, {
          structure: st, answerKeys: s.answer_keys || {},
          forcedExamCode: ctx.forcedExamCode || '',
          sensitivity: camCfg.sensitivity || 'normal',
          idMode: st.id_mode || 'auto',
          preferredClassIds: (NP.state.classes || []).map((c) => c.code),
          rois: hdRois, hintCorners: hdHintCorners,
          requireValidExamCode: true, extraCanvases
        });
        if (!out.ok) {
          if (out.reason === 'invalid_exam_code') {
            clearAr();
            showInvalidCodePause(out);
          } else if (out.reason === 'not_authentic_sheet' || out.reason === 'not_cv1239_sheet') {
            cPill.className = 'omr-fs-pill warn';
            cPill.textContent = `Chưa rõ mẫu phiếu (${out.verifiedAnchors || 0}/29 mốc) — Giữ phẳng hơn`;
            FS.stabilizer.reset();
            if (manual) {
              if (camCfg.beep) NP.OMR.playBeep('error');
              NP.toast(`Chưa nhận đủ mốc nội bộ (${out.verifiedAnchors || 0}/29). Giữ tờ phiếu phẳng & đủ sáng!`, 'warn');
            }
          } else if (manual) {
            if (camCfg.beep) NP.OMR.playBeep('error');
            NP.toast('Chưa khóa được mẫu phiếu — đưa 3 hoặc 4 ô đen góc vào khung trắng.', 'warn');
          }
          return;
        }
        if (!manual && !FS.sawBlank && out.scanned.signature === FS.lastSig) {
          cPill.className = 'omr-fs-pill warn';
          cPill.textContent = 'Tờ này vừa chấm xong — Đặt tờ mới!';
          return;
        }
        clearAr();
        if (shouldPauseForSbd(out)) {
          showConfirmSbdPause(out);
          return;
        }
        const saved = await saveGradedOutcome(ctx, out, null, '');
        FS.lastSig = out.scanned.signature;
        if (camCfg.beep) NP.OMR.playBeep('success');
        if (camCfg.vibrate) NP.OMR.vibrateFeedback('success');
        showScoreHoldCard(saved);
      } catch (err) {
        const msg = String(err?.message || 'Lỗi xử lý ảnh');
        cPill.className = 'omr-fs-pill warn';
        cPill.textContent = `Lỗi: ${msg.slice(0, 48)}`;
        if (manual) NP.toast(msg, 'error');
      } finally {
        FS.processing = false;
      }
    };

    ov.querySelector('#fs-exit').onclick = () => { closeFullscreenCamera(); ctx.onExit(); };
    ov.querySelector('#fs-list').onclick = () => { closeFullscreenCamera(); ctx.onGoResults(); };
    ov.querySelector('#fs-snap').onclick = () => { NP.OMR.unlockAudio(); tickFrame(true); };
    ov.querySelector('#fs-flash').onclick = async (e) => {
      FS.torchOn = !FS.torchOn;
      const ok = await NP.OMR.toggleTorch(FS.stream, FS.torchOn);
      if (!ok) { FS.torchOn = false; NP.toast('Trình duyệt máy này chưa hỗ trợ đèn Flash.', 'warn'); }
      else e.currentTarget.classList.toggle('on', FS.torchOn);
    };
    ov.querySelector('#fs-hold-toggle').onclick = () => {
      const cyc = [1, 1.5, 2, 3, 4, 0];
      const curIdx = cyc.indexOf(Number(camCfg.holdSec));
      const nxt = cyc[(curIdx >= 0 ? curIdx + 1 : 1) % cyc.length];
      camCfg.holdSec = nxt; saveCamCfg(camCfg);
      const vnTxt = String(nxt).replace('.', ',');
      ov.querySelector('#fs-hold-lbl').textContent = nxt ? `${vnTxt}s` : 'Chạm';
      NP.toast(nxt ? `Chuyển phiếu sau ${vnTxt} giây` : 'Dừng hẳn tới khi bấm Tờ tiếp theo', 'info');
    };

    const lensRow = ov.querySelector('#fs-lens-row');
    let activeDevId = '';
    const isInAppWebview = /Zalo|FBAN|FBAV|Instagram|Line/i.test(navigator.userAgent || '');
    if (isInAppWebview) {
      NP.toast('Đang mở trong ứng dụng Zalo/FB — hãy mở bằng Safari (iPhone) hoặc Chrome (Android) để camera nét & góc rộng nhất!', 'warn');
    }

    const startOmrStream = async (devId = '') => {
      if (FS.timer) { clearInterval(FS.timer); FS.timer = null; }
      if (FS.stream) { NP.OMR.stopCameraStream(FS.stream, videoEl); FS.stream = null; }
      FS.torchOn = false;
      ov.querySelector('#fs-flash')?.classList.remove('on');
      const cam = await NP.OMR.openRearCamera(videoEl, { width: 1600, height: 1200, deviceId: devId || undefined });
      FS.stream = cam.stream;
      activeDevId = cam.deviceId || devId || '';
      lastGuideKey = '';
      FS.stabilizer.reset();
      FS.timer = setInterval(() => tickFrame(false), 110);
      renderOmrLenses();
    };

    const renderOmrLenses = async () => {
      if (!lensRow || !NP.OMR.listRearCameras) return;
      const cams = await NP.OMR.listRearCameras();
      if (cams.length <= 1) {
        lensRow.innerHTML = isInAppWebview ? `<span class="omr-fs-pill warn" style="font-size:10.5px;">Mở bằng Safari/Chrome để nét hơn</span>` : '';
        return;
      }
      const shown = cams.filter((c) => c.kind !== 'macro' && c.kind !== 'tele').slice(0, 4);
      const list = shown.length >= 2 ? shown : cams.slice(0, 3);
      lensRow.innerHTML = list.map((c) => `
        <button type="button" class="omr-fs-lens ${c.deviceId === activeDevId ? 'active' : ''}" data-omr-dev="${NP.esc(c.deviceId)}">${NP.esc(c.shortLabel)}</button>
      `).join('');
      lensRow.querySelectorAll('[data-omr-dev]').forEach((b) => {
        b.onclick = () => startOmrStream(b.dataset.omrDev).catch((err) => NP.toast(err.message, 'warn'));
      });
    };

    try {
      await startOmrStream('');
    } catch (err) {
      closeFullscreenCamera();
      NP.toast(err.message, 'error');
    }
  }

  // ===================================================================
  // 4. CHẤM HÀNG LOẠT TỪ ẢNH CHỤP SẴN / CAMERA GỐC
  // ===================================================================
  async function handlePhotoBatch(ctx, fileList, statusEl) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const s = ctx.session, st = ctx.struct, camCfg = ctx.camCfg;
    let okCnt = 0; const fails = [];

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (statusEl) {
        statusEl.style.display = 'block';
        statusEl.innerHTML = `<div class="info-banner teal"><span class="spinner-sm" style="border-color:var(--bg-soft); border-top-color:var(--primary);"></span><div>Đang chấm ${i + 1}/${files.length}: <strong>${NP.esc(f.name)}</strong>...</div></div>`;
      }
      try {
        const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(f); });
        const sc = img.width > 1600 ? (1600 / img.width) : 1;
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(img.src);

        const out = NP.OMR.processCanvas(cv, {
          structure: st, answerKeys: s.answer_keys || {},
          forcedExamCode: ctx.forcedExamCode || '',
          sensitivity: camCfg.sensitivity || 'normal',
          idMode: st.id_mode || 'auto',
          requireValidExamCode: false
        });
        if (out.ok) { await saveGradedOutcome(ctx, out, null, ''); okCnt++; }
        else fails.push(`${f.name} (${out.reason === 'not_authentic_sheet' ? 'Không đúng mẫu phiếu' : `${out.foundCount || 0}/4 góc`})`);
      } catch (e) { fails.push(`${f.name} (Lỗi ảnh)`); }
    }

    if (camCfg.beep && okCnt > 0) NP.OMR.playBeep('success');
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.innerHTML = `<div class="info-banner ${fails.length ? 'warm' : 'success'}">${NP.icon(fails.length ? 'alert' : 'check', 'ico-sm')}<div><strong>Chấm thành công ${okCnt}/${files.length} ảnh</strong>${fails.length ? `<div style="margin-top:4px; font-size:12px;">Cần chụp lại: ${NP.esc(fails.join('; '))}</div>` : ''}</div></div>`;
    }
    if (ctx.onAfterBatch) ctx.onAfterBatch();
  }

  // ===================================================================
  // 5. CHIA SẺ & LƯU HỒ SƠ BÀI CHẤM (PDF GỘP ZALO / ZIP / JPG / EXCEL)
  // ===================================================================
  async function collectSheetPages(session, results, ids) {
    const items = [];
    for (const id of ids) {
      const rec = results.find((r) => r.id === id);
      if (!rec) continue;
      const best = await NP.OMR.ImageVault.getBest(id, rec.image_url || '', rec.name_crop_url || '');
      const sheetDataUrl = best?.sheetDataUrl || NP.OMR.buildFallbackSummarySheetDataUrl(rec, session);
      items.push({ rec, sheetDataUrl });
    }
    return items;
  }

  async function exportOrSharePdf(session, results, ids, forceDownload = false) {
    NP.toast(`Đang gộp ${ids.length} bài thành 1 file PDF A4...`, 'info');
    const items = await collectSheetPages(session, results, ids);
    if (!items.length) return NP.toast('Chưa có bài chấm để xuất.', 'warn');
    const pdfBlob = NP.CV1239.buildImagesPdfBlob(items.map((x) => x.sheetDataUrl));
    const safeTitle = String(session.title || 'HoSoBaiLam').replace(/[^\w\u00C0-\u1EF9]+/g, '_').slice(0, 36);
    const fname = `${safeTitle}_${items.length}Bai.pdf`;
    if (forceDownload) {
      downloadBlob(pdfBlob, fname);
      NP.toast(`Đã lưu file PDF (${fname}) về máy!`, 'success');
      return;
    }
    const res = await NP.CV1239.shareOrDownloadFile(pdfBlob, fname, `Hồ sơ bài chấm ${session.title}`);
    if (res.downloaded) NP.toast(`Đã tải file PDF (${fname})!`, 'success');
  }

  async function exportOrShareZip(session, results, ids) {
    if (typeof window.JSZip === 'undefined') return NP.toast('Thư viện nén ZIP đang tải.', 'warn');
    NP.toast(`Đang nén ${ids.length} ảnh phiếu chấm...`, 'info');
    const items = await collectSheetPages(session, results, ids);
    if (!items.length) return NP.toast('Chưa có bài để nén.', 'warn');
    const zip = new window.JSZip();
    items.forEach(({ rec, sheetDataUrl }, idx) => {
      const nm = (rec.student_full_name || rec.student_name_manual || rec.sbd_scanned || rec.id.slice(0, 6)).replace(/[^\w\u00C0-\u1EF9]+/g, '_');
      zip.file(`${String(idx + 1).padStart(2, '0')}_${nm}_${rec.total_score ?? 0}d.jpg`, dataUrlToBase64(sheetDataUrl), { base64: true });
    });
    const blob = await zip.generateAsync({ type: 'blob' });
    const safeTitle = String(session.title || 'PhieuCham').replace(/[^\w\u00C0-\u1EF9]+/g, '_').slice(0, 36);
    const res = await NP.CV1239.shareOrDownloadFile(blob, `${safeTitle}_${items.length}Anh.zip`, 'Gói ảnh phiếu chấm');
    if (res.downloaded) NP.toast(`Đã tải gói ZIP (${items.length} ảnh)!`, 'success');
  }

  async function exportOrShareImages(session, results, ids, tryShare = true) {
    const items = await collectSheetPages(session, results, ids);
    if (!items.length) return;
    if (items.length > 3) {
      NP.toast(`Đang nén ${items.length} ảnh thành 1 gói ZIP để lưu nhanh...`, 'info');
      return await exportOrShareZip(session, results, ids);
    }
    for (const { rec, sheetDataUrl } of items) {
      const nm = (rec.student_full_name || rec.sbd_scanned || rec.id.slice(0, 6)).replace(/[^\w\u00C0-\u1EF9]+/g, '_');
      const bin = atob(dataUrlToBase64(sheetDataUrl)), arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      const blob = new Blob([arr], { type: 'image/jpeg' });
      if (tryShare) await NP.CV1239.shareOrDownloadFile(blob, `Phieu_${nm}.jpg`, `Bài làm ${nm}`);
      else downloadBlob(blob, `Phieu_${nm}.jpg`);
    }
    NP.toast(`Đã xử lý ${items.length} ảnh!`, 'success');
  }

  function exportOmrExcelVnEdu(session, results) {
    if (window.NP_V35_EXCEL && typeof window.NP_V35_EXCEL.exportOmrAnalyticsExcel === 'function') return window.NP_V35_EXCEL.exportOmrAnalyticsExcel(session, results);
    if (typeof window.XLSX === 'undefined') return NP.toast('Thư viện Excel đang tải.', 'warn');
    const wb = window.XLSX.utils.book_new();
    const pool = NP.Roster ? NP.Roster.getCombinedStudentsForOmr() : (NP.state.students || []).filter((x) => !x.is_archived);
    const resByVn = new Map(), resBySbd = new Map(), used = new Set();

    results.forEach((r) => {
      if (r.vnedu_code) resByVn.set(String(r.vnedu_code), r);
      const sbd8 = String(r.exam_sbd || r.sbd_scanned || '').replace(/\D/g, '');
      if (sbd8.length >= 6) resBySbd.set(sbd8, r);
    });

    const touchedCls = new Set(results.map((r) => r.class_code).filter(Boolean));
    const byCls = new Map();
    pool.forEach((st) => {
      if (touchedCls.size && !touchedCls.has(st.class_code)) return;
      if (!byCls.has(st.class_code)) byCls.set(st.class_code, []);
      byCls.get(st.class_code).push(st);
    });

    [...byCls.keys()].sort().forEach((clsCode) => {
      const rows = byCls.get(clsCode).sort((a, b) => (a.order_index || 999) - (b.order_index || 999)).map((st) => {
        const r = (st.vnedu_code && resByVn.get(st.vnedu_code)) || (st.exam_sbd && resBySbd.get(st.exam_sbd)) || null;
        if (r) used.add(r.id);
        return {
          'STT': st.order_index, 'Mã học sinh (vnEdu)': st.vnedu_code, 'SBD (8 số)': st.exam_sbd || '',
          'Họ đệm': st.last_name, 'Tên': st.first_name, 'Lớp': clsCode,
          'Mã đề': r ? r.exam_code_scanned : '', 'Điểm tổng': r ? Number(r.total_score) : '',
          'Phần I': r ? Number(r.score_p1) : '', 'Phần II': r ? Number(r.score_p2) : '',
          'Phần III': r ? Number(r.score_p3) : '', 'Tự luận': r ? Number(r.score_p4 || 0) : ''
        };
      });
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(rows), clsCode.slice(0, 31));
    });

    const unmatched = results.filter((r) => !used.has(r.id));
    if (unmatched.length) {
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(unmatched.map((r, i) => ({
        'STT': i + 1, 'SBD': r.sbd_scanned, 'Tên ghi tay': r.student_name_manual,
        'Mã đề': r.exam_code_scanned, 'Điểm tổng': Number(r.total_score),
        'P1': Number(r.score_p1), 'P2': Number(r.score_p2), 'P3': Number(r.score_p3), 'P4': Number(r.score_p4 || 0)
      }))), 'ChuaGanTen');
    }
    window.XLSX.writeFile(wb, `BangDiem_${session.title.replace(/\s+/g, '_')}.xlsx`);
    NP.toast('Đã xuất bảng điểm Excel theo đúng STT lớp!', 'success');
  }

  async function pushOmrGoogleSheet(session, results) {
    const hook = NP.state?.session?.user?.google_sheet_webhook;
    if (!hook) return NP.toast('Gắn link Google Sheets ở mục Tài khoản & Drive trước nhé!', 'warn');
    const headers = ['STT', 'Lớp', 'Mã vnEdu', 'SBD', 'Họ và tên', 'Mã đề', 'Điểm tổng', 'P1', 'P2', 'P3', 'Tự luận'];
    const rows = results.map((r, i) => [
      r.order_index || (i + 1), r.class_code || '', r.vnedu_code || '', r.exam_sbd || r.sbd_scanned || '',
      r.student_full_name || r.student_name_manual || '', r.exam_code_scanned,
      Number(r.total_score), Number(r.score_p1), Number(r.score_p2), Number(r.score_p3), Number(r.score_p4 || 0)
    ]);
    try {
      await NP.pushToGoogleSheet(hook, `OMR_${session.title}`, headers, rows);
      NP.toast('Đã đẩy điểm sang Google Sheets!', 'success');
    } catch (err) { NP.toast(err.message, 'error'); }
  }

  // ===================================================================
  // 6. ĐỒ THỊ CỘT PHỔ ĐIỂM 10 KHOẢNG VECTOR SVG TRỰC QUAN
  // ===================================================================
  function topRoundedBarPath(x, y, w, h, r) {
    const cr = Math.max(0, Math.min(r, w / 2, h));
    const x0 = x.toFixed(1), x1 = (x + cr).toFixed(1), x2 = (x + w - cr).toFixed(1), x3 = (x + w).toFixed(1);
    const y0 = y.toFixed(1), y1 = (y + cr).toFixed(1), yb = (y + h).toFixed(1);
    return `M${x0},${yb} V${y1} Q${x0},${y0} ${x1},${y0} H${x2} Q${x3},${y0} ${x3},${y1} V${yb} Z`;
  }

  function buildScoreHistogramSvg(scores, avgNum, maxScale = 10) {
    const topMax = Math.max(1, Math.ceil(Number(maxScale) || 10));
    const binCount = topMax;
    const bins = new Array(binCount).fill(0);
    scores.forEach((v) => { bins[v >= topMax ? (binCount - 1) : Math.max(0, Math.min(binCount - 1, Math.floor(v)))]++; });
    const rawMax = Math.max(1, ...bins);
    const axisMax = Math.max(4, Math.ceil(rawMax / 4) * 4);

    const W = 540, H = 256, pL = 36, pR = 14, pT = 50, pB = 34;
    const plotW = W - pL - pR, plotH = H - pT - pB, baseY = pT + plotH;
    const labels = Array.from({ length: binCount }, (_, i) => `${i}-${i + 1}`);
    const colW = plotW / binCount, barW = Math.min(58, colW * 0.62);

    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const y = (baseY - (i / 4) * plotH).toFixed(1);
      grid += `<line x1="${pL}" y1="${y}" x2="${W - pR}" y2="${y}" stroke="${i === 0 ? '#94A3B8' : '#E2E8F0'}" stroke-width="${i === 0 ? '1.4' : '1'}"/>` +
        `<text x="${pL - 6}" y="${(Number(y) + 4).toFixed(1)}" text-anchor="end" font-size="10.5" font-weight="600" fill="#64748B">${Math.round((axisMax * i) / 4)}</text>`;
    }

    let bars = '';
    let valueLabels = '';
    let xLabels = '';
    bins.forEach((cnt, idx) => {
      const rawH = (cnt / axisMax) * plotH;
      // Cột = 0 không vẽ (tuyệt đối không thò xuống dưới 0); cột > 0 luôn có chiều cao tối thiểu 12px nằm trên trục 0
      const bh = cnt > 0 ? Math.max(12, Math.min(plotH, rawH)) : 0;
      const x = pL + idx * colW + (colW - barW) / 2;
      const y = baseY - bh;
      const cx = (x + barW / 2).toFixed(1);
      const pctMid = (idx + 0.5) / binCount;
      const fill = pctMid < 0.5 ? '#EF4444' : pctMid < 0.65 ? '#F59E0B' : pctMid < 0.8 ? '#07A4B5' : '#16A34A';

      bars += `<g class="omr-hist-bar" data-bin="${idx}" style="cursor:pointer;">` +
        `<rect x="${(x - 4).toFixed(1)}" y="${pT}" width="${(barW + 8).toFixed(1)}" height="${plotH}" fill="transparent"/>` +
        (cnt > 0 ? `<path d="${topRoundedBarPath(x, y, barW, bh, 4.5)}" fill="${fill}"/>` : '') +
        `</g>`;

      if (cnt > 0) {
        valueLabels += `<text x="${cx}" y="${(y - 6).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="800" fill="currentColor" style="paint-order:stroke; stroke:var(--surface, #FFFFFF); stroke-width:3px; stroke-linejoin:round;">${cnt}</text>`;
      }
      xLabels += `<text x="${cx}" y="${H - 11}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#475569">${labels[idx]}</text>`;
    });

    let avgLine = '';
    if (!isNaN(avgNum) && scores.length) {
      const axNum = pL + (Math.min(topMax, Math.max(0, avgNum)) / topMax) * plotW;
      const ax = axNum.toFixed(1);
      const pillW = 74, pillH = 20, pillY = 4;
      const pillX = Math.max(pL, Math.min(W - pR - pillW, axNum - pillW / 2));
      avgLine =
        `<line x1="${ax}" y1="${pillY + pillH}" x2="${ax}" y2="${baseY}" stroke="#0F172A" stroke-width="1.7" stroke-dasharray="4,3" opacity="0.82"/>` +
        `<rect x="${pillX.toFixed(1)}" y="${pillY}" width="${pillW}" height="${pillH}" rx="10" fill="#0F172A"/>` +
        `<text x="${(pillX + pillW / 2).toFixed(1)}" y="${(pillY + 13.8).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#FFFFFF">TB: ${avgNum.toFixed(2)}</text>`;
    }

    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block; color:var(--text-main);">${grid}${bars}${avgLine}<line x1="${pL}" y1="${baseY}" x2="${W - pR}" y2="${baseY}" stroke="#475569" stroke-width="1.5"/>${valueLabels}${xLabels}</svg>`;
  }

  NP.OMR_CAM = {
    version: 'V5.2',
    loadCamCfg,
    saveCamCfg,
    loadOfflineResults,
    saveOfflineResultRecord,
    removeOfflineResultRecord,
    syncOfflineResults,
    closeFullscreenCamera,
    openFullscreenScanner,
    handlePhotoBatch,
    exportOrSharePdf,
    exportOrShareZip,
    exportOrShareImages,
    exportOmrExcelVnEdu,
    pushOmrGoogleSheet,
    buildScoreHistogramSvg
  };
})();
