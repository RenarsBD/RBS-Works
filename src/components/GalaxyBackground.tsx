import { useEffect, useRef } from 'react';

interface StarNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseAlpha: number;
  twinklePhase: number;
  twinkleSpeed: number;
  depth: number;
  color: string;
  flash: number;
}

interface FlyingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  tailLength: number;
  history: { x: number; y: number }[];
}

interface SplashParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface SplashRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
}

interface PlanetTheme {
  name: string;
  bodyLight: string;
  bodyMid: string;
  bodyDark: string;
  bandColor: string;
  glowColor: string;
  ringColor: string;
  moonColor: string;
}

interface PlanetMoon {
  orbitRx: number;
  orbitRy: number;
  angle: number;
  speed: number;
  size: number;
  tiltOffset: number;
  color: string;
}

interface PlanetFlyby {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  tilt: number;
  thetaStart: number;
  thetaEnd: number;
  startTime: number;
  duration: number;
  radius: number;
  axisTilt: number;
  hasRings: boolean;
  ringInnerRatio: number;
  ringOuterRatio: number;
  ringFlatness: number;
  theme: PlanetTheme;
  moons: PlanetMoon[];
  craters: { x: number; y: number; r: number }[];
  opacity: number;
  nearAngle: number;
  scaleMin: number;
  scaleMax: number;
}

const STAR_COLORS = ['#EEF7F8', '#C6EEF2', '#8CDCE5', '#68C2CF'];
const SPLASH_COLORS = ['#FFFFFF', '#D8F6FA', '#8DE6F0', '#F48791'];

const PLANET_THEMES: PlanetTheme[] = [
  {
    name: 'turquoise-giant',
    bodyLight: '#A8ECF2',
    bodyMid: '#3FA4B5',
    bodyDark: '#0D3842',
    bandColor: 'rgba(214, 248, 252, 0.18)',
    glowColor: 'rgba(110, 222, 236, 0.28)',
    ringColor: 'rgba(176, 238, 246, 0.55)',
    moonColor: '#DDF5F8',
  },
  {
    name: 'amber-world',
    bodyLight: '#F6CFA0',
    bodyMid: '#C07B52',
    bodyDark: '#36211B',
    bandColor: 'rgba(255, 226, 186, 0.16)',
    glowColor: 'rgba(235, 168, 110, 0.22)',
    ringColor: 'rgba(244, 210, 170, 0.5)',
    moonColor: '#F3DFC8',
  },
  {
    name: 'ice-moon',
    bodyLight: '#EEF7FA',
    bodyMid: '#8FB5C4',
    bodyDark: '#1E3C47',
    bandColor: 'rgba(255, 255, 255, 0.12)',
    glowColor: 'rgba(202, 236, 248, 0.26)',
    ringColor: 'rgba(210, 240, 248, 0.45)',
    moonColor: '#FFFFFF',
  },
  {
    name: 'coral-exo',
    bodyLight: '#F4B6BE',
    bodyMid: '#B84B59',
    bodyDark: '#381620',
    bandColor: 'rgba(255, 214, 220, 0.15)',
    glowColor: 'rgba(224, 96, 112, 0.24)',
    ringColor: 'rgba(242, 188, 196, 0.48)',
    moonColor: '#F6D8DC',
  },
  {
    name: 'deep-teal',
    bodyLight: '#7AD4E0',
    bodyMid: '#247387',
    bodyDark: '#0A2630',
    bandColor: 'rgba(160, 232, 242, 0.16)',
    glowColor: 'rgba(72, 188, 206, 0.28)',
    ringColor: 'rgba(150, 228, 238, 0.52)',
    moonColor: '#C4ECF2',
  },
];

