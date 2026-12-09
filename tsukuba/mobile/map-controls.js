// Google マップ風の視点操作（three.js 版。colormap/map-controls.js の Potree 版と同じ操作）
//  タッチ: 1 本指 = 地図を掴んで移動 / 2 本指 = つまんで拡大縮小・ひねって回転・そろえて上下に動かして傾き
//          ダブルタップ = その場所へ寄る
//  マウス: 左ドラッグ = 移動 / 右ドラッグ・Ctrl+左ドラッグ = 回転と傾き / ホイール = カーソルの場所へ拡大縮小
//          ダブルクリック = その場所へ寄る（Shift で引く）
//  キー:   矢印 = 移動 / + - = 拡大縮小 / Q E = 回転 / W S = 傾き
// 操作の中心は、指（カーソル）の下に描かれている点を拾って決める。点がないところは、最後に拾った高さの水平面で代用する。
// そのため「中心を選び直す」操作は要らない。
import * as THREE from 'three';

const Z = new THREE.Vector3(0, 0, 1);

export class MapControls {
  constructor(camera, el, opts = {}) {
    this.camera = camera;
    this.el = el;
    this.pickPoint = opts.pick || (() => null);   // (x, y) [CSS px] -> Vector3 | null
    this.onChange = opts.onChange || (() => {});
    this.enabled = true;
    this.groundZ = 0;
    this.minDist = opts.minDist ?? 1.0;
    this.maxDist = opts.maxDist ?? 3000;
    this.minTilt = 2 * Math.PI / 180;    // 真上からの傾きの下限（真上ちょうどは向きが決まらない）
    this.maxTilt = 85 * Math.PI / 180;
    this.yaw = 0; this.tilt = 0.8;        // tilt: 0 = 真上から, π/2 = 水平
    this.pointers = new Map();
    this.lastTap = null;
    const opt = { passive: false };
    el.addEventListener('pointerdown', e => this.down(e), opt);
    el.addEventListener('pointermove', e => this.move(e), opt);
    el.addEventListener('pointerup', e => this.up(e), opt);
    el.addEventListener('pointercancel', e => this.up(e, true), opt);
    el.addEventListener('wheel', e => this.wheel(e), opt);
    el.addEventListener('dblclick', e => { if (this.enabled && e.pointerType !== 'touch') { e.preventDefault(); this.zoomAt(this.pick(this.local(e)), e.shiftKey ? 2 : 0.5); } });
    el.addEventListener('contextmenu', e => { if (this.enabled) e.preventDefault(); });
    window.addEventListener('keydown', e => this.key(e));
    el.style.touchAction = 'none';
  }

  // カメラの向きを yaw / tilt から決める
  apply() {
    const c = this.camera, s = Math.sin(this.tilt);
    const dir = new THREE.Vector3(-Math.sin(this.yaw) * s, Math.cos(this.yaw) * s, -Math.cos(this.tilt));
    c.up.copy(Z);
    c.lookAt(c.position.clone().add(dir));
    c.updateMatrixWorld();
    this.onChange();
  }

  // 今のカメラの向きから yaw / tilt を読み直す（飛行モードから戻るときなど）
  sync() {
    const d = this.camera.getWorldDirection(new THREE.Vector3());
    this.tilt = THREE.MathUtils.clamp(Math.acos(THREE.MathUtils.clamp(-d.z, -1, 1)), this.minTilt, this.maxTilt);
    if (Math.hypot(d.x, d.y) > 1e-6) this.yaw = Math.atan2(-d.x, d.y);
    this.apply();
  }

  // position から lookAt を見る
  lookFrom(position, lookAt) {
    this.camera.position.copy(position);
    const d = new THREE.Vector3().subVectors(lookAt, position).normalize();
    this.tilt = THREE.MathUtils.clamp(Math.acos(THREE.MathUtils.clamp(-d.z, -1, 1)), this.minTilt, this.maxTilt);
    if (Math.hypot(d.x, d.y) > 1e-6) this.yaw = Math.atan2(-d.x, d.y);
    this.groundZ = lookAt.z;
    this.apply();
  }

