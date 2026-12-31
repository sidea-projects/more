import { Navigate, NavLink, Route, Routes } from 'react-router';
import './admin.css';
import { AllMessages } from './pages/all-messages';
import { Messages } from './pages/messages';
import { Reports } from './pages/reports';

const MENU = [
  { path: '/admin/all-messages', label: '전체 메시지', page: <AllMessages /> },
  { path: '/admin', label: '신고 관리', page: <Reports /> },
  { path: '/admin/messages', label: '운영자 메시지 등록', page: <Messages /> },
];

export function Admin() {
  return (
    <div className="admin">
      <aside>
        <p>모레 운영자</p>
        <nav aria-label="운영자 메뉴">
          {MENU.map((item) => (
            <NavLink key={item.path} to={item.path} end>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <a href="/cdn-cgi/access/logout" title="로그아웃" aria-label="로그아웃">
          <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9" />
          </svg>
        </a>
      </aside>
      <main>
        <Routes>
          {MENU.map((item) => (
            <Route key={item.path} path={item.path} element={item.page} />
          ))}
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </main>
    </div>
  );
}
