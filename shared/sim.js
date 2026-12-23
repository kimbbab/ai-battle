// 대전 규칙. 서버가 초당 30번 step()을 돌린다. 통신·화면과 무관한 순수 로직.
import { ACTIONS } from './commands.js';
export const MOVES = {
  //          발동   전체    사거리   피해   밀림
  punch:    { hit: .10, dur: .30, range: 1.55, dmg: 5,  push: 2 },
  kick:     { hit: .20, dur: .50, range: 1.95, dmg: 9,  push: 4 },
  sweep:    { hit: .22, dur: .55, range: 1.85, dmg: 8,  push: 2 },
  uppercut: { hit: .22, dur: .75, range: 1.55, dmg: 13, push: 4, down: true },
  grab:     { hit: .22, dur: .70, range: 1.40, dmg: 12, push: 6, down: true },
  super:    { hit: .55, dur: 1.2, range: 2.40, dmg: 30, push: 8, down: true },
  fireball: { hit: .32, dur: .65, dmg: 10, push: 4 },
  airkick:  { hit: .10, dur: 9,   range: 1.95, dmg: 11, push: 5 },
};
const HOLD = { guard: 1.3, crouch: .7, dodge: .45, forward: .45, back: .45, hurt: .34, down: 1.0 };
const WALL = 5, GRAV = 22, FLOAT = 9; // 점프는 높이 뛰고(약 2.6) 천천히 내려온다
const newFighter = x => ({ x, y: 0, vx: 0, vy: 0, face: x < 0 ? 1 : -1, act: 'idle', t: 0, hp: 100, meter: 0, queue: [], done: false, last: '', rep: 0 });

export class Sim {
  constructor() { this.f = [newFighter(-2.2), newFighter(2.2)]; this.balls = []; this.events = []; this.time = 60; this.over = false; this.ballId = 0; }

  command(who, acts) {
    const f = this.f[who];
    acts = acts.filter(a => Object.hasOwn(ACTIONS, a)).slice(0, 6);
    if (!acts.length || this.over) return;
    // 방어 지시는 밀린 공격보다 먼저
    if (acts[0] === 'guard' || acts[0] === 'dodge') f.queue = [];
    f.queue = [...f.queue, ...acts].slice(0, 8);
  }
  set(f, act) { f.act = act; f.t = 0; f.done = false; }

  next(who) {
    const f = this.f[who], foe = this.f[1 - who], a = f.queue[0];
    if (!a) { if (f.act !== 'idle') this.set(f, 'idle'); f.vx = 0; return; }
    if (a === 'super' && f.meter < 100) { f.queue.shift(); this.events.push({ e: 'nometer', who }); return this.next(who); }
    const m = MOVES[a], dist = Math.abs(foe.x - f.x);
    // 멀면 알아서 달려가 때린다 (최대 1초)
    if (m?.range && a !== 'super' && dist > m.range - .1 && (f.dash ?? 0) < 1) { if (f.act !== 'dash') this.set(f, 'dash'); return; }
    f.dash = 0; f.vx = 0; f.queue.shift(); this.set(f, a);
    if (a === 'jump') { f.vy = 11; f.y = .01; f.vx = f.queue[0] === 'back' ? -2.6 * f.face : f.queue[0] ? 3 * f.face : 0; if (f.queue[0] === 'back' || f.queue[0] === 'forward') f.queue.shift(); }
    if (m) { f.rep = f.last === a ? f.rep + 1 : 0; f.last = a; }
    if (a === 'super') { f.meter = 0; this.events.push({ e: 'super', who }); }
  }

  hit(who, a, scale = 1) {
    const f = this.f[who], foe = this.f[1 - who], m = MOVES[a];
    if (foe.act === 'dodge' || foe.act === 'down') return this.events.push({ e: 'miss', who });
    if (foe.act === 'crouch' && ['punch', 'kick', 'fireball'].includes(a)) return this.events.push({ e: 'miss', who });
    if (a === 'grab' && foe.y > .3) return this.events.push({ e: 'miss', who });
    const blocked = foe.act === 'guard' && a !== 'grab' && a !== 'sweep'; // 잡기·하단은 가드를 뚫는다
    let dmg = m.dmg * scale * Math.max(.4, 1 - .2 * f.rep); // 같은 기술 반복은 약해짐
    if (blocked) dmg *= a === 'super' ? .4 : .15;
    dmg = Math.max(1, Math.round(dmg));
    foe.hp = Math.max(0, foe.hp - dmg);
    f.meter = Math.min(100, f.meter + (a === 'super' ? 0 : blocked ? 6 : 16)); foe.meter = Math.min(100, foe.meter + (blocked ? 12 : 9));
    foe.vx = f.face * m.push * (blocked ? .5 : 1);
    if (!blocked) { foe.queue = foe.queue.slice(0, 2); foe.dash = 0; this.set(foe, m.down || foe.hp === 0 ? 'down' : 'hurt'); if (m.down || foe.hp === 0) foe.vy = 5.5; }
    this.events.push({ e: 'hit', who, a, dmg, blocked, x: foe.x, y: foe.y + (a === 'sweep' ? .4 : 1.4) });
  }

