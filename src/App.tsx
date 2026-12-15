import { HashRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { StoreProvider, useStore } from './lib/store'
import { isConfigured } from './lib/supabase'
import { ActionPage } from './pages/ActionPage'
import { AuthPage } from './pages/Auth'
import { HistoryPage } from './pages/History'
import { HomePage } from './pages/Home'
import { JoinPage } from './pages/Join'
import { LeaderboardPage } from './pages/Leaderboard'
import { NewActionPage } from './pages/NewAction'
import { SettingsPage } from './pages/Settings'
import { SetupPage } from './pages/Setup'

function Shell() {
  const { session, loadingSession, me, loadingProfile, profileChecked } = useStore()
  const location = useLocation()

  if (location.pathname === '/setup' && !me) return <SetupPage />
  if (loadingSession) return <div className="center-page"><div className="logo spin">?!</div></div>
  if (!session) return <AuthPage />
  if (!me) return loadingProfile && !profileChecked ? <div className="center-page"><div className="logo spin">?!</div></div> : <JoinPage />

  return (
    <div className="app">
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/new" element={<NewActionPage />} />
          <Route path="/action/:id" element={<ActionPage />} />
          <Route path="/classement" element={<LeaderboardPage />} />
          <Route path="/historique" element={<HistoryPage />} />
          <Route path="/reglages" element={<SettingsPage />} />
          <Route path="/setup" element={<SetupPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="tabbar">
        <NavLink to="/" end><span>🗳️</span>Votes</NavLink>
        <NavLink to="/classement"><span>🏆</span>Classement</NavLink>
        <NavLink to="/new" className="fab"><span>＋</span></NavLink>
        <NavLink to="/historique"><span>📜</span>Historique</NavLink>
        <NavLink to="/reglages"><span>⚙️</span>Réglages</NavLink>
      </nav>
    </div>
  )
}

export default function App() {
  if (!isConfigured) {
    return (
      <div className="center-page">
        <h1>Configuration manquante</h1>
        <p className="muted">Ajoute la clé publique Supabase (anon) dans <code>src/config.ts</code>.</p>
      </div>
    )
  }
  return (
    <HashRouter>
      <StoreProvider>
        <Shell />
      </StoreProvider>
    </HashRouter>
  )
}
