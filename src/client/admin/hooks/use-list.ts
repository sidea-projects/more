import { useEffect, useState } from 'react';
import { api } from '../api';

// path는 물음표까지 포함한 주소 (예: /api/admin/reports?hidden=1)
export function useList<T>(path: string) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<(T & { page: number; totalPages: number }) | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  const reload = () => setVersion((v) => v + 1);
  const goTo = (next: number) => {
    setPage(next);
    reload();
  };

  useEffect(() => {
    // 늦게 온 이전 응답은 버린다
    let stale = false;
    api<T & { page: number; totalPages: number }>(`${path}&page=${page}`).then((result) => {
      if (stale) return;
      if (result.data) setData(result.data);
      setError(result.error);
    });
    return () => {
      stale = true;
    };
  }, [path, page, version]);

  const send = async (id: number, method: string, body?: unknown) => {
    const result = await api(`/api/admin/messages/${id}`, method, body);
    if (result.error) setError(result.error);
    else reload();
  };
  const setHidden = (id: number, hidden: boolean, reviewedAt?: number) => send(id, 'PATCH', { hidden, reviewedAt });
  const markReviewed = (id: number, reviewedAt: number) => send(id, 'PATCH', { reviewedAt });
  const remove = (id: number) => send(id, 'DELETE');

  return { data, error, setHidden, markReviewed, remove, goTo };
}
