import { Admin } from './admin/admin';

export function App() {
  return location.pathname.startsWith('/admin') ? <Admin /> : <main>more</main>;
}
