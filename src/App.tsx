import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { Shell } from './components/admin/Shell';
import { Protected } from './components/admin/Protected';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { lazy, Suspense } from 'react';
import { Loading } from './components/admin/kit';

// Each page loads when it's first opened, so signing in stays quick.
const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const ActivityLogs = page(() => import('./pages/ActivityLogs'), 'ActivityLogs');
const NylasMonitor = page(() => import('./pages/NylasMonitor'), 'NylasMonitor');
const FeedbackDesk = page(() => import('./pages/FeedbackDesk'), 'FeedbackDesk');
const SupportDesk = page(() => import('./pages/FeedbackDesk'), 'SupportDesk');
const PaymentsPage = page(() => import('./pages/PaymentsPage'), 'PaymentsPage');
const LimitsPage = page(() => import('./pages/LimitsPage'), 'LimitsPage');
const Users = page(() => import('./pages/Users'), 'Users');
const UserDetail = page(() => import('./pages/UserDetail'), 'UserDetail');
const SignIns = page(() => import('./pages/SignIns'), 'SignIns');
const Plans = page(() => import('./pages/Plans'), 'Plans');
const Subscriptions = page(() => import('./pages/Subscriptions'), 'Subscriptions');
const Agent = page(() => import('./pages/Agent'), 'Agent');
const AgentJob = page(() => import('./pages/AgentJob'), 'AgentJob');
const Features = page(() => import('./pages/Features'), 'Features');
const Spend = page(() => import('./pages/Spend'), 'Spend');
const PlanLimits = page(() => import('./pages/PlanLimits'), 'PlanLimits');
const Credits = page(() => import('./pages/Credits'), 'Credits');
const Notifications = page(() => import('./pages/Notifications'), 'Notifications');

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
          <Route path="users" element={<Users />} />
          <Route path="users/:id" element={<UserDetail />} />
          <Route path="sign-ins" element={<SignIns />} />
          <Route path="plans" element={<Plans />} />
          <Route path="subscriptions" element={<Subscriptions />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="agent" element={<Agent />} />
          <Route path="agent/:id" element={<AgentJob />} />
          <Route path="activity" element={<ActivityLogs />} />
          <Route path="nylas" element={<NylasMonitor />} />
          <Route path="limits" element={<LimitsPage />} />
          <Route path="features" element={<Features />} />
          <Route path="spend" element={<Spend />} />
          <Route path="plan-limits" element={<PlanLimits />} />
          <Route path="credits" element={<Credits />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="support" element={<SupportDesk />} />
          <Route path="feedback" element={<FeedbackDesk />} />
          <Route path="hrList" element={<Navigate to="/users" replace />} />
          <Route path="hr/:id" element={<OldUserLink />} />
        </Route>

        {/* Any other address: the dashboard (Protected sends you to sign in first if needed) */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
