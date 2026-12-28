import { FormError } from '../../shared/ui/Fields';
import type { Message } from './messages';

export function FormMessage({ message }: { message: Message | null }) {
  if (!message) return null;
  return (
    <FormError>
      <span>{message.text}</span>
      {message.next && <span>{message.next}</span>}
    </FormError>
  );
}
