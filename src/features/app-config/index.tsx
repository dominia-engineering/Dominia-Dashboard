import { Navigate, Route, Routes } from 'react-router-dom';
import { SettingPage } from './SettingPage';
import { SettingsPage } from './SettingsPage';
import { TerritoriesPage } from './TerritoriesPage';

/** The pages under /app-config. */
export default function AppConfigFeature() {
  return (
    <Routes>
      <Route index element={<SettingsPage />} />
      {/* Not a setting: the key of every setting has a dot in it. */}
      <Route path="territories" element={<TerritoriesPage />} />
      <Route path=":key" element={<SettingPage />} />
      <Route path="*" element={<Navigate to="/app-config" replace />} />
    </Routes>
  );
}