  local(e) { const r = this.el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  ray(p) {
    const cam = this.camera;
    cam.updateMatrixWorld();
    const nx = p.x / this.el.clientWidth * 2 - 1, ny = -(p.y / this.el.clientHeight) * 2 + 1;
    const o = cam.position.clone();
    const d = new THREE.Vector3(nx, ny, 0.5).unproject(cam).sub(o).normalize();
    return { o, d };
  }

  planeHit(p, z) {
    const { o, d } = this.ray(p);
    if (Math.abs(d.z) < 1e-6) return null;
    const t = (z - o.z) / d.z;
    if (t <= 0) return null;
    return o.add(d.multiplyScalar(t));
  }

  // 画面中央の先、カメラから少し離れた点（平面に当たらないときの代わり）
  fallback() {
    const d = this.camera.getWorldDirection(new THREE.Vector3());
    return this.camera.position.clone().addScaledVector(d, 30);
  }

  pick(p) {
    const hit = this.pickPoint(p.x, p.y);
    if (hit) { this.groundZ = hit.z; return hit; }
    return this.planeHit(p, this.groundZ) || this.fallback();
  }

  // 中心点 P のまわりに、向き dyaw と傾き dtilt だけ回す
  orbit(P, dyaw, dtilt) {
    const pos = this.camera.position;
    const off = new THREE.Vector3().subVectors(pos, P);
    const t1 = THREE.MathUtils.clamp(this.tilt + dtilt, this.minTilt, this.maxTilt);
    const side = new THREE.Vector3(Math.cos(this.yaw), Math.sin(this.yaw), 0);
    off.applyAxisAngle(side, t1 - this.tilt);
    off.applyAxisAngle(Z, dyaw);
    pos.copy(P).add(off);
    this.yaw += dyaw; this.tilt = t1;
    this.clampHeight();
    this.apply();
  }

  // 視点が地面（拾った点の高さ）より 1.5 m 下に潜らないようにする
  clampHeight() {
    const minZ = this.groundZ + 1.5;
    if (this.camera.position.z < minZ) this.camera.position.z = minZ;
  }

  zoomAt(P, factor) {
    const pos = this.camera.position;
    const d = pos.distanceTo(P);
    if (d < 1e-6) return;
    const nd = THREE.MathUtils.clamp(d * factor, this.minDist, this.maxDist);
    pos.sub(P).multiplyScalar(nd / d).add(P);
    this.clampHeight();
    this.apply();
  }

  panTo(anchor, p) {
    const hit = this.planeHit(p, anchor.z);
    if (!hit) return;
    const delta = anchor.clone().sub(hit).setZ(0);
    // 地平線近くを掴んだときに飛びすぎないよう、1 回の移動量を距離に応じて抑える
    const lim = Math.max(5, this.camera.position.distanceTo(anchor) * 0.5);
    if (delta.length() > lim) delta.setLength(lim);
    this.camera.position.add(delta);
    this.apply();
  }

  down(e) {
    if (!this.enabled) return;
    e.preventDefault();
    this.el.setPointerCapture?.(e.pointerId);
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    if (this.pointers.size === 1) {
      this.start = { ...p, t: performance.now() };
      this.moved = false;
      this.mode = (e.button === 2 || e.ctrlKey || e.metaKey || e.altKey) ? 'rotate' : 'pan';
      this.anchor = this.pick(p);
      this.last = p;
    } else if (this.pointers.size === 2) {
      this.moved = true;
      this.startTouch2();
    }
  }

  startTouch2() {
    const [a, b] = [...this.pointers.values()];
    this.mode = 'touch2';
    this.t2 = { a, b, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x) };
    this.g2 = { ...this.t2, kind: null };
    this.anchor = this.pick(this.t2.mid);
  }

