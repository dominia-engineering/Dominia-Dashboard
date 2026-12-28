import { useRef, useState, type FormEvent } from 'react';
import { messageFor, type Message } from './messages';

/** Runs a sign-in form: one submit at a time, and a plain message when the backend refuses. */
export function useSubmit(send: () => Promise<void>) {
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setMessage(null);
    try {
      await send();
    } catch (error) {
      setMessage(messageFor(error));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return { message, busy, onSubmit };
}
