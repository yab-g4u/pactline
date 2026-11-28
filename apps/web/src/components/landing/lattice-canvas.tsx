"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

interface LatticeCanvasProps {
  id?: string;
  aurora?: boolean;
  points?: number;
  mode?: "hero" | "close";
  onFallback?: () => void;
}

const CUBE_TARGETS_A: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
  [-2.3, 1.5, 0, 0.12, 0.25, 0.1],
  [0, 2.1, -0.4, -0.2, 0.1, -0.12],
  [2.3, 1.7, 0.2, 0.18, -0.2, 0.15],
  [-3.1, -0.2, 0.3, -0.1, 0.3, -0.1],
  [-0.9, 0.15, 0, 0.2, 0.1, 0.2],
  [1.3, -0.15, -0.3, -0.15, -0.25, 0.05],
  [3.3, -0.3, 0.1, 0.12, 0.2, -0.15],
  [-2.1, -2, 0.2, 0.1, -0.2, 0.12],
  [0.3, -2.2, 0.3, -0.18, 0.15, -0.08],
  [2.5, -2.3, -0.2, 0.2, 0.1, 0.18],
];

const CUBE_TARGETS_B: ReadonlyArray<readonly [number, number, number, number, number, number]> =
  CUBE_TARGETS_A.map((_, i) => {
    const u = i - 4.5;
    return [u * 0.98, -u * 0.92, u * 0.04, 0.35, 0.28, 0.62];
  });

