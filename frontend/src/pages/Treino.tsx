import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { trainingApi } from "../services/api";
import { Plus, X, CheckCircle, Scale } from "lucide-react";
import { format } from "date-fns";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import toast from "react-hot-toast";
import clsx from "clsx";

const sessionSchema = z.object({
  date: z.string().min(1),
  type: z.enum(["run", "strength", "walk", "rest", "cross"]),
  title: z.string().min(1),
  phase: z.enum(["phase1", "phase2", "phase3", "phase4"]).default("phase1"),
  planned_distance_km: z.coerce.number().optional(),
  notes: z.string().optional(),
});

const weightSchema = z.object({
  date: z.string().min(1),
  weight_kg: z.coerce.number().positive().max(300),
  notes: z.string().optional(),
});

const completeSchema = z.object({
  actual_distance_km: z.coerce.number().optional(),
  duration_minutes: z.coerce.number().optional(),
  avg_pace: z.string().optional(),
  rpe: z.coerce.number().min(1).max(10).optional(),
  notes: z.string().optional(),
});

type SessionData = z.infer<typeof sessionSchema>;
type WeightData = z.infer<typeof weightSchema>;
type CompleteData = z.infer<typeof completeSchema>;

function Modal({ open, onClose, children }: any) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-md shadow-xl max-h-[90vh] overflow-y-auto">{children}</div>
    </div>
  );
}

const TYPE_ICONS: Record<string, string> = { run: "🏃", strength: "💪", walk: "🚶", rest: "😴", cross: "🚴" };
const TYPE_LABELS: Record<string, string> = { run: "Corrida", strength: "Força", walk: "Caminhada", rest: "Descanso", cross: "Cross-training" };
const PHASE_LABELS: Record<string, string> = { phase1: "Fase 1 — Base", phase2: "Fase 2 — Construção", phase3: "Fase 3 — Resistência", phase4: "Fase 4 — Pico" };

