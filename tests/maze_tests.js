'use strict';

const assert = require('assert');
const RNG = require('../web/rng.js');
const Generators = require('../web/maze-generators.js');
const Pathfinding = require('../web/pathfinding.js');
const IO = require('../web/io.js');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL  ${name}\n      ${err.stack || err.message}`);
  }
}

// 1 & 2. Maze Generation Connectivity & Perfect Maze Properties
for (const algo of ['backtracker', 'prims', 'kruskals']) {
  test(`1-2. Perfect maze connectivity & single-path tree (${algo}, 25x25)`, () => {
    const m = Generators.generateMaze({ algorithm: algo, rows: 25, cols: 25, seed: 'test-seed-25' });
    const check = Generators.verifyPerfectMaze(m.grid);
    assert.strictEqual(check.valid, true, check.reason);
    assert.strictEqual(check.isConnected, true);
    assert.strictEqual(check.isAcyclic, true);
    assert.strictEqual(m.isPerfect, true);
  });

  test(`1-2b. Even dimensions handled cleanly (${algo}, 20x24)`, () => {
    const m = Generators.generateMaze({ algorithm: algo, rows: 20, cols: 24, seed: 'even-test' });
    const check = Generators.verifyPerfectMaze(m.grid);
    assert.strictEqual(check.valid, true, check.reason);
    assert.strictEqual(m.grid[m.start.r][m.start.c].wall, false);
    assert.strictEqual(m.grid[m.end.r][m.end.c].wall, false);
  });
}

test('1c. Seeded generation is deterministic', () => {
  const a = Generators.generateMaze({ algorithm: 'kruskals', rows: 21, cols: 21, seed: 'repro-42' });
  const b = Generators.generateMaze({ algorithm: 'kruskals', rows: 21, cols: 21, seed: 'repro-42' });
  assert.deepStrictEqual(a.grid, b.grid);
});

// 3. BFS Shortest Path & Path Integrity
test('3. BFS finds shortest path and passes path integrity checks', () => {
  // Grid with two routes: short route (10 steps) vs longer detour (14 steps)
  const grid = Generators.createGrid(9, 9, false);
  for (let i = 0; i < 9; i++) {
    grid[0][i].wall = true;
    grid[8][i].wall = true;
    grid[i][0].wall = true;
    grid[i][8].wall = true;
  }
  grid[2][3].wall = true;
  grid[3][3].wall = true;
  const start = { r: 2, c: 2 };
  const end = { r: 2, c: 6 };
  const res = Pathfinding.runSearch({ grid, start, end, algorithm: 'bfs' });
  assert.strictEqual(res.found, true);
  assert.strictEqual(Pathfinding.verifyPath(grid, res.path, start, end, false), true);
  assert.strictEqual(res.metrics.pathLength, 6);
  assert.strictEqual(res.metrics.pathLength, res.path.length - 1);
});

// 4. DFS Path Validity
test('4. DFS finds valid path on connected maze', () => {
  const m = Generators.generateMaze({ algorithm: 'backtracker', rows: 25, cols: 25, seed: 'dfs-valid' });
  const res = Pathfinding.runSearch({ grid: m.grid, start: m.start, end: m.end, algorithm: 'dfs' });
  assert.strictEqual(res.found, true);
  assert.strictEqual(Pathfinding.verifyPath(m.grid, res.path, m.start, m.end, false), true);
});

// 5 & 6. A* and Dijkstra Optimality on Unweighted & Weighted Grids
test('5. A* matches BFS shortest path length on unweighted 4-dir and 8-dir grids', () => {
  for (const diag of [false, true]) {
    const m = Generators.generateMaze({ algorithm: 'obstacles', rows: 25, cols: 25, seed: 'unweighted-cmp', obstacleDensity: 0.22 });
    const bfs = Pathfinding.runSearch({ grid: m.grid, start: m.start, end: m.end, algorithm: 'bfs', allowDiagonal: diag });
    const astar = Pathfinding.runSearch({ grid: m.grid, start: m.start, end: m.end, algorithm: 'astar', allowDiagonal: diag });
    const bidir = Pathfinding.runSearch({ grid: m.grid, start: m.start, end: m.end, algorithm: 'bidirectional', allowDiagonal: diag });
    assert.strictEqual(bfs.found, true);
    assert.strictEqual(astar.found, true);
    assert.strictEqual(bidir.found, true);
    assert.strictEqual(Pathfinding.verifyPath(m.grid, bidir.path, m.start, m.end, diag), true);
    assert.strictEqual(bidir.metrics.pathLength, bfs.metrics.pathLength);
    if (!diag) {
      assert.strictEqual(astar.metrics.pathLength, bfs.metrics.pathLength);
    } else {
      assert(Math.abs(astar.metrics.pathCost - bfs.metrics.pathCost) <= Math.SQRT2 * 2 + 1e-6);
      const dijk = Pathfinding.runSearch({ grid: m.grid, start: m.start, end: m.end, algorithm: 'dijkstra', allowDiagonal: true });
      assert(Math.abs(astar.metrics.pathCost - dijk.metrics.pathCost) < 1e-9);
    }
  }
});

// 7. Weighted Terrain: Dijkstra & A* beat BFS on cost
test('7. Weighted terrain: Dijkstra and A* find lower-cost detour than unweighted BFS', () => {
  const grid = Generators.createGrid(7, 7, false);
  const start = { r: 3, c: 1 };
  const end = { r: 3, c: 5 };
  // Direct row 3 middle cells are Difficult (cost 10 each), while row 1 & 2 detour costs 1 per cell
  grid[3][2].weight = 10;
  grid[3][3].weight = 10;
  grid[3][4].weight = 10;

  const bfs = Pathfinding.runSearch({ grid, start, end, algorithm: 'bfs' });
  const dijk = Pathfinding.runSearch({ grid, start, end, algorithm: 'dijkstra' });
  const astar = Pathfinding.runSearch({ grid, start, end, algorithm: 'astar' });

  assert.strictEqual(bfs.found, true);
  assert.strictEqual(dijk.found, true);
  assert.strictEqual(astar.found, true);
  // BFS walks straight through 10+10+10+1 = 31
  assert.strictEqual(bfs.metrics.pathLength, 4);
  assert.strictEqual(bfs.metrics.pathCost, 31);
  // Dijkstra & A* detour around row 2 or 4: 6 steps of cost 1 = 6
  assert.strictEqual(dijk.metrics.pathCost, 6);
  assert.strictEqual(astar.metrics.pathCost, 6);
  assert.strictEqual(Pathfinding.verifyPath(grid, dijk.path, start, end, false), true);
  assert.strictEqual(Pathfinding.verifyPath(grid, astar.path, start, end, false), true);
});

// 8. Unreachable Destination
test('8. Unreachable destination returns found=false across all algorithms', () => {
  const grid = Generators.createGrid(9, 9, false);
  const start = { r: 1, c: 1 };
  const end = { r: 7, c: 7 };
  for (let i = 0; i < 9; i++) grid[4][i].wall = true;

  for (const algo of ['bfs', 'dfs', 'astar', 'dijkstra', 'greedy', 'bidirectional']) {
    const res = Pathfinding.runSearch({ grid, start, end, algorithm: algo });
    assert.strictEqual(res.found, false, `${algo} should report unreachable`);
    assert.strictEqual(res.status, 'unreachable');
    assert.strictEqual(res.path.length, 0);
  }
});

// 9. Start Equals Destination
test('9. Start equals destination returns trivial length-0 path', () => {
  const grid = Generators.createGrid(7, 7, false);
  const pos = { r: 3, c: 3 };
  for (const algo of ['bfs', 'dfs', 'astar', 'dijkstra', 'greedy', 'bidirectional']) {
    const res = Pathfinding.runSearch({ grid, start: pos, end: pos, algorithm: algo });
    assert.strictEqual(res.found, true);
    assert.strictEqual(res.status, 'trivial');
    assert.strictEqual(res.metrics.pathLength, 0);
    assert.strictEqual(res.metrics.pathCost, 0);
    assert.deepStrictEqual(res.path, [pos]);
  }
});

// 10. Invalid Grid Dimensions
test('10. Invalid grid dimensions are rejected cleanly', () => {
  assert.throws(() => Generators.createGrid(3, 10, true), RangeError);
  assert.throws(() => Generators.createGrid(10, 105, true), RangeError);
  assert.throws(() => Generators.createGrid(10.5, 10, true), RangeError);
  const res = Pathfinding.runSearch({ grid: [[{ wall: false }]], start: { r: 0, c: 0 }, end: { r: 0, c: 0 }, algorithm: 'bfs' });
  assert.strictEqual(res.status, 'invalid');
  assert.strictEqual(res.found, false);
});

// 11. Start / Destination Validation
test('11. Start or destination on wall or out of bounds fails validation', () => {
  const grid = Generators.createGrid(7, 7, false);
  grid[1][1].wall = true;
  const r1 = Pathfinding.validateGrid(grid, { r: 1, c: 1 }, { r: 5, c: 5 });
  assert.strictEqual(r1.valid, false);
  const r2 = Pathfinding.validateGrid(grid, { r: 2, c: 2 }, { r: 99, c: 2 });
  assert.strictEqual(r2.valid, false);
  const r3 = Pathfinding.runSearch({ grid, start: { r: 1, c: 1 }, end: { r: 5, c: 5 }, algorithm: 'astar' });
  assert.strictEqual(r3.status, 'invalid');
});

// 12. Imported Maze Validation
test('12. Imported maze JSON validator handles valid and malformed inputs safely', () => {
  const m = Generators.generateMaze({ algorithm: 'prims', rows: 15, cols: 15, seed: 'io-test', includeWeights: true });
  const serialized = IO.serializeMaze({ ...m, generator: 'prims', allowDiagonal: false });
  const ok = IO.validateImportedMaze(JSON.stringify(serialized));
  assert.strictEqual(ok.valid, true);
  assert.strictEqual(ok.maze.rows, 15);

  assert.strictEqual(IO.validateImportedMaze('{bad json').valid, false);
  assert.strictEqual(IO.validateImportedMaze(JSON.stringify({ rows: 2, cols: 2, grid: [] })).valid, false);

  const badWeight = JSON.parse(JSON.stringify(serialized));
  badWeight.grid[2][2].weight = 999;
  assert.strictEqual(IO.validateImportedMaze(badWeight).valid, false);

  const wallStart = JSON.parse(JSON.stringify(serialized));
  wallStart.grid[wallStart.start.r][wallStart.start.c].wall = true;
  assert.strictEqual(IO.validateImportedMaze(wallStart).valid, false);
});

// 13. Algorithm Comparison Consistency
test('13. Comparison consistency across all 6 algorithms on identical weighted & unweighted mazes', () => {
  const m = Generators.generateMaze({
    algorithm: 'weighted',
    rows: 25,
    cols: 25,
    seed: 'cmp-consistency',
    obstacleDensity: 0.2,
    terrainCoverage: 0.4
  });
  const algos = ['bfs', 'dfs', 'astar', 'dijkstra', 'greedy', 'bidirectional'];
  const outputs = {};
  for (const algo of algos) {
    outputs[algo] = Pathfinding.runSearch({ grid: m.grid, start: m.start, end: m.end, algorithm: algo });
    if (outputs[algo].found) {
      assert.strictEqual(
        Pathfinding.verifyPath(m.grid, outputs[algo].path, m.start, m.end, false),
        true,
        `${algo} returned invalid path`
      );
    }
  }
  assert.strictEqual(outputs.bfs.found, outputs.dijkstra.found);
  if (outputs.bfs.found) {
    assert.strictEqual(outputs.bfs.metrics.pathLength, outputs.bidirectional.metrics.pathLength);
    assert(Math.abs(outputs.astar.metrics.pathCost - outputs.dijkstra.metrics.pathCost) < 1e-9);
    assert(outputs.dijkstra.metrics.pathCost <= outputs.bfs.metrics.pathCost + 1e-9);
    assert(outputs.dijkstra.metrics.pathCost <= outputs.dfs.metrics.pathCost + 1e-9);
    assert(outputs.dijkstra.metrics.pathCost <= outputs.greedy.metrics.pathCost + 1e-9);
  }
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
