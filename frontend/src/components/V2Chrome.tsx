import { Link, useLocation } from 'react-router-dom';
import { BoltIcon } from './icons';

/**
 * Shared chrome for the v2 experience (aiword-inspired): a white top nav with
 * an indigo accent, on a light-gray canvas, all scaled with CSS `zoom` so the
 * whole thing reads ~120% larger. Every v2 page renders inside this so the
 * frame is identical across Home / Trends / Video.
 *
 * Additive only — v1 pages never mount this.
 */
export const V2_ACCENT = '#6366F1'; // indigo, matching aiword
export const V2_ZOOM = 1.2;

const NAV = [
  { to: '/v2', label: '홈' },
  { to: '/v2/trends', label: '트렌드' },
  { to: '/digests', label: '다이제스트' },
];

export function V2Chrome({ children }: { children: React.ReactNode }) {
  const loc = useLocation();
  const isActive = (to: string) =>
    to === '/v2' ? loc.pathname === '/v2' : loc.pathname.startsWith(to);

  return (
    <div style={{ zoom: V2_ZOOM }} className="min-h-full bg-[#F6F7F9]">
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-[#E6E8EC]">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center gap-5">
          <Link to="/v2" className="flex items-center gap-2 font-extrabold text-lg tracking-tight text-[#0f172a]">
            <span
              className="inline-grid place-items-center w-7 h-7 rounded-lg text-white"
              style={{ backgroundColor: V2_ACCENT }}
            >
              <BoltIcon size={16} />
            </span>
            AI 트렌드
          </Link>
          <nav className="hidden md:flex items-center gap-1 text-sm font-semibold">
            {NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  isActive(n.to)
                    ? 'text-[#0f172a] bg-[#6366F1]/10'
                    : 'text-slate-500 hover:text-[#0f172a] hover:bg-slate-100'
                }`}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link
              to="/"
              className="text-xs font-semibold text-slate-500 px-2.5 py-1.5 rounded-lg border border-[#E6E8EC] hover:bg-slate-100"
              title="기존 디자인(v1)으로 이동"
            >
              v1으로
            </Link>
          </div>
        </div>
      </header>

      {children}

      <footer className="max-w-6xl mx-auto px-6 py-10 text-sm text-slate-500 border-t border-[#E6E8EC] mt-6">
        AI 유튜브 트렌드 큐레이터 · v2 미리보기 레이아웃
      </footer>
    </div>
  );
}
