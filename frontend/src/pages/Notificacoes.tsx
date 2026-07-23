// ─── Notificações ─────────────────────────────────────────────────────────────
import React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { notificationsApi } from "../services/api";
import { Bell, BellOff, CheckCheck } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { pt } from "date-fns/locale";
import toast from "react-hot-toast";
import clsx from "clsx";

export function Notificacoes() {
  const qc = useQueryClient();
  const { data: notifs = [] } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => notificationsApi.list().then((r) => r.data),
    refetchInterval: 30_000,
  });

  const readMutation = useMutation({
    mutationFn: (id: number) => notificationsApi.markRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications", "unread-count"] }),
  });

  const allReadMutation = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["notifications", "unread-count"] }); toast.success("Todas marcadas como lidas"); },
  });

  const TYPE_ICON: Record<string, string> = {
    contract_expiry: "📄", rent_overdue: "🏠", debt_overdue: "⚠️",
    training_reminder: "🏃", in_app: "🔔", push: "📲", email: "📧",
  };

  const unread = notifs.filter((n: any) => !n.read_at).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold">Notificações</h1>
          {unread > 0 && <span className="bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full font-medium">{unread}</span>}
        </div>
        {unread > 0 && (
          <button onClick={() => allReadMutation.mutate()} className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700">
            <CheckCheck size={14} /> Marcar todas como lidas
          </button>
        )}
      </div>

      {notifs.length === 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <BellOff size={32} className="mx-auto text-gray-300 mb-3" />
          <p className="text-gray-400 text-sm">Sem notificações</p>
        </div>
      )}

      <div className="space-y-1">
        {notifs.map((n: any) => {
          const icon = TYPE_ICON[n.data?.type] || TYPE_ICON[n.type] || "🔔";
          const isUnread = !n.read_at;
          return (
            <div
              key={n.id}
              onClick={() => isUnread && readMutation.mutate(n.id)}
              className={clsx("flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors",
                isUnread ? "bg-amber-50 border-amber-200 hover:bg-amber-100" : "bg-white border-gray-200 hover:bg-gray-50"
              )}
            >
              <span className="text-xl flex-shrink-0 mt-0.5">{icon}</span>
              <div className="flex-1 min-w-0">
                <div className={clsx("text-sm", isUnread ? "font-semibold text-gray-900" : "text-gray-700")}>{n.title}</div>
                <div className="text-xs text-gray-500 mt-0.5">{n.body}</div>
                <div className="text-xs text-gray-400 mt-1">
                  {formatDistanceToNow(new Date(n.created_at), { addSuffix: true, locale: pt })}
                </div>
              </div>
              {isUnread && <div className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0 mt-2" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Utilizadores ─────────────────────────────────────────────────────────────
import { usersApi } from "../services/api";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, X, UserCog } from "lucide-react";

const userSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["admin", "manager", "viewer"]).default("viewer"),
});
type UserFormData = z.infer<typeof userSchema>;

function Modal({ open, onClose, children }: any) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-md shadow-xl">{children}</div>
    </div>
  );
}

