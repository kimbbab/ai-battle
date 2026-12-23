// 말 → 동작. 브라우저와 테스트가 같이 쓴다. AI를 기다리지 않는 즉시 반응용.
export const ACTIONS = {
  forward: '전진', back: '후퇴', jump: '점프', crouch: '앉기', guard: '막기', dodge: '회피',
  punch: '펀치', kick: '발차기', sweep: '하단차기', uppercut: '어퍼컷', grab: '잡기',
  fireball: '장풍', super: '필살기',
};
const RULES = [
  ['super', /필살기?|궁극기?|초필살|끝장\s*내|한\s*방\s*에?\s*(보내|끝내)/g],
  ['fireball', /(장풍|장품|창풍)(\s*(을\s*)?(쏴라?|발사|날려))?|파이어\s*볼|에네르기파|아도겐|하도켄|쏴라?|발사/g],
  ['uppercut', /어퍼\s*컷?|올려\s*(쳐|치기)|승룡권|턱\s*(쳐|때려|날려)/g],
  ['grab', /잡기|잡아|던져|던지기|메치기|메쳐|업어치기/g],
  ['sweep', /(하단|아래|다리|로우)\s*(발차기|차기|차|킥|걸기|걸어|공격|쓸기|쓸어)|하단|쓸어/g],
  ['kick', /발\s*차기|돌려\s*차기?|걷어\s*차|킥|퀵|하이킥|차\s*버려|차라|차기|(^|\s)차(?=$|[\s!.])/g],
  ['punch', /펀치|펀취|주먹|잽|스트레이트|훅|때려|때리|쳐라?(?=$|[\s!.])|패라|패버려/g],
  ['guard', /막아|막기|막고|막은|가드|방어/g],
  ['dodge', /피해라?(?=$|[\s!.])|피하|회피|굴러|구르기|구르고|피해서|피했다/g],
  ['crouch', /앉아|앉기|앉고|숙여|숙이|엎드려/g],
  ['jump', /점프|뛰어(?!\s*가)|뛰어올라|날아/g],
  ['back', /뒤로(\s*(가|빠져|물러나?))?|빠져|빠졌|물러|후퇴|도망|떨어져|거리\s*벌/g],
  ['forward', /앞으로(\s*가)?|전진|다가가|붙어|달려|돌진|접근|뛰어\s*가|(^|\s)가라?(?=$|[\s!.])/g],
];
const NUM = { 두: 2, 세: 3, 네: 4, 다섯: 5, 2: 2, 3: 3, 4: 4, 5: 5 };

export function parseCommand(raw) {
  const text = String(raw).slice(0, 200);
  if (/지\s*마|지\s*말|말고/.test(text)) return []; // 부정문은 AI가 해석
  const hits = [];
  for (const [act, re] of RULES)
    for (const m of text.matchAll(re)) hits.push({ act, i: m.index, end: m.index + m[0].length });
  hits.sort((a, b) => (b.end - b.i) - (a.end - a.i));
  const kept = [];
  for (const h of hits) if (!kept.some(k => h.i < k.end && k.i < h.end)) kept.push(h);
  kept.sort((a, b) => a.i - b.i);
  const out = [];
  kept.forEach((h, n) => {
    const tail = text.slice(h.end, kept[n + 1]?.i ?? text.length);
    const count = tail.match(/^\s*(두|세|네|다섯|[2-5])\s*(번|방|대)/);
    const times = count ? NUM[count[1]] : /^\s*(연타|연속|계속)/.test(tail) ? 3 : 1;
    if (h.act === 'kick' && out.at(-1) === 'crouch') { out.pop(); h.act = 'sweep'; }
    for (let k = 0; k < times; k++) out.push(h.act);
  });
  return out.slice(0, 6);
}
