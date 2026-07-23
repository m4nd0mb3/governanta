import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { contractsApi, propertiesApi } from "../services/api";
import { Plus, X, CreditCard, ChevronDown, ChevronUp, Pencil, Trash2 } from "lucide-react";
import { format } from "date-fns";
import toast from "react-hot-toast";
import clsx from "clsx";

const schema = z.object({
  tenant_name: z.string().min(1),
  tenant_phone: z.string().optional(),
  tenant_email: z.string().email().optional().or(z.literal("")),
  property_id: z.coerce.number().optional(),
  monthly_amount: z.coerce.number().positive(),
  currency: z.string().default("AOA"),
  start_date: z.string().min(1),
  end_date: z.string().optional(),
  due_day: z.coerce.number().min(1).max(28).default(1),
  deposit_amount: z.coerce.number().optional(),
  notes: z.string().optional(),
  auto_renew: z.boolean().default(false),
});

const editSchema = z.object({
  tenant_name: z.string().min(1),
  tenant_phone: z.string().optional(),
  monthly_amount: z.coerce.number().positive(),
  end_date: z.string().optional(),
  status: z.enum(["active", "pending", "expired", "cancelled"]),
  notes: z.string().optional(),
  auto_renew: z.boolean().default(false),
});

const paySchema = z.object({
  reference_month: z.string().min(7),
  paid_date: z.string().min(1),
  amount_paid: z.coerce.number().positive(),
  notes: z.string().optional(),
});

type FormData = z.infer<typeof schema>;
type EditData = z.infer<typeof editSchema>;
type PayData = z.infer<typeof paySchema>;

const STATUS_BADGE: Record<string, string> = {
  active: "bg-green-100 text-green-700",
  expired: "bg-gray-100 text-gray-500",
  cancelled: "bg-red-100 text-red-600",
  pending: "bg-amber-100 text-amber-700",
};

const STATUS_LABELS: Record<string, string> = {
  active: "Activo", expired: "Expirado", cancelled: "Cancelado", pending: "Pendente",
};

function Modal({ open, onClose, children }: any) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">{children}</div>
    </div>
  );
}

const inputCls = "mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500";

