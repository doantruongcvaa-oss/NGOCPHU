// =====================================================================
// THẦY PHÚ VẬT LÝ — v35-ui.js (Bản chuẩn v3.5.1)
// - Gắn nút thu gọn Sidebar trực tiếp trên dòng NGHIỆP VỤ CHÍNH gốc (0% lặp)
// - Dọn gọn dòng phụ Topbar (không tràn chữ "• Vật lí" qua biên Sidebar)
// - Menu Avatar gọn sạch cho màn hình điện thoại (< 860px)
// - Thanh nổi ảo 2 giây Vector SVG bắt cuộn trên mọi vùng (capture: true)
//   & đồng bộ thẳng các nút từ NP.setGhostFooterActions
// - Tối ưu Login Mobile (3 tab 1 hàng, banner gọn) & Động cơ in iframe sạch
// =====================================================================

(function () {
  if (window.NP_V35 && window.NP_V35.__loaded) return;

  const SVG = {
    sidebar: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><line x1="9" y1="4" x2="9" y2="20"/></svg>`,
    arrowUp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>`,
    save: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
    printer: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`,
    excel: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M8 13h8"/><path d="M8 17h8"/></svg>`,
    refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`,
    settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    logout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`
  };

  let dockHideTimer = null;
  let dockHovering = false;
  let applyDebounce = null;
  let origTopbarSidebarBtn = null;
  let customDockHtml = '';

  // ===================================================================
  // 1. SIDEBAR TOGGLE GẮN TRỰC TIẾP TRÊN DÒNG GỐC (KHÔNG BAO GIỜ LẶP)
  // ===================================================================
  function restoreSidebarState() {
    try {
      if (window.innerWidth > 860 && localStorage.getItem('np_v35_sb_collapsed') === '1') {
        document.body.classList.add('v35-sb-collapsed');
      }
    } catch (e) {}
  }

  function toggleSidebarSmart() {
    const sb = document.querySelector('.sidebar, aside.sidebar');
    if (window.innerWidth <= 860) {
      if (origTopbarSidebarBtn) origTopbarSidebarBtn.click();
      else if (sb) { sb.classList.toggle('open'); sb.classList.toggle('show'); }
      return;
    }
    const collapsed = document.body.classList.toggle('v35-sb-collapsed');
    try { localStorage.setItem('np_v35_sb_collapsed', collapsed ? '1' : '0'); } catch (e) {}
    setTimeout(() => {
      if (window.NP_V35_EXAM?.reflowExamOptions) window.NP_V35_EXAM.reflowExamOptions(document);
    }, 200);
  }

  function enhanceSidebarToggle() {
    const topbarLeft = document.querySelector('.topbar-left');
    const sb = document.querySelector('.sidebar, aside.sidebar');
    if (!sb) {
      const fab = document.getElementById('v35-sb-reopen-fab');
      if (fab) fab.classList.remove('is-needed');
      return;
    }

    // 1. Ẩn nút thu gọn cũ nằm trên thanh Banner ngang
    if (topbarLeft) {
      const btns = [...topbarLeft.querySelectorAll('button')];
      for (const b of btns) {
        if (b.id === 'btn-lobby-back' || b.id === 'btn-rev-back') continue;
        const txt = (b.textContent || '').trim();
        const hint = ((b.id || '') + ' ' + (b.title || '') + ' ' + (b.getAttribute('aria-label') || '')).toLowerCase();
        if (!txt && (hint.includes('sidebar') || hint.includes('menu') || hint.includes('thanh') || b === btns[0])) {
          origTopbarSidebarBtn = b;
          b.style.display = 'none';
          break;
        }
      }
    }

    // 2. Gắn nút thu gọn vào CHÍNH DÒNG CHỮ "NGHIỆP VỤ CHÍNH" ĐANG CÓ (tuyệt đối không tạo dòng chữ thứ 2)
    if (!sb.querySelector('.v35-sb-toggle-btn')) {
      const allEls = [...sb.querySelectorAll('*')];
      // Đánh dấu mọi nhãn nhóm con ("QUẢN TRỊ & HỆ THỐNG"...) để ẩn gọn khi Sidebar thu gọn 64px
      let firstHeadingEl = null;
      for (const el of allEls) {
        if (el.tagName === 'BUTTON' || el.closest('button')) continue;
        if (el.children.length > 0) continue;
        const t = (el.textContent || '').trim();
        if (/^nghiệp vụ chính$/i.test(t) && !firstHeadingEl) {
          firstHeadingEl = el;
        } else if (/^quản trị\s*&\s*hệ thống$/i.test(t) || /^danh mục/i.test(t)) {
          el.classList.add('v35-sb-extra-cap');
        }
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'v35-sb-toggle-btn';
      btn.title = 'Thu gọn / Mở rộng thanh bên';
      btn.innerHTML = SVG.sidebar;
      btn.onclick = toggleSidebarSmart;

      if (firstHeadingEl) {
        const capText = firstHeadingEl.textContent.trim();
        firstHeadingEl.classList.add('v35-sb-inline-row');
        firstHeadingEl.innerHTML = `<span class="v35-sb-cap-txt">${capText}</span>`;
        firstHeadingEl.appendChild(btn);
      } else {
        const row = document.createElement('div');
        row.className = 'v35-sb-inline-row';
        row.style.justifyContent = 'flex-end';
        row.appendChild(btn);
        sb.insertBefore(row, sb.firstChild);
      }
    }

    // 3. Nút mở lại Sidebar gọn dưới Banner trên điện thoại
    let fab = document.getElementById('v35-sb-reopen-fab');
    if (!fab) {
      fab = document.createElement('button');
      fab.id = 'v35-sb-reopen-fab';
      fab.type = 'button';
      fab.className = 'v35-sb-reopen-fab no-print';
      fab.title = 'Mở danh mục';
      fab.innerHTML = SVG.sidebar;
      fab.onclick = toggleSidebarSmart;
      document.body.appendChild(fab);
    }
    fab.classList.add('is-needed');
  }

  // ===================================================================
  // 2. TOPBAR GỌN SẠCH (KHÔNG TRÀN "• Vật lí") & MENU AVATAR MOBILE
  // ===================================================================
  function enhanceTopbarAndAvatar() {
    const topbar = document.querySelector('.topbar, header.topbar, .app-header');
    if (!topbar) return;

    // Dọn gọn dòng phụ dưới "THẦY PHÚ VẬT LÝ": bỏ phần thừa "• Vật lí" tránh tràn qua biên cột Sidebar
    const left = topbar.querySelector('.topbar-left');
    if (left) {
      left.querySelectorAll('div, span, p').forEach((el) => {
        if (el.children.length > 0) return;
        const txt = (el.textContent || '').trim();
        if (/TRƯỜNG\s+THPT.+\s*[•·\-]\s*Vật\s*l[ií]$/i.test(txt)) {
          el.textContent = txt.replace(/\s*[•·\-]\s*Vật\s*l[ií]$/i, '').trim();
        }
      });
    }

    if (topbar.dataset.v35TopbarReady === '1') return;
    topbar.dataset.v35TopbarReady = '1';

    const right = topbar.querySelector('.topbar-right');
    if (!right) return;

    const userTrigger = right.querySelector('.user-pill, .topbar-user');
    const themeWrap = right.querySelector('.theme-switcher-pill, .theme-switcher');
    let settingsBtn = null;
    let logoutBtn = null;

    [...right.querySelectorAll('button')].forEach((b) => {
      if (userTrigger && userTrigger.contains(b)) return;
      if (themeWrap && themeWrap.contains(b)) return;
      const t = ((b.textContent || '') + ' ' + (b.title || '') + ' ' + (b.id || '')).toLowerCase();
      if (t.includes('thoát') || t.includes('đăng xuất') || t.includes('logout')) {
        logoutBtn = b;
        b.classList.add('v35-hide-mobile');
      } else if (t.includes('cài đặt') || t.includes('tài khoản') || t.includes('account') || t.includes('setting')) {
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
      const name = u.full_name || 'Tài khoản';
      const sub = u.class_code ? `Lớp ${u.class_code} • ${u.vnedu_code || ''}` : (u.school_name || 'Giáo viên');

      dd.innerHTML = `
        <div class="v35-av-head">
          <div class="v35-av-name">${name}</div>
          <div class="v35-av-sub">${sub}</div>
        </div>
        ${themeWrap ? `<div class="v35-av-themes"><span style="font-size:12px;font-weight:700;color:var(--text-sub,#64748b);">Giao diện</span><div id="v35-av-theme-slot" style="display:flex;gap:6px;"></div></div>` : ''}
        <button type="button" class="v35-av-item" id="v35-av-acc">${SVG.settings}<span>Tài khoản &amp; Drive</span></button>
        <button type="button" class="v35-av-item danger" id="v35-av-out">${SVG.logout}<span>Đăng xuất</span></button>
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

      dd.querySelector('#v35-av-acc').onclick = () => {
        dd.classList.remove('open');
        if (settingsBtn) settingsBtn.click();
      };
      dd.querySelector('#v35-av-out').onclick = () => {
        dd.classList.remove('open');
        if (logoutBtn) logoutBtn.click();
      };
      dd.classList.toggle('open');
    });
  }

  // ===================================================================
  // 3. THANH NỔI ẢO 2 GIÂY VECTOR SVG (BẮT CUỘN TRÊN MỌI KHUNG)
  // ===================================================================
  function buildGhostDock() {
    let dock = document.getElementById('v35-ghost-dock');
    if (dock) return dock;

    dock = document.createElement('div');
    dock.id = 'v35-ghost-dock';
    dock.className = 'v35-ghost-dock no-print';
    document.body.appendChild(dock);

    dock.addEventListener('mouseenter', () => { dockHovering = true; clearTimeout(dockHideTimer); });
    dock.addEventListener('mouseleave', () => { dockHovering = false; scheduleHideDock(); });
    dock.addEventListener('touchstart', () => { dockHovering = true; clearTimeout(dockHideTimer); }, { passive: true });
    dock.addEventListener('touchend', () => { dockHovering = false; scheduleHideDock(); }, { passive: true });

    let lastScrollTrigger = 0;
    const onUserScroll = () => {
      const now = Date.now();
      if (now - lastScrollTrigger < 120) return;
      lastScrollTrigger = now;

      if (document.body.classList.contains('v35-omr-fullscreen')) return;
      if (document.querySelector('.login-page, .auth-shell')) return;
      if (document.getElementById('v35-omr-persistent-bar')?.style.display === 'grid') return;

      refreshGhostDockActions();
      dock.classList.add('is-visible');
      scheduleHideDock();
    };

    // Bắt cuộn ở chế độ capture: true để bắt được cả khi .main-content cuộn nội bộ!
    document.addEventListener('scroll', onUserScroll, { passive: true, capture: true });
    window.addEventListener('wheel', onUserScroll, { passive: true });
    window.addEventListener('touchmove', onUserScroll, { passive: true });

    return dock;
  }

  function scheduleHideDock() {
    clearTimeout(dockHideTimer);
    dockHideTimer = setTimeout(() => {
      if (dockHovering) return;
      const dock = document.getElementById('v35-ghost-dock');
      if (dock) dock.classList.remove('is-visible');
    }, 2000);
  }

  function findVisiblePageButton(keywords) {
    const btns = [...document.querySelectorAll('#app main button, #app .main-content button, #app .content-area button, #app .page-header button')];
    for (const b of btns) {
      if (b.closest('.v35-ghost-dock, .modal-box, .v35-avatar-dropdown, .sidebar')) continue;
      if (b.offsetParent === null || b.disabled) continue;
      const txt = (b.textContent || '').toLowerCase();
      if (keywords.some((k) => txt.includes(k))) return b;
    }
    return null;
  }

  function refreshGhostDockActions() {
    const dock = document.getElementById('v35-ghost-dock');
    if (!dock) return;

    const actions = [];
    const btnSave = findVisiblePageButton(['lưu', 'xuất bản', 'nộp bài', 'đảo đề']);
    const btnPdf = findVisiblePageButton(['xuất pdf', 'lưu pdf', 'in phiếu']);
    const btnExcel = findVisiblePageButton(['excel', 'vnedu']);
    const btnReload = findVisiblePageButton(['làm mới']);

    if (btnSave) actions.push({ icon: SVG.save, label: 'Lưu nhanh', primary: true, fn: () => btnSave.click() });
    if (btnPdf) actions.push({ icon: SVG.printer, label: 'PDF / In', fn: () => btnPdf.click() });
    if (btnExcel) actions.push({ icon: SVG.excel, label: 'Excel', fn: () => btnExcel.click() });
    if (btnReload) actions.push({ icon: SVG.refresh, label: 'Làm mới', fn: () => btnReload.click() });

    dock.innerHTML = '';
    actions.forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `v35-gd-btn ${a.primary ? 'is-primary' : ''}`;
      b.title = a.label;
      b.innerHTML = `${a.icon}<span class="v35-gd-lbl">${a.label}</span>`;
      b.onclick = () => { a.fn(); scheduleHideDock(); };
      dock.appendChild(b);
    });

    if (actions.length > 0) {
      const sep = document.createElement('span');
      sep.className = 'v35-gd-sep';
      dock.appendChild(sep);
    }

    const topBtn = document.createElement('button');
    topBtn.type = 'button';
    topBtn.className = 'v35-gd-btn';
    topBtn.title = 'Trở về đầu trang';
    topBtn.innerHTML = `${SVG.arrowUp}<span class="v35-gd-lbl">Đầu trang</span>`;
    topBtn.onclick = () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      document.querySelectorAll('.main-content, .content-area, .page-body').forEach((el) => {
        if (el.scrollTop > 0) el.scrollTo({ top: 0, behavior: 'smooth' });
      });
      scheduleHideDock();
    };
    dock.appendChild(topBtn);
  }

  // ===================================================================
  // 4. TỐI ƯU MÀN HÌNH ĐĂNG NHẬP ĐIỆN THOẠI (3 TAB 1 HÀNG, BANNER GỌN)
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

  // ===================================================================
  // 5. ĐỘNG CƠ IN SẠCH QUA IFRAME CÔ LẬP (0% DÍNH GIAO DIỆN MÀN HÌNH)
  // ===================================================================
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
        try { iframe.contentWindow.focus(); iframe.contentWindow.print(); } catch (e) {}
        setTimeout(() => { try { iframe.remove(); } catch (e) {} }, 2500);
      }, 300);
    };

    if (doc.readyState === 'complete') doPrint();
    else iframe.onload = doPrint;
  }

  // ===================================================================
  // 6. KHỞI CHẠY & ĐỒNG BỘ MƯỢT
  // ===================================================================
  function applyAll() {
    enhanceSidebarToggle();
    enhanceTopbarAndAvatar();
    optimizeMobileLogin();
    buildGhostDock();
  }

  function scheduleApply() {
    clearTimeout(applyDebounce);
    applyDebounce = setTimeout(applyAll, 100);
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
        if (t && t.closest && t.closest('#v35-ghost-dock, #v35-avatar-dropdown, #v35-print-iframe, #global-copyright-footer, .toast-container')) {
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
    version: '3.5.1',
    applyAll,
    printHtmlClean,
    syncCustomDockHtml(html) { customDockHtml = html || ''; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
