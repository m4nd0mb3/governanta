import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { eventsApi } from "../services/api";
import { Plus, X, CheckCircle, Calendar, MapPin } from "lucide-react";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isToday, parseISO } from "date-fns";
import { pt } from "date-fns/locale";
import toast from "react-hot-toast";
import clsx from "clsx";

const schema = z.object({
  title: z.string().min(1, "Título obrigatório"),
  type: z.enum(["personal", "training", "financial", "contract", "meeting", "reminder"]),
  start_datetime: z.string().min(1, "Data obrigatória"),
  end_datetime: z.string().optional(),
  location: z.string().optional(),
  description: z.string().optional(),
  reminder_minutes: z.coerce.number().default(30),
  color: z.string().default("#C9A84C"),
});
type FormData = z.infer<typeof schema>;

const TYPE_COLORS: Record<string, string> = {
  personal: "bg-gray-400",
  training: "bg-blue-500",
  financial: "bg-amber-500",
  contract: "bg-purple-500",
  meeting: "bg-green-500",
  reminder: "bg-red-400",
};

const TYPE_LABELS: Record<string, string> = {
  personal: "Pessoal", training: "Treino", financial: "Financeiro",
  contract: "Contrato", meeting: "Reunião", reminder: "Lembrete",
};

function Modal({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">{children}</div>
    </div>
  );
}

export default function Agenda() {
  const qc = useQueryClient();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [showForm, setShowForm] = useState(false);

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });

  const { data: events = [] } = useQuery({
    queryKey: ["events", format(monthStart, "yyyy-MM")],
    queryFn: () => eventsApi.list({
      from_date: monthStart.toISOString(),
      to_date: monthEnd.toISOString(),
    }).then((r) => r.data),
  });

  const createMutation = useMutation({
    mutationFn: (data: FormData) => eventsApi.create(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["events"] });
      toast.success("Evento criado!");
      setShowForm(false);
      reset();
    },
  });

  const completeMutation = useMutation({
    mutationFn: (id: number) => eventsApi.complete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["events"] }); toast.success("Concluído!"); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => eventsApi.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["events"] }); toast.success("Removido"); },
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: "personal",
      color: "#C9A84C",
      reminder_minutes: 30,
      start_datetime: selectedDay
        ? format(selectedDay, "yyyy-MM-dd") + "T09:00"
        : format(new Date(), "yyyy-MM-dd") + "T09:00",
    },
  });

  const dayEvents = (d: Date) =>
    events.filter((ev: any) => isSameDay(parseISO(ev.start_datetime), d));

  const selectedEvents = selectedDay ? dayEvents(selectedDay) : [];

  const prevMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1));
  const nextMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Agenda</h1>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 text-white rounded-lg text-sm font-medium hover:bg-amber-600 transition-colors"
        >
          <Plus size={15} /> Evento
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Calendar */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-4">
          {/* Month nav */}
          <div className="flex items-center justify-between mb-4">
            <button onClick={prevMonth} className="p-1.5 hover:bg-gray-100 rounded-lg">‹</button>
            <h2 className="text-sm font-semibold capitalize">
              {format(currentMonth, "MMMM yyyy", { locale: pt })}
            </h2>
            <button onClick={nextMonth} className="p-1.5 hover:bg-gray-100 rounded-lg">›</button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 mb-1">
            {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => (
              <div key={d} className="text-center text-xs text-gray-400 py-1 font-medium">{d}</div>
            ))}
          </div>

          {/* Days */}
          <div className="grid grid-cols-7 gap-0.5">
            {/* Offset for first day */}
            {Array.from({ length: (monthStart.getDay() + 6) % 7 }).map((_, i) => (
              <div key={`e${i}`} />
            ))}
            {days.map((day) => {
              const evs = dayEvents(day);
              const isSelected = selectedDay && isSameDay(day, selectedDay);
              return (
                <button
                  key={day.toISOString()}
                  onClick={() => setSelectedDay(day)}
                  className={clsx(
                    "aspect-square flex flex-col items-center justify-start p-1 rounded-lg text-xs transition-colors",
                    isToday(day) && "font-bold text-amber-600",
                    isSelected ? "bg-amber-500 text-white" : "hover:bg-gray-100",
                  )}
                >
                  <span>{format(day, "d")}</span>
                  {evs.length > 0 && (
                    <div className="flex gap-0.5 mt-0.5 flex-wrap justify-center">
                      {evs.slice(0, 3).map((ev: any) => (
                        <span key={ev.id} className={clsx("w-1.5 h-1.5 rounded-full", TYPE_COLORS[ev.type])} />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected day events */}
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <h3 className="text-sm font-semibold text-gray-700 mb-3">
            {selectedDay
              ? format(selectedDay, "d 'de' MMMM", { locale: pt })
              : "Selecciona um dia"}
          </h3>
          {!selectedDay && (
            <p className="text-sm text-gray-400">Clica num dia para ver os eventos.</p>
          )}
          {selectedDay && selectedEvents.length === 0 && (
            <p className="text-sm text-gray-400">Sem eventos neste dia.</p>
          )}
          <div className="space-y-2">
            {selectedEvents.map((ev: any) => (
              <div key={ev.id} className={clsx(
                "p-3 rounded-lg border-l-4 bg-gray-50",
                `border-l-[${ev.color || "#C9A84C"}]`
              )} style={{ borderLeftColor: ev.color || "#C9A84C" }}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <div className={clsx("text-xs font-medium mb-0.5", ev.is_completed && "line-through text-gray-400")}>
                      {ev.title}
                    </div>
                    <div className="text-xs text-gray-500">
                      {format(parseISO(ev.start_datetime), "HH:mm")}
                      {ev.location && <span className="ml-2 flex items-center gap-0.5 inline-flex"><MapPin size={9} />{ev.location}</span>}
                    </div>
                    <span className={clsx("text-[10px] px-1.5 py-0.5 rounded-full mt-1 inline-block", TYPE_COLORS[ev.type].replace("bg-", "bg-").replace("500", "100"), "text-gray-700")}>
                      {TYPE_LABELS[ev.type]}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {!ev.is_completed && (
                      <button onClick={() => completeMutation.mutate(ev.id)} className="p-1 text-green-500 hover:bg-green-50 rounded">
                        <CheckCircle size={14} />
                      </button>
                    )}
                    <button onClick={() => deleteMutation.mutate(ev.id)} className="p-1 text-red-400 hover:bg-red-50 rounded">
                      <X size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Add Event Modal */}
      <Modal open={showForm} onClose={() => setShowForm(false)}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h3 className="font-semibold text-gray-900">Novo Evento</h3>
          <button onClick={() => setShowForm(false)}><X size={18} className="text-gray-400" /></button>
        </div>
        <form onSubmit={handleSubmit((d) => createMutation.mutate(d))} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Título *</label>
            <input {...register("title")} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
            {errors.title && <p className="text-red-500 text-xs mt-1">{errors.title.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Tipo</label>
              <select {...register("type")} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
                {Object.entries(TYPE_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Lembrete (min antes)</label>
              <input {...register("reminder_minutes")} type="number" className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Início *</label>
              <input {...register("start_datetime")} type="datetime-local" className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Fim</label>
              <input {...register("end_datetime")} type="datetime-local" className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Local</label>
            <input {...register("location")} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="Ex: Escritório, Estádio..." />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Descrição</label>
            <textarea {...register("description")} rows={2} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" />
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600 hover:bg-gray-50">Cancelar</button>
            <button type="submit" disabled={createMutation.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium hover:bg-amber-600 disabled:opacity-50">
              {createMutation.isPending ? "A guardar..." : "Criar evento"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
