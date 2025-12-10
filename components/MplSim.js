'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// ===== ATTRACTOR DEFINITIONS =====
// Each entry defines the ODE, defaults, and visual scale
const ATTRACTORS = {
  lorenz: {
    name: 'Lorenz',
    defaultA: 10,
    defaultB: 28,
    scale: 0.8,
    // dx = a(y - x)
    // dy = x(b - z) - y
    // dz = xy - 8/3 z
    ode: (x, y, z, a, b) => [
      a * (y - x),
      x * (b - z) - y,
      x * y - (8 / 3) * z
    ]
  },
  chen: {
    name: 'Chen',
    defaultA: 35,
    defaultB: 3,
    scale: 0.6,
    // dx = a(y - x)
    // dy = (c - a)x - xz + cy  (where c = 28)
    // dz = xy - bz
    ode: (x, y, z, a, b) => {
      const c = 28;
      return [
        a * (y - x),
        (c - a) * x - x * z + c * y,
        x * y - b * z
      ];
    }
  },
  thomas: {
    name: 'Thomas',
    defaultA: 0.208186, // represented as 'b' in literature often
    defaultB: 0,   // unused
    scale: 4.0,
    // Cyclic symmetric
    // dx = sin(y) - bx
    // dy = sin(z) - bx
    // dz = sin(x) - bx
    ode: (x, y, z, a, b) => [
      Math.sin(y) - a * x,
      Math.sin(z) - a * y,
      Math.sin(x) - a * z
    ]
  },
  halvorsen: {
    name: 'Halvorsen',
    defaultA: 1.4,
    defaultB: 0,
    scale: 1.5,
    // dx = -ax - 4y - 4z - y^2
    // dy = -ay - 4z - 4x - z^2
    // dz = -az - 4x - 4y - x^2
    ode: (x, y, z, a, b) => [
      -a * x - 4 * y - 4 * z - y * y,
      -a * y - 4 * z - 4 * x - z * z,
      -a * z - 4 * x - 4 * y - x * x
    ]
  },
  scroll: {
    name: 'Double Scroll (Chua)',
    defaultA: 9, // alpha
    defaultB: 14.28, // beta
    scale: 2.5,
    // Approximate Chua's circuit
    // dx = a(y - x - f(x))
    // dy = x - y + z
    // dz = -b * y
    // f(x) = m1*x + 0.5*(m0-m1)(|x+1| - |x-1|)
    ode: (x, y, z, a, b) => {
      const m0 = -1.143;
      const m1 = -0.714;
      const h = m1 * x + 0.5 * (m0 - m1) * (Math.abs(x + 1) - Math.abs(x - 1));
      return [
        a * (y - x - h),
        x - y + z,
        -b * y
      ];
    }
  },
  rossler: {
    name: 'Rössler',
    defaultA: 0.1,
    defaultB: 0.1, // b
    defaultC: 14,  // c
    scale: 1.5,
    // dx = -y - z
    // dy = x + ay
    // dz = b + z(x - c)  (c usually 5.7)
    ode: (x, y, z, a, b) => {
      const c = 5.7;
      return [
        -y - z,
        x + a * y,
        b + z * (x - c)
      ];
    }
  },
  aizawa: {
    name: 'Aizawa',
    defaultA: 0.95, // epsilon
    defaultB: 0.7,  // beta
    scale: 4.5,
    // Complex sphere-like attractor
    ode: (x, y, z, a, b) => {
      // a = epsilon, b = beta (usually 0.7), gamma = 0.6, alpha = 0.25
      const gamma = 0.6;
      const alpha = 0.25;
      const dx = (z - b) * x - 3.5 * y; // d = 3.5
      const dy = 3.5 * x + (z - b) * y;
      const dz = gamma + a * z - (z * z * z) / 3 - (x * x + y * y) * (1 + alpha * z) + 0.1 * z * x * x * x;
      return [dx, dy, dz];
    }
  },
  rabinovich: {
    name: 'Rabinovich-Fabrikant',
    defaultA: 0.11, // gamma
    defaultB: 0.8, // alpha
    scale: 12.0, // Needs large visual scale up
    // Highly unstable, needs small dt
    ode: (x, y, z, a, b) => [
      y * (z - 1 + x * x) + a * x,
      x * (3 * z + 1 - x * x) + a * y,
      -2 * z * (b + x * y)
    ]
  },
  liepnik: {
    name: 'Liepnik-Newton',
    defaultA: 0.9,
    defaultB: 0,
    scale: 8.0,
    // dx = -ax + y + 10yz
    // dy = -x - 0.4y + 5xz
    // dz = bz - 5xy (original code used b for 'c' term basically)
    // Standard params: a=0.9, b=0.4? Using the provided one from original request modified
    ode: (x, y, z, a, b) => [
      -a * x + y + 10 * y * z,
      -x - 0.4 * y + 5 * x * z,
      0.25 * z - 5 * x * y // fixed 0.25 approx for stability
    ]
  }
};