  move(e) {
    if (!this.enabled || !this.pointers.has(e.pointerId)) return;
    e.preventDefault();
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    if (this.start && Math.hypot(p.x - this.start.x, p.y - this.start.y) > 8) this.moved = true;
    if (this.mode === 'pan' && this.pointers.size === 1) {
      this.panTo(this.anchor, p);
    } else if (this.mode === 'rotate' && this.pointers.size === 1) {
      this.orbit(this.anchor, -(p.x - this.last.x) * 0.006, -(p.y - this.last.y) * 0.006);
      this.last = p;
    } else if (this.mode === 'touch2' && this.pointers.size === 2) {
      // 指ごとに別々のイベントで届くので、1 フレームに 1 回まとめて処理する
      if (!this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; this.touch2(); });
    }
  }

  touch2() {
    if (this.mode !== 'touch2' || this.pointers.size !== 2) return;
    const [a, b] = [...this.pointers.values()];
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const dist = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
    const s = this.t2, g = this.g2;
    // 動き始め（約 10 px）で、2 本指をそろえて上下に動かしているなら「傾き」、それ以外は「移動・拡大縮小・回転」に決める
    if (!g.kind) {
      const dA = { x: a.x - g.a.x, y: a.y - g.a.y }, dB = { x: b.x - g.b.x, y: b.y - g.b.y };
      if (Math.max(Math.hypot(dA.x, dA.y), Math.hypot(dB.x, dB.y)) < 10) return;
      const vertical = d => Math.abs(d.y) > 1.5 * Math.abs(d.x);
      const together = Math.sign(dA.y) === Math.sign(dB.y) && vertical(dA) && vertical(dB) && Math.abs(dist - g.dist) < 0.15 * g.dist;
      g.kind = together ? 'tilt' : 'transform';
    }
    if (g.kind === 'tilt') {
      this.orbit(this.anchor, 0, -(mid.y - s.mid.y) * 0.006);
    } else {
      this.panTo(this.anchor, mid);
      if (s.dist > 0 && dist > 0) this.zoomAt(this.anchor, s.dist / dist);
      let da = ang - s.ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      this.orbit(this.anchor, -da, 0);
    }
    this.t2 = { a, b, mid, dist, ang };
  }

  up(e, cancel = false) {
    if (!this.pointers.has(e.pointerId)) return;
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    this.el.releasePointerCapture?.(e.pointerId);
    // ダブルタップ（タッチのみ。マウスは dblclick で扱う）
    if (!cancel && e.pointerType === 'touch' && this.pointers.size === 0 && !this.moved && performance.now() - this.start.t < 300) {
      const now = performance.now();
      if (this.lastTap && now - this.lastTap.t < 350 && Math.hypot(p.x - this.lastTap.x, p.y - this.lastTap.y) < 30) {
        this.zoomAt(this.pick(p), 0.5);
        this.lastTap = null;
      } else this.lastTap = { ...p, t: now };
    }
    if (this.pointers.size === 1) {  // 2 本指から 1 本指に戻ったら、残った指で移動を続ける
      const q = [...this.pointers.values()][0];
      this.mode = 'pan'; this.anchor = this.pick(q); this.last = q;
    } else if (this.pointers.size === 0) this.mode = null;
  }

  wheel(e) {
    if (!this.enabled) return;
    e.preventDefault();
    const step = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    this.zoomAt(this.pick(this.local(e)), Math.exp(step * 0.0015));
  }

  key(e) {
    if (!this.enabled || e.target.closest?.('input, select, textarea, button')) return;
    const P = this.centerHit();
    const d = this.camera.position.distanceTo(P) * 0.08, yaw = this.yaw;
    const fwd = new THREE.Vector3(-Math.sin(yaw), Math.cos(yaw), 0), right = new THREE.Vector3(Math.cos(yaw), Math.sin(yaw), 0);
    const pos = this.camera.position, k = e.key;
    if (k === 'ArrowUp') pos.addScaledVector(fwd, d);
    else if (k === 'ArrowDown') pos.addScaledVector(fwd, -d);
    else if (k === 'ArrowLeft') pos.addScaledVector(right, -d);
    else if (k === 'ArrowRight') pos.addScaledVector(right, d);
    else if (k === '+' || k === '=') return e.preventDefault(), this.zoomAt(P, 0.8);
    else if (k === '-' || k === '_') return e.preventDefault(), this.zoomAt(P, 1.25);
    else if (k === 'q' || k === 'Q') return e.preventDefault(), this.orbit(P, 0.1, 0);
    else if (k === 'e' || k === 'E') return e.preventDefault(), this.orbit(P, -0.1, 0);
    else if (k === 'w' || k === 'W') return e.preventDefault(), this.orbit(P, 0, 0.08);
    else if (k === 's' || k === 'S') return e.preventDefault(), this.orbit(P, 0, -0.08);
    else return;
    e.preventDefault(); this.apply();
  }

  centerHit() {
    const c = { x: this.el.clientWidth / 2, y: this.el.clientHeight / 2 };
    return this.pick(c);
  }
}
