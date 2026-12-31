import { lazy, Suspense } from 'react';

const Admin = lazy(() => import('./admin/admin').then((module) => ({ default: module.Admin })));

export function App() {
  if (!location.pathname.startsWith('/admin')) return <main>more</main>;
  return (
    <Suspense>
      <Admin />
    </Suspense>
  );
}
