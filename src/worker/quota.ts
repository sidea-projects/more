const BASE_RECEIVES = 1;
const MAX_RECEIVES = 3;

const DAY = 24 * 60 * 60;
const KST_OFFSET = 9 * 60 * 60;

export function kstToday(nowMs: number) {
  const day = Math.floor((nowMs / 1000 + KST_OFFSET) / DAY);
  return {
    date: new Date(day * DAY * 1000).toISOString().slice(0, 10),
    start: day * DAY - KST_OFFSET,
  };
}

// SQL의 빈칸(?1~?3)에 bind()로 넣을 값: 사용자 ID, 오늘 시작 시각(유닉스 초), 오늘 날짜(YYYY-MM-DD)
export const REMAINING_SQL = `min(${MAX_RECEIVES}, ${BASE_RECEIVES} + (
    SELECT count(*) FROM messages
    WHERE author_id = ?1 AND created_at >= ?2 AND created_at < ?2 + ${DAY}
  )) - (
    SELECT count(*) FROM deliveries WHERE receiver_id = ?1 AND delivered_on = ?3
  )`;

export async function remainingReceives(db: D1Database, userId: string, today: ReturnType<typeof kstToday>) {
  const row = await db
    .prepare(`SELECT ${REMAINING_SQL} AS remaining`)
    .bind(userId, today.start, today.date)
    .first<{ remaining: number }>();
  return Math.max(0, row?.remaining ?? 0);
}
