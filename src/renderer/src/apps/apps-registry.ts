import { ComponentType, lazy, LazyExoticComponent } from 'react';
import { Icon, PersonArmsUp } from 'react-bootstrap-icons';

export interface SuiteApp {
  id: string;
  name: string;
  description: string;
  route: string;
  icon: Icon;
  component: LazyExoticComponent<ComponentType>;
}

// Every application of the suite lives in its own folder under `apps/` and is registered here.
// The landing page lists them and App.tsx renders the one matching the current route.
export const SUITE_APPS: SuiteApp[] = [
  {
    id: 'gesture-drawing',
    name: 'Gestures',
    description: 'Practice gesture drawing with timed sessions using your own reference images.',
    route: '/gesture-drawing',
    icon: PersonArmsUp,
    component: lazy(() => import('./gesture-drawing/GestureDrawingApp')),
  },
];

export const findAppByRoute = (route: string): SuiteApp | undefined =>
  SUITE_APPS.find((app) => app.route === route);
