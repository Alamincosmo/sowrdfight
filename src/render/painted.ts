import * as THREE from 'three';

/** The painter's lens, measured in the painting: its size, focal length, middle column and horizon in pixels, then where the painter's eye is
 *  in the game's metres. back is where the furthest sheet stands. The python tools use the same picture numbers. */
export interface Eye { w: number; h: number; f: number; cx: number; horizon: number; eye: number; x: number; z: number; back: number; /** How far past its left and right edges the painting may be seen, in metres at the fighters. */ give?: [number, number] }
/** How wide the game camera sees, from the bottom to the top of the screen. */
export const FOV = 40;
export interface Point { x: number; y: number; z: number }
export interface View { dist: number; tan: number; height: number; look: number }
const TAN = Math.tan((FOV * Math.PI) / 360);

export const up = (p: Point, y: number): Point => ({ ...p, y });
/** Goes on past b along the line from a to b, until it reaches depth z. */
export const extend = (a: Point, b: Point, z: number): Point => { const t = (z - a.z) / (b.z - a.z); return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z }; };
/** How many metres the screen should show across when the fighters are this far apart. */
export const room = (gap: number, big: number) => gap + 3.4 + big * 2 - gap * (0.12 + big * 0.06);

/** Everything that follows from where the painter stood: which pixel shows which point, and where the game camera may go. */
export class Optics {
  /** Half the height of the painting at one metre, and the nearest floor in it, a little inside its lower edge. */
  private wide: number; private nearest: number;
  constructor(readonly e: Eye) { this.wide = e.h / 2 / e.f; this.nearest = e.z - (e.eye * e.f) / (e.h - e.horizon) - 0.02; }

  /** Which pixel of the painting shows a point of the place. */
  toPainting(x: number, y: number, z: number) { const e = this.e, d = e.z - z; return { x: e.cx + (e.f * (x - e.x)) / d, y: e.horizon + (e.f * (e.eye - y)) / d }; }
  /** The point at this height that a pixel column shows at a distance from the painter's eye. */
  at(px: number, d: number, y: number): Point { const e = this.e; return { x: e.x + ((px - e.cx) / e.f) * d, y, z: e.z - d }; }
  /** The point of the floor, or of a level surface at that height, that a pixel shows. */
  onFloor(px: number, py: number, height = 0) { const e = this.e; return this.at(px, ((e.eye - height) * e.f) / (py - e.horizon), height); }
  /** How high above the floor a pixel row is at depth z. */
  heightAt(py: number, z: number) { const e = this.e; return e.eye + ((e.horizon - py) / e.f) * (e.z - z); }

  /** The camera for a spread of 0 to 1. At 0 it is close to the fighters. At 1 it is the painter's own eye, and the screen shows the painting as it was painted. */
  lens(spread: number, near: number, height: number, look: number): View {
    const e = this.e, t = Math.min(1, spread), dist = near + (e.z - near) * t, tan = TAN + (this.wide - TAN) * spread, high = height + (e.eye - height) * t;
    const seen = look + (e.eye + (e.z * (e.horizon - e.h / 2)) / e.f - look) * t;
    return { dist, tan, height: high, look: this.lookFor(dist, high, seen, tan) };
  }
  /** The smallest spread that shows this many metres across at the fighters. */
  spreadFor(width: number, aspect: number, near: number) {
    let lo = 0, hi = 3;
    for (let i = 0; i < 14; i++) { const t = (lo + hi) / 2, v = this.lens(t, near, 1, 1); if (2 * v.dist * v.tan * aspect < width) lo = t; else hi = t; }
    return lo < 0.001 ? 0 : hi;
  }
  /** The lowest point to look at from here that keeps the bottom of the screen on painted floor. */
  lookFor(dist: number, height: number, look: number, tan = TAN) {
    if (dist <= this.nearest) return look;
    return Math.max(look, height + dist * Math.tan(Math.atan(tan) - Math.atan(height / (dist - this.nearest))));
  }
  /** Keeps the camera, which sees this far to each side at the fighters, where the painting is whole. */
  inside(x: number, half: number) {
    const e = this.e, [a, b] = e.give ?? [0.35, 0.35], lo = half + e.x - (e.cx / e.f) * e.z - a, hi = e.x + ((e.w - e.cx) / e.f) * e.z + b - half;
    return lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, x));
  }
  /** Where the four corners of the screen hit the floor or the furthest sheet. */
  corners(v: View, x: number, aspect: number): Point[] {
    const pitch = Math.atan2(v.look - v.height, v.dist);
    return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => {
      const dy = Math.sin(pitch) + sy * v.tan * Math.cos(pitch), dz = -Math.cos(pitch) + sy * v.tan * Math.sin(pitch), dx = sx * v.tan * aspect;
      const down = dy < 0 ? -v.height / dy : Infinity, far = (this.e.back - v.dist) / dz, t = Math.min(down, far);
      return { x: x + dx * t, y: down < far ? 0 : v.height + dy * t, z: v.dist + dz * t };
    });
  }
}

