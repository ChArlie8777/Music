// js/particles.js — 背景緩慢漂浮微光粒子特效（輕量 Canvas 渲染）

(function () {
  const canvas = document.getElementById("particle-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  let width = 0;
  let height = 0;
  let particles = [];
  let animationFrameId = null;

  // 依螢幕面積控制適中粒子數量，確保流暢度
  function getTargetParticleCount() {
    const area = window.innerWidth * window.innerHeight;
    return Math.min(55, Math.max(18, Math.floor(area / 28000)));
  }

  function createParticle(initialRandomY = true) {
    const isGold = Math.random() < 0.72;
    return {
      x: Math.random() * width,
      y: initialRandomY ? Math.random() * height : height + Math.random() * 20,
      radius: 0.8 + Math.random() * 2.1,
      vx: (Math.random() - 0.5) * 0.22,
      vy: -(0.14 + Math.random() * 0.28),
      alpha: 0.08 + Math.random() * 0.24,
      alphaDelta: (Math.random() - 0.5) * 0.0025,
      color: isGold ? "226, 184, 87" : "186, 214, 240",
    };
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targetCount = getTargetParticleCount();
    if (particles.length > targetCount) {
      particles = particles.slice(0, targetCount);
    } else {
      while (particles.length < targetCount) {
        particles.push(createParticle(true));
      }
    }
  }

  function updateAndDraw() {
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.alpha += p.alphaDelta;

      if (p.alpha <= 0.06) {
        p.alpha = 0.06;
        p.alphaDelta = Math.abs(p.alphaDelta);
      } else if (p.alpha >= 0.34) {
        p.alpha = 0.34;
        p.alphaDelta = -Math.abs(p.alphaDelta);
      }

      if (p.y < -12 || p.x < -20 || p.x > width + 20) {
        particles[i] = createParticle(false);
        continue;
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${p.color}, ${p.alpha.toFixed(3)})`;
      ctx.fill();
    }

    animationFrameId = requestAnimationFrame(updateAndDraw);
  }

  window.addEventListener("resize", resizeCanvas, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && animationFrameId) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    } else if (!document.hidden && !animationFrameId) {
      animationFrameId = requestAnimationFrame(updateAndDraw);
    }
  });

  resizeCanvas();
  updateAndDraw();
})();