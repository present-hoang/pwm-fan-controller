/* Slide content that is computed: diagrams, charts and the five interactions.
   Simulation numbers come from sim-data.js. Anything calculated here is labelled as such on the slide. */
(function () {
  const SIM = window.SIM, S = window.Sch;
  const $ = (q, r = document) => r.querySelector(q);
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const f = (v, d = 2) => (+v).toFixed(d);
  const lin = (a, b, c, d) => (v) => +(c + (v - a) / (b - a) * (d - c)).toFixed(2);
  const poly = (xs, ys, sx, sy) => 'M' + xs.map((x, i) => `${sx(x)},${sy(ys[i])}`).join('L');
  const T = S.text;
  const ln = (x1, y1, x2, y2, c = 'grid') => `<line class="${c}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  const rect = (x, y, w, h, c, extra = '') => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}" ${extra}/>`;
  const report = (pot) => SIM.summary.find((r) => r.pot === pot);

  // Pressed-button group. Pressing the active button again clears it when `clear` is set.
  function group(root, items, onPick, { clear = false, start = null } = {}) {
    if (items) root.innerHTML = items.map(([k, label]) => `<button type="button" data-k="${k}">${label}</button>`).join('');
    const buttons = [...root.querySelectorAll('button')];
    const pick = (k) => { buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === k)); onPick(k); };
    buttons.forEach((b) => b.addEventListener('click', () => pick(clear && b.getAttribute('aria-pressed') === 'true' ? null : b.dataset.k)));
    pick(start);
    return pick;
  }
  // Runs step(seconds) only while the slide is on screen.
  function loop(slide, step) {
    let id = 0, t0 = 0;
    const tick = (t) => { t0 = t0 || t; step((t - t0) / 1000); id = requestAnimationFrame(tick); };
    slide.addEventListener('slide:enter', () => { if (!REDUCED) { cancelAnimationFrame(id); t0 = 0; id = requestAnimationFrame(tick); } });
    slide.addEventListener('slide:leave', () => cancelAnimationFrame(id));
  }

  /* Numbers count up when a slide opens. Only standalone numbers move, so part names
     such as NE555P or M3 stay still, and each text ends exactly as it was written. */
  const NUM = /(?<![\w.])\d+(?:\.\d+)?(?![\w.]*[A-Za-z])/g;
  const running = new Set();
  function count(root, targets) {
    if (REDUCED) return;
    root.querySelectorAll(targets).forEach((el) => {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), parts = [];
      while (walk.nextNode()) if (walk.currentNode.data.match(NUM)) parts.push([walk.currentNode, walk.currentNode.data]);
      if (!parts.length) return;
      if (el instanceof HTMLElement) el.style.minWidth = el.offsetWidth + 'px';
      const job = { id: 0, end() { cancelAnimationFrame(job.id); parts.forEach(([n, s]) => { n.data = s; }); el.style.minWidth = ''; running.delete(job); } };
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min(1, Math.max(0, now - t0) / 1100), e = 1 - (1 - p) ** 4;
        if (p === 1) return job.end();
        parts.forEach(([n, s]) => { n.data = s.replace(NUM, (v) => (v * e).toFixed((v.split('.')[1] || '').length)); });
        job.id = requestAnimationFrame(step);
      };
      running.add(job); step(t0);
    });
  }
  const COUNTED = {
    s2: 'td:nth-child(4)', s3: '.why b, svg .avg', s4: '.big dd, .specs dd, .dim .name', s7: '.because b, .overlay .ref', s8: '.read dd', s9: '.cond dd', s10: '.vals dd',
    s11: 'svg .big-n, svg .ref', s12: '.rules dd, .pcb .ref', s14: 'td:nth-child(2), td:nth-child(3)', s15: '.gate .name', s16: '.sum dd',
  };
  for (const [id, targets] of Object.entries(COUNTED)) {
    const slide = document.getElementById(id);
    slide.addEventListener('slide:enter', () => count(slide, targets));
    slide.addEventListener('slide:leave', () => [...running].forEach((j) => j.end()));
  }

  /* 1, 16 and 17: the simulated PWM output as a signature line */
  for (const id of ['s1', 's16', 's17']) {
    const d = SIM.raw['75'];
    $(`#${id} .trace`).innerHTML = `<path class="ln s-blue draw" pathLength="1" d="${poly(d.t, d.pwm, lin(25, 50, 0, 1920), lin(0, 10.5, 170, 30))}"/>`;
  }

  /* 3: RC illustration of the fan's internal capacitor */
  {
    const tau = 39 * 47e-6, V = 12;
    const plot = (y0, freq, periods, unit, k, title) => {
      const P = 1 / freq, end = P * periods, sx = lin(0, end, 70, 1000), sy = lin(0, 12, y0 + 250, y0 + 70);
      const t = [], v = []; let area = 0, last = V;
      for (let i = 0; i <= 1200; i++) {
        const x = end * i / 1200, ph = x % P;
        t.push(x); v.push(ph < P / 2 ? V : V * Math.exp(-(ph - P / 2) / tau));
      }
      last = V * Math.exp(-(P / 2) / tau);
      area = V * (0.5 + tau / P * (1 - Math.exp(-(P / 2) / tau)));
      let on = '';
      for (let p = 0; p < periods; p++) on += rect(sx(p * P), sy(12), sx(Math.min(end, (p + .5) * P)) - sx(p * P), sy(0) - sy(12), 'hi', 'fill="var(--faint)"');
      return T(0, y0 + 18, title, 'lead') + T(1000, y0 + 18, `average ${f(area, 1)} V`, 'ref avg', 'end') + on +
        ln(70, sy(0), 1000, sy(0), 'axis') + ln(70, sy(12), 1000, sy(12)) + T(56, sy(12) + 7, '12 V', '', 'end') + T(56, sy(0) + 7, '0 V', '', 'end') +
        `<path class="ln ${last > 6 ? 's-amber' : 's-blue'}" d="${poly(t, v, sx, sy)}"/>` +
        [0, 1, 2].map((p) => T(sx(p * P), sy(0) + 32, `${f(p * P * k, unit === 'µs' ? 0 : 1)}`, '', 'middle')).join('') + T(1000, sy(0) + 32, unit, '', 'end');
    };
    $('#s3 .caps svg').innerHTML = plot(0, 25000, 2.5, 'µs', 1e6, 'At 25 kHz the fan voltage never falls') + plot(370, 107.26, 2.5, 'ms', 1e3, 'At 107 Hz it falls every cycle');
  }

  /* 4: board outline at 7 px per mm. Hole positions follow the KiCad render. */
  {
    const x = 1, y = 96, w = 700, h = 315, hole = [[32.5, 32], [667.5, 32], [32.5, 283], [667.5, 283]];
    $('#s4 .dim').innerHTML = rect(x + 22, y + 22, w, h, 'ghost') + rect(x, y, w, h, 'box') +
      hole.map(([a, b]) => `<circle class="sym" cx="${x + a}" cy="${y + b}" r="11.2"/>${ln(x + a - 20, y + b, x + a + 20, y + b, 'axis')}${ln(x + a, y + b - 20, x + a, y + b + 20, 'axis')}`).join('') +
      ln(x, y - 8, x, 28, 'axis') + ln(x + w, y - 8, x + w, 28, 'axis') + ln(x, 40, x + w, 40, 'axis') +
      `<path class="solid" d="M${x},40l16,-6v12ZM${x + w},40l-16,-6v12Z"/>` + rect(x + 270, 20, 160, 40, '', 'fill="var(--bg)"') + T(x + w / 2, 50, '100 mm', 'name', 'middle') +
      ln(x + w + 30, y, 806, y, 'axis') + ln(x + w + 30, y + h, 806, y + h, 'axis') + ln(794, y, 794, y + h, 'axis') +
      `<path class="solid" d="M794,${y}l-6,16h12ZM794,${y + h}l-6,-16h12Z"/>` + rect(745, y + 130, 98, 54, '', 'fill="var(--bg)"') + T(794, y + 167, '45 mm', 'name', 'middle') +
      T(x + 72, y + 41, '4 × M3', 'ref') + T(x + w / 2, y + 150, '2 copper layers', 'name', 'middle') + T(x + w / 2, y + 184, '6 oscilloscope test points', '', 'middle');
  }

  /* 5: architecture explorer */
  {
    const box = (x, y, w, h, a, b) => rect(x, y, w, h, 'box') + T(x + w / 2, y + h / 2 - 4, a, 'lead', 'middle') + T(x + w / 2, y + h / 2 + 32, b, 'val', 'middle');
    const svg = $('#s5 .arch');
    svg.innerHTML = `
      <g data-b="prot"><path class="pw" d="M220,120H330M630,120H760"/>${box(0, 55, 220, 130, '12 V input', 'J1 or J2')}${box(330, 55, 300, 130, 'Input protection', 'D1 D2, F1, C1')}</g>
      <g data-b="mos"><path class="pw" d="M760,120H1240M1360,185V360M1360,490V520"/>
        <path class="ct" d="M900,425H990M1160,425H1240"/>${box(990, 360, 170, 130, 'Gate drive', 'R2, R3')}${box(1240, 360, 240, 130, 'MOSFET', 'Q1 AO3400A')}${S.gnd(1360, 534)}</g>
      <g data-b="mos fly">${box(1240, 55, 240, 130, 'DC fan', 'J3, two-wire')}</g>
      <g data-b="pwm"><path class="ct" d="M760,120V218M760,262V360M520,425H620"/><path class="ct" d="M760,262L782,222"/><circle class="node f-blue" cx="760" cy="120" r="8"/>
        ${T(796, 236, 'SW1', 'ref')}${T(796, 264, 'control rail only', 'val')}
        <circle class="box" cx="460" cy="425" r="60"/><path class="sym" d="M460,425L496,389"/>${T(460, 524, 'RV1 speed dial', 'val', 'middle')}${box(620, 360, 280, 130, 'PWM generator', 'NE555P, 107 Hz')}</g>
      <g data-b="fly"><path class="pw" style="stroke-width:4" d="M1360,250H1590V160M1590,80V10H1170V120"/>${S.diode(1590, 120, 270, true)}${T(1614, 116, 'D3', 'ref')}${T(1614, 142, 'SS34', 'val')}<circle class="node f-amber" cx="1360" cy="250" r="8"/><circle class="node f-amber" cx="1170" cy="120" r="8"/></g>
      ${T(890, 98, '+12 V rail', 'ref t-amber')}`;
    const say = {
      null: 'Select a block to see its job. Thick amber lines carry fan current. Thin blue lines carry control signals.',
      prot: 'Two SS34 diodes block reverse polarity and stop one input from feeding the other. The 1 A to 1.5 A fuse opens on a sustained short.',
      pwm: 'The NE555P holds the carrier near 107 Hz while the dial changes only the duty cycle. SW1 switches this 13 to 17.5 mA rail, never the fan current.',
      mos: 'The AO3400A switches the ground side of the fan through 26.5 mΩ or less. R2 limits gate current, and R3 keeps the fan off by default.',
      fly: 'When the MOSFET opens, D3 lets the inductive fan current circulate and decay. The drain rises only 0.30 V above the supply rail.',
    };
    const pick = group($('#s5 .tabs'), [['prot', 'Input protection'], ['pwm', 'PWM generator'], ['mos', 'MOSFET stage'], ['fly', 'Flyback path']], (k) => {
      svg.classList.toggle('pick', !!k);
      svg.querySelectorAll('[data-b]').forEach((g) => g.classList.toggle('on', g.dataset.b.split(' ').includes(k)));
      $('#s5 .say').textContent = say[k];
    }, { clear: true });
    svg.addEventListener('click', (e) => { const g = e.target.closest('[data-b]'); pick(g && !g.classList.contains('on') ? g.dataset.b.split(' ')[0] : null); });
  }

  /* 6: PWM duty-cycle explorer, ideal equations from the report */
  {
    const slide = $('#s6'), osc = $('.osc', slide), ramp = $('.ramp', slide), input = $('#duty');
    const V = 12, C = 1e-6, SPAN = 20, sx = lin(0, SPAN, 70, 810), sy = lin(0, 12, 290, 20), sp = lin(0, 1, 470, 370);
    osc.innerHTML = S.timer(.5) + ['ch', 'dis'].map((k) => `<path class="track ${k === 'ch' ? 's-blue' : 's-amber'} ${k}"/><path class="flow ${k === 'ch' ? 's-blue' : 's-amber'} ${k}"/>`).join('');
    let th, tl, Rc, Rd;
    const vAt = (ms) => { const p = ms % (th + tl); return p < th ? V - V * 2 / 3 * Math.exp(-p / 1e3 / (Rc * C)) : V * 2 / 3 * Math.exp(-(p - th) / 1e3 / (Rd * C)); };
    const show = (ms) => {
      const high = ms % (th + tl) < th;
      slide.querySelectorAll('.ch').forEach((e) => e.classList.toggle('lit', high));
      slide.querySelectorAll('.dis').forEach((e) => e.classList.toggle('lit', !high));
      const c = $('.cur', ramp); c.setAttribute('transform', `translate(${sx(ms)} 0)`); $('circle', c).setAttribute('cy', sy(vAt(ms)));
      const b = $('.phase b', slide); b.textContent = high ? 'HIGH' : 'LOW'; b.className = high ? 'blue' : 'amber';
      $('.phase span', slide).textContent = high ? 'C2 charges through R1, D4 and the upper part of RV1' : 'C2 discharges through RV1, R6 and D5 into pin 7';
    };
    let now = 1.5;
    const draw = () => {
      const p = input.value / 100;
      Rc = 1000 + 1e4 * p; Rd = 1000 + 1e4 * (1 - p); th = Math.LN2 * Rc * C * 1e3; tl = Math.LN2 * Rd * C * 1e3;
      const P = th + tl, t = [], v = []; for (let i = 0; i <= 800; i++) { t.push(SPAN * i / 800); v.push(vAt(SPAN * i / 800)); }
      let sq = `M${sx(0)},${sp(1)}`, hi = '';
      for (let k = 0; k * P < SPAN; k++) {
        const a = k * P, b = Math.min(SPAN, a + th), c = Math.min(SPAN, a + P);
        hi += rect(sx(a), 20, f(sx(b) - sx(a)), 450, '', 'fill="var(--faint)"');
        sq += `H${sx(b)}` + (b < SPAN ? `V${sp(0)}H${sx(c)}` + (c < SPAN ? `V${sp(1)}` : '') : '');
      }
      ramp.innerHTML = hi + [4, 8].map((y) => ln(70, sy(y), 810, sy(y), 'group')).join('') + ln(70, sy(0), 810, sy(0), 'axis') + ln(70, sp(0), 810, sp(0), 'axis') +
        T(58, sy(4) + 7, 'V/3', '', 'end') + T(58, sy(8) + 7, '2V/3', '', 'end') + T(58, sy(0) + 7, '0', '', 'end') + T(78, 12, 'V(C_TIMING)', 'ref') + T(78, 344, 'PWM_OUT', 'ref') +
        [0, 5, 10, 15, 20].map((m) => T(sx(m), 504, m === 20 ? '20 ms' : m, '', m === 20 ? 'end' : 'middle')).join('') +
        `<path class="ln s-blue" d="${poly(t, v, sx, sy)}"/><path class="ln s-blue" d="${sq}"/><g class="cur">${ln(0, 20, 0, 470, 'axis')}<circle class="pt f-blue" r="11"/></g>`;
      $('.wiper', osc).setAttribute('d', S.wiper(p)); $('.wiper-tip', osc).setAttribute('transform', `translate(0 ${258 + 124 * p})`);
      osc.querySelectorAll('.ch').forEach((e) => e.setAttribute('d', S.timerCharge(p))); osc.querySelectorAll('.dis').forEach((e) => e.setAttribute('d', S.timerDischarge(p)));
      const duty = 100 * th / P;
      $('.dial label', slide).textContent = `RV1 dial at ${input.value}%`; $('.d', slide).textContent = f(duty, 1) + '%';
      $('.hi', slide).textContent = `HIGH ${f(th)} ms`; $('.lo', slide).textContent = `LOW ${f(tl)} ms`;
      input.setAttribute('aria-valuetext', `Dial ${input.value} percent, duty cycle ${f(duty, 1)} percent`);
      show(now);
    };
    input.addEventListener('input', draw); draw();
    loop(slide, (s) => { now = (s * 2) % (2 * (th + tl)); show(now); });
  }

  /* 7: ideal period against the simulated one, then where 107 Hz sits */
  {
    const d = SIM.raw['50'], VCC = 11.69, sx = lin(0, 14, 70, 1060), sy = lin(3, 9, 440, 60);
    let i0 = 1; while (!(d.pwm[i0 - 1] < 5 && d.pwm[i0] >= 5)) i0++;
    const t0 = d.t[i0], t = [], v = [];
    for (let i = i0; i < d.t.length && d.t[i] - t0 <= 14; i++) { t.push(d.t[i] - t0); v.push(d.vc[i]); }
    const it = [], iv = [], RC = 6; // 6 kΩ · 1 µF at the 50% position, in ms
    for (let i = 0; i <= 700; i++) { const x = 14 * i / 700, p = x % (2 * RC * Math.LN2), h = RC * Math.LN2; it.push(x); iv.push(p < h ? VCC - VCC * 2 / 3 * Math.exp(-p / RC) : VCC * 2 / 3 * Math.exp(-(p - h) / RC)); }
    const a = sx(2 * RC * Math.LN2), b = sx(1000 / report(50).freq);
    $('#s7 .overlay').innerHTML = [4, 6, 8].map((y) => ln(70, sy(y), 1060, sy(y)) + T(56, sy(y) + 7, `${y} V`, '', 'end')).join('') +
      [0, 2, 4, 6, 8, 10, 12].map((x) => T(sx(x), 476, x, '', 'middle')).join('') + T(1060, 476, 'ms', '', 'end') +
      rect(a, 60, f(b - a), 380, '', 'fill="var(--amber)" opacity=".2"') + ln(a, 44, a, 440, 'axis') + ln(b, 44, b, 440, 'axis') +
      `<path class="ln s-grey" stroke-dasharray="4 11" d="${poly(it, iv, sx, sy)}"/><path class="ln s-blue" d="${poly(t, v, sx, sy)}"/>` +
      T(a - 14, 36, 'ideal 8.32 ms', 'ref', 'end') + T(b + 14, 36, `simulated ${f(1000 / report(50).freq)} ms`, 'ref t-blue') + T(70, 512, 'V(C_TIMING), dial at 50%', '');
    const lx = (hz) => lin(1, 5, 0, 1680)(Math.log10(hz)), m = lx(107), k = lx(25000);
    $('#s7 .band').innerHTML = ln(0, 130, 1680, 130, 'axis') + [10, 100, 1000, 10000, 100000].map((h) => ln(lx(h), 122, lx(h), 138, 'axis') + T(lx(h), 170, h < 1000 ? `${h} Hz` : `${h / 1000} kHz`, '', h === 10 ? 'start' : h === 1e5 ? 'end' : 'middle')).join('') +
      `<circle class="f-blue" cx="${m}" cy="130" r="13"/><circle class="f-amber" cx="${k}" cy="130" r="13"/>` +
      T(m + 24, 100, '107 Hz', 'lead t-blue') + T(m + 24, 66, 'smooth motion, capacitor still discharges', '') + T(0, 66, 'slower: blades', '') + T(0, 96, 'move in jerks', '') + T(k, 100, '25 kHz', 'lead t-amber', 'middle') + T(k, 66, 'capacitor holds up', '', 'middle');
  }

  /* 8: MOSFET switching states */
  {
    const ox = 490, svg = $('#s8 .stage');
    svg.innerHTML = `${S.wire([0, 0], [70, 0])}${S.diode(110, 0, 0, true)}${S.wire([150, 0], [190, 0], [190, 100], [150, 100])}${S.wire([0, 100], [70, 100])}${S.diode(110, 100, 0, true)}
      <circle class="sym fillsym" cx="0" cy="0" r="8"/><circle class="sym fillsym" cx="0" cy="100" r="8"/>
      ${S.wire([190, 50], [800, 50])}${rect(228, 36, 64, 28, 'sym fillsym')}${S.wire([228, 50], [292, 50])}${S.dot(190, 50)}${S.dot(400, 50)}${S.wire([400, 50], [400, 90])}${S.cap(400, 130, 90)}${S.gnd(400, 184)}
      ${T(-10, -24, 'J1')}${T(-10, 76, 'J2')}${T(110, -26, 'D1', 'ref', 'middle')}${T(110, 142, 'D2', 'ref', 'middle')}${T(110, 168, 'SS34', 'val', 'middle')}${T(260, 20, 'F1', 'ref', 'middle')}${T(376, 112, '+', 'val', 'middle')}${T(428, 126, 'C1')}${T(428, 152, '100 µF', 'val')}
      ${T(560, 30, '+12 V rail', 'ref t-amber', 'middle')}${T(476, 397, 'PWM_OUT', 'ref t-blue', 'end')}
      <g transform="translate(${ox} 0)">${S.power()}</g>
      <path class="track s-amber on" d="M0,0H190V50H800"/><path class="flow s-amber on" d="M0,0H190V50H800"/>
      <g transform="translate(${ox} 0)"><path class="track s-amber on" d="${S.pathOn}"/><path class="flow s-amber on" d="${S.pathOn}"/><path class="track s-blue on" d="M0,390H250"/><path class="track s-amber off" d="${S.pathOff}"/><path class="flow s-amber off" d="${S.pathOff}"/></g>`;
    const states = {
      on: ['The gate is high. Fan current flows from the rail, through the fan and Q1, to ground.', [['MOS_GATE', '10.2 V'], ['MOS_DRAIN', '8.5 mV'], ['I(fan)', '298 mA']]],
      off: ['The gate is low. Stored fan current circulates through D3 and decays with a 51.3 µs time constant.', [['MOS_GATE', '0.1 V'], ['MOS_DRAIN peak', '+0.30 V over rail'], ['I(fan)', 'decays to 0']]],
    };
    $('#s8 .seg').querySelectorAll('button').forEach((b) => { b.dataset.k = b.dataset.q; });
    group($('#s8 .seg'), null, (k) => {
      svg.querySelectorAll('.on').forEach((e) => e.classList.toggle('lit', k === 'on'));
      svg.querySelectorAll('.off').forEach((e) => e.classList.toggle('lit', k === 'off'));
      $('#s8 .state').textContent = states[k][0];
      $('#s8 .read').innerHTML = states[k][1].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
      if ($('#s8').classList.contains('is-active')) { [...running].forEach((j) => j.end()); count($('#s8'), COUNTED.s8); }
    }, { start: 'on' });
  }

  /* 9: full simulated circuit */
  {
    const probe = (x, y, X, Y, s, a = 'start') => ln(x, y, X, Y, 's-blue" stroke-width="2') + `<circle class="f-blue" cx="${x}" cy="${y}" r="8"/>` + T(X + (a === 'end' ? -8 : a === 'middle' ? 0 : 8), Y + (a === 'middle' ? -8 : 7), s, 'val t-blue', a);
    $('#s9 .full').innerHTML = `${S.wire([30, 220], [30, 50], [70, 50])}${S.diode(110, 50, 0, true)}${S.wire([150, 50], [170, 50])}${S.resistor(210, 50)}${S.wire([250, 50], [330, 50])}
      <circle class="sym" cx="30" cy="252" r="32"/>${S.wire([30, 284], [30, 340])}${S.gnd(30, 354)}${T(30, 247, '+', 'ref', 'middle')}${T(30, 273, '−', 'ref', 'middle')}
      ${S.dot(290, 50)}${S.wire([290, 50], [290, 90])}${S.cap(290, 130, 90)}${S.gnd(290, 184)}
      <circle class="sym fillsym" cx="336" cy="50" r="6"/><circle class="sym fillsym" cx="386" cy="50" r="6"/><path class="sym" d="M341,47L382,28"/>${S.wire([392, 50], [730, 50])}
      ${T(74, 247, 'V1')}${T(74, 273, '12 V', 'val')}${T(110, 24, 'D1', 'ref', 'middle')}${T(110, 90, 'SS34', 'val', 'middle')}${T(210, 24, 'F1', 'ref', 'middle')}${T(210, 90, '0.1 Ω', 'val', 'middle')}${T(318, 126, 'C1')}${T(318, 152, '100 µF', 'val')}${T(361, 14, 'SW1', 'ref', 'middle')}
      ${T(276, 24, '+12 V', 'val t-amber', 'middle')}${T(560, 38, 'VCC', 'val', 'middle')}
      <g transform="translate(400 0)">${S.timer(.5)}</g><g transform="translate(1160 0)">${S.power()}</g>${T(1470, 32, '+12 V', 'val t-amber', 'middle')}
      ${probe(850, 480, 872, 480, 'V(C_TIMING)')}${probe(1184, 390, 1184, 326, 'V(PWM_OUT)')}${probe(1470, 290, 1448, 290, 'V(MOS_DRAIN)', 'end')}${probe(1470, 256, 1530, 256, 'I(L_fan)')}
      ${T(-10, 612, 'Q1 uses an equivalent VDMOS model. Status LEDs, C3, C4 and the pin 4 tie to VCC are simulated but not drawn.', 'val')}`;
  }

  /* 10: operating point comparison on traces from the LTspice RAW file */
  {
    const tracks = [['vc', 'V(C_TIMING)', 0, 12, [0, 12], 'V', 's-blue'], ['pwm', 'V(PWM_OUT)', 0, 12, [0, 12], 'V', 's-blue'], ['drain', 'V(MOS_DRAIN)', 0, 12.5, [0, 12], 'V', 's-amber'], ['ifan', 'I(L_fan)', 0, 310, [0, 300], 'mA', 's-amber']];
    const svg = $('#s10 .scope'), sx = lin(25, 50, 90, 1230);
    svg.innerHTML = [25, 30, 35, 40, 45, 50].map((t) => ln(sx(t), 0, sx(t), 712) + T(sx(t), 748, t === 50 ? '50 ms' : t, '', t === 50 ? 'end' : 'middle')).join('') +
      tracks.map(([, name, , , ticks, u], i) => { const y = lin(0, ticks[1], 160 + i * 182, 44 + i * 182); return ln(90, y(0), 1230, y(0), 'axis') + ticks.map((v) => T(78, y(v) + 7, v ? `${v} ${u}` : 0, '', 'end')).join('') + rect(96, 4 + i * 182, 170, 30, '', 'fill="var(--bg)"') + T(100, 26 + i * 182, name, 'ref'); }).join('') +
      '<clipPath id="sweep"><rect x="0" y="-20" width="1240" height="800"/></clipPath><g class="live" clip-path="url(#sweep)"></g>';
    const sweep = () => { if (!REDUCED) $('#sweep rect', svg).animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 900, easing: 'cubic-bezier(.16,1,.3,1)' }); };
    group($('#s10 .ops'), [25, 50, 75, 100].map((p) => [String(p), `${p}%`]), (k) => {
      const d = SIM.raw[k], r = report(+k);
      $('.live', svg).innerHTML = tracks.map(([key, , , , ticks, , c], i) => `<path class="ln ${c}" style="stroke-width:3" d="${poly(d.t, d[key], sx, lin(0, ticks[1], 160 + i * 182, 44 + i * 182))}"/>`).join('');
      $('#s10 .vals').innerHTML = [['Duty cycle', f(r.duty), '%'], ['Frequency', f(r.freq), 'Hz'], ['Average fan current', f(r.ifan), 'mA'], ['Q1 average loss', f(r.loss), 'mW'], ['Efficiency', f(r.eff, 1), '%']].map(([a, b, u]) => `<dt>${a}</dt><dd>${b}<i>${u}</i></dd>`).join('');
      sweep();
      if ($('#s10').classList.contains('is-active')) { [...running].forEach((j) => j.end()); count($('#s10'), COUNTED.s10); }
    }, { start: '50' });
    $('#s10').addEventListener('slide:enter', sweep);
  }

  /* 11: results */
  {
    const chart = (svg, title, key, lo, hi, ticks, unit, d, box, cls, big) => {
      const rows = SIM.summary.filter((r) => r[key] != null), [L, Tp, R, B] = box, sx = lin(0, 100, L, R), sy = lin(lo, hi, B, Tp);
      svg.innerHTML = T(0, 24, title, 'lead') + ticks.map((t) => ln(L, sy(t), R, sy(t), t === lo ? 'axis' : 'grid') + T(L - 14, sy(t) + 7, t, '', 'end')).join('') +
        [0, 25, 50, 75, 100].map((x) => T(sx(x), B + 34, x, '', 'middle')).join('') + T(L, B + 66, 'RV1 dial position (%)', 'val') +
        `<path class="ln ${cls}" d="${poly(rows.map((r) => r.pot), rows.map((r) => r[key]), sx, sy)}"/>` +
        rows.map((r, i) => `<circle class="pt ${cls.replace('s-', 'f-')}" cx="${sx(r.pot)}" cy="${sy(r[key])}" r="${big ? 12 : 9}"/>` + T(sx(r.pot) + (big ? -8 : i === rows.length - 1 ? 14 : 0), sy(r[key]) - (big ? 28 : 20), f(r[key], d) + (big ? '%' : ''), big ? 'big-n' : 'ref', big || i === rows.length - 1 ? 'end' : 'middle')).join('');
    };
    chart($('#s11 .eff'), 'Efficiency, fan power over input power (%)', 'eff', 70, 100, [70, 80, 90, 100], '%', 1, [60, 70, 940, 610], 's-blue', true);
    chart($('#s11 .cur'), 'Average fan current (mA)', 'ifan', 0, 300, [0, 150, 300], 'mA', 1, [60, 64, 620, 260], 's-amber');
    chart($('#s11 .loss'), 'Q1 average loss (mW)', 'loss', 0, 3, [0, 1.5, 3], 'mW', 2, [60, 64, 620, 260], 's-amber');
  }

  /* 12: board regions, in pixels of the 902 x 404 KiCad render, drawn at 1.3 x */
  {
    const k = 1.3, W = 902 * k, H = 404 * k, svg = $('#s12 .pcb');
    const zone = { input: 'M2,36H428V270H250V340H2Z', pwm: 'M398,92H678V402H398Z', loop: 'M690,146H900V262H690Z', test: 'M476,8H784V88H476Z' };
    svg.innerHTML = `<image href="assets/img/pcb-render.png" width="${W}" height="${H}" preserveAspectRatio="none"/>` +
      Object.keys(zone).map((z) => `<g class="shade" data-z="${z}" transform="scale(${k})"><path fill="var(--bg)" fill-opacity=".74" fill-rule="evenodd" d="M-2,-2H904V406H-2Z${zone[z]}"/><path d="${zone[z]}" fill="none" stroke="var(--amber)" stroke-width="3"/></g>`).join('') +
      ln(0, -14, 0, -52, 'axis') + ln(W, -14, W, -52, 'axis') + ln(0, -40, W, -40, 'axis') + rect(W / 2 - 80, -60, 160, 40, '', 'fill="var(--bg)"') + T(W / 2, -32, '100 mm', 'ref', 'middle') +
      ln(W + 14, 0, W + 62, 0, 'axis') + ln(W + 14, H, W + 62, H, 'axis') + ln(W + 50, 0, W + 50, H, 'axis') + rect(W + 10, H / 2 - 26, 84, 48, '', 'fill="var(--bg)"') + T(W + 50, H / 2 + 7, '45 mm', 'ref', 'middle') +
      T(0, H + 40, 'KiCad render. Through-hole bodies are not shown.', 'val');
    const say = {
      null: 'Current enters on the left and leaves for the fan on the right. Select a region to look closer.',
      input: 'J1 and J2 feed D1, D2 and fuse F1. Wide 0.9 mm traces carry the supply current.',
      pwm: 'U1 sits in a DIP-8 socket beside its timing parts and the RV1 dial. Signal traces are 0.35 mm.',
      loop: 'Q1, D3 and fan terminal J3 sit together. A short loop has less stray inductance, so it rings and radiates less.',
      test: 'TP1 to TP6 form one labelled row: +12 V, timing, PWM, gate, drain and ground.',
    };
    group($('#s12 .regions'), [['input', 'Input and fuse'], ['pwm', 'PWM generator'], ['loop', 'Switching loop'], ['test', 'Test points']], (z) => {
      svg.querySelectorAll('.shade').forEach((g) => g.classList.toggle('on', g.dataset.z === z));
      $('#s12 .say').textContent = say[z];
    }, { clear: true });
  }

  /* 13: one-shot exploded view. u runs along 100 mm, v along 45 mm, z is up (px).
     Every part is drawn once in its assembled place. One eased value moves all of them. */
  {
    const slide = $('#s13'), tags = [...slide.querySelectorAll('.tag')], noteEl = $('.note', slide), replay = $('.replay', slide);
    const cx = 2.944, cy = 1.496, ox = 747, oy = 690, INK = '#1b1d20';
    const P = (u, v, z) => [+(ox + (u - v) * cx).toFixed(1), +(oy + (u + v) * cy - z).toFixed(1)];
    const d = (pts, z) => 'M' + pts.map(([u, v, w]) => P(u, v, w ?? z).join(',')).join('L') + 'Z';
    const path = (dd, fill, stroke = INK, w = 1.5) => `<path d="${dd}" fill="${fill}" fill-rule="evenodd" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round"/>`;
    const box = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    const ring = (u, v, R, n = 48) => Array.from({ length: n }, (_, i) => [u + R * Math.cos(i * 2 * Math.PI / n), v + R * Math.sin(i * 2 * Math.PI / n)]);
    const bar = (a, b, w) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nu = (a[1] - b[1]) / L * w, nv = (b[0] - a[0]) / L * w; return [[a[0] - nu, a[1] - nv], [b[0] - nu, b[1] - nv], [b[0] + nu, b[1] + nv], [a[0] + nu, a[1] + nv]]; };
    // Materials: [top, face towards +v, face towards +u] as RGB.
    const HOUSE = [[246, 247, 248], [226, 229, 232], [207, 211, 215]], FAN = [[66, 71, 77], [47, 51, 56], [34, 37, 41]], FR4 = [[53, 86, 43], [46, 73, 40], [36, 58, 32]];
    const rgb = (c) => `rgb(${c.map(Math.round)})`;
    // Side faces that point to the viewer. `hole` flips the outline so the inner walls show. All outlines run the same way round.
    const walls = (pts, z, h, m, hole) => pts.map((a, i) => {
      const b = pts[(i + 1) % pts.length], k = hole ? -1 : 1, nu = (b[1] - a[1]) * k, nv = (a[0] - b[0]) * k;
      if (nu + nv <= 1e-6) return '';
      const t = Math.abs(nu) / (Math.abs(nu) + Math.abs(nv)), c = rgb(m[1].map((x, j) => x + (m[2][j] - x) * t));
      return path(d([[...a, z], [...b, z], [...b, z - h], [...a, z - h]]), c, pts.length > 12 ? c : INK);
    }).join('');
    // Tops drawn as one outline: stroke all, then fill all, so no seams show between joined pieces.
    const tops = (list, z, m) => list.map((p) => path(p.map((q) => d(q, z)).join(''), 'none', INK, 3)).join('') + list.map((p) => path(p.map((q) => d(q, z)).join(''), rgb(m[0]), 'none')).join('');
    const solid = (pts, z, h, m) => walls(pts, z, h, m) + tops([[pts]], z, m);
    const bore = (u, v, z, R = 1.7) => path(d(ring(u, v, R, 24), z), INK, 'none');

    const M3 = [[4.6, 4.6], [95.4, 4.6], [4.6, 40.4], [95.4, 40.4]], EARS = [[8.75, -14.75], [91.25, -14.75]];
    const OUT = box(-4, -4, 104, 49), IN = box(-1, -1, 101, 46), OPEN = box(2, 2, 98, 43);
    const H = 60, FT = 10, BOARD = -40, BOSS = -46;
    const EXPLODE = { pcb: 150, frame: 223, fan: 283 };

    const baseBack = path(d(IN, -H + 4), rgb(HOUSE[2])) + walls(IN, 0, H - 4, HOUSE, true) + tops([[OUT, IN]], 0, HOUSE) +
      M3.map(([u, v]) => solid(ring(u, v, 3.4), BOSS, H - 4 + BOSS, HOUSE) + bore(u, v, BOSS)).join('');
    const cut = (u, v0, v1, z0, z1) => path(d([[u, v0, z0], [u, v1, z0], [u, v1, z1], [u, v0, z1]]), INK);
    const dial = Array.from({ length: 36 }, (_, i) => [50 + 3.6 * Math.cos(i * Math.PI / 18), 49, -26 + 10.5 * Math.sin(i * Math.PI / 18)]);
    const line = (pts) => `<path d="M${pts.map((p) => P(...p).join(',')).join('L')}" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>`;
    const baseFront = walls(OUT, 0, H, HOUSE) + path(d([[104, -4], [104, 49], [-4, 49], [-4, 46], [101, 46], [101, -4]], 0), rgb(HOUSE[0]), 'none') +
      line([[101, -1, 0], [101, 46, 0], [-1, 46, 0]]) + line([[101, -4, 0], [104, -4, 0], [104, 49, 0], [-4, 49, 0], [-4, 46, 0]]) + cut(104, 17.3, 28, -12, -36) + path(d(dial), INK) +
      `<g class="fade">${M3.slice(1).map(([u, v]) => `<path class="hid" d="${d(ring(u, v, 3.4), BOSS)}"/>`).join('')}</g>`;

    const img = [cx * 100 / 902, cy * 100 / 902, -cx * 45 / 404, cy * 45 / 404, ...P(0, 0, BOARD)].map((v) => v.toFixed(5)).join(' ');
    const pcb = walls(box(0, 0, 100, 45), BOARD, 6, FR4) + `<image href="assets/img/pcb-render.png" width="902" height="404" preserveAspectRatio="none" transform="matrix(${img})"/>`;

    const ears = EARS.map(([u]) => box(u - 5.5, -21, u + 5.5, -3)), brace = [bar([3, 3], [97, 42], 2.2), bar([97, 3], [3, 42], 2.2)], pads = M3.map(([u, v]) => ring(u, v, 4.6));
    const frame = `<g class="shade">${path(d(OPEN, 1), '#24272b', 'none')}</g>` + ears.map((e) => walls(e, FT, 8, HOUSE)).join('') + walls(OPEN, FT, FT, HOUSE, true) +
      [...brace, ...pads].map((b) => walls(b, FT, 6, HOUSE)).join('') + walls(OUT, FT, FT, HOUSE) + tops([...ears.map((e) => [e]), [OUT, OPEN], ...brace.map((b) => [b]), ...pads.map((p) => [p])], FT, HOUSE) +
      [...M3, ...EARS].map(([u, v]) => bore(u, v, FT)).join('');

    const FC = [50, -56], flange = [[8, -102], [92, -102], [96, -98], [96, -14], [92, -10], [8, -10], [4, -14], [4, -98]];
    const posts = [[8.75, -97.25], [91.25, -97.25], [8.75, -14.75], [91.25, -14.75]];
    const blade = (k) => { const at = (R, a) => [FC[0] + R * Math.cos(a), FC[1] + R * Math.sin(a)], a0 = k * 2 * Math.PI / 7, st = Array.from({ length: 13 }, (_, i) => i / 12); return [...st.map((q) => at(13 + 26 * q, a0 + .75 * q * q)), ...st.map((q) => at(39, a0 + .75 + .62 * q)), ...st.map((q) => at(39 - 26 * q, a0 + .62 + .75 * (1 - q) ** 2))]; };
    const fan = solid(flange, FT + 12, 12, FAN) + walls(ring(...posts[0], 4), FT + 48, 36, FAN) + walls(ring(...FC, 44, 72), FT + 48, 36, FAN) + posts.slice(1).map((p) => walls(ring(...p, 4), FT + 48, 36, FAN)).join('') +
      solid(flange, FT + 60, 12, FAN) + path(d(ring(...FC, 42, 72), FT + 60), '#17191c') +
      Array.from({ length: 7 }, (_, k) => path(d(blade(k), FT + 56), '#6b7178', '#17191c', 1.2)).join('') + path(d(ring(...FC, 15), FT + 57), '#4a5057', '#17191c') + posts.map(([u, v]) => bore(u, v, FT + 60)).join('');

    // Screw axes: [u, v, lower z, its part, upper z, its part]
    const axes = (list, z0, a, z1, b) => list.map(([u, v]) => `<line class="screw" data-a="${[u, v, z0, a, z1, b]}"/>`).join('');
    // Leaders in the same order as the tags: line points, then the dots.
    const at = (u, v, z, part) => P(u, v, z + (EXPLODE[part] || 0));
    const [fanPt, bracePt, pcbPt, bossPt, smdPt, handPt, termPt, dialPt] = [at(96, -90, FT + 60, 'fan'), at(14, 37.6, FT, 'frame'), at(100, 3, BOARD, 'pcb'), at(4.6, 4.6, BOSS), at(22.5, 20, BOARD, 'pcb'), at(95, 22.5, BOARD, 'pcb'), at(104, 22.6, -24), at(50, 49, -26)];
    const lead = (...ds) => `<g class="lead">${ds.map((pts) => `<path class="lead-line" d="M${pts.map((p) => p.join(',')).join('L')}"/>`).join('')}${ds.map((pts) => { const [x, y] = pts[pts.length - 1]; return `<circle cx="${x}" cy="${y}" r="6.5" fill="#fff"/><circle class="lead-dot" cx="${x}" cy="${y}" r="4.5"/>`; }).join('')}</g>`;
    $('.iso', slide).innerHTML = baseBack + axes(M3, BOSS, '', BOARD - 6, 'pcb') + `<g data-part="pcb">${pcb}</g><g data-part="base">${baseFront}</g>` + axes(M3, BOARD, 'pcb', 0, 'frame') + `<g data-part="frame">${frame}</g>` + axes(EARS, FT, 'frame', FT, 'fan') + `<g data-part="fan">${fan}</g>` +
      lead([[1394, 260], [1350, 260], fanPt]) + lead([[526, 400], [570, 400], bracePt]) + lead([[1394, 560], [1200, 560], pcbPt]) + lead([[526, bossPt[1]], bossPt]) + lead([[526, 570], [580, 570], smdPt]) + lead([[1394, 736], [1200, 736], handPt]) + lead([[1394, termPt[1]], termPt], [[1240, termPt[1]], [1240, 1000], [dialPt[0], 1000], dialPt]);

    const parts = ['pcb', 'frame', 'fan'].map((k) => [$(`[data-part="${k}"]`, slide), EXPLODE[k]]), leads = [...slide.querySelectorAll('.lead')], screws = [...slide.querySelectorAll('.screw')].map((el) => [el, el.dataset.a.split(',')]);
    const shade = $('.shade', slide), hidden = $('.fade', slide);
    // Seconds: one joint move from the start, then seven labels.
    const MOVE = 0, STILL = .8, STEP = .25, FADE = .3, END = STILL + 6 * STEP + FADE;
    const clamp = (x) => Math.min(1, Math.max(0, x)), ease = (x) => (x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2);
    function render(t) {
      const e = ease(clamp((t - MOVE) / (STILL - MOVE)));
      parts.forEach(([g, dz]) => g.setAttribute('transform', `translate(0 ${(-dz * e).toFixed(2)})`));
      screws.forEach(([el, [u, v, z0, a, z1, b]]) => {
        const [x, y0] = P(+u, +v, +z0 + (EXPLODE[a] || 0) * e), y1 = P(+u, +v, +z1 + EXPLODE[b] * e)[1];
        Object.entries({ x1: x, x2: x, y1: y0, y2: y1 }).forEach(([k, val]) => el.setAttribute(k, val));
        el.style.opacity = e;
      });
      shade.style.opacity = 1 - e; hidden.style.opacity = e;
      tags.forEach((el, i) => {
        const q = 1 - (1 - clamp((t - STILL - i * STEP) / FADE)) ** 3;
        el.style.opacity = leads[i].style.opacity = q; el.style.transform = `translateY(${(14 * (1 - q)).toFixed(2)}px)`;
        if (i === 6) noteEl.style.opacity = q;
      });
      replay.style.visibility = t >= END ? 'visible' : 'hidden';
    }
    let id = 0;
    const stop = () => { cancelAnimationFrame(id); render(END); };
    const play = () => {
      cancelAnimationFrame(id);
      if (REDUCED) return render(END);
      let t0 = 0; render(0);
      const tick = (now) => { t0 = t0 || now; const t = (now - t0) / 1000; render(t); if (t < END) id = requestAnimationFrame(tick); };
      id = requestAnimationFrame(tick);
    };
    slide.addEventListener('slide:enter', play); slide.addEventListener('slide:leave', stop); replay.addEventListener('click', play);
    render(END);
  }

  /* 14: status line and bench matrix */
  {
    const st = ['Schematic', 'LTspice simulation', 'PCB layout', 'Enclosure design', 'PCB arrival', 'Assembly', 'Bench tests'], x = (i) => 14 + i * 255, now = (x(3) + x(4)) / 2;
    $('#s14 .line').innerHTML = `<path class="ln s-green" d="M${x(0)},70H${now}"/><path class="ln s-grey" stroke-dasharray="2 13" d="M${now},70H${x(6)}"/>` +
      st.map((s, i) => `<circle cx="${x(i)}" cy="70" r="13" ${i < 4 ? 'class="f-green"' : 'class="sym fillsym"'}/>` + T(x(i) - 13, 130, s, 'lead') + T(x(i) - 13, 164, i < 4 ? 'complete' : 'pending', i < 4 ? 'val t-green' : 'val')).join('') +
      ln(now, 42, now, 98, 's-amber" stroke-width="4') + T(now, 24, 'today', 'ref t-amber', 'middle');
    const m = '<td class="m">to measure</td>';
    $('#s14 tbody').innerHTML = `<tr><td>Off</td><td>0</td><td>0</td>${m + m}<td class="m">N/A</td>${m}</tr>` + SIM.summary.map((r) => `<tr><td>${r.pot}%</td><td>${f(r.freq)} Hz</td><td>${f(r.duty)}%</td>${m.repeat(4)}</tr>`).join('');
  }

  /* 15: gate voltage margin */
  {
    const sx = lin(0, 16, 230, 1660), bar = (y, v, c, label, note) => T(0, y + 8, label, 'lead') + rect(sx(0), y - 17, f(sx(v) - sx(0)), 34, c) + T(sx(v) + 16, y - 2, `${f(v, 1)} V`, 'name') + T(sx(v) + 16, y + 26, note, 'val');
    $('#s15 .gate').innerHTML = rect(sx(10), 50, f(sx(12) - sx(10)), 220, '', 'fill="var(--green)" opacity=".16"') + ln(sx(0), 270, sx(16), 270, 'axis') +
      [0, 4, 8, 12, 16].map((v) => ln(sx(v), 270, sx(v), 280, 'axis') + T(sx(v), 308, `${v} V`, '', 'middle')).join('') +
      T(sx(12) - 8, 34, 'Zener clamp range', 'val t-green', 'end') + bar(110, 10.2, 'f-blue', '12 V supply', 'simulated') + bar(205, 13.2, 'f-amber', '15 V supply', 'estimated') +
      `<path class="ln s-amber" stroke-dasharray="3 10" d="M${sx(12)},50V270"/>` + T(sx(12) + 14, 34, 'possible ±12 V rating', 'val t-amber');
  }
})();
