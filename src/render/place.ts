import * as THREE from 'three';
import { bridge } from './bridge';
import { court } from './court';
import { mine } from './mine';
import { Set3, wetness, type Plan } from './painted';
import { peak } from './peak';
import { snow } from './snow';

type Weather = 'rain' | 'drizzle' | 'snow' | 'embers' | 'ash';
interface Look {
  id: string; name: string; weather: Weather; plan: Plan;
  /** Mist colour, light from the sky, light from the ground, the main light and the light from behind. */
  haze: number; sky: number; ground: number; ambient: number; sun: number; power: number; rim: number; rimPower: number;
}
export const PLACES: Look[] = [
  { id: 'court', name: 'Rain court', plan: court, weather: 'rain', haze: 0x3d4c5a, sky: 0x9db6cc, ground: 0x39424c, ambient: 1.75, sun: 0xd6e2ee, power: 1.35, rim: 0x9fd0ff, rimPower: 3.4 },
  { id: 'bridge', name: 'Stone bridge', plan: bridge, weather: 'drizzle', haze: 0xdfe3dc, sky: 0xffffff, ground: 0x9a9a90, ambient: 2.3, sun: 0xfff6e6, power: 2.0, rim: 0xffffff, rimPower: 1.6 },
  { id: 'snow', name: 'Snow street', plan: snow, weather: 'snow', haze: 0x53688a, sky: 0xbcd0f0, ground: 0x7d8ba5, ambient: 2.0, sun: 0xffe0b0, power: 1.9, rim: 0xa8ccff, rimPower: 3 },
  { id: 'mine', name: 'Iron mine', plan: mine, weather: 'embers', haze: 0x1d1a18, sky: 0xd9d2c4, ground: 0x4f3526, ambient: 1.7, sun: 0xfff2dc, power: 2.4, rim: 0xff9a55, rimPower: 3 },
  { id: 'peak', name: 'Storm peak', plan: peak, weather: 'ash', haze: 0x4a5866, sky: 0xa9bfd4, ground: 0x3e454d, ambient: 1.9, sun: 0xdfeaff, power: 2.1, rim: 0xbcd8ff, rimPower: 3.4 },
];
const COUNT: Record<Weather, number> = { rain: 420, drizzle: 130, snow: 260, embers: 90, ash: 110 };

/** The world round the fight: a place built in 3D from its painting, its light and its weather. Only the place in use is kept in memory. */
export class Place {
  readonly group = new THREE.Group();
  readonly fall = new THREE.Group();
  readonly haze = new THREE.Color();
  look: Look = PLACES[0];
  set: Set3 | null = null;
  private sky = new THREE.HemisphereLight();
  private rim = new THREE.DirectionalLight();
  private drops: { at: THREE.Vector3; speed: number; seed: number }[] = [];
  private rainLines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private specks: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private asked = '';

  constructor(scene: THREE.Scene, private sun: THREE.DirectionalLight) {
    this.rim.position.set(3, 5, -8);
    scene.add(this.group, this.fall, this.sky, this.rim);

    const max = Math.max(...Object.values(COUNT));
    for (let i = 0; i < max; i++) this.drops.push({ at: new THREE.Vector3((Math.random() - 0.5) * 18, Math.random() * 8, Math.random() * 9 - 6), speed: 0.7 + Math.random() * 0.6, seed: Math.random() * 6.28 });
    const buffer = (n: number) => new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.rainLines = new THREE.LineSegments(buffer(max * 2), new THREE.LineBasicMaterial({ color: 0xcfe2f2, transparent: true, opacity: 0.32, depthWrite: false, fog: false }));
    this.specks = new THREE.Points(buffer(max), new THREE.PointsMaterial({ transparent: true, depthWrite: false, fog: false, map: dot() }));
    this.rainLines.frustumCulled = this.specks.frustumCulled = false;
    this.fall.add(this.rainLines, this.specks);
  }

  get optics() { return this.look.plan.optics; }
  async show(id: string) {
    const look = PLACES.find((p) => p.id === id) ?? PLACES[0];
    this.asked = look.id;
    if (this.set && this.look === look) return;
    const set = await new Set3(look.plan).load();
    // Another place was chosen while this one was loading.
    if (this.asked !== look.id) { set.dispose(); return; }
    this.set?.dispose(); this.set = set; this.group.add(set.group); this.light(look);
  }

  /** Everything about a place that is not a picture: lights and weather. */
  private light(look: Look) {
    this.look = look; this.haze.setHex(look.haze); wetness.value = look.plan.wet;
    this.sky.color.setHex(look.sky); this.sky.groundColor.setHex(look.ground); this.sky.intensity = look.ambient;
    this.sun.color.setHex(look.sun); this.sun.intensity = look.power;
    this.rim.color.setHex(look.rim); this.rim.intensity = look.rimPower;
    const wet = look.weather === 'rain' || look.weather === 'drizzle', n = COUNT[look.weather];
    this.rainLines.visible = wet; this.specks.visible = !wet;
    this.rainLines.geometry.setDrawRange(0, n * 2); this.specks.geometry.setDrawRange(0, n);
    const s = this.specks.material;
    s.size = look.weather === 'snow' ? 0.07 : look.weather === 'embers' ? 0.055 : 0.05;
    s.color.setHex(look.weather === 'snow' ? 0xffffff : look.weather === 'embers' ? 0xff8a3a : 0xaab4bd);
    s.blending = look.weather === 'embers' ? THREE.AdditiveBlending : THREE.NormalBlending; s.opacity = look.weather === 'ash' ? 0.6 : 0.9;
  }

  /** Moves the weather, which stays round the camera. */
  weather(camX: number, dt: number, time: number) {
    const kind = this.look.weather, n = COUNT[kind], wet = kind === 'rain' || kind === 'drizzle';
    const out = (wet ? this.rainLines : this.specks).geometry.attributes.position as THREE.BufferAttribute;
    const a = out.array as Float32Array;
    this.fall.position.x = camX;
    for (let i = 0; i < n; i++) {
      const d = this.drops[i], p = d.at;
      if (wet) { p.y -= dt * 13 * d.speed; p.x -= dt * 1.6; }
      else if (kind === 'embers') { p.y += dt * 0.55 * d.speed; p.x += Math.sin(time * 1.3 + d.seed) * dt * 0.5; }
      else { p.y -= dt * (kind === 'snow' ? 0.75 : 0.45) * d.speed; p.x += (Math.sin(time + d.seed) * 0.35 - (kind === 'ash' ? 1.1 : 0.35)) * dt; }
      if (p.y < 0) p.y += 8; else if (p.y > 8) p.y -= 8;
      if (p.x < -9) p.x += 18; else if (p.x > 9) p.x -= 18;
      if (wet) { a.set([p.x, p.y, p.z, p.x + 0.035, p.y + 0.3 * d.speed, p.z], i * 6); } else a.set([p.x, p.y, p.z], i * 3);
    }
    out.needsUpdate = true;
  }
}

export function dot() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d')!, r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, '#fff'); r.addColorStop(0.4, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}
