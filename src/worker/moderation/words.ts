import badwords from 'badwords-ko/src/badwords.ko.config.json' with { type: 'json' };
import { convertHangulToQwerty } from 'es-hangul';
import wordlist from './wordlist.json' with { type: 'json' };
import { toHangul, toLatin } from './normalize.ts';

// 짧은 단어는 일상 단어 안에 섞여 나오기 쉽다
const MIN_HANGUL_LENGTH = 2;
const MIN_LATIN_LENGTH = 4;
const HANGUL_ONLY = /^[가-힣ㄱ-ㅣ0-9\s!-/:-@[-`{-~]+$/;
const LATIN_ONLY = /^[a-zA-Z\s]+$/;

const words = new Set<string>();

// 직접 넣은 단어(wordlist.json)는 한 글자도 막는다
function add(raw: string, checkLength = true) {
  const word = raw.normalize('NFC').trim();
  if (LATIN_ONLY.test(word)) {
    const latin = toLatin(word);
    if (!checkLength || latin.length >= MIN_LATIN_LENGTH) words.add(latin);
    return;
  }
  // "10버지"처럼 숫자가 소리를 대신한 항목은 정규화하면 일상 단어가 된다
  if (!HANGUL_ONLY.test(word) || /^\d|\d$/.test(word)) return;
  const hangul = toHangul(word);
  if (!checkLength || hangul.length >= MIN_HANGUL_LENGTH) words.add(hangul);
}

for (const word of badwords.badWords) add(word);
for (const word of wordlist.add) add(word, false);
for (const prefix of wordlist.combine.prefixes) {
  for (const suffix of wordlist.combine.suffixes) add(prefix + suffix, false);
}
// 영문 자판으로 친 한글 욕설("tlqkf")도 잡는다
for (const word of [...words]) {
  if (!/[가-힣ㄱ-ㅣ]/.test(word)) continue;
  const qwerty = convertHangulToQwerty(word).toLowerCase();
  if (qwerty.length >= MIN_LATIN_LENGTH) words.add(qwerty);
}

export const profanity = [...words];
export const allowed = wordlist.allowed.map(toHangul);
export const selfHarm = wordlist.selfHarm.map(toHangul);
