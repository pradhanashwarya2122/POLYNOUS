import ProfileSetup from './components/ProfileSetup'
import TrialWelcome from './components/TrialWelcome'
import { Toaster } from './components/ui/Toaster'
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useState, useEffect, lazy, Suspense } from 'react';
import PageTransition from './components/PageTransition';
import NotFound from './components/NotFound';
import { isDevPreview } from './devPreview';

// Lazy-loaded routes — each becomes its own chunk. The heavy WebGL pages
// (which pull in three.js) only download when the user actually opens them,
// keeping the initial bundle small.
const SettingsPage = lazy(() => import('./components/SettingsPage'))
const GraphFeatureShowcase = lazy(() => import('./components/GraphFeatureShowcase'))
const KnowledgeGraph3D = lazy(() => import('./components/KnowledgeGraph3D'))
const MemoryBank = lazy(() => import('./components/MemoryBank'))
const ResearchInterface = lazy(() => import('./components/ResearchInterface'))
const DebateInterface = lazy(() => import('./components/DebateInterface'))
const KnowledgeGraphPage = lazy(() => import('./components/KnowledgeGraphPage'))
const SemanticSearchPage = lazy(() => import('./components/SemanticSearchPage'))
const PdfLabPage = lazy(() => import('./components/PdfLabPage'))
const PolynousDashboard = lazy(() => import('./components/PolynousDashboard'))
const InfoPage = lazy(() => import('./components/InfoPage'))
const AdminDashboard = lazy(() => import('./components/AdminDashboard'))
const PolynousReport = lazy(() => import('./components/PolynousReport'))
const PolynousDebateReport = lazy(() => import('./components/PolynousDebateReport'))
const SharedReportView = lazy(() => import('./components/SharedReportView'))
const ResearchEngineV2Preview = lazy(() => import('./components/ResearchEngineV2Preview'))
const SharedGraphView = lazy(() => import('./components/SharedGraphView'))
const DiscoverPage = lazy(() => import('./components/DiscoverPage'))
const BenchmarksPage = lazy(() => import('./components/BenchmarksPage'))
const PrivacyPage = lazy(() => import('./components/StaticPages').then(m => ({ default: m.PrivacyPage })))
const TermsPage = lazy(() => import('./components/StaticPages').then(m => ({ default: m.TermsPage })))
const DocsPage = lazy(() => import('./components/StaticPages').then(m => ({ default: m.DocsPage })))

// ── Per-route document titles (fixes "every page has the same title") ──
const BASE_TITLE = 'Polynous';
const ROUTE_TITLES = {
  '/': 'Polynous — Multi-Agent AI Research Platform with Memory & Knowledge Graphs',
  '/auth': 'Sign in — Polynous',
  '/info': 'About — Polynous',
  '/docs': 'Docs — Polynous',
  '/privacy': 'Privacy — Polynous',
  '/terms': 'Terms — Polynous',
  '/settings': 'Settings — Polynous',
  '/research': 'Research — Polynous',
  '/debate': 'Debate Chamber — Polynous',
  '/graph': 'Knowledge Graph — Polynous',
  '/graph3d': '3D Knowledge Graph — Polynous',
  '/graph-lab': 'Graph Lab — Polynous',
  '/memory': 'Memory Bank — Polynous',
  '/search': 'Semantic Search — Polynous',
  '/pdf-lab': 'PDF Lab — Polynous',
  '/analytics': 'Analytics — Polynous',
  '/discover': 'Discover — Polynous',
  '/benchmarks': 'Public benchmarks — Polynous',
};

