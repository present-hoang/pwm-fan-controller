(function () {
  'use strict';

  var CANVAS_W = 1920;
  var CANVAS_H = 1080;
  var TRANSITION_MS = 450;
  var IDLE_MS = 2500;
  var SWIPE_THRESHOLD = 40;

  var deck = document.getElementById('deck');
  var slides = deck ? Array.prototype.slice.call(deck.querySelectorAll(':scope > .slide')) : [];
  var count = slides.length;

  var currentIndex = 0;
  var initialized = false;
  var isOverview = false;
  var overviewIndex = 0;
  var overviewCols = 5;

  var enterRafId = 0;
  var transitionToken = 0;
  var leaveTimers = new WeakMap();
  var leaveHandlers = new WeakMap();

  var idleTimer = 0;
  var lastPointerX = null;
  var lastPointerY = null;
  var pointerOverControls = false;

  var reducedMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  var chrome = null;
  var actEl = null;
  var sepEl = null;
  var titleEl = null;
  var counterEl = null;
  var prevBtn = null;
  var nextBtn = null;
  var overviewBtn = null;
  var fullscreenBtn = null;
  var progressBar = null;
  var liveRegion = null;
  var overviewLayer = null;
  var overviewItems = [];

  function isReducedMotion() {
    return !!(reducedMotionQuery && reducedMotionQuery.matches);
  }

  function clampIndex(i) {
    if (count === 0) return 0;
    if (i < 0) return 0;
    if (i >= count) return count - 1;
    return i;
  }

  function padNumber(n) {
    var digits = Math.max(2, String(count).length);
    var s = String(n);
    while (s.length < digits) s = '0' + s;
    return s;
  }

  function getSlideTitle(slide) {
    return (slide.getAttribute('data-title') || '').trim();
  }

  function getSlideAct(slide) {
    return (slide.getAttribute('data-act') || '').trim();
  }

  function getSlideTheme(slide) {
    var theme = (slide.getAttribute('data-theme') || '').trim().toLowerCase();
    return theme === 'dark' ? 'dark' : 'light';
  }

  function parseHash(hashStr) {
    if (!hashStr) return 0;
    var match = /^#\/(-?\d+)\/?$/.exec(hashStr.trim());
    if (!match) return 0;
    var num = parseInt(match[1], 10);
    if (!isFinite(num)) return 0;
    return clampIndex(num - 1);
  }

  function syncHash(index) {
    if (count === 0) return;
    var targetHash = '#/' + (index + 1);
    if (window.location.hash !== targetHash) {
      try {
        window.history.replaceState(null, '', targetHash);
      } catch (err) {
        // Ignore history restrictions in constrained contexts
      }
    }
  }

  /* Ensure light sections stay light inside body[data-theme="dark"] during crossfades & overview
     when theme.css only defines :root and [data-theme="dark"]. */
  function ensureLightThemeScope() {
    if (!document.body || !window.getComputedStyle) return;
    var rootStyle = window.getComputedStyle(document.documentElement);
    var vars = ['--bg', '--ink', '--ink-2', '--line', '--blue'];
    var rootVals = {};
    var i;
    for (i = 0; i < vars.length; i++) {
      var val = rootStyle.getPropertyValue(vars[i]).trim();
      if (val) rootVals[vars[i]] = val;
    }
    if (!rootVals['--bg']) return;

    var probeOuter = document.createElement('div');
    probeOuter.setAttribute('data-theme', 'dark');
    probeOuter.style.display = 'none';
    var probeInner = document.createElement('div');
    probeInner.setAttribute('data-theme', 'light');
    probeOuter.appendChild(probeInner);
    document.body.appendChild(probeOuter);
    var nestedBg = window.getComputedStyle(probeInner).getPropertyValue('--bg').trim();
    document.body.removeChild(probeOuter);

    if (nestedBg && nestedBg !== rootVals['--bg']) {
      var decls = [];
      for (i = 0; i < vars.length; i++) {
        if (rootVals[vars[i]]) {
          decls.push(vars[i] + ':' + rootVals[vars[i]] + ';');
        }
      }
      var style = document.createElement('style');
      style.textContent = ':where([data-theme="light"]){' + decls.join('') + '}';
      document.head.appendChild(style);
    }
  }

  function createSvg(paths) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < paths.length; i++) {
      var item = paths[i];
      var el = document.createElementNS(ns, item.tag);
      var attrs = item.attrs;
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) {
          el.setAttribute(k, attrs[k]);
        }
      }
      el.setAttribute('stroke', 'currentColor');
      el.setAttribute('stroke-width', '1.5');
      svg.appendChild(el);
    }
    return svg;
  }

  function svgPrev() {
    return createSvg([{ tag: 'path', attrs: { d: 'M10 3.5L5.5 8L10 12.5' } }]);
  }

  function svgNext() {
    return createSvg([{ tag: 'path', attrs: { d: 'M6 3.5L10.5 8L6 12.5' } }]);
  }

  function svgOverview() {
    return createSvg([
      { tag: 'rect', attrs: { x: '2.25', y: '2.25', width: '4.5', height: '4.5' } },
      { tag: 'rect', attrs: { x: '9.25', y: '2.25', width: '4.5', height: '4.5' } },
      { tag: 'rect', attrs: { x: '2.25', y: '9.25', width: '4.5', height: '4.5' } },
      { tag: 'rect', attrs: { x: '9.25', y: '9.25', width: '4.5', height: '4.5' } }
    ]);
  }

  function svgFullscreenEnter() {
    return createSvg([
      { tag: 'path', attrs: { d: 'M2.5 6V2.5H6M10 2.5H13.5V6M13.5 10V13.5H10M6 13.5H2.5V10' } }
    ]);
  }

  function svgFullscreenExit() {
    return createSvg([
      { tag: 'path', attrs: { d: 'M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10H13.5M2.5 10H6V13.5' } }
    ]);
  }

  function buildChrome() {
    chrome = document.createElement('footer');
    chrome.className = 'deck-chrome';
    chrome.id = 'deck-chrome';
    chrome.setAttribute('data-theme', 'light');
    chrome.setAttribute('aria-label', 'Presentation controls');

    var bar = document.createElement('div');
    bar.className = 'deck-bar';

    var meta = document.createElement('div');
    meta.className = 'deck-meta';

    actEl = document.createElement('span');
    actEl.className = 'deck-act';

    sepEl = document.createElement('span');
    sepEl.className = 'deck-meta-sep';
    sepEl.setAttribute('aria-hidden', 'true');

    titleEl = document.createElement('span');
    titleEl.className = 'deck-title';

    meta.appendChild(actEl);
    meta.appendChild(sepEl);
    meta.appendChild(titleEl);

    var controls = document.createElement('div');
    controls.className = 'deck-controls';

    prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'deck-btn';
    prevBtn.setAttribute('data-action', 'prev');
    prevBtn.setAttribute('aria-label', 'Previous slide');
    prevBtn.title = 'Previous slide';
    prevBtn.appendChild(svgPrev());

    counterEl = document.createElement('span');
    counterEl.className = 'deck-counter';
    counterEl.setAttribute('aria-hidden', 'true');

    nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'deck-btn';
    nextBtn.setAttribute('data-action', 'next');
    nextBtn.setAttribute('aria-label', 'Next slide');
    nextBtn.title = 'Next slide';
    nextBtn.appendChild(svgNext());

    overviewBtn = document.createElement('button');
    overviewBtn.type = 'button';
    overviewBtn.className = 'deck-btn';
    overviewBtn.setAttribute('data-action', 'overview');
    overviewBtn.setAttribute('aria-label', 'Slide overview');
    overviewBtn.title = 'Slide overview (O)';
    overviewBtn.setAttribute('aria-pressed', 'false');
    overviewBtn.appendChild(svgOverview());

    fullscreenBtn = document.createElement('button');
    fullscreenBtn.type = 'button';
    fullscreenBtn.className = 'deck-btn';
    fullscreenBtn.setAttribute('data-action', 'fullscreen');
    fullscreenBtn.setAttribute('aria-label', 'Toggle fullscreen');
    fullscreenBtn.title = 'Fullscreen (F)';
    fullscreenBtn.setAttribute('aria-pressed', 'false');
    fullscreenBtn.appendChild(svgFullscreenEnter());

    controls.appendChild(prevBtn);
    controls.appendChild(counterEl);
    controls.appendChild(nextBtn);
    controls.appendChild(overviewBtn);
    controls.appendChild(fullscreenBtn);

    bar.appendChild(meta);
    bar.appendChild(controls);

    var progress = document.createElement('div');
    progress.className = 'deck-progress';
    progress.setAttribute('aria-hidden', 'true');

    progressBar = document.createElement('div');
    progressBar.className = 'deck-progress-bar';
    progress.appendChild(progressBar);

    chrome.appendChild(bar);
    chrome.appendChild(progress);
    document.body.appendChild(chrome);

    liveRegion = document.createElement('div');
    liveRegion.className = 'deck-sr-only';
    liveRegion.setAttribute('aria-live', 'polite');
    liveRegion.setAttribute('aria-atomic', 'true');
    document.body.appendChild(liveRegion);

    prevBtn.addEventListener('click', function () {
      if (isOverview) closeOverview(false);
      prev();
    });

    nextBtn.addEventListener('click', function () {
      if (isOverview) closeOverview(false);
      next();
    });

    overviewBtn.addEventListener('click', function () {
      toggleOverview();
    });

    fullscreenBtn.addEventListener('click', function () {
      toggleFullscreen();
    });

    controls.addEventListener('pointerenter', function () {
      pointerOverControls = true;
      wakeChrome();
    });

    controls.addEventListener('pointerleave', function () {
      pointerOverControls = false;
      scheduleIdleChrome();
    });

    chrome.addEventListener('focusin', function () {
      wakeChrome();
      clearTimeout(idleTimer);
      idleTimer = 0;
    });

    chrome.addEventListener('focusout', function () {
      setTimeout(function () {
        if (chrome && !chrome.contains(document.activeElement)) {
          scheduleIdleChrome();
        }
      }, 0);
    });
  }

  function wakeChrome() {
    if (!chrome) return;
    chrome.classList.remove('is-idle');
    scheduleIdleChrome();
  }

  function scheduleIdleChrome() {
    clearTimeout(idleTimer);
    idleTimer = 0;
    if (!chrome || isOverview || pointerOverControls) return;
    if (chrome.contains(document.activeElement)) return;
    idleTimer = setTimeout(function () {
      if (!chrome || isOverview || pointerOverControls) return;
      if (chrome.contains(document.activeElement)) return;
      chrome.classList.add('is-idle');
    }, IDLE_MS);
  }

  function setupAria() {
    for (var i = 0; i < count; i++) {
      var s = slides[i];
      var title = getSlideTitle(s);
      var num = i + 1;
      s.setAttribute('role', 'group');
      s.setAttribute('aria-roledescription', 'slide');
      s.setAttribute('aria-label', title ? (num + ' of ' + count + ': ' + title) : (num + ' of ' + count));
      s.inert = true;
    }
  }

  function layoutStage() {
    if (!deck || isOverview) return;
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var scale = Math.min(vw / CANVAS_W, vh / CANVAS_H);
    var tx = (vw - CANVAS_W * scale) / 2;
    var ty = (vh - CANVAS_H * scale) / 2;
    deck.style.transform = 'translate3d(' + tx + 'px, ' + ty + 'px, 0) scale(' + scale + ')';
  }

  function updateChrome(index) {
    if (!chrome || count === 0) return;
    var slide = slides[index];
    var act = getSlideAct(slide);
    var title = getSlideTitle(slide);
    var theme = getSlideTheme(slide);

    document.body.setAttribute('data-theme', theme);
    chrome.setAttribute('data-theme', theme);

    actEl.textContent = act;
    titleEl.textContent = title;
    sepEl.hidden = !(act && title);
    counterEl.textContent = padNumber(index + 1) + ' / ' + padNumber(count);

    prevBtn.disabled = index <= 0;
    nextBtn.disabled = index >= count - 1;

    var ratio = count > 0 ? (index + 1) / count : 1;
    progressBar.style.transform = 'scaleX(' + ratio + ')';

    if (liveRegion) {
      liveRegion.textContent = title ? (title + ' (' + (index + 1) + ' of ' + count + ')') : ('Slide ' + (index + 1) + ' of ' + count);
    }
  }

  function clearLeaveState(slide) {
    var timer = leaveTimers.get(slide);
    if (timer) {
      clearTimeout(timer);
      leaveTimers.delete(slide);
    }
    var handler = leaveHandlers.get(slide);
    if (handler) {
      slide.removeEventListener('transitionend', handler);
      leaveHandlers.delete(slide);
    }
    slide.classList.remove('is-leaving', 'is-leave-next', 'is-leave-prev');
  }

  function clearAllEnterLeave(exceptSlide) {
    for (var i = 0; i < count; i++) {
      var s = slides[i];
      if (s === exceptSlide) continue;
      clearLeaveState(s);
      s.classList.remove('is-current', 'is-active', 'is-enter-next', 'is-enter-prev', 'is-enter-initial');
      s.inert = true;
    }
  }

  function dispatchSlideEvent(slide, name, index) {
    slide.dispatchEvent(new CustomEvent(name, {
      bubbles: true,
      detail: {
        index: index,
        reduced: isReducedMotion()
      }
    }));
  }

  function activateSlide(targetIndex, isInitial) {
    if (count === 0) return;
    targetIndex = clampIndex(targetIndex);

    var prevIndex = currentIndex;
    if (!isInitial && targetIndex === prevIndex && initialized) {
      syncHash(targetIndex);
      return;
    }

    var dir = targetIndex >= prevIndex ? 1 : -1;
    var nextSlide = slides[targetIndex];
    var prevSlide = (!isInitial && initialized) ? slides[prevIndex] : null;

    transitionToken += 1;
    var myToken = transitionToken;
    if (enterRafId) {
      cancelAnimationFrame(enterRafId);
      enterRafId = 0;
    }

    // Clear any stale animations on other slides
    for (var i = 0; i < count; i++) {
      var s = slides[i];
      if (s !== nextSlide && s !== prevSlide) {
        clearLeaveState(s);
        s.classList.remove('is-current', 'is-active', 'is-enter-next', 'is-enter-prev', 'is-enter-initial');
        s.inert = true;
      }
    }

    currentIndex = targetIndex;
    initialized = true;

    // Outgoing slide
    if (prevSlide && prevSlide !== nextSlide) {
      clearLeaveState(prevSlide);
      prevSlide.inert = true;
      prevSlide.classList.remove('is-current', 'is-active', 'is-enter-next', 'is-enter-prev', 'is-enter-initial');
      prevSlide.classList.add('is-leaving', dir > 0 ? 'is-leave-next' : 'is-leave-prev');
      dispatchSlideEvent(prevSlide, 'slide:leave', prevIndex);

      var cleanupLeave = function () {
        clearLeaveState(prevSlide);
      };
      var onEnd = function (e) {
        if (e.target === prevSlide && (e.propertyName === 'opacity' || e.propertyName === 'transform')) {
          cleanupLeave();
        }
      };
      leaveHandlers.set(prevSlide, onEnd);
      prevSlide.addEventListener('transitionend', onEnd);
      leaveTimers.set(prevSlide, setTimeout(cleanupLeave, isReducedMotion() ? 30 : TRANSITION_MS + 60));
    }

    // Incoming slide
    clearLeaveState(nextSlide);
    nextSlide.classList.remove('is-active', 'is-enter-next', 'is-enter-prev', 'is-enter-initial');
    nextSlide.inert = false;
    nextSlide.classList.add('is-current');
    if (isInitial) {
      nextSlide.classList.add('is-enter-initial');
    } else {
      nextSlide.classList.add(dir > 0 ? 'is-enter-next' : 'is-enter-prev');
    }

    // Commit starting transform/opacity before activating
    void nextSlide.offsetWidth;

    updateChrome(targetIndex);
    syncHash(targetIndex);
    dispatchSlideEvent(nextSlide, 'slide:enter', targetIndex);

    enterRafId = requestAnimationFrame(function () {
      enterRafId = 0;
      if (myToken !== transitionToken || isOverview) return;
      nextSlide.classList.remove('is-enter-next', 'is-enter-prev', 'is-enter-initial');
      nextSlide.classList.add('is-active');
    });
  }

  function go(i) {
    if (count === 0) return;
    var num = Number(i);
    if (!isFinite(num)) return;
    var target = clampIndex(Math.trunc(num));
    if (isOverview) {
      closeOverview(false);
    }
    activateSlide(target, false);
  }

  function next() {
    if (currentIndex < count - 1) {
      go(currentIndex + 1);
    }
  }

  function prev() {
    if (currentIndex > 0) {
      go(currentIndex - 1);
    }
  }

  /* Overview Mode (live scaled real sections, zero cloning) */
  function computeOverviewCols(width) {
    if (width >= 1024) return 5;
    if (width >= 720) return 3;
    return 2;
  }

  function layoutOverview() {
    if (!isOverview || !deck || !overviewLayer) return;

    var doLayout = function () {
      var containerW = deck.clientWidth || window.innerWidth;
      var padX = containerW >= 1024 ? 48 : 24;
      var padTop = 36;
      var padBottom = 84;
      var gapX = containerW >= 1024 ? 24 : 16;
      var gapY = 28;
      var labelH = 30;

      overviewCols = computeOverviewCols(containerW);
      var gridW = Math.max(240, containerW - padX * 2);
      var thumbW = (gridW - gapX * (overviewCols - 1)) / overviewCols;
      var thumbH = thumbW * (CANVAS_H / CANVAS_W);
      var thumbScale = thumbW / CANVAS_W;
      var cellH = thumbH + labelH;

      var rows = Math.ceil(count / overviewCols);
      var totalH = padTop + rows * cellH + Math.max(0, rows - 1) * gapY + padBottom;
      overviewLayer.style.height = Math.ceil(totalH) + 'px';

      for (var i = 0; i < count; i++) {
        var col = i % overviewCols;
        var row = Math.floor(i / overviewCols);
        var x = padX + col * (thumbW + gapX);
        var y = padTop + row * (cellH + gapY);

        var slide = slides[i];
        slide.style.transform = 'translate3d(' + x + 'px, ' + y + 'px, 0) scale(' + thumbScale + ')';

        var item = overviewItems[i];
        if (item) {
          item.style.transform = 'translate3d(' + x + 'px, ' + y + 'px, 0)';
          item.style.width = thumbW + 'px';
          item.style.height = cellH + 'px';
          var frame = item.firstElementChild;
          if (frame) {
            frame.style.height = thumbH + 'px';
          }
        }
      }
      return containerW;
    };

    var w1 = doLayout();
    // If vertical scrollbar appeared and narrowed clientWidth, re-measure once for exact fit
    if ((deck.clientWidth || window.innerWidth) !== w1) {
      doLayout();
    }
  }

  function updateOverviewSelection(newIndex, shouldFocus) {
    overviewIndex = clampIndex(newIndex);
    for (var i = 0; i < overviewItems.length; i++) {
      var item = overviewItems[i];
      var selected = i === overviewIndex;
      item.classList.toggle('is-selected', selected);
      item.tabIndex = selected ? 0 : -1;
    }
    var targetItem = overviewItems[overviewIndex];
    if (targetItem) {
      if (shouldFocus) {
        targetItem.focus({ preventScroll: true });
      }
      if (typeof targetItem.scrollIntoView === 'function') {
        targetItem.scrollIntoView({ block: 'nearest' });
      }
    }
  }

  function openOverview() {
    if (isOverview || !deck || count === 0) return;

    // Settle any in-progress transition cleanly
    transitionToken += 1;
    if (enterRafId) {
      cancelAnimationFrame(enterRafId);
      enterRafId = 0;
    }
    clearAllEnterLeave(slides[currentIndex]);
    clearLeaveState(slides[currentIndex]);
    slides[currentIndex].classList.remove('is-enter-next', 'is-enter-prev', 'is-enter-initial');
    slides[currentIndex].classList.add('is-current', 'is-active');

    isOverview = true;
    overviewIndex = currentIndex;

    // Make all slides inert so thumbnail contents cannot react to clicks or keyboard
    for (var i = 0; i < count; i++) {
      slides[i].inert = true;
    }

    // Build overview overlay buttons (no slide cloning)
    overviewLayer = document.createElement('div');
    overviewLayer.className = 'deck-overview-layer';
    overviewLayer.setAttribute('role', 'region');
    overviewLayer.setAttribute('aria-label', 'Slide overview');
    overviewItems = [];

    for (var j = 0; j < count; j++) {
      (function (idx) {
        var slide = slides[idx];
        var title = getSlideTitle(slide);
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'deck-overview-item';
        if (idx === currentIndex) {
          btn.classList.add('is-current');
          btn.setAttribute('aria-current', 'true');
        }
        btn.setAttribute('aria-label', title ? ('Go to slide ' + (idx + 1) + ' of ' + count + ': ' + title) : ('Go to slide ' + (idx + 1) + ' of ' + count));

        var frame = document.createElement('span');
        frame.className = 'deck-overview-frame';
        frame.setAttribute('aria-hidden', 'true');

        var caption = document.createElement('span');
        caption.className = 'deck-overview-caption';

        var numSpan = document.createElement('span');
        numSpan.className = 'deck-overview-num';
        numSpan.textContent = padNumber(idx + 1);

        var titleSpan = document.createElement('span');
        titleSpan.className = 'deck-overview-title';
        titleSpan.textContent = title || ('Slide ' + (idx + 1));

        caption.appendChild(numSpan);
        caption.appendChild(titleSpan);
        btn.appendChild(frame);
        btn.appendChild(caption);

        btn.addEventListener('click', function () {
          selectFromOverview(idx);
        });

        overviewLayer.appendChild(btn);
        overviewItems.push(btn);
      })(j);
    }

    deck.style.transform = '';
    deck.classList.add('is-overview');
    deck.appendChild(overviewLayer);
    deck.scrollTop = 0;

    if (chrome) {
      chrome.classList.remove('is-idle');
      chrome.classList.add('is-overview-open');
      clearTimeout(idleTimer);
      idleTimer = 0;
    }
    if (overviewBtn) {
      overviewBtn.setAttribute('aria-pressed', 'true');
    }

    layoutOverview();
    updateOverviewSelection(currentIndex, true);
  }

  function closeOverview(restoreCurrentOnly) {
    if (!isOverview || !deck) return;

    isOverview = false;

    if (overviewLayer && overviewLayer.parentNode === deck) {
      deck.removeChild(overviewLayer);
    }
    overviewLayer = null;
    overviewItems = [];

    deck.scrollTop = 0;
    deck.classList.remove('is-overview');

    for (var i = 0; i < count; i++) {
      slides[i].style.transform = '';
      clearLeaveState(slides[i]);
      slides[i].classList.remove('is-enter-next', 'is-enter-prev', 'is-enter-initial');
      if (i === currentIndex) {
        slides[i].classList.add('is-current', 'is-active');
        slides[i].inert = false;
      } else {
        slides[i].classList.remove('is-current', 'is-active');
        slides[i].inert = true;
      }
    }

    layoutStage();

    if (chrome) {
      chrome.classList.remove('is-overview-open');
      scheduleIdleChrome();
    }
    if (overviewBtn) {
      overviewBtn.setAttribute('aria-pressed', 'false');
    }

    if (restoreCurrentOnly && document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  }

  function selectFromOverview(idx) {
    var target = clampIndex(idx);
    var changed = target !== currentIndex;
    closeOverview(true);
    if (changed) {
      activateSlide(target, false);
    }
  }

  function toggleOverview() {
    if (isOverview) {
      closeOverview(true);
    } else {
      openOverview();
    }
  }

  /* Fullscreen */
  function isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function updateFullscreenButton() {
    if (!fullscreenBtn) return;
    var fs = isFullscreen();
    fullscreenBtn.setAttribute('aria-pressed', fs ? 'true' : 'false');
    fullscreenBtn.setAttribute('aria-label', fs ? 'Exit fullscreen' : 'Enter fullscreen');
    fullscreenBtn.title = fs ? 'Exit fullscreen (F)' : 'Fullscreen (F)';
    fullscreenBtn.textContent = '';
    fullscreenBtn.appendChild(fs ? svgFullscreenExit() : svgFullscreenEnter());
  }

  function toggleFullscreen() {
    var el = document.documentElement;
    try {
      if (isFullscreen()) {
        if (document.exitFullscreen) {
          var pExit = document.exitFullscreen();
          if (pExit && typeof pExit.catch === 'function') pExit.catch(function () {});
        } else if (document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        }
      } else {
        if (el.requestFullscreen) {
          var pReq = el.requestFullscreen();
          if (pReq && typeof pReq.catch === 'function') pReq.catch(function () {});
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        }
      }
    } catch (err) {
      // Ignore fullscreen denial
    }
  }

  /* Keyboard Handling */
  function isRangeInput(el) {
    return !!(el && el.tagName === 'INPUT' && el.type === 'range');
  }

  function isTextEditable(el) {
    if (!el || el === document.body) return false;
    if (el.isContentEditable) return true;
    var tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      var t = (el.type || 'text').toLowerCase();
      return t !== 'range' && t !== 'button' && t !== 'submit' && t !== 'reset' && t !== 'checkbox' && t !== 'radio';
    }
    return false;
  }

  function isSpaceInteractive(el) {
    if (!el || el === document.body) return false;
    var tag = el.tagName;
    if (tag === 'BUTTON' || tag === 'A') return true;
    if (tag === 'INPUT') {
      var t = (el.type || '').toLowerCase();
      if (t === 'button' || t === 'submit' || t === 'reset' || t === 'checkbox' || t === 'radio') return true;
    }
    var role = el.getAttribute && el.getAttribute('role');
    if (role === 'radio' || role === 'tab' || role === 'button') return true;
    return false;
  }

  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    var key = e.key;
    var code = e.code;
    var active = document.activeElement;

    // Overview keyboard navigation
    if (isOverview) {
      if (key === 'Escape') {
        e.preventDefault();
        closeOverview(true);
        return;
      }
      if (key === 'o' || key === 'O') {
        e.preventDefault();
        closeOverview(true);
        return;
      }
      if (key === 'f' || key === 'F') {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (key === 'ArrowRight') {
        e.preventDefault();
        updateOverviewSelection(overviewIndex + 1, true);
        return;
      }
      if (key === 'ArrowLeft') {
        e.preventDefault();
        updateOverviewSelection(overviewIndex - 1, true);
        return;
      }
      if (key === 'ArrowDown') {
        e.preventDefault();
        updateOverviewSelection(Math.min(count - 1, overviewIndex + overviewCols), true);
        return;
      }
      if (key === 'ArrowUp') {
        e.preventDefault();
        updateOverviewSelection(Math.max(0, overviewIndex - overviewCols), true);
        return;
      }
      if (key === 'Home') {
        e.preventDefault();
        updateOverviewSelection(0, true);
        return;
      }
      if (key === 'End') {
        e.preventDefault();
        updateOverviewSelection(count - 1, true);
        return;
      }
      if (key === 'Enter') {
        // Let chrome buttons work if focused in chrome
        if (chrome && chrome.contains(active)) return;
        e.preventDefault();
        selectFromOverview(overviewIndex);
        return;
      }
      return;
    }

    // Text inputs own all typing keys
    if (isTextEditable(active)) return;

    // Range input owns arrows, Home, End, PageUp, PageDown
    if (isRangeInput(active)) {
      if (
        key === 'ArrowRight' ||
        key === 'ArrowLeft' ||
        key === 'ArrowUp' ||
        key === 'ArrowDown' ||
        key === 'Home' ||
        key === 'End' ||
        key === 'PageUp' ||
        key === 'PageDown'
      ) {
        return;
      }
    }

    // Button, link, [role=radio], [role=tab] own Space
    if ((key === ' ' || code === 'Space') && isSpaceInteractive(active)) {
      return;
    }

    if (key === 'ArrowRight' || key === 'ArrowDown' || key === 'PageDown') {
      e.preventDefault();
      next();
    } else if (key === 'ArrowLeft' || key === 'ArrowUp' || key === 'PageUp') {
      e.preventDefault();
      prev();
    } else if (key === ' ' || code === 'Space') {
      e.preventDefault();
      if (e.shiftKey) {
        prev();
      } else {
        next();
      }
    } else if (key === 'Home') {
      e.preventDefault();
      go(0);
    } else if (key === 'End') {
      e.preventDefault();
      go(count - 1);
    } else if (key === 'f' || key === 'F') {
      e.preventDefault();
      toggleFullscreen();
    } else if (key === 'o' || key === 'O') {
      e.preventDefault();
      openOverview();
    }
  }

  /* Pointer blur rules for buttons & range inputs */
  function bindPointerBlurRules() {
    var pressedRange = null;

    document.addEventListener('pointerdown', function (e) {
      var target = e.target;
      if (isRangeInput(target)) {
        pressedRange = target;
      } else {
        pressedRange = null;
      }
    }, true);

    function blurPressedRange() {
      var target = pressedRange;
      pressedRange = null;
      if (!target) {
        if (isRangeInput(document.activeElement)) {
          target = document.activeElement;
        }
      }
      if (target && typeof target.blur === 'function') {
        target.blur();
        setTimeout(function () {
          if (document.activeElement === target) {
            target.blur();
          }
        }, 0);
      }
    }

    window.addEventListener('pointerup', function (e) {
      if (pressedRange || isRangeInput(e.target)) {
        blurPressedRange();
      }
    }, true);

    window.addEventListener('pointercancel', function () {
      if (pressedRange) {
        blurPressedRange();
      }
    }, true);

    document.addEventListener('click', function (e) {
      if (e.detail > 0 && e.target && e.target.closest) {
        var btn = e.target.closest('button');
        if (btn && typeof btn.blur === 'function') {
          btn.blur();
        }
      }
    });

    // Capture fallback in case a button's click handler calls stopPropagation()
    document.addEventListener('click', function (e) {
      if (e.detail > 0 && e.target && e.target.closest) {
        var btn = e.target.closest('button');
        if (btn && typeof btn.blur === 'function') {
          Promise.resolve().then(function () {
            if (document.activeElement === btn) {
              btn.blur();
            }
          });
        }
      }
    }, true);
  }

  /* Touch Swipe (40px threshold, excluding input, button, [data-no-swipe]) */
  function bindTouchSwipe() {
    var tracking = false;
    var startX = 0;
    var startY = 0;

    document.addEventListener('touchstart', function (e) {
      if (isOverview || !e.touches || e.touches.length !== 1) {
        tracking = false;
        return;
      }
      var target = e.target;
      if (target && target.closest && target.closest('input, button, [data-no-swipe]')) {
        tracking = false;
        return;
      }
      tracking = true;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }, { passive: true });

    document.addEventListener('touchend', function (e) {
      if (!tracking || isOverview) {
        tracking = false;
        return;
      }
      tracking = false;
      if (!e.changedTouches || !e.changedTouches.length) return;
      var dx = e.changedTouches[0].clientX - startX;
      var dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) >= SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) {
          next();
        } else {
          prev();
        }
      }
    }, { passive: true });

    document.addEventListener('touchcancel', function () {
      tracking = false;
    }, { passive: true });
  }

  /* Viewport, Fullscreen, Hash & Pointer Activity Listeners */
  function onResize() {
    if (isOverview) {
      layoutOverview();
    } else {
      layoutStage();
    }
  }

  function onFullscreenChange() {
    updateFullscreenButton();
    onResize();
  }

  function onHashChange() {
    if (count === 0) return;
    var nextIdx = parseHash(window.location.hash);
    syncHash(nextIdx);
    if (isOverview) {
      closeOverview(true);
    }
    if (nextIdx !== currentIndex) {
      activateSlide(nextIdx, false);
    }
  }

  function onPointerMove(e) {
    if (e.clientX === lastPointerX && e.clientY === lastPointerY) return;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    wakeChrome();
  }

  /* Public API */
  window.Deck = {
    go: go,
    next: next,
    prev: prev,
    get index() {
      return currentIndex;
    },
    get count() {
      return count;
    }
  };

  function init() {
    if (!deck) return;
    // Re-query in case slides were parsed after script evaluation
    if (count === 0) {
      slides = Array.prototype.slice.call(deck.querySelectorAll(':scope > .slide'));
      count = slides.length;
    }

    ensureLightThemeScope();
    setupAria();
    buildChrome();
    layoutStage();

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', onResize);
    }
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    window.addEventListener('hashchange', onHashChange);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    bindPointerBlurRules();
    bindTouchSwipe();

    if (count > 0) {
      var initialIndex = parseHash(window.location.hash);
      activateSlide(initialIndex, true);
    }

    scheduleIdleChrome();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
