(function (global) {
  'use strict';

  const ns = (global.MazeSolver = global.MazeSolver || {});

  const COLORS = {
    bg: '#090c10',
    gridLine: '#1a202c',
    wall: '#0d1117',
    wallEdge: '#1e2633',
    normal: '#dce3ea',
    mud: '#b98b66',
    water: '#3b82f6',
    difficult: '#7c3aed',
    frontier: '#06b6d4',
    visited: '#3f5166',
    visitedWeightedTint: 'rgba(15, 23, 42, 0.45)',
    frontierWeightedTint: 'rgba(6, 182, 212, 0.55)',
    pathFill: '#facc15',
    pathLine: '#eab308',
    start: '#22c55e',
    end: '#f43f5e',
    hover: 'rgba(56, 189, 248, 0.35)'
  };

  class MazeRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.rows = 25;
      this.cols = 25;
      this.cellSize = 22;
      this.dpr = 1;
      this.hoverCell = null;
    }

    resize(rows, cols, containerWidth, containerHeight) {
      this.rows = rows;
      this.cols = cols;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      const maxW = Math.max(260, (containerWidth || 640) - 24);
      const maxH = Math.max(260, (containerHeight || 600) - 24);
      const fitCell = Math.floor(Math.min(maxW / cols, maxH / rows));
      this.cellSize = Math.max(6, Math.min(34, fitCell));

      const cssW = cols * this.cellSize + 2;
      const cssH = rows * this.cellSize + 2;

      this.canvas.style.width = `${cssW}px`;
      this.canvas.style.height = `${cssH}px`;
      this.canvas.width = Math.round(cssW * this.dpr);
      this.canvas.height = Math.round(cssH * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    clientToCell(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const x = clientX - rect.left - 1;
      const y = clientY - rect.top - 1;
      if (x < 0 || y < 0) return null;
      const c = Math.floor(x / this.cellSize);
      const r = Math.floor(y / this.cellSize);
      if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) return null;
      return { r, c };
    }

    getBaseColor(cell) {
      if (cell.wall) return COLORS.wall;
      if (cell.weight === 3) return COLORS.mud;
      if (cell.weight === 5) return COLORS.water;
      if (cell.weight === 10) return COLORS.difficult;
      return COLORS.normal;
    }

    drawCell(grid, searchState, start, end, r, c) {
      const ctx = this.ctx;
      const s = this.cellSize;
      const x = c * s + 1;
      const y = r * s + 1;
      const drawSize = s > 8 ? s - 1 : s;
      const cell = grid[r][c];
      const st = searchState ? searchState[r][c] : 0; // 0=none, 1=frontier, 2=visited, 3=path

      const isStart = r === start.r && c === start.c;
      const isEnd = r === end.r && c === end.c;

      if (isStart) {
        ctx.fillStyle = COLORS.start;
        ctx.fillRect(x, y, drawSize, drawSize);
        if (s >= 14) {
          ctx.fillStyle = '#052e16';
          ctx.font = `700 ${Math.max(9, Math.floor(s * 0.52))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('S', x + drawSize / 2, y + drawSize / 2 + 0.5);
        }
      } else if (isEnd) {
        ctx.fillStyle = COLORS.end;
        ctx.fillRect(x, y, drawSize, drawSize);
        if (s >= 14) {
          ctx.fillStyle = '#fff';
          ctx.font = `700 ${Math.max(9, Math.floor(s * 0.52))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('D', x + drawSize / 2, y + drawSize / 2 + 0.5);
        }
      } else if (cell.wall) {
        ctx.fillStyle = COLORS.wall;
        ctx.fillRect(x, y, drawSize, drawSize);
        if (s >= 12) {
          ctx.fillStyle = COLORS.wallEdge;
          ctx.fillRect(x, y, drawSize, 1);
        }
      } else {
        // Draw base terrain
        ctx.fillStyle = this.getBaseColor(cell);
        ctx.fillRect(x, y, drawSize, drawSize);

        // Subtle terrain pattern on large enough cells
        if (s >= 14 && cell.weight > 1) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
          ctx.font = `600 ${Math.max(8, Math.floor(s * 0.42))}px monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(cell.weight), x + drawSize / 2, y + drawSize / 2 + 0.5);
        }

        if (st === 1) {
          ctx.fillStyle = cell.weight > 1 ? COLORS.frontierWeightedTint : COLORS.frontier;
          ctx.fillRect(x, y, drawSize, drawSize);
        } else if (st === 2) {
          ctx.fillStyle = cell.weight > 1 ? COLORS.visitedWeightedTint : COLORS.visited;
          ctx.fillRect(x, y, drawSize, drawSize);
        } else if (st === 3) {
          ctx.fillStyle = COLORS.pathFill;
          ctx.fillRect(x, y, drawSize, drawSize);
        }
      }

      if (this.hoverCell && this.hoverCell.r === r && this.hoverCell.c === c) {
        ctx.fillStyle = COLORS.hover;
        ctx.fillRect(x, y, drawSize, drawSize);
      }
    }

    renderAll(grid, searchState, start, end, path) {
      const ctx = this.ctx;
      const cssW = this.cols * this.cellSize + 2;
      const cssH = this.rows * this.cellSize + 2;
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, cssW, cssH);

      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          this.drawCell(grid, searchState, start, end, r, c);
        }
      }

      if (path && path.length > 1) {
        this.drawPathOverlay(path);
      }
    }

    renderCells(grid, searchState, start, end, coords) {
      for (let i = 0; i < coords.length; i++) {
        const pt = coords[i];
        if (pt.r >= 0 && pt.r < this.rows && pt.c >= 0 && pt.c < this.cols) {
          this.drawCell(grid, searchState, start, end, pt.r, pt.c);
        }
      }
    }

    drawPathOverlay(path) {
      if (!path || path.length < 2) return;
      const ctx = this.ctx;
      const s = this.cellSize;
      const half = (s > 8 ? s - 1 : s) / 2;

      ctx.save();
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = Math.max(2, Math.floor(s * 0.22));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < path.length; i++) {
        const px = path[i].c * s + 1 + half;
        const py = path[i].r * s + 1 + half;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  ns.Renderer = MazeRenderer;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MazeRenderer;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
