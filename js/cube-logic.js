(function (globalScope) {
  'use strict';

  const FACE_NORMALS = {
    px: [1, 0, 0],
    nx: [-1, 0, 0],
    py: [0, 1, 0],
    ny: [0, -1, 0],
    pz: [0, 0, 1],
    nz: [0, 0, -1]
  };

  const NORMAL_TO_KEY = {
    '1,0,0': 'px',
    '-1,0,0': 'nx',
    '0,1,0': 'py',
    '0,-1,0': 'ny',
    '0,0,1': 'pz',
    '0,0,-1': 'nz'
  };

  const COLORS = {
    R: { code: 'R', name: 'แดง', hex: '#e53935' },
    L: { code: 'L', name: 'ส้ม', hex: '#fb8c00' },
    U: { code: 'U', name: 'ขาว', hex: '#f5f5f5' },
    D: { code: 'D', name: 'เหลือง', hex: '#fdd835' },
    F: { code: 'F', name: 'เขียว', hex: '#43a047' },
    B: { code: 'B', name: 'น้ำเงิน', hex: '#1e88e5' }
  };

  const MOVES = {
    R:  { notation: 'R',  axis: 'x', layer: 1,  dir: -1 },
    "R'": { notation: "R'", axis: 'x', layer: 1,  dir: 1 },
    L:  { notation: 'L',  axis: 'x', layer: -1, dir: 1 },
    "L'": { notation: "L'", axis: 'x', layer: -1, dir: -1 },
    U:  { notation: 'U',  axis: 'y', layer: 1,  dir: -1 },
    "U'": { notation: "U'", axis: 'y', layer: 1,  dir: 1 },
    D:  { notation: 'D',  axis: 'y', layer: -1, dir: 1 },
    "D'": { notation: "D'", axis: 'y', layer: -1, dir: -1 },
    F:  { notation: 'F',  axis: 'z', layer: 1,  dir: -1 },
    "F'": { notation: "F'", axis: 'z', layer: 1,  dir: 1 },
    B:  { notation: 'B',  axis: 'z', layer: -1, dir: 1 },
    "B'": { notation: "B'", axis: 'z', layer: -1, dir: -1 },
    M:  { notation: 'M',  axis: 'x', layer: 0,  dir: 1 },
    "M'": { notation: "M'", axis: 'x', layer: 0,  dir: -1 },
    E:  { notation: 'E',  axis: 'y', layer: 0,  dir: 1 },
    "E'": { notation: "E'", axis: 'y', layer: 0,  dir: -1 },
    S:  { notation: 'S',  axis: 'z', layer: 0,  dir: -1 },
    "S'": { notation: "S'", axis: 'z', layer: 0,  dir: 1 }
  };

  const OUTER_FACES = ['U', 'D', 'L', 'R', 'F', 'B'];
  const AXIS_OF_FACE = { U: 'y', D: 'y', L: 'x', R: 'x', F: 'z', B: 'z' };

  /**
   * Rotate an integer 3D vector by 90 degrees (dir = +1 or -1) around axis ('x'|'y'|'z')
   * following the right-hand rule.
   */
  function rotateVec90(v, axis, dir) {
    const [x, y, z] = v;
    if (axis === 'x') {
      return [x, -dir * z || 0, dir * y || 0];
    }
    if (axis === 'y') {
      return [dir * z || 0, y, -dir * x || 0];
    }
    return [-dir * y || 0, dir * x || 0, z];
  }

  function findMoveNotation(axis, layer, dir) {
    for (const key of Object.keys(MOVES)) {
      const m = MOVES[key];
      if (m.axis === axis && m.layer === layer && m.dir === dir) {
        return m.notation;
      }
    }
    return null;
  }

  function invertNotation(notation) {
    if (!notation) return null;
    return notation.endsWith("'") ? notation.slice(0, -1) : `${notation}'`;
  }

  function baseFace(notation) {
    return notation.endsWith("'") ? notation.slice(0, -1) : notation;
  }

  /**
   * Pure 3x3 Rubik's Cube model.
   */
  class RubiksCube {
    constructor() {
      this.cubies = [];
      this.history = [];
      this.reset();
    }

    reset() {
      this.cubies = [];
      this.history = [];
      for (let x = -1; x <= 1; x++) {
        for (let y = -1; y <= 1; y++) {
          for (let z = -1; z <= 1; z++) {
            if (x === 0 && y === 0 && z === 0) continue;
            const stickers = {};
            if (x === 1) stickers.px = 'R';
            if (x === -1) stickers.nx = 'L';
            if (y === 1) stickers.py = 'U';
            if (y === -1) stickers.ny = 'D';
            if (z === 1) stickers.pz = 'F';
            if (z === -1) stickers.nz = 'B';
            this.cubies.push({ x, y, z, stickers });
          }
        }
      }
    }

    clone() {
      const copy = new RubiksCube();
      copy.cubies = this.cubies.map((c) => ({
        x: c.x,
        y: c.y,
        z: c.z,
        stickers: { ...c.stickers }
      }));
      copy.history = [...this.history];
      return copy;
    }

    /**
     * Apply a slice rotation around axis ('x'|'y'|'z') at layer (-1|0|1) by dir (+1|-1).
     */
    applySlice(axis, layer, dir, recordHistory = true) {
      if (!['x', 'y', 'z'].includes(axis)) {
        throw new Error(`Invalid axis: ${axis}`);
      }
      if (![-1, 0, 1].includes(layer)) {
        throw new Error(`Invalid layer: ${layer}`);
      }
      if (dir !== 1 && dir !== -1) {
        throw new Error(`Invalid dir: ${dir}`);
      }

      for (const cubie of this.cubies) {
        if (cubie[axis] !== layer) continue;

        const [nx, ny, nz] = rotateVec90([cubie.x, cubie.y, cubie.z], axis, dir);
        cubie.x = nx;
        cubie.y = ny;
        cubie.z = nz;

        const nextStickers = {};
        for (const [faceKey, color] of Object.entries(cubie.stickers)) {
          const rotatedNormal = rotateVec90(FACE_NORMALS[faceKey], axis, dir);
          const nextKey = NORMAL_TO_KEY[`${rotatedNormal[0]},${rotatedNormal[1]},${rotatedNormal[2]}`];
          nextStickers[nextKey] = color;
        }
        cubie.stickers = nextStickers;
      }

      const notation = findMoveNotation(axis, layer, dir);
      if (recordHistory && notation) {
        this.history.push(notation);
      }
      return notation;
    }

    /**
     * Apply a standard notation move (e.g. "R", "U'", "F2" -> two F turns).
     */
    applyMove(notation, recordHistory = true) {
      const trimmed = notation.trim();
      if (trimmed.endsWith('2')) {
        const base = trimmed.slice(0, -1);
        this.applyMove(base, recordHistory);
        this.applyMove(base, recordHistory);
        return trimmed;
      }

      const move = MOVES[trimmed];
      if (!move) {
        throw new Error(`Unknown move notation: ${notation}`);
      }
      return this.applySlice(move.axis, move.layer, move.dir, recordHistory);
    }

    applySequence(sequence, recordHistory = true) {
      const tokens = Array.isArray(sequence)
        ? sequence
        : sequence.trim().split(/\s+/).filter(Boolean);
      for (const token of tokens) {
        this.applyMove(token, recordHistory);
      }
    }

    /**
     * Check whether each of the 6 outer faces has 9 identical stickers.
     */
    isSolved() {
      const checks = [
        { axis: 'x', val: 1, key: 'px' },
        { axis: 'x', val: -1, key: 'nx' },
        { axis: 'y', val: 1, key: 'py' },
        { axis: 'y', val: -1, key: 'ny' },
        { axis: 'z', val: 1, key: 'pz' },
        { axis: 'z', val: -1, key: 'nz' }
      ];

      for (const { axis, val, key } of checks) {
        let faceColor = null;
        let count = 0;
        for (const cubie of this.cubies) {
          if (cubie[axis] !== val) continue;
          const color = cubie.stickers[key];
          if (!color) return false;
          if (faceColor === null) {
            faceColor = color;
          } else if (color !== faceColor) {
            return false;
          }
          count++;
        }
        if (count !== 9) return false;
      }
      return true;
    }

    /**
     * Generate a WCA-style non-redundant scramble sequence.
     */
    static generateScramble(length = 20) {
      const scramble = [];
      let lastAxis = null;
      let secondLastAxis = null;
      let lastFace = null;

      for (let i = 0; i < length; i++) {
        const candidates = OUTER_FACES.filter((face) => {
          const axis = AXIS_OF_FACE[face];
          if (face === lastFace) return false;
          if (axis === lastAxis && axis === secondLastAxis) return false;
          return true;
        });

        const face = candidates[Math.floor(Math.random() * candidates.length)];
        const suffix = Math.random() < 0.5 ? '' : "'";
        scramble.push(`${face}${suffix}`);

        secondLastAxis = lastAxis;
        lastAxis = AXIS_OF_FACE[face];
        lastFace = face;
      }
      return scramble;
    }

    /**
     * Produce a simplified inverse sequence from history for Auto-Solve.
     * Cancels inverse pairs (X followed by X') and collapses 3 identical turns (X X X -> X')
     * and 4 identical turns (X X X X -> nothing).
     */
    getSimplifiedSolution() {
      const rawInverse = [...this.history].reverse().map(invertNotation);
      const stack = [];

      for (const move of rawInverse) {
        if (!move) continue;
        stack.push(move);

        let changed = true;
        while (changed) {
          changed = false;
          const len = stack.length;

          // Cancel adjacent inverse pair: X followed by X'
          if (len >= 2 && stack[len - 1] === invertNotation(stack[len - 2])) {
            stack.pop();
            stack.pop();
            changed = true;
            continue;
          }

          // Collapse 3 identical consecutive moves: X X X -> X'
          if (
            len >= 3 &&
            stack[len - 1] === stack[len - 2] &&
            stack[len - 2] === stack[len - 3]
          ) {
            const replacement = invertNotation(stack[len - 1]);
            stack.pop();
            stack.pop();
            stack.pop();
            stack.push(replacement);
            changed = true;
          }
        }
      }

      return stack;
    }

    getStateHash() {
      return this.cubies
        .map((c) => {
          const entries = Object.entries(c.stickers)
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([k, v]) => `${k}:${v}`)
            .join(',');
          return `${c.x},${c.y},${c.z}[${entries}]`;
        })
        .sort()
        .join('|');
    }
  }

  const api = {
    RubiksCube,
    MOVES,
    COLORS,
    FACE_NORMALS,
    invertNotation,
    baseFace
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope) {
    globalScope.RubikLogic = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
