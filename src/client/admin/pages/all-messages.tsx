import { MessageTable } from '../components/message-table';
import { useMessages } from '../hooks/use-messages';

export function AllMessages() {
  return (
    <>
      <h1>전체 메시지</h1>
      <MessageTable list={useMessages(true)} all />
    </>
  );
}
