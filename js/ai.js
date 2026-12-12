/* =========================================================
 *  Simple AI: tries every possible move sequence
 *  and picks the best end position using an evaluation function.
 * ========================================================= */
const BackgammonAI = (() => {
  'use strict';
  const E = Engine;

  /** how many opponent checkers can hit our blot on point i? */
  function countShots(pos, p, i) {
    const o = E.opp(p);
    let n = 0;
    for (let dist = 1; dist <= 12; dist++) {
      const j = p === 'w' ? i - dist : i + dist;
      if (j < 0 || j > 23) continue;
      if (E.own(pos, o, j) > 0) n += dist <= 6 ? 2 : 1;
    }
    if (pos.bar[o] > 0) {
      const entryDist = p === 'w' ? i + 1 : 24 - i;
      if (entryDist <= 12) n += entryDist <= 6 ? 2 : 1;
    }
    return n;
  }

  function evaluate(pos, p) {
    const o = E.opp(p);
    const myPip = E.pip(pos, p);
    const opPip = E.pip(pos, o);

    // pure race with no contact: only speed matters
    if (!E.isContact(pos)) return (opPip - myPip) * 2 + pos.off[p] * 10;

    let score = (opPip - myPip) * 0.5;
    score += pos.off[p] * 4;
    score += pos.bar[o] * 11 - pos.bar[p] * 11;

    let run = 0, bestPrime = 0;
    for (let k = 0; k < 24; k++) {
      const i = p === 'w' ? 23 - k : k; // k: progress along our path
      const v = E.own(pos, p, i);
      if (v >= 2) {
        run++; bestPrime = Math.max(bestPrime, run);
        score += 2;
        if (k >= 18) score += 2.5;          // home board point
        else if (k >= 12) score += 1;       // outfield point
        if (v > 3) score -= (v - 3) * 0.5;  // useless stacking
      } else run = 0;
      if (v === 1) {
        const shots = countShots(pos, p, i);
        if (shots) score -= (2 + shots * 0.9) * (0.5 + k / 24);
      }
    }
    score += bestPrime * bestPrime * 0.6;
    return score;
  }

  /** returns the best move sequence */
  function choose(pos, p, dice) {
    const finals = E.finalPositions(pos, p, dice);
    if (!finals.length || !finals[0].seq.length) return [];
    let best = null, bestScore = -Infinity;
    for (const f of finals) {
      const s = evaluate(f.pos, p) + Math.random() * 0.3;
      if (s > bestScore) { bestScore = s; best = f; }
    }
    return best.seq;
  }

  return { choose, evaluate };
})();