function RouteTitles() {
  const location = useLocation();
  useEffect(() => {
    const path = location.pathname.replace(/\/+$/, '') || '/';
    // NotFound sets its own title; leave unknown paths to it.
    if (ROUTE_TITLES[path]) document.title = ROUTE_TITLES[path];
    else if (path === '/auth/callback') document.title = 'Signing in — Polynous';
    else document.title = BASE_TITLE;
  }, [location.pathname]);
  // Capture ?ref=<public_id> once, stash for 30 days so the credit fires on
  // signup even if the visitor bounces and returns later.
  useEffect(() => {
    try {
      const usp = new URLSearchParams(location.search || '');
      const ref = usp.get('ref');
      if (ref && /^[\w-]{6,64}$/.test(ref)) {
        localStorage.setItem('polynous_ref', ref);
        localStorage.setItem('polynous_ref_at', String(Date.now()));
      }
      // Expire ref after 30 days.
      const at = Number(localStorage.getItem('polynous_ref_at') || 0);
      if (at && (Date.now() - at) > 30 * 24 * 60 * 60 * 1000) {
        localStorage.removeItem('polynous_ref');
        localStorage.removeItem('polynous_ref_at');
      }
    } catch (_) { /* silent */ }
  }, [location.search]);
  return null;
}

// Eager imports — the landing + auth flow that must paint immediately.
import PremiumHomepage from './components/PremiumHomepage';
import AuthPage from './components/AuthPage';
import OAuthCallback from './components/OAuthCallback';
import NavDock from './components/NavDock';
import AdminLauncher from './components/AdminLauncher';
import { API_BASE_URL } from './config';

// ═══════════════════════════════════════════════════════════════
// INITIAL AUTH STATE - Safe, non‑destructive localStorage check
// ═══════════════════════════════════════════════════════════════
const getInitialAuthState = () => {
  const token = localStorage.getItem('polynous_token')
  const userData = localStorage.getItem('polynous_user')

  if (token && userData) {
    try {
      const parsed = JSON.parse(userData)
      // Only reject guest tokens - don't clear localStorage for missing fields
      const isGuest = token.startsWith('guest_') || 
                      (parsed.email && parsed.email === 'guest@polynous.ai')
      if (!isGuest) {
        return { isLoggedIn: true, user: parsed }
      }
    } catch {
      // Only clear if JSON is completely corrupted
      localStorage.clear()
    }
  }
  return { isLoggedIn: false, user: null }
}

