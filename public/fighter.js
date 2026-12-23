// 관절 로봇 캐릭터. 자세는 {관절: 각도} 표로 정의하고 매 프레임 목표로 부드럽게 따라간다.
import * as THREE from 'three';
const INK = new THREE.MeshBasicMaterial({ color: 0x1a1414, side: THREE.BackSide });
const ramp = new THREE.DataTexture(new Uint8Array([120, 200, 255]), 3, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
export const toon = color => new THREE.MeshToonMaterial({ color, gradientMap: ramp });
export function inked(geo, mat, w = .045) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = true;
  geo.computeBoundingBox(); const s = geo.boundingBox.getSize(new THREE.Vector3());
  const o = new THREE.Mesh(geo, INK); o.scale.set(1 + 2 * w / s.x, 1 + 2 * w / s.y, 1 + 2 * w / s.z); m.add(o);
  return m;
}
const at = (o, x, y, z = 0) => (o.position.set(x, y, z), o);
const joint = (parent, x, y, z) => { const g = at(new THREE.Group(), x, y, z); parent.add(g); return g; };

function drawGlyph(g, i) { // 가슴 문양 π / Σ
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#1a1414'; x.font = '900 120px "Times New Roman",serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(i ? 'Σ' : 'π', 64, i ? 70 : 56);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Fighter {
  constructor(i, color) {
    this.i = i; this.root = new THREE.Group(); this.yaw = i ? Math.PI + .5 : -.5; this.talkUntil = 0; this.flash = 0;
    const main = this.main = toon(color), white = toon(0xffffff), dark = toon(0x3a3232);
    this.tilt = joint(this.root, 0, 0, 0); this.hips = joint(this.tilt, 0, .95, 0);
    this.hips.add(inked(new THREE.CapsuleGeometry(.24, .18, 4, 12).rotateX(Math.PI / 2), dark));
    this.torso = joint(this.hips, 0, .08, 0);
    this.torso.add(at(inked(new THREE.CylinderGeometry(.36, .25, .72, 14), main), 0, .42));
    const badge = at(new THREE.Mesh(new THREE.CircleGeometry(.2, 24), new THREE.MeshBasicMaterial({ map: drawGlyph(0, i) })), .345, .48); badge.rotation.y = Math.PI / 2; badge.rotation.order = 'YXZ'; badge.rotation.x = .15; this.torso.add(badge);
    this.head = joint(this.torso, 0, .86, 0);
    // 머리: 파이는 네모 모니터, 시그마는 육각
    this.head.add(at(inked(i ? new THREE.CylinderGeometry(.4, .4, .54, 6).rotateZ(Math.PI / 2) : new THREE.BoxGeometry(.58, .54, .66), white), 0, .3));
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = 128; this.ctx = this.canvas.getContext('2d');
    this.faceTex = new THREE.CanvasTexture(this.canvas); this.faceTex.colorSpace = THREE.SRGBColorSpace;
    const face = at(new THREE.Mesh(new THREE.PlaneGeometry(i ? .46 : .58, i ? .4 : .46), new THREE.MeshBasicMaterial({ map: this.faceTex })), i ? .276 : .296, i ? .26 : .3); face.rotation.y = Math.PI / 2; this.head.add(face);
    // 머리띠와 휘날리는 끈
    this.head.add(at(inked(i ? new THREE.BoxGeometry(.6, .11, .66) : new THREE.BoxGeometry(.63, .11, .71), main, .02), 0, .5));
    this.tails = [0, 1].map(k => { const t = joint(this.head, -.32, .5, k ? .08 : -.08); t.add(at(inked(new THREE.BoxGeometry(.5, .09, .03), main, .015), -.25, 0)); return t; });
    this.j = {};
    for (const [s, z] of [['R', .42], ['L', -.42]]) {
      const a = this.j['a' + s] = joint(this.torso, 0, .66, z);
      a.add(inked(new THREE.SphereGeometry(.17, 14, 10), main)); a.add(at(inked(new THREE.CapsuleGeometry(.095, .24, 4, 10), white), 0, -.22));
      const e = this.j['e' + s] = joint(a, 0, -.42, 0);
      e.add(at(inked(new THREE.CapsuleGeometry(.1, .2, 4, 10), white), 0, -.16)); e.add(at(inked(new THREE.SphereGeometry(.2, 14, 10), main), 0, -.42));
      const t = this.j['t' + s] = joint(this.hips, 0, -.04, z * .5);
      t.add(at(inked(new THREE.CapsuleGeometry(.13, .24, 4, 10), dark), 0, -.2));
      const k = this.j['k' + s] = joint(t, 0, -.44, 0);
      k.add(at(inked(new THREE.CapsuleGeometry(.11, .2, 4, 10), white), 0, -.16)); k.add(at(inked(new THREE.CapsuleGeometry(.12, .16, 4, 10).rotateZ(Math.PI / 2), main), .07, -.38));
    }
    this.cur = {}; this.drawFace(0, 'ok');
  }
  drawFace(mouth, mood) {
    const key = mood + Math.round(mouth * 5); if (key === this.faceKey) return; this.faceKey = key;
    const x = this.ctx; x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128); x.fillStyle = x.strokeStyle = '#1a1414'; x.lineWidth = 9; x.lineCap = 'round';
    for (const s of [-1, 1]) {
      const ex = 64 + s * 26;
      if (mood === 'hurt') { x.beginPath(); x.moveTo(ex - 11, 40); x.lineTo(ex + 11, 62); x.moveTo(ex + 11, 40); x.lineTo(ex - 11, 62); x.stroke(); }
      else { x.beginPath(); x.ellipse(ex, 54, 9, 14, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(ex - s * 15, 38); x.lineTo(ex + s * 13, 26); x.stroke(); }
    }
    x.beginPath(); if (mouth > .1) { x.ellipse(64, 96, 19, 4 + mouth * 20, 0, 0, 7); x.fill(); x.fillStyle = '#e6007e'; x.beginPath(); x.ellipse(64, 98 + mouth * 9, 10, mouth * 9, 0, 0, 7); x.fill(); } else { x.moveTo(48, 95); x.lineTo(80, mood === 'hurt' ? 95 : 90); x.stroke(); }
    this.faceTex.needsUpdate = true;
  }
  pose(s, now) {
    const w = Math.sin(now * 5 + this.i * 2), run = Math.sin(now * 17), talk = now < this.talkUntil;
    const P = { lean: -.12, aR: .75, eR: 1.6, aL: 1.05, eL: 1.35, tR: -.35, kR: -.35, tL: .5, kL: -.45, drop: .05 + w * .025, roll: 0, twist: 0 };
    const set = o => Object.assign(P, o), t = s.t;
    switch (s.act) {
      case 'dash': case 'forward': set({ lean: -.4, tR: run, kR: -.8 - run * .5, tL: -run, kL: -.8 + run * .5, aR: -run, aL: run }); break;
      case 'back': set({ lean: .15, tR: run * .5, tL: -run * .5 }); break;
      case 'dodge': set({ lean: .5, roll: .35, drop: .3, tR: .9, kR: -1.6, tL: .9, kL: -1.6 }); break;
      case 'crouch': set({ lean: -.5, drop: .52, tR: 1.1, kR: -2.1, tL: 1.6, kL: -2.2 }); break;
      case 'guard': set({ lean: .06, aR: 1.5, eR: 2.0, aL: 1.35, eL: 2.1, drop: .14, tL: .7, kL: -.7 }); break;
      case 'jump': set({ tR: .9, kR: -1.7, tL: 1.2, kL: -1.5, aR: 2.4, eR: .5, aL: 2.2, eL: .6 }); break;
      case 'airkick': set({ lean: .45, tR: 1.55, kR: -.05, tL: .5, kL: -1.9, aR: -.7, eR: .8, aL: 1.6 }); break;
      case 'punch': t < .08 ? set({ aR: -.5, eR: 1.9, twist: .4 }) : t < .2 ? set({ lean: -.35, aR: 1.62, eR: 0, twist: -.6, aL: .5, eL: 2 }) : 0; break;
      case 'kick': t < .15 ? set({ tR: 1.2, kR: -1.9, lean: .1 }) : t < .36 ? set({ lean: .6, tR: 1.75, kR: 0, tL: -.1, kL: -.1, aR: -.5, aL: .8 }) : 0; break;
      case 'sweep': set({ drop: .5, tL: 1.4, kL: -2.2, lean: .1 }); t < .16 ? set({ tR: .3, kR: -1.5 }) : t < .4 ? set({ tR: 1.4, kR: 0 }) : 0; break;
      case 'uppercut': t < .16 ? set({ drop: .4, tR: .9, kR: -1.6, tL: 1.1, kL: -1.6, aR: -.4, eR: 1.4, lean: -.4 }) : t < .55 ? set({ lean: .15, aR: 2.95, eR: .1, drop: -.32, tL: 1.1, kL: -1.6, tR: -.1, kR: 0 }) : 0; break;
      case 'grab': t < .2 ? set({ lean: -.4, aR: 1.4, eR: .3, aL: 1.4, eL: .3 }) : t < .5 ? set({ lean: .45, aR: 2.7, eR: .3, aL: 2.7, eL: .3 }) : 0; break;
      case 'fireball': t < .28 ? set({ aR: -.6, eR: 1.4, aL: -.4, eL: 1.7, twist: .5, drop: .2 }) : t < .58 ? set({ lean: -.35, aR: 1.6, eR: 0, aL: 1.6, eL: 0, drop: .2, tL: 1, kL: -1 }) : 0; break;
      case 'super': t < .32 ? set({ drop: .4, lean: -.6, aR: -1.2, eR: .6, aL: -1.2, eL: .6, tR: .7, kR: -1.5, tL: 1.1, kL: -1.6 }) : t < .95 ? set({ lean: -.6, aR: 1.9, eR: 0, aL: 1.4, eL: 0, tR: -.9, kR: 0, tL: 1.1, kL: -.9 }) : 0; break;
      case 'hurt': set({ lean: .55, aR: .1, eR: .6, aL: .3, eL: .5, drop: .1 }); break;
      case 'down': set({ lean: .1, roll: 1.5, aR: 2.6, eR: .2, aL: 2.2, eL: .3, tR: .3, tL: .1, kR: -.4, kL: -.2, drop: 0 }); break;
      default: if (talk) set({ aR: 1.5 + Math.sin(now * 9) * .5, eR: .7, lean: -.12 + Math.sin(now * 11) * .06 }); // 말할 때 손짓
    }
    if (s.win) set({ aR: 2.9, eR: .2, aL: 2.9 + w * .2, eL: .2, lean: .1, drop: -.05 + Math.abs(w) * -.12 });
    return P;
  }
  update(s, now, dt) {
    const P = this.pose(s, now), quick = ['punch', 'kick', 'sweep', 'uppercut', 'super', 'fireball', 'airkick', 'hurt', 'grab'].includes(s.act), k = 1 - Math.exp(-(quick ? 34 : 14) * dt), c = this.cur;
    for (const n in P) c[n] = (c[n] ?? P[n]) + (P[n] - (c[n] ?? P[n])) * k;
    this.root.position.x += (s.x - this.root.position.x) * (1 - Math.exp(-22 * dt)); this.root.position.y += (s.y - this.root.position.y) * (1 - Math.exp(-30 * dt));
    this.yaw += ((s.face > 0 ? -.5 : Math.PI + .5) - this.yaw) * (1 - Math.exp(-12 * dt)); this.root.rotation.y = this.yaw;
    this.tilt.rotation.z = c.roll; this.tilt.position.y = c.roll > .9 ? .28 : 0;
    this.hips.position.y = .95 - c.drop; this.torso.rotation.set(0, c.twist, c.lean);
    for (const n in this.j) this.j[n].rotation.z = c[n];
    const talk = now < this.talkUntil, mouth = talk ? .25 + .75 * Math.abs(Math.sin(now * 15) * Math.sin(now * 6.3 + 1)) : 0;
    this.head.rotation.set(0, (s.face > 0 ? -1 : 1) * .45, -c.lean * .7 + (talk ? Math.sin(now * 13) * .1 : 0));
    this.head.scale.setScalar(talk ? 1.08 + mouth * .08 : 1);
    this.tails.forEach((t, i) => { t.rotation.z = -.35 + Math.sin(now * 7 + i * 1.7) * .3; });
    this.drawFace(mouth, s.act === 'hurt' || s.act === 'down' ? 'hurt' : 'ok');
    this.flash = Math.max(0, this.flash - dt * 7); this.main.emissive.setScalar(this.flash);
  }
}
