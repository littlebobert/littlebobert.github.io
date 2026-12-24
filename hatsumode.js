// Hatsumode mode, for the first shrine visit of the year. The inline script in <head> decides whether
// it's on (Dec 27 – noon on Jan 2, Japan time) and adds `hatsumode` / `hatsumode-boot` to <html>, with
// data-hatsumode saying which side of midnight it is: `eve` until New Year's Day, then `newyear`.
// Nobody says あけましておめでとう before midnight, so the greetings change over then, live if the page is
// open. This runs before index.js so the label swaps below are what setLanguage() renders.
(function () {
  const root = document.documentElement;
  if (!root.classList.contains('hatsumode')) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const year = Number(root.dataset.hatsumodeYear);
  const isNewYear = () => root.dataset.hatsumode === 'newyear';

  const COLORS = {
    W: '#fff', c: '#c3c8d6', e: '#d4d4d4', k: '#8a8f9c', K: '#161616',
    V: '#ef6a45', R: '#d8432b', r: '#97291c',
    M: '#f7f4e8', S: '#ecd9a0', s: '#cbb06a', z: '#8f7638',
    O: '#ffb04a', o: '#ef8a24', G: '#4f9a5b', g: '#2c6340',
    U: '#c6a5ff', P: '#7d4fc4', p: '#532f91', q: '#2c1758',
    H: '#c99a63', B: '#94663a', b: '#6c4626', d: '#3f2714', Y: '#f2c14e',
  };
  const makeGrid = (width, height) => Array.from({ length: height }, () => Array(width).fill('.'));
  function rect(grid, x, y, width, height, color) {
    for (let row = Math.max(0, y); row < Math.min(grid.length, y + height); row += 1) {
      for (let col = Math.max(0, x); col < Math.min(grid[0].length, x + width); col += 1) grid[row][col] = color;
    }
  }
  // A finished grid as SVG: one path per color, a run of pixels at a time.
  function gridSvg(grid) {
    const fills = {};
    grid.forEach((cells, y) => {
      for (const run of cells.join('').matchAll(/([^.])\1*/g)) {
        fills[run[1]] = `${fills[run[1]] || ''}M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`;
      }
    });
    return Object.entries(fills).map(([cell, d]) => `<path fill="${COLORS[cell]}" d="${d}"/>`).join('');
  }

  // Sets a label in both languages, so setLanguage() keeps it right too.
  function say(element, en, ja) {
    element.dataset.labelEn = en;
    element.dataset.labelJa = ja;
    element.textContent = root.lang === 'ja' ? ja : en;
  }

  const visitorLabel = document.querySelector('.stack-visitor-counter [data-label-en]');
  if (visitorLabel) say(visitorLabel, 'Shrine visitors:', '参拝者数:');
  const aboutTitle = document.querySelector('#about-dialog > .title-bar .title-text');
  if (aboutTitle) say(aboutTitle, 'About this Lucky Mac', 'この開運Macについて');

  // Plum petals drifting across the desktop. Purely decorative, and absent with reduced motion.
  function setUpPetals() {
    const desktop = document.querySelector('.desktop');
    if (!desktop || reduceMotion.matches) return;
    const field = document.createElement('div');
    field.className = 'hatsumode-petals';
    field.setAttribute('aria-hidden', 'true');
    const count = window.innerWidth < 600 ? 10 : 20;
    for (let i = 0; i < count; i += 1) {
      const petal = document.createElement('i');
      petal.style.left = `${Math.random() * 100}%`;
      petal.style.animationDelay = `${-Math.random() * 20}s`;
      petal.style.animationDuration = `${13 + Math.random() * 10}s`;
      petal.style.setProperty('--petal-drift', `${-140 + Math.random() * 100}px`);
      if (i % 3 === 0) petal.classList.add('is-white');
      field.append(petal);
    }
    desktop.prepend(field);
  }

  // A shimenawa, the twisted straw rope that marks a sacred place, hung across the top of the desktop
  // with folded paper shide and straw tassels. Redrawn to fit whenever the desktop changes width.
  function setUpRope() {
    const desktop = document.querySelector('.desktop');
    if (!desktop) return;
    const rope = document.createElement('div');
    rope.className = 'shimenawa';
    rope.setAttribute('aria-hidden', 'true');
    // First, so every window hangs in front of it.
    desktop.prepend(rope);
    let drawn = 0;
    function draw() {
      rope.style.setProperty('--rope-top', `${desktop.offsetTop}px`);
      rope.style.setProperty('--rope-gutter', `${desktop.offsetLeft}px`);
      const width = rope.offsetWidth;
      if (width === drawn || width < 40) return;
      drawn = width;
      const sag = (x) => Math.round(24 * (x / width) * (1 - x / width));
      let straw = '';
      let shade = '';
      let outline = '';
      // Each 2px column of rope is offset along the twist, which makes the diagonal strands.
      for (let x = 0; x < width; x += 2) {
        const top = sag(x);
        outline += `M${x} ${top}h2v13h-2z`;
        straw += `M${x} ${top + 1}h2v11h-2z`;
        const twist = ((x / 2) % 8) * 2;
        [twist - 16, twist].forEach((y) => {
          const from = Math.max(1, y);
          const to = Math.min(12, y + 4);
          if (to > from) shade += `M${x} ${top + from}h2v${to - from}h-2z`;
        });
      }
      const papers = Math.max(2, Math.round(width / 180) * 2);
      let tassels = '';
      let shide = '';
      for (let i = 0; i < papers; i += 1) {
        const x = Math.round((width * (i + 0.5)) / papers);
        const y = sag(x) + 12;
        shide += `M${x - 3} ${y}h7v6h4v7h-3v7h-8v-7h3v-6h-3z`;
        const next = Math.round((width * (i + 1)) / papers);
        if (i < papers - 1 && i !== papers / 2 - 1) {
          const from = sag(next) + 12;
          tassels += [-3, -1, 1, 3].map((dx) => `M${next + dx} ${from}h1v${dx % 3 ? 10 : 8}h-1z`).join('');
        }
      }
      rope.innerHTML = `
        <svg width="${width}" height="44" viewBox="0 0 ${width} 44" shape-rendering="crispEdges">
          <path fill="${COLORS.z}" d="${tassels}"/>
          <path fill="#fff" stroke="#000" d="${shide}"/>
          <path fill="#4b3c17" d="${outline}"/>
          <path fill="${COLORS.S}" d="${straw}"/>
          <path fill="${COLORS.s}" d="${shade}"/>
        </svg>`;
    }
    draw();
    new ResizeObserver(draw).observe(desktop);
    window.addEventListener('resize', draw);
  }

  // A torii with its own small rope, on a gravel path, and a rack beside the path for fortunes.
  // The sky behind it is separate, since it changes at midnight.
  const KNOTS = [[25, 58], [32, 59], [38, 58], [28, 64], [35, 65], [22, 64], [41, 64], [29, 59], [36, 59], [31, 65], [23, 59], [38, 65]];
  function drawShrine() {
    const grid = makeGrid(64, 76);
    // Gravel.
    rect(grid, 0, 70, 64, 6, 'k');
    for (let x = 0; x < 64; x += 1) {
      for (let y = 71; y < 76; y += 1) if ((x * 7 + y * 5) % 9 < 3) grid[y][x] = 'c';
    }
    // The rack.
    rect(grid, 20, 55, 2, 16, 'b');
    rect(grid, 43, 55, 2, 16, 'b');
    [57, 63].forEach((y) => rect(grid, 22, y, 21, 1, 's'));
    // Pillars, lit from the left, on black feet.
    [10, 48].forEach((x) => {
      rect(grid, x, 18, 6, 50, 'R');
      rect(grid, x, 18, 1, 50, 'V');
      rect(grid, x + 4, 18, 2, 50, 'r');
      rect(grid, x - 1, 66, 8, 5, 'K');
    });
    // The lower beam and its plaque.
    rect(grid, 5, 26, 54, 5, 'R');
    rect(grid, 5, 26, 54, 1, 'V');
    rect(grid, 5, 30, 54, 1, 'r');
    rect(grid, 28, 17, 8, 10, 'K');
    rect(grid, 29, 18, 6, 8, 'Y');
    [[31, 19, 2, 1], [30, 21, 4, 1], [31, 23, 2, 2]].forEach((mark) => rect(grid, ...mark, 'K'));
    // The two top beams sweep up at the ends, under a black roof.
    for (let x = 0; x < 64; x += 1) {
      const lift = Math.round(4 * (Math.abs(x - 31.5) / 31.5) ** 2.4);
      rect(grid, x, 9 - lift, 1, 3, 'K');
      rect(grid, x, 12 - lift, 1, 1, 'V');
      rect(grid, x, 13 - lift, 1, 3, 'R');
      if (x > 2 && x < 61) rect(grid, x, 16 - lift, 1, 2, 'r');
    }
    // The rope between the pillars, with three papers.
    for (let x = 16; x < 48; x += 1) {
      const y = 33 + Math.round(3 * (1 - ((x - 31.5) / 16) ** 2));
      rect(grid, x, y, 1, 3, 'S');
      grid[y + (x % 3)][x] = 'z';
    }
    [[21, 38], [31, 39], [41, 38]].forEach(([x, y]) => {
      rect(grid, x, y, 3, 3, 'W');
      rect(grid, x + 1, y + 3, 3, 3, 'W');
      rect(grid, x, y + 6, 3, 3, 'W');
      rect(grid, x + 1, y + 3, 2, 1, 'c');
      rect(grid, x + 1, y + 6, 2, 1, 'c');
    });
    return grid;
  }

  const ZODIAC = [
    ['Rat', '子'], ['Ox', '丑'], ['Tiger', '寅'], ['Rabbit', '卯'], ['Dragon', '辰'], ['Snake', '巳'],
    ['Horse', '午'], ['Sheep', '未'], ['Monkey', '申'], ['Rooster', '酉'], ['Dog', '戌'], ['Boar', '亥'],
  ];
  // [rank, its English name, English, Japanese], worded like the lines on a real omikuji.
  const FORTUNES = [
    ['大吉', 'Great luck', 'Wishes: granted. It builds on the first try.', '願望：叶う。一発でビルドが通る。'],
    ['大吉', 'Great luck', 'Travel: the Yamanote Line arrives as you do.', '旅行：ホームに着くと同時に山手線が来る。'],
    ['中吉', 'Good luck', 'Person awaited: replies, in full sentences.', '待人：返信来る。しかも長文。'],
    ['吉', 'Luck', 'Studies: the documentation is right this time.', '学問：今回はドキュメントが正しい。'],
    ['小吉', 'A little luck', 'Lost item: check your Downloads folder.', '失物：「ダウンロード」フォルダにあり。'],
    ['末吉', 'Luck, later', 'Business: waiting for review. Be patient.', '商売：審査待ち。急ぐべからず。'],
    ['凶', 'Bad luck', 'Updates: do not install the beta.', '更新：ベータ版を入れるべからず。'],
    ['凶', 'Bad luck', 'Dispute: it was DNS all along.', '争事：やはりDNSのせい。'],
  ];

  // The Shrine desk accessory: a countdown to midnight in Tokyo, then the year's zodiac animal, and
  // fortunes to draw and tie to the rack.
  function setUpShrine() {
    const settings = document.getElementById('appearance-panel');
    if (!settings) return;
    const widget = document.createElement('div');
    widget.className = 'clock-widget desk-accessory left-accessory shrine';
    widget.innerHTML = `
      <div class="clock-title-bar">
        <div class="close-box"></div>
        <span class="clock-title" data-label-en="Hatsumode" data-label-ja="初詣">Hatsumode</span>
      </div>
      <div class="clock-content shrine-content">
        <svg class="shrine-icon" viewBox="0 0 64 76" width="64" height="76" shape-rendering="crispEdges" aria-hidden="true">
          <g class="shrine-night">
            <path fill="#0d1433" d="M0 0h64v76H0z"/>
            <path fill="#fff" d="M4 22h1v1h-1zM20 21h1v1h-1zM44 23h1v1h-1zM60 36h1v1h-1zM24 46h1v1h-1zM3 48h1v1h-1zM39 50h1v1h-1zM57 58h1v1h-1z"/>
            <path fill="#ffe9a8" d="M29 44h6v1h2v2h1v6h-1v2h-2v1h-6v-1h-2v-2h-1v-6h1v-2h2z"/>
          </g>
          <g class="shrine-dawn">
            <path fill="#4b5fa8" d="M0 0h64v22H0z"/>
            <path fill="#8d86bd" d="M0 22h64v14H0z"/>
            <path fill="#e2a0a8" d="M0 36h64v14H0z"/>
            <path fill="#ffd08a" d="M0 50h64v26H0z"/>
            <path fill="#e8402c" d="M28 42h8v1h3v1h2v2h1v2h1v8h-1v2h-1v2h-2v1h-3v1h-8v-1h-3v-1h-2v-2h-1v-2h-1v-8h1v-2h1v-2h2v-1h3z"/>
          </g>
          ${gridSvg(drawShrine())}
          <g class="shrine-knots" fill="#fff"></g>
        </svg>
        <div class="shrine-controls">
          <span class="shrine-status" data-label-en data-label-ja></span>
          <span class="shrine-fortune" data-label-en data-label-ja aria-live="polite"></span>
          <button type="button" class="stack-index-shortcut shrine-button" data-label-en data-label-ja></button>
        </div>
      </div>`;
    const status = widget.querySelector('.shrine-status');
    const fortune = widget.querySelector('.shrine-fortune');
    const button = widget.querySelector('.shrine-button');
    const knots = widget.querySelector('.shrine-knots');

    // Midnight in Tokyo as the year turns.
    const midnight = Date.UTC(year, 0, 1) - 9 * 60 * 60 * 1000;
    let timer = 0;
    function tick() {
      const left = Math.ceil((midnight - Date.now()) / 1000);
      if (!isNewYear() && left <= 0) root.dataset.hatsumode = 'newyear';
      if (isNewYear()) {
        clearInterval(timer);
        const [animal, sign] = ZODIAC[(year - 4) % 12];
        say(status, `${year}, Year of the ${animal}`, `${year}年は${sign}年`);
        return;
      }
      const days = Math.floor(left / 86400);
      const clock = [Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60]
        .map((part) => String(part).padStart(2, '0')).join(':');
      say(status, `${year} in ${days ? `${days}d ` : ''}${clock}`, `${year}年まで${days ? `${days}日 ` : ''}${clock}`);
    }
    timer = setInterval(tick, 1000);
    tick();

    // Draw one, read it, and tie it to the rack to leave it behind. Then there's always another.
    let drawn = null;
    let last = null;
    let tied = 0;
    function reset() {
      drawn = null;
      say(fortune, '', '');
      say(button, 'Draw a Fortune', 'おみくじを引く');
    }
    button.addEventListener('click', () => {
      button.blur();
      if (drawn) {
        const [x, y] = KNOTS[tied % KNOTS.length];
        if (tied < KNOTS.length) {
          knots.insertAdjacentHTML('beforeend', `<path d="M${x} ${y - 2}h3v2h-1v3h-1v-3h-1z"/>`);
        }
        tied += 1;
        reset();
        return;
      }
      const choices = FORTUNES.filter((entry) => entry !== last);
      drawn = choices[Math.floor(Math.random() * choices.length)];
      last = drawn;
      const [rank, name, en, ja] = drawn;
      button.disabled = true;
      widget.classList.add('is-drawing');
      setTimeout(() => {
        widget.classList.remove('is-drawing');
        button.disabled = false;
        say(fortune, `${rank} ${name}. ${en}`, `${rank}　${ja}`);
        say(button, 'Tie It to the Rack', '結んで帰る');
      }, reduceMotion.matches ? 0 : 700);
    });
    reset();

    // Wide screens: on the left directly below Speak, where the Christmas Tree was. Featured App
    // accounts for its height too (see karui-desk.js). Narrow layouts use the order rules in CSS.
    const clocks = document.querySelector('.clock-row');
    const speak = document.getElementById('speak');
    (speak || settings).after(widget);
    function place() {
      let top = 36 + (clocks?.offsetHeight || 0) + 12;
      if (speak?.isConnected) {
        const published = Number.parseFloat(speak.style.getPropertyValue('--speak-top'));
        top = (Number.isFinite(published) ? published : top) + speak.offsetHeight + 12;
      }
      widget.style.setProperty('--desk-accessory-top', `${top}px`);
    }
    const placement = new ResizeObserver(place);
    [clocks, speak, widget].filter(Boolean).forEach((element) => placement.observe(element));
    const publishedPlacement = new MutationObserver(place);
    if (speak) publishedPlacement.observe(speak, { attributes: true, attributeFilter: ['style'] });
    document.addEventListener('desk-layout', place);
    widget.querySelector('.close-box').addEventListener('click', () => {
      // The countdown keeps running: it's also what changes the greetings at midnight.
      placement.disconnect();
      publishedPlacement.disconnect();
      document.removeEventListener('desk-layout', place);
      widget.remove();
      document.dispatchEvent(new Event('left-accessory-layout'));
      document.dispatchEvent(new Event('desk-layout'));
    });
    place();
  }

  // First Dream: the luckiest things to see in the year's first dream are Mt. Fuji, a hawk and an
  // eggplant, in that order (一富士二鷹三茄子). Here they are as an After Hours module, with the hawks and
  // winged eggplants flying down and to the left past Fuji, as things did in old screensavers.
  function setUpScreensaver() {
    const PIXEL = 2;
    const SKY_PIXEL = 4;
    const SLOPE = 0.5;
    // A feathered wing. Its leading edge runs out from the root along `spine` (degrees on screen),
    // and five feathers rake back and outward from it, with rounded tips and a row of coverts.
    // `sweep` is 1 for a wing whose feathers trail clockwise of the spine, -1 for its mirror image.
    function drawWing(grid, rootX, rootY, spine, sweep, long, chord, fill, lineColor) {
      const turn = (spine * Math.PI) / 180;
      const feather = long / 5;
      grid.forEach((row, y) => {
        row.forEach((cell, x) => {
          const dx = x + 0.5 - rootX;
          const dy = y + 0.5 - rootY;
          const back = sweep * (dy * Math.cos(turn) - dx * Math.sin(turn));
          const along = dx * Math.cos(turn) + dy * Math.sin(turn) - back * 0.55;
          const s = along / long;
          if (s < -0.06 || s > 1) return;
          const across = along / feather - Math.floor(along / feather);
          const depth = chord * Math.min(1, 0.6 + 2 * s) * (1 - 0.55 * s * s) - 9 * (across - 0.5) ** 2;
          if (back < -1 - 1.2 * Math.sin(Math.PI * Math.max(0, s)) || back > depth) return;
          const gap = across * feather < 1 && back > depth * 0.45;
          const covert = Math.abs(back - depth * 0.42) < 0.5 && s > 0.1;
          row[x] = gap || covert ? lineColor : fill;
        });
      });
    }
    // Paints along the line of flight: `paint` gets how far ahead of the middle a pixel is, and how
    // far to its upper side.
    function alongFlight(grid, centerX, centerY, paint) {
      const length = Math.hypot(1, SLOPE);
      grid.forEach((row, y) => {
        row.forEach((cell, x) => {
          const dx = x + 0.5 - centerX;
          const dy = y + 0.5 - centerY;
          const color = paint((-dx + dy * SLOPE) / length, (-dx * SLOPE - dy) / length);
          if (color) row[x] = color;
        });
      });
    }

    function eggplant(flap) {
      const grid = makeGrid(56, 48);
      drawWing(grid, 25, 22, [-108, -150, 172][flap], -1, 16, 10, 'e', 'k');
      alongFlight(grid, 28, 28, (ahead, up) => {
        if (ahead < -10 && ahead > -16 && Math.abs(up - (ahead + 10) * 0.25) < 1.4) return 'g';
        if (ahead < -11 || ahead > 14) return null;
        const radius = ahead > 5
          ? 8.5 * Math.sqrt(Math.max(0, 1 - ((ahead - 5) / 9) ** 2))
          : 5 + 3.5 * Math.sin((Math.PI / 2) * Math.max(0, (ahead + 9) / 14));
        const side = up / radius;
        if (Math.abs(side) > 1) return null;
        // The cap ends in points.
        if (ahead < -6.5 + 3 * Math.abs(Math.sin(side * 4.5))) return side > -0.2 ? 'G' : 'g';
        if (Math.abs(side) > 0.88 || ahead > 13) return 'q';
        if (side > 0.35 && side < 0.62 && ahead > -1 && ahead < 8) return 'U';
        return side < -0.3 ? 'p' : 'P';
      });
      drawWing(grid, 32, 27, [-72, -30, 12][flap], 1, 18, 11, 'W', 'c');
      return grid;
    }

    function hawk(flap) {
      const grid = makeGrid(72, 62);
      drawWing(grid, 33, 29, [-112, -150, 176][flap], -1, 24, 12, 'b', 'd');
      alongFlight(grid, 36, 34, (ahead, up) => {
        // A barred tail, fanning out behind.
        if (ahead < -7 && ahead > -19) {
          if (Math.abs(up) > 1.6 + (-7 - ahead) * 0.32) return null;
          return Math.floor(-ahead / 2.5) % 2 ? 'B' : 'd';
        }
        // A yellow beak hooks down from a pale head.
        if (ahead > 14.2 && ahead < 18 && up < 1.3 && up > -0.8 - (ahead - 14.2) * 0.5) return ahead > 16.6 ? 'K' : 'Y';
        if (Math.hypot(ahead - 11.5, up - 0.4) < 3.7) {
          if (Math.hypot(ahead - 12.6, up - 1.2) < 0.9) return 'K';
          return up > 1.6 ? 'B' : 'S';
        }
        const side = up / 4.8;
        if ((ahead / 11.5) ** 2 + side ** 2 > 1) return null;
        if (side < -0.1) return (Math.floor(ahead) + Math.floor(up)) % 3 ? 'S' : 'B';
        return side > 0.5 ? 'H' : 'B';
      });
      drawWing(grid, 40, 32, [-68, -28, 14][flap], 1, 27, 13, 'H', 'b');
      return grid;
    }

    // Fuji at the hour the first dream is still going: stars above, a red sun coming up behind its
    // shoulder, and bands of mist like the ones on a folding screen.
    function drawFuji(width, height) {
      const canvas = document.createElement('canvas');
      const w = Math.ceil(width / SKY_PIXEL);
      const h = Math.ceil(height / SKY_PIXEL);
      canvas.width = w;
      canvas.height = h;
      const context = canvas.getContext('2d');
      const put = (color, x, y, across = 1, down = 1) => {
        context.fillStyle = color;
        context.fillRect(Math.round(x), Math.round(y), Math.round(across), Math.round(down));
      };
      const SKY = ['#0c1533', '#13204a', '#1f2f62', '#33437c', '#565a92', '#8a6f9e', '#c188a0', '#eaa596', '#f8c594', '#fbdca4'];
      const base = Math.round(h * 0.9);
      for (let y = 0; y < base; y += 1) {
        const band = (y / base) * SKY.length;
        const index = Math.floor(band);
        put(SKY[index], 0, y, w);
        // The last quarter of each band is dithered into the next.
        if (band - index > 0.75 && SKY[index + 1]) {
          for (let x = y % 2; x < w; x += 2) put(SKY[index + 1], x, y);
        }
      }
      for (let i = 0; i < (w * h) / 700; i += 1) {
        put(i % 4 ? '#7884b4' : '#fff', Math.random() * w, Math.random() * h * 0.4);
      }
      const center = Math.round(w * 0.5);
      const half = Math.min(w * 0.75, h * 1.15);
      const top = Math.round(h * 0.36);
      const sun = Math.round(Math.min(w, h) * 0.13);
      for (let y = -sun; y <= sun; y += 1) {
        const reach = Math.round(Math.sqrt(sun * sun - y * y));
        put('#e8402c', center - half * 0.46 - reach, h * 0.52 + y, reach * 2);
      }
      let ridgeSnow = top;
      for (let x = 0; x < w; x += 1) {
        const across = (x - center) / half;
        const slope = Math.max(0, 1 - Math.max(0, Math.abs(across) - 0.045) / 0.955) ** 2.3;
        const peak = Math.round(base - (base - top) * slope) + (Math.abs(across) < 0.045 ? (x >> 1) % 2 : 0);
        // Snow runs down the gullies in points.
        const gully = Math.abs((((x - center) / half) * 19) % 2) - 1;
        const snow = top + (base - top) * (0.2 + 0.13 * Math.abs(gully) + 0.03 * ((x * 7) % 3));
        const lit = across < 0;
        if (x === Math.round(center)) ridgeSnow = snow;
        if (peak < base) put(lit ? '#4a5590' : '#333c70', x, peak, 1, base - peak);
        if (peak < snow) put(lit ? '#fff' : '#b9bfe0', x, peak, 1, snow - peak);
      }
      // The ridge between the sunlit side and the shaded one wanders on its way down.
      for (let y = top + 3; y < base; y += 1) {
        const wander = Math.round((2 + ((y - top) / (base - top)) * 7) * Math.sin(y / 9 + Math.sin(y / 4)));
        const colors = y < ridgeSnow ? ['#fff', '#b9bfe0'] : ['#4a5590', '#333c70'];
        if (wander) put(colors[wander > 0 ? 0 : 1], center + Math.min(0, wander), y, Math.abs(wander));
      }
      // The lake, with a little of the sky in it.
      put('#3a4680', 0, base, w, h - base);
      for (let y = base + 2; y < h; y += 3) {
        for (let x = (y * 13) % 17; x < w; x += 17 + (y % 5)) put('#7d7fb0', x, y, 6);
      }
      [[-0.05, 0.7, 0.42], [0.6, 0.64, 0.5], [0.24, 0.8, 0.46], [0.78, 0.83, 0.35], [-0.12, 0.88, 0.32]].forEach(([left, y, wide]) => {
        const thick = Math.max(3, Math.round(h * 0.012));
        [[0, 0, 1], [0.12, 1, 0.7], [-0.08, -1, 0.55]].forEach(([shift, row, part]) => {
          const x = w * (left + shift * wide);
          const length = w * wide * part;
          put('#fbe6c4', x + 1, h * y + row * thick, length - 2, thick);
          put('#fbe6c4', x, h * y + row * thick + 1, length, thick - 2);
        });
      });
      return canvas;
    }

    const frameSvg = (grid, frame) => `<g data-frame="${frame}">${gridSvg(grid)}</g>`;
    // Drawn the first time the screensaver starts, to keep it off the page load.
    let kinds = null;
    function drawKinds() {
      return [
        { draw: hawk, share: 0.35, flap: [0, 1, 2, 1], frameMs: 190, speed: [70, 100], bob: 12 },
        { draw: eggplant, share: 0.65, flap: [0, 1, 2, 1], frameMs: 140, speed: [45, 80], bob: 10 },
      ].map((kind) => {
        const frames = [0, 1, 2].map(kind.draw);
        const [rows, columns] = [frames[0].length, frames[0][0].length];
        return {
          ...kind,
          width: columns * PIXEL,
          height: rows * PIXEL,
          svg: `<svg viewBox="0 0 ${columns} ${rows}" width="${columns * PIXEL}" height="${rows * PIXEL}" shape-rendering="crispEdges">${frames.map(frameSvg).join('')}</svg>`,
        };
      });
    }

    const STEPS = [0.5, 0.75, 1, 1.5, 2];
    const options = { speed: 2, density: 2 };
    try {
      const saved = JSON.parse(localStorage.getItem('first-dream') || '{}');
      ['speed', 'density'].forEach((key) => {
        if (Number.isInteger(saved[key]) && saved[key] >= 0 && saved[key] < STEPS.length) options[key] = saved[key];
      });
    } catch (error) {}
    const random = (min, max) => min + Math.random() * (max - min);

    function start() {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const speed = STEPS[options.speed];
      const total = Math.min(11, Math.max(4, (width * height) / 130000)) * STEPS[options.density];
      kinds ??= drawKinds();
      const screen = document.createElement('div');
      screen.className = 'screensaver first-dream-screen';
      screen.setAttribute('aria-hidden', 'true');
      screen.append(drawFuji(width, height));

      const sprites = kinds.flatMap((kind) => Array.from({ length: Math.max(1, Math.round(total * kind.share)) }, () => {
        const el = document.createElement('div');
        el.className = 'screensaver-sprite';
        el.innerHTML = kind.svg;
        el.dataset.frame = '0';
        return {
          el, kind, x: random(0, width), y: random(-kind.height, height),
          speed: random(...kind.speed) * speed, phase: random(0, 1000), frame: -1,
        };
      }));
      sprites.sort(() => Math.random() - 0.5).forEach((sprite) => screen.append(sprite.el));
      document.body.append(screen);
      requestAnimationFrame(() => screen.classList.add('is-on'));

      let last = performance.now();
      let raf = 0;
      const tick = (now) => {
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        sprites.forEach((sprite) => {
          const { kind } = sprite;
          sprite.x -= sprite.speed * dt;
          sprite.y += sprite.speed * SLOPE * dt;
          if (sprite.x < -kind.width || sprite.y > height) {
            const above = Math.random() < width / (width + height);
            sprite.x = above ? random(0, width + kind.width) : width + random(0, 80);
            sprite.y = above ? -kind.height - random(0, 80) : random(-kind.height, height * 0.65);
          }
          const bob = Math.sin((now + sprite.phase) / 350) * kind.bob;
          sprite.el.style.transform = `translate3d(${sprite.x.toFixed(2)}px, ${(sprite.y + bob).toFixed(2)}px, 0)`;
          const beat = Math.floor(((now + sprite.phase) * Math.sqrt(speed)) / kind.frameMs);
          const frame = kind.flap[beat % kind.flap.length];
          if (frame !== sprite.frame) {
            sprite.frame = frame;
            sprite.el.dataset.frame = String(frame);
          }
        });
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => {
        cancelAnimationFrame(raf);
        screen.classList.remove('is-on');
        setTimeout(() => screen.remove(), 300);
      };
    }

    // After Hours (tokyo-night.js) runs the idle timer, the Sleep Now corner and the desk accessory.
    window.afterHoursModules = [...(window.afterHoursModules || []), {
      id: 'first-dream',
      season: `hatsumode-${year}`,
      name: ['First Dream', '初夢'],
      preview: `<svg viewBox="0 0 56 48" shape-rendering="crispEdges">${gridSvg(eggplant(1))}</svg>`,
      settings: [
        { option: 'speed', label: ['Speed', '速さ'], steps: STEPS.length },
        { option: 'density', label: ['Density', '数'], steps: STEPS.length },
      ],
      options,
      save() {
        try {
          localStorage.setItem('first-dream', JSON.stringify(options));
        } catch (error) {}
      },
      start,
    }];
  }

  // Kagami Mochi Balloon Help. Seasonal entries go before index.js's own list so they win clashes.
  function setUpBalloonHelp() {
    const DREAM = '[data-module="first-dream"]';
    window.hatsumodeBalloonHelp = {
      help: [
        ['.desk-accessory .close-box', 'Close box. Puts this desk accessory away until you reload. A clean desk is good luck for the new year.', 'クローズボックス。再読み込みするまで、このデスクアクセサリをしまいます。大掃除は新年を迎える準備です。'],
        ['.clock-widget .close-box', 'Close box. Still doesn’t work. FB1984 has been carried over to next year.', 'クローズボックス。まだ効きません。FB1984は来年に持ち越しです。'],
        ['.stack-visitor-counter', 'Everyone who has visited this page. Meiji Shrine gets about three million over New Year’s. We’re getting there.', 'このページを訪れた人の数。明治神宮の初詣は約300万人。追いつく日も近いはずです。'],
        ['.balloon-help-toggle', 'Balloon Help, New Year’s edition. While this is checked, a stack of mochi explains whatever you point at. Please don’t eat it before January 11.', 'バルーンヘルプ、お正月版。チェックしている間、指したものを鏡餅が説明します。鏡開きまでは食べないでください。'],
        ['.shrine-icon', 'A torii, the gate to a shrine. Bow before you go through, and keep to the side. The middle of the path is for the gods.', '鳥居。くぐる前に一礼を。参道の真ん中は神様の通り道なので、端を歩きましょう。'],
        ['.shrine-status', 'Counted in Tokyo time. The first shrine visit of the new year is called hatsumode.', '東京の時刻で数えています。'],
        ['.shrine-button', 'An omikuji, a paper fortune. If it’s bad, tie it to the rack and leave it there. Drawing again until you like it is not traditional, but nobody’s looking.', 'おみくじ。凶が出たら、結んで置いていきましょう。いいのが出るまで引き直すのは作法ではありませんが、誰も見ていません。'],
        [`.tokyo-night${DREAM} .after-dark-module, .after-dark-module-option${DREAM}`, 'First Dream. The luckiest things to see in the first dream of the year are Mt. Fuji, a hawk, and an eggplant. Leave this Mac alone for 45 seconds and it dreams of all three.', '初夢。一富士、二鷹、三茄子。このMacを45秒放っておくと、三つとも夢に見ます。'],
        [`.after-dark-setting${DREAM}:has([data-option="speed"])`, 'How quickly the hawks and eggplants fly.', '鷹と茄子の飛ぶ速さ。'],
        [`.after-dark-setting${DREAM}:has([data-option="density"])`, 'How many hawks and eggplants are in the dream at once.', '一度に夢に出てくる鷹と茄子の数。'],
        [`.tokyo-night${DREAM} .after-dark-sleep`, 'Starts dreaming now. So does moving the pointer into the bottom-left corner.', '今すぐ夢を見始めます。ポインタを画面の左下隅に動かしても始まります。'],
      ],
      prisoner: [
        'Help! We’re being held prisoner in a mochi factory! It’s very sticky in here!\n—The Blue Meanies',
        '助けて！餅つき工場に閉じ込められています！べたべたです！\n—ブルー・ミーニーズ',
      ],
      shape: {
        reach: { x: -7, y: 12 },
        fit(balloon) {
          balloon.style.paddingTop = '52px';
        },
        svg: mochiSvg,
      },
    };
  }

  // Kagami mochi: the text is the bottom cake, with a smaller one and a bitter orange stacked on top.
  function mochiSvg(width, height, tip, below, flip) {
    const center = width / 2;
    const bodyTop = 44;
    const x = flip ? width - tip.x : tip.x;
    const edge = below ? bodyTop + 3 : height - 2;
    const anchor = 22;
    const dx = x - anchor;
    const dy = tip.y - edge;
    const distance = Math.hypot(dx, dy) || 1;
    const travel = Math.min(30, distance) / distance;
    const shapes = `
      <path d="M${anchor - 4} ${edge}L${anchor + dx * travel} ${edge + dy * travel}L${anchor + 4} ${edge}Z"/>
      <rect y="${bodyTop}" width="${width}" height="${height - bodyTop}" rx="17"/>`;
    const cake = `<rect x="${center - 30}" y="21" width="60" height="26" rx="13"/>`;
    return `
      <g${flip ? ` transform="translate(${width} 0) scale(-1 1)"` : ''}>
        <g class="help-balloon-outline">${shapes}</g>
        <g class="help-balloon-fill">${shapes}</g>
        <g class="help-balloon-outline">${cake}</g>
        <g class="help-balloon-fill">${cake}</g>
        <g class="hatsumode-balloon-orange">
          <circle cx="${center}" cy="13" r="9.5"/>
          <path d="M${center} 4q4 -7 12 -4q-3 6 -12 4z"/>
        </g>
        <g class="hatsumode-balloon-face">
          <circle cx="${center - 8}" cy="33" r="2"/>
          <circle cx="${center + 8}" cy="33" r="2"/>
          <path d="M${center - 4} 37q4 4 8 0"/>
        </g>
      </g>`;
  }

  // Happy Mac boots normally, then dresses as kagami mochi: an orange on top and a sacred rope.
  function setUpBoot() {
    if (!root.classList.contains('hatsumode-boot')) return;
    const grid = makeGrid(22, 31);
    const orange = makeGrid(22, 31);
    const rope = makeGrid(22, 31);
    [[0, 8, 22, 14], [9, 22, 4, 5], [1, 26, 20, 5]].forEach((part) => rect(grid, ...part, 'M'));
    rect(grid, 3, 10, 16, 10, 'K');
    [[7, 13, 1, 2], [14, 13, 1, 2], [6, 17, 2, 1], [8, 18, 6, 1], [14, 17, 2, 1]].forEach((part) => rect(grid, ...part, 'M'));
    [[8, 1, 6], [7, 2, 8], [6, 3, 10], [6, 4, 10], [6, 5, 10], [7, 6, 8], [8, 7, 6]].forEach(([x, y, width]) => {
      rect(orange, x, y, width, 1, 'O');
      rect(orange, x + width - 3, y, 3, 1, 'o');
    });
    rect(orange, 11, 0, 4, 1, 'G');
    rect(orange, 11, 1, 2, 1, 'g');
    for (let x = 0; x < 22; x += 1) {
      rect(rope, x, 20, 1, 3, 's');
      rope[20 + (x % 3)][x] = 'z';
    }
    [3, 10, 17].forEach((x) => {
      rect(rope, x, 23, 2, 2, 'W');
      rect(rope, x + 1, 25, 2, 2, 'W');
      rect(rope, x, 27, 2, 2, 'W');
      // A shadow, so the white paper shows against the white case.
      [[x + 2, 23], [x + 3, 25], [x + 2, 27]].forEach(([edge, y]) => rect(rope, edge, y, 1, 2, 'k'));
    });

    let japanese = (navigator.languages?.[0] || navigator.language || '').toLowerCase().startsWith('ja');
    try {
      const saved = localStorage.getItem('site-language');
      if (saved) japanese = saved === 'ja';
    } catch (error) {}
    const greeting = isNewYear()
      ? ['00000101', 'HAPPY NEW YEAR!', 'あけましておめでとう']
      : ['00001231', 'SEE YOU NEXT YEAR!', 'よいお年を'];
    const screen = document.createElement('div');
    screen.className = 'happy-mac-screen hatsumode-mac-screen';
    screen.setAttribute('aria-hidden', 'true');
    screen.innerHTML = `
      <div class="happy-mac-stage">
        <svg class="happy-mac-icon" viewBox="0 0 22 31" width="88" height="124" shape-rendering="crispEdges">
          ${gridSvg(grid)}
          <g class="happy-mac-costume">${gridSvg(rope)}</g>
          <g class="happy-mac-hat">${gridSvg(orange)}</g>
        </svg>
      </div>
      <div class="happy-mac-code">${greeting[0]}<br>${greeting[japanese ? 2 : 1]}</div>`;
    document.body.prepend(screen);

    const timers = [];
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    let finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      screen.classList.add('is-leaving');
      root.classList.remove('hatsumode-boot');
      setTimeout(() => screen.remove(), 450);
      try {
        localStorage.setItem('hatsumode-happy-mac', String(year));
      } catch (error) {}
      window.removeEventListener('keydown', finish);
    }
    at(350, () => screen.classList.add('is-dressed'));
    at(850, () => screen.classList.add('is-lit'));
    at(1400, () => screen.classList.add('is-rising'));
    at(2350, finish);
    screen.addEventListener('click', finish);
    window.addEventListener('keydown', finish);
  }

  setUpPetals();
  setUpRope();
  setUpShrine();
  setUpScreensaver();
  setUpBalloonHelp();
  setUpBoot();
})();