// ═══════════════════════════════════════════════════════════════
// LOAD USER PREFERENCES
// ═══════════════════════════════════════════════════════════════
function loadUserPreferences(userEmail) {
  const userId = userEmail || 'guest_user'
  // The endpoint is auth-gated - must send the token, or default_mode etc.
  // never populate localStorage (previously a silent 401).
  const token = localStorage.getItem('polynous_token') || window.__POLYNOUS_ACCESS_TOKEN__ || ''
  fetch(`${API_BASE_URL}/settings/preferences?user_id=${encodeURIComponent(userId)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
    .then(r => r.json())
    .then(data => {
      if (data.default_mode) localStorage.setItem('polynous_default_mode', data.default_mode)
      if (data.confidence_threshold !== undefined) localStorage.setItem('polynous_confidence_threshold', data.confidence_threshold)
      if (data.response_style) localStorage.setItem('polynous_response_style', data.response_style)
      if (data.streaming_enabled !== undefined) localStorage.setItem('polynous_streaming', data.streaming_enabled)
      if (data.auto_save !== undefined) localStorage.setItem('polynous_autosave', data.auto_save)
      if (data.theme) localStorage.setItem('polynous_theme', data.theme)
    })
    .catch(() => console.log('ℹ️ Using default preferences'))
}

// ═══════════════════════════════════════════════════════════════
// APP COMPONENT
// ═══════════════════════════════════════════════════════════════
export default function App() {
  const [initialAuth] = useState(getInitialAuthState)
  const [isLoggedIn, setIsLoggedIn] = useState(initialAuth.isLoggedIn)
  const [user, setUser] = useState(initialAuth.user)

  // ✅ NEW: Controls whether ProfileSetup is shown
  const [needsProfileSetup, setNeedsProfileSetup] = useState(false)
  // One-time premium free-trial welcome, shown right after a new user finishes setup.
  const [showTrialWelcome, setShowTrialWelcome] = useState(false)

  // ✅ NEW: Detect OAuth new user flag on mount
  useEffect(() => {
    const needsSetup = localStorage.getItem('polynous_needs_setup')
    if (needsSetup === 'true' && isLoggedIn) {
      setNeedsProfileSetup(true)
    }
  }, [isLoggedIn])

  // ── Keep the session alive ("Keep Synapse Active") ──────────────────────────
  // The access token lives only 15 min; previously it was refreshed ONLY when an
  // API call happened to hit a 401, so an idle or returning user got silently
  // logged out. This proactively refreshes on mount and every 12 min using the
  // (httpOnly) refresh cookie, so the session stays alive for as long as the
  // refresh token is valid (30 days when "Keep Synapse Active" is checked).
  useEffect(() => {
    const token = localStorage.getItem('polynous_token') || ''
    if (!isLoggedIn || token.startsWith('guest_')) return
    let cancelled = false
    const refresh = async () => {
      try {
        const r = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        })
        if (!r.ok || cancelled) return
        const d = await r.json().catch(() => ({}))
        if (d.access_token) {
          localStorage.setItem('polynous_token', d.access_token)
          window.__POLYNOUS_ACCESS_TOKEN__ = d.access_token
        }
      } catch (_) { /* offline / transient - leave the existing token in place */ }
    }
    refresh()                                   // immediately on mount / login
    const id = setInterval(refresh, 12 * 60 * 1000)   // before the 15-min expiry
    return () => { cancelled = true; clearInterval(id) }
  }, [isLoggedIn])

  // Load saved preferences for RETURNING users too (previously this only ran on
  // fresh login, so a reload left default_mode / response_style / streaming /
  // autosave / confidence_threshold unset -> the app fell back to defaults and
  // those settings appeared "not working"). Runs once when a real session mounts.
  useEffect(() => {
    const tok = localStorage.getItem('polynous_token') || ''
    if (isLoggedIn && !tok.startsWith('guest_')) {
      loadUserPreferences(user?.email)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn])

  // ═══════════════════════════════════════════════════════════
  // AUTH HANDLERS
  // ═══════════════════════════════════════════════════════════
  const handleLogin = (data) => {
    console.log('🔑 handleLogin called with:', data)

    // ✅ Profile setup just completed - clear flag only
    if (data?.profile_setup_complete) {
      setNeedsProfileSetup(false)
      localStorage.removeItem('polynous_needs_setup')
      return
    }

    // ✅ Guest login
    if (data?.skip) {
      const guestUser = { username: 'Guest', email: 'guest@polynous.ai', isGuest: true }
      localStorage.setItem('polynous_token', 'guest_' + Date.now())
      localStorage.setItem('polynous_user', JSON.stringify(guestUser))
      setIsLoggedIn(true)
      setUser(guestUser)
      setNeedsProfileSetup(false)
      return
    }

    // ✅ Email/password registration - needs profile setup
    if (data?.needs_profile_setup === true) {
      localStorage.setItem('polynous_token', data.token)
      const userData = { email: data.email, username: data.username || '' }
      localStorage.setItem('polynous_user', JSON.stringify(userData))
      setIsLoggedIn(true)
      setUser(userData)
      setNeedsProfileSetup(true)
      return
    }

    // ✅ Normal login (email/password or OAuth existing user)
    if (data?.token) {
      const safeUsername = data.username || data.email?.split('@')[0] || 'User'
      const userData = { username: safeUsername, email: data.email || '', isGuest: false }
      localStorage.setItem('polynous_token', data.token)
      localStorage.setItem('polynous_user', JSON.stringify(userData))
      setIsLoggedIn(true)
      setUser(userData)

      // ✅ Check if OAuth new user needs profile setup
      const needsSetup = localStorage.getItem('polynous_needs_setup') === 'true'
      if (needsSetup) {
        setNeedsProfileSetup(true)
      } else {
        setNeedsProfileSetup(false)
        if (data.email) loadUserPreferences(data.email)
      }
      return
    }

    // ✅ OAuth fallback (username + email, no token)
    if (data?.username) {
      const userData = { username: data.username, email: data.email || '', isGuest: false }
      if (data.token) localStorage.setItem('polynous_token', data.token)
      localStorage.setItem('polynous_user', JSON.stringify(userData))
      setIsLoggedIn(true)
      setUser(userData)
      setNeedsProfileSetup(false)
      if (data.email) loadUserPreferences(data.email)
    }
  }

  const handleLogout = () => {
    localStorage.clear()
    setIsLoggedIn(false)
    setUser(null)
    setNeedsProfileSetup(false)
    window.location.href = '/'
  }

  // ═══════════════════════════════════════════════════════════
  // NAVIGATION HELPERS
  // ═══════════════════════════════════════════════════════════
  const navigateTo = (path) => { window.location.href = path }
  const startResearch = (topic) => { window.location.href = `/research?query=${encodeURIComponent(topic)}` }

  // Landing destination honours the user's "Default Mode" preference
  const defaultRoute = (localStorage.getItem('polynous_default_mode') === 'debate') ? '/debate' : '/research'

  // ═══════════════════════════════════════════════════════════
  // PROFILE SETUP MODE - Full screen, bypasses Router
  // ═══════════════════════════════════════════════════════════
  if (needsProfileSetup && isLoggedIn) {
    return (
      <>
      <Toaster />
      <ProfileSetup
        email={user?.email}
        token={localStorage.getItem('polynous_token')}
        onComplete={async (username, responseStyle, interests) => {
          // ✅ Update username on backend
          const token = localStorage.getItem('polynous_token')
          try {
            await fetch(`${API_BASE_URL}/auth/me`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
              },
              body: JSON.stringify({ username })
            })
          } catch (e) {
            console.error('Failed to update username on backend', e)
          }

          // ✅ Persist the chosen response style AND onboarding interests, so
          // the style affects generated answers and the interest mix drives
          // personalised suggestions across research / debate / search.
          if (responseStyle || (Array.isArray(interests) && interests.length)) {
            try {
              if (Array.isArray(interests)) localStorage.setItem('polynous_interests', JSON.stringify(interests))
              await fetch(`${API_BASE_URL}/settings/preferences`, {
                method: 'PUT',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                  ...(responseStyle ? { response_style: responseStyle } : {}),
                  ...(Array.isArray(interests) ? { interests } : {}),
                })
              })
            } catch (e) {
              console.error('Failed to save preferences', e)
            }
          }

          // ✅ Update local state
          const updatedUser = { ...user, username }
          setUser(updatedUser)
          localStorage.setItem('polynous_user', JSON.stringify(updatedUser))
          localStorage.removeItem('polynous_needs_setup')
          setNeedsProfileSetup(false)

          // ✅ Premium free-trial welcome, once per account.
          if (localStorage.getItem('polynous_seen_trial_welcome') !== '1') {
            localStorage.setItem('polynous_seen_trial_welcome', '1')
            setShowTrialWelcome(true)
          }

          // ✅ Load preferences now that profile is complete
          if (user?.email) loadUserPreferences(user.email)
        }}
      />
      </>
    )
  }

  // ═══════════════════════════════════════════════════════════
  // ROUTES
  // ═══════════════════════════════════════════════════════════
  return (
    <Router>
      <Toaster />
      <RouteTitles />
      <PageTransition />
      {/* Global premium dock: floats over every authenticated page, hidden on
          landing / auth / static pages (handled inside NavDock). */}
      {isLoggedIn && <NavDock />}
      {isLoggedIn && <AdminLauncher />}
      {isLoggedIn && showTrialWelcome && <TrialWelcome user={user} onClose={() => setShowTrialWelcome(false)} />}
      <Suspense fallback={
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#08060f', color: '#c084fc', fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, letterSpacing: '0.08em' }}>
          <div style={{ width: 26, height: 26, border: '2px solid rgba(168,85,247,0.25)', borderTopColor: '#a855f7', borderRadius: '50%', animation: 'pn-spin 0.7s linear infinite', marginRight: 12 }} />
          Loading…
          <style>{`@keyframes pn-spin{to{transform:rotate(360deg)}}`}</style>
        </div>
      }>
      <Routes>
        {/* ── PUBLIC ROUTES ─────────────────────────────── */}
        <Route 
          path="/" 
          element={isLoggedIn ? <Navigate to={defaultRoute} replace /> : <PremiumHomepage user={user} onNavigate={navigateTo} />} 
        />
        
        {/* ✅ Auth page - allows access when profile setup is needed */}
        <Route 
          path="/auth" 
          element={
            isLoggedIn && !needsProfileSetup
              ? <Navigate to={defaultRoute} replace />
              : <AuthPage onLogin={handleLogin} />
          } 
        />
        
        {/* ✅ OAuth Callback - only ONE route */}
        <Route
          path="/auth/callback"
          element={<OAuthCallback onLogin={handleLogin} />}
        />

        {/* ✅ Help / Info - PUBLIC so troubleshooting is readable even when login is broken */}
        <Route
          path="/info"
          element={<InfoPage user={user} onNavigate={navigateTo} onLogout={handleLogout} />}
        />

        {/* ── PUBLIC STATIC PAGES ───────────────────────── */}
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/docs" element={<DocsPage />} />

        {/* ── PROTECTED ROUTES ──────────────────────────── */}
        <Route path="/settings" element={isLoggedIn ? <SettingsPage user={user} onNavigate={navigateTo} onLogout={handleLogout} /> : <Navigate to="/auth" />} />
        <Route path="/research" element={isLoggedIn ? <ResearchInterface user={user} onNavigate={navigateTo} onStartResearch={startResearch} onLogout={handleLogout} /> : <Navigate to="/auth" replace />} />
        <Route path="/debate" element={isLoggedIn ? <DebateInterface user={user} onNavigate={navigateTo} onLogout={handleLogout} /> : <Navigate to="/auth" replace />} />
        <Route path="/graph" element={isLoggedIn ? <KnowledgeGraphPage user={user} onStartResearch={startResearch} onNavigate={navigateTo} onLogout={handleLogout} /> : <Navigate to="/auth" replace />} />
        <Route path="/graph3d" element={isLoggedIn ? <KnowledgeGraph3D onSwitchTo2D={() => window.location.href = '/graph'} /> : <Navigate to="/auth" />} />
        <Route path="/graph-lab" element={isLoggedIn ? <GraphFeatureShowcase /> : <Navigate to="/auth" />} />
        <Route path="/memory" element={isLoggedIn ? <MemoryBank user={user} onNavigate={navigateTo} onStartResearch={startResearch} onLogout={handleLogout} /> : <Navigate to="/auth" replace />} />
        <Route path="/search" element={isLoggedIn ? <SemanticSearchPage user={user} onStartResearch={startResearch} onNavigate={navigateTo} onLogout={handleLogout} /> : <Navigate to="/auth" replace />} />
        <Route path="/pdf-lab" element={isLoggedIn ? <PdfLabPage user={user} onNavigate={navigateTo} onLogout={handleLogout} /> : <Navigate to="/auth" replace />} />
        <Route path="/analytics" element={isLoggedIn ? <PolynousDashboard user={user} onNavigate={navigateTo} onLogout={handleLogout} /> : <Navigate to="/auth" replace />} />
        <Route path="/admin" element={isLoggedIn ? <AdminDashboard onNavigate={navigateTo} /> : <Navigate to="/auth" replace />} />
        {/* New report design — reachable by direct URL for signed-in owners/reviewers,
            but never linked in the client nav (only surfaced in the admin console),
            so clients don't stumble onto in-progress work. */}
        {/* Public, backend-free design previews — render with built-in demo data
            so both reports can be iterated on locally (npm run dev) with no
            sign-in and no backend. */}
        <Route path="/report-preview" element={<PolynousReport />} />
        <Route path="/debate-report-preview" element={<PolynousDebateReport />} />
        <Route path="/research-engine-v2" element={<ResearchEngineV2Preview />} />

        {/* Public, no-sign-in shared report views (from Copy-link). */}
        <Route path="/r/:id" element={<SharedReportView kind="research" />} />
        <Route path="/d/:id" element={<SharedReportView kind="debate" />} />
        <Route path="/g/:id" element={<SharedGraphView />} />
        <Route path="/discover" element={<DiscoverPage />} />
        <Route path="/benchmarks" element={<BenchmarksPage />} />
        <Route path="/debate-preview" element={<DebateInterface preview onNavigate={navigateTo} onLogout={handleLogout} user={{ username: 'Preview' }} />} />

        {/* ── CATCH-ALL: themed 404 page ────────────────── */}
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
    </Router>
  )
}