export function Utilizadores() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = React.useState(false);

  const { data: users = [] } = useQuery({
    queryKey: ["users"],
    queryFn: () => usersApi.list().then((r) => r.data),
  });

  const inviteMutation = useMutation({
    mutationFn: (d: UserFormData) => usersApi.invite(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["users"] }); toast.success("Utilizador convidado!"); setShowForm(false); reset(); },
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: number) => usersApi.deactivate(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["users"] }); toast.success("Utilizador desactivado"); },
  });

  const { register, handleSubmit, reset } = useForm<UserFormData>({ resolver: zodResolver(userSchema), defaultValues: { role: "viewer" } });

  const ROLE_BADGE: Record<string, string> = { admin: "bg-amber-100 text-amber-700", manager: "bg-blue-100 text-blue-700", viewer: "bg-gray-100 text-gray-600" };
  const ROLE_LABELS: Record<string, string> = { admin: "Administrador", manager: "Gestor", viewer: "Visualizador" };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Utilizadores</h1>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 text-white rounded-lg text-sm font-medium hover:bg-amber-600">
          <Plus size={15} /> Convidar
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead><tr className="text-xs text-gray-500 bg-gray-50">
            <th className="text-left px-4 py-2.5 font-medium">Utilizador</th>
            <th className="text-left px-4 py-2.5 font-medium">Email</th>
            <th className="text-left px-4 py-2.5 font-medium">Papel</th>
            <th className="text-left px-4 py-2.5 font-medium">Estado</th>
            <th className="px-4 py-2.5" />
          </tr></thead>
          <tbody>
            {users.map((u: any) => (
              <tr key={u.id} className="border-t border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-amber-500 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">{u.name.charAt(0)}</div>
                    <span className="font-medium">{u.name}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-gray-500">{u.email}</td>
                <td className="px-4 py-3"><span className={clsx("text-xs px-2 py-0.5 rounded-full font-medium", ROLE_BADGE[u.role])}>{ROLE_LABELS[u.role]}</span></td>
                <td className="px-4 py-3"><span className={clsx("text-xs px-2 py-0.5 rounded-full font-medium", u.is_active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-600")}>{u.is_active ? "Activo" : "Inactivo"}</span></td>
                <td className="px-4 py-3 text-right">
                  {u.is_active && (
                    <button onClick={() => { if (confirm(`Desactivar ${u.name}?`)) deactivateMutation.mutate(u.id); }} className="text-xs text-red-400 hover:text-red-600 hover:underline">Desactivar</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Permissions table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100"><h2 className="text-sm font-medium">Permissões por papel</h2></div>
        <table className="w-full text-xs">
          <thead><tr className="bg-gray-50">
            <th className="text-left px-4 py-2 font-medium">Módulo</th>
            <th className="text-center px-3 py-2 font-medium text-amber-600">Admin</th>
            <th className="text-center px-3 py-2 font-medium text-blue-600">Gestor</th>
            <th className="text-center px-3 py-2 font-medium text-gray-500">Visualizador</th>
          </tr></thead>
          <tbody>
            {[
              ["Dashboard", "✅ Total", "✅ Total", "✅ Leitura"],
              ["Agenda", "✅ Total", "✅ Total", "✅ Leitura"],
              ["Finanças", "✅ Total", "✅ Total", "❌"],
              ["Contratos", "✅ Total", "✅ Total", "✅ Leitura"],
              ["Dívidas", "✅ Total", "✅ Leitura", "❌"],
              ["Imóveis", "✅ Total", "✅ Total", "✅ Leitura"],
              ["Documentos", "✅ Total", "✅ Total", "✅ Leitura"],
              ["Treino", "✅ Total", "✅ Total", "✅ Total"],
              ["Utilizadores", "✅ Total", "❌", "❌"],
            ].map(([mod, ...perms]) => (
              <tr key={mod} className="border-t border-gray-100">
                <td className="px-4 py-2 font-medium">{mod}</td>
                {perms.map((p, i) => <td key={i} className="px-3 py-2 text-center">{p}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={showForm} onClose={() => setShowForm(false)}>
        <div className="flex items-center justify-between px-5 py-4 border-b"><h3 className="font-semibold">Convidar Utilizador</h3><button onClick={() => setShowForm(false)}><X size={18} className="text-gray-400" /></button></div>
        <form onSubmit={handleSubmit((d) => inviteMutation.mutate(d))} className="p-5 space-y-3">
          <div><label className="text-xs font-medium text-gray-700">Nome *</label><input {...register("name")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          <div><label className="text-xs font-medium text-gray-700">Email *</label><input {...register("email")} type="email" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          <div><label className="text-xs font-medium text-gray-700">Senha provisória *</label><input {...register("password")} type="password" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          <div><label className="text-xs font-medium text-gray-700">Papel</label>
            <select {...register("role")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
              <option value="viewer">Visualizador</option><option value="manager">Gestor</option><option value="admin">Administrador</option>
            </select></div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={inviteMutation.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">Convidar</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ─── Perfil ───────────────────────────────────────────────────────────────────
import { useAuthStore } from "../store";

export function Perfil() {
  const { user, logout } = useAuthStore();
  const qc = useQueryClient();
  const navigate = React.useCallback(() => window.location.href = "/login", []);

  const { register, handleSubmit } = useForm({ defaultValues: { name: user?.name || "", timezone: "Africa/Luanda" } });

  const updateMutation = useMutation({
    mutationFn: (d: any) => usersApi.updateProfile(d),
    onSuccess: () => toast.success("Perfil actualizado!"),
  });

  const handleLogout = () => { logout(); navigate(); };

  return (
    <div className="max-w-lg space-y-5">
      <h1 className="text-xl font-semibold">Perfil</h1>

      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex items-center gap-4 mb-5">
          <div className="w-14 h-14 rounded-full bg-amber-500 flex items-center justify-center text-xl font-bold text-white">
            {user?.name?.charAt(0) || "U"}
          </div>
          <div>
            <div className="font-semibold text-gray-900">{user?.name}</div>
            <div className="text-sm text-gray-500">{user?.email}</div>
            <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full mt-1 inline-block">{user?.role}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit((d) => updateMutation.mutate(d))} className="space-y-3">
          <div><label className="text-xs font-medium text-gray-700">Nome</label><input {...register("name")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          <div><label className="text-xs font-medium text-gray-700">Fuso horário</label>
            <select {...register("timezone")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
              <option value="Africa/Luanda">Africa/Luanda (WAT UTC+1)</option>
              <option value="Europe/Lisbon">Europe/Lisbon</option>
              <option value="UTC">UTC</option>
            </select></div>
          <button type="submit" disabled={updateMutation.isPending} className="w-full py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">Guardar alterações</button>
        </form>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h3 className="font-medium text-sm text-gray-900 mb-3">Preferências de notificação</h3>
        <p className="text-xs text-gray-500 mb-4">As notificações automáticas são geridas pelo servidor. Configura o token push na app mobile.</p>
        <div className="text-xs text-amber-600 bg-amber-50 rounded-lg p-3">
          💡 Para receber notificações push no telemóvel, instala a app mobile e inicia sessão com esta conta.
        </div>
      </div>

      <button onClick={handleLogout} className="w-full py-2.5 border border-red-200 text-red-500 rounded-xl text-sm font-medium hover:bg-red-50 transition-colors">
        Terminar sessão
      </button>
    </div>
  );
}

export default Notificacoes;
