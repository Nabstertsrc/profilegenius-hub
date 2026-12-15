/* Profile Genius — agency interactions */
(function () {
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Preloader + hero line reveal */
  const pre = document.getElementById('preloader');
  const revealHeroLines = () => {
    document.querySelectorAll('.hero-title .line > span').forEach((s, i) => {
      setTimeout(() => s.classList.add('in'), reduce ? 0 : i * 110);
    });
  };
  if (pre) {
    const countEl = pre.querySelector('.pl-count');
    const dur = reduce ? 0 : 900;
    const start = performance.now();
    const tick = (now) => {
      const p = dur === 0 ? 1 : Math.min(1, (now - start) / dur);
      if (countEl) countEl.textContent = Math.round(p * 100) + '%';
      if (p < 1) requestAnimationFrame(tick);
      else setTimeout(() => {
        pre.classList.add('done');
        revealHeroLines();
        setTimeout(() => { pre.style.display = 'none'; }, 950);
      }, reduce ? 0 : 120);
    };
    requestAnimationFrame(tick);
  } else {
    revealHeroLines();
  }

  /* Scroll progress */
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

  /* Header state */
  const header = document.querySelector('header.site');
  if (header) {
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* Custom cursor */
  const fine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (fine && !reduce) {
    const dot = document.createElement('div');
    const ring = document.createElement('div');
    dot.className = 'cursor-dot';
    ring.className = 'cursor-ring';
    document.body.appendChild(dot);
    document.body.appendChild(ring);
    let mx = -100, my = -100, rx = -100, ry = -100;
    window.addEventListener('pointermove', (e) => {
      mx = e.clientX; my = e.clientY;
      dot.style.transform = `translate(${mx}px, ${my}px) translate(-50%,-50%)`;
    }, { passive: true });
    const loop = () => {
      rx += (mx - rx) * 0.16; ry += (my - ry) * 0.16;
      ring.style.transform = `translate(${rx}px, ${ry}px) translate(-50%,-50%)`;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    document.addEventListener('pointerover', (e) => {
      const t = e.target.closest('a, button, .work-row, .repo, .dl-item, input');
      ring.classList.toggle('hover', !!t);
    });
  }

  /* Reveal on scroll (staggered for rows and repo cards) */
  const reveals = document.querySelectorAll('.reveal');
  if (reveals.length) {
    if (reduce || !('IntersectionObserver' in window)) reveals.forEach(el => el.classList.add('in'));
    else {
      const io = new IntersectionObserver((entries) => {
        let batch = 0;
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          if (el.classList.contains('work-row') || el.classList.contains('repo')) {
            el.style.transitionDelay = Math.min(batch * 55, 440) + 'ms';
            batch++;
          }
          el.classList.add('in');
          io.unobserve(el);
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      reveals.forEach(el => io.observe(el));
    }
  }

  /* Section heading slide-up on scroll */
  const headings = document.querySelectorAll('.sec-head h2');
  if (headings.length) {
    headings.forEach((h) => {
      const inner = document.createElement('span');
      inner.className = 'h2-in';
      inner.innerHTML = h.innerHTML;
      h.innerHTML = '';
      h.appendChild(inner);
      if (reduce || !('IntersectionObserver' in window)) h.classList.add('in');
    });
    if (!reduce && 'IntersectionObserver' in window) {
      const hio = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('in');
          hio.unobserve(entry.target);
        });
      }, { rootMargin: '0px 0px -10% 0px', threshold: 0.15 });
      headings.forEach(h => hio.observe(h));
    }
  }

  /* Scroll-linked marquee: drifts slowly, speeds up and reverses with scroll */
  const marqueeTrack = document.querySelector('.marquee .track');
  if (marqueeTrack && !reduce) {
    marqueeTrack.style.animation = 'none';
    let mVisible = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => { mVisible = entries[0].isIntersecting; }, { rootMargin: '80px 0px' }).observe(marqueeTrack);
    }
    let pos = 0;
    let last = performance.now();
    const loop = (now) => {
      requestAnimationFrame(loop);
      const dt = Math.min(50, now - last) / 1000;
      last = now;
      if (!mVisible || document.hidden) return;
      const half = marqueeTrack.scrollWidth / 2 || 1;
      const scroll = window.scrollY || 0;
      const heroH = Math.max(1, window.innerHeight);
      const speed = 42 + Math.min(320, Math.abs(scroll - (loop.lastScroll || scroll)) * 32);
      pos = (pos + dt * speed) % half;
      loop.lastScroll = scroll;
      const x = -((pos + scroll * 0.55) % half);
      marqueeTrack.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
    };
    requestAnimationFrame(loop);
  }

  /* Gentle hero copy parallax + nav scroll spy */
  const heroTitle = document.querySelector('.hero-title');
  const navLinks = Array.from(document.querySelectorAll('.nav a[href*="#"]'));
  const sections = navLinks.map(a => {
    const id = (a.getAttribute('href') || '').split('#')[1];
    return id ? document.getElementById(id) : null;
  }).filter(Boolean);
  if ((heroTitle || sections.length) && !reduce) {
    let sraf = null;
    const onScroll = () => {
      if (sraf) return;
      sraf = requestAnimationFrame(() => {
        const y = window.scrollY || 0;
        if (heroTitle) heroTitle.style.transform = `translate3d(0, ${(Math.min(y, 900) * 0.07).toFixed(1)}px, 0)`;
        let current = null;
        sections.forEach((sec) => {
          const r = sec.getBoundingClientRect();
          if (r.top <= window.innerHeight * 0.42 && r.bottom > window.innerHeight * 0.25) current = sec.id;
        });
        navLinks.forEach((a) => {
          const id = (a.getAttribute('href') || '').split('#')[1];
          a.classList.toggle('active', !!current && id === current);
        });
        sraf = null;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* Word-by-word statement reveal on scroll */
  const splits = document.querySelectorAll('.split-words');
  if (splits.length) {
    splits.forEach((el) => {
      const text = el.textContent || '';
      el.textContent = '';
      text.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { el.appendChild(document.createTextNode(' ')); return; }
        const span = document.createElement('span');
        span.className = 'w';
        span.textContent = part;
        el.appendChild(span);
      });
    });
    if (reduce) {
      splits.forEach(el => el.querySelectorAll('.w').forEach(w => w.classList.add('on')));
    } else {
      let raf = null;
      const update = () => {
        const vh = window.innerHeight;
        splits.forEach((el) => {
          const rect = el.getBoundingClientRect();
          const total = rect.height + vh * 0.35;
          const passed = (vh * 0.85 - rect.top) / total;
          const p = Math.max(0, Math.min(1, passed));
          const words = el.querySelectorAll('.w');
          const n = Math.round(p * words.length);
          words.forEach((w, i) => w.classList.toggle('on', i < n));
        });
        raf = null;
      };
      window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
      window.addEventListener('resize', update);
      update();
    }
  }

  /* Counters */
  const counters = document.querySelectorAll('[data-count]');
  if (counters.length) {
    const run = (el) => {
      const target = parseInt(el.dataset.count, 10) || 0;
      if (reduce) { el.textContent = String(target); return; }
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / 1200);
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

  /* Work filter + search */
  const grid = document.getElementById('work-list');
  if (grid) {
    let filter = 'all';
    const q = document.getElementById('q');
    const rows = Array.from(grid.querySelectorAll('.work-row'));
    const apply = () => {
      const term = (q && q.value ? q.value : '').toLowerCase().trim();
      rows.forEach((row, i) => {
        const okType = filter === 'all' || row.dataset.type === filter;
        const hay = (row.dataset.name || '') + ' ' + (row.textContent || '').toLowerCase();
        const okTerm = !term || hay.toLowerCase().includes(term);
        const show = okType && okTerm;
        row.style.display = show ? '' : 'none';
        const num = row.querySelector('.num');
        if (num && show) num.textContent = String(i + 1).padStart(2, '0');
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

  /* In-page app engine */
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

  /* PWA install */
  const installBtn = document.getElementById('installTop');
  if (installBtn) {
    let deferred = null;
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; if (!standalone) installBtn.hidden = false; });
    window.addEventListener('appinstalled', () => { installBtn.hidden = true; deferred = null; });
    if (!standalone && ios) installBtn.hidden = false;
    installBtn.addEventListener('click', () => {
      if (deferred) { deferred.prompt(); deferred = null; }
      else if (ios) alert('Tap Share, then "Add to Home Screen" to install Profile Genius.');
    });
  }

  /* Service worker */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((reg) => { reg.update().catch(() => {}); }).catch(() => {});
    });
  }

  /* Footer year */
  const y = document.getElementById('y');
  if (y) y.textContent = new Date().getFullYear();
})();
