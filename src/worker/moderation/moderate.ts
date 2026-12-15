import { toHangul, toLatin } from './normalize.ts';
import { allowed, profanity, selfHarm } from './words.ts';

export type ModerationReason = 'self_harm' | 'personal_info' | 'profanity';
type ModerationResult = { ok: true } | { ok: false; reason: ModerationReason };

// 허용어를 가린 자리. 한글이 아니라서 앞뒤 글자와 이어 붙지 않는다
const MASK = '|';
// 가운뎃손가락 욕. 'ㅗ'는 홀로 남은 모음일 때만 ("ㅎㅗ"는 "호"로 조합된다)
const RUDE_SYMBOLS = /[凸🖕]/u;

const PHONE = /01[016789]\d{7,8}/;
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z0-9.-]+/;
const URL_LIKE = /https?:|www\.|\.(com|net|org|kr|io|me|ly|gg|co|link|site|xyz|kakao)\b|닷컴/;
const SNS_HANDLE = /(^|\s)@[a-z0-9_.]{3,}/;
const CONTACT_ID =
  /(카톡|카카오톡|카카오|인스타|텔레그램|텔레|디스코드|디코|라인|틱톡)\s*(아이디|아디|id)?\s*[:：]?\s*[a-z0-9_.]{4,}/;
const CONTACT_WORDS = /오픈채팅|오픈톡|오픈카톡|갠톡|개인톡|번호줄게|번호알려|디엠줘|디엠주세요/;

function maskAllowed(hangul: string): string {
  return allowed.reduce((text, word) => text.replaceAll(word, MASK), hangul);
}

function hasProfanity(text: string): boolean {
  return profanity.some((word) => text.includes(word));
}

function hasPersonalInfo(text: string, hangul: string): boolean {
  const lower = text.normalize('NFKC').toLowerCase();
  const digits = lower.replace(/[\s\-.()]/g, '');
  return (
    PHONE.test(digits) ||
    EMAIL.test(lower) ||
    URL_LIKE.test(lower) ||
    SNS_HANDLE.test(lower) ||
    CONTACT_ID.test(lower) ||
    CONTACT_WORDS.test(hangul)
  );
}

// 자해 표현은 109 안내가 필요해 가장 먼저 본다
export function moderate(text: string): ModerationResult {
  const hangul = maskAllowed(toHangul(text));

  if (selfHarm.some((word) => hangul.includes(word))) return { ok: false, reason: 'self_harm' };
  if (hasPersonalInfo(text, hangul)) return { ok: false, reason: 'personal_info' };
  if (RUDE_SYMBOLS.test(text) || hangul.includes('ㅗ') || hasProfanity(hangul) || hasProfanity(toLatin(text))) {
    return { ok: false, reason: 'profanity' };
  }
  return { ok: true };
}