export function LatticeCanvas({
  id,
  aurora = false,
  points = 750,
  mode = "hero",
  onFallback,
}: LatticeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      onFallback?.();
      return;
    }

    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.autoClear = false;
    renderer.setClearColor(0x000000, 0);

    const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    cam.position.z = 14;
    const scene = new THREE.Scene();

    const bgScene = new THREE.Scene();
    const bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    let bgMat: THREE.ShaderMaterial | null = null;
    const disposables: Array<{ dispose: () => void }> = [];

    if (aurora) {
      bgMat = new THREE.ShaderMaterial({
        uniforms: {
          t: { value: 0 },
          res: { value: new THREE.Vector2(1, 1) },
          hz: { value: 0.4 },
        },
        depthTest: false,
        depthWrite: false,
        vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}",
        fragmentShader: [
          "precision highp float;varying vec2 vUv;uniform float t;uniform vec2 res;uniform float hz;",
          "float h(float x){return fract(sin(x*127.1)*43758.5453);}",
          "float n(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(i),h(i+1.),f);}",
          "void main(){",
          " vec2 uv=vUv;float x=uv.x*res.x/res.y;",
          " float s=0.;",
          " for(int k=0;k<4;k++){float fk=float(k);float fx=x*(5.+fk*6.)+n(x*2.+t*.12+fk*3.)*4.;float st=n(fx+t*.25*(1.+fk*.35));s+=pow(st,3.2)*(1.-fk*.18);}",
          " s/=1.9;",
          " float d=max(0.,uv.y-hz);",
          " float rise=exp(-d*3.4);",
          " float below=1.-smoothstep(0.,hz,hz-uv.y)*.55;",
          " vec3 ink=vec3(.047,.055,.05);",
          " vec3 deep=vec3(.03,.07,.22);",
          " vec3 blue=vec3(.30,.40,1.);",
          " vec3 ice=vec3(.70,.82,1.);",
          " float beam=s*rise*1.5;",
          " vec3 col=mix(ink,deep,smoothstep(0.,.9,rise)*.9);",
          " col=mix(col,blue,clamp(beam,0.,1.));",
          " col+=ice*pow(rise,5.)*(.35+.9*s);",
          " col+=vec3(.55,.68,1.)*exp(-abs(uv.y-hz)*9.)*.35;",
          " col*=below;",
          " float vig=smoothstep(1.,.55,length((uv-vec2(.5,.5))*vec2(.8,1.1)));",
          " col=mix(ink,col,.55+.45*vig);",
          " gl_FragColor=vec4(col,1.);}",
        ].join("\n"),
      });
      const planeGeo = new THREE.PlaneGeometry(2, 2);
      disposables.push(planeGeo, bgMat);
      bgScene.add(new THREE.Mesh(planeGeo, bgMat));
    }

    const gc = document.createElement("canvas");
    gc.width = 64;
    gc.height = 64;
    const g = gc.getContext("2d");
    if (g) {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(0.18, "rgba(255,255,255,.95)");
      gr.addColorStop(0.4, "rgba(160,176,255,.35)");
      gr.addColorStop(1, "rgba(100,120,255,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    }
    const glow = new THREE.CanvasTexture(gc);

    const dc = document.createElement("canvas");
    dc.width = 32;
    dc.height = 32;
    const dg = dc.getContext("2d");
    if (dg) {
      dg.fillStyle = "#fff";
      dg.beginPath();
      dg.arc(16, 16, 14, 0, Math.PI * 2);
      dg.fill();
    }
    const dot = new THREE.CanvasTexture(dc);
    disposables.push(glow, dot);

    const group = new THREE.Group();
    scene.add(group);
    const S = 1.55;
    const boxGeo = new THREE.BoxGeometry(S, S, S);
    const edgesGeo = new THREE.EdgesGeometry(boxGeo);
    disposables.push(boxGeo, edgesGeo);

    const corners: number[] = [];
    for (let cx = -1; cx <= 1; cx += 2) {
      for (let cy = -1; cy <= 1; cy += 2) {
        for (let cz = -1; cz <= 1; cz += 2) {
          corners.push((cx * S) / 2, (cy * S) / 2, (cz * S) / 2);
        }
      }
    }

    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };

    const cubes: Array<{
      g: THREE.Group;
      a: readonly [number, number, number, number, number, number];
      b: readonly [number, number, number, number, number, number];
      nm: THREE.PointsMaterial;
      ph: number;
    }> = [];

    CUBE_TARGETS_A.forEach((a, i) => {
      const cg = new THREE.Group();
      const pos = new Float32Array(points * 3);
      for (let k = 0; k < points; k++) {
        pos[k * 3] = (rnd() - 0.5) * S;
        pos[k * 3 + 1] = (rnd() - 0.5) * S;
        pos[k * 3 + 2] = (rnd() - 0.5) * S;
      }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const pMat = new THREE.PointsMaterial({
        size: 0.05,
        map: dot,
        color: 0xd5dbff,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        alphaTest: 0.05,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      });
      cg.add(new THREE.Points(pg, pMat));

      const lineMat = new THREE.LineBasicMaterial({
        color: 0xaab4ff,
        transparent: true,
        opacity: 0.28,
      });
      cg.add(new THREE.LineSegments(edgesGeo, lineMat));

      const ng = new THREE.BufferGeometry();
      ng.setAttribute("position", new THREE.BufferAttribute(new Float32Array(corners), 3));
      const nm = new THREE.PointsMaterial({
        size: 0.34,
        map: glow,
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      });
      cg.add(new THREE.Points(ng, nm));

      disposables.push(pg, pMat, lineMat, ng, nm);
      group.add(cg);
      cubes.push({ g: cg, a, b: CUBE_TARGETS_B[i]!, nm, ph: i * 0.9 });
    });

    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    let W = 1;
    let H = 1;
    let aspect = 1;
    let t = 0;
    let visible = true;
    let raf = 0;
    let lastMs = 0;
    let boost = 0;

    function layout() {
      const small = W < 760;
      const isClose = mode === "close";
      const frac = isClose ? (small ? 0.7 : 0.42) : small ? 0.8 : 0.4;
      const cx = small ? 0.5 : 0.74;
      const cy = isClose ? 0.5 : small ? 0.1 : 0.22;
      const halfW = 4.41 * aspect;
      group.position.set((cx - 0.5) * 2 * halfW, (0.5 - cy) * 8.83, 0);
      group.scale.setScalar(Math.min(1.2, (1.05 * frac * W) / Math.max(H, 1)));
    }

    function computeHz(): number {
      if (mode !== "hero") return 0.4;
      const w = document.getElementById("win");
      if (!w || !host) return 0.4;
      const sr = host.getBoundingClientRect();
      const wr = w.getBoundingClientRect();
      return Math.max(0.12, Math.min(0.8, 1 - (wr.top - sr.top + 60) / Math.max(sr.height, 1)));
    }

    function resize() {
      if (!host) return;
      const r = host.getBoundingClientRect();
      W = Math.max(2, Math.round(r.width));
      H = Math.max(2, Math.round(r.height));
      renderer.setSize(W, H, false);
      aspect = W / H;
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
      if (bgMat) {
        bgMat.uniforms.res.value.set(W, H);
        bgMat.uniforms.hz.value = computeHz();
      }
      layout();
    }

    resize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(resize);
      ro.observe(host);
    } else {
      window.addEventListener("resize", resize);
    }

    const onPointerMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      mouse.tx = ((e.clientX - r.left) / Math.max(r.width, 1) - 0.5) * 2;
      mouse.ty = ((e.clientY - r.top) / Math.max(r.height, 1) - 0.5) * 2;
    };
    const onPointerDown = () => {
      boost = 1;
    };

    host.addEventListener("pointermove", onPointerMove);
    host.addEventListener("pointerdown", onPointerDown);

    const ss = (a: number, b: number, x: number) => {
      const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return u * u * (3 - 2 * u);
    };

    function renderFrame(ms: number) {
      if (!reduce) {
        raf = requestAnimationFrame(renderFrame);
      }
      if (!visible || document.hidden) return;
      const dt = Math.min(0.05, (ms - (lastMs || ms)) / 1000);
      lastMs = ms;
      t += dt;
      mouse.x += (mouse.tx - mouse.x) * 0.05;
      mouse.y += (mouse.ty - mouse.y) * 0.05;
      boost *= 0.96;

      const u = 0.5 + 0.5 * Math.sin(t * 0.32 - 0.6);
      const morph = ss(0.22, 0.78, u);

      cubes.forEach((c) => {
        const { a, b } = c;
        c.g.position.set(
          a[0] + (b[0] - a[0]) * morph,
          a[1] + (b[1] - a[1]) * morph,
          a[2] + (b[2] - a[2]) * morph,
        );
        c.g.rotation.set(
          a[3] + (b[3] - a[3]) * morph + Math.sin(t * 0.6 + c.ph) * 0.05,
          a[4] + (b[4] - a[4]) * morph + Math.cos(t * 0.5 + c.ph) * 0.05,
          a[5] + (b[5] - a[5]) * morph,
        );
        const s = 1 + Math.sin(t * 0.9 + c.ph) * 0.015 + boost * 0.05;
        c.g.scale.setScalar(s);
        c.nm.opacity = 0.75 + 0.25 * Math.sin(t * 2 + c.ph * 2);
      });

      group.rotation.z = -0.28 + mouse.x * 0.06;
      group.rotation.y = Math.sin(t * 0.12) * 0.25 + mouse.x * 0.35;
      group.rotation.x = -0.12 + mouse.y * 0.22;

      if (bgMat) bgMat.uniforms.t.value = t;
      renderer.clear();
      if (bgMat) renderer.render(bgScene, bgCam);
      renderer.clearDepth();
      renderer.render(scene, cam);
    }

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver((es) => {
        if (es[0]) visible = es[0].isIntersecting;
      });
      io.observe(host);
    }

    if (reduce) {
      t = 3;
      renderFrame(0);
    } else {
      raf = requestAnimationFrame(renderFrame);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      io?.disconnect();
      window.removeEventListener("resize", resize);
      host.removeEventListener("pointermove", onPointerMove);
      host.removeEventListener("pointerdown", onPointerDown);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [aurora, mode, onFallback, points]);

  return <canvas ref={canvasRef} id={id} aria-hidden="true" />;
}
