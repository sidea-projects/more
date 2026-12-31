type Props = { data: { page: number; totalPages: number } | null; goTo: (page: number) => void };

export function Pagination({ data, goTo }: Props) {
  if (!data || data.totalPages <= 1) return null;
  const { page, totalPages } = data;
  return (
    <nav className="pagination" aria-label="페이지">
      <button type="button" disabled={page <= 1} onClick={() => goTo(page - 1)}>
        이전
      </button>
      <span>
        {page} / {totalPages}
      </span>
      <button type="button" disabled={page >= totalPages} onClick={() => goTo(page + 1)}>
        다음
      </button>
    </nav>
  );
}
