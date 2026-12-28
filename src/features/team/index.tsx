import { Navigate, Route, Routes } from 'react-router-dom';
import { ChangeRolePage } from './ChangeRolePage';
import { InvitePage } from './InvitePage';
import { PersonPage } from './PersonPage';
import { RemoveAccessPage } from './RemoveAccessPage';
import { ResetSignInPage } from './ResetSignInPage';
import { TeamPage } from './TeamPage';

/** The pages under /team. */
export default function TeamFeature() {
  return (
    <Routes>
      <Route index element={<TeamPage />} />
      <Route path="invite" element={<InvitePage />} />
      <Route path="people/:personId" element={<PersonPage />} />
      <Route path="people/:personId/change-role" element={<ChangeRolePage />} />
      <Route path="people/:personId/reset-sign-in" element={<ResetSignInPage />} />
      <Route path="people/:personId/remove-access" element={<RemoveAccessPage />} />
      <Route path="*" element={<Navigate to="/team" replace />} />
    </Routes>
  );
}
