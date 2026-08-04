import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { Home } from './pages/Home';
import { HomeV2 } from './pages/HomeV2';
import { V2Chrome } from './components/V2Chrome';
import { ChannelPage } from './pages/Channel';
import { VideoPage } from './pages/Video';
import { Trends } from './pages/Trends';
import { PinsPage } from './pages/Pins';
import { DigestsPage } from './pages/Digests';
import { DigestDetailPage } from './pages/DigestDetail';
import { SustainabilityPage } from './pages/Sustainability';
import { DiscoverersPage } from './pages/Discoverers';
import { DiscovererProfilePage } from './pages/DiscovererProfile';
import { api } from './api/client';
import { GlobalPlayer } from './components/GlobalPlayer';

const SIDEBAR_KEY = 'aitrend.sidebar.collapsed';

function PvTracker() {
  const loc = useLocation();
  useEffect(() => {
    api.stats.pv(loc.pathname);
  }, [loc.pathname]);
  return null;
}

/**
 * Auto-closes the mobile drawer when the route changes (otherwise the user
 * tap-navigates and the drawer stays open over the new page).
 */
function MobileNavCloser({ isMobile, close }: { isMobile: boolean; close: () => void }) {
  const loc = useLocation();
  useEffect(() => {
    if (isMobile) close();
  }, [loc.pathname, isMobile, close]);
  return null;
}

function isMobileNow() {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
}

/**
 * Renders the standalone v2 layout at /v2 (no sidebar/header shell), otherwise
 * the normal app chrome. Kept as a location gate rather than a nested <Routes>
 * so the v2 page can own the full viewport without the descendant-routes
 * base-path gotcha.
 */
function ShellGate({ children }: { children: React.ReactNode }) {
  const loc = useLocation();
  if (loc.pathname.startsWith('/v2')) {
    // Top-level (not nested) Routes with absolute paths — no base-path gotcha.
    // Trends/Video reuse the existing page components inside the v2 chrome.
    return (
      <Routes>
        <Route path="/v2" element={<HomeV2 />} />
        <Route
          path="/v2/trends"
          element={
            <V2Chrome>
              <Trends />
            </V2Chrome>
          }
        />
        <Route
          path="/v2/video/:id"
          element={
            <V2Chrome>
              <VideoPage />
            </V2Chrome>
          }
        />
      </Routes>
    );
  }
  return <>{children}</>;
}

export default function App() {
  const [mock, setMock] = useState<{ youtube: boolean; claude: boolean; kie: boolean } | undefined>();
  const [isMobile, setIsMobile] = useState<boolean>(isMobileNow);
  // sidebarOpen is the unified flag — desktop "collapsed=false" and mobile "drawer open" use it.
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    if (isMobileNow()) return false; // drawer starts closed on mobile
    return localStorage.getItem(SIDEBAR_KEY) !== '1';
  });

  useEffect(() => {
    api
      .health()
      .then((h) => setMock(h.mock))
      .catch(() => {});
  }, []);

  // Track viewport
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => {
      const m = mq.matches;
      setIsMobile(m);
      // Going from desktop → mobile: close drawer; mobile → desktop: restore preference
      if (m) {
        setSidebarOpen(false);
      } else {
        setSidebarOpen(localStorage.getItem(SIDEBAR_KEY) !== '1');
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Persist desktop preference only — mobile drawer always defaults to closed.
  useEffect(() => {
    if (!isMobile) {
      localStorage.setItem(SIDEBAR_KEY, sidebarOpen ? '0' : '1');
    }
  }, [sidebarOpen, isMobile]);

  // Lock body scroll while the mobile drawer is open
  useEffect(() => {
    if (isMobile && sidebarOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [isMobile, sidebarOpen]);

  return (
    <BrowserRouter
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <PvTracker />
      <MobileNavCloser isMobile={isMobile} close={() => setSidebarOpen(false)} />
      <ShellGate>
      <div className="h-full flex flex-col">
        <Header
          mock={mock}
          sidebarCollapsed={!sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
        />
        <div className="flex-1 flex min-h-0 relative">
          {/* Mobile backdrop — covers everything below the header */}
          {isMobile && sidebarOpen && (
            <div
              className="md:hidden fixed inset-x-0 top-14 bottom-0 z-30 bg-black/40 backdrop-blur-[1px]"
              onClick={() => setSidebarOpen(false)}
              aria-hidden="true"
            />
          )}

          {/* Sidebar
              - Mobile: full-width pull-down menu sliding down from below the header.
                Anchored from the top-right hamburger button; we slide vertically
                so it feels like a dropdown rather than a side drawer.
              - Desktop: inline column whose width animates between 0 and 240px. */}
          <div
            className={
              isMobile
                ? `fixed top-14 left-0 right-0 z-40 max-h-[calc(100vh-3.5rem)] overflow-y-auto bg-notion-bg border-b border-notion-border shadow-xl transform transition-transform duration-200 ease-out origin-top ${
                    sidebarOpen ? 'translate-y-0' : '-translate-y-[calc(100%+3.5rem)] pointer-events-none'
                  }`
                : `shrink-0 transition-[width] duration-200 ease-out overflow-hidden ${
                    sidebarOpen ? 'w-60' : 'w-0'
                  }`
            }
          >
            <Sidebar />
          </div>

          <main className="flex-1 overflow-y-auto bg-[#FAFAF9] min-w-0">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/trends" element={<Trends />} />
              <Route path="/pins" element={<PinsPage />} />
              <Route path="/digests" element={<DigestsPage />} />
              <Route path="/digests/:id" element={<DigestDetailPage />} />
              <Route path="/sustainability" element={<SustainabilityPage />} />
              <Route path="/discoverers" element={<DiscoverersPage />} />
              <Route path="/discoverers/:userId" element={<DiscovererProfilePage />} />
              <Route path="/channel/:id" element={<ChannelPage />} />
              <Route path="/video/:id" element={<VideoPage />} />
            </Routes>
          </main>
        </div>
      </div>
      </ShellGate>
      <GlobalPlayer />
    </BrowserRouter>
  );
}
