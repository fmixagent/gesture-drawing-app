import { Suspense } from 'react';
import { findAppByRoute } from './apps/apps-registry';
import LandingPage from './landing/LandingPage';
import useHashRoute from './shared/hooks/use-hash-route';

function App(): React.JSX.Element {
  const route = useHashRoute();
  const suiteApp = findAppByRoute(route);

  // Unknown routes fall back to the landing page
  if (!suiteApp) return <LandingPage />;

  const SuiteAppComponent = suiteApp.component;
  return (
    <Suspense fallback={<div className="h-dvh w-dvw bg-gray-800" />}>
      <SuiteAppComponent />
    </Suspense>
  );
}

export default App;