  step(dt) {
    if (!this.over) this.time = Math.max(0, this.time - dt);
    for (const who of [0, 1]) {
      const f = this.f[who], foe = this.f[1 - who];
      f.t += dt;
      const free = f.act === 'idle' || f.act === 'dash';
      if (free || f.act === 'forward' || f.act === 'back') f.face = foe.x >= f.x ? 1 : -1;
      if (f.y > 0 || f.vy > 0) { f.vy -= (f.vy < 0 && (f.act === 'jump' || f.act === 'airkick') ? FLOAT : GRAV) * dt; f.y = Math.max(0, f.y + f.vy * dt); if (f.y === 0) f.vy = 0; }
      const m = MOVES[f.act];
      if (f.act === 'dash') { f.dash = (f.dash ?? 0) + dt; f.vx = 7 * f.face; this.over ? this.set(f, 'idle') : this.next(who); }
      else if (f.act === 'idle') { f.vx = 0; if (!this.over) this.next(who); }
      else if (f.act === 'jump') {
        if (f.queue[0] && MOVES[f.queue[0]] && f.t > .3) { f.queue.shift(); this.set(f, 'airkick'); }
        else if (f.y === 0) this.set(f, 'idle');
      } else if (m) {
        if (f.act === 'super' && f.t > .3 && f.t < .55) f.vx = 9 * f.face; else if (f.act !== 'airkick') f.vx = 0;
        if (f.act === 'airkick') {
          if (!f.done && f.t > m.hit && Math.abs(foe.x - f.x) < m.range && Math.abs(foe.y - f.y) < 1.7) { f.done = true; this.hit(who, 'airkick'); }
          if (f.y === 0) this.set(f, 'idle');
        } else {
          if (!f.done && f.t >= m.hit) {
            f.done = true;
            if (f.act === 'fireball') { this.balls.push({ id: ++this.ballId, who, x: f.x + f.face, v: 9 * f.face }); this.events.push({ e: 'ball', who }); }
            else if (Math.abs(foe.x - f.x) <= m.range && Math.abs(foe.y - f.y) < (f.act === 'uppercut' || f.act === 'super' ? 2.4 : 1)) this.hit(who, f.act);
            else this.events.push({ e: 'miss', who });
          }
          if (f.t >= m.dur) this.set(f, 'idle');
        }
      } else {
        if (f.act === 'forward') f.vx = 5.5 * f.face;
        if (f.act === 'back') f.vx = -5 * f.face;
        if (f.act === 'dodge') f.vx = -6 * f.face;
        // 막기·앉기 중 다음 지시가 오면 바로 풀고 반격
        const cut = (f.act === 'guard' || f.act === 'crouch') && f.queue.length && f.t > .3;
        if ((f.t >= HOLD[f.act] || cut) && !(f.act === 'down' && f.hp === 0)) this.set(f, 'idle');
      }
      if (['hurt', 'down', 'guard'].includes(f.act)) f.vx *= Math.exp(-5 * dt);
      f.x = Math.max(-WALL, Math.min(WALL, f.x + f.vx * dt));
    }
    const [a, b] = this.f, gap = b.x - a.x;
    if (Math.abs(gap) < .95 && Math.abs(a.y - b.y) < 1.2 && a.act !== 'down' && b.act !== 'down') {
      const s = (gap >= 0 ? 1 : -1) * (.95 - Math.abs(gap)) / 2; a.x -= s; b.x += s;
    }
    this.balls = this.balls.filter(o => {
      o.x += o.v * dt;
      const foe = this.f[1 - o.who];
      if (Math.abs(foe.x - o.x) < .6 && foe.y < .7) {
        if (foe.act === 'dodge' || foe.act === 'crouch' || foe.act === 'down') return Math.abs(o.x) < 7;
        this.f[o.who].face = Math.sign(o.v); this.hit(o.who, 'fireball'); return false;
      }
      return Math.abs(o.x) < 7;
    });
    for (const o of this.balls) if (this.balls.some(p => p.who !== o.who && Math.abs(p.x - o.x) < .5)) { this.balls = []; this.events.push({ e: 'clash', x: o.x }); break; }
    if (!this.over && (a.hp === 0 || b.hp === 0 || this.time === 0)) { this.over = true; a.queue = []; b.queue = []; }
  }
  get winner() { const [a, b] = this.f; return a.hp === b.hp ? -1 : a.hp > b.hp ? 0 : 1; }
  snapshot() {
    const r = n => Math.round(n * 100) / 100;
    return { time: Math.ceil(this.time), balls: this.balls.map(b => ({ id: b.id, who: b.who, x: r(b.x) })),
      f: this.f.map(f => ({ x: r(f.x), y: r(f.y), face: f.face, act: f.act, t: r(f.t), hp: f.hp, meter: f.meter, q: f.queue })) };
  }
}
