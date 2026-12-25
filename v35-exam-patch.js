// =====================================================================
// THẦY PHÚ VẬT LÝ — v35-exam-patch.js (GIAI ĐOẠN 2.1)
// Nâng cấp Phòng thi Trực tuyến & Hiển thị Đề thi:
// 1. Chia cột đáp án linh động 4 / 2 / 1 theo đo pixel thực sau KaTeX
// 2. Chống tràn khung công thức (Overflow Guard), chống rơi dấu câu,
//    chống bẻ âm tiết tiếng Việt, căn giữa ảnh & chú thích Hình
// 3. Lá chắn chống báo gian lận oan khi bật bàn phím ảo trên Mobile
// 4. Tối ưu ô nhập Phần III (4 ký tự) & Tự luận chống auto-zoom iOS
// =====================================================================

(function () {
  if (window.NP_V35_EXAM && window.NP_V35_EXAM.__loaded) return;

  const isTouchDevice = () =>
    window.matchMedia('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0;

  // Trạng thái theo dõi bàn phím ảo & ô nhập liệu trên di động
  const shieldState = {
    typingActive: false,
    lastInputInteraction: 0,
    lastViewportChange: 0,
    baseViewportHeight: window.visualViewport ? window.visualViewport.height : window.innerHeight,
    keyboardLikelyOpen: false
  };

  // ===================================================================
  // 1. BỔ SUNG CSS CHUYÊN BIỆT CHO PHÒNG THI (CHỐNG TRÀN & CHỐNG ZOOM)
  // ===================================================================
  function injectExamStyle() {
    if (document.getElementById('v35-exam-patch-style')) return;
    const style = document.createElement('style');
    style.id = 'v35-exam-patch-style';
    style.textContent = `
      /* Khóa tràn khung cho từng đáp án & câu hỏi */
      .q-block, .mcq-grid, .mcq-opt, .tf-row, .q-stem {
        min-width: 0 !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
      }

      /* Giữ nguyên từ tiếng Việt, tuyệt đối không bẻ giữa âm tiết */
      .mcq-opt, .mcq-opt .q-content, .tf-text-wrap, .tf-text-wrap .q-content, .q-stem {
        word-break: normal !important;
        overflow-wrap: break-word !important;
        hyphens: none !important;
      }

      /* Khung công thức dài tự cuộn ngang mượt thay vì đâm thủng viền */
      .v35-math-scroll {
        max-width: 100% !important;
        overflow-x: auto !important;
        overflow-y: hidden !important;
        -webkit-overflow-scrolling: touch;
        padding-bottom: 2px;
      }
      .mcq-opt .katex-display,
      .q-stem .katex-display,
      .q-content .katex-display {
        margin: 0.45em 0 !important;
        max-width: 100% !important;
        overflow-x: auto !important;
        overflow-y: hidden !important;
      }
      .mcq-opt .katex {
        font-size: 1.04em;
        line-height: 1.35;
      }

      /* Hình minh họa & chú thích Hình 1, Hình 2 căn giữa gọn đẹp */
      .q-stem img, .q-content img {
        display: block;
        margin: 8px auto;
        max-width: 100%;
        height: auto;
        border-radius: 8px;
      }
      .v35-fig-caption {
        display: block !important;
        width: 100% !important;
        text-align: center !important;
        font-style: italic !important;
        font-size: 13.5px !important;
        color: var(--text-sub, #475569) !important;
        margin: 4px 0 12px !important;
      }

      /* Căn thẳng hàng nhãn A. B. C. D. và nội dung công thức phân số */
      .mcq-opt {
        display: flex !important;
        align-items: center !important;
        gap: 8px !important;
        padding: 10px 13px !important;
        min-height: 46px !important;
      }
      .mcq-opt.is-multiline {
        align-items: flex-start !important;
      }
      .mcq-opt-label {
        font-weight: 800 !important;
        flex-shrink: 0 !important;
        min-width: 22px;
        line-height: 1.45;
      }
      .mcq-opt .q-content {
        flex: 1 1 auto !important;
        line-height: 1.5;
      }

      /* Chống Safari iOS tự zoom khi gõ vào ô Trả lời ngắn / Tự luận */
      .short-answer-wrap input,
      .exam-paper input[type="text"],
      .exam-paper input[type="number"],
      .exam-paper textarea {
        font-size: 16px !important;
      }

      /* Thanh lọc / điều hướng phòng thi gọn gàng trên điện thoại */
      @media (max-width: 640px) {
        .exam-paper {
          padding: 12px !important;
        }
        .q-block {
          padding: 12px !important;
        }
        .tf-row {
          flex-direction: column !important;
          align-items: stretch !important;
          gap: 8px !important;
        }
        .tf-btn-group {
          justify-content: flex-end !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  // ===================================================================
  // 2. NÂNG CẤP ƯỚC LƯỢNG CỘT SƠ BỘ (NP.detectMcqCols)
  // ===================================================================
  function smartDetectMcqCols(opts) {
    if (!Array.isArray(opts) || !opts.length) return 'cols-2';
    let maxScore = 0;
    for (const o of opts) {
      const raw = String(o && o.text != null ? o.text : '');
      if (/<img|!\[|<table|\\\\|\\begin\{/i.test(raw)) return 'cols-1';

      // Ước lượng độ rộng hiển thị của công thức LaTeX & văn bản thuần
      const hasFrac = /\\frac|\\dfrac|\\sqrt/.test(raw);
      const clean = raw
        .replace(/\$\$?/g, '')
        .replace(/\\(text|mathrm|mathbf|left|right|cdot|times|circ|Delta|alpha|beta|gamma|mu|lambda|omega|pi)/g, 'x')
        .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, (_, a, b) => (a.length > b.length ? a : b))
        .replace(/[{}^_\\]/g, '')
        .replace(/<[^>]+>/g, '')
        .trim();

      const score = clean.length + (hasFrac ? 6 : 0);
      if (score > maxScore) maxScore = score;
    }

    if (maxScore <= 14) return 'cols-4';
    if (maxScore <= 38) return 'cols-2';
    return 'cols-1';
  }

  // ===================================================================
  // 3. ĐO ĐỘ RỘNG PIXEL THỰC SAU KHI KATEX RENDER (4 / 2 / 1 CỘT)
  // ===================================================================
  let probeEl = null;
  function getMeasureProbe() {
    if (probeEl && document.body.contains(probeEl)) return probeEl;
    probeEl = document.createElement('div');
    probeEl.setAttribute('aria-hidden', 'true');
    probeEl.style.cssText =
      'position:fixed;left:-99999px;top:-99999px;visibility:hidden;pointer-events:none;' +
      'white-space:nowrap;display:inline-block;padding:0;margin:0;border:0;';
    document.body.appendChild(probeEl);
    return probeEl;
  }

  function lockPunctuationAndFigures(scope) {
    // 1) Khóa dấu chấm/phẩy liền sau khối công thức KaTeX
    scope.querySelectorAll('.mcq-opt .katex, .q-content .katex, .q-stem .katex').forEach((kx) => {
      if (kx.parentElement && kx.parentElement.dataset.v35PunctLocked === '1') return;
      const next = kx.nextSibling;
      if (next && next.nodeType === 3) {
        const m = next.nodeValue.match(/^(\s*[.,;:!?]+)/);
        if (m) {
          const wrap = document.createElement('span');
          wrap.dataset.v35PunctLocked = '1';
          wrap.style.whiteSpace = 'nowrap';
          wrap.style.display = 'inline-block';
          kx.parentNode.insertBefore(wrap, kx);
          wrap.appendChild(kx);
          wrap.appendChild(document.createTextNode(m[1].trimStart()));
          next.nodeValue = next.nodeValue.slice(m[1].length);
        }
      }
    });

    // 2) Căn giữa dòng chú thích Hình 1, Hình 2... (dù là thẻ p, div hay text sau br)
    scope.querySelectorAll('.q-stem p, .q-stem div, .q-block p, .q-block div').forEach((el) => {
      if (el.classList.contains('v35-fig-caption')) return;
      if (el.children.length > 0) return;
      const txt = (el.textContent || '').trim();
      if (/^Hình\s+\d+(\.\d+)?[.:]?$/i.test(txt) || /^Hình\s+[a-d][.:]?$/i.test(txt)) {
        if (!el.closest('.mcq-opt')) el.classList.add('v35-fig-caption');
      }
    });

    // 3) Bảo vệ ô nhập liệu Phần III (cho phép gõ dấu trừ & dấu phẩy mượt trên mobile)
    scope.querySelectorAll('.short-answer-wrap input, input[data-short-ans]').forEach((inp) => {
      if (inp.dataset.v35InputReady === '1') return;
      inp.dataset.v35InputReady = '1';
      inp.setAttribute('autocomplete', 'off');
      inp.setAttribute('autocorrect', 'off');
      inp.setAttribute('spellcheck', 'false');
      if (!inp.getAttribute('inputmode')) inp.setAttribute('inputmode', 'text');
    });
  }

  function measureOptionContentWidth(contentEl) {
    if (!contentEl) return 0;
    if (contentEl.querySelector('img, table, .katex-display')) return 9999;

    const probe = getMeasureProbe();
    const cs = window.getComputedStyle(contentEl);
    probe.style.fontFamily = cs.fontFamily;
    probe.style.fontSize = cs.fontSize;
    probe.style.fontWeight = cs.fontWeight;
    probe.style.letterSpacing = cs.letterSpacing;
    probe.innerHTML = contentEl.innerHTML;
    return Math.ceil(probe.getBoundingClientRect().width);
  }

  function reflowExamOptions(root) {
    const scope = root || document;
    lockPunctuationAndFigures(scope);

    const grids = scope.querySelectorAll('.mcq-grid');
    if (!grids.length) return;

    grids.forEach((grid) => {
      const gridW = Math.floor(grid.getBoundingClientRect().width);
      if (gridW < 140) return;

      const opts = [...grid.querySelectorAll('.mcq-opt')];
      if (!opts.length) return;

      let maxContentW = 0;
      let hasMultiLineText = false;

      for (const opt of opts) {
        const content = opt.querySelector('.q-content');
        const w = measureOptionContentWidth(content);
        if (w > maxContentW) maxContentW = w;
        if (content && content.querySelector('br, p')) hasMultiLineText = true;
      }

      // Chừa rộng rãi cho nhãn "A." (24px) + gap (8px) + padding 2 bên (28px) + vùng thở chống xuống dòng (18px)
      const requiredCellW = maxContentW + 78;
      const w4 = (gridW - 30) / 4;
      const w2 = (gridW - 10) / 2;

      let targetCols = 'cols-1';
      if (!hasMultiLineText) {
        if (gridW >= 560 && requiredCellW <= w4) {
          targetCols = 'cols-4';
        } else if (gridW >= 340 && requiredCellW <= w2) {
          targetCols = 'cols-2';
        }
      }

      if (!grid.classList.contains(targetCols)) {
        grid.classList.remove('cols-4', 'cols-2', 'cols-1');
        grid.classList.add(targetCols);
      }

      // Hậu kiểm: chống tràn khung & căn đỉnh nếu đáp án thực tế dài nhiều dòng
      opts.forEach((opt) => {
        const content = opt.querySelector('.q-content');
        if (!content) return;
        const h = content.getBoundingClientRect().height;
        opt.classList.toggle('is-multiline', h > 44);

        const cw = content.clientWidth;
        const sw = content.scrollWidth;
        if (cw > 0 && sw > cw + 4) {
          content.classList.add('v35-math-scroll');
        } else {
          content.classList.remove('v35-math-scroll');
        }
      });
    });
  }

  // ===================================================================
  // 4. LÁ CHẮN CHỐNG BÁO GIAN LẬN OAN TRÊN ĐIỆN THOẠI (MOBILE SHIELD)
  // ===================================================================
  function isExamInputTarget(el) {
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
  }

  function installMobileAntiCheatShield() {
    // Theo dõi tập trung vào ô nhập bài thi (Trả lời ngắn / Tự luận)
    document.addEventListener(
      'focusin',
      (e) => {
        if (isExamInputTarget(e.target)) {
          shieldState.typingActive = true;
          shieldState.lastInputInteraction = Date.now();
        }
      },
      true
    );

    document.addEventListener(
      'focusout',
      (e) => {
        if (isExamInputTarget(e.target)) {
          shieldState.lastInputInteraction = Date.now();
          setTimeout(() => {
            if (!isExamInputTarget(document.activeElement)) {
              shieldState.typingActive = false;
            }
          }, 800);
        }
      },
      true
    );

    // Theo dõi bàn phím ảo qua VisualViewport (iOS & Android)
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => {
        const curH = window.visualViewport.height;
        if (curH > shieldState.baseViewportHeight) {
          shieldState.baseViewportHeight = curH;
        }
        const diff = shieldState.baseViewportHeight - curH;
        shieldState.keyboardLikelyOpen = diff > 110;
        shieldState.lastViewportChange = Date.now();
      });
    }

    // Chặn sự kiện window.blur giả do bật/tắt bàn phím ảo hoặc chạm nhẹ trên di động
    window.addEventListener(
      'blur',
      (e) => {
        if (!isTouchDevice()) return;
        const now = Date.now();
        const recentTyping =
          shieldState.typingActive ||
          shieldState.keyboardLikelyOpen ||
          now - shieldState.lastInputInteraction < 2500 ||
          now - shieldState.lastViewportChange < 2500;

        // Nếu tab vẫn đang hiển thị (không hề rời trình duyệt) và đang thao tác nhập liệu -> chặn báo oan
        if (!document.hidden && recentTyping) {
          e.stopImmediatePropagation();
        }
      },
      true
    );

    // Bảo vệ bổ sung ở tầng gọi RPC ghi nhật ký vi phạm (chặn lỗi DevTools ảo trên Mobile)
    const wrapRpc = () => {
      if (!window.NP || typeof window.NP.rpc !== 'function' || window.NP.rpc.__v35ExamShielded) return;
      const origRpc = window.NP.rpc;
      const wrappedRpc = function (fnName, params) {
        if (typeof fnName === 'string' && /violation|proctor|cheat|log/i.test(fnName) && params && isTouchDevice()) {
          const vType = String(params.p_event_type || params.p_type || params.event_type || '').toLowerCase();
          const now = Date.now();
          const keyboardActive =
            shieldState.typingActive ||
            shieldState.keyboardLikelyOpen ||
            now - shieldState.lastInputInteraction < 2500 ||
            now - shieldState.lastViewportChange < 2500;

          // Điện thoại cảm ứng không có cửa sổ DevTools gắn cạnh màn hình; chỉ là bàn phím ảo thu nhỏ viewport
          if (vType.includes('devtools') && (window.innerWidth <= 920 || keyboardActive)) {
            return Promise.resolve({ ok: true, ignored_by_mobile_shield: true });
          }
          if (vType.includes('blur') && !document.hidden && keyboardActive) {
            return Promise.resolve({ ok: true, ignored_by_mobile_shield: true });
          }
        }
        return origRpc.apply(this, arguments);
      };
      wrappedRpc.__v35ExamShielded = true;
      window.NP.rpc = wrappedRpc;
    };

    wrapRpc();
    setTimeout(wrapRpc, 400);
    setTimeout(wrapRpc, 1500);
  }

  // ===================================================================
  // 5. KẾT NỐI VỚI HỆ THỐNG NP & ĐỒNG BỘ MƯỢT BẰNG REQUESTANIMATIONFRAME
  // ===================================================================
  let rafScheduled = false;
  let debounceTimer = null;

  function scheduleReflow(targetRoot) {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (rafScheduled) return;
      rafScheduled = true;
      window.requestAnimationFrame(() => {
        rafScheduled = false;
        reflowExamOptions(targetRoot || document);
      });
    }, 90);
  }

  function hookNPExamHelpers() {
    if (!window.NP) return;
    window.NP.detectMcqCols = smartDetectMcqCols;

    if (typeof window.NP.renderMath === 'function' && !window.NP.renderMath.__v35ExamHooked) {
      const origRenderMath = window.NP.renderMath;
      const wrapped = function (el) {
        const res = origRenderMath.apply(this, arguments);
        scheduleReflow(el || document);
        // Chạy bồi thêm 1 nhịp sau khi font KaTeX nạp xong hoàn toàn
        setTimeout(() => reflowExamOptions(el || document), 220);
        return res;
      };
      wrapped.__v35ExamHooked = true;
      window.NP.renderMath = wrapped;
    }
  }

  function boot() {
    injectExamStyle();
    installMobileAntiCheatShield();
    hookNPExamHelpers();
    scheduleReflow(document);

    // Chạy lại khi font web (KaTeX) nạp hoàn tất để đo pixel chuẩn 100%
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => scheduleReflow(document)).catch(() => {});
    }

    const appRoot = document.getElementById('app') || document.body;
    const mo = new MutationObserver((mutations) => {
      let relevant = false;
      for (const m of mutations) {
        const t = m.target;
        if (t && t.closest && t.closest('#v35-ghost-dock, #v35-avatar-dropdown, .toast-container')) continue;
        if (
          (t && t.closest && t.closest('.exam-paper, .q-block, .mcq-grid')) ||
          (m.addedNodes && m.addedNodes.length > 0)
        ) {
          relevant = true;
          break;
        }
      }
      if (relevant) {
        hookNPExamHelpers();
        scheduleReflow(document);
      }
    });
    mo.observe(appRoot, { childList: true, subtree: true });

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => reflowExamOptions(document), 160);
    });
  }

  window.NP_V35_EXAM = {
    __loaded: true,
    reflowExamOptions,
    smartDetectMcqCols
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
