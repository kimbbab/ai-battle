// 캐릭터의 두뇌: 지시를 듣고 대사를 치고, 애매한 지시는 동작으로 바꾼다.
import Anthropic from '@anthropic-ai/sdk';
import { ACTIONS } from './shared/commands.js';
const apiKey = process.env.MATHLABS_ANTHROPIC_KEY || process.env.ANTHROPIC_API_KEY;
const client = apiKey && new Anthropic({ apiKey, baseURL: 'https://api.anthropic.com', timeout: 15_000, maxRetries: 1 });
export const hasBrain = !!client;

const PERSONA = [
  '파이(π). 끝없이 이어지는 소수처럼 말이 많고 허세가 심한 열혈 파이터. "내 공격은 끝이 없다" 식의 원주율·원 농담을 한다. 반말.',
  '시그마(Σ). 모든 것을 합산하고 계산하는 냉정한 파이터. 차분하게 비꼬며 합계·급수 농담을 한다. 존댓말.',
];
const system = who => `너는 3D 대전 액션 게임의 캐릭터다. ${PERSONA[who]}
코치(플레이어)가 말로 내리는 지시를 듣고 싸운다. 출력은 정확히 두 줄이다.
첫 줄: "행동: " 뒤에 동작 이름을 쉼표로 1~4개, 할 동작이 없으면 "없음".
둘째 줄: 캐릭터의 대사 한 마디. 25자 이내. 지시와 전황에 반응하고 상대를 유쾌하게 도발한다. 따옴표·이모지·설명 없이 대사만. 욕설과 비하는 하지 않는다.
쓸 수 있는 동작: ${Object.entries(ACTIONS).map(([k, v]) => `${k}(${v})`).join(', ')}.
상성: guard는 punch·kick·fireball을 막지만 sweep과 grab에 뚫린다. crouch는 punch·kick·fireball을 피한다. super는 기 100이 필요하다.
"이미 실행함"이라고 표시된 지시는 행동을 "없음"으로 쓴다. 지시가 동작과 무관한 잡담이면 행동은 "없음"으로 하고 대사로만 답한다.`;

export async function think({ who, situation, onActs, onText }) {
  if (!client) return;
  let buf = '', acted = false;
  const stream = client.beta.messages.stream({
    model: 'claude-sonnet-5-6', max_tokens: 2000, output_config: { effort: 'low' },
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    system: system(who), messages: [{ role: 'user', content: situation }],
  });
  stream.on('text', d => {
    buf += d;
    const nl = buf.indexOf('\n');
    if (nl < 0) return;
    if (!acted) { acted = true; onActs((buf.slice(0, nl).match(/[a-z]+/g) ?? []).filter(a => Object.hasOwn(ACTIONS, a))); }
    const line = buf.slice(nl + 1).trim().replace(/^대사\s*:\s*/, '').slice(0, 70);
    if (line) onText(line);
  });
  await stream.finalMessage();
}
