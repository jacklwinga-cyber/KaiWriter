import {NativeSaveNotice} from './components/ui/NativeSaveNotice';
import {TravelBar} from './components/ui/TravelBar';
import {restoreLocalFonts} from './lib/customFonts';
import {useEffect} from 'react';
import {isTauri} from '@tauri-apps/api/core';
import {AppErrorBoundary} from './components/ui/AppErrorBoundary';
import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
const DashboardView = lazy(() => import('./views/DashboardView').then(m => ({default:m.DashboardView})));
const EditorView = lazy(() => import('./views/EditorView').then(m => ({default:m.EditorView})));
const LandingView = lazy(() => import('./views/LandingView').then(m => ({default:m.LandingView})));
const PresentView = lazy(() => import('./views/PresentView').then(m => ({default:m.PresentView})));
const KaiHubView = lazy(() => import('./views/KaiHubView').then(m => ({default:m.KaiHubView})));
import { isHubHost } from './lib/site';
const KaiHelp = lazy(() => import('./components/academy/KaiHelp').then(m => ({default:m.KaiHelp})));
const GuidedTour = lazy(() => import('./components/academy/GuidedTour').then(m => ({default:m.GuidedTour})));

/** Help links to a guide re-open the dashboard on that guide, even when it is already open. */
function KeyedDashboard() {
  const location = useLocation();
  return <DashboardView key={(location.state as { helpNav?: number } | null)?.helpNav ?? 'dashboard'} />;
}

function WriterRoutes() {
  return (
    <Routes>
      <Route path="/" element={isTauri()?<Navigate to="/app" replace />:<LandingView />} />
      <Route path="/hub" element={<KaiHubView />} />
      <Route path="/app" element={<KeyedDashboard />} />
      <Route path="/doc/:id" element={<EditorView />} />
      <Route path="/present/:id" element={<PresentView />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function HubRoutes() {
  return (
    <Routes>
      <Route path="/" element={<KaiHubView />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function App() {
  useEffect(()=>{void restoreLocalFonts().catch(()=>{/* Font import reports storage errors when used. */});},[]);
  const hub = isHubHost();
  return (
    <AppErrorBoundary><Suspense fallback={<p role="status">Opening KaiWriter…</p>}><Router>
      <NativeSaveNotice/>{!hub&&<TravelBar/>}{hub ? <HubRoutes /> : <><WriterRoutes /><GuidedTour /><KaiHelp /></>}
    </Router></Suspense></AppErrorBoundary>
  );
}

export default App;
