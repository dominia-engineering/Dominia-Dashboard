import { Navigate, Route, Routes } from 'react-router-dom';
import { SettingPage } from './SettingPage';
import { SettingsPage } from './SettingsPage';

/** The pages under /app-config. */
export default function AppConfigFeature() {
  return (
    <Routes>
      <Route index element={<SettingsPage />} />
      <Route path=":key" element={<SettingPage />} />
      <Route path="*" element={<Navigate to="/app-config" replace />} />
    </Routes>
  );
}