export function GalaxyBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointer = { x: -9999, y: -9999, active: false };

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId: number | null = null;
    let stars: StarNode[] = [];
    let flyingStars: FlyingStar[] = [];
    let splashParticles: SplashParticle[] = [];
    let splashRings: SplashRing[] = [];
    let nextSpawnTime = performance.now() + 10000 + Math.random() * 50000;
    let activePlanet: PlanetFlyby | null = null;
    let nextPlanetSpawnTime = performance.now() + 2600;
    let lastThemeIndex = -1;

    const createStars = () => {
      const area = width * height;
      const count = Math.max(46, Math.min(120, Math.floor(area / 13800)));
      stars = Array.from({ length: count }, (_, i) => {
        const depth = 0.32 + Math.random() * 0.68;
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.08 + Math.random() * 0.16) * depth;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: (0.75 + Math.random() * 1.4) * depth + 0.35,
          baseAlpha: 0.28 + Math.random() * 0.52 * depth,
          twinklePhase: Math.random() * Math.PI * 2,
          twinkleSpeed: 0.008 + Math.random() * 0.018,
          depth,
          color: STAR_COLORS[i % STAR_COLORS.length],
          flash: 0,
        };
      });
    };

    const spawnFlyingStar = () => {
      if (stars.length === 0) return;

      // Pick a random edge to launch from
      const edge = Math.floor(Math.random() * 4);
      let startX = 0;
      let startY = 0;

      if (edge === 0) {
        startX = Math.random() * width;
        startY = -20;
      } else if (edge === 1) {
        startX = width + 20;
        startY = Math.random() * height;
      } else if (edge === 2) {
        startX = Math.random() * width;
        startY = height + 20;
      } else {
        startX = -20;
        startY = Math.random() * height;
      }

      // Aim generally toward a constellation star so natural collisions happen often
      let targetX = width * (0.2 + Math.random() * 0.6);
      let targetY = height * (0.2 + Math.random() * 0.6);
      if (Math.random() < 0.72) {
        const candidate = stars[Math.floor(Math.random() * stars.length)];
        targetX = candidate.x + (Math.random() - 0.5) * 18;
        targetY = candidate.y + (Math.random() - 0.5) * 18;
      }

      const dx = targetX - startX;
      const dy = targetY - startY;
      const dist = Math.hypot(dx, dy) || 1;
      const speed = 3.4 + Math.random() * 2.1;

      flyingStars.push({
        x: startX,
        y: startY,
        vx: (dx / dist) * speed,
        vy: (dy / dist) * speed,
        speed,
        tailLength: 18 + Math.floor(Math.random() * 8),
        history: [{ x: startX, y: startY }],
      });
    };

    const triggerSplash = (x: number, y: number, targetStar: StarNode) => {
      targetStar.flash = 1.0;

      splashRings.push({
        x,
        y,
        radius: 3,
        maxRadius: 34 + Math.random() * 18,
        life: 0,
        maxLife: 40,
      });

      const count = 14 + Math.floor(Math.random() * 6);
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = 0.9 + Math.random() * 2.8;
        splashParticles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 0.9 + Math.random() * 1.9,
          life: 0,
          maxLife: 34 + Math.floor(Math.random() * 24),
          color: SPLASH_COLORS[i % SPLASH_COLORS.length],
        });
      }
    };

    const getEllipticPoint = (p: PlanetFlyby, theta: number) => {
      const lx = Math.cos(theta) * p.rx;
      const ly = Math.sin(theta) * p.ry;
      const cosT = Math.cos(p.tilt);
      const sinT = Math.sin(p.tilt);
      return {
        x: p.cx + lx * cosT - ly * sinT,
        y: p.cy + lx * sinT + ly * cosT,
      };
    };

    const spawnPlanet = (now: number) => {
      // Pick a theme different from the previous planet for variety
      let themeIndex = Math.floor(Math.random() * PLANET_THEMES.length);
      if (PLANET_THEMES.length > 1 && themeIndex === lastThemeIndex) {
        themeIndex = (themeIndex + 1) % PLANET_THEMES.length;
      }
      lastThemeIndex = themeIndex;
      const theme = PLANET_THEMES[themeIndex];

      // Pronounced tilted ellipse centered near the viewport so the full curve sweeps visibly
      const rx = width * (0.45 + Math.random() * 0.14);
      const ry = height * (0.35 + Math.random() * 0.13);
      const cx = width * (0.42 + Math.random() * 0.16);
      const cy = height * (0.44 + Math.random() * 0.12);
      const tilt = (Math.random() < 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.36);

      // Wide sweeping angular span (approx. 230°–290°) so the bend/curvature is unmistakable
      const direction = Math.random() < 0.5 ? 1 : -1;
      const thetaStart = Math.random() * Math.PI * 2;
      const thetaSpan = Math.PI * (1.28 + Math.random() * 0.34);
      const thetaEnd = thetaStart + direction * thetaSpan;

      // Closest pass (perihelion) placed earlier on the arc so the planet flies much further away
      const nearAngle = thetaStart + direction * thetaSpan * (0.2 + Math.random() * 0.22);
      const radius = 17 + Math.random() * 14;

      const hasRings = Math.random() < 0.78;
      const moonCount = hasRings ? (Math.random() < 0.65 ? 1 : 2) : 2;
      const moons: PlanetMoon[] = Array.from({ length: moonCount }, (_, idx) => {
        const orbitRx = radius * (2.35 + idx * 0.85 + Math.random() * 0.3);
        const orbitRy = orbitRx * (0.3 + Math.random() * 0.12);
        return {
          orbitRx,
          orbitRy,
          angle: Math.random() * Math.PI * 2,
          speed: (idx % 2 === 0 ? 1 : -0.75) * (0.018 + Math.random() * 0.016),
          size: 1.8 + Math.random() * 1.9,
          tiltOffset: (Math.random() - 0.5) * 0.35,
          color: theme.moonColor,
        };
      });

      const craters = Array.from({ length: 4 }, () => {
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * radius * 0.56;
        return {
          x: Math.cos(a) * d,
          y: Math.sin(a) * d,
          r: radius * (0.09 + Math.random() * 0.1),
        };
      });

      activePlanet = {
        cx,
        cy,
        rx,
        ry,
        tilt,
        thetaStart,
        thetaEnd,
        startTime: now,
        duration: 15000 + Math.random() * 45000,
        radius,
        axisTilt: (Math.random() - 0.5) * 0.75,
        hasRings,
        ringInnerRatio: 1.42 + Math.random() * 0.12,
        ringOuterRatio: 2.15 + Math.random() * 0.25,
        ringFlatness: 0.27 + Math.random() * 0.1,
        theme,
        moons,
        craters,
        opacity: 0.88,
        nearAngle,
        scaleMin: 0.12 + Math.random() * 0.08,
        scaleMax: 1.25 + Math.random() * 0.28,
      };
      nextPlanetSpawnTime = now + 10000;
    };

    const drawPlanet = (p: PlanetFlyby, progress: number) => {
      const theta = p.thetaStart + (p.thetaEnd - p.thetaStart) * progress;
      const pos = getEllipticPoint(p, theta);

      // Gentle fade in/out over 2.2 seconds regardless of total flyby duration
      const elapsedMs = p.duration * progress;
      const remainingMs = p.duration * (1 - progress);
      const edgeFade = Math.min(1, elapsedMs / 2200, remainingMs / 2200);

      // Perspective depth along the ellipse (1 = closest pass, 0 = far away in deep space)
      const rawDepth = (Math.cos(theta - p.nearAngle) + 1) * 0.5;
      const persp = Math.pow(rawDepth, 1.55);
      const depthScale = p.scaleMin + (p.scaleMax - p.scaleMin) * persp;
      const depthAlpha = 0.28 + 0.72 * Math.pow(rawDepth, 0.85);
      const alpha = p.opacity * edgeFade * depthAlpha;
      if (alpha <= 0.01) return;

      // Faint full elliptic orbit guide so the pronounced curve is always legible
      ctx.save();
      ctx.translate(p.cx, p.cy);
      ctx.rotate(p.tilt);
      ctx.strokeStyle = `rgba(154, 224, 236, ${(0.085 * edgeFade).toFixed(3)})`;
      ctx.lineWidth = 0.85;
      ctx.setLineDash([2, 10]);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Brighter dashed trajectory trail behind and slightly ahead of the planet
      const trailSteps = 64;
      const trailStart = Math.max(0, progress - 0.55);
      const trailEnd = Math.min(1, progress + 0.22);
      ctx.save();
      ctx.lineWidth = 1.05;
      ctx.setLineDash([4, 7]);
      const pStart = getEllipticPoint(p, p.thetaStart + (p.thetaEnd - p.thetaStart) * trailStart);
      const pEnd = getEllipticPoint(p, p.thetaStart + (p.thetaEnd - p.thetaStart) * trailEnd);
      const pathGrad = ctx.createLinearGradient(pStart.x, pStart.y, pEnd.x, pEnd.y);
      pathGrad.addColorStop(0, 'rgba(150, 228, 238, 0)');
      pathGrad.addColorStop(0.68, `rgba(176, 238, 246, ${(0.28 * edgeFade).toFixed(3)})`);
      pathGrad.addColorStop(1, 'rgba(150, 228, 238, 0)');
      ctx.strokeStyle = pathGrad;
      ctx.beginPath();
      for (let i = 0; i <= trailSteps; i++) {
        const u = trailStart + ((trailEnd - trailStart) * i) / trailSteps;
        const pt = getEllipticPoint(p, p.thetaStart + (p.thetaEnd - p.thetaStart) * u);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Advance moon orbital angles
      const moonPositions = p.moons.map((m) => {
        m.angle += m.speed;
        const mx = Math.cos(m.angle) * m.orbitRx;
        const my = Math.sin(m.angle) * m.orbitRy;
        return { moon: m, mx, my, isBehind: Math.sin(m.angle) < 0 };
      });

      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(p.axisTilt);
      ctx.scale(depthScale, depthScale);
      ctx.globalAlpha = alpha;

      // Soft outer atmospheric glow
      const halo = ctx.createRadialGradient(0, 0, p.radius * 0.65, 0, 0, p.radius * 2.15);
      halo.addColorStop(0, p.theme.glowColor);
      halo.addColorStop(1, 'rgba(10, 37, 44, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 2.15, 0, Math.PI * 2);
      ctx.fill();

      // Moon orbit ellipses (back arcs + full delicate lines)
      for (const m of p.moons) {
        ctx.save();
        ctx.rotate(m.tiltOffset);
        ctx.strokeStyle = 'rgba(196, 240, 246, 0.22)';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.ellipse(0, 0, m.orbitRx, m.orbitRy, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Moons currently passing behind the planet
      for (const mp of moonPositions) {
        if (!mp.isBehind) continue;
        ctx.save();
        ctx.rotate(mp.moon.tiltOffset);
        ctx.fillStyle = mp.moon.color;
        ctx.globalAlpha = alpha * 0.72;
        ctx.beginPath();
        ctx.arc(mp.mx, mp.my, mp.moon.size * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Back half of planetary rings
      if (p.hasRings) {
        const ringMid = (p.ringInnerRatio + p.ringOuterRatio) * 0.5 * p.radius;
        const ringThickness = (p.ringOuterRatio - p.ringInnerRatio) * p.radius * 0.68;
        ctx.save();
        ctx.globalAlpha = alpha * 0.55;
        ctx.strokeStyle = p.theme.ringColor;
        ctx.lineWidth = ringThickness;
        ctx.beginPath();
        ctx.ellipse(0, 0, ringMid, ringMid * p.ringFlatness, 0, Math.PI, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(
          0,
          0,
          p.radius * p.ringOuterRatio * 0.94,
          p.radius * p.ringOuterRatio * 0.94 * p.ringFlatness,
          0,
          Math.PI,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
      }

      // Planet body with spherical shading
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.clip();

      const bodyGrad = ctx.createRadialGradient(
        -p.radius * 0.36,
        -p.radius * 0.34,
        p.radius * 0.1,
        0,
        0,
        p.radius * 1.15
      );
      bodyGrad.addColorStop(0, p.theme.bodyLight);
      bodyGrad.addColorStop(0.52, p.theme.bodyMid);
      bodyGrad.addColorStop(1, p.theme.bodyDark);
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(-p.radius, -p.radius, p.radius * 2, p.radius * 2);

      // Subtle atmospheric bands
      ctx.fillStyle = p.theme.bandColor;
      ctx.fillRect(-p.radius, -p.radius * 0.42, p.radius * 2, p.radius * 0.2);
      ctx.fillRect(-p.radius, p.radius * 0.08, p.radius * 2, p.radius * 0.16);
      ctx.fillRect(-p.radius, p.radius * 0.46, p.radius * 2, p.radius * 0.12);

      // Subtle surface craters / texture
      ctx.fillStyle = 'rgba(8, 28, 34, 0.2)';
      for (const c of p.craters) {
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft rim highlight on sunlit limb
      const rimGrad = ctx.createLinearGradient(-p.radius, -p.radius, p.radius, p.radius);
      rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
      rimGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
      rimGrad.addColorStop(1, 'rgba(4, 16, 20, 0.35)');
      ctx.fillStyle = rimGrad;
      ctx.fillRect(-p.radius, -p.radius, p.radius * 2, p.radius * 2);
      ctx.restore();

      // Front half of planetary rings
      if (p.hasRings) {
        const ringMid = (p.ringInnerRatio + p.ringOuterRatio) * 0.5 * p.radius;
        const ringThickness = (p.ringOuterRatio - p.ringInnerRatio) * p.radius * 0.68;
        ctx.save();
        ctx.globalAlpha = alpha * 0.78;
        ctx.strokeStyle = p.theme.ringColor;
        ctx.lineWidth = ringThickness;
        ctx.beginPath();
        ctx.ellipse(0, 0, ringMid, ringMid * p.ringFlatness, 0, 0, Math.PI);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(
          0,
          0,
          p.radius * p.ringOuterRatio * 0.94,
          p.radius * p.ringOuterRatio * 0.94 * p.ringFlatness,
          0,
          0,
          Math.PI
        );
        ctx.stroke();
        ctx.restore();
      }

      // Front half of moon orbit ellipses
      for (const m of p.moons) {
        ctx.save();
        ctx.rotate(m.tiltOffset);
        ctx.strokeStyle = 'rgba(196, 240, 246, 0.32)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.ellipse(0, 0, m.orbitRx, m.orbitRy, 0, 0, Math.PI);
        ctx.stroke();
        ctx.restore();
      }

      // Moons currently passing in front of the planet
      for (const mp of moonPositions) {
        if (mp.isBehind) continue;
        ctx.save();
        ctx.rotate(mp.moon.tiltOffset);
        const mGlow = ctx.createRadialGradient(mp.mx, mp.my, 0, mp.mx, mp.my, mp.moon.size * 2.8);
        mGlow.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
        mGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = mGlow;
        ctx.beginPath();
        ctx.arc(mp.mx, mp.my, mp.moon.size * 2.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = mp.moon.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(mp.mx, mp.my, mp.moon.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      createStars();
    };

    const handlePointerMove = (e: MouseEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    const drawNebulaWash = (time: number) => {
      const driftX = Math.sin(time * 0.00018) * width * 0.06;
      const driftY = Math.cos(time * 0.00014) * height * 0.05;

      const g1 = ctx.createRadialGradient(
        width * 0.22 + driftX,
        height * 0.28 + driftY,
        0,
        width * 0.22 + driftX,
        height * 0.28 + driftY,
        Math.max(width, height) * 0.45
      );
      g1.addColorStop(0, 'rgba(32, 126, 140, 0.16)');
      g1.addColorStop(0.55, 'rgba(18, 76, 88, 0.06)');
      g1.addColorStop(1, 'rgba(10, 37, 44, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, width, height);

      const g2 = ctx.createRadialGradient(
        width * 0.78 - driftX * 0.8,
        height * 0.68 - driftY * 0.9,
        0,
        width * 0.78 - driftX * 0.8,
        height * 0.68 - driftY * 0.9,
        Math.max(width, height) * 0.48
      );
      g2.addColorStop(0, 'rgba(42, 138, 152, 0.13)');
      g2.addColorStop(0.5, 'rgba(14, 62, 74, 0.05)');
      g2.addColorStop(1, 'rgba(10, 37, 44, 0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, width, height);
    };

    const renderFrame = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      drawNebulaWash(time);

      const linkDistance = 148;
      const pointerLinkDistance = 175;

      // Update drifting galaxy stars
      if (!prefersReduced) {
        for (const star of stars) {
          star.x += star.vx;
          star.y += star.vy;
          star.twinklePhase += star.twinkleSpeed;
          if (star.flash > 0) {
            star.flash = Math.max(0, star.flash - 0.024);
          }

          if (pointer.active) {
            const pdx = pointer.x - star.x;
            const pdy = pointer.y - star.y;
            const pDist = Math.hypot(pdx, pdy);
            if (pDist > 20 && pDist < 220) {
              const pull = (1 - pDist / 220) * 0.014 * star.depth;
              star.x += pdx * pull;
              star.y += pdy * pull;
            }
          }

          if (star.x < -12) star.x = width + 12;
          if (star.x > width + 12) star.x = -12;
          if (star.y < -12) star.y = height + 12;
          if (star.y > height + 12) star.y = -12;
        }

        // Periodically spawn flying stars
        if (time >= nextSpawnTime && flyingStars.length < 1) {
          spawnFlyingStar();
          nextSpawnTime = time + 10000 + Math.random() * 50000;
        }

        // Spawn one random planet flying by on an elliptic curve every 10 seconds
        if (activePlanet === null && time >= nextPlanetSpawnTime) {
          spawnPlanet(time);
        }
      }

      // Draw constellation connection lines
      ctx.lineWidth = 0.7;
      for (let i = 0; i < stars.length; i++) {
        const a = stars[i];
        for (let j = i + 1; j < stars.length; j++) {
          const b = stars[j];
          const dx = a.x - b.x;
          if (Math.abs(dx) > linkDistance) continue;
          const dy = a.y - b.y;
          if (Math.abs(dy) > linkDistance) continue;

          const dist = Math.hypot(dx, dy);
          if (dist < linkDistance) {
            const boost = Math.max(a.flash, b.flash) * 0.25;
            const alpha =
              (1 - dist / linkDistance) * 0.2 * Math.min(a.depth, b.depth) + boost;
            ctx.strokeStyle = `rgba(154, 224, 232, ${Math.min(0.6, alpha).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }

        if (pointer.active && !prefersReduced) {
          const pdx = a.x - pointer.x;
          const pdy = a.y - pointer.y;
          const pDist = Math.hypot(pdx, pdy);
          if (pDist < pointerLinkDistance) {
            const alpha = (1 - pDist / pointerLinkDistance) * 0.26;
            ctx.strokeStyle = `rgba(196, 240, 245, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }
      }

      // Draw drifting galaxy stars (plus collision flash glow)
      for (const star of stars) {
        const twinkle = 0.72 + Math.sin(star.twinklePhase) * 0.28;
        const alpha = Math.min(1, star.baseAlpha * twinkle + star.flash * 0.7);
        const renderRadius = star.radius + star.flash * 2.2;

        if (renderRadius > 1.35 || star.flash > 0.05) {
          const haloSize = renderRadius * (4.5 + star.flash * 4);
          const glow = ctx.createRadialGradient(star.x, star.y, 0, star.x, star.y, haloSize);
          glow.addColorStop(
            0,
            star.flash > 0.1
              ? `rgba(255, 255, 255, ${(alpha * 0.65).toFixed(3)})`
              : `rgba(190, 240, 246, ${(alpha * 0.34).toFixed(3)})`
          );
          glow.addColorStop(1, 'rgba(190, 240, 246, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(star.x, star.y, haloSize, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.globalAlpha = Math.max(0.08, Math.min(1, alpha));
        ctx.fillStyle = star.flash > 0.25 ? '#FFFFFF' : star.color;
        ctx.beginPath();
        ctx.arc(star.x, star.y, renderRadius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Draw active flying planet with rings/moons along its elliptic curve
      if (!prefersReduced && activePlanet !== null) {
        const elapsed = time - activePlanet.startTime;
        const progress = elapsed / activePlanet.duration;
        if (progress >= 1) {
          activePlanet = null;
        } else if (progress >= 0) {
          drawPlanet(activePlanet, progress);
        }
      }

      // Update & draw flying stars, checking collision against galaxy stars
      if (!prefersReduced) {
        const survivingFlying: FlyingStar[] = [];
        for (const f of flyingStars) {
          f.x += f.vx;
          f.y += f.vy;
          f.history.push({ x: f.x, y: f.y });
          if (f.history.length > f.tailLength) {
            f.history.shift();
          }

          // Check collision with any visible galaxy star
          let collided = false;
          if (f.x >= 0 && f.x <= width && f.y >= 0 && f.y <= height) {
            for (const star of stars) {
              const hitDist = Math.hypot(f.x - star.x, f.y - star.y);
              if (hitDist <= star.radius + 11) {
                triggerSplash(star.x, star.y, star);
                collided = true;
                break;
              }
            }
          }

          if (collided) continue;

          // Remove if exited far past viewport
          if (f.x < -80 || f.x > width + 80 || f.y < -80 || f.y > height + 80) {
            continue;
          }

          // Draw tapering luminous tail
          if (f.history.length > 1) {
            const tailStart = f.history[0];
            const tailGrad = ctx.createLinearGradient(tailStart.x, tailStart.y, f.x, f.y);
            tailGrad.addColorStop(0, 'rgba(140, 232, 242, 0)');
            tailGrad.addColorStop(0.6, 'rgba(140, 232, 242, 0.35)');
            tailGrad.addColorStop(1, 'rgba(255, 255, 255, 0.92)');
            ctx.strokeStyle = tailGrad;
            ctx.lineWidth = 2.0;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(tailStart.x, tailStart.y);
            for (let k = 1; k < f.history.length; k++) {
              ctx.lineTo(f.history[k].x, f.history[k].y);
            }
            ctx.stroke();
          }

          // Draw bright flying star head
          const headGlow = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 12);
          headGlow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
          headGlow.addColorStop(0.35, 'rgba(166, 240, 248, 0.5)');
          headGlow.addColorStop(1, 'rgba(166, 240, 248, 0)');
          ctx.fillStyle = headGlow;
          ctx.beginPath();
          ctx.arc(f.x, f.y, 12, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(f.x, f.y, 2.2, 0, Math.PI * 2);
          ctx.fill();

          survivingFlying.push(f);
        }
        flyingStars = survivingFlying;

        // Draw expanding collision ripple rings
        const survivingRings: SplashRing[] = [];
        for (const ring of splashRings) {
          ring.life += 1;
          if (ring.life >= ring.maxLife) continue;
          const t = ring.life / ring.maxLife;
          const easeOut = 1 - Math.pow(1 - t, 3);
          ring.radius = 3 + (ring.maxRadius - 3) * easeOut;
          const alpha = (1 - t) * 0.6;
          ctx.strokeStyle = `rgba(182, 242, 248, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.4 * (1 - t) + 0.4;
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
          ctx.stroke();
          survivingRings.push(ring);
        }
        splashRings = survivingRings;

        // Draw splashing starlight droplets
        const survivingParticles: SplashParticle[] = [];
        for (const p of splashParticles) {
          p.life += 1;
          if (p.life >= p.maxLife) continue;
          const t = p.life / p.maxLife;
          const prevX = p.x;
          const prevY = p.y;
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.94;
          p.vy *= 0.94;

          const alpha = (1 - t) * 0.95;
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * (1 - t * 0.5);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();

          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.4, p.size * (1 - t * 0.6)), 0, Math.PI * 2);
          ctx.fill();

          survivingParticles.push(p);
        }
        ctx.globalAlpha = 1;
        splashParticles = survivingParticles;

        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    resize();
    renderFrame(performance.now());

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
    />
  );
}
