(function () {
  'use strict';

  /* ── Nav scroll effect ── */
  const nav = document.getElementById('nav');
  const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 20);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ── Active nav link ── */
  const sections = document.querySelectorAll('section[id]');
  const navLinks = document.querySelectorAll('.nav-links a');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        navLinks.forEach(a => {
          a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id);
        });
      }
    });
  }, { rootMargin: '-40% 0px -55% 0px' });
  sections.forEach(s => observer.observe(s));

  /* ── Scroll reveal ── */
  const revealEls = document.querySelectorAll('.reveal');
  const revealObs = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('visible'); revealObs.unobserve(e.target); }
    });
  }, { threshold: 0.12 });
  revealEls.forEach(el => revealObs.observe(el));

  /* ── Hamburger ── */
  const hamburger = document.querySelector('.hamburger');
  const mobileMenu = document.getElementById('mobile-menu');
  hamburger.addEventListener('click', () => {
    const open = mobileMenu.classList.toggle('open');
    hamburger.setAttribute('aria-expanded', open);
  });
  mobileMenu.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', () => {
      mobileMenu.classList.remove('open');
      hamburger.setAttribute('aria-expanded', 'false');
    });
  });

  /* ── Hero Canvas: node-graph animation ── */
  const canvas = document.getElementById('hero-canvas');
  const ctx = canvas.getContext('2d');

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) { canvas.style.display = 'none'; return; }

  let W, H, nodes;
  const NODE_COUNT = 55;
  const MAX_DIST = 160;
  const TEAL = '0,201,177';
  const AMBER = '245,166,35';

  function resize() {
    W = canvas.width = canvas.offsetWidth;
    H = canvas.height = canvas.offsetHeight;
  }

  function initNodes() {
    nodes = Array.from({ length: NODE_COUNT }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      r: Math.random() * 1.8 + 0.8,
      amber: Math.random() < 0.12
    }));
  }

  let mouseX = W / 2, mouseY = H / 2;
  canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
  });

  let scrollY = 0;
  window.addEventListener('scroll', () => { scrollY = window.scrollY; }, { passive: true });

  function draw() {
    ctx.clearRect(0, 0, W, H);

    const parallaxY = scrollY * 0.08;

    nodes.forEach(n => {
      n.x += n.vx;
      n.y += n.vy;
      if (n.x < 0 || n.x > W) n.vx *= -1;
      if (n.y < 0 || n.y > H) n.vy *= -1;
    });

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        const dx = a.x - b.x, dy = (a.y - parallaxY) - (b.y - parallaxY);
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < MAX_DIST) {
          const alpha = (1 - dist / MAX_DIST) * 0.25;
          const color = a.amber || b.amber ? AMBER : TEAL;
          ctx.strokeStyle = `rgba(${color},${alpha})`;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y - parallaxY);
          ctx.lineTo(b.x, b.y - parallaxY);
          ctx.stroke();
        }
      }
    }

    nodes.forEach(n => {
      const dx = n.x - mouseX, dy = (n.y - parallaxY) - mouseY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const glow = dist < 100 ? 0.9 : 0.45;
      const color = n.amber ? AMBER : TEAL;
      ctx.beginPath();
      ctx.arc(n.x, n.y - parallaxY, n.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${color},${glow})`;
      ctx.fill();
    });

    requestAnimationFrame(draw);
  }

  resize();
  initNodes();
  draw();

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resize();
      initNodes();
    }, 150);
  });
})();

/* ── Digital Twin Chat ─────────────────────────────────────────────── */
(function () {
  'use strict';

  const btn      = document.getElementById('dt-btn');
  const panel    = document.getElementById('dt-panel');
  const closeBtn = document.getElementById('dt-close');
  const messages = document.getElementById('dt-messages');
  const input    = document.getElementById('dt-input');
  const send     = document.getElementById('dt-send');
  const typing   = document.getElementById('dt-typing');

  // Matches the server's limits in src/_lib/answer.js.
  const MAX_MESSAGES = 20;
  const MAX_CHARS = 2000;

  let history = [];
  let busy    = false;

  function openPanel()  { panel.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); input.focus(); }
  function closePanel() { panel.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }

  btn.addEventListener('click', () => panel.classList.contains('open') ? closePanel() : openPanel());
  closeBtn.addEventListener('click', closePanel);

  // Close on Escape
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel.classList.contains('open')) closePanel(); });

  function timeStr() {
    const d = new Date();
    return d.getHours().toString().padStart(2,'0') + ':' + d.getMinutes().toString().padStart(2,'0');
  }

  function appendMsg(role, text) {
    const wrap = document.createElement('div');
    wrap.className = 'dt-msg ' + (role === 'user' ? 'user' : 'ai');

    const bubble = document.createElement('div');
    bubble.className = 'dt-bubble';
    bubble.textContent = text;

    const time = document.createElement('div');
    time.className = 'dt-msg-time';
    time.textContent = timeStr();

    wrap.appendChild(bubble);
    wrap.appendChild(time);
    messages.appendChild(wrap);
    messages.scrollTop = messages.scrollHeight;
  }

  function setTyping(show) {
    typing.classList.toggle('show', show);
    if (show) messages.scrollTop = messages.scrollHeight;
  }

  function setBusy(b) {
    busy = b;
    send.disabled = b;
    input.disabled = b;
  }

  async function sendMessage() {
    const text = input.value.trim();
    if (!text || busy) return;

    input.value = '';
    input.style.height = 'auto';
    appendMsg('user', text);
    history.push({ role: 'user', content: text });

    setBusy(true);
    setTyping(true);

    let failure = 'Something went wrong — please try again in a moment.';
    try {
      const res = await fetch('/api/chat', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          messages: history.slice(-MAX_MESSAGES).map(m => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }))
        })
      });

      const data = await res.json();

      if (!res.ok) {
        // The API only returns messages written for visitors.
        if (data.error) failure = data.error;
        throw new Error('Chat API returned ' + res.status);
      }

      const reply = data.choices?.[0]?.message?.content || 'Sorry, I couldn\'t generate a response.';
      history.push({ role: 'assistant', content: reply });
      setTyping(false);
      appendMsg('ai', reply);

    } catch (err) {
      setTyping(false);
      console.error(err);
      appendMsg('ai', failure);
    } finally {
      setBusy(false);
      input.focus();
    }
  }

  // Keep the footer copyright year current.
  const yr = document.getElementById('footer-year');
  if (yr) yr.textContent = new Date().getFullYear();

  send.addEventListener('click', sendMessage);

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });

  // Auto-grow textarea
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 100) + 'px';
  });
})();
