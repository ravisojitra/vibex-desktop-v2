import { HashRouter, Route, Routes } from 'react-router-dom'

import { Dashboard } from './pages/Dashboard'
import { Workspace } from './pages/Workspace'

export function AppRouter(): React.JSX.Element {
    return (
        <HashRouter>
            <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/project/:projectId/workspace" element={<Workspace />} />
            </Routes>
        </HashRouter>
    )
}
