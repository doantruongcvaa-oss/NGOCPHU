// =====================================================================
// NGỌC PHÚ PHYSICS — v4.6 Pro: v35-exam-patch.js
// Tối ưu hiển thị phòng thi (Gỡ bỏ lá chắn RPC trùng lặp với module-take-exam.js):
// 1. Chia cột đáp án 4 / 2 / 1 theo đo pixel thực sau khi KaTeX render
// 2. Chống tràn công thức dài (Overflow Guard), khóa dấu câu liền công thức
// 3. Căn giữa ảnh minh họa & chú thích Hình 1, Hình 2...
// =====================================================================

(function () {
  if (window.NP_V35_EXAM && window.NP_V35_EXAM.__loaded) return;

  function injectExamStyle() {
    if (document.getElementById('v35-exam-patch-style')) return;
    const style = document.createElement('style');
    style.id = 'v35-exam-patch-style';
    style.textContent = `
      .q-block, .mcq-grid, .mcq-opt, .tf-row, .q-stem { min-width:0 !important; max-width:100% !important; box-sizing:border-box !important; }
      .mcq-opt, .mcq-opt .q-content, .tf-text-wrap, .tf-text-wrap .q-content, .q-stem { word-break:normal !important; overflow-wrap:break-word !important; hyphens:none !important; }
      .v35-math-scroll { max-width:100% !important; overflow-x:auto !important; overflow-y:hidden !important; -webkit-overflow-scrolling:touch; padding-bottom:2px; }
      .mcq-opt .katex-display, .q-stem .katex-display, .q-content .katex-display { margin:0.45em 0 !important; max-width:100% !important; overflow-x:auto !important; overflow-y:hidden !important; }
      .mcq-opt .katex { font-size:1.04em; line-height:1.35; }
      .q-stem img, .q-content img { display:block; margin:8px auto; max-width:100%; height:auto; border-radius:8px; }
      .v35-fig-caption { display:block !important; width:100% !important; text-align:center !important; font-style:italic !important; font-size:13.5px !important; color:var(--text-sub,#475569) !important; margin:4px 0 12px !important; }
      .mcq-opt { display:flex !important; align-items:center !important; gap:8px !important; padding:10px 13px !important; min-height:46px !important; }
      .mcq-opt.is-multiline { align-items:flex-start !important; }
      .mcq-opt-label { font-weight:800 !important; flex-shrink:0 !important; min-width:22px; line-height:1.45; }
      .mcq-opt .q-content { flex:1 1 auto !important; line-height:1.5; }
      .short-answer-wrap input, .exam-paper input[type="text"], .exam-paper input[type="number"], .exam-paper textarea { font-size:16px !important; }
      @media (max-width: 640px) {
        .exam-paper { padding:12px !important; }
        .q-block { padding:12px !important; }
        .tf-row { flex-direction:column !important; align-items:stretch !important; gap:8px !important; }
        .tf-btn-group { justify-content:flex-end !important; }
      }
    `;
    document.head.appendChild(style);
  }

  function smartDetectMcqCols(opts) {
    if (!Array.isArray(opts) || !opts.length) return 'cols-2';
    let maxScore = 0;
    for (const o of opts) {
      const raw = String(o && o.text != null ? o.text : '');
      if (/<img|!\[|<table|\\\\|\\begin\{/i.test(raw)) return 'cols-1';
      const hasFrac = /\\frac|\\dfrac|\\sqrt/.test(raw);
      const clean = raw
        .replace(/\$\$?/g, '')
        .replace(/\\(text|mathrm|mathbf|left|right|cdot|times|circ|Delta|alpha|beta|gamma|mu|lambda|omega|pi)/g, 'x')
        .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, (_, a, b) => (a.length > b.length ? a : b))
        .replace(/[{}^_\\]/g, '').replace(/<[^>]+>/g, '').trim();
      const score = clean.length + (hasFrac ? 6 : 0);
      if (score > maxScore) maxScore = score;
    }
    if (maxScore <= 14) return 'cols-4';
    if (maxScore <= 38) return 'cols-2';
    return 'cols-1';
  }

  let probeEl = null;
  function getMeasureProbe() {
    if (probeEl && document.body.contains(probeEl)) return probeEl;
    probeEl = document.createElement('div');
    probeEl.setAttribute('aria-hidden', 'true');
    probeEl.style.cssText = 'position:fixed;left:-99999px;top:-99999px;visibility:hidden;pointer-events:none;white-space:nowrap;display:inline-block;';
    document.body.appendChild(probeEl);
    return probeEl;
  }

  function lockPunctuationAndFigures(scope) {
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
    scope.querySelectorAll('.q-stem p, .q-stem div, .q-block p, .q-block div').forEach((el) => {
      if (el.classList.contains('v35-fig-caption') || el.children.length > 0) return;
      const txt = (el.textContent || '').trim();
      if (/^Hình\s+(\d+(\.\d+)?|[a-d])[.:]?$/i.test(txt) && !el.closest('.mcq-opt')) el.classList.add('v35-fig-caption');
    });
  }

  function measureOptionContentWidth(contentEl) {
    if (!contentEl) return 0;
    if (contentEl.querySelector('img, table, .katex-display')) return 9999;
    const probe = getMeasureProbe();
    const cs = window.getComputedStyle(contentEl);
    probe.style.fontFamily = cs.fontFamily; probe.style.fontSize = cs.fontSize;
    probe.style.fontWeight = cs.fontWeight; probe.style.letterSpacing = cs.letterSpacing;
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
      let maxContentW = 0, hasMultiLine = false;
      for (const opt of opts) {
        const content = opt.querySelector('.q-content');
        const w = measureOptionContentWidth(content);
        if (w > maxContentW) maxContentW = w;
        if (content && content.querySelector('br, p')) hasMultiLine = true;
      }
      const reqW = maxContentW + 78;
      let cols = 'cols-1';
      if (!hasMultiLine) {
        if (gridW >= 560 && reqW <= (gridW - 30) / 4) cols = 'cols-4';
        else if (gridW >= 340 && reqW <= (gridW - 10) / 2) cols = 'cols-2';
      }
      if (!grid.classList.contains(cols)) {
        grid.classList.remove('cols-4', 'cols-2', 'cols-1');
        grid.classList.add(cols);
      }
      opts.forEach((opt) => {
        const content = opt.querySelector('.q-content');
        if (!content) return;
        opt.classList.toggle('is-multiline', content.getBoundingClientRect().height > 44);
        content.classList.toggle('v35-math-scroll', content.clientWidth > 0 && content.scrollWidth > content.clientWidth + 4);
      });
    });
  }

  let rafId = false, debT = null;
  function scheduleReflow(targetRoot) {
    clearTimeout(debT);
    debT = setTimeout(() => {
      if (rafId) return;
      rafId = true;
      requestAnimationFrame(() => { rafId = false; reflowExamOptions(targetRoot || document); });
    }, 100);
  }

  function hookNP() {
    if (!window.NP) return;
    window.NP.detectMcqCols = smartDetectMcqCols;
    if (typeof window.NP.renderMath === 'function' && !window.NP.renderMath.__v35ExamHooked) {
      const orig = window.NP.renderMath;
      const wrapped = function (el) {
        const res = orig.apply(this, arguments);
        scheduleReflow(el || document);
        setTimeout(() => reflowExamOptions(el || document), 220);
        return res;
      };
      wrapped.__v35ExamHooked = true;
      window.NP.renderMath = wrapped;
    }
  }

  function boot() {
    injectExamStyle();
    hookNP();
    scheduleReflow(document);
    if (document.fonts?.ready) document.fonts.ready.then(() => scheduleReflow(document)).catch(() => {});
    const obs = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.target?.closest?.('.exam-paper, .q-block, .mcq-grid')) { hookNP(); scheduleReflow(document); return; }
      }
    });
    obs.observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
    let rT = null;
    window.addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => reflowExamOptions(document), 180); });
  }

  window.NP_V35_EXAM = { __loaded: true, version: '4.6', reflowExamOptions, smartDetectMcqCols };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
