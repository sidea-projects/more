import { useEffect, useState } from 'react';
import { api } from '../api';

export function useList<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    // 늦게 온 이전 응답은 버린다
    let stale = false;
    api<T>(path).then((result) => {
      if (stale) return;
      if (result.data) setData(result.data);
      setError(result.error);
    });
    return () => {
      stale = true;
    };
  }, [path, version]);

  const send = async (id: number, method: string, body?: unknown) => {
    const result = await api(`/api/admin/messages/${id}`, method, body);
    if (result.error) setError(result.error);
    else reload();
  };
  const setHidden = (id: number, hidden: boolean, reviewedAt?: number) => send(id, 'PATCH', { hidden, reviewedAt });
  const remove = (id: number) => send(id, 'DELETE');

  return { data, error, setHidden, remove, reload };
}
