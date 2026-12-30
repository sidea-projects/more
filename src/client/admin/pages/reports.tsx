import { useState } from 'react';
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
  const { data, error, setHidden } = useList<{ reports: Report[] }>('/api/admin/reports');
  const [hiddenOnly, setHiddenOnly] = useState(false);
  const reports = data?.reports ?? [];
  const hidden = reports.filter((r) => r.hidden_at);
  const visible = hiddenOnly ? hidden : reports;

  return (
    <>
      <h1>신고 관리</h1>
      <div role="tablist" aria-label="신고 필터">
        <button type="button" role="tab" aria-selected={!hiddenOnly} onClick={() => setHiddenOnly(false)}>
          전체 {reports.length}
        </button>
        <button type="button" role="tab" aria-selected={hiddenOnly} onClick={() => setHiddenOnly(true)}>
          숨김 {hidden.length}
        </button>
      </div>
      <LoadStatus error={error} loading={!data} />
      {data &&
        (visible.length ? (
          <table>
            <thead>
              <tr>
                <th scope="col">내용</th>
                <th scope="col" className="count">
                  신고 수
                </th>
                <th scope="col" className="reason">
                  신고 사유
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
              {visible.map((r) => (
                <tr key={r.id}>
                  <td>{r.content}</td>
                  <td>{r.report_count}</td>
                  <td>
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
                  <td>{formatTime(r.last_reported_at)}</td>
                  <td>
                    {r.needs_review > 0 ? <span className="todo">처리 전</span> : <Status hidden={!!r.hidden_at} />}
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
                      <button type="button" onClick={() => setHidden(r.id, false, r.last_reported_at)}>
                        문제없음
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>해당하는 메시지가 없어요</p>
        ))}
    </>
  );
}
