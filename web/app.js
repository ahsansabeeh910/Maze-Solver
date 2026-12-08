(function (global) {
  'use strict';

  const MS = global.MazeSolver;
  const { RNG, Generators, Pathfinding, Renderer, Charts, IO } = MS;

  const ALGO_ORDER = ['bfs', 'dfs', 'astar', 'dijkstra', 'greedy', 'bidirectional'];

  const state = {
    rows: 25,
    cols: 25,
    seed: RNG.randomSeedString(),
    generator: 'backtracker',
    obstacleDensity: 0.28,
    includeWeights: false,
    terrainCoverage: 0.38,
    algorithm: 'bfs',
    heuristic: 'auto',
    allowDiagonal: false,
    brush: 'wall',
    speed: 65,
    grid: null,
    searchState: null,
    start: { r: 1, c: 1 },
    end: { r: 23, c: 23 },
    isPerfect: true,

    // Playback state
    animStatus: 'idle', // 'idle' | 'running' | 'paused' | 'completed'
    currentResult: null,
    eventIdx: 0,
    pathIdx: 0,
    rafId: null,
    lastFrameTs: 0,
    accumulator: 0,
    vizElapsedMs: 0,
    isPointerDown: false,
    comparisonResults: []
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  let renderer = null;

  function initSearchGrid(rows, cols) {
    state.searchState = Array.from({ length: rows }, () => new Uint8Array(cols));
  }

  function formatMs(ms) {
    if (ms === 0) return '0.00 ms';
    if (ms < 0.01) return '< 0.01 ms';
    return `${ms.toFixed(2)} ms`;
  }

  function showValidation(msg) {
    const banner = $('validationBanner');
    if (!msg) {
      banner.textContent = '';
      banner.classList.remove('visible');
    } else {
      banner.textContent = msg;
      banner.classList.add('visible');
    }
  }

  function updateMazeBadges() {
    const typeBadge = $('mazeTypeBadge');
    const validation = Pathfinding.validateGrid(state.grid, state.start, state.end);
    if (!validation.valid) {
      typeBadge.textContent = 'Invalid Grid';
      typeBadge.className = 'badge badge-invalid';
      showValidation(validation.reason);
      return false;
    }
    showValidation('');

    if (state.isPerfect) {
      const check = Generators.verifyPerfectMaze(state.grid);
      if (check.valid) {
        typeBadge.textContent = 'Perfect Maze (Unique Path)';
        typeBadge.className = 'badge badge-perfect';
      } else {
        state.isPerfect = false;
        typeBadge.textContent = 'Obstacle / Edited Grid';
        typeBadge.className = 'badge badge-obstacle';
      }
    } else {
      typeBadge.textContent = hasAnyWeights() ? 'Weighted Obstacle Grid' : 'Obstacle / Edited Grid';
      typeBadge.className = 'badge badge-obstacle';
    }
    return true;
  }

  function hasAnyWeights() {
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        if (!state.grid[r][c].wall && state.grid[r][c].weight > 1) return true;
      }
    }
    return false;
  }

  function countOpenCells() {
    let open = 0;
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        if (!state.grid[r][c].wall) open++;
      }
    }
    return open;
  }

  function resizeCanvasAndRender() {
    const frame = $('canvasFrame');
    renderer.resize(state.rows, state.cols, frame.clientWidth, Math.max(460, window.innerHeight - 250));
    const shownPath =
      state.currentResult && state.pathIdx > 1
        ? state.currentResult.path.slice(0, state.pathIdx)
        : null;
    renderer.renderAll(state.grid, state.searchState, state.start, state.end, shownPath);
  }

  function generateNewMaze(keepSeed) {
    stopAnimationLoop();
    const rowsInput = parseInt($('inputRows').value, 10);
    const colsInput = parseInt($('inputCols').value, 10);

    if (
      !Number.isInteger(rowsInput) ||
      !Number.isInteger(colsInput) ||
      rowsInput < Generators.MIN_DIM ||
      rowsInput > Generators.MAX_DIM ||
      colsInput < Generators.MIN_DIM ||
      colsInput > Generators.MAX_DIM
    ) {
      showValidation(
        `Invalid dimensions: rows and columns must be integers between ${Generators.MIN_DIM} and ${Generators.MAX_DIM}.`
      );
      return;
    }

    state.rows = rowsInput;
    state.cols = colsInput;
    if (!keepSeed) {
      const typed = $('inputSeed').value.trim();
      state.seed = typed || RNG.randomSeedString();
    } else {
      state.seed = $('inputSeed').value.trim() || RNG.randomSeedString();
    }
    $('inputSeed').value = state.seed;

    const generated = Generators.generateMaze({
      algorithm: state.generator,
      rows: state.rows,
      cols: state.cols,
      seed: state.seed,
      obstacleDensity: state.obstacleDensity,
      includeWeights: state.includeWeights,
      terrainCoverage: state.terrainCoverage
    });

    state.grid = generated.grid;
    state.start = generated.start;
    state.end = generated.end;
    state.isPerfect = generated.isPerfect;

    clearSearchOnly();
    updateMazeBadges();
    updateMazeInfoPanel();
    resizeCanvasAndRender();
  }

  function clearAllWalls() {
    stopAnimationLoop();
    state.grid = Generators.createGrid(state.rows, state.cols, false);
    for (let r = 0; r < state.rows; r++) {
      state.grid[r][0].wall = true;
      state.grid[r][state.cols - 1].wall = true;
    }
    for (let c = 0; c < state.cols; c++) {
      state.grid[0][c].wall = true;
      state.grid[state.rows - 1][c].wall = true;
    }
    state.grid[state.start.r][state.start.c].wall = false;
    state.grid[state.end.r][state.end.c].wall = false;
    state.isPerfect = false;
    clearSearchOnly();
    updateMazeBadges();
    updateMazeInfoPanel();
    resizeCanvasAndRender();
  }

  function scatterWeightsOnCurrentGrid() {
    stopAnimationLoop();
    const rng = RNG.createRNG(`${state.seed}-weights-${Date.now()}`);
    Generators.applyWeightedTerrain(state.grid, state.start, state.end, rng, state.terrainCoverage);
    clearSearchOnly();
    updateMazeBadges();
    updateMazeInfoPanel();
    resizeCanvasAndRender();
  }

  function clearSearchOnly() {
    stopAnimationLoop();
    initSearchGrid(state.rows, state.cols);
    state.animStatus = 'idle';
    state.currentResult = null;
    state.eventIdx = 0;
    state.pathIdx = 0;
    state.vizElapsedMs = 0;
    updatePlaybackButtons();
    updateMetricsPanel();
    updateAlgoInfoPanel();
    if (renderer && state.grid) {
      renderer.renderAll(state.grid, state.searchState, state.start, state.end, null);
    }
  }

  function stopAnimationLoop() {
    if (state.rafId != null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }

  function prepareSearch() {
    if (!updateMazeBadges()) return false;
    initSearchGrid(state.rows, state.cols);
    state.eventIdx = 0;
    state.pathIdx = 0;
    state.vizElapsedMs = 0;
    state.accumulator = 0;

    state.currentResult = Pathfinding.runSearch({
      grid: state.grid,
      start: state.start,
      end: state.end,
      algorithm: state.algorithm,
      allowDiagonal: state.allowDiagonal,
      heuristic: state.heuristic,
      recordEvents: true
    });

    if (state.currentResult.status === 'invalid') {
      showValidation(state.currentResult.error);
      state.animStatus = 'idle';
      updateMetricsPanel();
      return false;
    }
    return true;
  }

  function applyNextEvent() {
    const res = state.currentResult;
    if (!res) return false;
    const dirty = [];

    if (state.eventIdx < res.events.length) {
      const ev = res.events[state.eventIdx++];
      if (ev.type === 'frontier') {
        if (state.searchState[ev.r][ev.c] === 0) {
          state.searchState[ev.r][ev.c] = 1;
          dirty.push({ r: ev.r, c: ev.c });
        }
      } else if (ev.type === 'visit') {
        state.searchState[ev.r][ev.c] = 2;
        dirty.push({ r: ev.r, c: ev.c });
      }
      if (dirty.length > 0) {
        renderer.renderCells(state.grid, state.searchState, state.start, state.end, dirty);
      }
      return true;
    }

    if (res.found && state.pathIdx < res.path.length) {
      const pt = res.path[state.pathIdx++];
      state.searchState[pt.r][pt.c] = 3;
      renderer.renderCells(state.grid, state.searchState, state.start, state.end, [pt]);
      if (state.pathIdx > 1) {
        renderer.drawPathOverlay(res.path.slice(0, state.pathIdx));
      }
      return true;
    }

    return false;
  }

  function finishVisualization() {
    stopAnimationLoop();
    state.animStatus = 'completed';
    updatePlaybackButtons();
    updateMetricsPanel();
    updateAlgoInfoPanel();
  }

  function revealInstant() {
    const res = state.currentResult;
    if (!res) return;
    while (state.eventIdx < res.events.length) {
      const ev = res.events[state.eventIdx++];
      if (ev.type === 'frontier' && state.searchState[ev.r][ev.c] === 0) {
        state.searchState[ev.r][ev.c] = 1;
      } else if (ev.type === 'visit') {
        state.searchState[ev.r][ev.c] = 2;
      }
    }
    if (res.found) {
      for (let i = 0; i < res.path.length; i++) {
        const pt = res.path[i];
        state.searchState[pt.r][pt.c] = 3;
      }
      state.pathIdx = res.path.length;
    }
    renderer.renderAll(state.grid, state.searchState, state.start, state.end, res.found ? res.path : null);
    finishVisualization();
  }

  function getEventsPerSecond() {
    if (state.speed >= 100) return Infinity;
    // Exponential curve from 12 events/s at speed=1 to ~2400 events/s at speed=99
    return 12 * Math.pow(1.055, state.speed - 1);
  }

  function animationLoop(ts) {
    if (state.animStatus !== 'running') return;
    if (!state.lastFrameTs) state.lastFrameTs = ts;
    const dt = Math.min(100, ts - state.lastFrameTs);
    state.lastFrameTs = ts;
    state.vizElapsedMs += dt;

    const rate = getEventsPerSecond();
    if (!Number.isFinite(rate)) {
      revealInstant();
      return;
    }

    state.accumulator += (dt / 1000) * rate;
    let steps = Math.floor(state.accumulator);
    state.accumulator -= steps;
    steps = Math.min(steps, 250);

    let active = true;
    const dirty = [];
    let drewPathStep = false;
    const res = state.currentResult;

    for (let s = 0; s < steps; s++) {
      if (state.eventIdx < res.events.length) {
        const ev = res.events[state.eventIdx++];
        if (ev.type === 'frontier') {
          if (state.searchState[ev.r][ev.c] === 0) {
            state.searchState[ev.r][ev.c] = 1;
            dirty.push({ r: ev.r, c: ev.c });
          }
        } else if (ev.type === 'visit') {
          state.searchState[ev.r][ev.c] = 2;
          dirty.push({ r: ev.r, c: ev.c });
        }
      } else if (res.found && state.pathIdx < res.path.length) {
        const pt = res.path[state.pathIdx++];
        state.searchState[pt.r][pt.c] = 3;
        dirty.push({ r: pt.r, c: pt.c });
        drewPathStep = true;
      } else {
        active = false;
        break;
      }
    }

    if (dirty.length > 0) {
      renderer.renderCells(state.grid, state.searchState, state.start, state.end, dirty);
    }
    if (drewPathStep && state.pathIdx > 1) {
      renderer.drawPathOverlay(res.path.slice(0, state.pathIdx));
    }

    updateMetricsPanel();
    updateAlgoInfoPanel();

    if (!active) {
      finishVisualization();
    } else {
      state.rafId = requestAnimationFrame(animationLoop);
    }
  }

  function startSearch() {
    stopAnimationLoop();
    if (!prepareSearch()) return;
    renderer.renderAll(state.grid, state.searchState, state.start, state.end, null);

    if (state.speed >= 100) {
      revealInstant();
      return;
    }
    state.animStatus = 'running';
    state.lastFrameTs = 0;
    updatePlaybackButtons();
    updateMetricsPanel();
    updateAlgoInfoPanel();
    state.rafId = requestAnimationFrame(animationLoop);
  }

  function togglePauseResume() {
    if (state.animStatus === 'running') {
      stopAnimationLoop();
      state.animStatus = 'paused';
      updatePlaybackButtons();
      updateMetricsPanel();
    } else if (state.animStatus === 'paused') {
      state.animStatus = 'running';
      state.lastFrameTs = 0;
      updatePlaybackButtons();
      updateMetricsPanel();
      state.rafId = requestAnimationFrame(animationLoop);
    } else {
      startSearch();
    }
  }

  function stepSearch() {
    if (state.animStatus === 'idle' || state.animStatus === 'completed') {
      if (!prepareSearch()) return;
      renderer.renderAll(state.grid, state.searchState, state.start, state.end, null);
      state.animStatus = 'paused';
    } else if (state.animStatus === 'running') {
      stopAnimationLoop();
      state.animStatus = 'paused';
    }

    const advanced = applyNextEvent();
    if (!advanced) {
      finishVisualization();
    } else {
      updatePlaybackButtons();
      updateMetricsPanel();
      updateAlgoInfoPanel();
    }
  }

  function updatePlaybackButtons() {
    const btnPause = $('btnPause');
    const btnStart = $('btnStart');
    if (state.animStatus === 'running') {
      btnPause.textContent = 'Pause';
      btnStart.textContent = 'Restart';
    } else if (state.animStatus === 'paused') {
      btnPause.textContent = 'Resume';
      btnStart.textContent = 'Restart';
    } else {
      btnPause.textContent = 'Pause';
      btnStart.textContent = 'Run Search';
    }
  }

  function updateMetricsPanel() {
    const pill = $('statusPill');
    const res = state.currentResult;

    if (state.animStatus === 'idle' || !res) {
      pill.textContent = 'Idle';
      pill.className = 'status-pill status-idle';
      $('mComputeTime').textContent = '—';
      $('mVizTime').textContent = '0.00 ms';
      $('mTotalTime').textContent = '—';
      $('mExplored').textContent = '0';
      $('mDiscovered').textContent = '0';
      $('mFrontier').textContent = '0';
      $('mPathLen').textContent = '0';
      $('mPathCost').textContent = '0';
      return;
    }

    if (state.animStatus === 'running') {
      pill.textContent = 'Exploring...';
      pill.className = 'status-pill status-running';
    } else if (state.animStatus === 'paused') {
      pill.textContent = 'Paused';
      pill.className = 'status-pill status-paused';
    } else if (res.found) {
      pill.textContent = res.status === 'trivial' ? 'Start = Dest' : 'Path Found';
      pill.className = 'status-pill status-found';
    } else {
      pill.textContent = 'No Path';
      pill.className = 'status-pill status-unreachable';
    }

    const m = res.metrics;
    $('mComputeTime').textContent = formatMs(m.computeTimeMs);
    $('mVizTime').textContent = formatMs(state.vizElapsedMs);
    $('mTotalTime').textContent = formatMs(m.computeTimeMs + state.vizElapsedMs);
    $('mExplored').textContent = String(m.nodesExplored);
    $('mDiscovered').textContent = String(m.nodesDiscovered);
    $('mFrontier').textContent = String(m.maxFrontierSize);
    $('mPathLen').textContent = res.found ? `${m.pathLength} steps` : '—';
    $('mPathCost').textContent = res.found
      ? Number.isInteger(m.pathCost)
        ? String(m.pathCost)
        : m.pathCost.toFixed(2)
      : '—';
  }

  function updateMazeInfoPanel() {
    const open = countOpenCells();
    const total = state.rows * state.cols;
    $('infoGridDims').textContent = `${state.rows} × ${state.cols} (${total})`;
    $('infoOpenCells').textContent = `${open} / ${total}`;
    $('infoStartEnd').textContent = `(${state.start.r},${state.start.c}) → (${state.end.r},${state.end.c})`;
    $('infoMovement').textContent = state.allowDiagonal ? '8-Dir (Diagonal)' : '4-Dir (Orthogonal)';
  }

  function getActiveStepIndex() {
    if (state.animStatus === 'idle' || !state.currentResult) return -1;
    if (state.animStatus === 'completed') return 5;
    if (state.eventIdx === 0) return 0;
    if (state.pathIdx > 0) return 5;
    if (state.eventIdx < state.currentResult.events.length) return 2;
    return 4;
  }

  function updateAlgoInfoPanel() {
    const info = Pathfinding.ALGO_INFO[state.algorithm];
    $('infoAlgoName').textContent = info.name;
    $('infoDataStruct').textContent = info.dataStructure;
    $('infoTimeComp').textContent = info.timeComplexity;
    $('infoSpaceComp').textContent = info.spaceComplexity;
    $('infoOptimal').textContent = info.guaranteesLowestWeightedCost
      ? 'Yes (Weighted & Unweighted)'
      : info.guaranteesShortestUnweighted
      ? 'Yes (Unweighted only)'
      : 'No (Not guaranteed)';
    $('infoSummary').textContent = info.summary;
    $('infoWhenUseful').textContent = info.whenUseful;

    const warn = $('heuristicWarning');
    const resolvedH = Pathfinding.resolveHeuristic(state.heuristic, state.allowDiagonal);
    if (state.algorithm === 'astar' && !Pathfinding.isHeuristicAdmissible(resolvedH, state.allowDiagonal)) {
      warn.textContent =
        'Note: Manhattan heuristic can overestimate 8-direction diagonal steps (diagonal cost √2 ≈ 1.41). Use Octile or Euclidean for guaranteed optimality.';
      warn.style.display = 'block';
    } else if (!info.usesWeights && hasAnyWeights()) {
      warn.textContent =
        `${info.shortName} ignores terrain weights during search (treats all passages as cost 1). Switch to Dijkstra or A* to minimize weighted cost.`;
      warn.style.display = 'block';
    } else {
      warn.style.display = 'none';
    }

    const activeStep = getActiveStepIndex();
    const list = $('algoSteps');
    list.innerHTML = '';
    info.steps.forEach((txt, idx) => {
      const li = document.createElement('li');
      li.textContent = txt;
      if (idx === activeStep) li.className = 'active-step';
      list.appendChild(li);
    });
  }

  function applyBrushAt(cell) {
    if (!cell) return;
    const { r, c } = cell;
    const isStart = r === state.start.r && c === state.start.c;
    const isEnd = r === state.end.r && c === state.end.c;

    if (state.brush === 'start') {
      if (isEnd) {
        showValidation('Start cannot overlap Destination.');
        return;
      }
      if (state.grid[r][c].wall) {
        showValidation('Cannot place Start on a wall. Erase the wall first.');
        return;
      }
      state.start = { r, c };
    } else if (state.brush === 'end') {
      if (isStart) {
        showValidation('Destination cannot overlap Start.');
        return;
      }
      if (state.grid[r][c].wall) {
        showValidation('Cannot place Destination on a wall. Erase the wall first.');
        return;
      }
      state.end = { r, c };
    } else {
      if (isStart || isEnd) {
        showValidation('Cannot place walls or terrain over Start or Destination.');
        return;
      }
      if (state.brush === 'wall') {
        state.grid[r][c].wall = true;
        state.grid[r][c].weight = 1;
        state.isPerfect = false;
      } else if (state.brush === 'erase') {
        state.grid[r][c].wall = false;
        state.grid[r][c].weight = 1;
        state.isPerfect = false;
      } else if (state.brush === 'mud') {
        state.grid[r][c].wall = false;
        state.grid[r][c].weight = Generators.TERRAIN.MUD;
      } else if (state.brush === 'water') {
        state.grid[r][c].wall = false;
        state.grid[r][c].weight = Generators.TERRAIN.WATER;
      } else if (state.brush === 'difficult') {
        state.grid[r][c].wall = false;
        state.grid[r][c].weight = Generators.TERRAIN.DIFFICULT;
      }
    }

    if (state.animStatus !== 'idle') {
      clearSearchOnly();
    } else {
      renderer.renderCells(state.grid, state.searchState, state.start, state.end, [{ r, c }]);
      renderer.renderAll(state.grid, state.searchState, state.start, state.end, null);
    }
    updateMazeBadges();
    updateMazeInfoPanel();
    updateAlgoInfoPanel();
  }

  function updateHoverReadout(cell) {
    const el = $('hoverReadout');
    if (!cell) {
      el.textContent = 'Hover grid to inspect cell';
      return;
    }
    const { r, c } = cell;
    const g = state.grid[r][c];
    let kind = 'Passage (cost 1)';
    if (r === state.start.r && c === state.start.c) kind = 'Start';
    else if (r === state.end.r && c === state.end.c) kind = 'Destination';
    else if (g.wall) kind = 'Wall';
    else if (g.weight === 3) kind = 'Mud (cost 3)';
    else if (g.weight === 5) kind = 'Water (cost 5)';
    else if (g.weight === 10) kind = 'Difficult (cost 10)';

    const st = state.searchState ? state.searchState[r][c] : 0;
    const stLabel = st === 1 ? 'Frontier' : st === 2 ? 'Explored' : st === 3 ? 'Path' : 'Unvisited';
    el.textContent = `(${r}, ${c}) • ${kind} • ${stLabel}`;
  }

  function runComparison() {
    if (!updateMazeBadges()) return;

    const results = [];
    for (let i = 0; i < ALGO_ORDER.length; i++) {
      const id = ALGO_ORDER[i];
      const info = Pathfinding.ALGO_INFO[id];
      const res = Pathfinding.runSearch({
        grid: state.grid,
        start: state.start,
        end: state.end,
        algorithm: id,
        allowDiagonal: state.allowDiagonal,
        heuristic: state.heuristic,
        recordEvents: false
      });

      const optLabel =
        id === 'astar' && res.admissibleHeuristic === false
          ? 'No (Inadmissible h)'
          : info.guaranteesLowestWeightedCost
          ? 'Optimal (Weighted)'
          : info.guaranteesShortestUnweighted
          ? 'Shortest Hops'
          : 'Not Guaranteed';

      results.push({
        algorithm: id,
        name: info.name,
        shortName: info.shortName,
        found: res.found,
        status: res.found ? 'Found' : 'Unreachable',
        optimalLabel: optLabel,
        metrics: res.metrics
      });
    }

    state.comparisonResults = results;
    renderComparisonResults();
  }

  function renderComparisonResults() {
    const tbody = $('compareBody');
    const results = state.comparisonResults;
    tbody.innerHTML = '';

    if (!results || results.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="9" style="color: var(--text-muted); text-align:center;">Click "Compare All Algorithms" to benchmark on this exact maze.</td></tr>';
    } else {
      for (let i = 0; i < results.length; i++) {
        const r = results[i];
        const m = r.metrics;
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><strong>${r.shortName}</strong></td>
          <td><span class="status-pill ${r.found ? 'status-found' : 'status-unreachable'}">${r.status}</span></td>
          <td class="num">${formatMs(m.computeTimeMs)}</td>
          <td class="num">${m.nodesExplored}</td>
          <td class="num">${m.nodesDiscovered}</td>
          <td class="num">${m.maxFrontierSize}</td>
          <td class="num">${r.found ? m.pathLength : '—'}</td>
          <td class="num">${r.found ? (Number.isInteger(m.pathCost) ? m.pathCost : m.pathCost.toFixed(2)) : '—'}</td>
          <td>${r.optimalLabel}</td>
        `;
        tbody.appendChild(tr);
      }
    }

    Charts.drawComparisonChart($('chartExplored'), results, 'nodesExplored', 'Nodes Explored (Lower = Fewer Expansions)', '');
    Charts.drawComparisonChart($('chartCost'), results, 'pathCost', 'Final Path Cost (Lower = Optimal Route)', '');
    Charts.drawComparisonChart($('chartTime'), results, 'computeTimeMs', 'Search Compute Time (ms)', 'ms');

    const note = $('tradeoffSummary');
    if (results.length > 0) {
      const foundList = results.filter((r) => r.found);
      if (foundList.length === 0) {
        note.textContent = 'Destination is unreachable on the current maze configuration across all algorithms.';
      } else {
        const fewestExplored = foundList.reduce((a, b) =>
          a.metrics.nodesExplored <= b.metrics.nodesExplored ? a : b
        );
        const lowestCost = foundList.reduce((a, b) =>
          a.metrics.pathCost <= b.metrics.pathCost ? a : b
        );
        note.textContent = `On this exact grid (seed: ${state.seed}): ${fewestExplored.shortName} expanded the fewest cells (${fewestExplored.metrics.nodesExplored}), while ${lowestCost.shortName} achieved the lowest path cost (${lowestCost.metrics.pathCost.toFixed(2).replace(/\.00$/, '')}). Optimality, frontier memory, and node expansions trade off based on terrain weights and obstacle layout.`;
      }
    }
  }

  function downloadBlob(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportPNG() {
    const a = document.createElement('a');
    a.href = $('mazeCanvas').toDataURL('image/png');
    a.download = `maze-${state.rows}x${state.cols}-${state.seed}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function exportJSON() {
    const payload = IO.serializeMaze(state);
    downloadBlob(
      `maze-${state.rows}x${state.cols}-${state.seed}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  }

  function exportCSV() {
    if (!state.comparisonResults.length) {
      runComparison();
    }
    const csv = IO.comparisonToCSV(state.comparisonResults);
    downloadBlob(`maze-comparison-${state.seed}.csv`, csv, 'text/csv');
  }

  function loadMazeObject(maze) {
    stopAnimationLoop();
    state.rows = maze.rows;
    state.cols = maze.cols;
    state.seed = maze.seed;
    state.isPerfect = maze.isPerfect;
    state.allowDiagonal = Boolean(maze.allowDiagonal);
    state.start = { r: maze.start.r, c: maze.start.c };
    state.end = { r: maze.end.r, c: maze.end.c };
    state.grid = Generators.cloneGrid(maze.grid);

    $('inputRows').value = state.rows;
    $('inputCols').value = state.cols;
    $('inputSeed').value = state.seed;
    $('chkDiagonal').checked = state.allowDiagonal;

    clearSearchOnly();
    updateMazeBadges();
    updateMazeInfoPanel();
    resizeCanvasAndRender();
  }

  function renderSavedMazes() {
    const container = $('savedMazesList');
    const list = IO.listSavedMazes();
    container.innerHTML = '';
    if (list.length === 0) {
      container.innerHTML = '<span style="color:var(--text-muted);font-size:12px;">No saved mazes yet.</span>';
      return;
    }
    list.forEach((entry) => {
      const chip = document.createElement('div');
      chip.className = 'saved-chip';
      const loadBtn = document.createElement('button');
      loadBtn.className = 'btn btn-sm';
      loadBtn.textContent = `${entry.name} (${entry.payload.rows}×${entry.payload.cols})`;
      loadBtn.addEventListener('click', () => {
        const res = IO.validateImportedMaze(entry.payload);
        if (res.valid) loadMazeObject(res.maze);
        else showValidation(res.error);
      });
      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-sm';
      delBtn.title = 'Delete saved maze';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => {
        IO.deleteSavedMaze(entry.id);
        renderSavedMazes();
      });
      chip.appendChild(loadBtn);
      chip.appendChild(delBtn);
      container.appendChild(chip);
    });
  }

  function bindEvents() {
    $('btnGenerate').addEventListener('click', () => {
      $('inputSeed').value = RNG.randomSeedString();
      generateNewMaze(false);
    });
    $('btnRegenSeed').addEventListener('click', () => generateNewMaze(true));
    $('btnRandomSeed').addEventListener('click', () => {
      $('inputSeed').value = RNG.randomSeedString();
      generateNewMaze(false);
    });
    $('btnClearWalls').addEventListener('click', clearAllWalls);
    $('btnScatterWeights').addEventListener('click', scatterWeightsOnCurrentGrid);
    $('btnResetSearch').addEventListener('click', clearSearchOnly);

    $('selectPresetSize').addEventListener('change', (e) => {
      const val = e.target.value;
      if (!val) return;
      const [r, c] = val.split('x').map(Number);
      $('inputRows').value = r;
      $('inputCols').value = c;
      generateNewMaze(true);
    });

    $('selectGenerator').addEventListener('change', (e) => {
      state.generator = e.target.value;
      $('densityRow').style.display =
        state.generator === 'obstacles' || state.generator === 'weighted' ? 'flex' : 'none';
      if (state.generator === 'weighted') {
        state.includeWeights = true;
        $('chkWeights').checked = true;
      }
      generateNewMaze(true);
    });

    $('rangeDensity').addEventListener('input', (e) => {
      state.obstacleDensity = Number(e.target.value) / 100;
      $('lblDensity').textContent = `${e.target.value}%`;
    });

    $('chkWeights').addEventListener('change', (e) => {
      state.includeWeights = e.target.checked;
      generateNewMaze(true);
    });

    $('selectAlgo').addEventListener('change', (e) => {
      state.algorithm = e.target.value;
      const showHeuristic = state.algorithm === 'astar' || state.algorithm === 'greedy';
      $('heuristicField').style.display = showHeuristic ? 'flex' : 'none';
      updateAlgoInfoPanel();
    });

    $('selectHeuristic').addEventListener('change', (e) => {
      state.heuristic = e.target.value;
      updateAlgoInfoPanel();
    });

    $('chkDiagonal').addEventListener('change', (e) => {
      state.allowDiagonal = e.target.checked;
      updateMazeInfoPanel();
      updateAlgoInfoPanel();
    });

    $('rangeSpeed').addEventListener('input', (e) => {
      state.speed = Number(e.target.value);
      $('lblSpeed').textContent = state.speed >= 100 ? 'Instant' : `${state.speed}%`;
    });

    $('btnStart').addEventListener('click', startSearch);
    $('btnPause').addEventListener('click', togglePauseResume);
    $('btnStep').addEventListener('click', stepSearch);
    $('btnStop').addEventListener('click', clearSearchOnly);

    document.querySelectorAll('.brush-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.brush-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.brush = btn.dataset.brush;
      });
    });

    // Canvas pointer interaction
    const canvas = $('mazeCanvas');
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      state.isPointerDown = true;
      const cell = renderer.clientToCell(e.clientX, e.clientY);
      applyBrushAt(cell);
    });

    canvas.addEventListener('pointermove', (e) => {
      const cell = renderer.clientToCell(e.clientX, e.clientY);
      const prev = renderer.hoverCell;
      renderer.hoverCell = cell;
      if (prev && (!cell || prev.r !== cell.r || prev.c !== cell.c)) {
        renderer.renderCells(state.grid, state.searchState, state.start, state.end, [prev]);
      }
      if (cell) {
        renderer.renderCells(state.grid, state.searchState, state.start, state.end, [cell]);
        if (state.pathIdx > 1 && state.currentResult && state.currentResult.found) {
          renderer.drawPathOverlay(state.currentResult.path.slice(0, state.pathIdx));
        }
      }
      updateHoverReadout(cell);
      if (state.isPointerDown && cell && state.brush !== 'start' && state.brush !== 'end') {
        applyBrushAt(cell);
      }
    });

    canvas.addEventListener('pointerup', () => {
      state.isPointerDown = false;
    });

    canvas.addEventListener('pointerleave', () => {
      state.isPointerDown = false;
      const prev = renderer.hoverCell;
      renderer.hoverCell = null;
      if (prev) {
        renderer.renderCells(state.grid, state.searchState, state.start, state.end, [prev]);
      }
      updateHoverReadout(null);
    });

    // Comparison & I/O
    $('btnCompareAll').addEventListener('click', runComparison);
    $('btnExportCSV').addEventListener('click', exportCSV);
    $('btnExportPNG').addEventListener('click', exportPNG);
    $('btnExportJSON').addEventListener('click', exportJSON);
    $('btnImportJSON').addEventListener('click', () => $('fileImport').click());

    $('fileImport').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const res = IO.validateImportedMaze(reader.result);
        if (!res.valid) {
          showValidation(`Import failed: ${res.error}`);
        } else {
          loadMazeObject(res.maze);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    $('btnSaveMaze').addEventListener('click', () => {
      const name = $('inputSaveName').value.trim() || `Maze ${state.seed}`;
      const res = IO.saveMazeToStorage(name, state);
      if (!res.ok) showValidation(`Save failed: ${res.error}`);
      else {
        $('inputSaveName').value = '';
        renderSavedMazes();
      }
    });

    window.addEventListener('resize', () => {
      resizeCanvasAndRender();
      if (state.comparisonResults.length > 0) renderComparisonResults();
    });

    // Keyboard shortcuts (ignored inside inputs/selects)
    document.addEventListener('keydown', (e) => {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      const k = e.key.toLowerCase();
      if (k === 'b') {
        state.algorithm = 'bfs';
        $('selectAlgo').value = 'bfs';
        updateAlgoInfoPanel();
        startSearch();
      } else if (k === 'd') {
        state.algorithm = 'dfs';
        $('selectAlgo').value = 'dfs';
        updateAlgoInfoPanel();
        startSearch();
      } else if (k === 'a') {
        state.algorithm = 'astar';
        $('selectAlgo').value = 'astar';
        $('heuristicField').style.display = 'flex';
        updateAlgoInfoPanel();
        startSearch();
      } else if (k === 'j') {
        state.algorithm = 'dijkstra';
        $('selectAlgo').value = 'dijkstra';
        updateAlgoInfoPanel();
        startSearch();
      } else if (k === 'g') {
        state.algorithm = 'greedy';
        $('selectAlgo').value = 'greedy';
        $('heuristicField').style.display = 'flex';
        updateAlgoInfoPanel();
        startSearch();
      } else if (k === 'i') {
        state.algorithm = 'bidirectional';
        $('selectAlgo').value = 'bidirectional';
        updateAlgoInfoPanel();
        startSearch();
      } else if (k === 'r') {
        $('inputSeed').value = RNG.randomSeedString();
        generateNewMaze(false);
      } else if (k === 'q' || k === 'c') {
        clearSearchOnly();
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePauseResume();
      } else if (e.key === 'Enter') {
        startSearch();
      } else if (k === 'n') {
        stepSearch();
      }
    });
  }

  function init() {
    renderer = new Renderer($('mazeCanvas'));
    $('inputSeed').value = state.seed;
    $('lblSpeed').textContent = `${state.speed}%`;
    $('heuristicField').style.display = 'none';
    $('densityRow').style.display = 'none';

    bindEvents();
    generateNewMaze(true);
    renderComparisonResults();
    renderSavedMazes();
  }

  document.addEventListener('DOMContentLoaded', init);
})(typeof globalThis !== 'undefined' ? globalThis : this);