/** Drawing order for things beyond the edge of a floor, the far ones first, and for the floor that then covers their feet. */
export const behind = (z: number) => -9 + z / 1000, OVER = -8.5;

/** One place, built from one painting. */
export interface Plan {
  id: string; optics: Optics;
  /** Its pictures in public/places. Those marked true run on mirrored past their edges. */
  pictures: Record<string, boolean>;
  /** The solid things nearest to the line the fighters move on. Left and right are how far out they stand, back is a depth. */
  clear: { left: number; right: number; back: number };
  /** How bright the painting is shown, how much the warm parts breathe, how much the wet floor mirrors, and how dark shadows are. */
  gain: number; flicker: number; wet: number; shadow: number; shade: number;
  /** The light of a lamp or fire that falls on the fighters. */
  lamp?: { at: [number, number, number]; color: number; power: number; reach: number };
  /** Low sheets of mist: depth, from and to, how high they start and how tall they are, how thick, how fast. */
  mist: { z: number; x: [number, number]; y?: number; high: number; thick: number; speed: number }[]; mistColor: number;
  /** Where drops splash: left, right, back, front, and how many. */
  splash?: [number, number, number, number, number];
  build(set: Set3): void;
}

const vertex = ({ e }: Optics) => /* glsl */`
// from is the point whose paint this one wears. It is the point itself, except where a surface runs on past the painting.
attribute vec3 from; varying vec4 vAt; varying vec3 vWorld;
void main() {
  vec3 p = from; float d = ${e.z.toFixed(3)} - p.z;
  vAt = vec4(${e.cx.toFixed(1)} * d + ${e.f.toFixed(1)} * (p.x - ${e.x.toFixed(3)}), ${e.horizon.toFixed(1)} * d + ${e.f.toFixed(1)} * (${e.eye.toFixed(3)} - p.y), 0.0, d);
  vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAGMENT = /* glsl */`
