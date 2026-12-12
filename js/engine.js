/* =========================================================
 *  Backgammon Engine — game rules
 *  pts[i] > 0 => white checkers (w), pts[i] < 0 => black checkers (b)
 *  White moves from point 24 to 1 (index 23 → 0)
 *  Black moves from point 1 to 24 (index 0 → 23)
 * ========================================================= */
const Engine = (() => {
  'use strict';

  const HOME = { w: [0, 5], b: [18, 23] };
  const sign = (p) => (p === 'w' ? 1 : -1);
  const opp = (p) => (p === 'w' ? 'b' : 'w');

  function initialPosition() {
    const pts = new Array(24).fill(0);
    pts[23] = 2; pts[12] = 5; pts[7] = 3; pts[5] = 5;      // white
    pts[0] = -2; pts[11] = -5; pts[16] = -3; pts[18] = -5; // black
    return { pts, bar: { w: 0, b: 0 }, off: { w: 0, b: 0 } };
  }

  const clone = (pos) => ({ pts: pos.pts.slice(), bar: { ...pos.bar }, off: { ...pos.off } });
  const key = (pos) => pos.pts.join(',') + '|' + pos.bar.w + ',' + pos.bar.b + ',' + pos.off.w + ',' + pos.off.b;

  function own(pos, p, i) {
    const v = pos.pts[i] * sign(p);
    return v > 0 ? v : 0;
  }
  const isBlocked = (pos, p, i) => pos.pts[i] * sign(p) <= -2;

  function allHome(pos, p) {
    if (pos.bar[p] > 0) return false;
    const [a, b] = HOME[p];
    for (let i = 0; i < 24; i++) if ((i < a || i > b) && own(pos, p, i) > 0) return false;
    return true;
  }

  /** all single moves possible with one die */
  function singleMoves(pos, p, d) {
    const res = [];
    if (pos.bar[p] > 0) {
      const to = p === 'w' ? 24 - d : d - 1;
      if (!isBlocked(pos, p, to)) res.push({ from: 'bar', to, die: d });
      return res;
    }
    const canOff = allHome(pos, p);
    for (let i = 0; i < 24; i++) {
      if (!own(pos, p, i)) continue;
      const to = p === 'w' ? i - d : i + d;
      if (to >= 0 && to <= 23) {
        if (!isBlocked(pos, p, to)) res.push({ from: i, to, die: d });
      } else if (canOff) {
        const dist = p === 'w' ? i + 1 : 24 - i;
        if (dist === d) res.push({ from: i, to: 'off', die: d });
        else if (dist < d) {
          let farther = false;
          if (p === 'w') { for (let j = i + 1; j <= 5; j++) if (own(pos, p, j)) { farther = true; break; } }
          else { for (let j = 18; j < i; j++) if (own(pos, p, j)) { farther = true; break; } }
          if (!farther) res.push({ from: i, to: 'off', die: d });
        }
      }
    }
    return res;
  }

  function applyMove(pos, p, m) {
    const q = clone(pos);
    const s = sign(p);
    let hit = false;
    if (m.from === 'bar') q.bar[p]--; else q.pts[m.from] -= s;
    if (m.to === 'off') q.off[p]++;
    else {
      if (q.pts[m.to] * s === -1) { q.pts[m.to] = 0; q.bar[opp(p)]++; hit = true; }
      q.pts[m.to] += s;
    }
    return { pos: q, hit };
  }

  const uniq = (dice) => [...new Set(dice)];
  function without(dice, d) {
    const r = dice.slice();
    r.splice(r.indexOf(d), 1);
    return r;
  }
  const diceKey = (dice) => dice.slice().sort().join('');

  /** the most dice that can be played from this position */
  function maxDepth(pos, p, dice, memo) {
    if (!dice.length) return 0;
    const k = key(pos) + '#' + diceKey(dice);
    if (memo.has(k)) return memo.get(k);
    let best = 0;
    outer: for (const d of uniq(dice)) {
      for (const m of singleMoves(pos, p, d)) {
        const r = 1 + maxDepth(applyMove(pos, p, m).pos, p, without(dice, d), memo);
        if (r > best) { best = r; if (best === dice.length) break outer; }
      }
    }
    memo.set(k, best);
    return best;
  }

  /** legal moves, enforcing the "use as many dice as possible" and "higher die" rules */
  function legalMoves(pos, p, dice) {
    if (!dice.length) return [];
    const memo = new Map();
    const total = maxDepth(pos, p, dice, memo);
    if (!total) return [];
    let res = [];
    for (const d of uniq(dice)) {
      for (const m of singleMoves(pos, p, d)) {
        if (1 + maxDepth(applyMove(pos, p, m).pos, p, without(dice, d), memo) === total) res.push(m);
      }
    }
    if (total === 1 && dice.length === 2 && dice[0] !== dice[1]) {
      const hi = Math.max(...dice);
      const h = res.filter((m) => m.die === hi);
      if (h.length) res = h;
    }
    return res;
  }

  /** every distinct end position for a turn (used by the AI) */
  function finalPositions(pos, p, dice) {
    const seen = new Set();
    const finals = new Map();
    let maxLen = 0;
    (function rec(cur, ds, seq) {
      const k = key(cur) + '#' + diceKey(ds);
      if (seen.has(k)) return;
      seen.add(k);
      let any = false;
      for (const d of uniq(ds)) {
        for (const m of singleMoves(cur, p, d)) {
          any = true;
          const r = applyMove(cur, p, m);
          rec(r.pos, without(ds, d), seq.concat([{ ...m, hit: r.hit }]));
        }
      }
      if (!any) {
        if (seq.length > maxLen) maxLen = seq.length;
        const fk = key(cur);
        const ex = finals.get(fk);
        if (!ex || ex.seq.length < seq.length) finals.set(fk, { pos: cur, seq });
      }
    })(pos, dice, []);
    let res = [...finals.values()].filter((f) => f.seq.length === maxLen);
    if (maxLen === 1 && dice.length === 2 && dice[0] !== dice[1]) {
      const hi = Math.max(...dice);
      const h = res.filter((f) => f.seq[0].die === hi);
      if (h.length) res = h;
    }
    return res;
  }

  function pip(pos, p) {
    let s = pos.bar[p] * 25;
    for (let i = 0; i < 24; i++) {
      const v = own(pos, p, i);
      if (v) s += v * (p === 'w' ? i + 1 : 24 - i);
    }
    return s;
  }

  /** 1 = single game, 2 = gammon, 3 = backgammon */
  function winType(pos, w) {
    const l = opp(w);
    if (pos.off[l] > 0) return 1;
    if (pos.bar[l] > 0) return 3;
    const [a, b] = HOME[w];
    for (let i = a; i <= b; i++) if (own(pos, l, i) > 0) return 3;
    return 2;
  }

  function isContact(pos) {
    let maxW = -1, minB = 24;
    if (pos.bar.w) maxW = 24;
    if (pos.bar.b) minB = -1;
    for (let i = 0; i < 24; i++) {
      if (pos.pts[i] > 0) maxW = Math.max(maxW, i);
      if (pos.pts[i] < 0) minB = Math.min(minB, i);
    }
    return maxW > minB;
  }

  return {
    HOME, sign, opp, own, initialPosition, clone, key, singleMoves, applyMove,
    legalMoves, finalPositions, pip, winType, isContact, allHome,
  };
})();
