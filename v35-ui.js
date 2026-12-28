// =====================================================================
// NGỌC PHÚ PHYSICS — v35-ui.js (Bản chuẩn v4.0 International Edition)
// 1. Bỏ nút nổi Sidebar đè chữ; giữ nút Menu mobile ngay trong Topbar
// 2. Desktop giữ nút thu gọn kiểu Gemini inline trên dòng NGHIỆP VỤ CHÍNH
// 3. Tự dời nút "Quay về" xuống cuối trang bên phải + tạo nút ảo Vector SVG
//    Quay về (chỉ icon mũi tên, không chữ) & Lên đầu trang ở góc dưới phải
//    (vùng ngón cái tay phải) hiện 2,2 giây khi vuốt, tự ẩn khi mở Modal
// 4. Nén mật độ KPI (2x2 / 3 cột) & Hub 6 mục OMR (2x3) gọn 1 màn hình
// 5. Động cơ in sạch qua iframe cô lập (dùng chung cho bài làm & báo cáo)
// =====================================================================

(function () {
  if (window.NP_V35 && window.NP_V35.__loaded) return;

  const SVG = {
    sidebar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><line x1="9" y1="4" x2="9" y2="20"/></svg>`,
    back: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>`,
    arrowUp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    logout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`
  };

  let dockHideTimer = null;
  let dockHovering = false;
  let applyDebounce = null;
  let customDockHtml = '';

  // ===================================================================
  // 1. SIDEBAR TOGGLE (DESKTOP INLINE GEMINI + MOBILE GỌN TRONG TOPBAR)
  // ===================================================================
  function restoreSidebarState() {
    try {
      const key = window.NP?.CONFIG?.SIDEBAR_PREF_KEY || 'np_sidebar_collapsed_v3';
      if (window.innerWidth > 860 && localStorage.getItem(key) === '1') {
        document.body.classList.add('v35-sb-collapsed');
      }
    } catch (e) {}
  }

  function toggleSidebarSmart() {
    const sb = document.getElementById('teacher-sidebar') || document.querySelector('.sidebar');
    const bd = document.getElementById('sidebar-backdrop');
    if (window.innerWidth <= 860) {
      if (sb) {
        const isOpen = sb.classList.toggle('open');
        if (bd) bd.classList.toggle('show', isOpen);
        if (window.NP?.state) window.NP.state.mobileSidebarOpen = isOpen;
      }
      return;
    }
    const collapsed = document.body.classList.toggle('v35-sb-collapsed');
    if (sb) sb.classList.toggle('collapsed', collapsed);
    if (window.NP?.state) window.NP.state.sidebarCollapsed = collapsed;
    try {
      const key = window.NP?.CONFIG?.SIDEBAR_PREF_KEY || 'np_sidebar_collapsed_v3';
      localStorage.setItem(key, collapsed ? '1' : '0');
    } catch (e) {}
    setTimeout(() => {
      if (window.NP_V35_EXAM?.reflowExamOptions) window.NP_V35_EXAM.reflowExamOptions(document);
    }, 200);
  }

  function enhanceSidebarToggle() {
    const oldFab = document.getElementById('v35-sb-reopen-fab');
    if (oldFab) oldFab.remove();

    const sb = document.getElementById('teacher-sidebar') || document.querySelector('.sidebar');
    if (!sb) return;

    if (!sb.querySelector('.v35-sb-toggle-btn')) {
      const labels = [...sb.querySelectorAll('.nav-section-label')];
      const firstLbl = labels[0] || null;
      labels.slice(1).forEach((el) => el.classList.add('v35-sb-extra-cap'));

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'v35-sb-toggle-btn';
      btn.title = 'Thu gọn / Đóng thanh bên';
      btn.innerHTML = SVG.sidebar;
      btn.onclick = toggleSidebarSmart;

      if (firstLbl) {
        const capText = firstLbl.textContent.trim();
        firstLbl.classList.add('v35-sb-inline-row');
        firstLbl.innerHTML = `<span class="v35-sb-cap-txt">${capText}</span>`;
        firstLbl.appendChild(btn);
      } else {
        const row = document.createElement('div');
        row.className = 'v35-sb-inline-row';
        row.style.justifyContent = 'flex-end';
        row.appendChild(btn);
        sb.insertBefore(row, sb.firstChild);
      }
    }
  }

  // ===================================================================
  // 2. TOPBAR GỌN ĐA MÔN & MENU AVATAR TRÊN ĐIỆN THOẠI
  // ===================================================================
  function enhanceTopbarAndAvatar() {
    const topbar = document.querySelector('.topbar, header.topbar');
    if (!topbar) return;

    const sub = topbar.querySelector('.topbar-subtitle');
    if (sub && !sub.dataset.v4Trimmed) {
      const txt = (sub.textContent || '').trim();
      if (txt.includes('•') && /TRƯỜNG\s+/i.test(txt)) {
        sub.textContent = txt.split('•')[0].trim();
        sub.dataset.v4Trimmed = '1';
      }
    }

    if (topbar.dataset.v35TopbarReady === '1') return;
    topbar.dataset.v35TopbarReady = '1';

    const right = topbar.querySelector('.topbar-right');
    if (!right) return;

    const userTrigger = right.querySelector('.user-pill');
    const themeWrap = right.querySelector('.theme-switcher-pill');
    let settingsBtn = null;
    let logoutBtn = null;

    [...right.querySelectorAll('button')].forEach((b) => {
      if (userTrigger && userTrigger.contains(b)) return;
      if (themeWrap && themeWrap.contains(b)) return;
      const t = ((b.textContent || '') + ' ' + (b.title || '') + ' ' + (b.id || '')).toLowerCase();
      if (t.includes('thoát') || t.includes('logout')) {
        logoutBtn = b;
        b.classList.add('v35-hide-mobile');
      } else if (t.includes('tài khoản') || t.includes('profile') || t.includes('đổi mật khẩu') || b.id === 'btn-stu-cpw') {
        settingsBtn = b;
        b.classList.add('v35-hide-mobile');
      }
    });
    if (themeWrap) themeWrap.classList.add('v35-hide-mobile');
    if (!userTrigger) return;

    let dd = document.getElementById('v35-avatar-dropdown');
    if (!dd) {
      dd = document.createElement('div');
      dd.id = 'v35-avatar-dropdown';
      dd.className = 'v35-avatar-dropdown no-print';
      document.body.appendChild(dd);
      document.addEventListener('click', (e) => {
        if (!dd.classList.contains('open')) return;
        if (dd.contains(e.target) || (userTrigger && userTrigger.contains(e.target))) return;
        dd.classList.remove('open');
      });
    }

    userTrigger.addEventListener('click', (e) => {
      if (window.innerWidth > 860) return;
      e.preventDefault();
      e.stopPropagation();

      const u = window.NP?.state?.session?.user || {};
      const isStu = window.NP?.state?.session?.role === 'student';
      const name = u.full_name || 'Tài khoản';
      const subTxt = isStu
        ? `Lớp ${u.class_code || ''} • ${u.vnedu_code || ''}`
        : `${u.school_name || 'Giáo viên'}${u.subject_specialty ? ' • ' + u.subject_specialty : ''}`;

      dd.innerHTML = `
        <div class="v35-av-head">
          <div class="v35-av-name">${window.NP ? window.NP.esc(name) : name}</div>
          <div class="v35-av-sub">${window.NP ? window.NP.esc(subTxt) : subTxt}</div>
        </div>
        ${themeWrap ? `<div class="v35-av-themes"><span style="font-size:12px;font-weight:700;color:var(--text-sub);">Giao diện</span><div id="v35-av-theme-slot" style="display:flex;gap:6px;"></div></div>` : ''}
        ${settingsBtn ? `<button type="button" class="v35-av-item" id="v35-av-acc">${SVG.settings}<span>${isStu ? 'Đổi mật khẩu' : 'Tài khoản &amp; Drive'}</span></button>` : ''}
        ${logoutBtn ? `<button type="button" class="v35-av-item danger" id="v35-av-out">${SVG.logout}<span>Đăng xuất</span></button>` : ''}
      `;

      if (themeWrap) {
        const slot = dd.querySelector('#v35-av-theme-slot');
        themeWrap.querySelectorAll('button').forEach((origDot) => {
          const clone = origDot.cloneNode(true);
          clone.style.width = '24px';
          clone.style.height = '24px';
          clone.onclick = () => { origDot.click(); dd.classList.remove('open'); };
          slot.appendChild(clone);
        });
      }

      const accBtn = dd.querySelector('#v35-av-acc');
      if (accBtn) accBtn.onclick = () => { dd.classList.remove('open'); settingsBtn.click(); };
      const outBtn = dd.querySelector('#v35-av-out');
      if (outBtn) outBtn.onclick = () => { dd.classList.remove('open'); logoutBtn.click(); };
      dd.classList.toggle('open');
    });
  }

  // ===================================================================
  // 3. TỐI ƯU MẬT ĐỘ MOBILE (KPI 3 CỘT, HUB OMR 2x3) & NÚT QUAY VỀ DƯỚI PHẢI
  // ===================================================================
  function findActiveBackButton() {
    return (
      document.getElementById('btn-omr-nav-back') ||
      document.getElementById('btn-back-exam-list') ||
      document.getElementById('btn-lobby-back') ||
      document.getElementById('btn-rev-back')
    );
  }

  function enhanceCompactLayoutsAndBottomBack() {
    const main = document.querySelector('#teacher-main, #student-main, .main-content');
    if (!main) return;

    main.querySelectorAll('.stats-grid').forEach((grid) => {
      const cards = grid.querySelectorAll(':scope > .stat-card');
      grid.classList.toggle('v4-stats-3', cards.length === 3);
    });

    main.querySelectorAll('.exam-card-grid').forEach((grid) => {
      const hubCards = grid.querySelectorAll(':scope > button[data-hub-go]');
      if (hubCards.length >= 4) {
        grid.classList.add('v4-hub-grid');
        hubCards.forEach((card) => {
          if (card.dataset.v4HubStyled === '1') return;
          card.dataset.v4HubStyled = '1';
          const divs = card.querySelectorAll(':scope > div');
          if (divs[1]) {
            const inner = divs[1].querySelectorAll(':scope > div');
            if (inner[0]) inner[0].classList.add('v4-hub-title');
            if (inner[1]) inner[1].classList.add('v4-hub-desc');
          }
          const arr = card.querySelector(':scope > span');
          if (arr) arr.classList.add('v4-hub-arrow');
        });
      }
    });

    const topBack = document.getElementById('btn-omr-nav-back') || document.getElementById('btn-back-exam-list');
    if (topBack) {
      topBack.style.display = 'none';
      const label = (topBack.textContent || 'Quay về').replace(/←/g, '').trim() || 'Quay về';
      let row = main.querySelector('.v4-bottom-back-row');
      if (!row) {
        row = document.createElement('div');
        row.className = 'v4-bottom-back-row no-print';
        row.innerHTML = `<button type="button" class="v4-bottom-back-btn">${SVG.back}<span></span></button>`;
        main.appendChild(row);
      }
      const bBtn = row.querySelector('.v4-bottom-back-btn');
      bBtn.querySelector('span').textContent = label;
      bBtn.onclick = () => topBack.click();
    } else {
      const stale = main.querySelector('.v4-bottom-back-row');
      if (stale) stale.remove();
    }
  }

  // ===================================================================
  // 4. NÚT ẢO VECTOR SVG QUAY VỀ (CHỈ ICON, KHÔNG CHỮ) GÓC DƯỚI PHẢI
  // ===================================================================
  function ensureThumbDock() {
    let dock = document.getElementById('v4-thumb-dock');
    if (dock) return dock;

    const oldDock = document.getElementById('v35-ghost-dock');
    if (oldDock) oldDock.remove();

    dock = document.createElement('div');
    dock.id = 'v4-thumb-dock';
    dock.className = 'v4-thumb-dock no-print';
    document.body.appendChild(dock);

    dock.addEventListener('mouseenter', () => { dockHovering = true; clearTimeout(dockHideTimer); });
    dock.addEventListener('mouseleave', () => { dockHovering = false; scheduleHideDock(); });
    dock.addEventListener('touchstart', () => { dockHovering = true; clearTimeout(dockHideTimer); }, { passive: true });
    dock.addEventListener('touchend', () => { dockHovering = false; scheduleHideDock(); }, { passive: true });

    let lastTrig = 0;
    const onSwipeOrScroll = (e) => {
      const now = Date.now();
      if (now - lastTrig < 120) return;
      lastTrig = now;

      if (document.body.classList.contains('v4-modal-open')) return;
      if (document.body.classList.contains('v35-omr-fullscreen')) return;
      if (document.querySelector('#modal-root .modal-backdrop')) return;
      if (document.querySelector('.login-page')) return;
      if (e && e.target && e.target.closest && e.target.closest('.modal-box, .sidebar')) return;

      renderThumbDockButtons(dock);
      if (dock.children.length > 0) {
        dock.classList.add('is-visible');
        scheduleHideDock();
      }
    };

    document.addEventListener('scroll', onSwipeOrScroll, { passive: true, capture: true });
    window.addEventListener('wheel', onSwipeOrScroll, { passive: true });
    window.addEventListener('touchmove', onSwipeOrScroll, { passive: true });
    return dock;
  }

  function renderThumbDockButtons(dock) {
    const backBtn = findActiveBackButton();
    const scrolled = window.scrollY > 140 || (document.querySelector('.main-content')?.scrollTop || 0) > 140;
    dock.innerHTML = '';

    if (scrolled) {
      const topB = document.createElement('button');
      topB.type = 'button';
      topB.className = 'v4-thumb-btn';
      topB.setAttribute('aria-label', 'Lên đầu trang');
      topB.title = 'Lên đầu trang';
      topB.innerHTML = SVG.arrowUp;
      topB.onclick = () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        document.querySelectorAll('.main-content').forEach((el) => {
          if (el.scrollTop > 0) el.scrollTo({ top: 0, behavior: 'smooth' });
        });
        scheduleHideDock();
      };
      dock.appendChild(topB);
    }

    if (backBtn) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'v4-thumb-btn is-back';
      b.setAttribute('aria-label', 'Quay về');
      b.title = 'Quay về';
      b.innerHTML = SVG.back;
      b.onclick = () => {
        dock.classList.remove('is-visible');
        backBtn.click();
      };
      dock.appendChild(b);
    }
  }

  function scheduleHideDock() {
    clearTimeout(dockHideTimer);
    dockHideTimer = setTimeout(() => {
      if (dockHovering) return;
      const dock = document.getElementById('v4-thumb-dock');
      if (dock) dock.classList.remove('is-visible');
    }, 2200);
  }

  // ===================================================================
  // 5. TỐI ƯU ĐĂNG NHẬP MOBILE & ĐỘNG CƠ IN SẠCH QUA IFRAME CÔ LẬP
  // ===================================================================
  function optimizeMobileLogin() {
    const btns = [...document.querySelectorAll('#app button')];
    const stuBtn = btns.find((b) => (b.textContent || '').trim().includes('Học sinh'));
    const tchBtn = btns.find((b) => (b.textContent || '').trim().includes('Giáo viên'));
    const regBtn = btns.find((b) => (b.textContent || '').trim().includes('Đăng ký GV'));
    if (stuBtn && tchBtn && regBtn && stuBtn.parentElement === tchBtn.parentElement) {
      stuBtn.parentElement.classList.add('v35-role-tabs-1row');
    }

    document.querySelectorAll('#app h1, #app h2').forEach((h) => {
      if ((h.textContent || '').includes('Khảo thí Thông minh')) {
        h.classList.add('v35-hide-hero-title');
        const banner = h.parentElement;
        if (banner) {
          banner.classList.add('v35-auth-banner');
          const p = banner.querySelector('p');
          if (p && (p.textContent || '').includes('Tích hợp trọn bộ')) {
            p.classList.add('v35-hero-short-desc');
            if (window.innerWidth <= 680 && !p.dataset.v35Short) {
              p.dataset.v35Short = '1';
              p.textContent = 'Tích hợp trọn bộ thi trực tuyến, đảo đề Word & chấm phiếu Camera.';
            }
          }
        }
      }
    });

    document.querySelectorAll('#app .info-banner').forEach((box) => {
      if ((box.textContent || '').includes('Mật khẩu mặc định')) {
        box.classList.add('v35-pwd-hint-compact');
      }
    });
  }

  function printHtmlClean(bodyHtml, docTitle = 'Tài liệu in', extraCss = '') {
    const old = document.getElementById('v35-print-iframe');
    if (old) old.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'v35-print-iframe';
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
    document.body.appendChild(iframe);

    const katexLinks = [...document.querySelectorAll('link[rel="stylesheet"]')]
      .filter((l) => /katex/i.test(l.href || ''))
      .map((l) => `<link rel="stylesheet" href="${l.href}" />`)
      .join('\n');

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${docTitle}</title>
  ${katexLinks}
  <style>
    @page { size: A4 portrait; margin: 14mm 15mm; }
    * { box-sizing: border-box; }
    body { font-family: "Times New Roman", Times, serif; font-size: 12.5pt; line-height: 1.45; color: #000; background: #fff; margin: 0; padding: 0; }
    img { max-width: 100%; height: auto; }
    table { border-collapse: collapse; width: 100%; }
    ${extraCss}
  </style>
</head>
<body>${bodyHtml}</body>
</html>`);
    doc.close();

    const cleanup = () => { try { iframe.remove(); } catch (e) {} };
    const doPrint = () => {
      try {
        if (window.renderMathInElement) {
          window.renderMathInElement(doc.body, {
            delimiters: [
              { left: '$$', right: '$$', display: true },
              { left: '$', right: '$', display: false },
              { left: '\\(', right: '\\)', display: false },
              { left: '\\[', right: '\\]', display: true }
            ],
            throwOnError: false
          });
        }
      } catch (e) {}
      setTimeout(() => {
        try {
          iframe.contentWindow.addEventListener('afterprint', cleanup, { once: true });
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        } catch (e) {}
        setTimeout(cleanup, 15000);
      }, 320);
    };

    if (doc.readyState === 'complete') doPrint();
    else iframe.onload = doPrint;
  }

  function applyAll() {
    enhanceSidebarToggle();
    enhanceTopbarAndAvatar();
    enhanceCompactLayoutsAndBottomBack();
    optimizeMobileLogin();
    ensureThumbDock();
  }

  function scheduleApply() {
    clearTimeout(applyDebounce);
    applyDebounce = setTimeout(applyAll, 90);
  }

  function boot() {
    restoreSidebarState();
    if (window.NP && typeof window.NP.renderGlobalCopyrightFooter === 'function') {
      window.NP.renderGlobalCopyrightFooter();
    }
    if (window.NP) window.NP.printCleanHtml = printHtmlClean;
    applyAll();

    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        const t = m.target;
        if (t && t.closest && t.closest('#v4-thumb-dock, #v35-avatar-dropdown, #v35-print-iframe, #global-copyright-footer, .toast-container')) {
          return;
        }
      }
      scheduleApply();
    });
    obs.observe(document.getElementById('app') || document.body, { childList: true, subtree: true });

    let resizeT = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeT);
      resizeT = setTimeout(optimizeMobileLogin, 160);
    });
  }

  window.NP_V35 = {
    __loaded: true,
    version: '4.0',
    applyAll,
    printHtmlClean,
    syncCustomDockHtml(html) { customDockHtml = html || ''; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
