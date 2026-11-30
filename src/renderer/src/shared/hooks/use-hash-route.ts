import { useEffect, useState } from 'react';

// Hash based routing (#/route) works the same in the PWA and in Electron, where the
// renderer is loaded from the file system with `loadFile` and path routing is not possible.

const getCurrentRoute = (): string => window.location.hash.replace(/^#/, '') || '/';

export const navigateTo = (route: string): void => {
  window.location.hash = route;
};

const useHashRoute = (): string => {
  const [route, setRoute] = useState<string>(getCurrentRoute());

  useEffect(() => {
    const onHashChange = (): void => setRoute(getCurrentRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return route;
};

export default useHashRoute;
