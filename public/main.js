import * as THREE from 'three';
import { Fighter, toon, inked } from './fighter.js';
import { parseCommand, ACTIONS } from '/shared/commands.js';
const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ── 무대: 노란 배경 위에 펼쳐진 거대한 교재 ── */
const renderer = new THREE.WebGLRenderer({ canvas: $('stage'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xffd900); scene.fog = new THREE.Fog(0xffd900, 16, 34);
const camera = new THREE.PerspectiveCamera(38, 1, .1, 60), camAt = new THREE.Vector3(0, 1.3, 0);
scene.add(new THREE.HemisphereLight(0xffffff, 0xffe680, 2));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-3, 9, 7); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -4 }); scene.add(sun);
function pageTexture(n) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 1024, 1024); x.strokeStyle = '#bfe6f5'; x.lineWidth = 2;
  for (let i = 0; i <= 1024; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 1024); x.moveTo(0, i); x.lineTo(1024, i); x.stroke(); }
  x.fillStyle = x.strokeStyle = '#1a1414'; x.lineWidth = 6; x.font = '700 64px "IBM Plex Sans KR",sans-serif';
  if (n) { x.fillText('1 + 2 + … + n', 130, 300); x.fillText('= n(n+1)/2', 130, 390); x.strokeStyle = '#e6007e'; x.beginPath(); x.moveTo(560, 860); x.lineTo(900, 860); x.lineTo(900, 560); x.closePath(); x.stroke(); }
  else { x.strokeStyle = '#00a3e0'; x.beginPath(); x.arc(330, 380, 210, 0, 7); x.moveTo(330, 380); x.lineTo(540, 380); x.stroke(); x.fillText('r', 420, 360); x.fillText('S = πr²', 560, 760); }
  x.font = '700 40px sans-serif'; x.fillText(n ? '315' : '314', n ? 900 : 60, 980);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
for (const n of [0, 1]) {
  const page = new THREE.Mesh(new THREE.BoxGeometry(6.6, .35, 7), [0, 0, 1, 0, 0, 0].map(top => top ? new THREE.MeshToonMaterial({ map: pageTexture(n) }) : toon(0xf2f2f2)));
  page.position.set(n ? 3.32 : -3.32, -.175, 0); page.receiveShadow = true; scene.add(page);
}
const cover = inked(new THREE.BoxGeometry(13.9, .14, 7.6), toon(0x1a1414)); cover.position.y = -.44; scene.add(cover);
const prop = (m, x, y, z, r = [0, 0, 0]) => { m.position.set(x, y, z); m.rotation.set(...r); scene.add(m); return m; };
[[0x00a3e0, 0], [0xffffff, .25], [0xe6007e, -.15]].forEach(([c, r], i) => prop(inked(new THREE.BoxGeometry(3.6, .7, 2.6), toon(c)), -6.6, -.1 + i * .72, -7, [0, r, 0]));
const pencil = new THREE.Group(); pencil.add(inked(new THREE.CylinderGeometry(.35, .35, 3.2, 6), toon(0xffffff))); const nib = inked(new THREE.ConeGeometry(.35, .9, 6), toon(0x1a1414)); nib.position.y = 2.05; pencil.add(nib); prop(pencil, 6.2, 1.2, -7, [0, 0, -.35]);
prop(inked(new THREE.TorusGeometry(1.5, .16, 8, 40, Math.PI), toon(0x00a3e0)), 1.5, -.3, -8);

const F = [new Fighter(0, 0x00a3e0), new Fighter(1, 0xe6007e)]; F.forEach(f => scene.add(f.root));
F[0].root.position.x = -2.2; F[1].root.position.x = 2.2;
const balls = new Map(), bits = [];
const ballGeo = new THREE.IcosahedronGeometry(.32, 1), bitGeo = new THREE.TetrahedronGeometry(.13);
const bitMat = [0x00a3e0, 0xe6007e, 0xffffff, 0x1a1414].map(c => new THREE.MeshBasicMaterial({ color: c }));
function burst(x, y, n, c) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(bitGeo, bitMat[i % 3 ? c : 2]); m.position.set(x, y, .5); m.scale.setScalar(.6 + Math.random() * 1.4); scene.add(m); bits.push({ m, v: new THREE.Vector3((Math.random() - .5) * 10, Math.random() * 7, (Math.random() - .3) * 6), life: .6 }); } }

