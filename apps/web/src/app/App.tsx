import { Route, Routes } from 'react-router';
import { PAGE_TITLE_STYLE, PageMain } from '../components/PageMain';
import { css } from '../lib/css';
import { GradePage } from '../pages/grade/GradePage';
import { OverviewPage } from '../pages/overview/OverviewPage';
import { SettingsPage } from '../pages/settings/SettingsPage';
import { AppLayout } from './AppLayout';

/** Screen that only has its heading so far; replaced as each module lands. */
function TitleOnlyPage({ title }: { title: string }) {
  return (
    <PageMain>
      <header>
        <h1 style={css(PAGE_TITLE_STYLE)}>{title}</h1>
      </header>
    </PageMain>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<OverviewPage />} />
        <Route path="agents" element={<TitleOnlyPage title="Agent & phase" />} />
        <Route path="tasks" element={<TitleOnlyPage title="Việc cá nhân & Plan" />} />
        <Route path="grade" element={<GradePage />} />
        <Route path="meetings" element={<TitleOnlyPage title="Lịch họp" />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<TitleOnlyPage title="Không tìm thấy trang" />} />
      </Route>
    </Routes>
  );
}
