(function (global) {
  'use strict';

  const ns = (global.MazeSolver = global.MazeSolver || {});
  const RNG = ns.RNG || (typeof require !== 'undefined' ? require('./rng.js') : null);

  const MIN_DIM = 5;
  const MAX_DIM = 101;

  const TERRAIN = {
    NORMAL: 1,
    MUD: 3,
    WATER: 5,
    DIFFICULT: 10
  };

  const VALID_WEIGHTS = new Set([1, 3, 5, 10]);

  const ROOM_STEPS = [
    [-2, 0],
    [2, 0],
    [0, -2],
    [0, 2]
  ];

  const ORTHO_DIRS = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];

  function validateDimensions(rows, cols) {
    if (!Number.isInteger(rows) || !Number.isInteger(cols)) {
      throw new RangeError(`Grid dimensions must be integers (got ${rows} x ${cols}).`);
    }
    if (rows < MIN_DIM || rows > MAX_DIM || cols < MIN_DIM || cols > MAX_DIM) {
      throw new RangeError(
        `Grid dimensions must be between ${MIN_DIM} and ${MAX_DIM} (got ${rows} x ${cols}).`
      );
    }
  }

  function createGrid(rows, cols, fillWall) {
    validateDimensions(rows, cols);
    const wallVal = Boolean(fillWall);
    const grid = new Array(rows);
    for (let r = 0; r < rows; r++) {
      const row = new Array(cols);
      for (let c = 0; c < cols; c++) {
        row[c] = { wall: wallVal, weight: TERRAIN.NORMAL };
      }
      grid[r] = row;
    }
    return grid;
  }

  function cloneGrid(grid) {
    return grid.map((row) => row.map((cell) => ({ wall: Boolean(cell.wall), weight: cell.weight || 1 })));
  }

  function getRoomBounds(rows, cols) {
    const maxRoomR = rows % 2 === 1 ? rows - 2 : rows - 3;
    const maxRoomC = cols % 2 === 1 ? cols - 2 : cols - 3;
    return { maxRoomR, maxRoomC };
  }

  function getDefaultEndpoints(rows, cols) {
    validateDimensions(rows, cols);
    const { maxRoomR, maxRoomC } = getRoomBounds(rows, cols);
    return {
      start: { r: 1, c: 1 },
      end: { r: maxRoomR, c: maxRoomC }
    };
  }

  function inRoomBounds(r, c, maxRoomR, maxRoomC) {
    return r >= 1 && r <= maxRoomR && c >= 1 && c <= maxRoomC;
  }

  /**
   * 1. Recursive Backtracking (Iterative DFS carver) -> Perfect Maze
   */
  function generateRecursiveBacktracker(rows, cols, rng) {
    const grid = createGrid(rows, cols, true);
    const { maxRoomR, maxRoomC } = getRoomBounds(rows, cols);
    const dirs = ROOM_STEPS.slice();

    grid[1][1].wall = false;
    const stack = [[1, 1]];

    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      const r = top[0];
      const c = top[1];
      rng.shuffle(dirs);

      let carved = false;
      for (let i = 0; i < dirs.length; i++) {
        const nr = r + dirs[i][0];
        const nc = c + dirs[i][1];
        if (inRoomBounds(nr, nc, maxRoomR, maxRoomC) && grid[nr][nc].wall) {
          grid[nr][nc].wall = false;
          grid[r + dirs[i][0] / 2][c + dirs[i][1] / 2].wall = false;
          stack.push([nr, nc]);
          carved = true;
          break;
        }
      }
      if (!carved) {
        stack.pop();
      }
    }
    return grid;
  }

  /**
   * 2. Randomized Prim's Algorithm -> Perfect Maze
   */
  function generatePrims(rows, cols, rng) {
    const grid = createGrid(rows, cols, true);
    const { maxRoomR, maxRoomC } = getRoomBounds(rows, cols);

    const inFrontier = Array.from({ length: rows }, () => new Uint8Array(cols));
    const frontier = [];

    function addFrontier(r, c) {
      for (let i = 0; i < ROOM_STEPS.length; i++) {
        const nr = r + ROOM_STEPS[i][0];
        const nc = c + ROOM_STEPS[i][1];
        if (inRoomBounds(nr, nc, maxRoomR, maxRoomC) && grid[nr][nc].wall && !inFrontier[nr][nc]) {
          inFrontier[nr][nc] = 1;
          frontier.push([nr, nc]);
        }
      }
    }

    grid[1][1].wall = false;
    addFrontier(1, 1);

    while (frontier.length > 0) {
      const pickIdx = rng.int(frontier.length);
      const cell = frontier[pickIdx];
      frontier[pickIdx] = frontier[frontier.length - 1];
      frontier.pop();

      const r = cell[0];
      const c = cell[1];
      if (!grid[r][c].wall) continue;

      const neighbors = [];
      for (let i = 0; i < ROOM_STEPS.length; i++) {
        const nr = r + ROOM_STEPS[i][0];
        const nc = c + ROOM_STEPS[i][1];
        if (inRoomBounds(nr, nc, maxRoomR, maxRoomC) && !grid[nr][nc].wall) {
          neighbors.push([nr, nc]);
        }
      }

      if (neighbors.length > 0) {
        const chosen = neighbors[rng.int(neighbors.length)];
        grid[r][c].wall = false;
        grid[(r + chosen[0]) / 2][(c + chosen[1]) / 2].wall = false;
        addFrontier(r, c);
      }
    }

    return grid;
  }

  /**
   * 3. Randomized Kruskal's Algorithm (Union-Find) -> Perfect Maze
   */
  function generateKruskals(rows, cols, rng) {
    const grid = createGrid(rows, cols, true);
    const { maxRoomR, maxRoomC } = getRoomBounds(rows, cols);

    const roomRows = Math.floor((maxRoomR - 1) / 2) + 1;
    const roomCols = Math.floor((maxRoomC - 1) / 2) + 1;
    const totalRooms = roomRows * roomCols;

    const parent = new Int32Array(totalRooms);
    const rank = new Uint8Array(totalRooms);
    for (let i = 0; i < totalRooms; i++) parent[i] = i;

    function find(x) {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    }

    function union(a, b) {
      const ra = find(a);
      const rb = find(b);
      if (ra === rb) return false;
      if (rank[ra] < rank[rb]) parent[ra] = rb;
      else if (rank[ra] > rank[rb]) parent[rb] = ra;
      else {
        parent[rb] = ra;
        rank[ra]++;
      }
      return true;
    }

    const edges = [];
    for (let rr = 0; rr < roomRows; rr++) {
      for (let cc = 0; cc < roomCols; cc++) {
        const r = 1 + rr * 2;
        const c = 1 + cc * 2;
        grid[r][c].wall = false;
        const id = rr * roomCols + cc;
        if (rr + 1 < roomRows) {
          edges.push([id, (rr + 1) * roomCols + cc, r + 1, c]);
        }
        if (cc + 1 < roomCols) {
          edges.push([id, rr * roomCols + (cc + 1), r, c + 1]);
        }
      }
    }

    rng.shuffle(edges);
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (union(e[0], e[1])) {
        grid[e[2]][e[3]].wall = false;
      }
    }

    return grid;
  }

  /**
   * 4. Random Obstacle Grid (non-perfect, multiple paths or unreachable possible)
   */
  function generateObstacleGrid(rows, cols, rng, density) {
    const grid = createGrid(rows, cols, false);
    const p = typeof density === 'number' ? Math.max(0, Math.min(0.65, density)) : 0.28;
    const { start, end } = getDefaultEndpoints(rows, cols);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) {
          grid[r][c].wall = true;
        } else if ((r === start.r && c === start.c) || (r === end.r && c === end.c)) {
          grid[r][c].wall = false;
        } else {
          grid[r][c].wall = rng() < p;
        }
      }
    }
    return grid;
  }

  /**
   * Scatter weighted terrain clusters on traversable cells (Mud=3, Water=5, Difficult=10)
   */
  function applyWeightedTerrain(grid, start, end, rng, coverage) {
    const rows = grid.length;
    const cols = grid[0].length;
    const rate = typeof coverage === 'number' ? Math.max(0, Math.min(0.85, coverage)) : 0.35;

    // Reset existing weights first
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        grid[r][c].weight = TERRAIN.NORMAL;
      }
    }
    if (rate <= 0) return grid;

    // Create coherent terrain patches so paths encounter meaningful detours
    const patchCount = Math.max(3, Math.floor((rows * cols * rate) / 14));
    const weights = [TERRAIN.MUD, TERRAIN.WATER, TERRAIN.DIFFICULT];

    for (let p = 0; p < patchCount; p++) {
      const cr = 1 + rng.int(Math.max(1, rows - 2));
      const cc = 1 + rng.int(Math.max(1, cols - 2));
      const radius = 1 + rng.int(Math.max(2, Math.floor(Math.min(rows, cols) / 7)));
      const w = weights[rng.int(weights.length)];

      for (let r = Math.max(1, cr - radius); r <= Math.min(rows - 2, cr + radius); r++) {
        for (let c = Math.max(1, cc - radius); c <= Math.min(cols - 2, cc + radius); c++) {
          if (grid[r][c].wall) continue;
          if ((r === start.r && c === start.c) || (r === end.r && c === end.c)) continue;
          const dist = Math.hypot(r - cr, c - cc);
          if (dist <= radius + (rng() * 0.6 - 0.3)) {
            grid[r][c].weight = w;
          }
        }
      }
    }
    return grid;
  }

  /**
   * Verify perfect maze properties:
   * - All open cells are reachable from the first open cell (connectivity)
   * - Open-cell graph is acyclic: undirected edges === openCount - 1 (single-path property)
   */
  function verifyPerfectMaze(grid) {
    if (!Array.isArray(grid) || grid.length < MIN_DIM || !Array.isArray(grid[0])) {
      return { valid: false, isConnected: false, isAcyclic: false, openCount: 0, edgeCount: 0, reason: 'Invalid grid' };
    }
    const rows = grid.length;
    const cols = grid[0].length;
    let firstOpen = null;
    let openCount = 0;
    let degreeSum = 0;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!grid[r][c].wall) {
          openCount++;
          if (!firstOpen) firstOpen = [r, c];
          for (let d = 0; d < 4; d++) {
            const nr = r + ORTHO_DIRS[d][0];
            const nc = c + ORTHO_DIRS[d][1];
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !grid[nr][nc].wall) {
              degreeSum++;
            }
          }
        }
      }
    }

    if (openCount === 0) {
      return { valid: false, isConnected: false, isAcyclic: false, openCount: 0, edgeCount: 0, reason: 'No open cells' };
    }

    const edgeCount = degreeSum / 2;
    const seen = Array.from({ length: rows }, () => new Uint8Array(cols));
    const q = [firstOpen];
    let head = 0;
    seen[firstOpen[0]][firstOpen[1]] = 1;
    let reached = 0;

    while (head < q.length) {
      const cur = q[head++];
      reached++;
      for (let d = 0; d < 4; d++) {
        const nr = cur[0] + ORTHO_DIRS[d][0];
        const nc = cur[1] + ORTHO_DIRS[d][1];
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !seen[nr][nc] && !grid[nr][nc].wall) {
          seen[nr][nc] = 1;
          q.push([nr, nc]);
        }
      }
    }

    const isConnected = reached === openCount;
    const isAcyclic = edgeCount === openCount - 1;
    const valid = isConnected && isAcyclic;
    let reason = 'Valid perfect maze (spanning tree: unique path between all cells)';
    if (!isConnected) reason = `Disconnected maze (${reached}/${openCount} open cells reachable)`;
    else if (!isAcyclic) reason = `Contains cycles or loops (${edgeCount} edges for ${openCount} open cells)`;

    return { valid, isConnected, isAcyclic, openCount, edgeCount, reason };
  }

  function generateMaze(options) {
    const opts = options || {};
    const rows = opts.rows != null ? Number(opts.rows) : 25;
    const cols = opts.cols != null ? Number(opts.cols) : 25;
    validateDimensions(rows, cols);

    const seed = opts.seed != null && String(opts.seed).trim() !== '' ? String(opts.seed).trim() : RNG.randomSeedString();
    const rng = RNG.createRNG(seed);
    const algorithm = opts.algorithm || 'backtracker';
    const { start, end } = getDefaultEndpoints(rows, cols);

    let grid;
    let isPerfect = true;
    let hasWeights = Boolean(opts.includeWeights);

    if (algorithm === 'backtracker') {
      grid = generateRecursiveBacktracker(rows, cols, rng);
    } else if (algorithm === 'prims') {
      grid = generatePrims(rows, cols, rng);
    } else if (algorithm === 'kruskals') {
      grid = generateKruskals(rows, cols, rng);
    } else if (algorithm === 'obstacles') {
      grid = generateObstacleGrid(rows, cols, rng, opts.obstacleDensity);
      isPerfect = false;
    } else if (algorithm === 'weighted') {
      grid = generateObstacleGrid(rows, cols, rng, opts.obstacleDensity != null ? opts.obstacleDensity : 0.18);
      isPerfect = false;
      hasWeights = true;
    } else {
      throw new Error(`Unknown maze generation algorithm: ${algorithm}`);
    }

    if (hasWeights) {
      applyWeightedTerrain(grid, start, end, rng, opts.terrainCoverage != null ? opts.terrainCoverage : 0.42);
    }

    return {
      grid,
      start,
      end,
      rows,
      cols,
      seed,
      algorithm,
      isPerfect,
      hasWeights
    };
  }

  const api = {
    MIN_DIM,
    MAX_DIM,
    TERRAIN,
    VALID_WEIGHTS,
    validateDimensions,
    createGrid,
    cloneGrid,
    getDefaultEndpoints,
    generateRecursiveBacktracker,
    generatePrims,
    generateKruskals,
    generateObstacleGrid,
    applyWeightedTerrain,
    verifyPerfectMaze,
    generateMaze
  };

  ns.Generators = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
