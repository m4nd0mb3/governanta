import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import api, { debtsApi } from "../services/api";
import { Plus, X, ArrowUpRight, ArrowDownLeft, DollarSign, Eye, Pencil } from "lucide-react";
import { format } from "date-fns";
import toast from "react-hot-toast";
import clsx from "clsx";

const schema = z.object({
  direction: z.enum(["receivable", "payable"]),
  counterpart_name: z.string().min(1),
  counterpart_phone: z.string().optional(),
  description: z.string().min(1),
  total_amount: z.coerce.number().positive(),
  currency: z.string().default("AOA"),
  due_date: z.string().optional(),
  notes: z.string().optional(),
});

const editSchema = z.object({
  counterpart_name: z.string().min(1),
  counterpart_phone: z.string().optional(),
  description: z.string().min(1),
  total_amount: z.coerce.number().positive(),
  due_date: z.string().optional(),
  notes: z.string().optional(),
});

const paySchema = z.object({
  amount: z.coerce.number().positive(),
  date: z.string().min(1),
  account_id: z.coerce.number().optional(),
  notes: z.string().optional(),
});

type FormData = z.infer<typeof schema>;
type EditData = z.infer<typeof editSchema>;
type PayData = z.infer<typeof paySchema>;

function Modal({ open, onClose, children }: any) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-md shadow-xl max-h-[90vh] overflow-y-auto">{children}</div>
    </div>
  );
}

const STATUS_BADGE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700",
  partial: "bg-blue-100 text-blue-700",
  paid: "bg-green-100 text-green-700",
  overdue: "bg-red-100 text-red-600",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pendente", partial: "Parcial", paid: "Pago", overdue: "Em atraso",
};

const inputCls = "mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500";

