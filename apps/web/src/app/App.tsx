import { Route, Routes } from 'react-router';
import { PAGE_TITLE_STYLE, PageMain } from '../components/PageMain';
import { css } from '../lib/css';
import { GradePage } from '../pages/grade/GradePage';
import { JiraPage } from '../pages/jira/JiraPage';
import { OverviewPage } from '../pages/overview/OverviewPage';
import { AgentsPage } from '../pages/agents/AgentsPage';
import { useRunningPhases } from '../pages/agents/use-agent-runs';
import { MeetingsPage } from '../pages/meetings/MeetingsPage';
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

/** The frame with the live number of running phases next to "Agent & phase". */
function Layout() {
  return <AppLayout runningCount={useRunningPhases()} />;
}

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<OverviewPage />} />
        <Route path="agents" element={<AgentsPage />} />
        <Route path="tasks" element={<TasksPage />} />
        <Route path="grade" element={<GradePage />} />
        <Route path="jira" element={<JiraPage />} />
        <Route path="meetings" element={<MeetingsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<TitleOnlyPage title="Không tìm thấy trang" />} />
      </Route>
    </Routes>
  );
}
