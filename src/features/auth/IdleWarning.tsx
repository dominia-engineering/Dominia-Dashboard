import { useEffect, useState } from 'react';
import { Button } from '../../shared/ui/Button';
import { Dialog } from '../../shared/ui/Dialog';
import { Actions } from '../../shared/ui/Layout';

interface IdleWarningProps {
  endsAt: number;
  onStay: () => void;
  onSignOut: () => void;
}

export function IdleWarning({ endsAt, onStay, onSignOut }: IdleWarningProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const left = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return (
    <Dialog title="Are you still there?" onCancel={onStay}>
      <p>
        You will be signed out in <strong role="timer">{left}</strong> to keep the dashboard safe. Anything you have not
        sent will be lost.
      </p>
      <Actions>
        <Button main onClick={onStay}>
          Stay signed in
        </Button>
        <Button onClick={onSignOut}>Sign out</Button>
      </Actions>
    </Dialog>
  );
}
