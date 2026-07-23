import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { propertiesApi } from "../services/api";
import { Plus, X, Wrench, Pencil } from "lucide-react";
import { format } from "date-fns";
import toast from "react-hot-toast";
import clsx from "clsx";

const schema = z.object({
  name: z.string().min(1),
  type: z.enum(["apartment", "house", "office", "land", "other"]),
  address: z.string().min(1),
  area_m2: z.coerce.number().optional(),
  market_value: z.coerce.number().optional(),
  purchase_value: z.coerce.number().optional(),
  purchase_date: z.string().optional(),
  notes: z.string().optional(),
});

const maintSchema = z.object({
  description: z.string().min(1),
  cost: z.coerce.number().optional(),
  date: z.string().min(1),
  performed_by: z.string().optional(),
  notes: z.string().optional(),
});

const editSchema = schema;
type FormData = z.infer<typeof schema>;
type EditData = z.infer<typeof editSchema>;
type MaintData = z.infer<typeof maintSchema>;

const TYPE_ICONS: Record<string, string> = { apartment: "🏠", house: "🏡", office: "🏢", land: "🌱", other: "🏗️" };
const TYPE_LABELS: Record<string, string> = { apartment: "Apartamento", house: "Casa", office: "Escritório", land: "Terreno", other: "Outro" };

function Modal({ open, onClose, children }: any) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">{children}</div>
    </div>
  );
}

