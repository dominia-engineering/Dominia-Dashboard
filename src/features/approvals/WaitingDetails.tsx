import { useSession } from '../../shared/session';
import { Button } from '../../shared/ui/Button';
import { FormError } from '../../shared/ui/Fields';
import { Actions, Callout, ChangePreview, Help, TooFewOwnersWarning } from '../../shared/ui/Layout';
import * as api from './api';
import styles from './approvals.module.css';
import { AskedBy } from './AskedBy';
import type { ApprovalRequest } from './types';
import { useAction } from './useAction';
import { approveLabel, effectOf } from './wording';

interface WaitingDetailsProps {
  request: ApprovalRequest;
  related: ApprovalRequest[];
  onDeciding: (deciding: boolean) => void;
}

export function WaitingDetails({ request, related, onDeciding }: WaitingDetailsProps) {
  const { person } = useSession();
  const { busy, problem, run } = useAction();
  const effect = effectOf(request);
  const approve = approveLabel(request);
  const isOwner = person.role === 'Owner';

  async function decide(action: (id: string) => Promise<void>, failed: string) {
    onDeciding(true);
    if (!(await run(() => action(request.id), failed))) onDeciding(false);
  }

  return (
    <>
      <ChangePreview oldValue={request.oldValue} newValue={request.newValue} />
      <Callout title={effect.title}>
        <Help>{effect.help}</Help>
      </Callout>
      {request.area === 'Team' && request.leavesTooFewOwners && <TooFewOwnersWarning name={request.personName} />}
      {request.action === 'remove-access' &&
        related.map((other) => (
          <Callout key={other.id} title={other.title}>
            <Help>This is also waiting. It is cancelled if you approve the removal.</Help>
          </Callout>
        ))}
      <AskedBy request={request} />
      {problem && (
        <FormError>
          <span>{problem}</span>
        </FormError>
      )}
      <Actions>
        {request.askedByYou ? (
          <>
            <span className={styles.mustWait}>{isOwner ? 'Someone else must approve this' : 'An Owner must approve this'}</span>
            <Button aria-disabled={busy} onClick={() => void decide(api.withdraw, 'Not withdrawn.')}>
              Withdraw
            </Button>
          </>
        ) : !isOwner ? (
          <span className={styles.mustWait}>An Owner must approve this</span>
        ) : request.aboutYou ? (
          <span className={styles.mustWait}>This is about you, so another Owner must decide it</span>
        ) : (
          <>
            {approve && (
              <Button main aria-disabled={busy} onClick={() => void decide(api.approve, 'Not approved.')}>
                {approve}
              </Button>
            )}
            <Button aria-disabled={busy} onClick={() => void decide(api.decline, 'Not declined.')}>
              Decline
            </Button>
          </>
        )}
      </Actions>
    </>
  );
}
