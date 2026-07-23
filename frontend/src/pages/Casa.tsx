import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import api from "../services/api";
import { Plus, X, CheckCircle, Circle, ShoppingCart, Zap, Wifi, Droplets, Home, Copy, Check } from "lucide-react";
import { format } from "date-fns";
import { pt } from "date-fns/locale";
import toast from "react-hot-toast";
import clsx from "clsx";

const houseBillsApi = {
  summary: ()          => api.get("/house/bills/"),
  list:    ()          => api.get("/house/bills/list"),
  create:  (d: object) => api.post("/house/bills/", d),
  pay:     (id: number, d: object) => api.post(`/house/bills/${id}/pay`, d),
  delete:  (id: number) => api.delete(`/house/bills/${id}`),
};
const shoppingApi = {
  list:      (params?: object)      => api.get("/house/shopping/", { params }),
  create:    (d: object)            => api.post("/house/shopping/", d),
  update:    (id: number, d: object)=> api.put(`/house/shopping/${id}`, d),
  delete:    (id: number)           => api.delete(`/house/shopping/${id}`),
  duplicate: (id: number)           => api.post(`/house/shopping/${id}/duplicate`),
  addItem:   (lid: number, d: object)=> api.post(`/house/shopping/${lid}/items`, d),
  toggleItem:(lid: number, iid: number)=> api.post(`/house/shopping/${lid}/items/${iid}/toggle`),
  deleteItem:(lid: number, iid: number)=> api.delete(`/house/shopping/${lid}/items/${iid}`),
};

const billSchema = z.object({
  name: z.string().min(1),
  category: z.string().optional(),
  amount: z.coerce.number().positive(),
  frequency: z.enum(["once","weekly","monthly","bimonthly","quarterly","semiannual","annual"]).default("monthly"),
  due_day: z.coerce.number().min(1).max(28).default(10),
  supplier: z.string().optional(),
  auto_generate: z.boolean().default(true),
  reminder_days: z.coerce.number().default(3),
  icon: z.string().default("zap"),
  color: z.string().default("#3B8BD4"),
});
const paySchema = z.object({
  paid_date: z.string().min(1),
  paid_amount: z.coerce.number().positive(),
});
const listSchema = z.object({
  name: z.string().min(1),
  budget: z.coerce.number().optional(),
  planned_date: z.string().optional(),
  notes: z.string().optional(),
});
const itemSchema = z.object({
  name: z.string().min(1),
  quantity: z.coerce.number().default(1),
  unit: z.string().optional(),
  estimated_price: z.coerce.number().optional(),
  category: z.string().optional(),
  priority: z.coerce.number().min(1).max(3).default(2),
});

type BillData = z.infer<typeof billSchema>;
type PayData = z.infer<typeof paySchema>;
type ListData = z.infer<typeof listSchema>;
type ItemData = z.infer<typeof itemSchema>;

const BILL_ICONS: Record<string,any> = { zap:<Zap size={14}/>, wifi:<Wifi size={14}/>, droplets:<Droplets size={14}/>, home:<Home size={14}/> };
const FREQ_LABELS: Record<string,string> = { once:"Única", weekly:"Semanal", monthly:"Mensal", bimonthly:"Bimestral", quarterly:"Trimestral", semiannual:"Semestral", annual:"Anual" };
const STATUS_BADGE: Record<string,string> = { pending:"bg-amber-100 text-amber-700", paid:"bg-green-100 text-green-700", overdue:"bg-red-100 text-red-600", skipped:"bg-gray-100 text-gray-500" };
const STATUS_LABELS: Record<string,string> = { pending:"Pendente", paid:"Pago", overdue:"Em atraso", skipped:"Ignorado" };
const PRIORITY_BADGE: Record<number,string> = { 1:"bg-red-100 text-red-600", 2:"bg-gray-100 text-gray-600", 3:"bg-blue-50 text-blue-500" };
const PRIORITY_LABELS: Record<number,string> = { 1:"Urgente", 2:"Normal", 3:"Pode esperar" };
const fmtAOA = (n: number) => new Intl.NumberFormat("pt-AO").format(Math.round(n||0)) + " AOA";