export default function Dividas() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [payingId, setPayingId] = useState<number | null>(null);
  const [selectedDebt, setSelectedDebt] = useState<any>(null);
  const [editingDebt, setEditingDebt] = useState<any>(null);
  const [filter, setFilter] = useState<"all" | "receivable" | "payable">("all");

  const { data: debts = [] } = useQuery({
    queryKey: ["debts"],
    queryFn: () => debtsApi.list().then((r) => r.data),
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ["accounts"],
    queryFn: () => api.get("/accounts/list").then((r) => r.data),
  });

  const { data: summary } = useQuery({
    queryKey: ["debts-summary"],
    queryFn: () => debtsApi.list().then((r) => {
      const d = r.data;
      return {
        receivable: d.filter((x: any) => x.direction === "receivable" && x.status !== "paid").reduce((s: number, x: any) => s + (x.total_amount - x.paid_amount), 0),
        payable: d.filter((x: any) => x.direction === "payable" && x.status !== "paid").reduce((s: number, x: any) => s + (x.total_amount - x.paid_amount), 0),
      };
    }),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["debts"] });
    qc.invalidateQueries({ queryKey: ["debts-summary"] });
  };

  const createMutation = useMutation({
    mutationFn: (d: FormData) => debtsApi.create(d),
    onSuccess: () => { invalidate(); toast.success("Dívida criada!"); setShowForm(false); reset(); },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: EditData }) => debtsApi.update(id, data),
    onSuccess: (res) => {
      invalidate();
      toast.success("Dívida actualizada!");
      setEditingDebt(null);
      setSelectedDebt(res.data);
    },
  });

  const payMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: PayData }) => debtsApi.addPayment(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["debts"] });
      qc.invalidateQueries({ queryKey: ["transactions"] });
      qc.invalidateQueries({ queryKey: ["wallet"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Pagamento registado!");
      setPayingId(null);
      resetPay();
      // refresh selected debt if open
      if (selectedDebt) {
        debtsApi.list().then(r => {
          const updated = r.data.find((d: any) => d.id === selectedDebt.id);
          if (updated) setSelectedDebt(updated);
        });
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => debtsApi.delete(id),
    onSuccess: () => { invalidate(); toast.success("Removido"); setSelectedDebt(null); },
  });

  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: { direction: "receivable", currency: "AOA" } });
  const { register: regEdit, handleSubmit: handleEdit, reset: resetEdit } = useForm<EditData>({ resolver: zodResolver(editSchema) });
  const { register: regPay, handleSubmit: handlePay, reset: resetPay } = useForm<PayData>({ resolver: zodResolver(paySchema), defaultValues: { date: format(new Date(), "yyyy-MM-dd") } });

  const openEdit = (d: any) => {
    resetEdit({
      counterpart_name: d.counterpart_name,
      counterpart_phone: d.counterpart_phone || "",
      description: d.description,
      total_amount: d.total_amount,
      due_date: d.due_date || "",
      notes: d.notes || "",
    });
    setEditingDebt(d);
  };

  const fmt = (n: number) => new Intl.NumberFormat("pt-AO").format(Math.round(n));
  const filtered = filter === "all" ? debts : debts.filter((d: any) => d.direction === filter);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Dívidas</h1>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 text-white rounded-lg text-sm font-medium hover:bg-amber-600">
          <Plus size={15} /> Dívida
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center gap-2 text-green-600 mb-1"><ArrowDownLeft size={16} /><span className="text-xs font-medium">A receber</span></div>
          <div className="text-xl font-semibold text-green-600">{fmt(summary?.receivable || 0)} AOA</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-center gap-2 text-red-500 mb-1"><ArrowUpRight size={16} /><span className="text-xs font-medium">A pagar</span></div>
          <div className="text-xl font-semibold text-red-500">{fmt(summary?.payable || 0)} AOA</div>
        </div>
      </div>

      <div className="flex gap-1 bg-gray-100 p-1 rounded-lg w-fit">
        {[["all", "Todas"], ["receivable", "A receber"], ["payable", "A pagar"]].map(([v, l]) => (
          <button key={v} onClick={() => setFilter(v as any)} className={clsx("px-3 py-1 rounded-md text-xs font-medium transition-colors", filter === v ? "bg-white text-gray-900 shadow-sm" : "text-gray-500")}>{l}</button>
        ))}
      </div>

      <div className="space-y-2">
        {filtered.length === 0 && <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400 text-sm">Sem dívidas nesta categoria.</div>}
        {filtered.map((d: any) => {
          const remaining = d.total_amount - d.paid_amount;
          const pct = Math.min((d.paid_amount / d.total_amount) * 100, 100);
          return (
            <div key={d.id} className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={clsx("w-6 h-6 rounded-full flex items-center justify-center text-xs flex-shrink-0",
                      d.direction === "receivable" ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600")}>
                      {d.direction === "receivable" ? "↓" : "↑"}
                    </span>
                    <span className="font-medium text-sm">{d.counterpart_name}</span>
                    <span className={clsx("text-xs px-2 py-0.5 rounded-full", STATUS_BADGE[d.status])}>{STATUS_LABELS[d.status] || d.status}</span>
                  </div>
                  <div className="text-xs text-gray-500 mt-1 ml-8">{d.description}</div>
                  {d.due_date && <div className="text-xs text-gray-400 ml-8">Vence: {d.due_date}</div>}
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-sm font-semibold">{fmt(remaining)} AOA</div>
                  <div className="text-xs text-gray-400">de {fmt(d.total_amount)}</div>
                </div>
              </div>
              <div className="bg-gray-100 rounded-full h-1.5 mb-3">
                <div className="bg-amber-500 h-1.5 rounded-full" style={{ width: `${pct}%` }} />
              </div>
              <div className="flex gap-2 flex-wrap">
                <button onClick={() => setSelectedDebt(d)} className="flex items-center gap-1 px-2.5 py-1 bg-gray-50 text-gray-600 rounded-lg text-xs font-medium hover:bg-gray-100">
                  <Eye size={12} /> Detalhes
                </button>
                {d.status !== "paid" && (
                  <button onClick={() => setPayingId(d.id)} className="flex items-center gap-1 px-2.5 py-1 bg-amber-50 text-amber-700 rounded-lg text-xs font-medium hover:bg-amber-100">
                    <DollarSign size={12} /> Registar pagamento
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Detail Modal */}
      <Modal open={!!selectedDebt} onClose={() => setSelectedDebt(null)}>
        {selectedDebt && (
          <>
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <div>
                <h3 className="font-semibold">{selectedDebt.counterpart_name}</h3>
                <span className={clsx("text-xs px-2 py-0.5 rounded-full", STATUS_BADGE[selectedDebt.status])}>{STATUS_LABELS[selectedDebt.status]}</span>
              </div>
              <button onClick={() => setSelectedDebt(null)}><X size={18} className="text-gray-400" /></button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-xs text-gray-400">Direcção</span><div>{selectedDebt.direction === "receivable" ? "A receber" : "A pagar"}</div></div>
                <div><span className="text-xs text-gray-400">Telefone</span><div>{selectedDebt.counterpart_phone || "—"}</div></div>
                <div><span className="text-xs text-gray-400">Total</span><div className="font-medium">{fmt(selectedDebt.total_amount)} {selectedDebt.currency}</div></div>
                <div><span className="text-xs text-gray-400">Pago</span><div className="font-medium text-green-600">{fmt(selectedDebt.paid_amount)} {selectedDebt.currency}</div></div>
                <div><span className="text-xs text-gray-400">Em falta</span><div className="font-medium text-red-500">{fmt(selectedDebt.total_amount - selectedDebt.paid_amount)} {selectedDebt.currency}</div></div>
                {selectedDebt.due_date && <div><span className="text-xs text-gray-400">Vencimento</span><div>{selectedDebt.due_date}</div></div>}
              </div>
              <div><span className="text-xs text-gray-400">Descrição</span><p className="text-sm mt-0.5">{selectedDebt.description}</p></div>
              {selectedDebt.notes && <div><span className="text-xs text-gray-400">Notas</span><p className="text-sm mt-0.5 italic text-gray-600">{selectedDebt.notes}</p></div>}

              {/* Payment history */}
              <div>
                <div className="text-sm font-medium mb-2">Histórico de pagamentos ({(selectedDebt.payments || []).length})</div>
                {(selectedDebt.payments || []).length === 0 && <p className="text-xs text-gray-400">Sem pagamentos registados.</p>}
                {(selectedDebt.payments || []).map((p: any) => (
                  <div key={p.id} className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0 text-sm">
                    <div>
                      <div className="text-xs text-gray-500">{p.date}</div>
                      {p.notes && <div className="text-xs text-gray-400 italic">{p.notes}</div>}
                    </div>
                    <span className="font-medium text-green-600">{fmt(p.amount)} AOA</span>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 flex-wrap pt-1">
                {selectedDebt.status !== "paid" && (
                  <button onClick={() => { setPayingId(selectedDebt.id); setSelectedDebt(null); }} className="flex items-center gap-1 px-3 py-1.5 bg-amber-50 text-amber-700 rounded-lg text-xs font-medium hover:bg-amber-100">
                    <DollarSign size={12} /> Registar pagamento
                  </button>
                )}
                <button onClick={() => openEdit(selectedDebt)} className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg text-xs font-medium hover:bg-blue-100">
                  <Pencil size={12} /> Editar
                </button>
                <button onClick={() => { if (confirm("Eliminar esta dívida?")) deleteMutation.mutate(selectedDebt.id); }} className="flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-500 rounded-lg text-xs font-medium hover:bg-red-100">
                  <X size={12} /> Eliminar
                </button>
              </div>
            </div>
          </>
        )}
      </Modal>

      {/* Edit Modal */}
      <Modal open={!!editingDebt} onClose={() => setEditingDebt(null)}>
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h3 className="font-semibold">Editar Dívida</h3>
          <button onClick={() => setEditingDebt(null)}><X size={18} className="text-gray-400" /></button>
        </div>
        <form onSubmit={handleEdit((d) => updateMutation.mutate({ id: editingDebt.id, data: d }))} className="p-5 space-y-3">
          <div><label className="text-xs font-medium text-gray-700">Nome *</label>
            <input {...regEdit("counterpart_name")} className={inputCls} /></div>
          <div><label className="text-xs font-medium text-gray-700">Telefone</label>
            <input {...regEdit("counterpart_phone")} className={inputCls} /></div>
          <div><label className="text-xs font-medium text-gray-700">Descrição *</label>
            <input {...regEdit("description")} className={inputCls} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Valor total (AOA) *</label>
              <input {...regEdit("total_amount")} type="number" className={inputCls} /></div>
            <div><label className="text-xs font-medium text-gray-700">Vencimento</label>
              <input {...regEdit("due_date")} type="date" className={inputCls} /></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Notas</label>
            <textarea {...regEdit("notes")} rows={2} className={inputCls + " resize-none"} /></div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setEditingDebt(null)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={updateMutation.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">{updateMutation.isPending ? "..." : "Guardar"}</button>
          </div>
        </form>
      </Modal>

      {/* New Debt Modal */}
      <Modal open={showForm} onClose={() => setShowForm(false)}>
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h3 className="font-semibold">Nova Dívida</h3>
          <button onClick={() => setShowForm(false)}><X size={18} className="text-gray-400" /></button>
        </div>
        <form onSubmit={handleSubmit((d) => createMutation.mutate(d))} className="p-5 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => reset({ ...watch(), direction: "receivable" })} className={clsx("py-2 rounded-lg text-sm font-medium border", watch("direction") === "receivable" ? "bg-green-500 text-white border-green-500" : "border-gray-300 text-gray-600")}>A receber</button>
            <button type="button" onClick={() => reset({ ...watch(), direction: "payable" })} className={clsx("py-2 rounded-lg text-sm font-medium border", watch("direction") === "payable" ? "bg-red-500 text-white border-red-500" : "border-gray-300 text-gray-600")}>A pagar</button>
          </div>
          <div><label className="text-xs font-medium text-gray-700">{watch("direction") === "receivable" ? "Devedor" : "Credor"} *</label>
            <input {...register("counterpart_name")} className={inputCls} /></div>
          <div><label className="text-xs font-medium text-gray-700">Telefone</label>
            <input {...register("counterpart_phone")} className={inputCls} /></div>
          <div><label className="text-xs font-medium text-gray-700">Descrição *</label>
            <input {...register("description")} className={inputCls} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Valor (AOA) *</label>
              <input {...register("total_amount")} type="number" className={inputCls} /></div>
            <div><label className="text-xs font-medium text-gray-700">Vencimento</label>
              <input {...register("due_date")} type="date" className={inputCls} /></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Notas</label>
            <textarea {...register("notes")} rows={2} className={inputCls + " resize-none"} /></div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={createMutation.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">{createMutation.isPending ? "..." : "Criar"}</button>
          </div>
        </form>
      </Modal>

      {/* Payment Modal */}
      <Modal open={!!payingId} onClose={() => setPayingId(null)}>
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h3 className="font-semibold">Registar Pagamento</h3>
          <button onClick={() => setPayingId(null)}><X size={18} className="text-gray-400" /></button>
        </div>
        <form onSubmit={handlePay((d) => payMutation.mutate({ id: payingId!, data: d }))} className="p-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Valor (AOA) *</label>
              <input {...regPay("amount")} type="number" className={inputCls} /></div>
            <div><label className="text-xs font-medium text-gray-700">Data *</label>
              <input {...regPay("date")} type="date" className={inputCls} /></div>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-700">Conta</label>
            <select {...regPay("account_id")} className={inputCls}>
              <option value="">Sem conta específica</option>
              {accounts.map((a: any) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Notas</label>
            <input {...regPay("notes")} className={inputCls} /></div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setPayingId(null)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={payMutation.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">Confirmar</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
