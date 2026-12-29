import * as THREE from 'three';

const MAX = 180;
/** Every spark and dust puff is one instanced mesh, so a big hit costs a single draw call. */
export class Particles {
  readonly mesh: THREE.InstancedMesh;
  private pos = new Float32Array(MAX * 3); private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX); private span = new Float32Array(MAX);
  private size = new Float32Array(MAX); private fall = new Float32Array(MAX);
  private next = 0;
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();

  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), MAX);
    this.mesh.frustumCulled = false;
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < MAX; i++) { this.mesh.setMatrixAt(i, this.dummy.matrix); this.mesh.setColorAt(i, this.color); }
  }

  burst(x: number, y: number, count: number, color: number, o: { speed?: number; size?: number; life?: number; dir?: number; fall?: number; flat?: boolean } = {}) {
    const { speed = 5, size = 0.07, life = 0.35, dir = 0, fall = 9, flat = false } = o;
    for (let n = 0; n < count; n++) {
      const i = this.next; this.next = (i + 1) % MAX;
      const a = Math.random() * Math.PI * 2, s = speed * (0.35 + Math.random() * 0.65);
      this.pos.set([x, y, 0.15], i * 3);
      this.vel.set([Math.cos(a) * s + dir * speed * 0.6, flat ? Math.random() * speed * 0.3 : Math.sin(a) * s, (Math.random() - 0.5) * s], i * 3);
      this.life[i] = this.span[i] = life * (0.6 + Math.random() * 0.4);
      this.size[i] = size * (0.5 + Math.random()); this.fall[i] = fall;
      this.mesh.setColorAt(i, this.color.setHex(color));
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }

  update(dt: number) {
    let changed = false;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      changed = true;
      this.life[i] -= dt;
      const j = i * 3;
      this.vel[j + 1] -= this.fall[i] * dt;
      for (let k = 0; k < 3; k++) this.pos[j + k] += this.vel[j + k] * dt;
      if (this.pos[j + 1] < 0.03) { this.pos[j + 1] = 0.03; this.vel[j + 1] = 0; this.vel[j] *= 0.85; }
      const t = Math.max(0, this.life[i] / this.span[i]);
      this.dummy.position.set(this.pos[j], this.pos[j + 1], this.pos[j + 2]);
      this.dummy.rotation.z = Math.atan2(this.vel[j + 1], this.vel[j]);
      this.dummy.scale.set(this.size[i] * t * 2.4, this.size[i] * t, this.size[i] * t);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (changed) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const TRAIL = 16;
/** The ribbon the blade leaves behind. */
export class Trail {
  readonly mesh: THREE.Mesh;
  private points = new Float32Array(TRAIL * 6);
  private alpha = new Float32Array(TRAIL * 2);
  private heat = new Float32Array(TRAIL);
  private a = new THREE.Vector3(); private b = new THREE.Vector3();
  private material: THREE.ShaderMaterial;

  constructor(color: number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.points, 3));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    const index: number[] = [];
    for (let i = 0; i < TRAIL - 1; i++) { const q = i * 2; index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    g.setIndex(index);
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { color: { value: new THREE.Color(color) } },
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 color; varying float vA; void main(){ gl_FragColor = vec4(color, vA); }',
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
  }

  /** Forgets where it was, so that a new line does not start from the old one. */
  cut() { this.heat.fill(0); }
  setColor(c: number) { this.material.uniforms.color.value.setHex(c); }

  update(base: THREE.Object3D, tip: THREE.Object3D, cutting: boolean, dt: number) {
    this.points.copyWithin(6, 0, (TRAIL - 1) * 6);
    this.heat.copyWithin(1, 0, TRAIL - 1);
    base.getWorldPosition(this.a); tip.getWorldPosition(this.b);
    this.a.toArray(this.points, 0); this.b.toArray(this.points, 3);
    this.heat[0] = cutting ? 1 : 0;
    for (let i = 0; i < TRAIL; i++) {
      if (i) this.heat[i] = Math.max(0, this.heat[i] - dt * 5);
      const v = this.heat[i] * (1 - i / TRAIL);
      this.alpha[i * 2] = v * 0.1; this.alpha[i * 2 + 1] = v * 0.85;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.alpha.needsUpdate = true;
  }
}

/** A flat ring that races outward along the floor. */
export class Shockwave {
  readonly mesh = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  private age = 1;
  constructor() { this.mesh.rotation.x = -Math.PI / 2; this.mesh.visible = false; }
  start(x: number, y: number, upright: boolean, color: number) {
    this.age = 0;
    this.mesh.position.set(x, y, upright ? 0.3 : 0);
    this.mesh.rotation.x = upright ? 0 : -Math.PI / 2;
    (this.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
  }
  update(dt: number) {
    this.age += dt * 2.6;
    this.mesh.visible = this.age < 1;
    this.mesh.scale.setScalar(0.3 + 2.4 * (1 - (1 - Math.min(1, this.age)) ** 3));
    (this.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - this.age) * 0.9;
  }
}

/** The line of light a cut leaves hanging in the air. */
export class SlashLine {
  readonly mesh: THREE.Group = new THREE.Group();
  private age = 1;
  constructor() {
    const shape = (w: number, color: number, z: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, z, 0, w, z, 1, 0, z, 0, -w, z], 3));
      g.setIndex([0, 2, 1, 0, 3, 2]);
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, depthTest: false, transparent: true }));
    };
    this.mesh.add(shape(0.06, 0xff9d1e, 0), shape(0.028, 0xffffff, 0.01));
    this.mesh.renderOrder = 5; this.mesh.visible = false;
  }
  start(x: number, y: number, angle: number) { this.age = 0; this.mesh.position.set(x, y, 0.45); this.mesh.rotation.z = angle; }
  update(dt: number) {
    this.age += dt * 1.5;
    this.mesh.visible = this.age < 1;
    const open = Math.min(1, this.age * 9), close = Math.max(0, 1 - Math.max(0, this.age - 0.35) / 0.65);
    this.mesh.scale.set(2.1 * open, close, 1);
  }
}
