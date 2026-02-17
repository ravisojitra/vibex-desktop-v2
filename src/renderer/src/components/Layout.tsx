import { Outlet } from 'react-router-dom'

export function Layout(): React.JSX.Element {
    return (
        <div className="flex flex-col min-h-screen bg-background">
            <main className="flex-1 overflow-auto">
                <Outlet />
            </main>
        </div>
    )
}
