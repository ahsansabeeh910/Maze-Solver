(function (global) {
  'use strict';

  const ns = (global.MazeSolver = global.MazeSolver || {});
  const Generators =
    ns.Generators || (typeof require !== 'undefined' ? require('./maze-generators.js') : null);

  const STORAGE_KEY = 'maze_solver_saved_mazes_v1';

  function serializeMaze(state) {
    return {
      schemaVersion: 1,
      app: 'MazeSolver',
      savedAt: new Date().toISOString(),
      rows: state.rows,
      cols: state.cols,
      seed: state.seed || '',
      algorithm: state.generator || 'custom',
      isPerfect: Boolean(state.isPerfect),
      allowDiagonal: Boolean(state.allowDiagonal),
      start: { r: state.start.r, c: state.start.c },
      end: { r: state.end.r, c: state.end.c },
      grid: state.grid.map((row) =>
        row.map((cell) => ({
          wall: Boolean(cell.wall),
          weight: cell.weight || 1
        }))
      )
    };
  }

  function validateImportedMaze(raw) {
    let data = raw;
    if (typeof raw === 'string') {
      try {
        data = JSON.parse(raw);
      } catch (err) {
        return { valid: false, error: `Invalid JSON syntax: ${err.message}` };
      }
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { valid: false, error: 'Maze JSON must be an object.' };
    }

    const rows = data.rows;
    const cols = data.cols;
    if (
      !Number.isInteger(rows) ||
      !Number.isInteger(cols) ||
      rows < Generators.MIN_DIM ||
      rows > Generators.MAX_DIM ||
      cols < Generators.MIN_DIM ||
      cols > Generators.MAX_DIM
    ) {
      return {
        valid: false,
        error: `Invalid grid dimensions (${rows}×${cols}). Expected integers between ${Generators.MIN_DIM} and ${Generators.MAX_DIM}.`
      };
    }

    if (!Array.isArray(data.grid) || data.grid.length !== rows) {
      return { valid: false, error: `Grid row count must equal ${rows}.` };
    }

    const normalizedGrid = new Array(rows);
    for (let r = 0; r < rows; r++) {
      const row = data.grid[r];
      if (!Array.isArray(row) || row.length !== cols) {
        return { valid: false, error: `Row ${r} must have length ${cols}.` };
      }
      const outRow = new Array(cols);
      for (let c = 0; c < cols; c++) {
        const cell = row[c];
        if (!cell || typeof cell !== 'object' || typeof cell.wall !== 'boolean') {
          return {
            valid: false,
            error: `Invalid cell at (${r}, ${c}): expected { wall: boolean, weight?: number }.`
          };
        }
        const weight = cell.weight == null ? 1 : cell.weight;
        if (!Generators.VALID_WEIGHTS.has(weight)) {
          return {
            valid: false,
            error: `Invalid terrain weight ${weight} at (${r}, ${c}). Allowed weights: 1, 3, 5, 10.`
          };
        }
        outRow[c] = { wall: cell.wall, weight };
      }
      normalizedGrid[r] = outRow;
    }

    const start = data.start;
    const end = data.end;
    if (
      !start ||
      !Number.isInteger(start.r) ||
      !Number.isInteger(start.c) ||
      start.r < 0 ||
      start.r >= rows ||
      start.c < 0 ||
      start.c >= cols
    ) {
      return { valid: false, error: 'Start coordinates are missing or out of bounds.' };
    }
    if (
      !end ||
      !Number.isInteger(end.r) ||
      !Number.isInteger(end.c) ||
      end.r < 0 ||
      end.r >= rows ||
      end.c < 0 ||
      end.c >= cols
    ) {
      return { valid: false, error: 'Destination coordinates are missing or out of bounds.' };
    }
    if (normalizedGrid[start.r][start.c].wall) {
      return { valid: false, error: `Start cell (${start.r}, ${start.c}) cannot be a wall.` };
    }
    if (normalizedGrid[end.r][end.c].wall) {
      return { valid: false, error: `Destination cell (${end.r}, ${end.c}) cannot be a wall.` };
    }

    return {
      valid: true,
      maze: {
        rows,
        cols,
        seed: typeof data.seed === 'string' ? data.seed : 'imported',
        algorithm: typeof data.algorithm === 'string' ? data.algorithm : 'imported',
        isPerfect: Boolean(data.isPerfect),
        allowDiagonal: Boolean(data.allowDiagonal),
        start: { r: start.r, c: start.c },
        end: { r: end.r, c: end.c },
        grid: normalizedGrid
      }
    };
  }

  function comparisonToCSV(results) {
    const headers = [
      'Algorithm',
      'Status',
      'Compute Time (ms)',
      'Nodes Explored',
      'Nodes Discovered',
      'Max Frontier Size',
      'Path Length (steps)',
      'Path Cost',
      'Optimal Guaranteed'
    ];
    const lines = [headers.join(',')];
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      const m = r.metrics;
      const row = [
        `"${r.name}"`,
        r.status,
        m.computeTimeMs.toFixed(4),
        m.nodesExplored,
        m.nodesDiscovered,
        m.maxFrontierSize,
        m.pathLength,
        m.pathCost.toFixed(2),
        r.optimalLabel
      ];
      lines.push(row.join(','));
    }
    return lines.join('\n');
  }

  function listSavedMazes() {
    try {
      if (typeof localStorage === 'undefined') return [];
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveMazeToStorage(name, state) {
    try {
      if (typeof localStorage === 'undefined') return { ok: false, error: 'localStorage unavailable' };
      const list = listSavedMazes();
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: String(name || 'Saved Maze').slice(0, 60),
        payload: serializeMaze(state)
      };
      list.unshift(entry);
      if (list.length > 20) list.length = 20;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      return { ok: true, entry, list };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  function deleteSavedMaze(id) {
    try {
      if (typeof localStorage === 'undefined') return [];
      const list = listSavedMazes().filter((m) => m.id !== id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      return list;
    } catch {
      return [];
    }
  }

  const api = {
    serializeMaze,
    validateImportedMaze,
    comparisonToCSV,
    listSavedMazes,
    saveMazeToStorage,
    deleteSavedMaze
  };

  ns.IO = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