uniform sampler2D map, grain; uniform vec4 box, haze; uniform float flicker, gain; varying vec4 vAt; varying vec3 vWorld;
void main() {
  vec2 a = (vAt.xy / vAt.w - box.xy) / box.zw;
  #ifdef CUT
    // Above the painting and past its side things run on mirrored.
    a.y = abs(a.y); a.x = SIDE > 0 ? 1.0 - abs(1.0 - a.x) : SIDE < 0 ? abs(a.x) : 1.0 - abs(1.0 - mod(a.x, 2.0));
    if (a.x < 0.0 || a.x > 1.0 || a.y > 1.0) discard;
  #endif
  vec4 c = texture2D(map, vec2(a.x, 1.0 - a.y));
  #ifdef CUT
    if (c.a < 0.01) discard;
  #endif
  // What a flame lights is warm in the painting, so only that breathes with the flame.
  c.rgb *= gain * (1.0 + flicker * smoothstep(0.015, 0.16, c.r - c.b));
  #ifdef FLOOR
    // The painting is seen from close by here. Fine grain keeps the ground from looking soft.
    float g = texture2D(grain, vWorld.xz * 0.9).r + texture2D(grain, vWorld.zx * 2.3).r - 1.0;
    c.rgb *= 1.0 + g * GRAIN * smoothstep(-8.0, 1.0, vWorld.z);
  #endif
  // haze.xy is where the foot of something far away sinks into mist, or where a floor ends in it.
  #ifdef SINK
    c.a *= smoothstep(haze.x, haze.y, SINK);
  #endif
  gl_FragColor = c;
  #include <colorspace_fragment>
}`;

type Box = [number, number, number, number];
interface Paint { side?: -1 | 0 | 1; floor?: number; /** Drawn after what lies behind and below it, which it covers. */ over?: boolean; sink?: [axis: 'y' | 'z', from: number, to: number] }

/** A place in 3D: one painting thrown from the painter's eye onto simple shapes, with its own light, mist and shadows. */
export class Set3 {
  readonly group = new THREE.Group();
  readonly pic: Record<string, THREE.Texture> = {};
  /** Moves parts of the place. Called every frame with the time in seconds. */
  readonly moving: ((time: number) => void)[] = [];
  private flicker = { value: 0 }; private time = { value: 0 }; private scale = { value: 1000 };
  private grain = { value: speckle() };
  private lamp: THREE.PointLight | null = null;
  private glows: THREE.Sprite[] = [];
  private blobs: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private soft = halo(1, 0.72, 0.24);
  private mid = new THREE.Vector3();
  constructor(readonly plan: Plan) {}
  get optics() { return this.plan.optics; }

  /** Loads the pictures and builds the place. */
  async load() {
    const loader = new THREE.TextureLoader(), { plan } = this;
    await Promise.all(Object.entries(plan.pictures).map(async ([n, on]) => {
      const t = await loader.loadAsync(`${import.meta.env.BASE_URL}places/${plan.id}-${n}.webp`);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (on) t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
      this.pic[n] = t;
    }));
    plan.build(this); this.shadows(); this.mist(); if (plan.splash) this.splashes(plan.splash);
    if (plan.lamp) { const l = plan.lamp; this.lamp = new THREE.PointLight(l.color, l.power, l.reach, 1.4); this.lamp.position.set(...l.at); this.group.add(this.lamp); }
    return this;
  }
  dispose() {
    this.group.removeFromParent(); Object.values(this.pic).forEach((t) => t.dispose()); this.grain.value.dispose();
    this.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mat = m.material as THREE.Material & { map?: THREE.Texture } | undefined; mat?.map?.dispose(); mat?.dispose(); });
  }

  /** Paint from one of the pictures. box is the part of the painting it holds. side makes it a cut-out that runs on mirrored at that side, 0 at both. */
  paint(name: string, box: Box, { side, floor, sink, over }: Paint = {}) {
    const defines: Record<string, string> = {}; if (side !== undefined) { defines.CUT = ''; defines.SIDE = String(side); } if (floor !== undefined) { defines.FLOOR = ''; defines.GRAIN = floor.toFixed(2); }
    if (sink) defines.SINK = `vWorld.${sink[0]}`;
    const soft = side !== undefined || !!sink;
    return new THREE.ShaderMaterial({ vertexShader: vertex(this.optics), fragmentShader: FRAGMENT, defines, side: THREE.DoubleSide, transparent: soft || over, blending: over && !soft ? THREE.NoBlending : THREE.NormalBlending, depthWrite: !soft && floor === undefined,
      uniforms: { map: { value: this.pic[name] }, box: { value: new THREE.Vector4(...box) }, haze: { value: new THREE.Vector4(sink?.[1] ?? 0, sink?.[2] ?? 1, 0, 0) }, flicker: this.flicker, gain: { value: this.plan.gain }, grain: this.grain } });
  }
  /** Adds faces of three or four corners. from holds the points whose paint they wear, where that is not their own. */
  add(m: THREE.Material, order: number, faces: Point[][], from = faces) {
    const flat = (f: Point[][]) => new THREE.Float32BufferAttribute(f.flatMap(([a, b, c, d]) => (d ? [a, b, c, a, c, d] : [a, b, c]).flatMap((q) => [q.x, q.y, q.z])), 3);
    const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', flat(faces)).setAttribute('from', flat(from)), m);
    mesh.renderOrder = order; mesh.frustumCulled = false; this.group.add(mesh); return mesh;
  }
  /** A standing sheet that follows a line on the ground. */
  sheet(line: Point[], low: number, high: number | ((p: Point) => number)) {
    const top = (p: Point) => up(p, typeof high === 'number' ? high : high(p));
    return line.slice(1).map((b, i) => [up(line[i], low), up(b, low), top(b), top(line[i])]);
  }
  /** For sheet(): ends it at a pixel row of the painting. A cut-out must not reach past its picture, where it would run on upside down. */
  row(py: number) { return (p: Point) => this.optics.heightAt(py, p.z); }
  /** The same faces a little to the side. Given to add() together with the faces themselves, it moves a cut-out without changing its paint. */
  moved(faces: Point[][], x: number) { return faces.map((f) => f.map((p) => ({ ...p, x: p.x + x }))); }
  /** A level or upright rectangle across the place. */
  across(x0: number, x1: number, a: { y: number; z: number }, b: { y: number; z: number }): Point[][] { return [[{ x: x0, ...a }, { x: x1, ...a }, { x: x1, ...b }, { x: x0, ...b }]]; }
  /** The glow round a flame. */
  glow(p: Point, size: number, color: number) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(), color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    m.position.set(p.x, p.y, p.z); m.scale.setScalar(size); m.renderOrder = -3; this.group.add(m); this.glows.push(m);
  }

  /** A dark soft strip on the ground along the foot of something heavy, so that it stands and does not float. */
  rest(line: Point[], deep = 1.1, dark = 0.7) {
    const map = this.soft, m = new THREE.MeshBasicMaterial({ map, color: this.plan.shade, transparent: true, opacity: dark, depthWrite: false, fog: false });
    line.slice(1).forEach((b, i) => {
      const a = line[i], long = Math.hypot(b.x - a.x, b.z - a.z), s = new THREE.Mesh(new THREE.PlaneGeometry(long * 1.7 + 0.5, deep), m);
      s.rotation.set(-Math.PI / 2, 0, -Math.atan2(b.z - a.z, b.x - a.x)); s.position.set((a.x + b.x) / 2, 0.003, (a.z + b.z) / 2); s.renderOrder = -8; this.group.add(s);
    });
  }

  /** Shadows lie on the ground: one from the light, a soft dark patch under each foot, and a wide faint one under the body. */
  private shadows() {
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(22, 6), new THREE.ShadowMaterial({ color: this.plan.shade, opacity: 0.42 * this.plan.shadow, depthWrite: false }));
    shade.rotation.x = -Math.PI / 2; shade.position.set(0, 0.004, -0.5); shade.receiveShadow = true; shade.renderOrder = -7; this.group.add(shade);
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.soft, color: this.plan.shade, transparent: true, depthWrite: false, fog: false }));
      b.rotation.x = -Math.PI / 2; b.position.y = 0.006; b.renderOrder = -6; b.frustumCulled = false; this.blobs.push(b); this.group.add(b);
    }
  }
  /** Low sheets of mist that drift slowly. */
  private mist() {
    const map = clouds(), tint = new THREE.Color(this.plan.mistColor);
    for (const { z, x: [x0, x1], y = 0, high, thick, speed } of this.plan.mist) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, high), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { map: { value: map }, time: this.time, tint: { value: tint } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D map; uniform float time; uniform vec3 tint; varying vec2 vUv;
          void main() {
            float n = texture2D(map, vec2(vUv.x * 1.6 + time * ${speed.toFixed(4)}, vUv.y * 0.5)).r * 0.6 + texture2D(map, vec2(vUv.x * 2.7 - time * ${(speed * 1.7).toFixed(4)}, vUv.y * 0.7 + 0.3)).r * 0.6;
            float a = n * smoothstep(0.0, 0.22, vUv.y) * pow(1.0 - vUv.y, 1.4) * smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x) * ${thick.toFixed(2)};
            gl_FragColor = vec4(tint, a);
            #include <colorspace_fragment>
          }`,
      }));
      m.position.set((x0 + x1) / 2, y + high / 2, z); m.renderOrder = y < 0 ? behind(z) : -5; m.frustumCulled = false; this.group.add(m);
    }
  }
  /** Rings where drops hit the floor. Each point finds itself a new place after every drop. */
  private splashes([x0, x1, z0, z1, n]: NonNullable<Plan['splash']>) {
    const seed = new Float32Array(n * 3); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    const p = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(seed, 3)), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { time: this.time, scale: this.scale },
      vertexShader: `uniform float time, scale; varying float vLife;
        float hash(float n) { return fract(sin(n) * 43758.5453); }
        void main() {
          float t = time * (1.5 + position.y) + position.z * 9.0, k = floor(t); vLife = fract(t);
          vec3 p = vec3(mix(${x0.toFixed(1)}, ${x1.toFixed(1)}, hash(position.x * 91.0 + k)), 0.01, mix(${z0.toFixed(1)}, ${z1.toFixed(1)}, hash(position.y * 57.0 + k * 1.7)));
          vec4 m = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = min(90.0, (0.07 + 0.17 * vLife) * scale / -m.z);
        }`,
      fragmentShader: `varying float vLife;
        void main() {
          vec2 p = (gl_PointCoord - 0.5) * 2.0; p.y *= 3.2; float r = length(p);
          float a = smoothstep(0.62, 0.84, r) * smoothstep(1.0, 0.88, r) * (1.0 - vLife) * 0.5;
          // The crown of the drop, just as it lands.
          a += smoothstep(0.3, 0.0, abs(gl_PointCoord.x - 0.5) * 7.0) * smoothstep(0.1, 0.4, gl_PointCoord.y) * step(gl_PointCoord.y, 0.5) * step(vLife, 0.22) * 0.55;
          if (a < 0.01) discard; gl_FragColor = vec4(0.72, 0.84, 0.94, a);
        }`,
    }));
    p.frustumCulled = false; p.renderOrder = -2; this.group.add(p);
  }

  /** feet are the ankles of both fighters in the world; tall is how big each fighter is. */
  update(time: number, camera: THREE.PerspectiveCamera, pixels: number, feet: THREE.Vector3[], tall: number[]) {
    const { plan } = this;
    this.time.value = time; this.scale.value = pixels / (2 * Math.tan((camera.fov * Math.PI) / 360));
    // Slow breathing with a small quick tremble on top, never a blink.
    const f = 0.55 * Math.sin(time * 1.3) + 0.3 * Math.sin(time * 2.9 + 1) + 0.15 * Math.sin(time * 9.7);
    this.flicker.value = plan.flicker * (0.38 + f); if (this.lamp) this.lamp.intensity = plan.lamp!.power * (1 + f * 0.14);
    this.glows.forEach((g, i) => { g.material.opacity = 0.34 * (1 + (i ? Math.sin(time * 1.7 + 2) * 0.16 : f * 0.16)); });
    this.moving.forEach((m) => m(time));
    this.blobs.forEach((b, i) => {
      const foot = i < 4, k = foot ? i : (i - 4) * 2, p = foot ? feet[i] : this.mid.addVectors(feet[k], feet[k + 1]).multiplyScalar(0.5), s = tall[k >> 1];
      const high = Math.max(0, p.y / s - 0.1), near = Math.max(0, 1 - high * 1.1);
      b.visible = near > 0.02; b.position.x = p.x; b.position.z = p.z; b.scale.set(((foot ? 0.95 : 2.4) + high * 0.5) * s, ((foot ? 0.62 : 1.25) + high * 0.3) * s, 1); b.material.opacity = (foot ? 0.95 : 0.8) * near * near * plan.shadow;
    });
  }
}

