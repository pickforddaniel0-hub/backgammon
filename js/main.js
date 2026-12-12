/* =========================================================
 *  Backgammon — user interface
 * ========================================================= */
(function () {
  'use strict';
  const E = Engine, AI = BackgammonAI, S = Sound;

  // logical board coordinates (viewBox)
  const W = 1100, H = 720, D = 60;
  const FACES = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };

  const $ = (s) => document.querySelector(s);
  const fa = (n) => Number(n).toLocaleString('en-US');
  const rand6 = () => 1 + Math.floor(Math.random() * 6);
  // optional queue of preset dice (used by demo / recording scripts)
  const presetDice = [];
  const nextPair = () => presetDice.length ? presetDice.shift() : [rand6(), rand6()];

  const board = $('#board'), layer = $('#checkers'), marksEl = $('#marks');
  const ui = { w: $('#uiW'), b: $('#uiB') };

  // ---------- saved settings ----------
  const settings = Object.assign(
    { mode: 'ai', sound: true, theme: 'classic', score: { w: 0, b: 0 } },
    JSON.parse(localStorage.getItem('nard-settings') || '{}')
  );
  const save = () => localStorage.setItem('nard-settings', JSON.stringify(settings));

  let G = null;           // game state
  let V = null;           // visual checker stacks (ids)
  const els = {};         // id → element
  let nextId = 0;

  const isHuman = (c) => settings.mode === 'pvp' || c === 'w';
  const name = (c) => settings.mode === 'ai' ? (c === 'w' ? 'You' : 'Computer') : (c === 'w' ? 'White' : 'Black');
  const remaining = () => G.dice.filter((d, i) => !G.used[i]);

  /** delayed call that is cancelled when a new game starts */
  function later(fn, ms) {
    const g = G;
    return setTimeout(() => { if (G === g) fn(); }, ms);
  }

  // ---------- board geometry ----------
  function pointX(i) {
    if (i <= 5) return 530 + (5 - i) * 70 + 35;
    if (i <= 11) return 30 + (11 - i) * 70 + 35;
    if (i <= 17) return 30 + (i - 12) * 70 + 35;
    return 530 + (i - 18) * 70 + 35;
  }
  function stackY(i, k, n) {
    const step = n > 5 ? (300 - D) / (n - 1) : D;
    const off = D / 2 + k * step;
    return i >= 12 ? 30 + off : 690 - off;
  }

  // ---------- board SVG ----------
  function buildBoardSVG() {
    const tris = [], nums = [];
    for (let i = 0; i < 24; i++) {
      const x = pointX(i) - 35, top = i >= 12;
      const base = top ? 30 : 690, tip = top ? 300 : 420;
      const f = (i % 2 === 0 ? 'A' : 'B') + (top ? 't' : 'b');
      tris.push(`<polygon points="${x + 4},${base} ${x + 66},${base} ${x + 35},${tip}" fill="url(#tri${f})" style="stroke:rgba(0,0,0,.35);stroke-width:1"/>`);
      tris.push(`<polygon points="${x + 14},${base} ${x + 56},${base} ${x + 35},${top ? tip - 40 : tip + 40}" fill="rgba(255,255,255,.06)"/>`);
      nums.push(`<text x="${x + 35}" y="${top ? 21 : 711}" class="pnum" style="fill:var(--gold)">${fa(i + 1)}</text>`);
    }
    const star = [];
    for (let k = 0; k < 16; k++) {
      const a = (Math.PI / 8) * k - Math.PI / 2, r = k % 2 ? 11 : 25;
      star.push((Math.cos(a) * r).toFixed(1) + ',' + (Math.sin(a) * r).toFixed(1));
    }
    const grad = (id, a, b, vertical, flip) =>
      `<linearGradient id="${id}" x1="0" y1="${flip ? 0 : 1}" x2="0" y2="${flip ? 1 : 0}"><stop offset="0" style="stop-color:var(${a})"/><stop offset="1" style="stop-color:var(${b})"/></linearGradient>`;

    $('#boardSvg').innerHTML = `
      <defs>
        <linearGradient id="wood" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color:var(--frame1)"/>
          <stop offset=".5" style="stop-color:var(--frame2)"/>
          <stop offset="1" style="stop-color:var(--frame1)"/>
        </linearGradient>
        <pattern id="grain" width="300" height="14" patternUnits="userSpaceOnUse">
          <path d="M0 7 Q 75 2 150 7 T 300 7" stroke="rgba(0,0,0,.28)" stroke-width="1.3" fill="none"/>
          <path d="M0 12 Q 90 9 160 12 T 300 11" stroke="rgba(255,255,255,.05)" stroke-width="1" fill="none"/>
        </pattern>
        <radialGradient id="felt" cx=".5" cy=".5" r=".8">
          <stop offset="0" style="stop-color:var(--felt1)"/>
          <stop offset="1" style="stop-color:var(--felt2)"/>
        </radialGradient>
        <pattern id="feltTex" width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".7" fill="rgba(255,255,255,.05)"/>
          <circle cx="3.5" cy="3.5" r=".6" fill="rgba(0,0,0,.12)"/>
        </pattern>
        <linearGradient id="vign" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="rgba(0,0,0,.45)"/>
          <stop offset=".12" stop-color="rgba(0,0,0,0)"/>
          <stop offset=".88" stop-color="rgba(0,0,0,0)"/>
          <stop offset="1" stop-color="rgba(0,0,0,.45)"/>
        </linearGradient>
        ${grad('triAb', '--tri-a1', '--tri-a2', true, false)}
        ${grad('triAt', '--tri-a1', '--tri-a2', true, true)}
        ${grad('triBb', '--tri-b1', '--tri-b2', true, false)}
        ${grad('triBt', '--tri-b1', '--tri-b2', true, true)}
      </defs>
      <rect width="1100" height="720" rx="22" fill="url(#wood)"/>
      <rect width="1100" height="720" rx="22" fill="url(#grain)"/>
      <rect x="5" y="5" width="1090" height="710" rx="18" fill="none" style="stroke:var(--gold);stroke-opacity:.55;stroke-width:2"/>

      <rect x="30" y="30" width="420" height="660" fill="url(#felt)"/>
      <rect x="530" y="30" width="420" height="660" fill="url(#felt)"/>
      <rect x="30" y="30" width="420" height="660" fill="url(#feltTex)"/>
      <rect x="530" y="30" width="420" height="660" fill="url(#feltTex)"/>
      ${tris.join('')}
      <rect x="30" y="30" width="420" height="660" fill="url(#vign)"/>
      <rect x="530" y="30" width="420" height="660" fill="url(#vign)"/>
      <rect x="28" y="28" width="424" height="664" fill="none" style="stroke:var(--gold);stroke-width:3"/>
      <rect x="528" y="28" width="424" height="664" fill="none" style="stroke:var(--gold);stroke-width:3"/>

      <line x1="490" y1="40" x2="490" y2="320" style="stroke:var(--gold);stroke-opacity:.25;stroke-width:2;stroke-dasharray:2 8"/>
      <line x1="490" y1="400" x2="490" y2="680" style="stroke:var(--gold);stroke-opacity:.25;stroke-width:2;stroke-dasharray:2 8"/>
      <g transform="translate(490 360)">
        <circle r="34" fill="rgba(0,0,0,.25)" style="stroke:var(--gold);stroke-width:2"/>
        <circle r="28" fill="none" style="stroke:var(--gold);stroke-opacity:.5;stroke-width:1"/>
        <polygon points="${star.join(' ')}" style="fill:var(--gold);opacity:.85"/>
        <circle r="5" style="fill:var(--frame2)"/>
      </g>

      <rect x="975" y="30" width="90" height="660" rx="10" style="fill:var(--tray)"/>
      <rect x="975" y="30" width="90" height="660" rx="10" fill="url(#vign)"/>
      <rect x="975" y="30" width="90" height="660" rx="10" fill="none" style="stroke:var(--gold);stroke-width:2.5"/>
      <line x1="985" y1="360" x2="1055" y2="360" style="stroke:var(--gold);stroke-opacity:.6;stroke-width:2"/>
      ${nums.join('')}
    `;
  }

  // ---------- checkers ----------
  function place(el, x, y, w, h, z) {
    el.style.left = ((x - w / 2) / W) * 100 + '%';
    el.style.top = ((y - h / 2) / H) * 100 + '%';
    el.style.width = (w / W) * 100 + '%';
    el.style.height = (h / H) * 100 + '%';
    if (z != null) el.style.zIndex = z;
  }
  const colorOf = (id) => (els[id].classList.contains('w') ? 'w' : 'b');

  function buildCheckers(intro) {
    layer.innerHTML = '';
    for (const k in els) delete els[k];
    V = { pts: Array.from({ length: 24 }, () => []), bar: { w: [], b: [] }, off: { w: [], b: [] } };
    const add = (c, stack, count) => {
      for (let k = 0; k < count; k++) {
        const id = nextId++;
        const el = document.createElement('div');
        el.className = 'checker ' + c;
        el.innerHTML = '<span class="cnt"></span>';
        layer.appendChild(el);
        els[id] = el;
        stack.push(id);
      }
    };
    G.pos.pts.forEach((v, i) => add(v > 0 ? 'w' : 'b', V.pts[i], Math.abs(v)));
    ['w', 'b'].forEach((c) => { add(c, V.bar[c], G.pos.bar[c]); add(c, V.off[c], G.pos.off[c]); });
    if (!intro) { board.classList.add('no-anim'); layout(); void board.offsetWidth; board.classList.remove('no-anim'); return; }

    // intro animation: checkers fly from the tray to their points
    board.classList.add('no-anim');
    let n = { w: 0, b: 0 };
    V.pts.flat().forEach((id) => {
      const c = colorOf(id), k = n[c]++;
      place(els[id], 1020, c === 'w' ? 678 - k * 18 : 42 + k * 18, 80, 16, 10 + k);
      els[id].classList.add('borne');
    });
    void board.offsetWidth;
    board.classList.remove('no-anim');
    let order = 0;
    V.pts.forEach((st) => st.forEach((id) => { els[id].style.transitionDelay = (order++ * 35) + 'ms'; }));
    later(() => {
      layout();
      later(() => Object.values(els).forEach((el) => (el.style.transitionDelay = '')), 1800);
    }, 60);
  }

  function layout() {
    for (let i = 0; i < 24; i++) {
      const st = V.pts[i], n = st.length;
      st.forEach((id, k) => {
        const el = els[id];
        el.classList.remove('borne');
        place(el, pointX(i), stackY(i, k, n), D, D, 10 + k);
        el.firstChild.textContent = k === n - 1 && n > 5 ? fa(n) : '';
      });
    }
    ['w', 'b'].forEach((c) => {
      const st = V.bar[c], n = st.length;
      const step = n > 1 ? Math.min(D * 0.85, 230 / (n - 1)) : 0;
      st.forEach((id, k) => {
        const el = els[id];
        el.classList.remove('borne');
        place(el, 490, c === 'w' ? 425 + k * step : 295 - k * step, D, D, 10 + k);
        el.firstChild.textContent = '';
      });
      V.off[c].forEach((id, k) => {
        const el = els[id];
        el.classList.add('borne');
        place(el, 1020, c === 'w' ? 678 - k * 18 : 42 + k * 18, 80, 16, 10 + k);
        el.firstChild.textContent = '';
      });
    });
  }

  const cloneV = () => ({
    pts: V.pts.map((a) => a.slice()),
    bar: { w: V.bar.w.slice(), b: V.bar.b.slice() },
    off: { w: V.off.w.slice(), b: V.off.b.slice() },
  });

  function topId(src, c) {
    const st = src === 'bar' ? V.bar[c] : V.pts[src];
    return st.length ? st[st.length - 1] : null;
  }

  // ---------- dice ----------
  function makeDie(v, dark) {
    const d = document.createElement('div');
    d.className = 'die' + (dark ? ' dark' : '');
    for (let i = 1; i <= 9; i++) d.appendChild(document.createElement('span'));
    setFace(d, v);
    return d;
  }
  function setFace(d, v) {
    [...d.children].forEach((s, i) => s.classList.toggle('on', FACES[v].includes(i + 1)));
  }

  function animateDice(list, done) {
    const all = [];
    list.forEach(({ c, n }) => {
      const box = ui[c].querySelector('.dice');
      ui[c].querySelector('.actions').innerHTML = '';
      box.innerHTML = '';
      for (let i = 0; i < n; i++) {
        const d = makeDie(rand6(), c === 'b');
        d.classList.add('rolling');
        d.style.animationDelay = i * 70 + 'ms';
        box.appendChild(d);
        all.push(d);
      }
    });
    const iv = setInterval(() => all.forEach((d) => setFace(d, rand6())), 80);
    setTimeout(() => clearInterval(iv), 760);
    later(done, 780);
  }

  // ---------- rendering ----------
  function renderSideUI() {
    if (G.phase === 'rolling' || G.phase === 'opening-roll') return;
    ['w', 'b'].forEach((c) => {
      const box = ui[c].querySelector('.dice'), act = ui[c].querySelector('.actions');
      box.innerHTML = '';
      let a = '';
      if (G.phase === 'opening-show' && G.openDice) {
        box.appendChild(makeDie(G.openDice[c], c === 'b'));
      } else if (G.turn === c) {
        if (G.dice.length && ['move', 'done', 'ai', 'nomove'].includes(G.phase)) {
          G.dice.forEach((v, i) => {
            const d = makeDie(v, c === 'b');
            if (G.dice.length === 4) d.classList.add('small');
            if (G.used[i]) d.classList.add('used');
            d.style.animation = 'none';
            box.appendChild(d);
          });
        }
        if (isHuman(c)) {
          if (G.phase === 'roll') a = `<button class="btn-roll" data-act="roll">🎲 Roll Dice</button>`;
          else if (G.phase === 'done') a = `<button class="btn-ok" data-act="confirm">✓ Confirm</button><button class="btn-ghost" data-act="undo">↶ Undo</button>`;
          else if (G.phase === 'move' && G.undo.length) a = `<button class="btn-ghost" data-act="undo">↶ Undo</button>`;
        }
      }
      act.innerHTML = a;
    });
    $('#centerCard').classList.toggle('show', G.phase === 'opening');
  }

  function renderMarks() {
    marksEl.innerHTML = '';
    layer.querySelectorAll('.can-move,.selected').forEach((e) => e.classList.remove('can-move', 'selected'));
    if (G.phase !== 'move' || !isHuman(G.turn)) return;
    const c = G.turn;
    new Set(G.legal.map((m) => m.from)).forEach((s) => {
      const id = topId(s, c);
      if (id != null) els[id].classList.add(s === G.selected ? 'selected' : 'can-move');
    });
    if (G.selected === null) return;
    const dests = [...new Set(G.legal.filter((m) => m.from === G.selected).map((m) => m.to))];
    dests.forEach((t) => {
      const mk = document.createElement('div');
      mk.className = 'mark';
      if (t === 'off') {
        mk.classList.add('off-mark');
        place(mk, 1020, c === 'w' ? 525 : 195, 84, 320, 5);
      } else {
        const st = V.pts[t];
        const ownStack = !st.length || colorOf(st[0]) === c;
        if (!ownStack) mk.classList.add('hit');
        const k = ownStack ? st.length : 0, n = ownStack ? st.length + 1 : 1;
        place(mk, pointX(t), stackY(t, k, Math.max(n, st.length)), D, D, 5);
      }
      if (G.hintTo !== undefined && G.hintTo === t) mk.classList.add('hint');
      marksEl.appendChild(mk);
    });
  }

  function renderPanel() {
    ['w', 'b'].forEach((c) => {
      const el = c === 'w' ? $('#pW') : $('#pB');
      el.querySelector('.name').textContent = name(c);
      el.querySelector('.pip').textContent = fa(E.pip(G.pos, c));
      el.querySelector('.offc').textContent = fa(G.pos.off[c]);
      el.querySelector('.progress i').style.width = (G.pos.off[c] / 15) * 100 + '%';
      el.querySelector('.score').textContent = fa(settings.score[c]);
      el.classList.toggle('active', !!G.turn && G.phase !== 'over' && G.turn === c);
    });
    document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('active', b.dataset.mode === settings.mode));
    $('#btnSound').textContent = settings.sound ? '🔊 Sound' : '🔇 Muted';
    const canAct = G.turn && isHuman(G.turn);
    $('#btnUndo').disabled = !(canAct && ['move', 'done'].includes(G.phase) && G.undo.length);
    $('#btnHint').disabled = !(canAct && G.phase === 'move');

    const st = {
      opening: 'Roll to decide who goes first 🎲',
      'opening-roll': 'Rolling...',
      'opening-show': 'Deciding who starts...',
      roll: isHuman(G.turn) ? `${G.turn && settings.mode === 'ai' ? 'Your' : name(G.turn) + "'s"} turn — roll the dice (Space)` : 'Computer is rolling...',
      rolling: 'Dice are rolling...',
      move: 'Pick a checker, then click a target (click again = auto move)',
      done: 'Moves done — confirm your turn ✓',
      nomove: 'No legal moves!',
      ai: 'Computer is thinking... 🤖',
      over: 'Game over 🏆',
    }[G.phase];
    $('#status').textContent = st || '';

    $('#log').innerHTML = G.log.map((l) =>
      `<li><span class="dot ${l.p}"></span><span class="dc">${fa(l.dice[0])}-${fa(l.dice[1])}</span><span class="mv">${l.moves.length ? l.moves.join('  ') : '—'}</span></li>`
    ).join('');
  }

  function renderAll() {
    renderSideUI();
    renderMarks();
    renderPanel();
  }

  let toastTimer;
  function toast(msg, ms = 1800) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  // ---------- game flow ----------
  function newGame() {
    G = {
      pos: E.initialPosition(), turn: null, dice: [], used: [], phase: 'opening',
      legal: [], selected: null, undo: [], log: [], curMoves: [], openDice: null,
    };
    $('#modal').classList.remove('show');
    buildCheckers(true);
    renderAll();
  }

  function openingRoll() {
    if (G.phase !== 'opening') return;
    G.phase = 'opening-roll';
    $('#centerCard').classList.remove('show');
    renderPanel();
    S.dice();
    const [a, b] = nextPair();
    animateDice([{ c: 'w', n: 1 }, { c: 'b', n: 1 }], () => {
      G.openDice = { w: a, b };
      G.phase = 'opening-show';
      renderAll();
      if (a === b) {
        toast("It's a tie! Roll again");
        later(() => { G.phase = 'opening'; G.openDice = null; renderAll(); }, 1400);
        return;
      }
      const s = a > b ? 'w' : 'b';
      toast(`${name(s)} ${s === 'w' && settings.mode === 'ai' ? 'go' : 'goes'} first! (${fa(a)} vs ${fa(b)})`);
      later(() => {
        G.turn = s; G.openDice = null;
        G.dice = s === 'w' ? [a, b] : [b, a];
        G.used = [false, false];
        startMoves();
      }, 1500);
    });
  }

  function roll() {
    if (G.phase !== 'roll') return;
    G.phase = 'rolling';
    renderAll();
    S.dice();
    const [a, b] = nextPair();
    animateDice([{ c: G.turn, n: 2 }], () => {
      G.dice = a === b ? [a, a, a, a] : [a, b];
      G.used = G.dice.map(() => false);
      if (a === b) toast(`Double ${fa(a)}s! Four moves 🔥`, 1400);
      startMoves();
    });
  }

  function refreshLegal() {
    G.legal = E.legalMoves(G.pos, G.turn, remaining());
    G.hintTo = undefined;
  }
  function autoSelectBar() {
    G.selected = G.legal.some((m) => m.from === 'bar') ? 'bar' : null;
  }

  function startMoves() {
    G.phase = 'move';
    G.selected = null;
    refreshLegal();
    if (!isHuman(G.turn)) { G.phase = 'ai'; renderAll(); aiPlay(); return; }
    if (!G.legal.length) {
      G.phase = 'nomove';
      renderAll();
      toast('No legal moves — turn passes');
      later(endTurn, 1800);
      return;
    }
    autoSelectBar();
    renderAll();
  }

  function fmtPoint(x, p) {
    if (x === 'bar') return 'bar';
    if (x === 'off') return 'off';
    return fa(p === 'w' ? x + 1 : 24 - x);
  }
  const fmtMove = (m, p, hit) => `${fmtPoint(m.from, p)}/${fmtPoint(m.to, p)}${hit ? '*' : ''}`;

  function doMove(m) {
    const p = G.turn, o = E.opp(p);
    G.undo.push({ pos: E.clone(G.pos), V: cloneV(), used: G.used.slice(), cm: G.curMoves.slice() });
    const r = E.applyMove(G.pos, p, m);
    G.pos = r.pos;
    const di = G.dice.findIndex((d, i) => !G.used[i] && d === m.die);
    G.used[di] = true;

    const src = m.from === 'bar' ? V.bar[p] : V.pts[m.from];
    const id = src.pop();
    if (r.hit) {
      const hid = V.pts[m.to].pop();
      V.bar[o].push(hid);
      els[hid].classList.add('flash');
      later(() => els[hid] && els[hid].classList.remove('flash'), 1300);
    }
    (m.to === 'off' ? V.off[p] : V.pts[m.to]).push(id);
    layout();
    const el = els[id];
    el.classList.add('moving');
    el.style.zIndex = 500;
    later(() => { el.classList.remove('moving'); layout(); }, 560);
    later(() => (r.hit ? S.hit() : S.checker()), 380);
    if (r.hit) later(() => toast(p === 'w' && settings.mode === 'ai' ? 'Hit! 💥' : 'Checker hit! 💥', 1200), 300);

    G.curMoves.push(fmtMove(m, p, r.hit));
    G.selected = null;

    if (G.pos.off[p] === 15) { later(() => gameOver(p), 650); G.phase = 'over'; renderAll(); return; }

    refreshLegal();
    if (isHuman(p)) {
      if (!G.legal.length) G.phase = 'done';
      else autoSelectBar();
    }
    renderAll();
  }

  function endTurn() {
    if (G.phase === 'over') return;
    G.log.unshift({ p: G.turn, dice: G.dice.slice(0, 2), moves: G.curMoves.slice() });
    G.curMoves = [];
    G.turn = E.opp(G.turn);
    G.dice = []; G.used = []; G.undo = []; G.legal = []; G.selected = null;
    G.phase = 'roll';
    renderAll();
    if (!isHuman(G.turn)) later(roll, 650);
  }

  function undo() {
    if (!G.turn || !isHuman(G.turn) || !G.undo.length || !['move', 'done'].includes(G.phase)) return;
    const s = G.undo.pop();
    G.pos = s.pos; V = s.V; G.used = s.used; G.curMoves = s.cm;
    G.phase = 'move';
    refreshLegal();
    autoSelectBar();
    layout();
    renderAll();
    S.click();
  }

  function aiPlay() {
    const seq = AI.choose(G.pos, G.turn, remaining());
    if (!seq.length) {
      toast('Computer has no legal moves');
      later(endTurn, 1600);
      return;
    }
    let i = 0;
    const step = () => {
      if (G.phase === 'over') return;
      if (i >= seq.length) { later(endTurn, 700); return; }
      doMove(seq[i++]);
      later(step, 780);
    };
    later(step, 650);
  }

  function hint() {
    if (G.phase !== 'move' || !isHuman(G.turn)) return;
    const seq = AI.choose(G.pos, G.turn, remaining());
    if (!seq.length) return;
    toast('💡 Suggested: ' + seq.map((m) => fmtMove(m, G.turn, m.hit)).join('   '), 3000);
    G.selected = seq[0].from;
    renderMarks();
    G.hintTo = seq[0].to;
    renderMarks();
    S.click();
  }

  function gameOver(p) {
    G.phase = 'over';
    G.log.unshift({ p, dice: G.dice.slice(0, 2), moves: G.curMoves.slice() });
    const t = E.winType(G.pos, p);
    settings.score[p] += t;
    save();
    renderAll();
    const humanLost = settings.mode === 'ai' && p === 'b';
    $('#mTitle').textContent = settings.mode === 'ai' ? (p === 'w' ? 'You win! 🎉' : 'Computer wins!') : `${name(p)} wins!`;
    $('#mSub').textContent = ['Single game — 1 point', 'Gammon! — 2 points 🔥', 'Backgammon! — 3 points 💥'][t - 1];
    $('#mScore').innerHTML = `<span>${name('w')}</span><b>${fa(settings.score.w)}</b><span>—</span><b>${fa(settings.score.b)}</b><span>${name('b')}</span>`;
    $('.trophy').textContent = humanLost ? '🤖' : '🏆';
    setTimeout(() => $('#modal').classList.add('show'), 300);
    if (humanLost) S.lose(); else { S.win(); confetti(); }
  }

  // ---------- board clicks ----------
  function hitTest(e) {
    const r = board.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * H;
    if (x >= 965 && x <= 1075) return 'off';
    if (x >= 450 && x < 530) return 'bar';
    const top = y < 360;
    if (x >= 530 && x < 950) { const col = Math.floor((x - 530) / 70); return top ? 18 + col : 5 - col; }
    if (x >= 30 && x < 450) { const col = Math.floor((x - 30) / 70); return top ? 12 + col : 11 - col; }
    return null;
  }

  function pickMove(ms) {
    return ms.slice().sort((a, b) => a.die - b.die)[0];
  }

  board.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (btn) {
      e.stopPropagation();
      const act = btn.dataset.act;
      S.click();
      if (act === 'roll') roll();
      else if (act === 'open') openingRoll();
      else if (act === 'confirm') { if (G.phase === 'done') endTurn(); }
      else if (act === 'undo') undo();
      return;
    }
    if (G.phase === 'roll' && isHuman(G.turn)) { roll(); return; }
    if (G.phase !== 'move' || !isHuman(G.turn)) return;
    const t = hitTest(e);
    if (t === null) return;

    if (G.selected !== null) {
      const ms = G.legal.filter((m) => m.from === G.selected && m.to === t);
      if (ms.length) { doMove(pickMove(ms)); return; }
      if (t === G.selected) {
        // clicking the selected checker again: auto move with the biggest die
        const own = G.legal.filter((m) => m.from === t).sort((a, b) => b.die - a.die);
        if (own.length) { doMove(own[0]); return; }
      }
    }
    const src = t;
    if (G.legal.some((m) => m.from === src)) { G.selected = src; S.click(); }
    else if (!G.legal.some((m) => m.from === 'bar')) G.selected = null;
    G.hintTo = undefined;
    renderMarks();
  });

  // ---------- buttons & keyboard ----------
  $('#btnNew').onclick = () => { S.click(); newGame(); };
  $('#mAgain').onclick = () => { S.click(); newGame(); };
  $('#btnHint').onclick = hint;
  $('#btnUndo').onclick = undo;
  $('#btnSound').onclick = () => { settings.sound = !settings.sound; S.setEnabled(settings.sound); save(); renderPanel(); S.click(); };
  $('#btnTheme').onclick = () => { settings.theme = settings.theme === 'classic' ? 'midnight' : 'classic'; applyTheme(); save(); S.click(); };
  $('#btnReset').onclick = () => { settings.score = { w: 0, b: 0 }; save(); renderPanel(); S.click(); };
  document.querySelectorAll('#modeSeg button').forEach((b) => {
    b.onclick = () => {
      if (settings.mode === b.dataset.mode) return;
      settings.mode = b.dataset.mode;
      settings.score = { w: 0, b: 0 };
      save(); S.click(); newGame();
    };
  });

  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if ($('#modal').classList.contains('show')) { newGame(); return; }
      if (G.phase === 'opening') openingRoll();
      else if (G.phase === 'roll' && isHuman(G.turn)) roll();
      else if (G.phase === 'done') endTurn();
    } else if (e.code === 'KeyZ' || e.code === 'Backspace') undo();
    else if (e.code === 'KeyH') hint();
    else if (e.code === 'Escape') { G.selected = null; renderMarks(); }
  });

  function applyTheme() {
    document.body.className = 'theme-' + settings.theme;
  }

  // ---------- confetti ----------
  function confetti() {
    const cv = $('#fx'), ctx = cv.getContext('2d');
    cv.width = innerWidth; cv.height = innerHeight;
    const colors = ['#f6dc96', '#d9ab52', '#ffffff', '#b3282d', '#34c46a', '#7dd3fc', '#f472b6'];
    const ps = Array.from({ length: 220 }, () => ({
      x: cv.width / 2 + (Math.random() - 0.5) * 200, y: cv.height / 2,
      vx: (Math.random() - 0.5) * 18, vy: -Math.random() * 18 - 6,
      s: 5 + Math.random() * 7, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
      c: colors[(Math.random() * colors.length) | 0],
    }));
    const t0 = performance.now();
    (function frame(t) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      ps.forEach((p) => {
        p.vy += 0.42; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        ctx.restore();
      });
      if (t - t0 < 4500) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, cv.width, cv.height);
    })(t0);
  }

  // ---------- start ----------
  S.setEnabled(settings.sound);
  applyTheme();
  buildBoardSVG();
  newGame();

  // for debugging in the console
  window.__nard = {
    get G() { return G; },
    get V() { return V; },
    newGame,
    /** queue dice for the next rolls, e.g. setDice([3,1],[6,6]) */
    setDice(...pairs) { presetDice.push(...pairs); },
    /** load a custom position and give the turn to `turn` (ready to roll) */
    loadPosition(pos, turn = 'w') {
      G.pos = E.clone(pos);
      G.turn = turn; G.dice = []; G.used = []; G.undo = []; G.legal = []; G.selected = null;
      G.phase = 'roll'; G.openDice = null;
      buildCheckers(false);
      renderAll();
    },
  };
})();
