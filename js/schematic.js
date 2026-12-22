/* Schematic symbols and circuit blocks, drawn from the project netlist (fan-controller.asc)
   and the KiCad schematic. Every function returns an SVG string. */
(function () {
  const n = (v) => +v.toFixed(2);
  const path = (d, cls = 'w') => `<path class="${cls}" d="${d}"/>`;
  const wire = (...p) => path('M' + p.map(([x, y]) => `${x},${y}`).join('L'));
  const dot = (x, y) => `<circle class="node" cx="${x}" cy="${y}" r="5"/>`;
  const text = (x, y, s, cls = 'ref', a = 'start') => `<text class="${cls}" x="${x}" y="${y}" text-anchor="${a}">${s}</text>`;
  const rot = (x, y, r, body) => `<g transform="translate(${x} ${y}) rotate(${r})">${body}</g>`;

  // Two-terminal parts are centred on (x, y), 80 long, drawn along +x then rotated.
  const resistor = (x, y, r = 0) => rot(x, y, r, path('M-40,0H-27L-22.5,-11L-13.5,11L-4.5,-11L4.5,11L13.5,-11L22.5,11L27,0H40', 'sym'));
  const diode = (x, y, r = 0, schottky = false) => rot(x, y, r,
    path('M-40,0H-13M13,0H40', 'sym') + path('M-13,-14V14L13,0Z', 'sym fillsym') +
    path(schottky ? 'M6,-9V-15H13V15H20V9' : 'M13,-15V15', 'sym'));
  const cap = (x, y, r = 0) => rot(x, y, r, path('M-40,0H-6M6,0H40M-6,-19V19M6,-19V19', 'sym'));
  const inductor = (x, y, r = 0) => rot(x, y, r, path('M-40,0H-32a8,8 0 0 1 16,0a8,8 0 0 1 16,0a8,8 0 0 1 16,0a8,8 0 0 1 16,0H40', 'sym'));
  const gnd = (x, y) => path(`M${x},${y - 14}V${y}M${x - 17},${y}H${x + 17}M${x - 10},${y + 7}H${x + 10}M${x - 4},${y + 14}H${x + 4}`, 'sym');
  // N-channel MOSFET. Gate pin at (x, y); drain at (x + 60, y - 60); source at (x + 60, y + 60).
  const nmos = (x, y) => path(`M${x},${y}H${x + 24}M${x + 24},${y - 26}V${y + 26}` +
    `M${x + 34},${y - 32}V${y - 16}M${x + 34},${y - 8}V${y + 8}M${x + 34},${y + 16}V${y + 32}` +
    `M${x + 34},${y - 24}H${x + 60}V${y - 60}M${x + 34},${y + 24}H${x + 60}V${y + 60}M${x + 44},${y}H${x + 60}V${y + 24}`, 'sym') +
    path(`M${x + 34},${y}l13,-7v14Z`, 'sym solid');

  /* NE555P astable core. Rail y = 50, output pin 3 at (760, 390).
     p = share of RV1 in the charge path. The wiper wire is redrawn by Sch.wiper(). */
  const wiper = (p) => { const y = n(258 + 124 * p); return `M132,${y}H180V320H319a11,11 0 0 1 22,0H450`; };
  const timer = (p = 0.5) => `
    ${wire([330, 50], [660, 50], [660, 120])}${wire([330, 50], [330, 70])}${resistor(330, 110, 90)}
    ${wire([330, 150], [330, 450], [320, 450])}${wire([330, 190], [560, 190])}${dot(330, 190)}
    ${wire([330, 190], [265, 190])}${diode(225, 190, 180)}${wire([185, 190], [120, 190], [120, 250])}
    <rect class="sym" x="108" y="250" width="24" height="140"/>
    ${wire([120, 390], [120, 450], [140, 450])}${resistor(180, 450)}${wire([220, 450], [240, 450])}${diode(280, 450)}
    <path class="w wiper" d="${wiper(p)}"/><path class="sym solid wiper-tip" d="M132,0l15,-8v16Z" transform="translate(0 ${n(258 + 124 * p)})"/>
    ${wire([560, 290], [450, 290], [450, 480])}${wire([450, 350], [560, 350])}${dot(450, 320)}${dot(450, 350)}
    ${cap(450, 520, 90)}${gnd(450, 574)}
    <rect class="ic" x="560" y="120" width="200" height="340"/>
    ${wire([660, 460], [660, 560])}${gnd(660, 574)}
    ${text(660, 232, 'NE555P', 'name', 'middle')}
    ${text(574, 197, '7 DISCH', 'pin')}${text(574, 297, '6 THRES', 'pin')}${text(574, 357, '2 TRIG', 'pin')}
    ${text(746, 397, '3 OUT', 'pin', 'end')}${text(660, 146, '8 VCC', 'pin', 'middle')}${text(660, 446, '1 GND', 'pin', 'middle')}
    ${text(352, 105, 'R1')}${text(352, 131, '1 kΩ', 'val')}
    ${text(225, 134, 'D4', 'ref', 'middle')}${text(225, 160, '1N4148W', 'val', 'middle')}
    ${text(92, 316, 'RV1', 'ref', 'end')}${text(92, 342, '10 kΩ', 'val', 'end')}
    ${text(180, 492, 'R6', 'ref', 'middle')}${text(180, 518, '1 kΩ', 'val', 'middle')}
    ${text(290, 492, 'D5', 'ref', 'middle')}${text(290, 518, '1N4148W', 'val', 'middle')}
    ${text(484, 515, 'C2')}${text(484, 541, '1 µF X7R', 'val')}`;
  const timerCharge = (p) => `M330,50V190H120V${n(258 + 124 * p)}H180V320H319a11,11 0 0 1 22,0H450V560`;
  const timerDischarge = (p) => `M450,560V320H341a11,11 0 0 0 -22,0H180V${n(258 + 124 * p)}H120V450H330V190H560`;

  /* Power stage. Gate drive enters at (0, 390); +12 V rail at y = 50. */
  const power = () => `
    ${wire([0, 390], [50, 390])}${resistor(90, 390)}${wire([130, 390], [250, 390])}${dot(170, 390)}
    ${wire([170, 390], [170, 410])}${resistor(170, 450, 90)}${gnd(170, 504)}
    ${nmos(250, 390)}${wire([310, 450], [310, 490])}${gnd(310, 504)}
    ${wire([310, 330], [310, 290])}${inductor(310, 210, 90)}${wire([310, 170], [310, 160])}${resistor(310, 120, 90)}${wire([310, 80], [310, 50], [480, 50], [480, 130])}${wire([310, 250], [310, 290], [480, 290], [480, 210])}
    ${diode(480, 170, 270, true)}${dot(310, 50)}${dot(310, 290)}
    <rect class="group" x="262" y="72" width="96" height="190"/>
    ${text(90, 356, 'R2 <tspan class="val">100 Ω</tspan>', 'ref', 'middle')}
    ${text(150, 446, 'R3', 'ref', 'end')}${text(150, 472, '100 kΩ', 'val', 'end')}
    ${text(334, 386, 'Q1')}${text(334, 412, 'AO3400A', 'val')}
    ${text(246, 148, 'Fan', 'ref', 'end')}${text(246, 174, '39 Ω + 2 mH', 'val', 'end')}
    ${text(510, 166, 'D3')}${text(510, 192, 'SS34', 'val')}`;
  const pathOn = 'M310,50V330L310,366H284V414H310V500';
  const pathOff = 'M310,290H480V50H310Z';

  window.Sch = { wire, dot, text, resistor, diode, cap, inductor, gnd, nmos, path, wiper, timer, timerCharge, timerDischarge, power, pathOn, pathOff };
})();