/** How strongly the ground mirrors the fighters. The same for every mirrored part. */
export const wetness = { value: 0.34 };
/** A faint copy of a mesh upside down in the wet floor. It uses the same bones, so it costs no extra animation. */
export function reflection(mesh: THREE.Mesh, map: THREE.Texture | null, tint: number): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, uniforms: { map: { value: map }, tint: { value: new THREE.Color(tint) }, wet: wetness }, defines: map ? { SKIN: '' } : {},
    vertexShader: `#include <common>
      #include <skinning_pars_vertex>
      varying vec2 vUv; varying vec3 vP;
      void main() {
        vUv = uv;
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 p = modelMatrix * vec4(transformed, 1.0); vP = p.xyz;
        p.x += sin(p.y * 23.0 + p.z * 11.0) * 0.012 * min(1.0, p.y * 2.0); p.y = -p.y;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 tint; uniform float wet; varying vec2 vUv; varying vec3 vP;
      void main() {
        vec3 c = tint;
        #ifdef SKIN
          c *= texture2D(map, vUv).rgb;
        #endif
        float a = wet * exp(-max(vP.y, 0.0) * 0.95) * (0.8 + 0.2 * sin(vP.y * 31.0 + vP.x * 5.0));
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  });
  const copy = mesh instanceof THREE.SkinnedMesh ? new THREE.SkinnedMesh(mesh.geometry, m) : new THREE.Mesh(mesh.geometry, m);
  copy.renderOrder = -8; copy.frustumCulled = false; copy.visible = false;
  return copy;
}

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  return new THREE.CanvasTexture(c);
}
/** A soft round spot. The numbers are its strength in the middle, a quarter out and past the half. */
export const halo = (a = 1, b = 0.55, c = 0.14) => canvas(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, `rgba(255,255,255,${a})`); r.addColorStop(0.25, `rgba(255,255,255,${b})`); r.addColorStop(0.6, `rgba(255,255,255,${c})`); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
});
/** Soft patches that join up at the edges. */
const clouds = () => {
  const t = canvas(256, 128, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * 256, y = Math.random() * 128, r = 14 + Math.random() * 34;
      for (const dx of [-256, 0, 256]) for (const dy of [-128, 0, 128]) {
        const c = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); c.addColorStop(0, 'rgba(255,255,255,.2)'); c.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = c; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
};
/** Fine stone grain, grey on average. */
const speckle = () => {
  const n = 256, a = new Uint8Array(n * n * 4), v = new Float32Array(n * n); for (let i = 0; i < v.length; i++) v[i] = Math.random();
  const get = (x: number, y: number) => v[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const s = (get(x, y) * 2 + get(x + 1, y) + get(x - 1, y) + get(x, y + 1) + get(x, y - 1)) / 6; a.fill(Math.round(Math.max(0, Math.min(1, 0.5 + (s - 0.5) * 1.5)) * 255), (y * n + x) * 4, (y * n + x) * 4 + 4);
  }
  const t = new THREE.DataTexture(a, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
};
