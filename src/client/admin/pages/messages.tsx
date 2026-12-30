import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { MessageTable } from '../components/message-table';
import { useMessages } from '../hooks/use-messages';

const MAX_LENGTH = 100;

// 현재 시각 (YYYY-MM-DDTHH:mm)
const nowForInput = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function Messages() {
  const list = useMessages();
  const [content, setContent] = useState('');
  const [defaultTime, setDefaultTime] = useState(nowForInput);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const length = [...content.trim()].length;

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const createdAt = String(new FormData(form).get('createdAt'));
    setSaving(true);
    const result = await api('/api/admin/messages', 'POST', {
      content,
      createdAt: new Date(createdAt).getTime() / 1000,
    });
    setFormError(result.error);
    if (!result.error) {
      setContent('');
      form.reset();
      setDefaultTime(nowForInput());
      list.goTo(1);
    }
    setSaving(false);
  };

  return (
    <>
      <h1>운영자 메시지 등록</h1>
      <form onSubmit={save}>
        <input
          type="datetime-local"
          name="createdAt"
          aria-label="등록일시"
          max="9999-12-31T23:59"
          required
          defaultValue={defaultTime}
        />
        <textarea
          rows={3}
          value={content}
          aria-label="메시지 내용"
          placeholder="사용자에게 도착할 메시지를 적어 주세요"
          onChange={(event) => setContent(event.target.value)}
        />
        <div>
          <span>
            {length} / {MAX_LENGTH}자
          </span>
          <button type="submit" className="primary" disabled={saving || length === 0 || length > MAX_LENGTH}>
            {saving ? '등록 중' : '등록하기'}
          </button>
        </div>
        {formError && <p role="alert">{formError}</p>}
      </form>
      <h2>등록한 메시지</h2>
      <MessageTable list={list} />
    </>
  );
}