export default function Imoveis() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [selectedProp, setSelectedProp] = useState<any>(null);
  const [editingProp, setEditingProp] = useState<any>(null);
  const [showMaint, setShowMaint] = useState(false);

  const { data: props = [] } = useQuery({
    queryKey: ["properties"],
    queryFn: () => propertiesApi.list().then((r) => r.data),
  });

  const createMutation = useMutation({
    mutationFn: (d: FormData) => propertiesApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["properties"] }); toast.success("Imóvel criado!"); setShowForm(false); reset(); },
  });

  const addMaintMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: MaintData }) => propertiesApi.addMaintenance(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["properties"] }); toast.success("Manutenção adicionada!"); setShowMaint(false); resetMaint(); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => propertiesApi.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["properties"] }); setSelectedProp(null); toast.success("Removido"); },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: EditData }) => propertiesApi.update(id, data),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["properties"] });
      setSelectedProp(res.data);
      setEditingProp(null);
      toast.success("Imóvel atualizado!");
    },
  });

  const { register, handleSubmit, reset } = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: { type: "apartment" } });
  const { register: regEdit, handleSubmit: handleEdit, reset: resetEdit } = useForm<EditData>({ resolver: zodResolver(editSchema) });

  const openEdit = (p: any) => {
    resetEdit({
      name: p.name,
      type: p.type,
      address: p.address,
      area_m2: p.area_m2 ?? undefined,
      market_value: p.market_value ?? undefined,
      purchase_value: p.purchase_value ?? undefined,
      purchase_date: p.purchase_date ?? undefined,
      notes: p.notes ?? undefined,
    });
    setEditingProp(p);
  };
  const { register: regMaint, handleSubmit: handleMaint, reset: resetMaint } = useForm<MaintData>({ resolver: zodResolver(maintSchema), defaultValues: { date: format(new Date(), "yyyy-MM-dd") } });

  const fmt = (n: number) => new Intl.NumberFormat("pt-AO").format(Math.round(n));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Imóveis</h1>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 text-white rounded-lg text-sm font-medium hover:bg-amber-600">
          <Plus size={15} /> Imóvel
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-xs text-gray-500 mb-1">Total imóveis</div>
          <div className="text-2xl font-semibold">{props.length}</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-xs text-gray-500 mb-1">Valor de mercado</div>
          <div className="text-lg font-semibold text-amber-600">
            {fmt(props.reduce((s: number, p: any) => s + (p.market_value || 0), 0))} AOA
          </div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-xs text-gray-500 mb-1">Área total</div>
          <div className="text-2xl font-semibold">{props.reduce((s: number, p: any) => s + (p.area_m2 || 0), 0).toFixed(0)} m²</div>
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {props.length === 0 && (
          <div className="col-span-2 bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400 text-sm">Sem imóveis. Adiciona o primeiro!</div>
        )}
        {props.map((p: any) => (
          <div key={p.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden cursor-pointer hover:shadow-md transition-shadow" onClick={() => setSelectedProp(p)}>
            <div className="h-28 bg-gradient-to-br from-amber-50 to-amber-100 flex items-center justify-center text-5xl">
              {TYPE_ICONS[p.type] || "🏠"}
            </div>
            <div className="p-4">
              <div className="font-semibold text-gray-900">{p.name}</div>
              <div className="text-xs text-gray-500 mt-0.5">{p.address}</div>
              <div className="flex items-center justify-between mt-3">
                <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{TYPE_LABELS[p.type]}</span>
                {p.market_value && <span className="text-sm font-medium text-amber-600">{fmt(p.market_value)} AOA</span>}
              </div>
              {p.area_m2 && <div className="text-xs text-gray-400 mt-1">{p.area_m2} m²</div>}
              {p.maintenances?.length > 0 && (
                <div className="flex items-center gap-1 mt-2 text-xs text-orange-500">
                  <Wrench size={11} /> {p.maintenances.length} manutenção(ões)
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Detail Modal */}
      <Modal open={!!selectedProp} onClose={() => setSelectedProp(null)}>
        {selectedProp && (
          <>
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <h3 className="font-semibold">{selectedProp.name}</h3>
              <button onClick={() => setSelectedProp(null)}><X size={18} className="text-gray-400" /></button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-gray-400 text-xs">Endereço</span><div>{selectedProp.address}</div></div>
                <div><span className="text-gray-400 text-xs">Tipo</span><div>{TYPE_LABELS[selectedProp.type]}</div></div>
                {selectedProp.area_m2 && <div><span className="text-gray-400 text-xs">Área</span><div>{selectedProp.area_m2} m²</div></div>}
                {selectedProp.market_value && <div><span className="text-gray-400 text-xs">Valor mercado</span><div>{fmt(selectedProp.market_value)} AOA</div></div>}
                {selectedProp.purchase_value && <div><span className="text-gray-400 text-xs">Valor compra</span><div>{fmt(selectedProp.purchase_value)} AOA</div></div>}
                {selectedProp.purchase_date && <div><span className="text-gray-400 text-xs">Data compra</span><div>{selectedProp.purchase_date}</div></div>}
              </div>
              {selectedProp.notes && <p className="text-sm text-gray-500 italic">{selectedProp.notes}</p>}

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium">Manutenções</span>
                  <button onClick={() => setShowMaint(true)} className="text-xs text-amber-600 hover:underline">+ Adicionar</button>
                </div>
                {(selectedProp.maintenances || []).length === 0 && <p className="text-xs text-gray-400">Sem manutenções registadas.</p>}
                {(selectedProp.maintenances || []).map((m: any) => (
                  <div key={m.id} className="flex items-start justify-between py-2 border-b border-gray-100 text-sm">
                    <div>
                      <div className="font-medium text-xs">{m.description}</div>
                      <div className="text-xs text-gray-400">{m.date} {m.performed_by && `· ${m.performed_by}`}</div>
                    </div>
                    {m.cost && <span className="text-xs text-red-500 flex-shrink-0">{fmt(m.cost)} AOA</span>}
                  </div>
                ))}
              </div>

              <div className="flex gap-3">
                <button onClick={() => openEdit(selectedProp)} className="flex-1 flex items-center justify-center gap-1.5 py-2 border border-blue-200 text-blue-600 rounded-lg text-sm hover:bg-blue-50">
                  <Pencil size={14} /> Editar
                </button>
                <button onClick={() => { if (confirm("Eliminar imóvel?")) deleteMutation.mutate(selectedProp.id); }} className="flex-1 py-2 border border-red-200 text-red-500 rounded-lg text-sm hover:bg-red-50">
                  Eliminar imóvel
                </button>
              </div>
            </div>
          </>
        )}
      </Modal>

      {/* Maint Modal */}
      <Modal open={showMaint} onClose={() => setShowMaint(false)}>
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h3 className="font-semibold">Nova Manutenção</h3>
          <button onClick={() => setShowMaint(false)}><X size={18} className="text-gray-400" /></button>
        </div>
        <form onSubmit={handleMaint((d) => addMaintMutation.mutate({ id: selectedProp.id, data: d }))} className="p-5 space-y-3">
          <div><label className="text-xs font-medium text-gray-700">Descrição *</label>
            <input {...regMaint("description")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Custo (AOA)</label>
              <input {...regMaint("cost")} type="number" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
            <div><label className="text-xs font-medium text-gray-700">Data *</label>
              <input {...regMaint("date")} type="date" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Realizado por</label>
            <input {...regMaint("performed_by")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          <div><label className="text-xs font-medium text-gray-700">Notas</label>
            <textarea {...regMaint("notes")} rows={2} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" /></div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setShowMaint(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={addMaintMutation.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">Guardar</button>
          </div>
        </form>
      </Modal>

      {/* Edit Property Modal */}
      <Modal open={!!editingProp} onClose={() => setEditingProp(null)}>
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h3 className="font-semibold">Editar Imóvel</h3>
          <button onClick={() => setEditingProp(null)}><X size={18} className="text-gray-400" /></button>
        </div>
        <form onSubmit={handleEdit((d) => updateMutation.mutate({ id: editingProp.id, data: d }))} className="p-5 space-y-3">
          <div><label className="text-xs font-medium text-gray-700">Nome *</label>
            <input {...regEdit("name")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Tipo</label>
              <select {...regEdit("type")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
                {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></div>
            <div><label className="text-xs font-medium text-gray-700">Área (m²)</label>
              <input {...regEdit("area_m2")} type="number" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Endereço *</label>
            <input {...regEdit("address")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Valor mercado (AOA)</label>
              <input {...regEdit("market_value")} type="number" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
            <div><label className="text-xs font-medium text-gray-700">Valor compra (AOA)</label>
              <input {...regEdit("purchase_value")} type="number" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Data compra</label>
            <input {...regEdit("purchase_date")} type="date" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          <div><label className="text-xs font-medium text-gray-700">Notas</label>
            <textarea {...regEdit("notes")} rows={2} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" /></div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setEditingProp(null)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={updateMutation.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">{updateMutation.isPending ? "..." : "Guardar"}</button>
          </div>
        </form>
      </Modal>

      {/* New Property Modal */}
      <Modal open={showForm} onClose={() => setShowForm(false)}>
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h3 className="font-semibold">Novo Imóvel</h3>
          <button onClick={() => setShowForm(false)}><X size={18} className="text-gray-400" /></button>
        </div>
        <form onSubmit={handleSubmit((d) => createMutation.mutate(d))} className="p-5 space-y-3">
          <div><label className="text-xs font-medium text-gray-700">Nome *</label>
            <input {...register("name")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" placeholder="Ex: Apartamento A04" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Tipo</label>
              <select {...register("type")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
                {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></div>
            <div><label className="text-xs font-medium text-gray-700">Área (m²)</label>
              <input {...register("area_m2")} type="number" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Endereço *</label>
            <input {...register("address")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Valor mercado (AOA)</label>
              <input {...register("market_value")} type="number" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
            <div><label className="text-xs font-medium text-gray-700">Valor compra (AOA)</label>
              <input {...register("purchase_value")} type="number" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Data compra</label>
            <input {...register("purchase_date")} type="date" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" /></div>
          <div><label className="text-xs font-medium text-gray-700">Notas</label>
            <textarea {...register("notes")} rows={2} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" /></div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={createMutation.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">{createMutation.isPending ? "..." : "Criar"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