/* ── 효과음 ── */
let audio; const wake = () => { audio ??= new AudioContext(); audio.resume(); };
function snd(f0, f1, d, type = 'square', v = .08) { if (!audio) return; const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(audio.destination); o.start(); o.stop(t + d); }

/* ── 화면 표시 ── */
const project = (x, y) => { const v = new THREE.Vector3(x, y, 0).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
function pop(text, x, y, size = 1) {
  const b = document.createElement('b'); b.textContent = text; $('fx').append(b); const [px, py] = project(x, y);
  b.animate([{ transform: `translate(${px}px,${py}px) translate(-50%,-50%) scale(${size * 1.5})` }, { transform: `translate(${px}px,${py - 30}px) translate(-50%,-50%) scale(${size})`, offset: .2, opacity: 1 }, { transform: `translate(${px}px,${py - 80}px) translate(-50%,-50%) scale(${size})`, opacity: 0 }], 850).onfinish = () => b.remove();
}
let bannerT; function banner(text, ms = 1600) { const b = $('banner'); b.classList.remove('on'); b.textContent = text; void b.offsetWidth; b.classList.add('on'); clearTimeout(bannerT); if (ms) bannerT = setTimeout(() => b.classList.remove('on'), ms); }
const hideB = [0, 0];
function speak(who, line) { const b = $('b' + who); b.textContent = line; b.hidden = false; const now = performance.now() / 1000; F[who].talkUntil = now + .5 + line.length * .06; hideB[who] = now + 2 + line.length * .07; }
function showOrder(who, m) {
  const box = $('o' + who), names = (m.acts ?? []).map(a => ACTIONS[a]).join(' ');
  const p = document.createElement('p'); p.textContent = m.ai ? '알아들음' : m.text; if (names) { const e = document.createElement('em'); e.textContent = names; p.append(e); }
  box.append(p); while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => { p.style.opacity = 0; setTimeout(() => p.remove(), 400); }, 3500);
}

/* ── 통신 ── */
let ws, me = -1, room = {}, S = { f: [{ x: -1.7, y: 0, face: 1, act: 'idle', t: 0, hp: 100, meter: 0 }, { x: 1.7, y: 0, face: -1, act: 'idle', t: 0, hp: 100, meter: 0 }], balls: [], time: 60 }, stop = 0, shake = 0, recvAt = 0;
function connect(mode) {
  $('err').textContent = ''; ws?.close();
  const sock = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  sock.onopen = () => sock.send(JSON.stringify({ t: 'join', mode, name: $('name').value.trim(), password: $('pw').value, code: $('code').value.trim() }));
  sock.onmessage = e => onMsg(JSON.parse(e.data));
  sock.onclose = () => { if (ws !== sock) return; micOff(); if (!document.body.classList.contains('lobby')) { document.body.className = 'lobby'; $('wait').hidden = $('again').hidden = true; $('banner').classList.remove('on'); $('err').textContent = '연결이 끊겼습니다. 다시 들어와 주세요.'; } };
  sock.onerror = () => { $('err').textContent = '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'; };
}
function onMsg(m) {
  if (m.t === 'error') { $('err').textContent = m.msg; return; }
  if (m.t === 'you') { me = m.side; document.body.className = 's' + me; $('talk').hidden = me < 0; $('bigcode').textContent = m.code; if (!m.solo) history.replaceState(null, '', '?room=' + m.code); if (me >= 0) $('say').focus(); }
  if (m.t === 'room') {
    const was = room; room = m;
    [0, 1].forEach(i => { $('n' + i).textContent = m.names[i] + (i === me ? ' (나)' : ''); $('w' + i).textContent = '★'.repeat(m.wins[i]); });
    $('wait').hidden = m.phase !== 'wait'; $('again').hidden = m.phase !== 'end' || me < 0;
    if (m.phase !== was.phase || m.round !== was.round) {
      if (m.phase === 'intro') banner(`${m.round}라운드`, 1500);
      if (m.phase === 'fight') { banner('싸워라', 800); snd(300, 900, .3); }
      if (m.phase === 'ko') { banner(m.winner < 0 ? '무승부' : S.f.some(f => f.hp === 0) ? 'KO' : '시간 종료', 2200); snd(500, 40, .9, 'sawtooth', .12); }
      if (m.phase === 'end') banner(m.winner < 0 ? '무승부' : `${['파이', '시그마'][m.winner]} 승리`, 0);
      if (m.phase === 'wait') $('banner').classList.remove('on');
    }
  }
  if (m.t === 'order') showOrder(m.who, m);
  if (m.t === 'say') speak(m.who, m.line);
  if (m.t === 'aierror') tip('캐릭터가 대답하지 못했습니다. 동작 지시는 그대로 통합니다.');
  if (m.t === 's') {
    S = m; recvAt = performance.now(); $('clock').textContent = m.time;
    m.f.forEach((f, i) => { const s = document.querySelector('#hud .p' + i); for (const b of s.querySelectorAll('.hp>*')) b.style.transform = `scaleX(${f.hp / 100})`; const g = s.querySelector('.meter'); g.firstChild.style.transform = `scaleX(${f.meter / 100})`; g.classList.toggle('full', f.meter >= 100); });
    for (const e of m.ev) onEvent(e);
  }
}
function onEvent(e) {
  if (e.e === 'hit') {
    const big = e.dmg >= 12; pop(e.blocked ? '막음' : String(e.dmg), e.x, e.y + .5, e.blocked ? .6 : .7 + e.dmg / 22);
    burst(e.x, e.y, e.blocked ? 4 : 8 + e.dmg, e.who); if (!e.blocked) F[1 - e.who].flash = 1;
    if (!calm) { stop = e.blocked ? .02 : .05 + e.dmg * .004; shake = Math.max(shake, e.blocked ? .04 : e.dmg * .014); }
    e.blocked ? snd(900, 500, .07, 'triangle', .12) : snd(big ? 160 : 240, 40, big ? .3 : .14, 'square', .14);
  }
  if (e.e === 'ball') snd(200, 1100, .25, 'sawtooth', .05);
  if (e.e === 'super') { banner('필살기', 600); snd(80, 1400, .5, 'sawtooth', .1); }
  if (e.e === 'clash') { burst(e.x, 1.2, 20, 3); snd(1200, 90, .3); }
  if (e.e === 'nometer' && e.who === me) tip('기가 덜 찼습니다. 때리거나 막아서 채우세요.');
}
let tipT; function tip(s) { $('tip').textContent = s; clearTimeout(tipT); tipT = setTimeout(() => { $('tip').textContent = ''; }, 2600); }
const order = (text, acts, final) => ws?.readyState === 1 && ws.send(JSON.stringify({ t: 'cmd', text, acts, final }));

