import { lazy, Suspense } from 'react';
import { BrowserRouter } from 'react-router';

const Admin = lazy(() => import('./admin/admin').then((module) => ({ default: module.Admin })));

export function App() {
  if (!location.pathname.startsWith('/admin')) return <main>more</main>;
  return (
    <BrowserRouter>
      <Suspense>
        <Admin />
      </Suspense>
    </BrowserRouter>
  );
}
