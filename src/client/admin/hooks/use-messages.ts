import { useList } from './use-list';

export type AdminMessage = {
  id: number;
  content: string;
  hidden_at: number | null;
  created_at: number;
  by_operator: number;
};

export const useMessages = (all = false) =>
  useList<{ messages: AdminMessage[] }>(`/api/admin/messages?all=${all ? 1 : 0}`);