// ===== settings =====
const AUTO_RESET_MS = 30_000;
const EDGE_GUTTER_PX = 150;
const BORDER_PX = 12;
const BORDER_COLOR_LIGHT = '#E6C000';
const BORDER_COLOR_DARK  = '#BF00E6';

const INITIAL_LINES = 60;
const MAX_LINES = 300;
const TAIL = 120; // Longer tail for smoother visualization
const SPAWN_MS = 3500;
const SPAWN_MIN = 1;
const SPAWN_MAX = 3;

const SPAWN_COUNTS = { 1: 5, 2: 12, 3: 22 };

function clampCap(x, y, z, CLIP, CAP) {
  x = Math.max(-CLIP, Math.min(CLIP, x));
  y = Math.max(-CLIP, Math.min(CLIP, y));
  z = Math.max(-CLIP, Math.min(CLIP, z));
  const n = Math.hypot(x, y, z);
  if (n > CAP) {
    const s = CAP / n;
    return [x * s, y * s, z * s];
  }
  return [x, y, z];
}

function hexToRgba(hex, alpha = 1) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export default function AttractorCanvas() {
  const mountRef = useRef(null);

  // UI State
  const [selectedKey, setSelectedKey] = useState('lorenz');
  const [a, setA] = useState(ATTRACTORS.lorenz.defaultA);
  const [b, setB] = useState(ATTRACTORS.lorenz.defaultB);
  
  const [stable, setStable] = useState(true);
  const [isDark, setIsDark] = useState(false);
  const [autoSpawn, setAutoSpawn] = useState(true);
  const [spawnLevel, setSpawnLevel] = useState(1);

  // Refs for Live Param Access
  const paramsRef = useRef({ 
    a, b, stable, 
    key: 'lorenz', 
    scale: ATTRACTORS.lorenz.scale 
  });

  // Sync state to refs
  useEffect(() => { 
    paramsRef.current.a = a; 
    paramsRef.current.b = b;
    paramsRef.current.stable = stable;
    paramsRef.current.key = selectedKey;
    paramsRef.current.scale = ATTRACTORS[selectedKey].scale;
  }, [a, b, stable, selectedKey]);

  // ThreeJS Refs
  const headsRef = useRef([]);      
  const trailsRef = useRef([]);     
  const posAttrsRef = useRef([]);   
  const linesRef = useRef([]);      
  const groupRef = useRef(null);    
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);

  // Theme detection
  useEffect(() => {
    const computeTheme = () =>
      setIsDark(
        document.documentElement.classList.contains('dark') ||
        document.body.classList.contains('dark')
      );
    computeTheme();
    const mo = new MutationObserver(computeTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, []);

  // Handle Attractor Switch
  const handleAttractorChange = (key) => {
    const config = ATTRACTORS[key];
    setSelectedKey(key);
    setA(config.defaultA);
    setB(config.defaultB);
    resetSim(true); // Hard reset
  };

  // Main Scene Setup
  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio ?? 1, 2));
    host.appendChild(renderer.domElement);
    Object.assign(renderer.domElement.style, {
      position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block',
    });

    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 0.4));

    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2000);
    camera.position.set(0, 0, 60);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.6;
    controls.minDistance = 5;
    controls.maxDistance = 300;
    controlsRef.current = controls;

    const group = new THREE.Group();
    scene.add(group);
    groupRef.current = group;

    // Line Factory
    function makeLine(head) {
      const positions = new Float32Array(3 * TAIL);
      // Initialize points at head location
      for (let k = 0; k < TAIL; k++) {
        positions[3 * k + 0] = head.x;
        positions[3 * k + 1] = head.y;
        positions[3 * k + 2] = head.z;
      }
      const geom = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(positions, 3);
      attr.setUsage(THREE.DynamicDrawUsage);
      geom.setAttribute('position', attr);

      // Color based on creation order for variety
      const hue = (linesRef.current.length % 360) / 360;
      const color = new THREE.Color().setHSL(hue, 0.85, 0.55);
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8 });
      const line = new THREE.Line(geom, mat);
      line.frustumCulled = false;

      group.add(line);
      linesRef.current.push(line);
      trailsRef.current.push(positions);
      posAttrsRef.current.push(attr);
      headsRef.current.push(head);
    }

    // Seed Initial Lines
    for (let i = 0; i < INITIAL_LINES; i++) {
        makeLine(new THREE.Vector3((Math.random()-0.5), (Math.random()-0.5), (Math.random()-0.5)));
    }

    // Resize Handler
    function resize() {
      const r = host.getBoundingClientRect();
      const width  = Math.max(320, Math.floor(r.width));
      const height = Math.max(560, Math.floor(r.height));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    window.addEventListener('resize', resize);
    resize();

    // Integration Logic
    // Using a fixed small timestep for stability, but we do multiple steps per frame
    const dtBase = 0.015; 
    
    function rk4Step(x, y, z, dt, a, b, odeFn) {
      const k1 = odeFn(x, y, z, a, b);
      const k2 = odeFn(x + 0.5 * dt * k1[0], y + 0.5 * dt * k1[1], z + 0.5 * dt * k1[2], a, b);
      const k3 = odeFn(x + 0.5 * dt * k2[0], y + 0.5 * dt * k2[1], z + 0.5 * dt * k2[2], a, b);
      const k4 = odeFn(x + dt * k3[0], y + dt * k3[1], z + dt * k3[2], a, b);
      
      return [
        x + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
        y + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
        z + (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])
      ];
    }

    let raf = 0;
    function loop() {
      const { a, b, stable, key, scale: visualScale } = paramsRef.current;
      const odeFn = ATTRACTORS[key].ode;
      
      // Some attractors (Rabinovich) need very small time steps
      const isSensitive = key === 'rabinovich';
      const steps = stable ? (isSensitive ? 15 : 5) : 1; 
      const dt = isSensitive ? 0.002 : dtBase; 
      const CAP = stable ? 2000 : 10000;
      const CLIP = stable ? 5000 : 10000;

      for (let i = 0; i < headsRef.current.length; i++) {
        const v = headsRef.current[i];
        
        // We track the raw simulation value (unscaled) in the vector
        // but we write the SCALED value to the buffer for rendering
        let x = v.x, y = v.y, z = v.z;

        for (let s = 0; s < steps; s++) {
          [x, y, z] = rk4Step(x, y, z, dt, a, b, odeFn);
          if (stable) [x, y, z] = clampCap(x, y, z, CLIP, CAP);
        }
        
        v.set(x, y, z);

        // Update Trails
        const buf = trailsRef.current[i];
        // Shift data
        buf.copyWithin(3, 0, (buf.length - 3));
        // Add new point (Scaled for visuals)
        buf[0] = x * visualScale; 
        buf[1] = y * visualScale; 
        buf[2] = z * visualScale;
        posAttrsRef.current[i].needsUpdate = true;
      }

      group.rotation.y += 0.001; // Slow rotation
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      host.removeChild(renderer.domElement);
      // Clean refs
      headsRef.current = [];
      trailsRef.current = [];
      posAttrsRef.current = [];
      linesRef.current = [];
    };
  }, []); // Run once on mount

  // Spawning Logic
  const spawnLines = useCallback((count) => {
    const group = groupRef.current;
    if (!group) return;
    const current = linesRef.current.length;
    const canAdd = Math.max(0, MAX_LINES - current);
    const n = Math.min(count, canAdd);
    
    for (let i = 0; i < n; i++) {
      // Random start near center
      const head = new THREE.Vector3(Math.random()-0.5, Math.random()-0.5, Math.random()-0.5);
      
      const positions = new Float32Array(3 * TAIL);
      for (let k = 0; k < TAIL; k++) {
        positions[3 * k + 0] = head.x; positions[3 * k + 1] = head.y; positions[3 * k + 2] = head.z;
      }
      
      const geom = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(positions, 3);
      attr.setUsage(THREE.DynamicDrawUsage);
      geom.setAttribute('position', attr);

      const hue = (linesRef.current.length % 360) / 360;
      const color = new THREE.Color().setHSL(hue, 0.85, 0.55);
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8 });
      const line = new THREE.Line(geom, mat);
      
      group.add(line);
      linesRef.current.push(line);
      trailsRef.current.push(positions);
      posAttrsRef.current.push(attr);
      headsRef.current.push(head);
    }
  }, []);

  // Auto Spawn
  useEffect(() => {
    if (!autoSpawn) return;
    const id = setInterval(() => {
      const burst = Math.floor(Math.random() * (SPAWN_MAX - SPAWN_MIN + 1)) + SPAWN_MIN;
      spawnLines(burst);
    }, SPAWN_MS);
    return () => clearInterval(id);
  }, [autoSpawn, spawnLines]);

  // Reset Logic
  const resetSim = useCallback((fullReset = false) => {
    // If full reset (changing attractor), we move everyone to center
    // If soft reset (timer), we just scramble
    const scale = fullReset ? 0.1 : 2.0; 
    
    for (let i = 0; i < headsRef.current.length; i++) {
      const x = (Math.random() - 0.5) * scale;
      const y = (Math.random() - 0.5) * scale;
      const z = (Math.random() - 0.5) * scale;
      const v = headsRef.current[i];
      v.set(x, y, z);
      
      const buf = trailsRef.current[i];
      // Flatten trail to new point
      for (let k = 0; k < buf.length; k += 3) {
        buf[k] = x; buf[k+1] = y; buf[k+2] = z;
      }
      posAttrsRef.current[i].needsUpdate = true;
    }
  }, []);

  // Auto Reset
  useEffect(() => {
    const id = setInterval(() => resetSim(false), AUTO_RESET_MS);
    return () => clearInterval(id);
  }, [resetSim]);

  // Zoom Helpers
  const applyZoom = useCallback((scale) => {
    const cam = cameraRef.current;
    const ctr = controlsRef.current;
    if (!cam || !ctr) return;
    const dir = cam.position.clone().sub(ctr.target);
    const dist = dir.length();
    const newDist = THREE.MathUtils.clamp(dist * scale, ctr.minDistance, ctr.maxDistance);
    dir.setLength(newDist);
    cam.position.copy(ctr.target).add(dir);
    cam.updateProjectionMatrix();
    ctr.update();
  }, []);

  const fitView = useCallback(() => {
    const group = groupRef.current;
    const cam = cameraRef.current;
    const ctr = controlsRef.current;
    if (!group || !cam || !ctr) return;
    // Simple reset to default view distance
    const dir = cam.position.clone().sub(ctr.target).normalize();
    cam.position.copy(ctr.target.clone().add(dir.multiplyScalar(60)));
    cam.updateProjectionMatrix();
    ctr.update();
  }, []);

  const zoomIn = () => applyZoom(0.9);
  const zoomOut = () => applyZoom(1.1);

  // Styles
  const borderColor = isDark ? BORDER_COLOR_DARK : BORDER_COLOR_LIGHT;
  const accentHex = isDark ? '#BF00E6' : '#E6C000';
  const glowSoft = isDark ? 'rgba(191,0,230,0.45)' : 'rgba(230,192,0,0.45)';

  return (
    <section className="relative w-screen mx-[calc(50%-50vw)] font-sans">
      <div
        className="relative mx-[150px] transition-all duration-700 ease-out"
        style={{ marginLeft: EDGE_GUTTER_PX, marginRight: EDGE_GUTTER_PX }}
      >
        <div
          className="relative overflow-hidden rounded-2xl bg-transparent shadow-[0_10px_40px_rgba(0,0,0,0.35)]"
          style={{
            borderStyle: 'solid',
            borderWidth: BORDER_PX,
            borderColor,
            boxShadow: `0 10px 40px rgba(0,0,0,0.35), 0 0 24px ${accentHex}, 0 0 70px ${glowSoft}`,
          }}
        >
          <div
            ref={mountRef}
            className="relative w-full h-[82vh] md:h-[86vh] lg:h-[88vh] min-h-[560px]"
          />

          {/* Controls Overlay */}
          <div className="absolute bottom-4 md:bottom-5 left-0 right-0 px-3 md:px-6 pb-4 md:pb-6 pointer-events-none z-10">
            <div className="w-full flex justify-center">
              <div
                className="pointer-events-auto rounded-3xl border px-5 py-3 md:px-6 md:py-4 transition-colors duration-300"
                style={{
                  background: isDark
                    ? 'linear-gradient(180deg, rgba(14,14,14,.92), rgba(14,14,14,.75))'
                    : 'linear-gradient(180deg, rgba(255,255,255,.85), rgba(255,255,255,.65))',
                  borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)',
                  backdropFilter: 'blur(12px)',
                  boxShadow: `0 0 0 1px ${isDark ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.08)'}, 0 8px 40px rgba(0,0,0,.35)`,
                }}
              >
                <div className="flex flex-col gap-4 w-[min(90vw,1000px)]">
                  
                  {/* Top Row: Dropdown & Basic Toggles */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/5 pb-3 mb-1 dark:border-white/10">
                    <div className="flex items-center gap-3">
                        <span className="text-xs font-bold uppercase tracking-wider opacity-60">System</span>
                        <select 
                            value={selectedKey}
                            onChange={(e) => handleAttractorChange(e.target.value)}
                            className="bg-transparent border border-black/20 dark:border-white/20 rounded px-2 py-1 text-sm font-semibold focus:outline-none focus:border-[#E6C000] dark:focus:border-[#BF00E6] dark:text-white"
                        >
                            {Object.entries(ATTRACTORS).map(([key, config]) => (
                                <option key={key} value={key} className="dark:bg-zinc-800">
                                    {config.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setStable(!stable)}
                            className={`text-[10px] uppercase font-bold px-2 py-1 rounded border transition ${
                            stable ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/50' 
                                   : 'bg-zinc-100 text-zinc-500 border-zinc-300 dark:bg-zinc-800 dark:border-zinc-700'
                            }`}
                        >
                            {stable ? 'Stable Mode' : 'Raw Mode'}
                        </button>
                        <button
                            onClick={() => resetSim(true)}
                            className="text-[10px] uppercase font-bold px-2 py-1 rounded border bg-zinc-100 text-zinc-600 border-zinc-300 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700"
                        >
                            Reset
                        </button>
                    </div>
                  </div>

                  {/* Sliders Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
                     <label className="flex items-center gap-3">
                        <span className="text-xs font-mono w-12 opacity-70">A-Var</span>
                        <input
                            type="range"
                            min={0} max={selectedKey === 'chen' ? 50 : 30} step={0.01}
                            value={a}
                            onChange={(e) => setA(parseFloat(e.target.value))}
                            className="flex-1 h-1.5 bg-black/10 dark:bg-white/10 rounded-lg appearance-none cursor-pointer"
                            style={{ accentColor: accentHex }}
                        />
                        <span className="text-xs font-mono w-12 text-right">{a.toFixed(2)}</span>
                     </label>

                     <label className="flex items-center gap-3">
                        <span className="text-xs font-mono w-12 opacity-70">B-Var</span>
                        <input
                            type="range"
                            min={0} max={selectedKey === 'lorenz' ? 50 : 30} step={0.01}
                            value={b}
                            onChange={(e) => setB(parseFloat(e.target.value))}
                            className="flex-1 h-1.5 bg-black/10 dark:bg-white/10 rounded-lg appearance-none cursor-pointer"
                            style={{ accentColor: accentHex }}
                        />
                        <span className="text-xs font-mono w-12 text-right">{b.toFixed(2)}</span>
                     </label>
                  </div>

                  {/* Bottom Row: Spawning & Camera */}
                  <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                     {/* Spawning */}
                     <div className="flex items-center gap-2">
                        <button onClick={() => setSpawnLevel(l => Math.max(1, l-1))} className="w-6 h-6 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center text-xs hover:bg-black/10 dark:hover:bg-white/20">-</button>
                        <button 
                            onClick={() => spawnLines(SPAWN_COUNTS[spawnLevel])}
                            className="text-xs font-medium px-3 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/20 hover:bg-blue-500/20 transition"
                        >
                            Spawn {spawnLevel}
                        </button>
                        <button onClick={() => setSpawnLevel(l => Math.min(3, l+1))} className="w-6 h-6 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center text-xs hover:bg-black/10 dark:hover:bg-white/20">+</button>
                        
                        <div className="w-px h-4 bg-black/10 dark:bg-white/10 mx-2" />
                        
                        <button 
                            onClick={() => setAutoSpawn(!autoSpawn)}
                            className={`text-xs font-medium px-3 py-1 rounded-full border transition ${autoSpawn ? 'bg-purple-500/10 text-purple-600 border-purple-500/30' : 'text-zinc-400 border-transparent'}`}
                        >
                            Auto {autoSpawn ? 'ON' : 'OFF'}
                        </button>
                     </div>

                     {/* Camera */}
                     <div className="flex items-center gap-2">
                        <button onClick={zoomIn} className="w-8 h-8 rounded-full border border-black/10 dark:border-white/10 bg-white/50 dark:bg-black/50 backdrop-blur flex items-center justify-center shadow-sm hover:scale-105 active:scale-95 transition">+</button>
                        <button onClick={zoomOut} className="w-8 h-8 rounded-full border border-black/10 dark:border-white/10 bg-white/50 dark:bg-black/50 backdrop-blur flex items-center justify-center shadow-sm hover:scale-105 active:scale-95 transition">-</button>
                        <button onClick={fitView} className="px-3 h-8 rounded-full border border-black/10 dark:border-white/10 bg-white/50 dark:bg-black/50 backdrop-blur text-xs font-medium shadow-sm hover:scale-105 active:scale-95 transition">Fit View</button>
                     </div>
                  </div>

                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}