import { VisuallyHidden } from '../../shared/ui/Layout';
import { useLoad } from '../../shared/use-load';
import * as api from './api';
import { isForYou } from './wording';

/** For the menu: how many requests wait for this person. Nothing while loading, and never 0. */
export default function WaitingCount() {
  const requests = useLoad(api.listRequests, api.onRequestsChange);
  if (requests.status !== 'ready') return null;
  const count = requests.data.filter(isForYou).length;
  if (count === 0) return null;
  return (
    <span>
      {count}
      <VisuallyHidden> for you to decide</VisuallyHidden>
    </span>
  );
}
