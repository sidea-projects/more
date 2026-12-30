const CONNECTION_ERROR = '연결이 끊겼거나 로그인이 풀렸어요. 새로고침해 주세요';

// 로그인이 풀리면 fetch가 실패하거나 403이 온다
export async function api<T>(path: string, method = 'GET', body?: unknown) {
  const response = await fetch(path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null);
  const data = await response?.json().catch(() => null);
  if (response?.ok) return { data: data as T, error: '' };
  return {
    data: null,
    error: !response || response.status === 403 ? CONNECTION_ERROR : (data?.message ?? '요청을 처리하지 못했어요'),
  };
}
