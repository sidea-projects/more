import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { MessageTable } from '../components/message-table';
import { useMessages } from '../hooks/use-messages';

const MAX_LENGTH = 100;

export function Messages() {
  const list = useMessages();
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const length = [...content.trim()].length;

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    const result = await api('/api/admin/messages', 'POST', { content });
    setFormError(result.error);
    if (!result.error) {
      setContent('');
      list.goTo(1);
    }
    setSaving(false);
  };

  return (
    <>
      <h1>운영자 메시지 등록</h1>
      <div className="split">
        <form onSubmit={save}>
          <h2>새 메시지</h2>
          <textarea
            rows={6}
            maxLength={MAX_LENGTH}
            value={content}
            aria-label="메시지 내용"
            placeholder="사용자에게 도착할 메시지를 적어 주세요"
            onChange={(event) => setContent(event.target.value)}
          />
          <div>
            <span>
              {length} / {MAX_LENGTH}자
            </span>
            <button type="submit" className="primary" disabled={saving || length === 0}>
              {saving ? '등록 중' : '등록하기'}
            </button>
          </div>
          {formError && <p role="alert">{formError}</p>}
        </form>
        <section>
          <h2>등록한 메시지</h2>
          <MessageTable list={list} />
        </section>
      </div>
    </>
  );
}
