/* IELTS Harper – Test mode and Practice mode for the Reading passage pages (owner, 2026-12-30).
   Master copy in IELTS-Reading-Passages-Compilation/assets/, copied into each site that uses reading.js or exam.js.
   Use: <body class="reading" data-passage="1|2|3">, then this script after reading.js / exam.js.
   Test mode: counts down 15 / 20 / 25 minutes for Passage 1 / 2 / 3 from the moment it starts (closing the
   page does not stop it), keeps answers and study guides hidden until submitting, submits by itself at 0:00
   and then locks the answers. Practice mode: counts up from 0:00 while the page is open, until submitting.
   Reset clears the answers and asks for the mode again. The mode and time are kept in this browser.
   It only uses the page's own events (ih:check, ih:reset); no network requests. */
(function () {
  'use strict';

  var LIMITS = { 1: 15, 2: 20, 3: 25 };
  var passage = +document.body.getAttribute('data-passage');
  var wrap = document.querySelector('.timer-wrap');
  var engine = window.__reading;
  if (!LIMITS[passage] || !wrap || !engine) return;
  // The teacher looking back at a student's work: no clock.
  if (/[?&]review=/.test(location.search)) {
    wrap.hidden = true;
    return;
  }

  var LIMIT = LIMITS[passage] * 60000;
  var KEY = 'ih-mode:' + location.pathname;
  var data = engine.data;
  var $ = function (id) {
    return document.getElementById(id);
  };
  var announce = $('announce');
  var checkBtn = $('check-btn');
  var showBtn = $('show-btn');

  // Who is using the page now ('' while the portal has not said).
  function person() {
    var w = window.IHPage && window.IHPage.who();
    return w ? (w.signedIn ? 'account:' : 'name:') + w.name.toLowerCase() : '';
  }

  // state: { mode: 'test' | 'practice', who, startedAt, spent, done, finalMs, timedOut }
  var state = null;
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && (saved.mode === 'test' || saved.mode === 'practice')) state = saved;
  } catch (e) {}
  function keep() {
    try {
      if (state) localStorage.setItem(KEY, JSON.stringify(state));
      else localStorage.removeItem(KEY);
    } catch (e) {}
  }

  // ---- Toolbar: the mode and the clock take the place of the old timer ----
  wrap.textContent = '';
  var badge = document.createElement('span');
  badge.className = 'mode-badge';
  var clock = document.createElement('span');
  clock.className = 'timer';
  clock.id = 'mode-clock';
  clock.setAttribute('role', 'timer');
  wrap.appendChild(badge);
  wrap.appendChild(clock);

  var note = document.createElement('p');
  note.className = 'mode-note';
  note.hidden = true;
  var score = $('score');
  score.parentNode.insertBefore(note, score);

  function fmt(ms, up) {
    var s = Math.max(0, up ? Math.ceil(ms / 1000) : Math.floor(ms / 1000));
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }

  var last = Date.now(); // practice: when the time was last added up
  function elapsed() {
    if (!state) return 0;
    if (state.done) return state.finalMs;
    return state.mode === 'test' ? Math.min(LIMIT, Date.now() - state.startedAt) : state.spent;
  }
  function addUp() {
    var now = Date.now();
    if (state && !state.done && state.mode === 'practice') {
      state.spent += now - last;
      keep();
    }
    last = now;
  }

  function draw() {
    var mode = state ? state.mode : '';
    badge.textContent = (mode === 'test' ? 'Test mode' : mode === 'practice' ? 'Practice mode' : 'Reading') + ' · Passage ' + passage;
    var left = LIMIT - elapsed();
    var text = mode === 'test' ? fmt(left, true) : fmt(elapsed());
    clock.textContent = text;
    clock.classList.toggle('low', mode === 'test' && !state.done && left <= 120000);
    clock.setAttribute('aria-label', (mode === 'test' ? 'Time left ' : 'Time used ') + text);
  }

  // Answers cannot be changed after a test is submitted.
  var locked = false;
  function lock(on) {
    if (!on && !locked) return;
    locked = on;
    Array.prototype.forEach.call(document.querySelectorAll('[data-q]'), function (e) {
      if (e.disabled !== on) e.disabled = on;
    });
  }

  function apply() {
    var test = !!state && state.mode === 'test';
    var done = !!state && state.done;
    document.body.classList.toggle('mode-test', test);
    document.body.classList.toggle('mode-done', done);
    showBtn.hidden = test && !done;
    checkBtn.textContent = done && !test ? 'Check again' : 'Submit';
    checkBtn.disabled = test && done;
    lock(test && done);
    note.hidden = !done;
    draw();
  }

  function describe() {
    if (state.mode === 'practice') return 'Submitted. Your time: ' + fmt(state.finalMs) + '.';
    if (state.timedOut) return 'Time is up: your answers were submitted automatically.';
    return 'Submitted. Time used: ' + fmt(state.finalMs) + ' of ' + fmt(LIMIT) + '.';
  }

  // ---- Submitting ----
  var sendingNow = false; // submitted by the clock: no "are you sure?"
  document.addEventListener('ih:check', function () {
    if (!state) return;
    if (state.done) return;
    addUp();
    state.finalMs = elapsed();
    state.done = true;
    keep();
    note.textContent = describe();
    // After the page has finished marking.
    setTimeout(function () {
      apply();
      announce.textContent = note.textContent;
    }, 0);
  });
  // A test is submitted once: ask first when questions are still blank.
  document.addEventListener(
    'click',
    function (e) {
      if (!e.target.closest || e.target.closest('#check-btn') !== checkBtn) return;
      if (sendingNow || !state || state.done || state.mode !== 'test') return;
      var blank = data.total - (+$('answered').textContent || 0);
      if (blank > 0 && !window.confirm(blank + ' question(s) are not answered yet. Submit anyway? You cannot change your answers after submitting.')) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );
  function timeUp() {
    state.timedOut = true;
    sendingNow = true;
    checkBtn.click();
    sendingNow = false;
  }

  // ---- The clock ----
  var ready = false; // saved answers are on the page: the clock may submit
  setInterval(function () {
    if (!state) return;
    if (state.done) {
      if (state.mode === 'test') lock(true); // answers loaded from another device redraw the boxes
      return;
    }
    addUp();
    draw();
    if (state.mode !== 'test') return;
    var left = LIMIT - (Date.now() - state.startedAt);
    if (left <= 300000 && left > 299000) announce.textContent = '5 minutes left.';
    if (left <= 0 && ready) timeUp();
  }, 500);
  window.addEventListener('pagehide', addUp);

  // ---- Choosing the mode ----
  function hasAnswers() {
    return +$('answered').textContent > 0;
  }
  function setInert(on) {
    ['header', '.toolbar', 'main'].forEach(function (sel) {
      var el = document.querySelector(sel);
      if (!el) return;
      if (on) el.setAttribute('inert', '');
      else el.removeAttribute('inert');
    });
  }
  function start(mode) {
    // A test starts with a blank answer sheet.
    if (mode === 'test' && hasAnswers()) {
      data.questions.forEach(function (q) {
        engine.setValue(q, q.kind === 'multi' ? [] : '');
      });
      var first = document.querySelector('[data-q]');
      if (first) first.dispatchEvent(new Event('change', { bubbles: true }));
    }
    state = null;
    if (mode === 'test') {
      // A new go for the teacher's record.
      starting = true;
      document.dispatchEvent(new CustomEvent('ih:reset'));
      starting = false;
    }
    state = { mode: mode, who: person(), startedAt: Date.now(), spent: 0, done: false, finalMs: 0, timedOut: false };
    last = Date.now();
    ready = true;
    keep();
    apply();
  }

  var starting = false;
  var chooser = null;
  function card(mode, title, lines) {
    return '<button type="button" class="mode-card" data-mode="' + mode + '"><strong>' + title + '</strong><span>' + lines + '</span></button>';
  }
  function makeChooser() {
    chooser = document.createElement('div');
    chooser.className = 'name-overlay mode-overlay';
    chooser.innerHTML =
      '<div class="name-box" role="dialog" aria-modal="true" aria-labelledby="mode-title">' +
      '<h2 id="mode-title">Passage ' + passage + ': choose a mode</h2>' +
      '<div class="mode-choices">' +
      card('test', 'Test mode', LIMITS[passage] + ' minutes, counting down. Answers stay hidden until you submit. At 0:00 your answers are submitted automatically. The clock keeps running if you close the page.') +
      card('practice', 'Practice mode', 'No time limit. The clock counts up from 0:00 until you submit.') +
      '</div>' +
      '<p class="mode-hint" role="status"></p>' +
      '</div>';
    chooser.addEventListener('click', function (e) {
      var b = e.target.closest('.mode-card');
      if (!b || b.disabled) return;
      chooser.remove();
      chooser = null;
      setInert(false);
      start(b.getAttribute('data-mode'));
    });
    document.body.appendChild(chooser);
    setInert(true);
  }

  // Waits for the name box and for the saved answers (at most 10 s), then asks for the mode if needed.
  var waiting = null;
  function whenReady() {
    clearInterval(waiting);
    var waited = 0;
    function step() {
      if (document.querySelector('.name-overlay:not(.mode-overlay)')) return;
      var loading = !!document.querySelector('.saver-status.loading') && waited < 10000;
      waited += 200;
      // Another person on this device (or another name) chooses for themselves.
      if (!loading && state && state.who && person() && state.who !== person()) {
        state = null;
        keep();
        apply();
      }
      if (!state) {
        if (!chooser) makeChooser();
        Array.prototype.forEach.call(chooser.querySelectorAll('.mode-card'), function (b) {
          b.disabled = loading;
        });
        chooser.querySelector('.mode-hint').textContent = loading
          ? 'Loading your saved answers…'
          : hasAnswers()
            ? 'Test mode starts with a blank answer sheet: the answers now on this page will be cleared.'
            : '';
      }
      if (loading) return;
      clearInterval(waiting);
      ready = true;
      if (chooser) chooser.querySelector('.mode-card').focus();
      else if (state.done) restoreResult();
    }
    waiting = setInterval(step, 200);
    step();
  }
  // A submitted page that is opened again shows its marks (nothing is saved or sent).
  function restoreResult() {
    if (window.IHPage) {
      window.IHPage.show(window.IHPage.values());
      var n = data.questions.reduce(function (sum, q) {
        return sum + window.IHPage.points(q);
      }, 0);
      score.textContent = 'Score: ' + n + ' / ' + data.total;
    }
    apply();
  }

  document.addEventListener('ih:reset', function () {
    if (starting) return;
    state = null;
    keep();
    apply();
    // After the page has cleared the answers.
    setTimeout(whenReady, 0);
  });

  // The teacher's record counts no time while the mode is being chosen.
  if (window.IHPage)
    window.IHPage.paused = function () {
      return !state;
    };
  if (state && state.done) note.textContent = describe();
  apply();
  whenReady();
})();