function Modal({ open, onClose, title, children }: any) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-md shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b"><h3 className="font-semibold">{title}</h3><button onClick={onClose}><X size={18} className="text-gray-400"/></button></div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

const TABS = ["Contas da casa","Lista de compras"];

export default function Casa() {
  const qc = useQueryClient();
  const [tab, setTab] = useState(0);
  const [showBillForm, setShowBillForm] = useState(false);
  const [payingId, setPayingId] = useState<number|null>(null);
  const [showListForm, setShowListForm] = useState(false);
  const [activeList, setActiveList] = useState<any>(null);
  const [showItemForm, setShowItemForm] = useState(false);

  const { data: billSummary } = useQuery({ queryKey:["house-bills"], queryFn:()=>houseBillsApi.summary().then(r=>r.data) });
  const { data: shoppingLists=[] } = useQuery({ queryKey:["shopping"], queryFn:()=>shoppingApi.list().then(r=>r.data) });
  const { data: activeListData, refetch:refetchList } = useQuery({ queryKey:["shopping-detail",activeList?.id], queryFn:()=>shoppingApi.list().then(r=>r.data.find((l:any)=>l.id===activeList?.id)), enabled:!!activeList });

  const bills = billSummary?.bills || [];

  const cBill = useMutation({ mutationFn:(d:BillData)=>houseBillsApi.create(d), onSuccess:()=>{ qc.invalidateQueries({queryKey:["house-bills"]}); toast.success("Conta criada!"); setShowBillForm(false); resetBill(); } });
  const payBill = useMutation({ mutationFn:({id,data}:{id:number,data:PayData})=>houseBillsApi.pay(id,data), onSuccess:()=>{ qc.invalidateQueries({queryKey:["house-bills"]}); toast.success("✓ Pago! Próxima gerada automaticamente."); setPayingId(null); resetPay(); } });
  const dBill = useMutation({ mutationFn:(id:number)=>houseBillsApi.delete(id), onSuccess:()=>qc.invalidateQueries({queryKey:["house-bills"]}) });
  const cList = useMutation({ mutationFn:(d:ListData)=>shoppingApi.create(d), onSuccess:()=>{ qc.invalidateQueries({queryKey:["shopping"]}); toast.success("Lista criada!"); setShowListForm(false); resetList(); } });
  const dupList = useMutation({ mutationFn:(id:number)=>shoppingApi.duplicate(id), onSuccess:()=>{ qc.invalidateQueries({queryKey:["shopping"]}); toast.success("Lista duplicada!"); } });
  const dList = useMutation({ mutationFn:(id:number)=>shoppingApi.delete(id), onSuccess:()=>{ qc.invalidateQueries({queryKey:["shopping"]}); setActiveList(null); } });
  const cItem = useMutation({ mutationFn:({lid,data}:{lid:number,data:ItemData})=>shoppingApi.addItem(lid,data), onSuccess:()=>{ qc.invalidateQueries({queryKey:["shopping","shopping-detail",activeList?.id]}); resetItem(); setShowItemForm(false); } });
  const toggleItem = useMutation({ mutationFn:({lid,iid}:{lid:number,iid:number})=>shoppingApi.toggleItem(lid,iid), onSuccess:()=>qc.invalidateQueries({queryKey:["shopping","shopping-detail",activeList?.id]}) });
  const dItem = useMutation({ mutationFn:({lid,iid}:{lid:number,iid:number})=>shoppingApi.deleteItem(lid,iid), onSuccess:()=>qc.invalidateQueries({queryKey:["shopping","shopping-detail",activeList?.id]}) });

  const { register:rBill, handleSubmit:hBill, reset:resetBill } = useForm<BillData>({ resolver:zodResolver(billSchema), defaultValues:{frequency:"monthly",due_day:10,auto_generate:true,reminder_days:3,icon:"zap",color:"#3B8BD4"} });
  const { register:rPay, handleSubmit:hPay, reset:resetPay } = useForm<PayData>({ resolver:zodResolver(paySchema), defaultValues:{paid_date:format(new Date(),"yyyy-MM-dd")} });
  const { register:rList, handleSubmit:hList, reset:resetList } = useForm<ListData>({ resolver:zodResolver(listSchema) });
  const { register:rItem, handleSubmit:hItem, reset:resetItem } = useForm<ItemData>({ resolver:zodResolver(itemSchema), defaultValues:{quantity:1,priority:2} });

  const currentList = activeListData || activeList;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">🏡 Gestão de Casa</h1>
        <button
          onClick={tab===0?()=>setShowBillForm(true):()=>setShowListForm(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 text-white rounded-lg text-sm font-medium hover:bg-amber-600"
        >
          <Plus size={15}/> {tab===0?"Conta":"Nova lista"}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-0 bg-gray-100 p-1 rounded-xl w-fit">
        {TABS.map((t,i)=>(
          <button key={t} onClick={()=>{setTab(i);setActiveList(null);}} className={clsx("px-4 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap",tab===i?"bg-white shadow-sm text-gray-900":"text-gray-500")}>{t}</button>
        ))}
      </div>

      {/* ── CONTAS DA CASA ── */}
      {tab===0 && (
        <div className="space-y-4">
          {/* Summary cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              {label:"Pendentes",val:billSummary?.pending_count||0,sub:fmtAOA(billSummary?.pending_total||0),color:"text-amber-600"},
              {label:"Em atraso",val:billSummary?.overdue_count||0,sub:"contas",color:"text-red-500"},
              {label:"Pago este mês",val:fmtAOA(billSummary?.paid_this_month||0),sub:"total pago",color:"text-green-600"},
              {label:"Total contas",val:bills.length,sub:"registadas",color:"text-gray-700"},
            ].map(s=>(
              <div key={s.label} className="bg-white rounded-xl border border-gray-200 p-4">
                <div className="text-xs text-gray-500 mb-1">{s.label}</div>
                <div className={clsx("text-xl font-semibold",s.color)}>{s.val}</div>
                <div className="text-xs text-gray-400">{s.sub}</div>
              </div>
            ))}
          </div>

          {/* Bills list */}
          <div className="space-y-2">
            {bills.length===0&&<div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400 text-sm">Sem contas. Adiciona a primeira!</div>}
            {bills.map((b:any)=>(
              <div key={b.id} className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-white text-sm" style={{backgroundColor:b.color}}>
                  {BILL_ICONS[b.icon]||<Zap size={14}/>}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm">{b.name}</div>
                  <div className="text-xs text-gray-400">
                    {FREQ_LABELS[b.frequency]} · Dia {b.due_day}
                    {b.supplier&&` · ${b.supplier}`}
                  </div>
                  {b.due_date&&<div className="text-xs text-gray-400 mt-0.5">Vence: {format(new Date(b.due_date),"dd/MM/yyyy",{locale:pt})}</div>}
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="font-semibold text-sm">{fmtAOA(b.amount)}</div>
                  <span className={clsx("text-xs px-2 py-0.5 rounded-full font-medium",STATUS_BADGE[b.status])}>{STATUS_LABELS[b.status]}</span>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  {b.status!=="paid"&&(
                    <button onClick={()=>setPayingId(b.id)} className="px-2 py-1.5 bg-green-50 text-green-600 rounded-lg text-xs font-medium hover:bg-green-100">Pagar</button>
                  )}
                  <button onClick={()=>dBill.mutate(b.id)} className="p-1.5 text-gray-300 hover:text-red-400 rounded-lg"><X size={14}/></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── LISTA DE COMPRAS ── */}
      {tab===1 && (
        <div className="space-y-4">
          {!activeList ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {shoppingLists.length===0&&<div className="col-span-2 bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-400 text-sm">Sem listas. Cria a primeira!</div>}
                {shoppingLists.map((lst:any)=>{
                  const pct = lst.items_count>0?Math.round((lst.items_done/lst.items_count)*100):0;
                  return (
                    <button key={lst.id} onClick={()=>setActiveList(lst)} className="text-left bg-white rounded-xl border border-gray-200 p-4 hover:shadow-md transition-shadow">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <div className="font-medium text-sm">{lst.name}</div>
                          <div className="text-xs text-gray-400 mt-0.5">
                            {lst.items_done}/{lst.items_count} itens
                            {lst.budget&&` · Orçamento: ${fmtAOA(lst.budget)}`}
                          </div>
                        </div>
                        <div className="flex gap-1">
                          {lst.is_completed?<span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">✓ Completa</span>:
                            lst.frequency?<span className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full">{FREQ_LABELS[lst.frequency]}</span>:null}
                        </div>
                      </div>
                      <div className="bg-gray-100 rounded-full h-1.5 mt-2">
                        <div className="bg-amber-500 h-1.5 rounded-full transition-all" style={{width:`${pct}%`}}/>
                      </div>
                      <div className="flex justify-between items-center mt-2">
                        <span className="text-xs text-gray-400">{pct}% completa</span>
                        {lst.frequency&&(
                          <button onClick={e=>{e.stopPropagation();dupList.mutate(lst.id);}} className="flex items-center gap-1 text-xs text-gray-400 hover:text-amber-600 px-1.5 py-0.5 rounded">
                            <Copy size={10}/> Usar agora
                          </button>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-4">
                <button onClick={()=>setActiveList(null)} className="text-sm text-gray-500 hover:text-gray-700">← Listas</button>
                <div className="flex gap-2">
                  <button onClick={()=>setShowItemForm(true)} className="flex items-center gap-1 px-3 py-1.5 bg-amber-500 text-white rounded-lg text-sm font-medium">
                    <Plus size={14}/> Item
                  </button>
                  <button onClick={()=>{if(confirm("Eliminar lista?"))dList.mutate(activeList.id);}} className="px-3 py-1.5 border border-red-200 text-red-500 rounded-lg text-sm hover:bg-red-50">Eliminar</button>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="font-semibold">{currentList?.name}</div>
                  {currentList?.budget&&<span className="text-sm text-amber-600 font-medium">Orçamento: {fmtAOA(currentList.budget)}</span>}
                </div>
                {currentList?.items_count>0&&(
                  <>
                    <div className="bg-gray-100 rounded-full h-2 mb-1">
                      <div className="bg-amber-500 h-2 rounded-full transition-all" style={{width:`${Math.round((currentList.items_done/currentList.items_count)*100)}%`}}/>
                    </div>
                    <div className="text-xs text-gray-400">{currentList.items_done} de {currentList.items_count} itens comprados</div>
                  </>
                )}
              </div>

              {/* Items grouped by category */}
              <div className="space-y-2">
                {(!currentList?.items||currentList.items.length===0)&&(
                  <div className="bg-white rounded-xl border border-gray-200 p-6 text-center text-gray-400 text-sm">Sem itens. Adiciona o primeiro!</div>
                )}
                {(currentList?.items||[]).map((item:any)=>(
                  <div key={item.id} className={clsx("bg-white rounded-xl border px-4 py-3 flex items-center gap-3 transition-all",item.is_purchased?"border-green-200 opacity-60":"border-gray-200")}>
                    <button onClick={()=>toggleItem.mutate({lid:activeList.id,iid:item.id})} className="flex-shrink-0">
                      {item.is_purchased
                        ? <CheckCircle size={18} className="text-green-500"/>
                        : <Circle size={18} className="text-gray-300"/>
                      }
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className={clsx("text-sm font-medium",item.is_purchased&&"line-through text-gray-400")}>{item.name}</div>
                      <div className="text-xs text-gray-400">
                        {item.quantity}{item.unit&&` ${item.unit}`}
                        {item.estimated_price&&` · ~${fmtAOA(item.estimated_price)}`}
                        {item.category&&` · ${item.category}`}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={clsx("text-xs px-1.5 py-0.5 rounded",PRIORITY_BADGE[item.priority])}>{PRIORITY_LABELS[item.priority]}</span>
                      <button onClick={()=>dItem.mutate({lid:activeList.id,iid:item.id})} className="p-1 text-gray-300 hover:text-red-400"><X size={12}/></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══ MODALS ══ */}

      <Modal open={showBillForm} onClose={()=>setShowBillForm(false)} title="Nova Conta da Casa">
        <form onSubmit={hBill(d=>cBill.mutate(d))} className="space-y-3">
          <div><label className="text-xs font-medium text-gray-700">Nome *</label><input {...rBill("name")} placeholder="Ex: Energia eléctrica, Internet..." className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Valor (AOA) *</label><input {...rBill("amount")} type="number" step="0.01" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
            <div><label className="text-xs font-medium text-gray-700">Frequência</label>
              <select {...rBill("frequency")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
                {Object.entries(FREQ_LABELS).map(([v,l])=><option key={v} value={v}>{l}</option>)}
              </select></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Dia de vencimento</label><input {...rBill("due_day")} type="number" min={1} max={28} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
            <div><label className="text-xs font-medium text-gray-700">Fornecedor</label><input {...rBill("supplier")} placeholder="Ex: ENDE, EPAL..." className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Ícone</label>
            <select {...rBill("icon")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
              <option value="zap">⚡ Energia</option><option value="droplets">💧 Água</option>
              <option value="wifi">📶 Internet</option><option value="home">🏠 Casa/Renda</option>
            </select></div>
          <div className="flex items-center gap-2">
            <input {...rBill("auto_generate")} type="checkbox" id="auto_gen" className="w-4 h-4 accent-amber-500"/>
            <label htmlFor="auto_gen" className="text-xs text-gray-700">Gerar automaticamente a próxima conta ao pagar</label>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={()=>setShowBillForm(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={cBill.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">Criar</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!payingId} onClose={()=>setPayingId(null)} title="Registar Pagamento">
        {payingId&&(()=>{
          const bill = bills.find((b:any)=>b.id===payingId);
          return (
            <form onSubmit={hPay(d=>payBill.mutate({id:payingId,data:d}))} className="space-y-3">
              {bill&&<div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm"><span className="font-medium">{bill.name}</span> · {fmtAOA(bill.amount)}</div>}
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs font-medium text-gray-700">Valor pago (AOA) *</label><input {...rPay("paid_amount")} type="number" defaultValue={bill?.amount} step="0.01" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
                <div><label className="text-xs font-medium text-gray-700">Data de pagamento *</label><input {...rPay("paid_date")} type="date" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={()=>setPayingId(null)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
                <button type="submit" disabled={payBill.isPending} className="flex-1 py-2 bg-green-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">✓ Confirmar pagamento</button>
              </div>
            </form>
          );
        })()}
      </Modal>

      <Modal open={showListForm} onClose={()=>setShowListForm(false)} title="Nova Lista de Compras">
        <form onSubmit={hList(d=>cList.mutate(d))} className="space-y-3">
          <div><label className="text-xs font-medium text-gray-700">Nome *</label><input {...rList("name")} placeholder="Ex: Compras semanais, Mercado mês..." className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Orçamento (AOA)</label><input {...rList("budget")} type="number" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
            <div><label className="text-xs font-medium text-gray-700">Data planeada</label><input {...rList("planned_date")} type="date" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Notas</label><textarea {...rList("notes")} rows={2} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"/></div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={()=>setShowListForm(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={cList.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">Criar lista</button>
          </div>
        </form>
      </Modal>

      <Modal open={showItemForm} onClose={()=>setShowItemForm(false)} title="Adicionar Item">
        <form onSubmit={hItem(d=>cItem.mutate({lid:activeList?.id,data:d}))} className="space-y-3">
          <div><label className="text-xs font-medium text-gray-700">Nome *</label><input {...rItem("name")} placeholder="Ex: Frango, Arroz 5kg..." className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
          <div className="grid grid-cols-3 gap-2">
            <div><label className="text-xs font-medium text-gray-700">Quantidade</label><input {...rItem("quantity")} type="number" step="0.1" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
            <div><label className="text-xs font-medium text-gray-700">Unidade</label><input {...rItem("unit")} placeholder="kg, L, un" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
            <div><label className="text-xs font-medium text-gray-700">Preço est.</label><input {...rItem("estimated_price")} type="number" step="0.01" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Categoria</label><input {...rItem("category")} placeholder="alimentação, limpeza..." className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
            <div><label className="text-xs font-medium text-gray-700">Prioridade</label>
              <select {...rItem("priority")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
                <option value={1}>🔴 Urgente</option><option value={2}>🟡 Normal</option><option value={3}>🔵 Pode esperar</option>
              </select></div>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={()=>setShowItemForm(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={cItem.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">Adicionar</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