export default function Contratos() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [payingId, setPayingId] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [editingContract, setEditingContract] = useState<any>(null);

  const { data: contracts = [] } = useQuery({
    queryKey: ["contracts"],
    queryFn: () => contractsApi.list().then((r) => r.data),
  });

  const { data: properties = [] } = useQuery({
    queryKey: ["properties"],
    queryFn: () => propertiesApi.list().then((r) => r.data),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["contracts"] });

  const createMutation = useMutation({
    mutationFn: (d: FormData) => contractsApi.create({ ...d, tenant_email: d.tenant_email || undefined }),
    onSuccess: () => { invalidate(); toast.success("Contrato criado!"); setShowForm(false); reset(); },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: EditData }) => contractsApi.update(id, data),
    onSuccess: () => { invalidate(); toast.success("Contrato actualizado!"); setEditingContract(null); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => contractsApi.delete(id),
    onSuccess: () => { invalidate(); toast.success("Contrato eliminado"); setExpandedId(null); },
  });

  const payMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: PayData }) => contractsApi.registerPayment(id, data),
    onSuccess: () => { invalidate(); toast.success("Pagamento registado!"); setPayingId(null); resetPay(); },
  });

  const { register, handleSubmit, reset } = useForm<FormData>({ resolver: zodResolver(schema) });
  const { register: regEdit, handleSubmit: handleEdit, reset: resetEdit } = useForm<EditData>({ resolver: zodResolver(editSchema) });
  const { register: regPay, handleSubmit: handlePay, reset: resetPay } = useForm<PayData>({
    resolver: zodResolver(paySchema),
    defaultValues: { paid_date: format(new Date(), "yyyy-MM-dd"), reference_month: format(new Date(), "yyyy-MM") },
  });

  const openEdit = (c: any) => {
    resetEdit({
      tenant_name: c.tenant_name,
      tenant_phone: c.tenant_phone || "",
      monthly_amount: c.monthly_amount,
      end_date: c.end_date || "",
      status: c.status,
      notes: c.notes || "",
      auto_renew: c.auto_renew,
    });
    setEditingContract(c);
  };

  const fmt = (n: number) => new Intl.NumberFormat("pt-AO").format(Math.round(n));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Contratos</h1>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 text-white rounded-lg text-sm font-medium hover:bg-amber-600">
          <Plus size={15} /> Contrato
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Activos", value: contracts.filter((c: any) => c.status === "active").length, color: "text-green-600" },
          { label: "Receita mensal", value: `${fmt(contracts.filter((c: any) => c.status === "active").reduce((s: number, c: any) => s + c.monthly_amount, 0))} AOA`, color: "text-amber-600" },
          { label: "Expirados", value: contracts.filter((c: any) => c.status === "expired").length, color: "text-gray-500" },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-xl border border-gray-200 p-4">
            <div className="text-xs text-gray-500 mb-1">{s.label}</div>
            <div className={clsx("text-xl font-semibold", s.color)}>{s.value}</div>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {contracts.length === 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400 text-sm">Sem contratos. Cria o primeiro!</div>
        )}
        {contracts.map((c: any) => (
          <div key={c.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="flex items-center gap-3 p-4 cursor-pointer hover:bg-gray-50" onClick={() => setExpandedId(expandedId === c.id ? null : c.id)}>
              <div className="w-10 h-10 bg-amber-50 rounded-lg flex items-center justify-center text-lg flex-shrink-0">🏠</div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm text-gray-900">{c.tenant_name}</div>
                <div className="text-xs text-gray-500">{c.property?.name || "Sem imóvel"} · Vence dia {c.due_day}</div>
              </div>
              <div className="text-right flex-shrink-0">
                <div className="text-sm font-semibold">{fmt(c.monthly_amount)} {c.currency}</div>
                <span className={clsx("text-xs px-2 py-0.5 rounded-full font-medium", STATUS_BADGE[c.status] || STATUS_BADGE.pending)}>
                  {STATUS_LABELS[c.status] || c.status}
                </span>
              </div>
              {expandedId === c.id ? <ChevronUp size={16} className="text-gray-400 flex-shrink-0" /> : <ChevronDown size={16} className="text-gray-400 flex-shrink-0" />}
            </div>

            {expandedId === c.id && (
              <div className="border-t border-gray-100 px-4 pb-4">
                <div className="grid grid-cols-2 gap-3 mt-3 text-xs text-gray-600">
                  <div><span className="text-gray-400">Email:</span> {c.tenant_email || "—"}</div>
                  <div><span className="text-gray-400">Telefone:</span> {c.tenant_phone || "—"}</div>
                  <div><span className="text-gray-400">Início:</span> {c.start_date}</div>
                  <div><span className="text-gray-400">Fim:</span> {c.end_date || "Indefinido"}</div>
                  <div><span className="text-gray-400">Depósito:</span> {c.deposit_amount ? `${fmt(c.deposit_amount)} AOA` : "—"}</div>
                  <div><span className="text-gray-400">Auto-renovar:</span> {c.auto_renew ? "Sim" : "Não"}</div>
                </div>
                {c.notes && <p className="text-xs text-gray-500 mt-2 italic">{c.notes}</p>}

                <div className="mt-3">
                  <div className="text-xs font-medium text-gray-500 mb-2">Histórico de pagamentos ({(c.rent_payments || []).length})</div>
                  {(c.rent_payments || []).slice(0, 5).map((p: any) => (
                    <div key={p.id} className="flex items-center justify-between py-1.5 text-xs border-b border-gray-50 last:border-0">
                      <span className="text-gray-600">{p.reference_month}</span>
                      <div className="text-right">
                        <span className={p.is_paid ? "text-green-600" : "text-red-500"}>
                          {p.is_paid ? `✓ ${fmt(p.amount_paid)} AOA` : `Pendente — ${fmt(p.amount_due)} AOA`}
                        </span>
                        {p.paid_date && <span className="text-gray-400 ml-2">({p.paid_date})</span>}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2 mt-3">
                  <button onClick={() => setPayingId(c.id)} className="flex items-center gap-1 px-3 py-1.5 bg-green-50 text-green-700 rounded-lg text-xs font-medium hover:bg-green-100">
                    <CreditCard size={13} /> Pagamento
                  </button>
                  <button onClick={() => openEdit(c)} className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg text-xs font-medium hover:bg-blue-100">
                    <Pencil size={13} /> Editar
                  </button>
                  <button onClick={() => { if (confirm("Eliminar este contrato?")) deleteMutation.mutate(c.id); }} className="flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-500 rounded-lg text-xs font-medium hover:bg-red-100">
                    <Trash2 size={13} /> Eliminar
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* New Contract Modal */}
      <Modal open={showForm} onClose={() => setShowForm(false)}>
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h3 className="font-semibold">Novo Contrato</h3>
          <button onClick={() => setShowForm(false)}><X size={18} className="text-gray-400" /></button>
        </div>
        <form onSubmit={handleSubmit((d) => createMutation.mutate(d))} className="p-5 space-y-3">
          <div><label className="text-xs font-medium text-gray-700">Inquilino *</label>
            <input {...register("tenant_name")} className={inputCls} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Telefone</label>
              <input {...register("tenant_phone")} className={inputCls} /></div>
            <div><label className="text-xs font-medium text-gray-700">Email</label>
              <input {...register("tenant_email")} type="email" className={inputCls} /></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Imóvel</label>
            <select {...register("property_id")} className={inputCls}>
              <option value="">Sem imóvel associado</option>
              {properties.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Valor mensal (AOA) *</label>
              <input {...register("monthly_amount")} type="number" className={inputCls} /></div>
            <div><label className="text-xs font-medium text-gray-700">Dia de vencimento</label>
              <input {...register("due_day")} type="number" min={1} max={28} className={inputCls} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Início *</label>
              <input {...register("start_date")} type="date" className={inputCls} /></div>
            <div><label className="text-xs font-medium text-gray-700">Fim</label>
              <input {...register("end_date")} type="date" className={inputCls} /></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Depósito (AOA)</label>
            <input {...register("deposit_amount")} type="number" className={inputCls} /></div>
          <div><label className="text-xs font-medium text-gray-700">Notas</label>
            <textarea {...register("notes")} rows={2} className={inputCls + " resize-none"} /></div>
          <div className="flex items-center gap-2">
            <input {...register("auto_renew")} type="checkbox" id="auto_renew" className="w-4 h-4 accent-amber-500" />
            <label htmlFor="auto_renew" className="text-xs text-gray-700">Auto-renovar no fim</label>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={createMutation.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">{createMutation.isPending ? "A guardar..." : "Criar"}</button>
          </div>
        </form>
      </Modal>

      {/* Edit Contract Modal */}
      <Modal open={!!editingContract} onClose={() => setEditingContract(null)}>
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h3 className="font-semibold">Editar Contrato</h3>
          <button onClick={() => setEditingContract(null)}><X size={18} className="text-gray-400" /></button>
        </div>
        <form onSubmit={handleEdit((d) => updateMutation.mutate({ id: editingContract.id, data: d }))} className="p-5 space-y-3">
          <div><label className="text-xs font-medium text-gray-700">Inquilino *</label>
            <input {...regEdit("tenant_name")} className={inputCls} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Telefone</label>
              <input {...regEdit("tenant_phone")} className={inputCls} /></div>
            <div><label className="text-xs font-medium text-gray-700">Valor mensal (AOA)</label>
              <input {...regEdit("monthly_amount")} type="number" className={inputCls} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Fim do contrato</label>
              <input {...regEdit("end_date")} type="date" className={inputCls} /></div>
            <div><label className="text-xs font-medium text-gray-700">Estado</label>
              <select {...regEdit("status")} className={inputCls}>
                <option value="active">Activo</option>
                <option value="pending">Pendente</option>
                <option value="expired">Expirado</option>
                <option value="cancelled">Cancelado</option>
              </select></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Notas</label>
            <textarea {...regEdit("notes")} rows={2} className={inputCls + " resize-none"} /></div>
          <div className="flex items-center gap-2">
            <input {...regEdit("auto_renew")} type="checkbox" id="edit_auto_renew" className="w-4 h-4 accent-amber-500" />
            <label htmlFor="edit_auto_renew" className="text-xs text-gray-700">Auto-renovar no fim</label>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setEditingContract(null)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={updateMutation.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">{updateMutation.isPending ? "A guardar..." : "Guardar"}</button>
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
          <div><label className="text-xs font-medium text-gray-700">Mês de referência *</label>
            <input {...regPay("reference_month")} type="month" className={inputCls} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Data de pagamento *</label>
              <input {...regPay("paid_date")} type="date" className={inputCls} /></div>
            <div><label className="text-xs font-medium text-gray-700">Valor pago (AOA) *</label>
              <input {...regPay("amount_paid")} type="number" className={inputCls} /></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Notas</label>
            <input {...regPay("notes")} className={inputCls} /></div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setPayingId(null)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={payMutation.isPending} className="flex-1 py-2 bg-green-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">Confirmar</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
