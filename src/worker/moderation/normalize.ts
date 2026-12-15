import { assemble } from 'es-hangul';

// "시.발" → "시발", "ㅅ ㅂ" → "ㅅㅂ", "ㅅㅣㅂㅏㄹ" → "시발"
export function toHangul(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[^가-힣ㄱ-ㅣ]/g, '')
    .replace(/[ㄱ-ㅣ]+/g, (run) => {
      try {
        return assemble([...run]);
      } catch {
        return run;
      }
    });
}

// "TL QKF", "ＴＬＱＫＦ" → "tlqkf"
export function toLatin(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}
