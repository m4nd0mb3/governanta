import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard, Calendar, Wallet, FileText, AlertTriangle,
  Building2, FolderOpen, Dumbbell, Bell, HomeIcon as Home, Users, LogOut,
  Menu, X, Smartphone,
} from "lucide-react";
import clsx from "clsx";
import { useAuthStore, useUIStore } from "../../store";
import { notificationsApi } from "../../services/api";

const NAV = [
  { to: "/dashboard",    icon: LayoutDashboard, label: "Dashboard" },
  { to: "/agenda",       icon: Calendar,        label: "Agenda" },
  { to: "/financas",     icon: Wallet,          label: "Finanças" },
  { to: "/contratos",    icon: FileText,        label: "Contratos" },
  { to: "/dividas",      icon: AlertTriangle,   label: "Dívidas" },
  { to: "/imoveis",      icon: Building2,       label: "Imóveis" },
  { to: "/documentos",   icon: FolderOpen,      label: "Documentos" },
  { to: "/treino",       icon: Dumbbell,        label: "Treino" },
  { to: "/casa",       icon: Home,        label: "Casa" },
  { to: "/notificacoes", icon: Bell,                              label: "Notificações", badge: true },
  { to: "/utilizadores", icon: Users,           label: "Utilizadores", adminOnly: true },
];

export default function Layout() {
  const { user, logout } = useAuthStore();
  const { sidebarOpen, toggleSidebar } = useUIStore();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: unreadData } = useQuery({
    queryKey: ["unread-count"],
    queryFn: () => notificationsApi.unreadCount().then((r) => r.data),
    refetchInterval: 30_000,
  });
  const unreadCount = unreadData?.count || 0;

  const handleLogout = () => { logout(); qc.clear(); navigate("/login"); };

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* Sidebar */}
      <aside className={clsx(
        "flex flex-col bg-[#1A1A2E] text-white transition-all duration-200 flex-shrink-0",
        sidebarOpen ? "w-56" : "w-14"
      )}>
        {/* Logo */}
        <div className="flex items-center gap-3 px-3 py-4 border-b border-amber-500/30">
          <span className="text-2xl flex-shrink-0">🏠</span>
          {sidebarOpen && (
            <div>
              <div className="font-semibold text-sm leading-tight">Governanta</div>
              <div className="text-[10px] text-amber-400 tracking-widest uppercase">Gestão pessoal</div>
            </div>
          )}
        </div>

        {/* Nav */}
        <nav className="flex-1 py-3 overflow-y-auto">
          {NAV.map(({ to, icon: Icon, label, badge, adminOnly }) => {
            if (adminOnly && user?.role !== "admin") return null;
            return (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => clsx(
                  "flex items-center gap-3 px-3 py-2.5 mx-1 rounded-lg text-sm transition-colors relative",
                  isActive
                    ? "bg-amber-500/20 text-amber-400"
                    : "text-gray-400 hover:bg-white/5 hover:text-white"
                )}
              >
                <Icon size={18} className="flex-shrink-0" />
                {sidebarOpen && <span>{label}</span>}
                {badge && unreadCount > 0 && (
                  <span className={clsx(
                    "absolute rounded-full bg-red-500 text-white text-[9px] font-bold leading-none",
                    sidebarOpen ? "right-2 top-2 px-1.5 py-0.5" : "right-1 top-1 w-4 h-4 flex items-center justify-center"
                  )}>{unreadCount > 9 ? "9+" : unreadCount}</span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* User + Logout */}
        <div className="border-t border-white/10 p-2">
          <NavLink to="/perfil" className="flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-white/5 text-gray-400 hover:text-white transition-colors">
            <div className="w-7 h-7 rounded-full bg-amber-500 flex items-center justify-center text-xs font-bold text-[#1A1A2E] flex-shrink-0">
              {user?.name?.charAt(0) || "U"}
            </div>
            {sidebarOpen && <span className="text-xs truncate">{user?.name}</span>}
          </NavLink>
          <NavLink
            to="/download"
            className={({ isActive }) => clsx(
              "flex items-center gap-2 px-2 py-2 rounded-lg transition-colors mt-1",
              isActive ? "bg-amber-500/20 text-amber-400" : "text-gray-400 hover:bg-white/5 hover:text-amber-400"
            )}
          >
            <Smartphone size={16} className="flex-shrink-0" />
            {sidebarOpen && <span className="text-xs">App Mobile</span>}
          </NavLink>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-red-500/10 text-gray-400 hover:text-red-400 w-full transition-colors mt-1"
          >
            <LogOut size={16} className="flex-shrink-0" />
            {sidebarOpen && <span className="text-xs">Sair</span>}
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Topbar */}
        <header className="bg-white border-b border-gray-200 px-4 py-3 flex items-center gap-3 flex-shrink-0">
          <button onClick={toggleSidebar} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500">
            {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <div className="flex-1" />
          <NavLink to="/notificacoes" className="relative p-2 rounded-lg hover:bg-gray-100 text-gray-500">
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </NavLink>
          <NavLink to="/perfil" className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-gray-100">
            <div className="w-7 h-7 rounded-full bg-amber-500 flex items-center justify-center text-xs font-bold text-[#1A1A2E]">
              {user?.name?.charAt(0) || "U"}
            </div>
            <span className="text-sm text-gray-700 hidden sm:block">{user?.name}</span>
          </NavLink>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
