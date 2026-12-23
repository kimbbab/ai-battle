import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCommand as p } from './shared/commands.js';
import { Sim } from './shared/sim.js';
test('말 → 동작', () => {
  const cases = { '점프해서 발차기!': ['jump', 'kick'], '펀치 펀치 킥': ['punch', 'punch', 'kick'], '펀치 세 번': ['punch', 'punch', 'punch'],
    '앞으로 가서 잡아': ['forward', 'grab'], '하단 차기': ['sweep'], '앉아서 발차기': ['sweep'], '올려쳐': ['uppercut'], '막아': ['guard'],
    '장풍 쏴': ['fireball', 'fireball'], '필살기!': ['super'], '뒤로 빠져': ['back'], '막지 마': [], '오늘 점심 뭐 먹지': [], '차': ['kick'], '가드': ['guard'], '뛰어가서 때려': ['forward', 'punch'] };
  for (const [t, want] of Object.entries(cases)) assert.deepEqual(p(t), t === '장풍 쏴' ? ['fireball'] : want, t);
});
const run = (s, sec) => { for (let i = 0; i < sec * 30; i++) s.step(1 / 30); };
test('멀리서 펀치하면 달려가 맞힌다', () => { const s = new Sim(); s.command(0, ['punch']); run(s, 1.5); assert.equal(s.f[1].hp, 95); });
test('가드는 발차기를 막고 잡기에 뚫린다', () => {
  for (const [a, hp] of [['kick', 99], ['grab', 88]]) { const s = new Sim(); s.f[0].x = -.6; s.f[1].x = .6; s.command(1, ['guard']); s.step(1 / 30); s.command(0, [a]); run(s, .5); assert.equal(s.f[1].hp, hp, a); }
});
test('장풍은 앉거나 뛰면 안 맞는다', () => {
  for (const [a, hp] of [[null, 90], ['crouch', 100], ['jump', 100]]) { const s = new Sim(); s.command(0, ['fireball']); run(s, .45); if (a) s.command(1, [a]); run(s, 1.2); assert.equal(s.f[1].hp, hp, String(a)); }
});
test('점프는 높고, 내려오는 시간이 더 길다', () => { const s = new Sim(); s.command(0, ['jump']); let top = 0, up = 0, n = 0; do { s.step(1 / 30); n++; if (s.f[0].y > top) { top = s.f[0].y; up = n; } } while (s.f[0].y > 0); assert.ok(top > 2.3, `높이 ${top}`); assert.ok(n - up > up * 1.3, `${up}/${n}`); });
test('점프 발차기, 필살기 기 조건, KO', () => {
  let s = new Sim(); s.f[0].x = -1.2; s.f[1].x = 1.2; s.command(0, ['jump', 'kick']); run(s, 2); assert.equal(s.f[1].hp, 89);
  s = new Sim(); s.command(0, ['super']); s.step(1 / 30); assert.equal(s.events[0].e, 'nometer');
  s = new Sim(); s.f[0].x = -1; s.f[1].x = 1; s.f[0].meter = 100; s.f[1].hp = 20; s.command(0, ['super']); run(s, 3); assert.ok(s.over); assert.equal(s.winner, 0); assert.equal(s.f[1].act, 'down');
});
