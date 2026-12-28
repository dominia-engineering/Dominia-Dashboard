import { Route, Routes } from 'react-router-dom';
import { AuthProvider, JoinPage, SignInPage } from '../features/auth';
import type { Feature } from './feature';
import { StaffArea } from './StaffArea';

export function App({ features }: { features: readonly Feature[] }) {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/join/:token" element={<JoinPage />} />
        <Route path="*" element={<StaffArea features={features} />} />
      </Routes>
    </AuthProvider>
  );
}