export default function Treino() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [showWeight, setShowWeight] = useState(false);
  const [completingId, setCompletingId] = useState<number | null>(null);
  const [tab, setTab] = useState<"sessions" | "weight">("sessions");

  const { data: stats } = useQuery({ queryKey: ["training-stats"], queryFn: () => trainingApi.stats().then((r) => r.data) });
  const { data: sessions = [] } = useQuery({ queryKey: ["training-sessions"], queryFn: () => trainingApi.sessions({ limit: 30 }).then((r) => r.data) });
  const { data: weightLogs = [] } = useQuery({ queryKey: ["weight-logs"], queryFn: () => trainingApi.weightLogs().then((r) => r.data) });

  const createMutation = useMutation({ mutationFn: (d: SessionData) => trainingApi.createSession(d), onSuccess: () => { qc.invalidateQueries({ queryKey: ["training-sessions"] }); toast.success("Sessão criada!"); setShowForm(false); reset(); } });
  const completeMutation = useMutation({ mutationFn: ({ id, data }: { id: number; data: CompleteData }) => trainingApi.completeSession(id, data), onSuccess: () => { qc.invalidateQueries({ queryKey: ["training-sessions", "training-stats"] }); toast.success("✓ Sessão concluída!"); setCompletingId(null); resetComplete(); } });
  const addWeightMutation = useMutation({ mutationFn: (d: WeightData) => trainingApi.addWeightLog(d), onSuccess: () => { qc.invalidateQueries({ queryKey: ["weight-logs"] }); toast.success("Peso registado!"); setShowWeight(false); resetWeight(); } });

  const { register, handleSubmit, reset } = useForm<SessionData>({ resolver: zodResolver(sessionSchema), defaultValues: { type: "run", phase: "phase1", date: format(new Date(), "yyyy-MM-dd") } });
  const { register: regWeight, handleSubmit: handleWeight, reset: resetWeight } = useForm<WeightData>({ resolver: zodResolver(weightSchema), defaultValues: { date: format(new Date(), "yyyy-MM-dd") } });
  const { register: regComplete, handleSubmit: handleComplete, reset: resetComplete } = useForm<CompleteData>({ resolver: zodResolver(completeSchema) });

  const weightChartData = [...weightLogs].reverse().map((w: any) => ({ date: w.date.slice(5), peso: w.weight_kg }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Treino</h1>
        <div className="flex gap-2">
          <button onClick={() => setShowWeight(true)} className="flex items-center gap-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50"><Scale size={14} /> Peso</button>
          <button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 text-white rounded-lg text-sm font-medium hover:bg-amber-600"><Plus size={15} /> Sessão</button>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "Km esta semana", value: `${stats.weekly_km} km`, sub: `Meta: 18 km`, color: "text-blue-600" },
            { label: "Km este mês", value: `${stats.monthly_km} km`, color: "text-amber-600" },
            { label: "Maior corrida", value: `${stats.longest_run_km} km`, color: "text-green-600" },
            { label: "Peso atual", value: stats.current_weight ? `${stats.current_weight} kg` : "—", sub: "Meta: 80 kg", color: stats.current_weight && stats.current_weight > 80 ? "text-red-500" : "text-green-600" },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="text-xs text-gray-500 mb-1">{s.label}</div>
              <div className={clsx("text-xl font-semibold", s.color)}>{s.value}</div>
              {s.sub && <div className="text-xs text-gray-400">{s.sub}</div>}
            </div>
          ))}
        </div>
      )}

      {/* Phase badge */}
      {stats && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center gap-2">
          <span className="text-amber-600 font-medium text-sm">📋 {PHASE_LABELS[stats.phase]}</span>
          <span className="text-amber-500 text-xs">· Plano Ultramaratona 12 meses</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 p-1 rounded-lg w-fit">
        <button onClick={() => setTab("sessions")} className={clsx("px-3 py-1 rounded-md text-xs font-medium", tab === "sessions" ? "bg-white shadow-sm" : "text-gray-500")}>Sessões</button>
        <button onClick={() => setTab("weight")} className={clsx("px-3 py-1 rounded-md text-xs font-medium", tab === "weight" ? "bg-white shadow-sm" : "text-gray-500")}>Peso</button>
      </div>

      {tab === "sessions" && (
        <div className="space-y-2">
          {sessions.length === 0 && <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400 text-sm">Sem sessões. Adiciona a primeira!</div>}
          {sessions.map((s: any) => (
            <div key={s.id} className={clsx("bg-white rounded-xl border p-4 flex items-center gap-3", s.is_completed ? "border-green-200" : "border-gray-200")}>
              <span className="text-2xl flex-shrink-0">{TYPE_ICONS[s.type] || "🏃"}</span>
              <div className="flex-1 min-w-0">
                <div className={clsx("font-medium text-sm", s.is_completed && "text-gray-400 line-through")}>{s.title}</div>
                <div className="text-xs text-gray-400">{s.date} · {TYPE_LABELS[s.type]}</div>
                {s.actual_distance_km && <div className="text-xs text-blue-600 mt-0.5">✓ {s.actual_distance_km} km {s.duration_minutes && `· ${s.duration_minutes} min`} {s.avg_pace && `· ${s.avg_pace}/km`}</div>}
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                {s.planned_distance_km && !s.is_completed && <span className="text-xs text-gray-400">{s.planned_distance_km} km</span>}
                {!s.is_completed && (
                  <button onClick={() => setCompletingId(s.id)} className="p-1.5 text-green-500 hover:bg-green-50 rounded-lg">
                    <CheckCircle size={16} />
                  </button>
                )}
                {s.is_completed && <span className="text-green-500 text-xs font-medium">✓</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "weight" && (
        <div className="space-y-4">
          {weightChartData.length > 1 && (
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <h3 className="text-sm font-medium text-gray-700 mb-3">Evolução do peso</h3>
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={weightChartData}>
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis domain={["dataMin - 2", "dataMax + 2"]} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="peso" stroke="#C9A84C" strokeWidth={2} dot={{ fill: "#C9A84C", r: 3 }} name="Peso (kg)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            {weightLogs.length === 0 && <div className="p-8 text-center text-gray-400 text-sm">Sem registos de peso.</div>}
            {weightLogs.map((w: any, i: number) => (
              <div key={w.id} className={clsx("flex items-center justify-between px-4 py-3", i > 0 && "border-t border-gray-100")}>
                <span className="text-sm text-gray-500">{w.date}</span>
                <span className={clsx("text-sm font-semibold", w.weight_kg > 80 ? "text-red-500" : "text-green-600")}>{w.weight_kg} kg</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* New Session Modal */}
      <Modal open={showForm} onClose={() => setShowForm(false)}>
        <div className="flex items-center justify-between px-5 py-4 border-b"><h3 className="font-semibold">Nova Sessão</h3><button onClick={() => setShowForm(false)}><X size={18} className="text-gray-400" /></button></div>
        <form onSubmit={handleSubmit((d) => createMutation.mutate(d))} className="p-5 space-y-3">
          <div><label className="text-xs font-medium text-gray-700">Título *</label><input {...register("title")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="Ex: Corrida suave 5 km" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Tipo</label>
              <select {...register("type")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
                {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></div>
            <div><label className="text-xs font-medium text-gray-700">Data *</label><input {...register("date")} type="date" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Fase</label>
              <select {...register("phase")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
                {Object.entries(PHASE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></div>
            <div><label className="text-xs font-medium text-gray-700">Distância planeada (km)</label><input {...register("planned_distance_km")} type="number" step="0.1" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Notas</label><textarea {...register("notes")} rows={2} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" /></div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={createMutation.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">Criar</button>
          </div>
        </form>
      </Modal>

      {/* Complete Session Modal */}
      <Modal open={!!completingId} onClose={() => setCompletingId(null)}>
        <div className="flex items-center justify-between px-5 py-4 border-b"><h3 className="font-semibold">Concluir Sessão</h3><button onClick={() => setCompletingId(null)}><X size={18} className="text-gray-400" /></button></div>
        <form onSubmit={handleComplete((d) => completeMutation.mutate({ id: completingId!, data: d }))} className="p-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Distância real (km)</label><input {...regComplete("actual_distance_km")} type="number" step="0.1" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
            <div><label className="text-xs font-medium text-gray-700">Duração (min)</label><input {...regComplete("duration_minutes")} type="number" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Ritmo médio (min/km)</label><input {...regComplete("avg_pace")} placeholder="5:30" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
            <div><label className="text-xs font-medium text-gray-700">Esforço percebido (1-10)</label><input {...regComplete("rpe")} type="number" min={1} max={10} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Notas</label><textarea {...regComplete("notes")} rows={2} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" /></div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setCompletingId(null)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={completeMutation.isPending} className="flex-1 py-2 bg-green-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">Concluir ✓</button>
          </div>
        </form>
      </Modal>

      {/* Weight Modal */}
      <Modal open={showWeight} onClose={() => setShowWeight(false)}>
        <div className="flex items-center justify-between px-5 py-4 border-b"><h3 className="font-semibold">Registar Peso</h3><button onClick={() => setShowWeight(false)}><X size={18} className="text-gray-400" /></button></div>
        <form onSubmit={handleWeight((d) => addWeightMutation.mutate(d))} className="p-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Peso (kg) *</label><input {...regWeight("weight_kg")} type="number" step="0.1" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
            <div><label className="text-xs font-medium text-gray-700">Data *</label><input {...regWeight("date")} type="date" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setShowWeight(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={addWeightMutation.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">Guardar</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
