import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomInt, timingSafeEqual, createHash } from 'node:crypto';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { Sim } from './shared/sim.js';
import { ACTIONS, parseCommand } from './shared/commands.js';
import { think, hasBrain } from './brain.js';

const PORT = process.env.PORT || 3000, PASSWORD = process.env.TEAM_PASSWORD || '';
const ROOT = import.meta.dirname;
// 인터넷에 올렸는데 비밀번호가 없으면 아무나 API 요금을 쓸 수 있으므로 시작을 거부
if (process.env.NODE_ENV === 'production' && !PASSWORD) { console.error('TEAM_PASSWORD 환경변수를 설정해 주세요.'); process.exit(1); }

const DIRS = { '/shared/': 'shared', '/vendor/': 'node_modules/three/build' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = http.createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/config') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ password: !!PASSWORD })); }
    const pre = Object.keys(DIRS).find(d => p.startsWith(d));
    const base = path.join(ROOT, pre ? DIRS[pre] : 'public');
    const file = path.join(base, pre ? p.slice(pre.length) : p === '/' ? 'index.html' : p);
    if (!file.startsWith(base + path.sep)) throw 0;
    const body = await readFile(file);
    res.setHeader('content-type', TYPES[path.extname(file)] ?? 'application/octet-stream');
    res.end(body);
  } catch { res.statusCode = 404; res.end('not found'); }
});

const sha = s => createHash('sha256').update(String(s)).digest();
const rooms = new Map();
const NAMES = ['파이', '시그마'];
const BOT_LINES = ['펀치 펀치 킥', '장풍', '막아', '점프해서 발차기', '어퍼컷', '앞으로 가서 잡아', '하단 차기', '뒤로 빠져', '필살기', '피해', '펀치 연타'];