/* ── 음성: 문장이 끝나길 기다리지 않고, 중간 인식 결과에서 새 동작이 보이면 바로 보낸다 ── */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec, micOn = false;
function micOff() { micOn = false; try { rec?.abort(); } catch {} $('mic').textContent = '마이크 켜기'; $('mic').setAttribute('aria-pressed', 'false'); $('say').placeholder = '점프해서 발차기!'; }
function micStart() {
  rec = new SR(); rec.lang = 'ko-KR'; rec.continuous = true; rec.interimResults = true; const fired = {};
  rec.onresult = ev => { for (let i = ev.resultIndex; i < ev.results.length; i++) {
    const r = ev.results[i], text = r[0].transcript.trim(), acts = parseCommand(text), n = fired[i] ?? 0; if (!text) continue;
    $('say').placeholder = text;
    if (acts.length > n || r.isFinal) { order(text, acts.slice(n), r.isFinal); fired[i] = Math.max(n, acts.length); }
  } };
  rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { micOff(); tip('마이크가 막혀 있습니다. 주소창에서 마이크를 허용해 주세요.'); } else if (e.error === 'audio-capture') { micOff(); tip('마이크를 찾을 수 없습니다.'); } };
  rec.onend = () => { if (micOn) setTimeout(() => micOn && micStart(), 120); };
  try { rec.start(); } catch {}
}
$('mic').onclick = () => { wake(); if (micOn) return micOff(); if (!SR) return tip('이 브라우저는 음성 인식을 지원하지 않습니다. 크롬이나 엣지를 쓰거나 글로 지시하세요.'); micOn = true; $('mic').textContent = '듣는 중'; $('mic').setAttribute('aria-pressed', 'true'); micStart(); };
$('talk').onsubmit = e => { e.preventDefault(); const v = $('say').value.trim(); if (v) order(v, parseCommand(v), true); $('say').value = ''; };

