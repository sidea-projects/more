const EYE = 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0';

// title이 마우스를 올렸을 때와 화면 낭독기에 상태 이름을 알려 준다
export const Status = ({ hidden }: { hidden: boolean }) => (
  <svg className="icon" viewBox="0 0 24 24" role="img">
    <title>{hidden ? '숨김' : '노출 중'}</title>
    <path d={hidden ? `${EYE} M4 4l16 16` : EYE} />
  </svg>
);

export const LoadStatus = ({ error, loading }: { error: string; loading: boolean }) =>
  error ? <p role="alert">{error}</p> : loading && <p>불러오는 중</p>;
