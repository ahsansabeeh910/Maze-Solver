(function (global) {
  'use strict';

  const ns = (global.MazeSolver = global.MazeSolver || {});

  const BAR_COLORS = {
    bfs: '#38bdf8',
    dfs: '#a78bfa',
    astar: '#facc15',
    dijkstra: '#34d399',
    greedy: '#fb923c',
    bidirectional: '#f472b6'
  };

  /**
   * Draw a horizontal bar comparison chart on a canvas element.
   * metricKey: 'nodesExplored' | 'pathCost' | 'computeTimeMs'
   */
  function drawComparisonChart(canvas, results, metricKey, title, unit) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const parentW = canvas.parentElement ? canvas.parentElement.clientWidth - 20 : 340;
    const width = Math.max(260, parentW);
    const rowH = 28;
    const topPad = 30;
    const bottomPad = 14;
    const height = topPad + Math.max(1, results.length) * rowH + bottomPad;

    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#11161d';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 10, 15);

    if (!results || results.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText('Run comparison to visualize metrics.', 10, topPad + 14);
      return;
    }

    const labelW = 94;
    const valueW = 68;
    const barMaxW = Math.max(50, width - labelW - valueW - 18);

    let maxVal = 0;
    for (let i = 0; i < results.length; i++) {
      const v = results[i].metrics[metricKey] || 0;
      if (v > maxVal) maxVal = v;
    }
    if (maxVal <= 0) maxVal = 1;

    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      const val = r.metrics[metricKey] || 0;
      const y = topPad + i * rowH;

      // Label
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(r.shortName, 10, y + rowH / 2);

      // Track
      const trackX = labelW;
      const trackY = y + 6;
      const trackH = rowH - 12;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(trackX, trackY, barMaxW, trackH);

      // Bar
      const barW = r.found || metricKey !== 'pathCost' ? Math.max(val > 0 ? 3 : 0, (val / maxVal) * barMaxW) : 0;
      ctx.fillStyle = r.found ? (BAR_COLORS[r.algorithm] || '#38bdf8') : '#475569';
      ctx.fillRect(trackX, trackY, barW, trackH);

      // Value
      ctx.fillStyle = r.found ? '#f1f5f9' : '#94a3b8';
      ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      let labelVal;
      if (!r.found && metricKey === 'pathCost') {
        labelVal = 'N/A';
      } else if (metricKey === 'computeTimeMs') {
        labelVal = `${val.toFixed(2)}${unit}`;
      } else if (metricKey === 'pathCost') {
        labelVal = `${Number.isInteger(val) ? val : val.toFixed(1)}`;
      } else {
        labelVal = `${val}`;
      }
      ctx.fillText(labelVal, width - 8, y + rowH / 2);
    }
  }

  ns.Charts = { drawComparisonChart };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { drawComparisonChart };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
