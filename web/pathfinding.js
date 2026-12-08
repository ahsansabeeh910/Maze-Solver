(function (global) {
  'use strict';

  const ns = (global.MazeSolver = global.MazeSolver || {});

  const MOVES_4 = [
    [-1, 0, 1],
    [1, 0, 1],
    [0, -1, 1],
    [0, 1, 1]
  ];

  const MOVES_8 = [
    [-1, 0, 1],
    [1, 0, 1],
    [0, -1, 1],
    [0, 1, 1],
    [-1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [1, 1, Math.SQRT2]
  ];

  /**
   * Binary Min-Heap Priority Queue
   */
  class MinHeap {
    constructor(compareFn) {
      this.data = [];
      this.compare = compareFn;
    }
    get size() {
      return this.data.length;
    }
    push(item) {
      const a = this.data;
      a.push(item);
      let i = a.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (this.compare(a[i], a[p]) >= 0) break;
        const tmp = a[i];
        a[i] = a[p];
        a[p] = tmp;
        i = p;
      }
    }
    pop() {
      const a = this.data;
      const top = a[0];
      const last = a.pop();
      if (a.length > 0) {
        a[0] = last;
        let i = 0;
        const n = a.length;
        while (true) {
          let best = i;
          const l = (i << 1) + 1;
          const r = l + 1;
          if (l < n && this.compare(a[l], a[best]) < 0) best = l;
          if (r < n && this.compare(a[r], a[best]) < 0) best = r;
          if (best === i) break;
          const tmp = a[i];
          a[i] = a[best];
          a[best] = tmp;
          i = best;
        }
      }
      return top;
    }
  }

  /**
   * O(1) amortized FIFO queue using a head index
   */
  class FastQueue {
    constructor() {
      this.items = [];
      this.head = 0;
    }
    get size() {
      return this.items.length - this.head;
    }
    push(val) {
      this.items.push(val);
    }
    shift() {
      const val = this.items[this.head++];
      if (this.head > 1024 && this.head * 2 > this.items.length) {
        this.items = this.items.slice(this.head);
        this.head = 0;
      }
      return val;
    }
  }

  function nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function validateGrid(grid, start, end) {
    if (!Array.isArray(grid) || grid.length < 5 || !Array.isArray(grid[0])) {
      return { valid: false, reason: 'Grid must be at least 5×5.' };
    }
    const rows = grid.length;
    const cols = grid[0].length;
    if (cols < 5 || rows > 101 || cols > 101) {
      return { valid: false, reason: `Grid dimensions (${rows}×${cols}) are outside valid range 5..101.` };
    }
    for (let r = 0; r < rows; r++) {
      if (!Array.isArray(grid[r]) || grid[r].length !== cols) {
        return { valid: false, reason: `Row ${r} has inconsistent column count.` };
      }
    }
    if (!start || !Number.isInteger(start.r) || !Number.isInteger(start.c)) {
      return { valid: false, reason: 'Invalid start position.' };
    }
    if (!end || !Number.isInteger(end.r) || !Number.isInteger(end.c)) {
      return { valid: false, reason: 'Invalid destination position.' };
    }
    if (start.r < 0 || start.r >= rows || start.c < 0 || start.c >= cols) {
      return { valid: false, reason: 'Start position is out of bounds.' };
    }
    if (end.r < 0 || end.r >= rows || end.c < 0 || end.c >= cols) {
      return { valid: false, reason: 'Destination position is out of bounds.' };
    }
    if (grid[start.r][start.c].wall) {
      return { valid: false, reason: 'Start cell cannot be a wall.' };
    }
    if (grid[end.r][end.c].wall) {
      return { valid: false, reason: 'Destination cell cannot be a wall.' };
    }
    return { valid: true };
  }

  function resolveHeuristic(heuristicType, allowDiagonal) {
    if (!heuristicType || heuristicType === 'auto') {
      return allowDiagonal ? 'octile' : 'manhattan';
    }
    return heuristicType;
  }

  function computeHeuristic(r1, c1, r2, c2, type) {
    const dr = Math.abs(r1 - r2);
    const dc = Math.abs(c1 - c2);
    if (type === 'manhattan') return dr + dc;
    if (type === 'euclidean') return Math.hypot(dr, dc);
    if (type === 'chebyshev') return Math.max(dr, dc);
    // Default / Octile: D1 = 1, D2 = sqrt(2)
    return dr + dc + (Math.SQRT2 - 2) * Math.min(dr, dc);
  }

  function isHeuristicAdmissible(type, allowDiagonal) {
    if (!allowDiagonal) {
      // With min terrain weight >= 1, Manhattan, Euclidean, Octile, Chebyshev are all <= Manhattan
      return true;
    }
    // In 8-direction movement (diagonal cost = sqrt(2) >= 1.414), Manhattan overestimates diagonal steps!
    return type !== 'manhattan';
  }

  function isWalkableNeighbor(grid, rows, cols, r, c, dr, dc) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) return false;
    if (grid[nr][nc].wall) return false;
    // Prevent diagonal corner-cutting across two adjacent walls
    if (dr !== 0 && dc !== 0) {
      if (grid[r + dr][c].wall || grid[r][c + dc].wall) return false;
    }
    return true;
  }

  function reconstructPath(prev, startIdx, endIdx, cols) {
    const path = [];
    let cur = endIdx;
    while (cur !== -1) {
      path.push({ r: Math.floor(cur / cols), c: cur % cols });
      if (cur === startIdx) break;
      cur = prev[cur];
    }
    path.reverse();
    return path;
  }

  function computePathCost(grid, path) {
    if (!path || path.length <= 1) return 0;
    let cost = 0;
    for (let i = 1; i < path.length; i++) {
      const prev = path[i - 1];
      const cur = path[i];
      const isDiag = prev.r !== cur.r && prev.c !== cur.c;
      const stepFactor = isDiag ? Math.SQRT2 : 1;
      const cellWeight = grid[cur.r][cur.c].weight || 1;
      cost += stepFactor * cellWeight;
    }
    return cost;
  }

  function verifyPath(grid, path, start, end, allowDiagonal) {
    if (!Array.isArray(path) || path.length === 0) return false;
    if (path[0].r !== start.r || path[0].c !== start.c) return false;
    const last = path[path.length - 1];
    if (last.r !== end.r || last.c !== end.c) return false;
    const rows = grid.length;
    const cols = grid[0].length;
    for (let i = 0; i < path.length; i++) {
      const p = path[i];
      if (p.r < 0 || p.r >= rows || p.c < 0 || p.c >= cols || grid[p.r][p.c].wall) {
        return false;
      }
      if (i > 0) {
        const dr = p.r - path[i - 1].r;
        const dc = p.c - path[i - 1].c;
        if (Math.abs(dr) > 1 || Math.abs(dc) > 1 || (dr === 0 && dc === 0)) return false;
        if (!allowDiagonal && Math.abs(dr) + Math.abs(dc) !== 1) return false;
        if (allowDiagonal && dr !== 0 && dc !== 0) {
          if (grid[path[i - 1].r + dr][path[i - 1].c].wall || grid[path[i - 1].r][path[i - 1].c + dc].wall) {
            return false;
          }
        }
      }
    }
    return true;
  }

  /**
   * Execute any supported pathfinding algorithm on the grid.
   * Returns { algorithm, found, status, path, events, metrics, nodeData }.
   */
  function runSearch(options) {
    const opts = options || {};
    const grid = opts.grid;
    const start = opts.start;
    const end = opts.end;
    const algorithm = opts.algorithm || 'bfs';
    const allowDiagonal = Boolean(opts.allowDiagonal);
    const heuristicType = resolveHeuristic(opts.heuristic, allowDiagonal);
    const recordEvents = opts.recordEvents !== false;

    const validation = validateGrid(grid, start, end);
    if (!validation.valid) {
      return {
        algorithm,
        found: false,
        status: 'invalid',
        error: validation.reason,
        path: [],
        events: [],
        metrics: {
          computeTimeMs: 0,
          nodesExplored: 0,
          nodesDiscovered: 0,
          maxFrontierSize: 0,
          pathLength: 0,
          pathNodes: 0,
          pathCost: 0
        }
      };
    }

    const rows = grid.length;
    const cols = grid[0].length;
    const total = rows * cols;
    const startIdx = start.r * cols + start.c;
    const endIdx = end.r * cols + end.c;
    const moves = allowDiagonal ? MOVES_8 : MOVES_4;

    if (startIdx === endIdx) {
      return {
        algorithm,
        found: true,
        status: 'trivial',
        path: [{ r: start.r, c: start.c }],
        events: recordEvents ? [{ type: 'visit', r: start.r, c: start.c, phase: 'destination' }] : [],
        metrics: {
          computeTimeMs: 0,
          nodesExplored: 1,
          nodesDiscovered: 1,
          maxFrontierSize: 1,
          pathLength: 0,
          pathNodes: 1,
          pathCost: 0
        }
      };
    }

    const events = recordEvents ? [] : null;
    const t0 = nowMs();

    let found = false;
    let path = [];
    let nodesExplored = 0;
    let nodesDiscovered = 0;
    let maxFrontierSize = 0;
    let meetingPoint = null;

    if (algorithm === 'bfs') {
      const seen = new Uint8Array(total);
      const prev = new Int32Array(total).fill(-1);
      const q = new FastQueue();
      q.push(startIdx);
      seen[startIdx] = 1;
      nodesDiscovered = 1;
      maxFrontierSize = 1;
      if (recordEvents) events.push({ type: 'frontier', r: start.r, c: start.c });

      while (q.size > 0) {
        const cur = q.shift();
        const r = Math.floor(cur / cols);
        const c = cur % cols;
        nodesExplored++;
        if (recordEvents) events.push({ type: 'visit', r, c });

        if (cur === endIdx) {
          found = true;
          break;
        }

        for (let i = 0; i < moves.length; i++) {
          const dr = moves[i][0];
          const dc = moves[i][1];
          if (!isWalkableNeighbor(grid, rows, cols, r, c, dr, dc)) continue;
          const nr = r + dr;
          const nc = c + dc;
          const nIdx = nr * cols + nc;
          if (!seen[nIdx]) {
            seen[nIdx] = 1;
            prev[nIdx] = cur;
            q.push(nIdx);
            nodesDiscovered++;
            if (recordEvents) events.push({ type: 'frontier', r: nr, c: nc });
          }
        }
        if (q.size > maxFrontierSize) maxFrontierSize = q.size;
      }
      if (found) path = reconstructPath(prev, startIdx, endIdx, cols);

    } else if (algorithm === 'dfs') {
      const seen = new Uint8Array(total);
      const prev = new Int32Array(total).fill(-1);
      const stack = [startIdx];
      seen[startIdx] = 1;
      nodesDiscovered = 1;
      maxFrontierSize = 1;
      if (recordEvents) events.push({ type: 'frontier', r: start.r, c: start.c });

      while (stack.length > 0) {
        const cur = stack.pop();
        const r = Math.floor(cur / cols);
        const c = cur % cols;
        nodesExplored++;
        if (recordEvents) events.push({ type: 'visit', r, c });

        if (cur === endIdx) {
          found = true;
          break;
        }

        for (let i = 0; i < moves.length; i++) {
          const dr = moves[i][0];
          const dc = moves[i][1];
          if (!isWalkableNeighbor(grid, rows, cols, r, c, dr, dc)) continue;
          const nr = r + dr;
          const nc = c + dc;
          const nIdx = nr * cols + nc;
          if (!seen[nIdx]) {
            seen[nIdx] = 1;
            prev[nIdx] = cur;
            stack.push(nIdx);
            nodesDiscovered++;
            if (recordEvents) events.push({ type: 'frontier', r: nr, c: nc });
          }
        }
        if (stack.length > maxFrontierSize) maxFrontierSize = stack.length;
      }
      if (found) path = reconstructPath(prev, startIdx, endIdx, cols);

    } else if (algorithm === 'dijkstra' || algorithm === 'astar') {
      const isAStar = algorithm === 'astar';
      const dist = new Float64Array(total).fill(Infinity);
      const closed = new Uint8Array(total);
      const discovered = new Uint8Array(total);
      const prev = new Int32Array(total).fill(-1);

      const heap = new MinHeap((a, b) => {
        if (a[0] !== b[0]) return a[0] - b[0];
        return a[1] - b[1]; // tie-break by smaller h (or g)
      });

      const h0 = isAStar ? computeHeuristic(start.r, start.c, end.r, end.c, heuristicType) : 0;
      dist[startIdx] = 0;
      discovered[startIdx] = 1;
      nodesDiscovered = 1;
      heap.push([h0, h0, 0, startIdx]);
      maxFrontierSize = 1;
      if (recordEvents) events.push({ type: 'frontier', r: start.r, c: start.c });

      while (heap.size > 0) {
        const entry = heap.pop();
        const curG = entry[2];
        const cur = entry[3];

        // Skip stale priority queue entries
        if (curG > dist[cur] || closed[cur]) continue;
        closed[cur] = 1;

        const r = Math.floor(cur / cols);
        const c = cur % cols;
        nodesExplored++;
        if (recordEvents) events.push({ type: 'visit', r, c });

        if (cur === endIdx) {
          found = true;
          break;
        }

        for (let i = 0; i < moves.length; i++) {
          const dr = moves[i][0];
          const dc = moves[i][1];
          const stepFactor = moves[i][2];
          if (!isWalkableNeighbor(grid, rows, cols, r, c, dr, dc)) continue;

          const nr = r + dr;
          const nc = c + dc;
          const nIdx = nr * cols + nc;
          if (closed[nIdx]) continue;

          const weight = grid[nr][nc].weight || 1;
          const tentativeG = curG + stepFactor * weight;
          if (tentativeG < dist[nIdx]) {
            dist[nIdx] = tentativeG;
            prev[nIdx] = cur;
            if (!discovered[nIdx]) {
              discovered[nIdx] = 1;
              nodesDiscovered++;
            }
            const h = isAStar ? computeHeuristic(nr, nc, end.r, end.c, heuristicType) : 0;
            heap.push([tentativeG + h, h, tentativeG, nIdx]);
            if (recordEvents) events.push({ type: 'frontier', r: nr, c: nc });
          }
        }
        if (heap.size > maxFrontierSize) maxFrontierSize = heap.size;
      }
      if (found) path = reconstructPath(prev, startIdx, endIdx, cols);

    } else if (algorithm === 'greedy') {
      const seen = new Uint8Array(total);
      const prev = new Int32Array(total).fill(-1);
      const heap = new MinHeap((a, b) => a[0] - b[0]);

      const h0 = computeHeuristic(start.r, start.c, end.r, end.c, heuristicType);
      seen[startIdx] = 1;
      nodesDiscovered = 1;
      heap.push([h0, startIdx]);
      maxFrontierSize = 1;
      if (recordEvents) events.push({ type: 'frontier', r: start.r, c: start.c });

      while (heap.size > 0) {
        const entry = heap.pop();
        const cur = entry[1];
        const r = Math.floor(cur / cols);
        const c = cur % cols;
        nodesExplored++;
        if (recordEvents) events.push({ type: 'visit', r, c });

        if (cur === endIdx) {
          found = true;
          break;
        }

        for (let i = 0; i < moves.length; i++) {
          const dr = moves[i][0];
          const dc = moves[i][1];
          if (!isWalkableNeighbor(grid, rows, cols, r, c, dr, dc)) continue;
          const nr = r + dr;
          const nc = c + dc;
          const nIdx = nr * cols + nc;
          if (!seen[nIdx]) {
            seen[nIdx] = 1;
            prev[nIdx] = cur;
            nodesDiscovered++;
            const h = computeHeuristic(nr, nc, end.r, end.c, heuristicType);
            heap.push([h, nIdx]);
            if (recordEvents) events.push({ type: 'frontier', r: nr, c: nc });
          }
        }
        if (heap.size > maxFrontierSize) maxFrontierSize = heap.size;
      }
      if (found) path = reconstructPath(prev, startIdx, endIdx, cols);

    } else if (algorithm === 'bidirectional') {
      const seenF = new Uint8Array(total);
      const seenB = new Uint8Array(total);
      const prevF = new Int32Array(total).fill(-1);
      const prevB = new Int32Array(total).fill(-1);
      const qF = new FastQueue();
      const qB = new FastQueue();

      qF.push(startIdx);
      qB.push(endIdx);
      seenF[startIdx] = 1;
      seenB[endIdx] = 1;
      nodesDiscovered = 2;
      maxFrontierSize = 2;

      if (recordEvents) {
        events.push({ type: 'frontier', r: start.r, c: start.c });
        events.push({ type: 'frontier', r: end.r, c: end.c });
      }

      let meetF = -1;
      let meetB = -1;

      function expandLayer(qOwn, seenOwn, seenOther, prevOwn, isForward) {
        const layerCount = qOwn.size;
        for (let step = 0; step < layerCount; step++) {
          const cur = qOwn.shift();
          const r = Math.floor(cur / cols);
          const c = cur % cols;
          nodesExplored++;
          if (recordEvents) events.push({ type: 'visit', r, c });

          for (let i = 0; i < moves.length; i++) {
            const dr = moves[i][0];
            const dc = moves[i][1];
            if (!isWalkableNeighbor(grid, rows, cols, r, c, dr, dc)) continue;
            const nr = r + dr;
            const nc = c + dc;
            const nIdx = nr * cols + nc;

            if (seenOther[nIdx]) {
              meetF = isForward ? cur : nIdx;
              meetB = isForward ? nIdx : cur;
              meetingPoint = { r: nr, c: nc };
              return true;
            }
            if (!seenOwn[nIdx]) {
              seenOwn[nIdx] = 1;
              prevOwn[nIdx] = cur;
              qOwn.push(nIdx);
              nodesDiscovered++;
              if (recordEvents) events.push({ type: 'frontier', r: nr, c: nc });
            }
          }
        }
        return false;
      }

      while (qF.size > 0 && qB.size > 0) {
        if (qF.size <= qB.size) {
          if (expandLayer(qF, seenF, seenB, prevF, true)) {
            found = true;
            break;
          }
        } else {
          if (expandLayer(qB, seenB, seenF, prevB, false)) {
            found = true;
            break;
          }
        }
        const totalFrontier = qF.size + qB.size;
        if (totalFrontier > maxFrontierSize) maxFrontierSize = totalFrontier;
      }

      if (found) {
        const left = reconstructPath(prevF, startIdx, meetF, cols);
        const right = [];
        let cur = meetB;
        while (cur !== -1) {
          right.push({ r: Math.floor(cur / cols), c: cur % cols });
          if (cur === endIdx) break;
          cur = prevB[cur];
        }
        path = left.concat(right);
      }
    } else {
      throw new Error(`Unknown pathfinding algorithm: ${algorithm}`);
    }

    const computeTimeMs = Math.max(0, nowMs() - t0);
    const pathCost = found ? computePathCost(grid, path) : 0;

    return {
      algorithm,
      found,
      status: found ? 'found' : 'unreachable',
      path,
      meetingPoint,
      events: events || [],
      heuristicUsed: algorithm === 'astar' || algorithm === 'greedy' ? heuristicType : null,
      admissibleHeuristic:
        algorithm === 'astar' ? isHeuristicAdmissible(heuristicType, allowDiagonal) : null,
      metrics: {
        computeTimeMs,
        nodesExplored,
        nodesDiscovered,
        maxFrontierSize,
        pathLength: found ? path.length - 1 : 0,
        pathNodes: found ? path.length : 0,
        pathCost
      }
    };
  }

  const ALGO_INFO = {
    bfs: {
      id: 'bfs',
      name: 'Breadth-First Search (BFS)',
      shortName: 'BFS',
      dataStructure: 'FIFO Queue',
      timeComplexity: 'O(V + E)',
      spaceComplexity: 'O(V)',
      guaranteesShortestUnweighted: true,
      guaranteesLowestWeightedCost: false,
      usesWeights: false,
      summary:
        'Explores the grid level by level outward from Start. Guarantees the minimum-step path on unweighted grids, but ignores terrain weights.',
      whenUseful: 'Unweighted grids, shortest hop count, uniform-cost mazes.',
      steps: [
        'Insert the starting cell into a FIFO queue and mark it seen.',
        'Dequeue the front cell and mark it as explored.',
        'Inspect all valid, unvisited neighboring cells.',
        'Record each neighbor’s predecessor and enqueue it onto the frontier.',
        'Stop immediately when the destination cell is dequeued.',
        'Backtrack through predecessors to reconstruct the shortest path.'
      ]
    },
    dfs: {
      id: 'dfs',
      name: 'Depth-First Search (DFS)',
      shortName: 'DFS',
      dataStructure: 'LIFO Stack',
      timeComplexity: 'O(V + E)',
      spaceComplexity: 'O(V)',
      guaranteesShortestUnweighted: false,
      guaranteesLowestWeightedCost: false,
      usesWeights: false,
      summary:
        'Plunges down one corridor as far as possible before backtracking. Finds a valid path if one exists, but shortest-path optimality is NOT guaranteed.',
      whenUseful: 'Connectivity checks, cycle detection, topological puzzles, memory-light traversal.',
      steps: [
        'Push the starting cell onto a LIFO stack and mark it seen.',
        'Pop the most recently added cell from the top of the stack.',
        'If it is the destination, terminate and reconstruct the discovered path.',
        'Otherwise push unvisited traversable neighbors onto the stack.',
        'Backtrack naturally when a dead end is reached.',
        'Trace predecessor links (note: the resulting path is often suboptimal).'
      ]
    },
    astar: {
      id: 'astar',
      name: 'A* Search',
      shortName: 'A*',
      dataStructure: 'Min-Heap Priority Queue (f = g + h)',
      timeComplexity: 'O(E log V)',
      spaceComplexity: 'O(V)',
      guaranteesShortestUnweighted: true,
      guaranteesLowestWeightedCost: true,
      usesWeights: true,
      summary:
        'Combines exact path cost g(n) with an admissible heuristic h(n) estimating distance to Destination. Optimal when h(n) never overestimates true remaining cost.',
      whenUseful: 'Games, robotics, weighted maps where a reliable distance heuristic is known.',
      steps: [
        'Initialize g(start) = 0 and push start with f = h(start) into a min-heap.',
        'Pop the frontier cell with the lowest f(n) = g(n) + h(n).',
        'Skip stale heap entries if a cheaper g(n) was already finalized.',
        'For each neighbor, compute tentative_g = g(cur) + stepWeight.',
        'If tentative_g improves g(neighbor), update predecessor and push to heap.',
        'Stop when destination is popped; reconstruct the minimum-cost optimal path.'
      ]
    },
    dijkstra: {
      id: 'dijkstra',
      name: "Dijkstra's Algorithm",
      shortName: 'Dijkstra',
      dataStructure: 'Min-Heap Priority Queue (by g)',
      timeComplexity: 'O(E log V)',
      spaceComplexity: 'O(V)',
      guaranteesShortestUnweighted: true,
      guaranteesLowestWeightedCost: true,
      usesWeights: true,
      summary:
        'Expands cells strictly in order of accumulated traversal cost g(n). Equivalent to A* with h(n) = 0; guarantees minimum-cost paths across weighted terrain.',
      whenUseful: 'Weighted graphs, multi-target shortest paths, maps without reliable heuristics.',
      steps: [
        'Set distance(start) = 0 and all other cells to Infinity.',
        'Pop the unclosed cell with smallest accumulated cost g(n).',
        'Discard stale heap entries whose cost exceeds recorded best distance.',
        'Relax each neighbor using its terrain cost (1, 3, 5, or 10) and step factor.',
        'Push improved neighbors into the priority queue.',
        'Stop when destination is finalized and reconstruct the least-cost path.'
      ]
    },
    greedy: {
      id: 'greedy',
      name: 'Greedy Best-First Search',
      shortName: 'Greedy Best-First',
      dataStructure: 'Min-Heap Priority Queue (by h)',
      timeComplexity: 'O(E log V)',
      spaceComplexity: 'O(V)',
      guaranteesShortestUnweighted: false,
      guaranteesLowestWeightedCost: false,
      usesWeights: false,
      summary:
        'Always expands the frontier cell closest to Destination according to heuristic h(n) alone. Often explores very few nodes, but ignores g(n) and sacrifices optimality.',
      whenUseful: 'Fast approximate pathfinding on open maps where speed beats optimality.',
      steps: [
        'Compute heuristic h(start) and insert start into a min-heap.',
        'Pop the cell with the smallest estimated distance h(n) to Destination.',
        'If Destination is reached, reconstruct the path immediately.',
        'Push unvisited neighbors prioritized strictly by h(neighbor).',
        'Notice how concave walls or high-cost mud/water can trap or mislead greedy steps.'
      ]
    },
    bidirectional: {
      id: 'bidirectional',
      name: 'Bidirectional BFS',
      shortName: 'Bidirectional BFS',
      dataStructure: 'Dual FIFO Queues (Start + End)',
      timeComplexity: 'O(b^(d/2))',
      spaceComplexity: 'O(b^(d/2))',
      guaranteesShortestUnweighted: true,
      guaranteesLowestWeightedCost: false,
      usesWeights: false,
      summary:
        'Runs two synchronized BFS layers simultaneously from Start and Destination, meeting in the middle. Dramatically cuts explored nodes on large unweighted grids.',
      whenUseful: 'Unweighted shortest paths when both Start and Destination states are known.',
      steps: [
        'Initialize two FIFO queues: forward from Start and backward from Destination.',
        'Expand the smaller frontier one full BFS distance layer at a time.',
        'Mark visited cells separately for forward and backward searches.',
        'Detect the first neighbor already seen by the opposite search.',
        'Join the forward prefix and backward suffix at the meeting edge.',
        'Return the guaranteed shortest unweighted path.'
      ]
    }
  };

  const api = {
    MOVES_4,
    MOVES_8,
    MinHeap,
    FastQueue,
    validateGrid,
    resolveHeuristic,
    computeHeuristic,
    isHeuristicAdmissible,
    computePathCost,
    verifyPath,
    runSearch,
    ALGO_INFO
  };

  ns.Pathfinding = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
