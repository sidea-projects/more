export const Status = ({ hidden }: { hidden: boolean }) => <span>{hidden ? '숨김' : '노출 중'}</span>;

export const LoadStatus = ({ error, loading }: { error: string; loading: boolean }) =>
  error ? <p role="alert">{error}</p> : loading && <p>불러오는 중</p>;
