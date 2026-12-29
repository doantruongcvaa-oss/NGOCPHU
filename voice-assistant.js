// =====================================================================
// NGỌC PHÚ PHYSICS — v5.1 Pro: voice-assistant.js
// Bỏ sạch nút Micro thừa; chỉ giữ cho ô Tên kỳ thi/kiểm tra & ô nhập chữ dài
// =====================================================================

(function () {
  if (window.NP_VOICE && window.NP_VOICE.__loaded) return;

  const MIC_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5 10.5a7 7 0 0 0 14 0"/><line x1="12" y1="17.5" x2="12" y2="21.5"/><line x1="8.5" y1="21.5" x2="15.5" y2="21.5"/></svg>`;
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const ALLOWED_LONG_INPUT_IDS = new Set([
    'ns-title', 'oc-title', 'cfg-title', 'sh-title',
    'cfg-header-note', 'det-comment-inp'
  ]);

  let activeRec = null, activeBtn = null;
  function stopListening() {
    if (activeRec) { try { activeRec.abort(); } catch (e) {} activeRec = null; }
    if (activeBtn) { activeBtn.classList.remove('listening'); activeBtn = null; }
  }
  function setInputValue(el, val) {
    if (!el) return;
    el.value = String(val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function startDictation(btnEl, onTranscript) {
    if (activeBtn === btnEl) { stopListening(); return; }
    stopListening();
    if (!SpeechRec) { window.NP?.toast?.('Trình duyệt hiện tại chưa hỗ trợ nhập bằng giọng nói.', 'warn'); return; }
    try {
      const rec = new SpeechRec();
      rec.lang = 'vi-VN'; rec.interimResults = false; rec.maxAlternatives = 1; rec.continuous = false;
      activeRec = rec; activeBtn = btnEl;
      btnEl.classList.add('listening');
      window.NP?.toast?.('Đang nghe tiếng Việt...', 'info');
      rec.onresult = (ev) => { const text = ev.results?.[0]?.[0]?.transcript || ''; stopListening(); if (text.trim()) onTranscript(text.trim()); };
      rec.onerror = (ev) => { stopListening(); if (ev.error === 'not-allowed') window.NP?.toast?.('Vui lòng cấp quyền Micro cho trình duyệt.', 'error'); else if (ev.error !== 'aborted' && ev.error !== 'no-speech') window.NP?.toast?.('Không nghe rõ, thử bấm nói lại.', 'warn'); };
      rec.onend = () => stopListening();
      rec.start();
    } catch (err) { stopListening(); window.NP?.toast?.('Không khởi động được Micro: ' + err.message, 'error'); }
  }
  function shouldAttachMic(el) {
    if (!SpeechRec || !el || el.dataset.v51VoiceDone === '1' || el.disabled || el.readOnly) return false;
    if (el.closest('.login-page, .exam-room-grid, #exam-room-paper')) return false;
    if (el.tagName === 'TEXTAREA') return true;
    if (el.tagName === 'INPUT' && ALLOWED_LONG_INPUT_IDS.has(el.id)) return true;
    return false;
  }
  function enhanceInputsWithVoice(root = document) {
    if (!SpeechRec) return;
    (root || document).querySelectorAll('input.form-control, textarea.form-control').forEach((inp) => {
      if (!shouldAttachMic(inp)) return;
      inp.dataset.v51VoiceDone = '1';
      let wrap = inp.parentElement;
      if (!wrap || (!wrap.classList.contains('v4-voice-wrap') && !wrap.classList.contains('input-with-icon'))) {
        wrap = document.createElement('div');
        wrap.className = 'v4-voice-wrap' + (inp.tagName === 'TEXTAREA' ? ' is-textarea' : '');
        inp.parentNode.insertBefore(wrap, inp);
        wrap.appendChild(inp);
      } else {
        wrap.classList.add('v4-voice-wrap');
        if (inp.tagName === 'TEXTAREA') wrap.classList.add('is-textarea');
      }
      if (wrap.querySelector('.v4-voice-btn')) return;
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'v4-voice-btn'; btn.title = 'Nhập bằng giọng nói'; btn.setAttribute('aria-label', 'Nhập bằng giọng nói');
      btn.innerHTML = MIC_SVG;
      btn.onclick = (e) => {
        e.preventDefault(); e.stopPropagation();
        startDictation(btn, (spoken) => {
          const cur = inp.value.trim();
          setInputValue(inp, cur && inp.tagName === 'TEXTAREA' ? `${cur} ${spoken}` : spoken);
          inp.focus();
        });
      };
      wrap.appendChild(btn);
    });
  }
  let deb = null;
  function scheduleEnhance() { clearTimeout(deb); deb = setTimeout(() => enhanceInputsWithVoice(document), 160); }
  function boot() {
    enhanceInputsWithVoice(document);
    const obs = new MutationObserver((muts) => {
      for (const m of muts) { if (m.target?.closest?.('.toast-container, #v51-float-dock, #v45-bottom-dock, #v50-global-loader')) return; }
      scheduleEnhance();
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }
  window.NP_VOICE = { __loaded: true, version: '5.1', startDictation, stopListening, enhanceInputsWithVoice };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
