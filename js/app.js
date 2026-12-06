(function () {
  'use strict';

  const { RubiksCube, invertNotation } = window.RubikLogic;
  const { CubeRenderer } = window.RubikRenderer;

  const BEST_TIME_KEY = 'rubik3x3_best_time_ms';

  function formatTime(ms) {
    const safeMs = Math.max(0, Math.floor(ms));
    const totalSeconds = Math.floor(safeMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const tenths = Math.floor((safeMs % 1000) / 100);
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('cube-canvas');
    const timerEl = document.getElementById('timer-display');
    const movesEl = document.getElementById('moves-display');
    const bestEl = document.getElementById('best-display');
    const statusBadgeEl = document.getElementById('status-badge');
    const scrambleSeqEl = document.getElementById('scramble-sequence');

    const btnScramble = document.getElementById('btn-scramble');
    const btnUndo = document.getElementById('btn-undo');
    const btnSolve = document.getElementById('btn-solve');
    const btnReset = document.getElementById('btn-reset');
    const btnResetView = document.getElementById('btn-reset-view');

    const victoryOverlay = document.getElementById('victory-overlay');
    const victoryTimeEl = document.getElementById('victory-time');
    const victoryMovesEl = document.getElementById('victory-moves');
    const newRecordBadge = document.getElementById('new-record-badge');
    const btnPlayAgain = document.getElementById('btn-play-again');
    const btnCloseVictory = document.getElementById('btn-close-victory');

    const moveButtons = Array.from(document.querySelectorAll('[data-move]'));

    const cube = new RubiksCube();
    let gameState = 'idle'; // idle | scrambling | ready | playing | solving | solved
    let moveCount = 0;
    let userUndoStack = [];
    let startTimestamp = 0;
    let elapsedMs = 0;
    let timerRafId = null;

    function loadBestTime() {
      try {
        const raw = localStorage.getItem(BEST_TIME_KEY);
        const val = raw ? Number(raw) : NaN;
        return Number.isFinite(val) && val > 0 ? val : null;
      } catch (_) {
        return null;
      }
    }

    function saveBestTime(ms) {
      try {
        localStorage.setItem(BEST_TIME_KEY, String(Math.round(ms)));
      } catch (_) {}
    }

    let bestTimeMs = loadBestTime();

    function updateBestDisplay() {
      bestEl.textContent = bestTimeMs !== null ? formatTime(bestTimeMs) : '--:--.-';
    }

    function updateStatusBadge() {
      const labels = {
        idle: 'พร้อมเล่น',
        scrambling: 'กำลังสุ่มสลับ...',
        ready: 'พร้อมจับเวลา (หมุนเพื่อเริ่ม)',
        playing: 'กำลังเล่น',
        solving: 'กำลังเฉลยอัตโนมัติ...',
        solved: 'แก้สำเร็จ!'
      };
      statusBadgeEl.textContent = labels[gameState] || 'พร้อมเล่น';
      statusBadgeEl.dataset.state = gameState;
    }

    function updateButtons() {
      const busy = gameState === 'scrambling' || gameState === 'solving';
      btnScramble.disabled = busy;
      btnReset.disabled = busy;
      btnUndo.disabled = busy || userUndoStack.length === 0;
      btnSolve.disabled = busy || cube.isSolved() || cube.history.length === 0;
      moveButtons.forEach((btn) => {
        btn.disabled = busy;
      });
    }

    function updateStats() {
      movesEl.textContent = String(moveCount);
      timerEl.textContent = formatTime(elapsedMs);
      updateBestDisplay();
      updateStatusBadge();
      updateButtons();
    }

    function stopTimer() {
      if (timerRafId) {
        cancelAnimationFrame(timerRafId);
        timerRafId = null;
      }
    }

    function startTimer() {
      stopTimer();
      startTimestamp = performance.now() - elapsedMs;
      const tick = (now) => {
        if (gameState !== 'playing') return;
        elapsedMs = now - startTimestamp;
        timerEl.textContent = formatTime(elapsedMs);
        timerRafId = requestAnimationFrame(tick);
      };
      timerRafId = requestAnimationFrame(tick);
    }

    function hideVictory() {
      victoryOverlay.classList.add('hidden');
    }

    function showVictory(isNewRecord) {
      victoryTimeEl.textContent = formatTime(elapsedMs);
      victoryMovesEl.textContent = `${moveCount} ครั้ง`;
      newRecordBadge.classList.toggle('hidden', !isNewRecord);
      victoryOverlay.classList.remove('hidden');
    }

    function handleSolvedByUser() {
      stopTimer();
      const finalMs = elapsedMs;
      const isNewRecord = bestTimeMs === null || finalMs < bestTimeMs;
      if (isNewRecord && finalMs > 0) {
        bestTimeMs = finalMs;
        saveBestTime(bestTimeMs);
      }
      gameState = 'solved';
      cube.history = [];
      userUndoStack = [];
      renderer.triggerConfetti();
      updateStats();
      showVictory(isNewRecord);
    }

    const renderer = new CubeRenderer(canvas, cube, {
      canTurnCube: () => gameState !== 'scrambling' && gameState !== 'solving',
      onUserSliceMove: ({ axis, layer, dir }) => {
        if (gameState === 'scrambling' || gameState === 'solving') return;
        enqueueUserTurn({ axis, layer, dir });
      },
      onMoveApplied: ({ notation, source }) => {
        if (source === 'user' || source === 'undo') {
          if (gameState === 'ready') {
            gameState = 'playing';
            elapsedMs = 0;
            startTimer();
          }

          if (source === 'user') {
            moveCount += 1;
            if (notation) userUndoStack.push(notation);
          } else if (source === 'undo') {
            moveCount = Math.max(0, moveCount - 1);
          }

          if (gameState === 'playing' && cube.isSolved()) {
            handleSolvedByUser();
            return;
          }
          updateStats();
        } else {
          updateButtons();
        }
      }
    });

    function enqueueUserTurn(spec) {
      hideVictory();
      if (gameState === 'solved') {
        gameState = 'idle';
        moveCount = 0;
        elapsedMs = 0;
      }
      renderer.enqueueMove({
        ...spec,
        duration: 165,
        recordHistory: true,
        source: 'user'
      });
    }

    function startScramble() {
      if (gameState === 'scrambling' || gameState === 'solving') return;
      hideVictory();
      stopTimer();
      renderer.clearQueue();
      cube.reset();
      moveCount = 0;
      elapsedMs = 0;
      userUndoStack = [];

      const seq = RubiksCube.generateScramble(20);
      scrambleSeqEl.textContent = seq.join(' ');
      gameState = 'scrambling';
      updateStats();

      renderer.enqueueSequence(seq, {
        duration: 72,
        recordHistory: true,
        source: 'scramble',
        onAllComplete: () => {
          gameState = 'ready';
          elapsedMs = 0;
          moveCount = 0;
          userUndoStack = [];
          updateStats();
        }
      });
    }

    function undoLastMove() {
      if (gameState === 'scrambling' || gameState === 'solving') return;
      if (renderer.isAnimating() || userUndoStack.length === 0) return;

      const lastNotation = userUndoStack.pop();
      const inv = invertNotation(lastNotation);
      if (!inv) return;

      renderer.enqueueMove({
        notation: inv,
        duration: 150,
        recordHistory: true,
        source: 'undo'
      });
      updateButtons();
    }

    function startAutoSolve() {
      if (gameState === 'scrambling' || gameState === 'solving') return;
      if (cube.isSolved()) return;

      const solution = cube.getSimplifiedSolution();
      if (solution.length === 0) return;

      hideVictory();
      stopTimer();
      renderer.clearQueue();
      gameState = 'solving';
      updateStats();

      renderer.enqueueSequence(solution, {
        duration: 115,
        recordHistory: false,
        source: 'solve',
        onAllComplete: () => {
          cube.history = [];
          userUndoStack = [];
          gameState = 'idle';
          elapsedMs = 0;
          moveCount = 0;
          scrambleSeqEl.textContent = 'เฉลยเรียบร้อยแล้ว';
          updateStats();
        }
      });
    }

    function resetCube() {
      if (gameState === 'scrambling' || gameState === 'solving') return;
      hideVictory();
      stopTimer();
      renderer.clearQueue();
      cube.reset();
      gameState = 'idle';
      moveCount = 0;
      elapsedMs = 0;
      userUndoStack = [];
      scrambleSeqEl.textContent = 'กด "สุ่มสลับ" เพื่อเริ่มจับเวลา';
      updateStats();
    }

    btnScramble.addEventListener('click', startScramble);
    btnUndo.addEventListener('click', undoLastMove);
    btnSolve.addEventListener('click', startAutoSolve);
    btnReset.addEventListener('click', resetCube);
    btnResetView.addEventListener('click', () => renderer.resetView(true));
    btnPlayAgain.addEventListener('click', startScramble);
    btnCloseVictory.addEventListener('click', hideVictory);

    moveButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const notation = btn.getAttribute('data-move');
        if (!notation) return;
        enqueueUserTurn({ notation });
      });
    });

    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        startScramble();
        return;
      }

      const key = e.key.toUpperCase();
      if (key === 'Z') {
        e.preventDefault();
        undoLastMove();
        return;
      }

      if (['U', 'D', 'L', 'R', 'F', 'B'].includes(key)) {
        e.preventDefault();
        const notation = e.shiftKey ? `${key}'` : key;
        enqueueUserTurn({ notation });
      }
    });

    updateStats();
  });
})();
