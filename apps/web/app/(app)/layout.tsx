import { Sidebar } from "../../components/sidebar";
import { AuthGate } from "../../components/auth-gate";
import { AppHeader } from "../../components/app-header";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate>
      {/* h-screen (not min-h-screen) so full-bleed pages like Workspace and the
          screenplay editor can constrain themselves to remaining viewport height
          via flex-1 + min-h-0. Regular pages opt into scroll via overflow-y-auto
          on the child container below. */}
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <main className="flex-1 min-w-0 flex flex-col">
          <AppHeader />
          <div className="flex-1 min-h-0 flex flex-col overflow-y-auto">
            {children}
          </div>
        </main>
      </div>
    </AuthGate>
  );
}
