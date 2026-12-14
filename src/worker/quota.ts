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

export async function remainingReceives(db: D1Database, userId: string, today: ReturnType<typeof kstToday>) {
  const row = await db
    .prepare(
      `SELECT min(?4, ?5 + (
          SELECT count(*) FROM messages
          WHERE author_id = ?1 AND created_at >= ?2 AND created_at < ?2 + ?6
        )) - (
          SELECT count(*) FROM deliveries WHERE receiver_id = ?1 AND delivered_on = ?3
        ) AS remaining`,
    )
    .bind(userId, today.start, today.date, MAX_RECEIVES, BASE_RECEIVES, DAY)
    .first<{ remaining: number }>();
  return Math.max(0, row?.remaining ?? 0);
}
