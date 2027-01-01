import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { Shell } from './components/admin/Shell';
import { Protected } from './components/admin/Protected';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { lazy, Suspense } from 'react';
import { Loading } from './components/admin/kit';

// Each page loads when it's first opened, so signing in stays quick.
// What each page and its parts are for: components/admin/pages.ts.
const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const People = page(() => import('./pages/People'), 'People');
const UserDetail = page(() => import('./pages/UserDetail'), 'UserDetail');
const Creators = page(() => import('./pages/Creators'), 'Creators');
const Creator = page(() => import('./pages/Creators'), 'Creator');
const Messages = page(() => import('./pages/Messages'), 'Messages');
const Notifications = page(() => import('./pages/Notifications'), 'Notifications');
const Plans = page(() => import('./pages/Plans'), 'Plans');
const Credits = page(() => import('./pages/Credits'), 'Credits');
const Money = page(() => import('./pages/Money'), 'Money');
const Agent = page(() => import('./pages/Agent'), 'Agent');
const AgentJob = page(() => import('./pages/AgentJob'), 'AgentJob');
const Interviews = page(() => import('./pages/Interviews'), 'Interviews');
const InterviewDetail = page(() => import('./pages/InterviewDetail'), 'InterviewDetail');
const Activity = page(() => import('./pages/Activity'), 'Activity');
const Sales = page(() => import('./pages/Sales'), 'Sales');
const SalesMailbox = page(() => import('./pages/SalesMailbox'), 'SalesMailbox');
const Security = page(() => import('./pages/Security'), 'Security');

/**
 * Pages that are now a part of another one. A bookmark or an old link still
 * opens the right thing. "Usage per person" is gone: everyone's own page
 * shows it, under "Usage".
 */
const MOVED: Record<string, string> = {
  'hrList': '/users',
  'limits': '/users',
  'subscriptions': '/users?tab=plans',
  'sign-ins': '/users?tab=signins',
  'support': '/messages',
  'feedback': '/messages?tab=feedback',
  'hiring-needs': '/messages?tab=needs',
  'plan-limits': '/plans?tab=limits',
  'features': '/plans?tab=features',
  'referrals': '/credits?tab=invites',
  'payments': '/money',
  'spend': '/money?tab=costs',
  'nylas': '/activity?tab=mailboxes',
};

/** Old links (/hr/<id>) still open the person's page. */
function OldUserLink() {
  const { id } = useParams();
  return <Navigate to={`/users/${id}`} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/login" element={<Login />} />

        {/* Protected routes */}
        <Route path="/" element={<Protected><Shell /></Protected>}>
          <Route index element={<Dashboard />} />
          <Route path="users" element={<People />} />
          <Route path="users/:id" element={<UserDetail />} />
          <Route path="creators" element={<Creators />} />
          <Route path="creators/:code" element={<Creator />} />
          <Route path="messages" element={<Messages />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="plans" element={<Plans />} />
          <Route path="credits" element={<Credits />} />
          <Route path="money" element={<Money />} />
          <Route path="agent" element={<Agent />} />
          <Route path="agent/:id" element={<AgentJob />} />
          <Route path="interviews" element={<Interviews />} />
          <Route path="interviews/:id" element={<InterviewDetail />} />
          <Route path="activity" element={<Activity />} />
          <Route path="security" element={<Security />} />
          <Route path="sales" element={<Sales />} />
          <Route path="sales-mailbox" element={<SalesMailbox />} />
          {Object.entries(MOVED).map(([from, to]) => (
            <Route key={from} path={from} element={<Navigate to={to} replace />} />
          ))}
          <Route path="hr/:id" element={<OldUserLink />} />
        </Route>

        {/* Any other address: Home (Protected sends you to sign in first if needed) */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
