/* ==========================================================================
   NAWA · app.js — the interface
   Boots the core, then wires every panel on the page to it.
   No dependencies. No build step.
   ========================================================================== */

(function () {
  'use strict';

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* Everything below runs once the markup is in the document, so the same file
     works on a plain page and inside a host that mounts it after load. */
  function boot() {
    if (booted) return;
    booted = true;

  /* ---------- 1. the core ------------------------------------------------ */

  var canvas = $('#core');
  var core = null;

  if (canvas && window.NawaCore) {
    core = window.NawaCore.create(canvas, { points: 4200 });
    if (core.ok) canvas.classList.add('is-live');

    // Start at once: the hero must never be blank because an observer was late.
    core.start();

    // The observer (and the scroll check below) only pause it off screen.
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) core.start();
          else core.stop();
        });
      }, { threshold: 0.01 }).observe(canvas);
    } else {
      core.start();
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) core.stop();
      else core.start();
    });

    if ('ResizeObserver' in window) {
      new ResizeObserver(function () { core.resize(); }).observe(canvas);
    } else {
      window.addEventListener('resize', function () { core.resize(); }, { passive: true });
    }

    // Pointer parallax: the core leans toward the cursor.
    if (!reduced && window.matchMedia('(pointer: fine)').matches) {
      window.addEventListener('pointermove', function (event) {
        var x = (event.clientX / window.innerWidth) * 2 - 1;
        var y = (event.clientY / window.innerHeight) * 2 - 1;
        core.pointer(x, y);
      }, { passive: true });
    }
  }

  /* ---------- 2. reveal on scroll ----------------------------------------
     A viewport sweep, not an observer: one function decides what is on screen,
     and it runs on load, on scroll and once more after a beat. Nothing stays
     hidden because a callback never arrived. */

  var reveals = $$('.reveal');
  var counters = $$('[data-count]');
  var terminalBox = document.querySelector('.terminal');
  var pendingReveal = reveals.slice();
  var pendingCount = counters.slice();
  var terminalShown = false;

  function inView(el, margin) {
    var box = el.getBoundingClientRect();
    var h = window.innerHeight || document.documentElement.clientHeight;
    return box.top < h - (margin || 0) && box.bottom > 0;
  }

  function sweep() {
    if (pendingReveal.length) {
      var still = [];
      pendingReveal.forEach(function (el) {
        if (inView(el, 40)) el.classList.add('in');
        else still.push(el);
      });
      pendingReveal = still;
    }
    if (pendingCount.length) {
      var waiting = [];
      pendingCount.forEach(function (el) {
        if (inView(el, 0)) runCounter(el);
        else waiting.push(el);
      });
      pendingCount = waiting;
    }
    if (!terminalShown && terminalBox && inView(terminalBox, 80)) {
      terminalBox.classList.add('is-in');
      terminalShown = true;
    }
  }

  // Above the fold: show now, staggered by the CSS delay already on each node.
  var heroSection = document.getElementById('top');
  if (heroSection) {
    $$('.reveal', heroSection).forEach(function (el) { el.classList.add('in'); });
    pendingReveal = pendingReveal.filter(function (el) { return !el.classList.contains('in'); });
  }

  if (reduced) {
    reveals.forEach(function (el) { el.classList.add('in'); });
    pendingReveal = [];
  }

  sweep();
  window.addEventListener('scroll', sweep, { passive: true });
  window.addEventListener('resize', sweep, { passive: true });
  setTimeout(sweep, 900);
  setTimeout(sweep, 2400);

  /* ---------- 3. counters ------------------------------------------------ */

  function formatNumber(value, decimals, group) {
    var fixed = value.toFixed(decimals);
    if (!group) return fixed;
    var parts = fixed.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  function runCounter(el) {
    var target = parseFloat(el.getAttribute('data-count'));
    var decimals = parseInt(el.getAttribute('data-decimals') || '0', 10);
    var group = el.hasAttribute('data-group');
    if (isNaN(target)) return;
    if (reduced) {
      el.textContent = formatNumber(target, decimals, group);
      return;
    }
    var duration = 1400;
    var start = 0;
    function step(now) {
      if (!start) start = now;
      var t = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - t, 3);
      el.textContent = formatNumber(target * eased, decimals, group);
      if (t < 1) requestAnimationFrame(step);
      else el.textContent = formatNumber(target, decimals, group);
    }
    requestAnimationFrame(step);
  }

  /* ---------- 4. sparkline + signal bars --------------------------------- */

  function bars(host, count) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var span = document.createElement('span');
      host.appendChild(span);
      out.push(span);
    }
    return out;
  }

  var sparkHost = $('#spark');
  if (sparkHost) {
    var spark = bars(sparkHost, 18);
    var seed = 61;
    var paintSpark = function () {
      spark.forEach(function (el, i) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        var v = 26 + (seed / 2147483648) * 74 * (0.55 + 0.45 * Math.sin(i * 0.6));
        el.style.height = Math.max(8, Math.min(100, v)) + '%';
      });
    };
    paintSpark();
    if (!reduced) setInterval(paintSpark, 2200);
  }

  var barsHost = $('#bars');
  var waveNow = $('#waveNow');
  if (barsHost) {
    var signal = bars(barsHost, 46);
    var t0 = 0;
    var paintSignal = function () {
      t0 += 0.42;
      signal.forEach(function (el, i) {
        var v =
          42 +
          26 * Math.sin(i * 0.42 + t0) +
          14 * Math.sin(i * 0.13 - t0 * 0.7) +
          Math.random() * 12;
        el.style.height = Math.max(6, Math.min(100, v)) + '%';
      });
      if (waveNow) {
        waveNow.textContent = (0.6 + Math.random() * 0.2).toFixed(2) + ' ms';
      }
    };
    paintSignal();
    if (!reduced) setInterval(paintSignal, 1600);
  }

  /* ---------- 5. nav, rail, stack ---------------------------------------- */

  var nav = $('#nav');
  var rail = $('#rail');
  var stack = $('#stack');
  var hero = $('#top');
  var ticking = false;

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var y = window.scrollY || document.documentElement.scrollTop;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      if (rail) rail.style.width = (max > 0 ? Math.min(1, y / max) * 100 : 0) + '%';
      if (nav) nav.classList.toggle('is-stuck', y > 24);
      if (canvas && core && core.ok) {
        var box = canvas.getBoundingClientRect();
        if (box.bottom > 0 && box.top < window.innerHeight) core.start();
        else core.stop();
      }

      if (stack && !reduced && window.innerWidth > 980) {
        var rect = stack.getBoundingClientRect();
        var vh = window.innerHeight;
        var progress = (vh - rect.top) / (vh + rect.height);
        progress = Math.max(0, Math.min(1, progress));
        var tilt = 12 - progress * 20;
        var shift = (progress - 0.5) * 18;
        stack.style.transform = 'rotateX(' + tilt.toFixed(2) + 'deg) rotateZ(' + (shift * 0.12).toFixed(2) + 'deg) translateY(' + (shift * -0.4).toFixed(2) + 'px)';
      }
      ticking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // The hero dims as it leaves: the machine steps back.
  if (hero && !reduced) {
    window.addEventListener('scroll', function () {
      var y = window.scrollY;
      var limit = hero.offsetHeight * 0.85;
      hero.style.setProperty('--hero-fade', String(Math.min(1, y / limit)));
    }, { passive: true });
  }

  /* ---------- 6. console ------------------------------------------------- */

  var cohesion = $('#cohesion');
  var spin = $('#spin');
  var cohesionOut = $('#cohesionOut');
  var spinOut = $('#spinOut');
  var readout = $('#readout');
  var consoleState = $('#consoleState');

  function syncConsole(pulsed) {
    var c = cohesion ? parseInt(cohesion.value, 10) : 100;
    var s = spin ? parseInt(spin.value, 10) : 100;
    if (cohesionOut) cohesionOut.textContent = String(c);
    if (spinOut) spinOut.textContent = String(s);
    if (cohesion) cohesion.style.setProperty('--fill', c + '%');
    if (spin) spin.style.setProperty('--fill', (s / 2) + '%');

    if (core) {
      core.setDispersion((100 - c) / 100 * 0.75);
      core.setSpin(s / 100);
    }
    if (readout) {
      readout.textContent = 'COH ' + c + ' · SPIN ' + (s / 100).toFixed(2) + '× · PULSE ' + (pulsed ? 'SENT' : 'IDLE');
    }
    if (consoleState) {
      consoleState.textContent = c < 40 ? 'DISPERSED' : s > 150 ? 'FAST' : 'NOMINAL';
    }
  }

  if (cohesion) cohesion.addEventListener('input', function () { syncConsole(false); });
  if (spin) spin.addEventListener('input', function () { syncConsole(false); });

  var pulseBtn = $('#pulseBtn');
  if (pulseBtn) {
    pulseBtn.addEventListener('click', function () {
      if (core) core.pulse();
      syncConsole(true);
      setTimeout(function () { syncConsole(false); }, 1400);
    });
  }

  var resetBtn = $('#resetBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      if (cohesion) cohesion.value = '100';
      if (spin) spin.value = '100';
      syncConsole(false);
    });
  }
  syncConsole(false);

  /* ---------- 7. terminal ------------------------------------------------
     Lines stagger in once the log is on screen; the sweep above owns the class. */
  var lines = $$('#terminal li');
  lines.forEach(function (li, i) {
    li.style.transitionDelay = (reduced ? 0 : i * 110) + 'ms';
  });

  /* ---------- 8. access form -------------------------------------------- */

  var form = $('#accessForm');
  var result = $('#accessResult');
  if (form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var input = $('#email');
      var value = (input && input.value || '').trim();
      var valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);

      if (!valid) {
        if (input) input.setAttribute('aria-invalid', 'true');
        if (result) result.textContent = 'تحقّق من البريد الإلكتروني';
        return;
      }
      if (input) input.removeAttribute('aria-invalid');

      // A local, deterministic queue number. Nothing leaves the page.
      var hash = 0;
      for (var i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) % 1679616;
      var code = ('00000' + hash.toString(36).toUpperCase()).slice(-5);

      if (result) result.textContent = 'تم · رقمك في الطابور ' + code;
      var button = $('button[type="submit"]', form);
      if (button) {
        button.textContent = 'في الطابور';
        button.disabled = true;
        button.style.opacity = '.65';
      }
      if (input) input.readOnly = true;
    });
  }

  api.core = core;
  }

  var booted = false;
  var api = { boot: boot, core: null };

  // Published before boot, so a host that mounts the markup later can call it.
  window.NAWA = api;

  if (document.getElementById('core')) boot();
})();
