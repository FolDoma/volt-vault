import React, { useEffect, useRef } from 'react';
import { Camera, Mesh, Plane, Program, Renderer, Texture, Transform } from 'ogl';
import { hapticTick } from '../utils/haptics';

export interface CircularGalleryItem {
  id: string;
  imageUrl: string;
  locked: boolean;
  accentColor: string;
}

interface CircularGalleryProps {
  items: CircularGalleryItem[];
  initialActiveId?: string;
  isLight?: boolean;
  themeAccent?: string;
  bend?: number;
  scrollSpeed?: number;
  scrollEase?: number;
  onActiveChange?: (id: string) => void;
  onTapActive?: (id: string) => void;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return [0.584, 0.839, 0.0];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

const VERT = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uTime;
uniform float uSpeed;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec3 p = position;
  // Subtle velocity-reactive bend on fast flicks, completely flat & razor-sharp at rest
  float wave = sin(p.x * 2.4 + uTime * 1.6) * clamp(abs(uSpeed) * 0.08, 0.0, 0.09);
  p.z += wave;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tMap;
uniform vec2 uPlaneSizes;
uniform vec2 uImageSizes;
uniform float uLocked;
uniform float uLight;
uniform vec3 uThemeAccent;
uniform float uFocus;
uniform float uEdgeFade;
uniform float uLoaded;
varying vec2 vUv;

void main() {
  if (uLoaded < 0.5) discard;

  // Aspect-ratio-preserving "contain" UV mapping so cans never stretch or clip
  float planeAspect = uPlaneSizes.x / max(uPlaneSizes.y, 0.001);
  float imgAspect = uImageSizes.x / max(uImageSizes.y, 0.001);
  vec2 uv = vUv;
  if (imgAspect > planeAspect) {
    float scale = imgAspect / planeAspect;
    uv.y = (uv.y - 0.5) * scale + 0.5;
  } else {
    float scale = planeAspect / imgAspect;
    uv.x = (uv.x - 0.5) * scale + 0.5;
  }

  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;

  vec4 tex = texture2D(tMap, uv);
  if (tex.a < 0.01) discard;

  // Crisp 1–2px inner rim highlight sampled from alpha edges
  vec2 px = vec2(2.3) / max(uImageSizes, vec2(64.0));
  float aL = texture2D(tMap, clamp(uv - vec2(px.x, 0.0), 0.0, 1.0)).a;
  float aR = texture2D(tMap, clamp(uv + vec2(px.x, 0.0), 0.0, 1.0)).a;
  float aU = texture2D(tMap, clamp(uv + vec2(0.0, px.y), 0.0, 1.0)).a;
  float aD = texture2D(tMap, clamp(uv - vec2(0.0, px.y), 0.0, 1.0)).a;
  float innerEdge = clamp(1.0 - min(min(aL, aR), min(aU, aD)), 0.0, 1.0);

  vec3 color = tex.rgb;
  if (uLocked > 0.5) {
    float luma = dot(color, vec3(0.299, 0.587, 0.114));

    if (uLight > 0.5) {
      // Light mode: neutral frosted silver-slate silhouette with subtle embossed details
      vec3 slate = vec3(0.83, 0.84, 0.86);
      vec3 embossed = slate - vec3(0.16) * (0.65 - luma);
      vec3 rimCol = mix(vec3(0.55, 0.58, 0.63), uThemeAccent, 0.28);
      color = clamp(mix(embossed, rimCol, innerEdge * (0.45 + 0.35 * uFocus)), 0.38, 0.94);
    } else {
      // Dark mode: clean neutral dark charcoal (no blue tint) + subtle theme-accented rim highlight
      vec3 charcoal = vec3(0.088, 0.088, 0.092);
      vec3 embossed = charcoal + vec3(0.19) * (luma - 0.30) * 0.52;
      vec3 rimCol = mix(vec3(0.24), uThemeAccent, 0.78);
      color = clamp(embossed + rimCol * innerEdge * (0.38 + 0.44 * uFocus), 0.04, 1.0);
    }
  } else {
    // Unlocked cans stay 100% vibrant + subtle theme-tinted rim on active centered can
    color = clamp(color + uThemeAccent * innerEdge * 0.24 * uFocus, 0.0, 1.0);
  }

  // Smooth alpha falloff: 1.0 at center, ~0.68 on immediate neighbors, 0 at screen edges
  // Premultiplied alpha output ensures zero rectangular seams/fringes on Android WebView compositors
  float alpha = tex.a * mix(0.68, 1.0, uFocus) * uEdgeFade;
  gl_FragColor = vec4(color * alpha, alpha);
}
`;

interface MediaEntry {
  item: CircularGalleryItem;
  index: number;
  mesh: Mesh;
  program: Program;
  texture: Texture;
  xBase: number;
  extra: number;
}

/**
 * Frameless Die-Cut OGL CircularGallery (adapted from React Bits):
 * - Transparent WebGL canvas (`alpha: true`) with zero rectangular card boxes
 * - `uLocked` uniform renders locked drinks as sleek dark matte silhouettes
 * - Circular wheel arc (`bend` ≈ 2.8), 1:1 touch tracking, momentum + snap, tap-to-inspect
 * - Handles 1–3 item filters cleanly (bounded rubber-band) and 4+ items with seamless wrap
 * - Cleanly disposes all textures & WebGL context on unmount or filter change
 */
export const CircularGallery: React.FC<CircularGalleryProps> = ({
  items,
  initialActiveId,
  isLight = false,
  themeAccent = '#95D600',
  bend = 1.4,
  scrollSpeed = 1.6,
  scrollEase = 0.12,
  onActiveChange,
  onTapActive
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const onActiveChangeRef = useRef(onActiveChange);
  const onTapActiveRef = useRef(onTapActive);
  onActiveChangeRef.current = onActiveChange;
  onTapActiveRef.current = onTapActive;

  // Stable fingerprint so the WebGL scene rebuilds only when the visible item list or lock state changes
  const itemsSignature = items.map((i) => `${i.id}:${i.locked ? 1 : 0}`).join('|');

  useEffect(() => {
    const container = containerRef.current;
    if (!container || items.length === 0) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: Renderer;
    try {
      renderer = new Renderer({
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        powerPreference: 'high-performance',
        dpr: Math.min(window.devicePixelRatio || 1, 1.5)
      });
    } catch {
      return;
    }

    const gl = renderer.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.canvas.style.width = '100%';
    gl.canvas.style.height = '100%';
    gl.canvas.style.display = 'block';
    container.appendChild(gl.canvas);

    const camera = new Camera(gl, { fov: 42 });
    camera.position.z = 16;

    const scene = new Transform();
    const geometry = new Plane(gl, {
      heightSegments: 16,
      widthSegments: 16
    });

    const viewport = { width: 10, height: 10 };
    let screenWidth = container.clientWidth || 390;
    let screenHeight = container.clientHeight || 260;

    const updateViewport = () => {
      screenWidth = container.clientWidth || 390;
      screenHeight = container.clientHeight || 260;
      renderer.setSize(screenWidth, screenHeight);
      camera.perspective({ aspect: screenWidth / Math.max(screenHeight, 1) });
      const fovRad = (camera.fov * Math.PI) / 180;
      const height = 2 * Math.tan(fovRad / 2) * camera.position.z;
      viewport.height = height;
      viewport.width = height * camera.aspect;
    };
    updateViewport();

    // Sizing: tall slim can plane tuned so immediate neighbors peek gracefully along the wheel arc
    const getLayoutMetrics = () => {
      const planeH = viewport.height * 0.78;
      const planeW = planeH * 0.56;
      const gap = planeW * 0.22;
      const stride = planeW + gap;
      return { planeW, planeH, stride };
    };

    let { planeW, planeH, stride } = getLayoutMetrics();
    const useInfiniteWrap = items.length >= 4;
    let totalWidth = stride * items.length;

    const mediaEntries: MediaEntry[] = items.map((item, idx) => {
      const texture = new Texture(gl, {
        generateMipmaps: true,
        minFilter: gl.LINEAR_MIPMAP_LINEAR,
        magFilter: gl.LINEAR
      });

      const program = new Program(gl, {
        vertex: VERT,
        fragment: FRAG,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          tMap: { value: texture },
          uPlaneSizes: { value: [planeW, planeH] },
          uImageSizes: { value: [1, 2] },
          uLocked: { value: item.locked ? 1 : 0 },
          uLight: { value: isLight ? 1 : 0 },
          uThemeAccent: { value: hexToRgbTuple(themeAccent) },
          uFocus: { value: idx === 0 ? 1 : 0 },
          uEdgeFade: { value: 1 },
          uLoaded: { value: 0 },
          uTime: { value: 0 },
          uSpeed: { value: 0 }
        }
      });
      program.setBlendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => {
        if (disposed) return;
        texture.image = img;
        program.uniforms.uImageSizes.value = [
          img.naturalWidth || 1,
          img.naturalHeight || 2
        ];
        program.uniforms.uLoaded.value = 1;
      };
      img.src = item.imageUrl;

      const mesh = new Mesh(gl, { geometry, program });
      mesh.scale.set(planeW, planeH, 1);
      mesh.setParent(scene);

      return {
        item,
        index: idx,
        mesh,
        program,
        texture,
        xBase: idx * stride,
        extra: 0
      };
    });

    // Initialize scroll to initialActiveId if present
    const startIndex = Math.max(
      0,
      initialActiveId ? items.findIndex((i) => i.id === initialActiveId) : 0
    );
    const scroll = {
      current: startIndex * stride,
      target: startIndex * stride,
      last: startIndex * stride,
      ease: scrollEase
    };

    let lastActiveIdx = startIndex;
    let disposed = false;

    const snapToNearest = () => {
      const rawIndex = Math.round(scroll.target / stride);
      const clampedIndex = useInfiniteWrap
        ? rawIndex
        : Math.max(0, Math.min(items.length - 1, rawIndex));
      scroll.target = clampedIndex * stride;
    };

    // Pointer / Touch 1:1 drag + tap-to-inspect
    const drag = {
      down: false,
      pointerId: -1,
      startX: 0,
      startY: 0,
      startScroll: 0,
      lastX: 0,
      lastT: 0,
      velocityPx: 0,
      movedPx: 0,
      downTime: 0,
      lockedHorizontal: false,
      cancelledVertical: false
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      drag.down = true;
      drag.pointerId = e.pointerId;
      drag.startX = e.clientX;
      drag.startY = e.clientY;
      drag.startScroll = scroll.current;
      scroll.target = scroll.current;
      drag.lastX = e.clientX;
      drag.lastT = performance.now();
      drag.velocityPx = 0;
      drag.movedPx = 0;
      drag.downTime = drag.lastT;
      drag.lockedHorizontal = false;
      drag.cancelledVertical = false;
      container.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!drag.down || e.pointerId !== drag.pointerId) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      drag.movedPx = Math.max(drag.movedPx, Math.hypot(dx, dy));

      if (!drag.lockedHorizontal && !drag.cancelledVertical && drag.movedPx > 7) {
        if (Math.abs(dy) > Math.abs(dx) * 1.2) {
          drag.cancelledVertical = true;
          drag.down = false;
          snapToNearest();
          return;
        }
        drag.lockedHorizontal = true;
      }
      if (!drag.lockedHorizontal) return;

      const now = performance.now();
      const dt = Math.max(now - drag.lastT, 8);
      drag.velocityPx = ((e.clientX - drag.lastX) / dt) * 1000;
      drag.lastX = e.clientX;
      drag.lastT = now;

      // Convert pixel delta to world-space units (1:1 tracking under finger)
      const pxToWorld = (viewport.width / Math.max(screenWidth, 1)) * scrollSpeed;
      let nextTarget = drag.startScroll - dx * pxToWorld;

      // Bounded rubber-band when filter has 1–3 items
      if (!useInfiniteWrap) {
        const maxScroll = Math.max(0, (items.length - 1) * stride);
        if (nextTarget < 0) nextTarget *= 0.25;
        else if (nextTarget > maxScroll) nextTarget = maxScroll + (nextTarget - maxScroll) * 0.25;
      }
      scroll.target = nextTarget;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!drag.down || e.pointerId !== drag.pointerId) return;
      drag.down = false;
      const now = performance.now();
      const elapsed = now - drag.downTime;

      // Short tap (< 8px movement) → inspect centered can or rotate side can into center
      if (drag.movedPx < 8 && elapsed < 360) {
        const rect = container.getBoundingClientRect();
        const tapOffsetX = e.clientX - (rect.left + rect.width / 2);
        const slotPx = (stride / Math.max(viewport.width, 0.01)) * rect.width;

        if (Math.abs(tapOffsetX) < slotPx * 0.56) {
          hapticTick();
          const activeItem = items[lastActiveIdx];
          if (activeItem) onTapActiveRef.current?.(activeItem.id);
        } else {
          const step = tapOffsetX > 0 ? 1 : -1;
          const nextIdx = Math.round(scroll.target / stride) + step;
          scroll.target = useInfiniteWrap
            ? nextIdx * stride
            : Math.max(0, Math.min(items.length - 1, nextIdx)) * stride;
          hapticTick();
        }
        return;
      }

      // Momentum projection on flick release
      const rested = now - drag.lastT > 55;
      if (!rested && Math.abs(drag.velocityPx) > 120) {
        const pxToWorld = (viewport.width / Math.max(screenWidth, 1)) * scrollSpeed;
        scroll.target -= drag.velocityPx * 0.16 * pxToWorld;
      }
      snapToNearest();
    };

    // Mouse wheel horizontal/vertical support for desktop preview
    let wheelSnapTimer: number | null = null;
    const onWheel = (e: WheelEvent) => {
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(delta) < 1) return;
      e.preventDefault();
      const pxToWorld = (viewport.width / Math.max(screenWidth, 1)) * 0.9;
      scroll.target += delta * pxToWorld;
      if (!useInfiniteWrap) {
        const maxScroll = Math.max(0, (items.length - 1) * stride);
        scroll.target = Math.max(0, Math.min(maxScroll, scroll.target));
      }
      if (wheelSnapTimer !== null) window.clearTimeout(wheelSnapTimer);
      wheelSnapTimer = window.setTimeout(snapToNearest, 140);
    };

    const onResize = () => {
      const prevStride = stride;
      const activeFloat = scroll.target / Math.max(prevStride, 0.001);
      updateViewport();
      const nextMetrics = getLayoutMetrics();
      planeW = nextMetrics.planeW;
      planeH = nextMetrics.planeH;
      stride = nextMetrics.stride;
      totalWidth = stride * items.length;

      mediaEntries.forEach((entry, i) => {
        entry.xBase = i * stride;
        entry.extra = 0;
        entry.mesh.scale.set(planeW, planeH, 1);
        entry.program.uniforms.uPlaneSizes.value = [planeW, planeH];
      });
      scroll.current = activeFloat * stride;
      scroll.target = Math.round(activeFloat) * stride;
      scroll.last = scroll.current;
    };

    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointercancel', onPointerUp);
    container.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', onResize);

    // Main 60/120fps OGL Render Loop (zero React state updates per frame)
    let rafId = 0;
    let time = 0;
    let paused = document.hidden;

    const renderFrame = () => {
      if (disposed || paused) {
        rafId = 0;
        return;
      }

      const ease = drag.down ? 0.34 : scroll.ease;
      scroll.current += (scroll.target - scroll.current) * ease;
      const speed = scroll.current - scroll.last;
      scroll.last = scroll.current;
      time += 0.016;

      const H = viewport.width / 2;
      const B_abs = Math.abs(bend);
      const R = B_abs > 0.01 ? (H * H + B_abs * B_abs) / (2 * B_abs) : 9999;

      let closestIdx = lastActiveIdx;
      let minDist = Infinity;

      for (let i = 0; i < mediaEntries.length; i++) {
        const entry = mediaEntries[i];
        let x = entry.xBase - scroll.current + entry.extra;

        if (useInfiniteWrap) {
          const halfTotal = totalWidth / 2;
          while (x < -halfTotal) {
            entry.extra += totalWidth;
            x += totalWidth;
          }
          while (x > halfTotal) {
            entry.extra -= totalWidth;
            x -= totalWidth;
          }
        }

        const absX = Math.abs(x);
        if (absX < minDist) {
          minDist = absX;
          closestIdx = entry.index;
        }

        // Refined gentle circular wheel arc & graceful outward tilt
        const normDist = Math.min(1, absX / Math.max(stride, 0.01));
        const focus = 1 - normDist;
        const scaleFactor = 0.86 + focus * 0.15;
        const edgeFade = Math.max(0, Math.min(1, (H * 1.12 - absX) / Math.max(H * 0.38, 0.01)));

        entry.mesh.position.x = x;
        if (!reduceMotion && B_abs > 0.01) {
          const effectiveX = Math.min(absX, H);
          const arc = R - Math.sqrt(Math.max(0, R * R - effectiveX * effectiveX));
          entry.mesh.position.y = -arc * 0.72;
          entry.mesh.rotation.z = -Math.sign(x) * Math.asin(Math.min(0.85, effectiveX / R)) * 0.48;
        } else {
          entry.mesh.position.y = 0;
          entry.mesh.rotation.z = 0;
        }
        entry.mesh.position.z = focus * 0.5;
        entry.mesh.scale.set(planeW * scaleFactor, planeH * scaleFactor, 1);

        entry.program.uniforms.uFocus.value = focus;
        entry.program.uniforms.uEdgeFade.value = edgeFade;
        entry.program.uniforms.uTime.value = time;
        entry.program.uniforms.uSpeed.value = reduceMotion ? 0 : speed;
      }

      if (closestIdx !== lastActiveIdx) {
        lastActiveIdx = closestIdx;
        const nextItem = items[closestIdx];
        if (nextItem) onActiveChangeRef.current?.(nextItem.id);
      }

      renderer.render({ scene, camera });
      rafId = requestAnimationFrame(renderFrame);
    };

    const onVisibility = () => {
      paused = document.hidden;
      if (!paused && !rafId && !disposed) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    if (!paused) {
      rafId = requestAnimationFrame(renderFrame);
    }

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (wheelSnapTimer !== null) window.clearTimeout(wheelSnapTimer);
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointercancel', onPointerUp);
      container.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (gl.canvas.parentNode === container) {
        container.removeChild(gl.canvas);
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsSignature, isLight, themeAccent, bend, scrollSpeed, scrollEase]);

  return (
    <div
      ref={containerRef}
      style={{ touchAction: 'pan-y' }}
      className="relative h-[252px] w-full cursor-grab select-none active:cursor-grabbing"
      aria-label="Circular energy drink gallery"
    />
  );
};
