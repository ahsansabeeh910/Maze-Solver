(function (global) {
  'use strict';

  const ns = (global.MazeSolver = global.MazeSolver || {});

  /**
   * Hash an arbitrary seed string or number into an unsigned 32-bit integer (FNV-1a).
   */
  function hashSeed(seed) {
    if (typeof seed === 'number' && Number.isFinite(seed)) {
      return (seed >>> 0) || 1;
    }
    const str = String(seed == null || seed === '' ? Date.now() : seed);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0 || 1;
  }

  /**
   * Create a deterministic Mulberry32 PRNG returning floats in [0, 1).
   */
  function createRNG(seed) {
    let state = hashSeed(seed);
    function next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    next.int = function (maxExclusive) {
      return Math.floor(next() * maxExclusive);
    };
    next.shuffle = function (arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
      return arr;
    };
    return next;
  }

  function randomSeedString() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = 'MZ-';
    for (let i = 0; i < 6; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  const api = { hashSeed, createRNG, randomSeedString };
  ns.RNG = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
