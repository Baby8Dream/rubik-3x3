(function (globalScope) {
  'use strict';

  const { COLORS, FACE_NORMALS } = globalScope.RubikLogic;

  const FACE_ENTRIES = [
    { key: 'px', axis: 'x', sign: 1,  normal: FACE_NORMALS.px, uAxis: [0, 1, 0], vAxis: [0, 0, -1] },
    { key: 'nx', axis: 'x', sign: -1, normal: FACE_NORMALS.nx, uAxis: [0, 1, 0], vAxis: [0, 0, 1] },
    { key: 'py', axis: 'y', sign: 1,  normal: FACE_NORMALS.py, uAxis: [1, 0, 0], vAxis: [0, 0, -1] },
    { key: 'ny', axis: 'y', sign: -1, normal: FACE_NORMALS.ny, uAxis: [1, 0, 0], vAxis: [0, 0, 1] },
    { key: 'pz', axis: 'z', sign: 1,  normal: FACE_NORMALS.pz, uAxis: [1, 0, 0], vAxis: [0, 1, 0] },
    { key: 'nz', axis: 'z', sign: -1, normal: FACE_NORMALS.nz, uAxis: [-1, 0, 0], vAxis: [0, 1, 0] }
  ];

  const AXIS_VECTORS = {
    x: [1, 0, 0],
    y: [0, 1, 0],
    z: [0, 0, 1]
  };

  function mat3Identity() {
    return [
      1, 0, 0,
      0, 1, 0,
      0, 0, 1
    ];
  }

  function mat3Mul(a, b) {
    const out = new Array(9);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        out[r * 3 + c] =
          a[r * 3 + 0] * b[0 * 3 + c] +
          a[r * 3 + 1] * b[1 * 3 + c] +
          a[r * 3 + 2] * b[2 * 3 + c];
      }
    }
    return out;
  }

  function mat3RotX(rad) {
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return [
      1, 0, 0,
      0, c, -s,
      0, s, c
    ];
  }

  function mat3RotY(rad) {
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return [
      c, 0, s,
      0, 1, 0,
      -s, 0, c
    ];
  }

  function mat3Orthonormalize(m) {
    const r0 = [m[0], m[1], m[2]];
    const r1 = [m[3], m[4], m[5]];

    const len0 = Math.hypot(r0[0], r0[1], r0[2]) || 1;
    r0[0] /= len0; r0[1] /= len0; r0[2] /= len0;

    const dot01 = r0[0] * r1[0] + r0[1] * r1[1] + r0[2] * r1[2];
    r1[0] -= dot01 * r0[0];
    r1[1] -= dot01 * r0[1];
    r1[2] -= dot01 * r0[2];
    const len1 = Math.hypot(r1[0], r1[1], r1[2]) || 1;
    r1[0] /= len1; r1[1] /= len1; r1[2] /= len1;

    const r2 = [
      r0[1] * r1[2] - r0[2] * r1[1],
      r0[2] * r1[0] - r0[0] * r1[2],
      r0[0] * r1[1] - r0[1] * r1[0]
    ];

    return [
      r0[0], r0[1], r0[2],
      r1[0], r1[1], r1[2],
      r2[0], r2[1], r2[2]
    ];
  }

  function transformVecMat3(m, v) {
    return [
      m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
      m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
      m[6] * v[0] + m[7] * v[1] + m[8] * v[2]
    ];
  }

  function rotateVecAngle(v, axis, angle) {
    if (!angle) return v;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const [x, y, z] = v;
    if (axis === 'x') return [x, y * c - z * s, y * s + z * c];
    if (axis === 'y') return [x * c + z * s, y, -x * s + z * c];
    return [x * c - y * s, x * s + y * c, z];
  }

  function cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }

  function shadeHex(hex, factor) {
    const num = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * factor)));
    const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * factor)));
    const b = Math.min(255, Math.max(0, Math.round((num & 255) * factor)));
    return `rgb(${r}, ${g}, ${b})`;
  }

  function pointInQuad(px, py, quad) {
    let sign = 0;
    for (let i = 0; i < 4; i++) {
      const a = quad[i];
      const b = quad[(i + 1) % 4];
      const cp = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
      if (Math.abs(cp) < 1e-6) continue;
      const s = cp > 0 ? 1 : -1;
      if (sign === 0) sign = s;
      else if (s !== sign) return false;
    }
    return sign !== 0;
  }

  function buildRoundedQuadPath(ctx, pts, radiusRatio) {
    ctx.beginPath();
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const curr = pts[i];
      const next = pts[(i + 1) % n];

      const p1x = curr.x + (prev.x - curr.x) * radiusRatio;
      const p1y = curr.y + (prev.y - curr.y) * radiusRatio;
      const p2x = curr.x + (next.x - curr.x) * radiusRatio;
      const p2y = curr.y + (next.y - curr.y) * radiusRatio;

      if (i === 0) ctx.moveTo(p1x, p1y);
      else ctx.lineTo(p1x, p1y);
      ctx.quadraticCurveTo(curr.x, curr.y, p2x, p2y);
    }
    ctx.closePath();
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  class CubeRenderer {
    constructor(canvas, cube, callbacks = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.cube = cube;
      this.callbacks = callbacks;

      this.camMatrix = mat3Identity();
      this.resetView(false);

      this.width = 0;
      this.height = 0;
      this.dpr = 1;

      this.animQueue = [];
      this.currentAnim = null;
      this.lastRenderedQuads = [];
      this.confetti = [];
      this.rafId = null;

      this.pointerState = null;
      this.bindEvents();
      this.resize();
      this.startLoop();
    }

    resetView(animate = false) {
      const yaw = -36 * (Math.PI / 180);
      const pitch = 26 * (Math.PI / 180);
      this.camMatrix = mat3Orthonormalize(mat3Mul(mat3RotX(pitch), mat3RotY(yaw)));
      if (animate) {
        this.requestDraw();
      }
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = Math.max(240, rect.width);
      this.height = Math.max(240, rect.height);
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
    }

    bindEvents() {
      this.onResize = () => this.resize();
      window.addEventListener('resize', this.onResize);

      this.canvas.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
      window.addEventListener('pointermove', (e) => this.handlePointerMove(e));
      window.addEventListener('pointerup', (e) => this.handlePointerUp(e));
      window.addEventListener('pointercancel', (e) => this.handlePointerUp(e));
    }

    destroy() {
      window.removeEventListener('resize', this.onResize);
      if (this.rafId) cancelAnimationFrame(this.rafId);
    }

    isAnimating() {
      return Boolean(this.currentAnim || this.animQueue.length > 0);
    }

    clearQueue() {
      this.animQueue = [];
      this.currentAnim = null;
    }

    enqueueMove(moveSpec) {
      // moveSpec: { notation?, axis?, layer?, dir?, duration?, recordHistory?, source?, onComplete? }
      const item = { ...moveSpec };
      if (item.notation && (!item.axis || item.layer === undefined || !item.dir)) {
        const def = globalScope.RubikLogic.MOVES[item.notation];
        if (!def) return;
        item.axis = def.axis;
        item.layer = def.layer;
        item.dir = def.dir;
      }
      this.animQueue.push(item);
    }

    enqueueSequence(moves, options = {}) {
      const { duration = 110, recordHistory = true, source = 'sequence', onAllComplete } = options;
      if (!moves || moves.length === 0) {
        if (onAllComplete) onAllComplete();
        return;
      }
      moves.forEach((notation, idx) => {
        this.enqueueMove({
          notation,
          duration,
          recordHistory,
          source,
          onComplete: idx === moves.length - 1 ? onAllComplete : null
        });
      });
    }

    triggerConfetti() {
      const palette = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#f5f5f5', '#ab47bc'];
      this.confetti = [];
      const cx = this.width / 2;
      const cy = this.height * 0.42;
      for (let i = 0; i < 85; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.5 + Math.random() * 6.5;
        this.confetti.push({
          x: cx + (Math.random() - 0.5) * 40,
          y: cy + (Math.random() - 0.5) * 40,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 3.2,
          size: 5 + Math.random() * 6,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.25,
          color: palette[i % palette.length],
          alpha: 1
        });
      }
    }

    projectPoint(worldPt) {
      const camPt = transformVecMat3(this.camMatrix, worldPt);
      const cameraDist = 7.6;
      const baseScale = Math.min(this.width, this.height) * 0.72;
      const denom = Math.max(0.5, cameraDist - camPt[2]);
      const factor = baseScale / denom;
      return {
        x: this.width / 2 + camPt[0] * factor,
        y: this.height / 2 - camPt[1] * factor,
        cam: camPt
      };
    }

    hitTestSticker(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;

      // lastRenderedQuads is sorted back-to-front; check from front to back
      for (let i = this.lastRenderedQuads.length - 1; i >= 0; i--) {
        const quad = this.lastRenderedQuads[i];
        if (!quad.stickerColor) continue;
        if (pointInQuad(x, y, quad.screenPts)) {
          return quad;
        }
      }
      return null;
    }

    handlePointerDown(e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (this.canvas.setPointerCapture) {
        try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }

      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const hit = !this.isAnimating() ? this.hitTestSticker(e.clientX, e.clientY) : null;
      const allowCubeDrag = !this.callbacks.canTurnCube || this.callbacks.canTurnCube();

      this.pointerState = {
        pointerId: e.pointerId,
        startX: x,
        startY: y,
        lastX: x,
        lastY: y,
        mode: hit && allowCubeDrag ? 'pending-turn' : 'orbit',
        hit
      };
    }

    handlePointerMove(e) {
      if (!this.pointerState || e.pointerId !== this.pointerState.pointerId) return;

      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (this.pointerState.mode === 'orbit') {
        const dx = x - this.pointerState.lastX;
        const dy = y - this.pointerState.lastY;
        this.pointerState.lastX = x;
        this.pointerState.lastY = y;

        const sensitivity = 0.0085;
        const ry = mat3RotY(dx * sensitivity);
        const rx = mat3RotX(dy * sensitivity);
        this.camMatrix = mat3Orthonormalize(mat3Mul(rx, mat3Mul(ry, this.camMatrix)));
        return;
      }

      if (this.pointerState.mode === 'pending-turn') {
        const totalDx = x - this.pointerState.startX;
        const totalDy = y - this.pointerState.startY;
        const dist = Math.hypot(totalDx, totalDy);
        if (dist < 16) return;

        this.triggerStickerDragTurn(this.pointerState.hit, totalDx, totalDy);
        this.pointerState.mode = 'done';
      }
    }

    handlePointerUp(e) {
      if (!this.pointerState || e.pointerId !== this.pointerState.pointerId) return;
      this.pointerState = null;
    }

    triggerStickerDragTurn(hit, dx, dy) {
      const { cubie, faceEntry } = hit;
      const normal = faceEntry.normal;

      // Build the two world coordinate axes tangent to this face
      const tangentAxes = ['x', 'y', 'z'].filter((ax) => ax !== faceEntry.axis);
      const centerWorld = [
        cubie.x + normal[0] * 0.5,
        cubie.y + normal[1] * 0.5,
        cubie.z + normal[2] * 0.5
      ];
      const p0 = this.projectPoint(centerWorld);

      let bestAxis = null;
      let bestScore = -1;
      let bestSign = 1;

      const dragLen = Math.hypot(dx, dy) || 1;
      const dragUnitX = dx / dragLen;
      const dragUnitY = dy / dragLen;

      for (const ax of tangentAxes) {
        const vec = AXIS_VECTORS[ax];
        const p1 = this.projectPoint([
          centerWorld[0] + vec[0] * 0.4,
          centerWorld[1] + vec[1] * 0.4,
          centerWorld[2] + vec[2] * 0.4
        ]);
        const sx = p1.x - p0.x;
        const sy = p1.y - p0.y;
        const slen = Math.hypot(sx, sy) || 1;
        const dot = (sx / slen) * dragUnitX + (sy / slen) * dragUnitY;
        const absDot = Math.abs(dot);
        if (absDot > bestScore) {
          bestScore = absDot;
          bestAxis = ax;
          bestSign = dot >= 0 ? 1 : -1;
        }
      }

      if (!bestAxis) return;

      const dVec = AXIS_VECTORS[bestAxis].map((v) => v * bestSign);
      const rotVec = cross(normal, dVec);

      let rotAxis = 'x';
      let rotDir = 1;
      if (rotVec[0] !== 0) {
        rotAxis = 'x';
        rotDir = rotVec[0] > 0 ? 1 : -1;
      } else if (rotVec[1] !== 0) {
        rotAxis = 'y';
        rotDir = rotVec[1] > 0 ? 1 : -1;
      } else if (rotVec[2] !== 0) {
        rotAxis = 'z';
        rotDir = rotVec[2] > 0 ? 1 : -1;
      }

      const layer = cubie[rotAxis];
      if (this.callbacks.onUserSliceMove) {
        this.callbacks.onUserSliceMove({ axis: rotAxis, layer, dir: rotDir });
      } else {
        this.enqueueMove({
          axis: rotAxis,
          layer,
          dir: rotDir,
          duration: 165,
          recordHistory: true,
          source: 'user'
        });
      }
    }

    requestDraw() {
      this.drawFrame(performance.now());
    }

    startLoop() {
      const tick = (now) => {
        this.updateAnimation(now);
        this.updateConfetti();
        this.drawFrame(now);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    updateAnimation(now) {
      if (!this.currentAnim && this.animQueue.length > 0) {
        const next = this.animQueue.shift();
        this.currentAnim = {
          ...next,
          startTime: now,
          duration: next.duration || 165,
          progress: 0
        };
      }

      if (!this.currentAnim) return;

      const elapsed = now - this.currentAnim.startTime;
      const t = Math.min(1, elapsed / this.currentAnim.duration);
      this.currentAnim.progress = easeOutCubic(t);

      if (t >= 1) {
        const finished = this.currentAnim;
        this.currentAnim = null;

        const appliedNotation = this.cube.applySlice(
          finished.axis,
          finished.layer,
          finished.dir,
          finished.recordHistory !== false
        );

        if (this.callbacks.onMoveApplied) {
          this.callbacks.onMoveApplied({
            notation: appliedNotation || finished.notation,
            source: finished.source || 'user'
          });
        }
        if (finished.onComplete) {
          finished.onComplete();
        }
      }
    }

    updateConfetti() {
      if (this.confetti.length === 0) return;
      for (const p of this.confetti) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.16;
        p.vx *= 0.99;
        p.rot += p.vRot;
        p.alpha -= 0.011;
      }
      this.confetti = this.confetti.filter((p) => p.alpha > 0 && p.y < this.height + 40);
    }

    drawFrame() {
      const ctx = this.ctx;
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.width, this.height);

      const anim = this.currentAnim;
      const animAngle = anim ? anim.dir * (Math.PI / 2) * anim.progress : 0;
      const quads = [];
      const halfSize = 0.468;
      const stickerInset = 0.82;
      const cameraPos = [0, 0, 7.6];
      const lightDir = [0.38, 0.72, 0.58];
      const lightLen = Math.hypot(lightDir[0], lightDir[1], lightDir[2]);
      const lx = lightDir[0] / lightLen;
      const ly = lightDir[1] / lightLen;
      const lz = lightDir[2] / lightLen;

      for (const cubie of this.cube.cubies) {
        const inAnimSlice = Boolean(anim && cubie[anim.axis] === anim.layer);

        for (const face of FACE_ENTRIES) {
          const stickerCode = cubie.stickers[face.key] || null;
          const n = face.normal;
          const u = face.uAxis;
          const v = face.vAxis;

          // Center of this cubie face in local cube space
          let fc = [
            cubie.x + n[0] * halfSize,
            cubie.y + n[1] * halfSize,
            cubie.z + n[2] * halfSize
          ];
          let fn = n;

          if (inAnimSlice) {
            fc = rotateVecAngle(fc, anim.axis, animAngle);
            fn = rotateVecAngle(fn, anim.axis, animAngle);
          }

          const camCenter = transformVecMat3(this.camMatrix, fc);
          const camNormal = transformVecMat3(this.camMatrix, fn);

          // Perspective backface culling: vector from face center to camera
          const toCamX = cameraPos[0] - camCenter[0];
          const toCamY = cameraPos[1] - camCenter[1];
          const toCamZ = cameraPos[2] - camCenter[2];
          if (camNormal[0] * toCamX + camNormal[1] * toCamY + camNormal[2] * toCamZ <= 0) {
            continue;
          }

          const buildCorners = (scale) => {
            const offsets = [
              [-scale, -scale],
              [scale, -scale],
              [scale, scale],
              [-scale, scale]
            ];
            return offsets.map(([ou, ov]) => {
              let pt = [
                cubie.x + n[0] * (halfSize + (scale < 1 ? 0.004 : 0)) + u[0] * halfSize * ou + v[0] * halfSize * ov,
                cubie.y + n[1] * (halfSize + (scale < 1 ? 0.004 : 0)) + u[1] * halfSize * ou + v[1] * halfSize * ov,
                cubie.z + n[2] * (halfSize + (scale < 1 ? 0.004 : 0)) + u[2] * halfSize * ou + v[2] * halfSize * ov
              ];
              if (inAnimSlice) {
                pt = rotateVecAngle(pt, anim.axis, animAngle);
              }
              return this.projectPoint(pt);
            });
          };

          const basePts = buildCorners(1);
          const stickerPts = stickerCode ? buildCorners(stickerInset) : null;

          // Average Z depth for painter's sort
          const avgZ = (basePts[0].cam[2] + basePts[1].cam[2] + basePts[2].cam[2] + basePts[3].cam[2]) * 0.25;
          const distSq = camCenter[0] * camCenter[0] + camCenter[1] * camCenter[1] + (cameraPos[2] - camCenter[2]) ** 2;

          // Subtle directional shading based on camera-space normal
          const ndotl = Math.max(0, camNormal[0] * lx + camNormal[1] * ly + camNormal[2] * lz);
          const shade = 0.78 + ndotl * 0.28;

          quads.push({
            cubie,
            faceEntry: face,
            stickerColor: stickerCode ? COLORS[stickerCode].hex : null,
            screenPts: basePts,
            stickerPts,
            depthKey: -distSq + avgZ * 0.01,
            shade
          });
        }
      }

      quads.sort((a, b) => a.depthKey - b.depthKey);
      this.lastRenderedQuads = quads;

      for (const q of quads) {
        // Draw dark plastic cubie face
        buildRoundedQuadPath(ctx, q.screenPts, 0.1);
        ctx.fillStyle = '#151923';
        ctx.fill();
        ctx.lineWidth = 1.25;
        ctx.strokeStyle = '#0b0e14';
        ctx.stroke();

        // Draw rounded colored sticker if exterior face
        if (q.stickerColor && q.stickerPts) {
          buildRoundedQuadPath(ctx, q.stickerPts, 0.16);
          ctx.fillStyle = shadeHex(q.stickerColor, q.shade);
          ctx.fill();
          ctx.lineWidth = 0.9;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
          ctx.stroke();
        }
      }

      // Draw celebration confetti if active
      for (const p of this.confetti) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.55);
        ctx.restore();
      }

      ctx.restore();
    }
  }

  globalScope.RubikRenderer = {
    CubeRenderer
  };
})(typeof window !== 'undefined' ? window : globalThis);