/* ── 첫 화면 ── */
$('enter').onsubmit = e => { e.preventDefault(); wake(); const mode = e.submitter?.value ?? 'create'; if (mode === 'join' && !/^\d{4}$/.test($('code').value.trim())) { $('err').textContent = '네 자리 방 번호를 입력해 주세요.'; return; } localStorage.setItem('name', $('name').value); connect(mode); };
$('name').value = localStorage.getItem('name') ?? '';
const invited = new URLSearchParams(location.search).get('room'); if (invited) { $('code').value = invited; const j = document.querySelector('[value=join]'), c = document.querySelector('[value=create]'); j.classList.remove('sub'); c.classList.add('sub'); $('enter').querySelector('.join').after($('enter').querySelector('.go')); }
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(location.href); $('copy').textContent = '복사했습니다'; } catch { $('copy').textContent = location.href; } };
$('again').onclick = () => ws.send(JSON.stringify({ t: 'rematch' }));
fetch('/config').then(r => r.json()).then(c => { $('pwbox').hidden = !c.password; $('pw').required = c.password; });
$('lobby').classList.add('ready');

/* ── 매 프레임 ── */
const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();
let prev = performance.now();
function frame(ms) {
  requestAnimationFrame(frame); let dt = Math.min(.05, (ms - prev) / 1000); prev = ms; const now = performance.now() / 1000, lobby = document.body.classList.contains('lobby');
  const age = Math.min(.1, (ms - recvAt) / 1000);
  if (stop > 0) { stop -= dt; dt *= .05; }
  F.forEach((f, i) => f.update({ ...S.f[i], t: S.f[i].t + Math.max(0, age), win: (room.phase === 'ko' || room.phase === 'end') && room.winner === i && S.f[i].act === 'idle' }, now, dt));
  const seen = new Set();
  for (const b of S.balls) { seen.add(b.id); let m = balls.get(b.id); if (!m) { m = inked(ballGeo, toon(b.who ? 0xe6007e : 0x00a3e0), .06); m.position.set(b.x, 1.3, 0); scene.add(m); balls.set(b.id, m); } m.position.x += (b.x - m.position.x) * (1 - Math.exp(-25 * dt)); m.rotation.x += dt * 14; m.scale.setScalar(1 + Math.sin(now * 40) * .12); }
  for (const [id, m] of balls) if (!seen.has(id)) { scene.remove(m); balls.delete(id); }
  for (let i = bits.length; i--;) { const b = bits[i]; b.life -= dt; b.v.y -= 16 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += dt * 12; if (b.life <= 0) { scene.remove(b.m); bits.splice(i, 1); } }
  const [a, b] = F.map(f => f.root.position), gap = Math.abs(a.x - b.x), mid = (a.x + b.x) / 2, high = Math.max(a.y, b.y), k = 1 - Math.exp(-5 * dt);
  const wide = gap + 3.4, dist = Math.max(6.6 + high * 2, wide / 2 / Math.tan(19 * Math.PI / 180) / camera.aspect);
  shake *= Math.exp(-9 * dt); const sx = (Math.random() - .5) * shake, sy = (Math.random() - .5) * shake;
  const goal = lobby ? new THREE.Vector3(innerWidth > 700 ? 2.5 : 0, 2.1, Math.max(9.5, 11 / camera.aspect)) : new THREE.Vector3(mid * .8, 1.9 + dist * .06 + high * .4, dist);
  camera.position.lerp(goal, k); camAt.lerp(new THREE.Vector3(lobby ? (innerWidth > 700 ? 2.5 : 0) : mid, lobby ? 1.9 : 1.45 + high * .45, 0), k); camera.lookAt(camAt.x + sx, camAt.y + sy, 0); camera.position.x += sx;
  if (!lobby) [0, 1].forEach(i => { const el = $('b' + i); if (el.hidden) return; if (now > hideB[i]) { el.hidden = true; return; }
    const [px, py] = project(F[i].root.position.x, F[i].root.position.y + 2.45), w = el.offsetWidth, h = el.offsetHeight, half = innerWidth / 2;
    const left = F[i].root.position.x <= F[1 - i].root.position.x; let x = px - w * (left ? .8 : .2); x = left ? Math.min(x, half - w - 4) : Math.max(x, half + 4); x = Math.max(8, Math.min(innerWidth - w - 8, x));
    el.style.transform = `translate(${x}px,${Math.max(92, py - h - 8)}px)`; el.style.setProperty('--tail', Math.max(22, Math.min(w - 22, px - x)) + 'px'); });
  renderer.render(scene, camera);
}
camera.position.set(2.5, 2.1, 11); camAt.set(2.5, 1.9, 0); requestAnimationFrame(frame);
