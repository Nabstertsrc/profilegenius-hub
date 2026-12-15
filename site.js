/* Profile Genius — interactions & scroll effects */
(function () {
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Top scroll progress bar
  const bar = document.getElementById('scrollbar');
  if (bar) {
    let raf = null;
    const update = () => {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      bar.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + '%';
      raf = null;
    };
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
    update();
  }

  // Header state on scroll
  const header = document.querySelector('header.site');
  if (header) {
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // Reveal on scroll
  const reveals = document.querySelectorAll('.reveal');
  if (reveals.length) {
    if (reduce || !('IntersectionObserver' in window)) {
      reveals.forEach(el => el.classList.add('in'));
    } else {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            io.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      reveals.forEach(el => io.observe(el));
    }
  }

  // Animated counters
  const counters = document.querySelectorAll('[data-count]');
  if (counters.length) {
    const run = (el) => {
      const target = parseInt(el.dataset.count, 10) || 0;
      if (reduce) { el.textContent = String(target); return; }
      const start = performance.now();
      const dur = 1100;
      const tick = (now) => {
        const p = Math.min(1, (now - start) / dur);
        el.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    if (!('IntersectionObserver' in window)) counters.forEach(run);
    else {
      const cio = new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.isIntersecting) { run(e.target); cio.unobserve(e.target); } });
      }, { threshold: 0.4 });
      counters.forEach(c => cio.observe(c));
    }
  }

  // Parallax orbs
  const orbs = document.querySelectorAll('.orb');
  if (orbs.length && !reduce) {
    let raf = null;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        const y = window.scrollY;
        orbs.forEach((orb, i) => {
          const speed = i === 0 ? 0.12 : -0.08;
          orb.style.transform = `translate3d(0, ${y * speed}px, 0)`;
        });
        raf = null;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  // Pointer tilt on cards (desktop, fine pointer)
  if (!reduce && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.querySelectorAll('.card, .repo').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(900px) rotateX(${(-y * 4).toFixed(2)}deg) rotateY(${(x * 5).toFixed(2)}deg) translateY(-3px)`;
      });
      card.addEventListener('pointerleave', () => { card.style.transform = ''; });
    });
  }

  // App filter + search (index page)
  const grid = document.getElementById('apps-grid');
  if (grid) {
    let filter = 'all';
    const q = document.getElementById('q');
    const cards = Array.from(grid.querySelectorAll('.card'));
    const apply = () => {
      const term = (q && q.value ? q.value : '').toLowerCase().trim();
      cards.forEach((card) => {
        const okType = filter === 'all' || card.dataset.type === filter;
        const hay = (card.dataset.name || '') + ' ' + (card.textContent || '').toLowerCase();
        const okTerm = !term || hay.toLowerCase().includes(term);
        card.style.display = okType && okTerm ? '' : 'none';
      });
    };
    document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
      t.classList.add('active');
      filter = t.dataset.filter;
      apply();
    }));
    if (q) q.addEventListener('input', apply);
  }

  // In-page app engine
  const engine = document.getElementById('engine');
  if (engine) {
    const frame = document.getElementById('engineFrame');
    const title = document.getElementById('engineTitle');
    const newTab = document.getElementById('engineNew');
    const open = (path, name) => {
      title.textContent = name;
      newTab.href = path;
      frame.src = path;
      engine.classList.add('show');
      engine.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    };
    const close = () => {
      engine.classList.remove('show');
      engine.setAttribute('aria-hidden', 'true');
      frame.src = 'about:blank';
      document.body.style.overflow = '';
    };
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-app]');
      if (btn) { e.preventDefault(); e.stopPropagation(); open(btn.dataset.app, btn.dataset.title); }
    });
    document.getElementById('engineClose').addEventListener('click', close);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && engine.classList.contains('show')) close(); });
  }

  // PWA install prompt (index only)
  const installBtn = document.getElementById('installTop');
  if (installBtn) {
    let deferred = null;
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!standalone && (ios || deferred)) installBtn.hidden = false;
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault(); deferred = e;
      if (!standalone) installBtn.hidden = false;
    });
    window.addEventListener('appinstalled', () => { installBtn.hidden = true; deferred = null; });
    installBtn.addEventListener('click', () => {
      if (deferred) { deferred.prompt(); deferred = null; }
      else if (ios) alert('Tap Share, then "Add to Home Screen" to install Profile Genius.');
    });
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((reg) => {
        reg.update().catch(() => {});
      }).catch(() => {});
    });
  }
})();
