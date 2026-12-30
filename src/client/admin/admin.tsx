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
  const current = location.pathname.replace(/\/$/, '');
  return (
    <div className="admin">
      <aside>
        <p>모레 운영자</p>
        <nav aria-label="운영자 메뉴">
          {MENU.map((item) => (
            <a key={item.path} href={item.path} aria-current={current === item.path ? 'page' : undefined}>
              {item.label}
            </a>
          ))}
        </nav>
        <a href="/cdn-cgi/access/logout">로그아웃</a>
      </aside>
      <main>{(MENU.find((item) => item.path === current) ?? MENU[1]).page}</main>
    </div>
  );
}
