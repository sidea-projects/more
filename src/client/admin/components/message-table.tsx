import { formatTime } from '../format';
import type { AdminMessage, useMessages } from '../hooks/use-messages';
import { LoadStatus, Status } from './status';

export function MessageTable({ list, all }: { list: ReturnType<typeof useMessages>; all?: boolean }) {
  const { data, error, setHidden, remove, goTo } = list;

  const confirmRemove = (message: AdminMessage) => {
    const question = '이 메시지를 삭제할까요? 이미 받은 사람에게서도 사라지고, 되돌릴 수 없어요.';
    if (confirm(`${question}\n\n${message.content}`)) remove(message.id);
  };

  return (
    <>
      <LoadStatus error={error} loading={!data} />
      {data &&
        (data.messages.length ? (
          <table>
            <thead>
              <tr>
                <th scope="col">내용</th>
                {all && (
                  <th scope="col" className="author">
                    작성자
                  </th>
                )}
                <th scope="col" className="date">
                  등록일시
                </th>
                {all && (
                  <th scope="col" className="status">
                    상태
                  </th>
                )}
                <th scope="col">관리</th>
              </tr>
            </thead>
            <tbody>
              {data.messages.map((m) => (
                <tr key={m.id}>
                  <td>{m.content}</td>
                  {all && <td>{m.by_operator ? '운영자' : '사용자'}</td>}
                  <td>{formatTime(m.created_at)}</td>
                  {all && (
                    <td>
                      <Status hidden={!!m.hidden_at} />
                    </td>
                  )}
                  <td>
                    {m.by_operator ? (
                      <button type="button" className="danger" onClick={() => confirmRemove(m)}>
                        삭제
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={m.hidden_at ? undefined : 'danger'}
                        onClick={() => setHidden(m.id, !m.hidden_at)}
                      >
                        {m.hidden_at ? '복구' : '숨기기'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>아직 메시지가 없어요</p>
        ))}
      {data && data.totalPages > 1 && (
        <nav className="pagination" aria-label="메시지 페이지">
          <button type="button" disabled={data.page <= 1} onClick={() => goTo(data.page - 1)}>
            이전
          </button>
          <span>
            {data.page} / {data.totalPages}
          </span>
          <button type="button" disabled={data.page >= data.totalPages} onClick={() => goTo(data.page + 1)}>
            다음
          </button>
        </nav>
      )}
    </>
  );
}
