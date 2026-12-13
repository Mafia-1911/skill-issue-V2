import { useEffect, useRef } from "react";

type Three = typeof import("three");

/**
 * The landing page's 3D "skill constellation": a shell of points linked to their
 * neighbours, a wireframe core and pulses that travel the links. It follows the
 * pointer, tilts and recedes as you scroll, and sits still with reduced motion.
 * three.js is imported lazily so it never blocks the first paint.
 */
export default function HeroScene({ className }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let stop = () => {};
    let cancelled = false;
    import("three")
      .then((THREE) => {
        if (!cancelled) stop = mountScene(THREE, el);
      })
      .catch(() => {}); // no WebGL: the dotted backdrop is enough
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  return <div ref={host} aria-hidden className={className} />;
}

function dotTexture(THREE: Three) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.85)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function mountScene(THREE: Three, el: HTMLDivElement): () => void {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = el.clientWidth < 640;

  let renderer: InstanceType<Three["WebGLRenderer"]>;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  } catch {
    return () => {};
  }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 0, 10);
  const group = new THREE.Group();
  scene.add(group);

  const lavender = new THREE.Color("#c4aaee");
  const lime = new THREE.Color("#cdf05a");

  // Points on a sphere shell (golden-angle spiral with a little jitter).
  const N = small ? 240 : 440;
  const R = 3.1;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const k = R * (0.9 + Math.random() * 0.2);
    pos.set([Math.cos(i * golden) * r * k, y * k, Math.sin(i * golden) * r * k], i * 3);
    const c = Math.random() < 0.12 ? lime : lavender.clone().multiplyScalar(0.7 + Math.random() * 0.4);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const pointsGeo = new THREE.BufferGeometry();
  pointsGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  pointsGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const sprite = dotTexture(THREE);
  const pointsMat = new THREE.PointsMaterial({
    size: small ? 0.1 : 0.08,
    map: sprite,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  group.add(new THREE.Points(pointsGeo, pointsMat));

  // Link each point to its two nearest neighbours.
  const at = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const adjacency: number[][] = Array.from({ length: N }, () => []);
  const edges: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const a = at(i);
    const nearest = Array.from({ length: N }, (_, j) => j)
      .filter((j) => j !== i)
      .map((j) => [j, a.distanceToSquared(at(j))] as const)
      .sort((p, q) => p[1] - q[1])
      .slice(0, 2);
    for (const [j] of nearest) {
      if (adjacency[i].includes(j)) continue;
      adjacency[i].push(j);
      adjacency[j].push(i);
      edges.push([i, j]);
    }
  }
  const linePos = new Float32Array(edges.length * 6);
  edges.forEach(([i, j], e) => {
    linePos.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]], e * 6);
  });
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: lavender, transparent: true, opacity: 0.18, depthWrite: false });
  group.add(new THREE.LineSegments(lineGeo, lineMat));

  // Wireframe core and an orbit ring.
  const coreGeo = new THREE.IcosahedronGeometry(1.2, 1);
  const coreMat = new THREE.MeshBasicMaterial({ color: lime, wireframe: true, transparent: true, opacity: 0.2 });
  const core = new THREE.Mesh(coreGeo, coreMat);
  group.add(core);
  const ringGeo = new THREE.TorusGeometry(4.3, 0.006, 6, 220);
  const ringMat = new THREE.MeshBasicMaterial({ color: lavender, transparent: true, opacity: 0.3 });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.set(1.15, 0.2, 0);
  group.add(ring);

  // Pulses walking the network.
  const pulseGeo = new THREE.SphereGeometry(0.045, 10, 10);
  const pulseMat = new THREE.MeshBasicMaterial({ color: lime });
  const pulses = Array.from({ length: small ? 6 : 12 }, () => {
    const from = Math.floor(Math.random() * N);
    const mesh = new THREE.Mesh(pulseGeo, pulseMat);
    group.add(mesh);
    return { mesh, from, to: adjacency[from][0] ?? from, t: Math.random(), speed: 0.008 + Math.random() * 0.012 };
  });

  // Input: pointer parallax and scroll.
  let px = 0;
  let py = 0;
  let scroll = window.scrollY;
  const onPointer = (e: PointerEvent) => {
    px = e.clientX / window.innerWidth - 0.5;
    py = e.clientY / window.innerHeight - 0.5;
  };
  const onScroll = () => {
    scroll = window.scrollY;
  };
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });

  const resize = () => {
    const w = el.clientWidth || 1;
    const h = el.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (reduce) renderer.render(scene, camera);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();

  const tmp = new THREE.Vector3();
  const frame = () => {
    const s = Math.min(1.2, scroll / window.innerHeight);
    group.rotation.y += 0.0015;
    group.rotation.x += (py * 0.35 + s * 0.5 - group.rotation.x) * 0.04;
    group.rotation.z += (px * -0.15 - group.rotation.z) * 0.04;
    camera.position.z = 10 + s * 3.5;
    group.position.y = s * 1.4;
    core.rotation.x += 0.003;
    core.rotation.y -= 0.004;
    ring.rotation.z += 0.001;
    for (const p of pulses) {
      p.t += p.speed;
      if (p.t >= 1) {
        const next = adjacency[p.to];
        p.from = p.to;
        p.to = next[Math.floor(Math.random() * next.length)] ?? p.from;
        p.t = 0;
      }
      p.mesh.position.copy(at(p.from)).lerp(tmp.copy(at(p.to)), p.t);
    }
    renderer.render(scene, camera);
  };

  let raf = 0;
  let visible = true;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    frame();
  };
  const sync = () => {
    cancelAnimationFrame(raf);
    if (!reduce && visible && !document.hidden) raf = requestAnimationFrame(loop);
  };
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  io.observe(el);
  document.addEventListener("visibilitychange", sync);
  if (reduce) frame();
  sync();

  return () => {
    cancelAnimationFrame(raf);
    io.disconnect();
    ro.disconnect();
    window.removeEventListener("pointermove", onPointer);
    window.removeEventListener("scroll", onScroll);
    document.removeEventListener("visibilitychange", sync);
    for (const d of [pointsGeo, lineGeo, coreGeo, ringGeo, pulseGeo, pointsMat, lineMat, coreMat, ringMat, pulseMat, sprite]) d.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
