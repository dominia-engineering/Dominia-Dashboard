import { hasCode } from '../../shared/api-error';
import { EmptyMessage, ErrorMessage } from '../../shared/ui/StateMessage';

export function PersonProblem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (hasCode(error, 'not-found')) {
    return <EmptyMessage title="Not on the team" why="This person was removed, or the address is wrong." />;
  }
  return <ErrorMessage what="This person did not load" changed="Nothing changed." onRetry={onRetry} />;
}
