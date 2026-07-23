import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Lock, Mail, Eye, EyeOff, CheckCircle, Smartphone, Bell } from "lucide-react";
import toast from "react-hot-toast";
import { useAuthStore } from "../store";
import { authApi, appVersionApi } from "../services/api";

const pwSchema = z.object({
  current_password: z.string().min(1, "Obrigatório"),
  new_password: z.string().min(6, "Mínimo 6 caracteres"),
  confirm_password: z.string().min(1, "Obrigatório"),
}).refine((d) => d.new_password === d.confirm_password, {
  message: "As senhas não coincidem",
  path: ["confirm_password"],
});

const emailSchema = z.object({
  new_email: z.string().email("Email inválido"),
  current_password: z.string().min(1, "Obrigatório"),
});

type PwForm = z.infer<typeof pwSchema>;
type EmailForm = z.infer<typeof emailSchema>;

interface VersionConfig {
  latest_version: string;
  min_version: string;
  download_url: string;
  release_notes: string;
  force_update: boolean;
  updated_at: string | null;
}

function Input({ label, type, reg, error, placeholder }: any) {
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  return (
    <div>
      <label className="block text-xs font-medium text-gray-700 mb-1">{label}</label>
      <div className="relative">
        <input
          {...reg}
          type={isPassword && show ? "text" : type}
          placeholder={placeholder}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 pr-9"
        />
        {isPassword && (
          <button type="button" onClick={() => setShow((s) => !s)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
            {show ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-500 mt-1">{error.message}</p>}
    </div>
  );
}

function AppVersionPanel() {
  const [cfg, setCfg] = useState<VersionConfig | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    appVersionApi.get()
      .then((r) => setCfg(r.data))
      .catch(() => toast.error("Erro ao carregar configuração de versão"))
      .finally(() => setLoading(false));
  }, []);

  const saveMutation = useMutation({
    mutationFn: (data: VersionConfig) => appVersionApi.update(data),
    onSuccess: (r) => { setCfg(r.data); toast.success("Configuração guardada!"); },
    onError: () => toast.error("Erro ao guardar"),
  });

  const notifyMutation = useMutation({
    mutationFn: async (data: VersionConfig) => {
      await appVersionApi.update(data);
      return appVersionApi.notify();
    },
    onSuccess: (r) => {
      setCfg((prev) => prev);
      toast.success(`Notificações enviadas: ${r.data.sent}/${r.data.total} utilizadores`);
    },
    onError: () => toast.error("Erro ao enviar notificações"),
  });

  if (loading) return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 text-sm text-gray-400">
      A carregar configuração de versão…
    </div>
  );

  if (!cfg) return null;

  const field = (label: string, key: keyof VersionConfig, type = "text") => (
    <div>
      <label className="block text-xs font-medium text-gray-700 mb-1">{label}</label>
      <input
        type={type}
        value={cfg[key] as string}
        onChange={(e) => setCfg((p) => p ? { ...p, [key]: e.target.value } : p)}
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
      />
    </div>
  );

  const isPending = saveMutation.isPending || notifyMutation.isPending;

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-center gap-2 mb-5">
        <Smartphone size={16} className="text-amber-500" />
        <h2 className="font-semibold text-gray-900">Versão da App Mobile</h2>
        {cfg.updated_at && (
          <span className="ml-auto text-xs text-gray-400">
            Actualizado: {new Date(cfg.updated_at).toLocaleString("pt-PT")}
          </span>
        )}
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          {field("Versão mais recente", "latest_version")}
          {field("Versão mínima suportada", "min_version")}
        </div>
        {field("URL de download do APK", "download_url")}
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">Notas de versão</label>
          <textarea
            rows={3}
            value={cfg.release_notes}
            onChange={(e) => setCfg((p) => p ? { ...p, release_notes: e.target.value } : p)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
            placeholder="Descreve o que mudou nesta versão…"
          />
        </div>
        <label className="flex items-center gap-3 cursor-pointer select-none">
          <div
            onClick={() => setCfg((p) => p ? { ...p, force_update: !p.force_update } : p)}
            className={`relative w-10 h-5 rounded-full transition-colors ${cfg.force_update ? "bg-red-500" : "bg-gray-300"}`}
          >
            <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${cfg.force_update ? "translate-x-5" : "translate-x-0.5"}`} />
          </div>
          <span className="text-sm text-gray-700">
            Actualização obrigatória
            <span className="text-xs text-gray-400 ml-1">(bloqueia a app para versões abaixo da mínima)</span>
          </span>
        </label>
      </div>

      <div className="flex gap-3 mt-6">
        <button
          disabled={isPending}
          onClick={() => saveMutation.mutate(cfg)}
          className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-2 transition-colors"
        >
          <CheckCircle size={15} />
          {saveMutation.isPending ? "A guardar…" : "Guardar"}
        </button>
        <button
          disabled={isPending}
          onClick={() => notifyMutation.mutate(cfg)}
          className="flex-1 py-2.5 bg-[#1A1A2E] hover:bg-[#2a2a4e] text-white rounded-lg text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-2 transition-colors"
        >
          <Bell size={15} />
          {notifyMutation.isPending ? "A notificar…" : "Guardar e Notificar"}
        </button>
      </div>
    </div>
  );
}

export default function Perfil() {
  const { user, setAuth, accessToken, refreshToken } = useAuthStore();

  const { register: regPw, handleSubmit: handlePw, reset: resetPw, formState: { errors: errPw } } =
    useForm<PwForm>({ resolver: zodResolver(pwSchema) });

  const { register: regEm, handleSubmit: handleEm, reset: resetEm, formState: { errors: errEm } } =
    useForm<EmailForm>({ resolver: zodResolver(emailSchema) });

  const changePw = useMutation({
    mutationFn: (d: PwForm) => authApi.changePassword(d.current_password, d.new_password),
    onSuccess: () => { toast.success("Senha alterada com sucesso!"); resetPw(); },
    onError: (err: any) => toast.error(err?.response?.data?.detail || "Erro ao alterar senha"),
  });

  const changeEmail = useMutation({
    mutationFn: (d: EmailForm) => authApi.changeEmail(d.new_email, d.current_password),
    onSuccess: (res) => {
      toast.success("Email alterado com sucesso!");
      resetEm();
      if (user && accessToken && refreshToken) {
        setAuth({ ...user, email: res.data.email }, accessToken, refreshToken);
      }
    },
    onError: (err: any) => toast.error(err?.response?.data?.detail || "Erro ao alterar email"),
  });

  const roleLabel: Record<string, string> = {
    admin: "Administrador",
    manager: "Gestor",
    viewer: "Visualizador",
  };

  return (
    <div className="max-w-lg mx-auto space-y-6">
      <h1 className="text-xl font-semibold text-gray-900">Perfil</h1>

      {/* User info */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-amber-500 flex items-center justify-center text-2xl font-bold text-[#1A1A2E] flex-shrink-0">
            {user?.name?.charAt(0) || "U"}
          </div>
          <div>
            <div className="font-semibold text-gray-900 text-lg">{user?.name}</div>
            <div className="text-sm text-gray-500">{user?.email}</div>
            <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">
              {roleLabel[user?.role || ""] || user?.role}
            </span>
          </div>
        </div>
      </div>

      {/* Change email */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center gap-2 mb-5">
          <Mail size={16} className="text-amber-500" />
          <h2 className="font-semibold text-gray-900">Alterar Email</h2>
        </div>
        <form onSubmit={handleEm((d) => changeEmail.mutate(d))} className="space-y-4">
          <Input label="Novo email" type="email" reg={regEm("new_email")} error={errEm.new_email} placeholder="novo@email.com" />
          <Input label="Confirmar com senha actual" type="password" reg={regEm("current_password")} error={errEm.current_password} placeholder="••••••" />
          <button type="submit" disabled={changeEmail.isPending}
            className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-2 transition-colors">
            {changeEmail.isPending ? "A alterar…" : <><CheckCircle size={15} /> Alterar Email</>}
          </button>
        </form>
      </div>

      {/* Change password */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center gap-2 mb-5">
          <Lock size={16} className="text-amber-500" />
          <h2 className="font-semibold text-gray-900">Alterar Senha</h2>
        </div>
        <form onSubmit={handlePw((d) => changePw.mutate(d))} className="space-y-4">
          <Input label="Senha actual" type="password" reg={regPw("current_password")} error={errPw.current_password} placeholder="••••••" />
          <Input label="Nova senha" type="password" reg={regPw("new_password")} error={errPw.new_password} placeholder="Mínimo 6 caracteres" />
          <Input label="Confirmar nova senha" type="password" reg={regPw("confirm_password")} error={errPw.confirm_password} placeholder="Repita a nova senha" />
          <button type="submit" disabled={changePw.isPending}
            className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-2 transition-colors">
            {changePw.isPending ? "A alterar…" : <><CheckCircle size={15} /> Alterar Senha</>}
          </button>
        </form>
      </div>

      {/* Version management — admin only */}
      {user?.role === "admin" && <AppVersionPanel />}
    </div>
  );
}
