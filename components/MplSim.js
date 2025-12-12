'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
// If you get an error here, try removing the '.js' extension or checking your three.js version
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// ===== INLINE ICONS (No external dependencies) =====
const Icons = {
  ChevronDown: ({ size = 24, className = "" }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="m6 9 6 6 6-6"/></svg>
  ),
  Activity: ({ size = 24, className = "" }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
  ),
  RefreshCw: ({ size = 24, className = "" }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>
  ),
  Play: ({ size = 24, className = "", fill="none" }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><polygon points="6 3 20 12 6 21 6 3"/></svg>
  ),
  Pause: ({ size = 24, className = "", fill="none" }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><rect x="14" y="4" width="4" height="16" rx="1" /><rect x="6" y="4" width="4" height="16" rx="1" /></svg>
  ),
  Zap: ({ size = 24, className = "" }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
  ),
  ZoomIn: ({ size = 24, className = "" }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
  ),
  ZoomOut: ({ size = 24, className = "" }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
  ),
  Maximize: ({ size = 24, className = "" }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>
  )
};

// ===== ATTRACTOR DEFINITIONS =====
const ATTRACTORS = {
  lorenz: {
    name: 'Lorenz Attractor',
    labelA: 'Sigma (σ)',
    labelB: 'Rho (ρ)',
    defaultA: 10,
    defaultB: 28,
    // [min, max, step]
    rangeA: [0, 50, 0.1],
    rangeB: [0, 100, 0.1],
    scale: 0.8,
    ode: (x, y, z, a, b) => [
      a * (y - x),
      x * (b - z) - y,
      x * y - (8 / 3) * z
    ]
  },
  chen: {
    name: 'Chen System',
    labelA: 'Alpha (α)',
    labelB: 'Beta (β)',
    defaultA: 35,
    defaultB: 3,
    rangeA: [0, 60, 0.1],
    rangeB: [0, 15, 0.1],
    scale: 0.6,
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
    name: 'Thomas Cyclically Symmetric',
    labelA: 'Dissipation (b)',
    labelB: 'N/A',
    defaultA: 0.208,
    defaultB: 0,
    rangeA: [-3, 3, 0.001], // acts as gravity
    rangeB: [0, 0, 0], // Unused
    scale: 4.0,
    ode: (x, y, z, a, b) => [
      Math.sin(y) - a * x,
      Math.sin(z) - a * y,
      Math.sin(x) - a * z
    ]
  },
  halvorsen: {
    name: 'Halvorsen Attractor',
    labelA: 'Alpha (a)',
    labelB: 'N/A',
    defaultA: 1.4,
    defaultB: 0,
    rangeA: [0, 5, 0.01],
    rangeB: [0, 0, 0],
    scale: 1.5,
    ode: (x, y, z, a, b) => [
      -a * x - 4 * y - 4 * z - y * y,
      -a * y - 4 * z - 4 * x - z * z,
      -a * z - 4 * x - 4 * y - x * x
    ]
  },
  scroll: {
    name: 'Double Scroll (Chua)',
    labelA: 'Alpha (α)',
    labelB: 'Beta (β)',
    defaultA: 9,
    defaultB: 14.28,
    rangeA: [0, 20, 0.1],
    rangeB: [0, 40, 0.1],
    scale: 2.5,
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
    name: 'Rössler Attractor',
    labelA: 'a',
    labelB: 'b',
    defaultA: 0.1,
    defaultB: 0.1,
    rangeA: [0, 1, 0.005],
    rangeB: [0, 1, 0.005],
    scale: 1.5,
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
    name: 'Aizawa Attractor',
    labelA: 'Epsilon (ε)',
    labelB: 'Beta (β)',
    defaultA: 0.95,
    defaultB: 0.7,
    rangeA: [0, 2, 0.01],
    rangeB: [0, 2, 0.01],
    scale: 4.5,
    ode: (x, y, z, a, b) => {
      const gamma = 0.6;
      const alpha = 0.25;
      const dx = (z - b) * x - 3.5 * y;
      const dy = 3.5 * x + (z - b) * y;
      const dz = gamma + a * z - (z * z * z) / 3 - (x * x + y * y) * (1 + alpha * z) + 0.1 * z * x * x * x;
      return [dx, dy, dz];
    }
  },
  rabinovich: {
    name: 'Rabinovich-Fabrikant',
    labelA: 'Gamma (γ)',
    labelB: 'Alpha (α)',
    defaultA: 0.11,
    defaultB: 0.8,
    rangeA: [0, 1, 0.001],
    rangeB: [0, 2, 0.01],
    scale: 12.0,
    ode: (x, y, z, a, b) => [
      y * (z - 1 + x * x) + a * x,
      x * (3 * z + 1 - x * x) + a * y,
      -2 * z * (b + x * y)
    ]
  },
  liepnik: {
    name: 'Liepnik-Newton',
    labelA: 'Alpha',
    labelB: 'Beta',
    defaultA: 0.9,
    defaultB: 0.25,
    rangeA: [0, 2, 0.01],
    rangeB: [-1, 1, 0.01],
    scale: 8.0,
    ode: (x, y, z, a, b) => [
      -a * x + y + 10 * y * z,
      -x - 0.4 * y + 5 * x * z,
      b * z - 5 * x * y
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
const TAIL = 120;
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

  // Dragging State
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const isDragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0 });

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

  // Handle Dragging Logic
  const handleDragStart = (e) => {
    if (e.target.tagName === 'SELECT' || e.target.tagName === 'BUTTON') return; // Prevent drag when interacting with controls
    isDragging.current = true;
    dragStart.current = { x: e.clientX - position.x, y: e.clientY - position.y };
  };

  useEffect(() => {
    const handleDragMove = (e) => {
      if (!isDragging.current) return;
      setPosition({
        x: e.clientX - dragStart.current.x,
        y: e.clientY - dragStart.current.y
      });
    };
    const handleDragEnd = () => {
      isDragging.current = false;
    };

    window.addEventListener('mousemove', handleDragMove);
    window.addEventListener('mouseup', handleDragEnd);
    return () => {
      window.removeEventListener('mousemove', handleDragMove);
      window.removeEventListener('mouseup', handleDragEnd);
    };
  }, []); // Run once to attach window listeners

  // Handle Attractor Switch
  const handleAttractorChange = (key) => {
    const config = ATTRACTORS[key];
    setSelectedKey(key);
    setA(config.defaultA);
    setB(config.defaultB);
    resetSim(true);
  };

  // Main Scene Setup
  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;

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
      for (let k = 0; k < TAIL; k++) {
        positions[3 * k + 0] = head.x;
        positions[3 * k + 1] = head.y;
        positions[3 * k + 2] = head.z;
      }
      const geom = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(positions, 3);
      attr.setUsage(THREE.DynamicDrawUsage);
      geom.setAttribute('position', attr);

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
      
      const isSensitive = key === 'rabinovich';
      const steps = stable ? (isSensitive ? 15 : 5) : 1; 
      const dt = isSensitive ? 0.002 : dtBase; 
      const CAP = stable ? 2000 : 10000;
      const CLIP = stable ? 5000 : 10000;

      for (let i = 0; i < headsRef.current.length; i++) {
        const v = headsRef.current[i];
        let x = v.x, y = v.y, z = v.z;

        for (let s = 0; s < steps; s++) {
          [x, y, z] = rk4Step(x, y, z, dt, a, b, odeFn);
          if (stable) [x, y, z] = clampCap(x, y, z, CLIP, CAP);
        }
        v.set(x, y, z);

        const buf = trailsRef.current[i];
        buf.copyWithin(3, 0, (buf.length - 3));
        buf[0] = x * visualScale; 
        buf[1] = y * visualScale; 
        buf[2] = z * visualScale;
        posAttrsRef.current[i].needsUpdate = true;
      }

      group.rotation.y += 0.001;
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
      headsRef.current = [];
      trailsRef.current = [];
      posAttrsRef.current = [];
      linesRef.current = [];
    };
  }, []);

  // Spawning & Reset Logic
  const spawnLines = useCallback((count) => {
    const group = groupRef.current;
    if (!group) return;
    const current = linesRef.current.length;
    const canAdd = Math.max(0, MAX_LINES - current);
    const n = Math.min(count, canAdd);
    
    for (let i = 0; i < n; i++) {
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

  useEffect(() => {
    if (!autoSpawn) return;
    const id = setInterval(() => {
      const burst = Math.floor(Math.random() * (SPAWN_MAX - SPAWN_MIN + 1)) + SPAWN_MIN;
      spawnLines(burst);
    }, SPAWN_MS);
    return () => clearInterval(id);
  }, [autoSpawn, spawnLines]);

  const resetSim = useCallback((fullReset = false) => {
    const scale = fullReset ? 0.1 : 2.0; 
    for (let i = 0; i < headsRef.current.length; i++) {
      const x = (Math.random() - 0.5) * scale;
      const y = (Math.random() - 0.5) * scale;
      const z = (Math.random() - 0.5) * scale;
      const v = headsRef.current[i];
      v.set(x, y, z);
      const buf = trailsRef.current[i];
      for (let k = 0; k < buf.length; k += 3) {
        buf[k] = x; buf[k+1] = y; buf[k+2] = z;
      }
      posAttrsRef.current[i].needsUpdate = true;
    }
  }, []);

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
    const dir = cam.position.clone().sub(ctr.target).normalize();
    cam.position.copy(ctr.target.clone().add(dir.multiplyScalar(60)));
    cam.updateProjectionMatrix();
    ctr.update();
  }, []);

  // UI Variables
  const borderColor = isDark ? BORDER_COLOR_DARK : BORDER_COLOR_LIGHT;
  const accentHex = isDark ? '#BF00E6' : '#E6C000';
  const glowSoft = isDark ? 'rgba(191,0,230,0.45)' : 'rgba(230,192,0,0.45)';

  const currentConfig = ATTRACTORS[selectedKey];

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

          {/* ===== UI CONTROLS ===== */}
          <div 
             className="absolute left-1/2 z-10 w-[min(92vw,500px)] pointer-events-none"
             style={{ 
               transform: `translate(calc(-50% + ${position.x}px), ${position.y}px)`,
               bottom: '24px' // Initial offset
             }}
          >
            
            {/* Main Floating Panel */}
            <div className="pointer-events-auto bg-white/80 dark:bg-black/80 backdrop-blur-xl border border-white/20 dark:border-white/10 rounded-3xl shadow-2xl overflow-hidden transition-colors duration-300">
              
              {/* Header: Selection & Mode - DRAGGABLE AREA */}
              <div 
                  onMouseDown={handleDragStart}
                  className="px-5 py-4 border-b border-black/5 dark:border-white/10 flex items-center justify-between cursor-move select-none hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                  title="Click and drag to move dashboard"
              >
                 <div className="relative group pointer-events-auto" onMouseDown={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-2 cursor-pointer">
                      <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100 truncate max-w-[160px]">
                        {currentConfig.name}
                      </span>
                      <Icons.ChevronDown size={14} className="text-zinc-600 dark:text-zinc-300" />
                    </div>
                    {/* Native Select Overlay */}
                    <select 
                      value={selectedKey}
                      onChange={(e) => handleAttractorChange(e.target.value)}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    >
                      {Object.entries(ATTRACTORS).map(([key, config]) => (
                        <option 
                            key={key} 
                            value={key}
                            className="text-gray-900 bg-white dark:bg-zinc-900 dark:text-zinc-100"
                        >
                            {config.name}
                        </option>
                      ))}
                    </select>
                 </div>

                 <div className="flex items-center gap-2 pointer-events-auto" onMouseDown={(e) => e.stopPropagation()}>
                    <button 
                      onClick={() => setStable(!stable)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${stable ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-rose-500/10 text-rose-700 dark:text-rose-400'}`}
                      title="Toggle numerical stability clamping"
                    >
                       <Icons.Activity size={12} />
                       {stable ? 'Stable' : 'Raw'}
                    </button>
                    <button 
                      onClick={() => resetSim(true)}
                      className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-zinc-600 dark:text-zinc-300 transition-colors"
                      title="Reset Simulation"
                    >
                      <Icons.RefreshCw size={14} />
                    </button>
                 </div>
              </div>

              {/* Body: Parameters */}
              <div className="px-6 py-5 space-y-4">
                 {/* Param A */}
                 <div className="space-y-1.5">
                   <div className="flex justify-between text-xs font-bold text-zinc-700 dark:text-zinc-300">
                      <span>{currentConfig.labelA}</span>
                      <span className="tabular-nums font-mono opacity-90 text-zinc-900 dark:text-white">{a.toFixed(3)}</span>
                   </div>
                   <input
                      type="range"
                      min={currentConfig.rangeA[0]} 
                      max={currentConfig.rangeA[1]} 
                      step={currentConfig.rangeA[2]}
                      value={a}
                      onChange={(e) => setA(parseFloat(e.target.value))}
                      className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-indigo-500 hover:accent-indigo-600 transition-all"
                   />
                 </div>

                 {/* Param B */}
                 {currentConfig.labelB !== 'N/A' && (
                   <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold text-zinc-700 dark:text-zinc-300">
                        <span>{currentConfig.labelB}</span>
                        <span className="tabular-nums font-mono opacity-90 text-zinc-900 dark:text-white">{b.toFixed(3)}</span>
                    </div>
                    <input
                        type="range"
                        min={currentConfig.rangeB[0]} 
                        max={currentConfig.rangeB[1]} 
                        step={currentConfig.rangeB[2]}
                        value={b}
                        onChange={(e) => setB(parseFloat(e.target.value))}
                        className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-purple-500 hover:accent-purple-600 transition-all"
                    />
                   </div>
                 )}
              </div>

              {/* Footer: Controls */}
              <div className="px-5 py-3 bg-zinc-50/80 dark:bg-zinc-900/40 border-t border-black/5 dark:border-white/10 flex items-center justify-between">
                 
                 {/* Left: Playback */}
                 <div className="flex items-center gap-2">
                    <button 
                      onClick={() => setAutoSpawn(!autoSpawn)}
                      className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${autoSpawn ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/30' : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-500 dark:text-zinc-400'}`}
                      title={autoSpawn ? "Pause Auto-Spawn" : "Start Auto-Spawn"}
                    >
                       {autoSpawn ? <Icons.Pause size={14} fill="currentColor" /> : <Icons.Play size={14} fill="currentColor" className="ml-0.5"/>}
                    </button>
                    
                    <button
                      onClick={() => spawnLines(SPAWN_COUNTS[spawnLevel])}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-zinc-800 border border-black/5 dark:border-white/10 shadow-sm hover:shadow text-xs font-semibold text-zinc-700 dark:text-zinc-200 transition-all active:scale-95"
                    >
                       <Icons.Zap size={12} className="text-amber-500" />
                       Burst
                    </button>
                 </div>

                 {/* Right: Camera */}
                 <div className="flex items-center bg-zinc-200/50 dark:bg-zinc-700/50 rounded-full p-1">
                    <button onClick={() => applyZoom(0.9)} className="p-1.5 rounded-full hover:bg-white dark:hover:bg-zinc-600 text-zinc-600 dark:text-zinc-300 transition-all"><Icons.ZoomIn size={14} /></button>
                    <button onClick={() => applyZoom(1.1)} className="p-1.5 rounded-full hover:bg-white dark:hover:bg-zinc-600 text-zinc-600 dark:text-zinc-300 transition-all"><Icons.ZoomOut size={14} /></button>
                    <div className="w-px h-3 bg-zinc-300 dark:bg-zinc-600 mx-1"></div>
                    <button onClick={fitView} className="p-1.5 rounded-full hover:bg-white dark:hover:bg-zinc-600 text-zinc-600 dark:text-zinc-300 transition-all"><Icons.Maximize size={14} /></button>
                 </div>

              </div>
            </div>

          </div>
        </div>
      </div>
    </section>
  );
}