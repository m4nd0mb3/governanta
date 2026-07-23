import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { transactionsApi, categoriesApi } from "../services/api";
import api from "../services/api";
import { Plus, X, ArrowLeftRight, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import toast from "react-hot-toast";
import clsx from "clsx";

const accountsApi = {
  summary:   ()           => api.get("/accounts/"),
  list:      ()           => api.get("/accounts/list"),
  create:    (d: object)  => api.post("/accounts/", d),
  update:    (id: number, d: object) => api.put(`/accounts/${id}`, d),
  transfer:  (d: object)  => api.post("/accounts/transfers", d),
  transfers: ()           => api.get("/accounts/transfers"),
  movements: (id: number) => api.get(`/accounts/${id}/movements`),
};

const txSchema = z.object({
  type: z.enum(["income","expense"]),
  amount: z.coerce.number().positive(),
  description: z.string().min(1),
  date: z.string().min(1),
  category_id: z.coerce.number().optional(),
  account_id: z.coerce.number().optional(),
  notes: z.string().optional(),
});
const accSchema = z.object({
  name: z.string().min(1),
  type: z.enum(["bank_checking","bank_savings","cash_hand","cash_home","mobile_money","investment","other"]),
  initial_balance: z.coerce.number().default(0),
  bank_name: z.string().optional(),
  color: z.string().default("#C9A84C"),
});
const transferSchema = z.object({
  from_account_id: z.coerce.number().positive("Selecciona conta de origem"),
  to_account_id: z.coerce.number().positive("Selecciona conta de destino"),
  amount: z.coerce.number().positive(),
  date: z.string().min(1),
  description: z.string().optional(),
});
const catSchema = z.object({
  name: z.string().min(1),
  type: z.enum(["income","expense"]),
  color: z.string().default("#C9A84C"),
  icon: z.string().default("tag"),
});

type TxData = z.infer<typeof txSchema>;
type AccData = z.infer<typeof accSchema>;
type TransferData = z.infer<typeof transferSchema>;
type CatData = z.infer<typeof catSchema>;

const ACC_TYPE_LABELS: Record<string,string> = {
  bank_checking:"Conta à ordem", bank_savings:"Conta poupança",
  cash_hand:"Dinheiro em mão", cash_home:"Cofre / em casa",
  mobile_money:"Mobile money", investment:"Investimento", other:"Outro",
};
const ACC_TYPE_ICONS: Record<string,string> = {
  bank_checking:"🏦", bank_savings:"💰", cash_hand:"👋",
  cash_home:"🏠", mobile_money:"📱", investment:"📈", other:"💳",
};
const COLORS = ["#C9A84C","#3B8BD4","#1D9E75","#E85D04","#6A0572","#E24B4A","#BA7517","#0F6E56"];
const TABS = ["Visão geral","Transacções","Contas","Categorias","Transferências"];
const fmtAOA = (n: number) => new Intl.NumberFormat("pt-AO").format(Math.round(n||0)) + " AOA";

function Modal({ open, onClose, title, children }: any) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-md shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h3 className="font-semibold text-gray-900">{title}</h3>
          <button onClick={onClose}><X size={18} className="text-gray-400" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export default function Financas() {
  const qc = useQueryClient();
  const [tab, setTab] = useState(0);
  const [showTx, setShowTx] = useState(false);
  const [showAcc, setShowAcc] = useState(false);
  const [showXfer, setShowXfer] = useState(false);
  const [showCat, setShowCat] = useState(false);
  const [selectedAcc, setSelectedAcc] = useState<any>(null);
  const [txType, setTxType] = useState<"income"|"expense">("expense");

  const { data: wallet } = useQuery({ queryKey:["wallet"], queryFn:()=>accountsApi.summary().then(r=>r.data) });
  const { data: txs=[] } = useQuery({ queryKey:["transactions"], queryFn:()=>transactionsApi.list({limit:100}).then(r=>r.data) });
  const { data: summary } = useQuery({ queryKey:["tx-summary"], queryFn:()=>transactionsApi.summary().then(r=>r.data) });
  const { data: cats=[] } = useQuery({ queryKey:["categories"], queryFn:()=>categoriesApi.list().then(r=>r.data) });
  const { data: movements } = useQuery({ queryKey:["movements",selectedAcc?.id], queryFn:()=>accountsApi.movements(selectedAcc.id).then(r=>r.data), enabled:!!selectedAcc });
  const { data: transfers = [] } = useQuery({ queryKey:["transfers"], queryFn:()=>accountsApi.transfers().then(r=>r.data) });

  const accounts = wallet?.accounts || [];

  const invalidateTxQueries = () => {
    qc.invalidateQueries({queryKey:["transactions"]});
    qc.invalidateQueries({queryKey:["tx-summary"]});
    qc.invalidateQueries({queryKey:["wallet"]});
    qc.invalidateQueries({queryKey:["dashboard"]});
  };
  const cTx = useMutation({ mutationFn:(d:TxData)=>transactionsApi.create(d), onSuccess:()=>{ invalidateTxQueries(); toast.success("Adicionado!"); setShowTx(false); resetTx(); } });
  const dTx = useMutation({ mutationFn:(id:number)=>transactionsApi.delete(id), onSuccess:()=>invalidateTxQueries() });
  const cAcc = useMutation({ mutationFn:(d:AccData)=>accountsApi.create(d), onSuccess:()=>{ qc.invalidateQueries({queryKey:["wallet"]}); toast.success("Conta criada!"); setShowAcc(false); resetAcc(); } });
  const cXfer = useMutation({ mutationFn:(d:TransferData)=>accountsApi.transfer(d), onSuccess:()=>{ qc.invalidateQueries({queryKey:["wallet"]}); qc.invalidateQueries({queryKey:["transfers"]}); toast.success("Transferência efectuada!"); setShowXfer(false); resetXfer(); } });
  const cCat = useMutation({ mutationFn:(d:CatData)=>categoriesApi.create(d), onSuccess:()=>{ qc.invalidateQueries({queryKey:["categories"]}); toast.success("Categoria criada!"); setShowCat(false); resetCat(); } });
  const dCat = useMutation({ mutationFn:(id:number)=>categoriesApi.delete(id), onSuccess:()=>qc.invalidateQueries({queryKey:["categories"]}) });
  const seedCats = useMutation({ mutationFn:()=>api.post("/categories/seed"), onSuccess:()=>{ qc.invalidateQueries({queryKey:["categories"]}); toast.success("13 categorias criadas!"); } });

  const { register:rTx, handleSubmit:hTx, reset:resetTx, watch:wTx } = useForm<TxData>({ resolver:zodResolver(txSchema), defaultValues:{type:"expense",date:format(new Date(),"yyyy-MM-dd")} });
  const { register:rAcc, handleSubmit:hAcc, reset:resetAcc } = useForm<AccData>({ resolver:zodResolver(accSchema), defaultValues:{type:"bank_checking",initial_balance:0,color:"#C9A84C"} });
  const { register:rXfer, handleSubmit:hXfer, reset:resetXfer, formState:{errors:eXfer} } = useForm<TransferData>({ resolver:zodResolver(transferSchema), defaultValues:{date:format(new Date(),"yyyy-MM-dd")} });
  const { register:rCat, handleSubmit:hCat, reset:resetCat, watch:wCat } = useForm<CatData>({ resolver:zodResolver(catSchema), defaultValues:{type:"expense",color:"#C9A84C",icon:"tag"} });

  const openTx = (type:"income"|"expense") => { setTxType(type); resetTx({type,date:format(new Date(),"yyyy-MM-dd")}); setShowTx(true); };

  const expByCat = summary?.expense_by_category || [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Finanças</h1>
        <div className="flex gap-2 flex-wrap">
          <button onClick={()=>setShowXfer(true)} className="flex items-center gap-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50"><ArrowLeftRight size={14}/> Transferir</button>
          <button onClick={()=>openTx("expense")} className="flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-600 rounded-lg text-sm font-medium hover:bg-red-100"><Plus size={14}/> Despesa</button>
          <button onClick={()=>openTx("income")} className="flex items-center gap-1 px-3 py-1.5 bg-amber-500 text-white rounded-lg text-sm font-medium hover:bg-amber-600"><Plus size={14}/> Receita</button>
        </div>
      </div>

      <div className="flex gap-0 bg-gray-100 p-1 rounded-xl w-full overflow-x-auto">
        {TABS.map((t,i)=>(
          <button key={t} onClick={()=>setTab(i)} className={clsx("px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex-1 transition-colors",tab===i?"bg-white text-gray-900 shadow-sm":"text-gray-500")}>{t}</button>
        ))}
      </div>

      {/* VISÃO GERAL */}
      {tab===0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white rounded-xl border border-gray-200 p-4"><div className="text-xs text-gray-500 mb-1">Saldo total</div><div className="text-lg font-semibold text-amber-600">{fmtAOA(wallet?.total_balance||0)}</div></div>
            <div className="bg-white rounded-xl border border-gray-200 p-4"><div className="text-xs text-gray-500 mb-1">Receitas</div><div className="text-lg font-semibold text-green-600">{fmtAOA(wallet?.income_this_month||0)}</div></div>
            <div className="bg-white rounded-xl border border-gray-200 p-4"><div className="text-xs text-gray-500 mb-1">Despesas</div><div className="text-lg font-semibold text-red-500">{fmtAOA(wallet?.expense_this_month||0)}</div></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {accounts.map((a:any)=>(
              <button key={a.id} onClick={()=>{setSelectedAcc(a);setTab(2);}} className="text-left bg-white rounded-xl border border-gray-200 p-4 hover:shadow-md transition-shadow flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl flex-shrink-0" style={{backgroundColor:a.color+"20"}}>{ACC_TYPE_ICONS[a.type]||"💳"}</div>
                <div className="flex-1 min-w-0"><div className="font-medium text-sm">{a.name}</div><div className="text-xs text-gray-400">{ACC_TYPE_LABELS[a.type]}</div></div>
                <div className="text-right"><div className="font-semibold text-sm">{fmtAOA(a.current_balance)}</div><ChevronRight size={14} className="text-gray-300 ml-auto mt-1"/></div>
              </button>
            ))}
            <button onClick={()=>setShowAcc(true)} className="flex items-center justify-center gap-2 bg-gray-50 border-2 border-dashed border-gray-300 rounded-xl p-4 text-sm text-gray-400 hover:border-amber-400 hover:text-amber-600 transition-colors">
              <Plus size={16}/> Nova conta / carteira
            </button>
          </div>
          {expByCat.length>0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <h3 className="text-sm font-medium text-gray-700 mb-3">Despesas por categoria (mês)</h3>
              <div className="flex items-center gap-4">
                <ResponsiveContainer width={150} height={150}>
                  <PieChart><Pie data={expByCat} dataKey="amount" cx="50%" cy="50%" outerRadius={65} innerRadius={35}>
                    {expByCat.map((_:any,i:number)=><Cell key={i} fill={COLORS[i%COLORS.length]}/>)}
                  </Pie><Tooltip formatter={(v:number)=>fmtAOA(v)}/></PieChart>
                </ResponsiveContainer>
                <div className="flex-1 space-y-1.5">
                  {expByCat.slice(0,7).map((c:any,i:number)=>(
                    <div key={c.name} className="flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-1.5 min-w-0"><span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{backgroundColor:COLORS[i%COLORS.length]}}/><span className="truncate text-gray-700">{c.name}</span></div>
                      <span className="text-gray-500 flex-shrink-0">{fmtAOA(c.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TRANSACÇÕES */}
      {tab===1 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead><tr className="bg-gray-50 text-xs text-gray-500">
              <th className="text-left px-4 py-2.5 font-medium">Data</th>
              <th className="text-left px-4 py-2.5 font-medium">Descrição</th>
              <th className="text-left px-4 py-2.5 font-medium hidden md:table-cell">Conta</th>
              <th className="text-left px-4 py-2.5 font-medium hidden md:table-cell">Categoria</th>
              <th className="text-right px-4 py-2.5 font-medium">Valor</th>
              <th className="px-2"/>
            </tr></thead>
            <tbody>
              {txs.length===0&&<tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400 text-sm">Sem transacções. Adiciona a primeira!</td></tr>}
              {txs.map((tx:any)=>(
                <tr key={tx.id} className="border-t border-gray-100 hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">{format(new Date(tx.date),"dd/MM/yy")}</td>
                  <td className="px-4 py-3 text-sm">{tx.description}</td>
                  <td className="px-4 py-3 text-xs text-gray-400 hidden md:table-cell">{accounts.find((a:any)=>a.id===tx.account_id)?.name||"—"}</td>
                  <td className="px-4 py-3 hidden md:table-cell">{tx.category?<span className="text-xs bg-gray-100 px-2 py-0.5 rounded-full">{tx.category.name}</span>:<span className="text-gray-300 text-xs">—</span>}</td>
                  <td className={clsx("px-4 py-3 text-right font-medium text-sm",tx.type==="income"?"text-green-600":"text-red-500")}>
                    {tx.type==="income"?"+":"−"}{fmtAOA(tx.amount)}
                  </td>
                  <td className="px-2"><button onClick={()=>dTx.mutate(tx.id)} className="p-1 text-gray-300 hover:text-red-400"><X size={13}/></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* CONTAS */}
      {tab===2 && (
        <div className="space-y-4">
          {selectedAcc ? (
            <>
              <button onClick={()=>setSelectedAcc(null)} className="text-sm text-gray-500 hover:text-gray-700">← Voltar</button>
              <div className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl text-2xl flex items-center justify-center flex-shrink-0" style={{backgroundColor:selectedAcc.color+"20"}}>{ACC_TYPE_ICONS[selectedAcc.type]}</div>
                <div className="flex-1"><div className="font-semibold">{selectedAcc.name}</div><div className="text-xs text-gray-500">{ACC_TYPE_LABELS[selectedAcc.type]}</div></div>
                <div className="text-right"><div className="text-xl font-semibold text-amber-600">{fmtAOA(selectedAcc.current_balance)}</div><div className="text-xs text-gray-400">saldo actual</div></div>
              </div>
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-100 text-sm font-medium text-gray-700">Movimentos</div>
                {!movements&&<div className="p-6 text-center text-gray-400 text-sm">A carregar...</div>}
                {movements?.movements?.map((m:any,i:number)=>(
                  <div key={`${m.type}-${m.id}`} className={clsx("flex items-center gap-3 px-4 py-3",i>0&&"border-t border-gray-100")}>
                    <span className={clsx("w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium flex-shrink-0",m.direction==="income"?"bg-green-100 text-green-700":"bg-red-100 text-red-600")}>{m.direction==="income"?"↑":"↓"}</span>
                    <div className="flex-1 min-w-0"><div className="text-sm truncate">{m.description}</div><div className="text-xs text-gray-400">{m.date}</div></div>
                    <span className={clsx("text-sm font-medium flex-shrink-0",m.direction==="income"?"text-green-600":"text-red-500")}>{m.direction==="income"?"+":"−"}{fmtAOA(m.amount)}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {accounts.map((a:any)=>(
                <div key={a.id} className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl text-xl flex items-center justify-center flex-shrink-0" style={{backgroundColor:a.color+"20"}}>{ACC_TYPE_ICONS[a.type]}</div>
                  <div className="flex-1 min-w-0"><div className="font-medium text-sm">{a.name}</div><div className="text-xs text-gray-400">{ACC_TYPE_LABELS[a.type]}</div></div>
                  <div className="text-right"><div className="font-semibold text-sm">{fmtAOA(a.current_balance)}</div><button onClick={()=>setSelectedAcc(a)} className="text-xs text-blue-500 hover:underline mt-0.5 block">Ver movimentos</button></div>
                </div>
              ))}
              <button onClick={()=>setShowAcc(true)} className="flex items-center justify-center gap-2 bg-gray-50 border-2 border-dashed border-gray-300 rounded-xl p-6 text-sm text-gray-400 hover:border-amber-400 hover:text-amber-600 transition-colors">
                <Plus size={16}/> Nova conta / carteira
              </button>
            </div>
          )}
        </div>
      )}

      {/* CATEGORIAS */}
      {tab===3 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">{cats.length} categorias</span>
            <div className="flex gap-2">
              {cats.length===0&&<button onClick={()=>seedCats.mutate()} className="px-3 py-1.5 bg-gray-100 text-gray-600 rounded-lg text-sm hover:bg-gray-200">+ 13 padrão</button>}
              <button onClick={()=>setShowCat(true)} className="flex items-center gap-1 px-3 py-1.5 bg-amber-500 text-white rounded-lg text-sm font-medium"><Plus size={14}/> Nova</button>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {["income","expense"].map(type=>(
              <div key={type} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <div className={clsx("px-4 py-2.5 text-xs font-medium border-b",type==="income"?"bg-green-50 text-green-700 border-green-100":"bg-red-50 text-red-600 border-red-100")}>{type==="income"?"💚 Receitas":"🔴 Despesas"}</div>
                {cats.filter((c:any)=>c.type===type).map((c:any,i:number)=>(
                  <div key={c.id} className={clsx("flex items-center gap-3 px-4 py-2.5",i>0&&"border-t border-gray-100")}>
                    <span className="w-3 h-3 rounded-full flex-shrink-0" style={{backgroundColor:c.color}}/>
                    <span className="text-sm flex-1">{c.name}</span>
                    <button onClick={()=>{if(confirm(`Remover "${c.name}"?`))dCat.mutate(c.id);}} className="p-1 text-gray-300 hover:text-red-400"><X size={12}/></button>
                  </div>
                ))}
                {cats.filter((c:any)=>c.type===type).length===0&&<div className="px-4 py-3 text-xs text-gray-400">Sem categorias neste tipo.</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TRANSFERÊNCIAS */}
      {tab===4 && (
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-sm text-gray-500">Movimentações internas entre contas</span>
            <button onClick={()=>setShowXfer(true)} className="flex items-center gap-1 px-3 py-1.5 bg-amber-500 text-white rounded-lg text-sm font-medium"><ArrowLeftRight size={14}/> Nova</button>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-700">
            💡 As transferências internas não afectam o saldo total — é uma movimentação entre as tuas contas.
          </div>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            {(transfers as any[]).length === 0 ? (
              <div className="p-6 text-center text-gray-400 text-sm">Sem transferências ainda. Clica em "Nova" para criar a primeira.</div>
            ) : (
              (transfers as any[]).map((t: any, i: number) => {
                const fromAcc = accounts.find((a: any) => a.id === t.from_account_id);
                const toAcc   = accounts.find((a: any) => a.id === t.to_account_id);
                return (
                  <div key={t.id} className={clsx("flex items-center gap-3 px-4 py-3", i > 0 && "border-t border-gray-100")}>
                    <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                      <ArrowLeftRight size={14} className="text-blue-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">
                        {fromAcc?.name || `Conta #${t.from_account_id}`} → {toAcc?.name || `Conta #${t.to_account_id}`}
                      </div>
                      <div className="text-xs text-gray-400">{t.date}{t.description ? ` · ${t.description}` : ""}</div>
                    </div>
                    <span className="text-sm font-semibold text-blue-600 flex-shrink-0">{fmtAOA(t.amount)}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ═ MODALS ═══════════════════════════════════════════════════════════ */}
      <Modal open={showTx} onClose={()=>setShowTx(false)} title={txType==="income"?"Nova Receita":"Nova Despesa"}>
        <form onSubmit={hTx(d=>cTx.mutate(d))} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={()=>resetTx({...wTx(),type:"income"})} className={clsx("py-2 rounded-lg text-sm font-medium border",wTx("type")==="income"?"bg-green-500 text-white border-green-500":"border-gray-300 text-gray-600")}>Receita</button>
            <button type="button" onClick={()=>resetTx({...wTx(),type:"expense"})} className={clsx("py-2 rounded-lg text-sm font-medium border",wTx("type")==="expense"?"bg-red-500 text-white border-red-500":"border-gray-300 text-gray-600")}>Despesa</button>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Descrição *</label><input {...rTx("description")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Valor (AOA) *</label><input {...rTx("amount")} type="number" step="0.01" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
            <div><label className="text-xs font-medium text-gray-700">Data *</label><input {...rTx("date")} type="date" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Conta</label>
              <select {...rTx("account_id")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
                <option value="">Sem conta</option>
                {accounts.map((a:any)=><option key={a.id} value={a.id}>{ACC_TYPE_ICONS[a.type]} {a.name}</option>)}
              </select></div>
            <div><label className="text-xs font-medium text-gray-700">Categoria</label>
              <select {...rTx("category_id")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
                <option value="">Sem categoria</option>
                {cats.filter((c:any)=>c.type===wTx("type")).map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}
              </select></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Notas</label><textarea {...rTx("notes")} rows={2} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"/></div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={()=>setShowTx(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={cTx.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">{cTx.isPending?"...":"Guardar"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={showAcc} onClose={()=>setShowAcc(false)} title="Nova Conta / Carteira">
        <form onSubmit={hAcc(d=>cAcc.mutate(d))} className="space-y-3">
          <div><label className="text-xs font-medium text-gray-700">Nome *</label><input {...rAcc("name")} placeholder="Ex: BFA, Dinheiro em mão, Cofre" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
          <div><label className="text-xs font-medium text-gray-700">Tipo *</label>
            <select {...rAcc("type")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
              {Object.entries(ACC_TYPE_LABELS).map(([v,l])=><option key={v} value={v}>{ACC_TYPE_ICONS[v]} {l}</option>)}
            </select></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Saldo inicial (AOA)</label><input {...rAcc("initial_balance")} type="number" step="0.01" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
            <div><label className="text-xs font-medium text-gray-700">Banco (opcional)</label><input {...rAcc("bank_name")} placeholder="BFA, BPC, BAI..." className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={()=>setShowAcc(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={cAcc.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">Criar</button>
          </div>
        </form>
      </Modal>

      <Modal open={showXfer} onClose={()=>setShowXfer(false)} title="Transferência entre contas">
        <form onSubmit={hXfer(d=>cXfer.mutate(d))} className="space-y-3">
          <div><label className="text-xs font-medium text-gray-700">De (origem) *</label>
            <select {...rXfer("from_account_id")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
              <option value="">Seleccionar...</option>
              {accounts.map((a:any)=><option key={a.id} value={a.id}>{ACC_TYPE_ICONS[a.type]} {a.name} — {fmtAOA(a.current_balance)}</option>)}
            </select></div>
          <div><label className="text-xs font-medium text-gray-700">Para (destino) *</label>
            <select {...rXfer("to_account_id")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
              <option value="">Seleccionar...</option>
              {accounts.map((a:any)=><option key={a.id} value={a.id}>{ACC_TYPE_ICONS[a.type]} {a.name}</option>)}
            </select></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Valor (AOA) *</label><input {...rXfer("amount")} type="number" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
            <div><label className="text-xs font-medium text-gray-700">Data *</label><input {...rXfer("date")} type="date" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
          </div>
          <div><label className="text-xs font-medium text-gray-700">Descrição</label><input {...rXfer("description")} placeholder="Ex: Para o cofre de casa" className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={()=>setShowXfer(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={cXfer.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">Transferir</button>
          </div>
        </form>
      </Modal>

      <Modal open={showCat} onClose={()=>setShowCat(false)} title="Nova Categoria">
        <form onSubmit={hCat(d=>cCat.mutate(d))} className="space-y-3">
          <div><label className="text-xs font-medium text-gray-700">Nome *</label><input {...rCat("name")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"/></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs font-medium text-gray-700">Tipo</label>
              <select {...rCat("type")} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
                <option value="expense">Despesa</option><option value="income">Receita</option>
              </select></div>
            <div><label className="text-xs font-medium text-gray-700">Cor</label><input {...rCat("color")} type="color" className="mt-1 w-full h-[38px] border border-gray-300 rounded-lg cursor-pointer px-1"/></div>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={()=>setShowCat(false)} className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
            <button type="submit" disabled={cCat.isPending} className="flex-1 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">Criar</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