class Room {
  constructor(code, solo) { Object.assign(this, { code, solo, seats: [null, null], names: ['', solo ? '연습 상대' : ''], watchers: new Set(), phase: 'wait', until: 0, wins: [0, 0], round: 0, sim: new Sim(), calls: 0, brains: [{}, {}], log: [[], []], said: ['', ''], botAt: 0 }); }
  everyone() { return [...this.seats, ...this.watchers].filter(Boolean); }
  send(m) { const s = JSON.stringify(m); for (const w of this.everyone()) if (w.readyState === 1) w.send(s); }
  info() { this.send({ t: 'room', code: this.code, names: this.names, phase: this.phase, wins: this.wins, round: this.round, winner: this.result, watchers: this.watchers.size }); }
  startMatch() { this.wins = [0, 0]; this.round = 0; this.calls = 0; this.startRound(); }
  startRound() {
    this.round++; this.sim = new Sim(); this.phase = 'intro'; this.until = Date.now() + 2600; this.log = [[], []]; this.info();
    this.talk(this.round % 2, '라운드가 시작된다. 등장 대사를 쳐라.', true);
  }
  tick(dt) {
    const now = Date.now();
    if (this.phase === 'wait' || this.phase === 'end') return;
    if (this.phase === 'intro') { if (now > this.until) { this.phase = 'fight'; this.info(); } }
    else {
      if (this.solo && this.phase === 'fight' && now > this.botAt) {
        this.botAt = now + 1100 + randomInt(1300);
        const line = BOT_LINES[randomInt(BOT_LINES.length)];
        this.order(1, line, parseCommand(line), randomInt(3) === 0);
      }
      this.sim.step(dt);
      if (this.phase === 'fight' && this.sim.over) {
        const w = this.result = this.sim.winner;
        if (w >= 0) this.wins[w]++; else { this.wins[0]++; this.wins[1]++; }
        this.phase = 'ko'; this.until = now + 3600; this.info();
        this.talk(w < 0 ? 0 : w, w < 0 ? '무승부로 라운드가 끝났다.' : '네가 이번 라운드를 이겼다. 승리 대사를 쳐라.', true);
      } else if (this.phase === 'ko' && now > this.until) {
        if (Math.max(...this.wins) >= 2) { this.result = this.wins[0] === this.wins[1] ? -1 : this.wins[0] > this.wins[1] ? 0 : 1; this.phase = 'end'; this.info(); }
        else this.startRound();
      }
    }
    this.send({ t: 's', ...this.sim.snapshot(), ev: this.sim.events.splice(0) });
  }
  order(who, text, acts, final) {
    if (this.phase !== 'fight') return;
    this.sim.command(who, acts);
    this.send({ t: 'order', who, text, acts, final });
    if (!final) return;
    this.log[who] = [...this.log[who], text].slice(-4);
    this.talk(who, `코치의 지시: "${text}"${acts.length || this.brains[who].didAct ? ' (이미 실행함)' : ''}`);
    this.brains[who].didAct = false;
  }
  // 캐릭터마다 AI 호출은 한 번에 하나. 말이 밀리면 마지막 지시만 남긴다.
  async talk(who, what, force) {
    const b = this.brains[who];
    if (!hasBrain || this.calls >= 200) return;
    if (b.busy) { b.next = [what, force]; return; }
    b.busy = true; this.calls++;
    const me = this.sim.f[who], foe = this.sim.f[1 - who], sim = this.sim, id = this.calls;
    const situation = `전황: 내 체력 ${me.hp}, 상대 체력 ${foe.hp}, 내 기 ${me.meter}, 거리 ${Math.abs(me.x - foe.x) < 2 ? '가까움' : '멂'}, 상대 동작 ${foe.act}, 남은 시간 ${Math.ceil(sim.time)}초.
상대 ${NAMES[1 - who]}의 최근 대사: "${this.said[1 - who] || '없음'}"
내 직전 대사(반복 금지): "${this.said[who] || '없음'}"
이전 지시: ${this.log[who].slice(0, -1).join(' / ') || '없음'}
${what}`;
    try {
      await think({ who, situation,
        onActs: a => { if (!force && !what.includes('(이미 실행함)') && a.length && sim === this.sim && this.phase === 'fight') { a = a.slice(0, 4); sim.command(who, a); this.send({ t: 'order', who, acts: a, ai: true }); } },
        onText: line => { this.said[who] = line; this.send({ t: 'say', who, id, line }); } });
    } catch (e) { console.error('AI 오류:', e.status ?? '', e.message); this.send({ t: 'aierror' }); }
    b.busy = false;
    if (b.next) { const n = b.next; b.next = null; this.talk(who, ...n); }
  }
  leave(ws) {
    this.watchers.delete(ws);
    const i = this.seats.indexOf(ws);
    if (i >= 0) { this.seats[i] = null; this.names[i] = ''; this.phase = 'wait'; }
    if (this.solo ? i >= 0 : !this.everyone().length) rooms.delete(this.code); else this.info();
  }
}

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
wss.on('connection', ws => {
  let room = null, side = -1, tokens = 12, last = Date.now();
  ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
  ws.on('error', () => {});
  ws.on('close', () => room?.leave(ws));
  ws.on('message', raw => {
    const now = Date.now(); tokens = Math.min(12, tokens + (now - last) / 100); last = now;
    if (tokens < 1) return; tokens--;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const fail = msg => ws.send(JSON.stringify({ t: 'error', msg }));
    if (m.t === 'join' && !room) {
      if (PASSWORD && !timingSafeEqual(sha(m.password), sha(PASSWORD))) return setTimeout(() => fail('팀 비밀번호가 맞지 않습니다.'), 500);
      if (m.mode === 'join') { room = rooms.get(String(m.code)); if (!room || room.solo) { room = null; return fail('그 번호의 방이 없습니다. 방 번호를 확인해 주세요.'); } }
      else {
        if (rooms.size >= 100) return fail('방이 가득 찼습니다. 잠시 후 다시 시도해 주세요.');
        let code; do code = String(randomInt(1000, 10000)); while (rooms.has(code));
        rooms.set(code, room = new Room(code, m.mode === 'solo'));
      }
      side = room.solo ? 0 : room.seats.indexOf(null);
      if (side >= 0) { room.seats[side] = ws; room.names[side] = String(m.name || '익명').slice(0, 10); } else room.watchers.add(ws);
      ws.send(JSON.stringify({ t: 'you', side, code: room.code, solo: room.solo }));
      room.info();
      if (room.phase === 'wait' && (room.solo || room.seats.every(Boolean))) room.startMatch();
    } else if (m.t === 'cmd' && room && side >= 0) {
      const text = String(m.text ?? '').trim().slice(0, 100);
      const acts = (Array.isArray(m.acts) ? m.acts : []).filter(a => typeof a === 'string' && Object.hasOwn(ACTIONS, a)).slice(0, 6);
      if (!text) return;
      if (acts.length && !m.final) room.brains[side].didAct = true; // 음성 중간 결과로 이미 움직임
      room.order(side, text, acts, !!m.final);
    } else if (m.t === 'rematch' && room && side >= 0 && room.phase === 'end') room.startMatch();
  });
});
setInterval(() => { for (const r of rooms.values()) r.tick(1 / 30); }, 1000 / 30);
setInterval(() => { for (const w of wss.clients) { if (!w.isAlive) { w.terminate(); continue; } w.isAlive = false; w.ping(); } }, 20_000);
server.listen(PORT, () => console.log(`http://localhost:${PORT}`));
