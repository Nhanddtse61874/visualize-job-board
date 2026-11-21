import { Route, Routes } from 'react-router';
import { PAGE_TITLE_STYLE, PageMain } from '../components/PageMain';
import { css } from '../lib/css';
import { OverviewPage } from '../pages/overview/OverviewPage';
import { SettingsPage } from '../pages/settings/SettingsPage';
import { TasksPage } from '../pages/tasks/TasksPage';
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
        <Route path="tasks" element={<TasksPage />} />
        <Route path="grade" element={<TitleOnlyPage title="Grade roles" />} />
        <Route path="meetings" element={<TitleOnlyPage title="Lịch họp" />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<TitleOnlyPage title="Không tìm thấy trang" />} />
      </Route>
    </Routes>
  );
}
