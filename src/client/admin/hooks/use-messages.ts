import { useState } from 'react';
import { useList } from './use-list';

export type AdminMessage = {
  id: number;
  content: string;
  hidden_at: number | null;
  created_at: number;
  by_operator: number;
};

export function useMessages(all = false) {
  const [page, setPage] = useState(1);
  const list = useList<{ messages: AdminMessage[]; page: number; totalPages: number }>(
    `/api/admin/messages?page=${page}${all ? '&all=1' : ''}`,
  );
  const goTo = (next: number) => {
    setPage(next);
    list.reload();
  };
  return { ...list, goTo };
}
