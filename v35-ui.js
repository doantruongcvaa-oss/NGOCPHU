// =====================================================================
// NGỌC PHÚ PHYSICS — v35-ui.js (v4.1 International Edition)
// 1. Khôi phục thanh chọn 4 chủ đề giao diện (Ngọc lam / Tím / Lục bảo / Tối)
//    trên cả Máy tính lẫn Điện thoại + Menu Avatar di động
// 2. Nút Quay về CỨNG ở góc trên-phải (ngang hàng nút tác vụ) trên MỌI TRANG
// 3. Nút Quay về ẢO Vector SVG ở góc dưới-phải (chỉ icon, không chữ) hiện
//    2 giây khi kéo/lăn nhẹ màn hình trên CẢ MÁY TÍNH & ĐIỆN THOẠI
// 4. Lịch sử điều hướng thông minh + Mật độ gọn Mobile + In iframe cô lập
// =====================================================================

(function () {
  if (window.NP_V35 && window.NP_V35.__loaded) return;

  const SVG = {
    sidebar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><line x1="9" y1="4" x2="9" y2="20"/></svg>`,
    back: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>`,
    arrowUp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    logout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`
  };

  const THEMES = [
    { id: 'teal', cls: 't-teal', title: 'Phòng Lab Ngọc lam' },
    { id: 'indigo', cls: 't-indigo', title: 'Tím Học thuật' },
    { id: 'emerald', cls: 't-emerald', title: 'Xanh Lục bảo' },
    { id: 'dark', cls: 't-dark', title: 'Chế độ Tối' }
  ];

  const NAV_HISTORY = [];
  let lastRecordedTab = null;
  let dockHideTimer = null;
  let dockHovering = false;
  let applyDebounce = null;
  let customDockHtml = '';

  function getActiveTheme() {
    try { return document.documentElement.getAttribute('data-theme') || localStorage.getItem('np_theme_v3') || 'teal'; }
    catch (e) { return 'teal'; }
  }

  function applyTheme(id) {
    if (window.NP && typeof window.NP.setTheme === 'function') {
      window.NP.setTheme(id);
    } else {
      document.documentElement.setAttribute('data-theme', id);
      try { localStorage.setItem('np_theme_v3', id); } catch (e) {}
      document.querySelectorAll('[data-np-theme]').forEach((b) => b.classList.toggle('active', b.dataset.npTheme === id));
    }
  }

  function recordCurrentTab() {
    const curTab = window.NP?.state?.teacherTab;
    if (!curTab) return;
    if (lastRecordedTab && lastRecordedTab !== curTab) {
      if (NAV_HISTORY[NAV_HISTORY.length - 1] !== lastRecordedTab) {
        NAV_HISTORY.push(lastRecordedTab);
        if (NAV_HISTORY.length > 20) NAV_HISTORY.shift();
      }
    }
    lastRecordedTab = curTab;
  }

  function findNativeBackButton() {
    return (
      document.getElementById('btn-omr-nav-back') ||
      document.getElementById('btn-back-exam-list') ||
      document.getElementById('btn-lobby-back') ||
      document.getElementById('btn-rev-back')
    );
  }

  function goBackSmart() {
    if (document.querySelector('#modal-root .modal-backdrop') && window.NP?.closeModal) {
      window.NP.closeModal();
      return;
    }
    const nativeBtn = findNativeBackButton();
    if (nativeBtn) {
      nativeBtn.click();
      return;
    }
    if (window.NP?.state?.session?.role === 'teacher' && typeof window.NP.renderTeacherShell === 'function') {
      const cur = window.NP.state.teacherTab;
      let prev = null;
      while (NAV_HISTORY.length) {
        const cand = NAV_HISTORY.pop();
        if (cand && cand !== cur) { prev = cand; break; }
      }
      if (!prev && cur !== 'students') prev = 'students';
      if (prev) {
        lastRecordedTab = prev;
        window.NP.state.teacherTab = prev;
        window.NP.renderTeacherShell();
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.querySelectorAll('.main-content').forEach((el) => {
      if (el.scrollTop > 0) el.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // ===================================================================
  // 1. KHÔI PHỤC 4 CHỦ ĐỀ GIAO DIỆN TRÊN TOPBAR & MENU AVATAR DI ĐỘNG
  // ===================================================================
  function buildThemePillHtml() {
    const active = getActiveTheme();
    return `<div class="v4-theme-pill" id="v4-theme-pill" title="Đổi chủ đề giao diện">
      ${THEMES.map((t) => `<button type="button" class="v4-theme-dot ${t.cls} ${active === t.id ? 'active' : ''}" data-np-theme="${t.id}" title="${t.title}" aria-label="${t.title}"></button>`).join('')}
    </div>`;
  }

  function enhanceTopbarThemesAndAvatar() {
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

    const right = topbar.querySelector('.topbar-right');
    if (!right) return;

    const legacyPill = right.querySelector('.theme-switcher-pill:not(#v4-theme-pill)');
    if (legacyPill) legacyPill.remove();

    if (!right.querySelector('#v4-theme-pill')) {
      const temp = document.createElement('div');
      temp.innerHTML = buildThemePillHtml();
      const pill = temp.firstElementChild;
      const userPill = right.querySelector('.user-pill');
      if (userPill) right.insertBefore(pill, userPill);
      else right.insertBefore(pill, right.firstChild);

      pill.querySelectorAll('[data-np-theme]').forEach((btn) => {
        btn.onclick = (e) => { e.stopPropagation(); applyTheme(btn.dataset.npTheme); };
      });
    } else {
      const cur = getActiveTheme();
      right.querySelectorAll('#v4-theme-pill [data-np-theme]').forEach((b) => {
        b.classList.toggle('active', b.dataset.npTheme === cur);
      });
    }

    if (topbar.dataset.v35TopbarReady === '1') return;
    topbar.dataset.v35TopbarReady = '1';

    const userTrigger = right.querySelector('.user-pill');
    let settingsBtn = null, logoutBtn = null;
    [...right.querySelectorAll('button')].forEach((b) => {
      if ((userTrigger && userTrigger.contains(b)) || b.closest('#v4-theme-pill')) return;
      const t = ((b.textContent || '') + ' ' + (b.title || '') + ' ' + (b.id || '')).toLowerCase();
      if (t.includes('thoát') || t.includes('logout')) {
        logoutBtn = b;
        b.classList.add('v35-hide-mobile');
      } else if (t.includes('tài khoản') || t.includes('profile') || t.includes('đổi mật khẩu') || b.id === 'btn-stu-cpw') {
        settingsBtn = b;
        b.classList.add('v35-hide-mobile');
      }
    });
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
      const curT = getActiveTheme();

      dd.innerHTML = `
        <div class="v35-av-head">
          <div class="v35-av-name">${window.NP ? window.NP.esc(name) : name}</div>
          <div class="v35-av-sub">${window.NP ? window.NP.esc(subTxt) : subTxt}</div>
        </div>
        <div class="v35-av-themes">
          <span style="font-size:12px;font-weight:700;color:var(--text-sub);">Chủ đề</span>
          <div style="display:flex;gap:6px;">
            ${THEMES.map((t) => `<button type="button" class="v4-theme-dot ${t.cls} ${curT === t.id ? 'active' : ''}" data-dd-theme="${t.id}" title="${t.title}" style="width:22px;height:22px;"></button>`).join('')}
          </div>
        </div>
        ${settingsBtn ? `<button type="button" class="v35-av-item" id="v35-av-acc">${SVG.settings}<span>${isStu ? 'Đổi mật khẩu' : 'Tài khoản &amp; Drive'}</span></button>` : ''}
        ${logoutBtn ? `<button type="button" class="v35-av-item danger" id="v35-av-out">${SVG.logout}<span>Đăng xuất</span></button>` : ''}
      `;
      dd.querySelectorAll('[data-dd-theme]').forEach((b) => {
        b.onclick = () => { applyTheme(b.dataset.ddTheme); dd.classList.remove('open'); };
      });
      const accBtn = dd.querySelector('#v35-av-acc');
      if (accBtn) accBtn.onclick = () => { dd.classList.remove('open'); settingsBtn.click(); };
      const outBtn = dd.querySelector('#v35-av-out');
      if (outBtn) outBtn.onclick = () => { dd.classList.remove('open'); logoutBtn.click(); };
      dd.classList.toggle('open');
    });
  }

  // ===================================================================
  // 2. SIDEBAR THU GỌN KIỂU GEMINI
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
    try { localStorage.setItem(window.NP?.CONFIG?.SIDEBAR_PREF_KEY || 'np_sidebar_collapsed_v3', collapsed ? '1' : '0'); } catch (e) {}
    setTimeout(() => { if (window.NP_V35_EXAM?.reflowExamOptions) window.NP_V35_EXAM.reflowExamOptions(document); }, 200);
  }

  function enhanceSidebarToggle() {
    const oldFab = document.getElementById('v35-sb-reopen-fab');
    if (oldFab) oldFab.remove();
    const sb = document.getElementById('teacher-sidebar') || document.querySelector('.sidebar');
    if (!sb || sb.querySelector('.v35-sb-toggle-btn')) return;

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

  // ===================================================================
  // 3. NÚT QUAY VỀ CỨNG TRÊN-PHẢI MỌI TRANG & NÉN MẬT ĐỘ KPI/HUB
  // ===================================================================
  function enhancePageHeaderBackAndLayouts() {
    const main = document.querySelector('#teacher-main, #student-main, .main-content');
    if (!main) return;

    const oldBottomRow = main.querySelector('.v4-bottom-back-row');
    if (oldBottomRow) oldBottomRow.remove();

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

    const nativeTopBack = document.getElementById('btn-omr-nav-back') || document.getElementById('btn-back-exam-list');
    if (nativeTopBack) nativeTopBack.style.display = 'none';

    // Gắn Nút Quay về cứng hiện đại vào góc trên-phải của .page-header trên MỌI TRANG
    const hdr = main.querySelector('.page-header');
    if (hdr && !hdr.querySelector('.v4-top-back-btn')) {
      let tr = hdr.querySelector('.toolbar-right');
      if (!tr) {
        tr = document.createElement('div');
        tr.className = 'toolbar-right';
        hdr.appendChild(tr);
      }
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'v4-top-back-btn';
      backBtn.title = 'Quay về trang trước';
      backBtn.innerHTML = `${SVG.back}<span>Quay về</span>`;
      backBtn.onclick = goBackSmart;
      tr.appendChild(backBtn);
    }
  }

  // ===================================================================
  // 4. NÚT QUAY VỀ ẢO VECTOR SVG GÓC DƯỚI-PHẢI (HIỆN 2S TRÊN CẢ PC & MOBILE)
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
    const triggerDock = (e) => {
      const now = Date.now();
      if (now - lastTrig < 90) return;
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

    // Kích hoạt mượt trên CẢ Máy tính (lăn chuột wheel, kéo cuộn, phím mũi tên) lẫn Điện thoại (vuốt tay)
    document.addEventListener('scroll', triggerDock, { passive: true, capture: true });
    window.addEventListener('wheel', triggerDock, { passive: true });
    window.addEventListener('touchmove', triggerDock, { passive: true });
    window.addEventListener('keydown', (e) => {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(e.key)) triggerDock(e);
    }, { passive: true });

    return dock;
  }

  function renderThumbDockButtons(dock) {
    const mainEl = document.querySelector('.main-content');
    const scrolled = window.scrollY > 110 || (mainEl && mainEl.scrollTop > 110);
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

    const backB = document.createElement('button');
    backB.type = 'button';
    backB.className = 'v4-thumb-btn is-back';
    backB.setAttribute('aria-label', 'Quay về');
    backB.title = 'Quay về';
    backB.innerHTML = SVG.back;
    backB.onclick = () => {
      dock.classList.remove('is-visible');
      goBackSmart();
    };
    dock.appendChild(backB);
  }

  function scheduleHideDock() {
    clearTimeout(dockHideTimer);
    dockHideTimer = setTimeout(() => {
      if (dockHovering) return;
      const dock = document.getElementById('v4-thumb-dock');
      if (dock) dock.classList.remove('is-visible');
    }, 2000);
  }

  // ===================================================================
  // 5. ĐĂNG NHẬP MOBILE & ĐỘNG CƠ IN SẠCH QUA IFRAME CÔ LẬP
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
              p.textContent = 'Thi trực tuyến, đảo đề Word & chấm phiếu Camera.';
            }
          }
        }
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
    recordCurrentTab();
    enhanceSidebarToggle();
    enhanceTopbarThemesAndAvatar();
    enhancePageHeaderBackAndLayouts();
    optimizeMobileLogin();
    ensureThumbDock();
  }

  function scheduleApply() {
    clearTimeout(applyDebounce);
    applyDebounce = setTimeout(applyAll, 80);
  }

  function boot() {
    applyTheme(getActiveTheme());
    restoreSidebarState();
    if (window.NP && typeof window.NP.renderGlobalCopyrightFooter === 'function') {
      window.NP.renderGlobalCopyrightFooter();
    }
    if (window.NP) {
      window.NP.printCleanHtml = printHtmlClean;
      window.NP.goBackSmart = goBackSmart;
    }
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
    version: '4.1',
    applyAll,
    goBackSmart,
    printHtmlClean,
    syncCustomDockHtml(html) { customDockHtml = html || ''; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
