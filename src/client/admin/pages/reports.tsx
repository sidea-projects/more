import { useState } from 'react';
import { Pagination } from '../components/pagination';
import { LoadStatus, Status } from '../components/status';
import { formatTime } from '../format';
import { useList } from '../hooks/use-list';

type Report = {
  id: number;
  content: string;
  hidden_at: number | null;
  needs_review: number;
  report_count: number;
  last_reported_at: number;
  details: string[];
} & Record<Reason, number>;

const REASONS = {
  offensive: '불쾌한 내용',
  spam: '스팸·광고',
  privacy: '개인정보',
  concern: '걱정되는 내용',
  other: '기타',
};
type Reason = keyof typeof REASONS;

export function Reports() {
  const [hiddenOnly, setHiddenOnly] = useState(false);
  const { data, error, setHidden, markReviewed, goTo } = useList<{
    reports: Report[];
    total: number;
    hidden: number;
    has_todo: number;
  }>(`/api/admin/reports?hidden=${hiddenOnly ? 1 : 0}`);
  const hasTodo = !!data?.has_todo;

  const select = (hidden: boolean) => {
    setHiddenOnly(hidden);
    goTo(1);
  };

  return (
    <>
      <h1>신고 관리</h1>
      <div role="tablist" aria-label="신고 필터">
        <button
          type="button"
          role="tab"
          aria-selected={!hiddenOnly}
          className={hasTodo ? 'todo' : undefined}
          title={hasTodo ? '처리 전 신고가 있어요' : undefined}
          onClick={() => select(false)}
        >
          전체 {data?.total}
        </button>
        <button type="button" role="tab" aria-selected={hiddenOnly} onClick={() => select(true)}>
          숨김 {data?.hidden}
        </button>
      </div>
      <LoadStatus error={error} loading={!data} />
      {data && (
        <table>
          <thead>
            <tr>
              <th scope="col">내용</th>
              <th scope="col" className="reason">
                신고 사유
              </th>
              <th scope="col" className="count">
                신고 수
              </th>
              <th scope="col" className="date">
                최근 신고일시
              </th>
              <th scope="col" className="status">
                상태
              </th>
              <th scope="col">관리</th>
            </tr>
          </thead>
          <tbody>
            {!data.reports.length && (
              <tr>
                <td colSpan={6} className="empty">
                  {hiddenOnly ? '숨긴 메시지가 없어요' : '아직 신고가 없어요'}
                </td>
              </tr>
            )}
            {data.reports.map((r) => (
              <tr key={r.id}>
                <td>
                  <p
                    className={r.needs_review > 0 ? 'todo' : undefined}
                    title={r.needs_review > 0 ? '처리 전' : undefined}
                  >
                    {r.content}
                  </p>
                </td>
                <td className="reason">
                  <p className="tags">
                    {(Object.keys(REASONS) as Reason[])
                      .filter((key) => r[key] > 0)
                      .sort((a, b) => r[b] - r[a])
                      .map((key) => (
                        <span key={key}>{REASONS[key]}</span>
                      ))}
                  </p>
                  {r.details.map((detail, i) => (
                    <p key={i} className="muted">
                      {detail}
                    </p>
                  ))}
                </td>
                <td className="count">{r.report_count}건</td>
                <td className="date">{formatTime(r.last_reported_at)}</td>
                <td>
                  <Status hidden={!!r.hidden_at} />
                </td>
                <td>
                  <button
                    type="button"
                    className={r.hidden_at ? undefined : 'danger'}
                    onClick={() => setHidden(r.id, !r.hidden_at, r.last_reported_at)}
                  >
                    {r.hidden_at ? '복구' : '숨기기'}
                  </button>
                  {r.needs_review > 0 && (
                    <button type="button" onClick={() => markReviewed(r.id, r.last_reported_at)}>
                      문제없음
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pagination data={data} goTo={goTo} />
    </>
  );
}
