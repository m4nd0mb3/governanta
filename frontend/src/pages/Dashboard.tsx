import React from "react";
import { useQuery } from "@tanstack/react-query";
import { dashboardApi } from "../services/api";
import {
  Wallet, FileText, AlertTriangle, Calendar, TrendingUp, TrendingDown
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell
} from "recharts";
import { format } from "date-fns";
import { pt } from "date-fns/locale";

function KpiCard({
  label, value, sub, icon: Icon, trend, trendLabel, color = "amber"
}: {
  label: string; value: string; sub?: string;
  icon: React.ElementType; trend?: "up" | "down"; trendLabel?: string; color?: string;
}) {
  const colors: Record<string, string> = {
    amber: "bg-amber-50 text-amber-600",
    green: "bg-green-50 text-green-600",
    red: "bg-red-50 text-red-600",
    blue: "bg-blue-50 text-blue-600",
  };
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-start justify-between mb-3">
        <div className={`p-2 rounded-lg ${colors[color]}`}>
          <Icon size={18} />
        </div>
        {trend && (
          <span className={`flex items-center gap-1 text-xs font-medium ${trend === "up" ? "text-green-600" : "text-red-500"}`}>
            {trend === "up" ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
            {trendLabel}
          </span>
        )}
      </div>
      <div className="text-xl font-semibold text-gray-900">{value}</div>
      <div className="text-xs text-gray-500 mt-0.5">{label}</div>
      {sub && <div className="text-xs text-gray-400 mt-0.5">{sub}</div>}
    </div>
  );
}

export default function Dashboard() {
  const { data: stats, isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => dashboardApi.stats().then((r) => r.data),
  });

  const fmt = (n: number) => new Intl.NumberFormat("pt-AO").format(Math.round(n)) + " AOA";

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white rounded-xl border border-gray-200 p-4 h-28 animate-pulse" />
        ))}
      </div>
    );
  }

  const s = stats || {
    total_balance: 350400, monthly_income: 420000, monthly_expense: 69600,
    pending_rents: 120000, active_debts: 45000, active_contracts: 3,
    upcoming_events: [], recent_transactions: [], unread_notifications: 2,
    training_this_week_km: 14.2,
  };

  const chartData = [
    { name: "Jan", income: 380000, expense: 60000 },
    { name: "Fev", income: 420000, expense: 72000 },
    { name: "Mar", income: 395000, expense: 55000 },
    { name: "Abr", income: 440000, expense: 80000 },
    { name: "Mai", income: s.monthly_income, expense: s.monthly_expense },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-900">Dashboard</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          {format(new Date(), "EEEE, d 'de' MMMM yyyy", { locale: pt })}
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard label="Saldo total" value={fmt(s.total_balance)} icon={Wallet} color="amber" trend="up" trendLabel="+12%" />
        <KpiCard label="Receitas (mês)" value={fmt(s.monthly_income)} icon={TrendingUp} color="green" />
        <KpiCard label="Despesas (mês)" value={fmt(s.monthly_expense)} icon={TrendingDown} color="red" />
        <KpiCard label="Rendas a cobrar" value={fmt(s.pending_rents)} sub={`${s.active_contracts} contratos`} icon={FileText} color="blue" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Chart */}
        <div className="md:col-span-2 bg-white rounded-xl border border-gray-200 p-4">
          <h2 className="text-sm font-medium text-gray-700 mb-4">Receitas vs Despesas</h2>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={chartData} barGap={4}>
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
              <Tooltip formatter={(v: number) => fmt(v)} />
              <Bar dataKey="income" fill="#C9A84C" radius={[4, 4, 0, 0]} name="Receitas" />
              <Bar dataKey="expense" fill="#F87171" radius={[4, 4, 0, 0]} name="Despesas" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Quick stats */}
        <div className="space-y-3">
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle size={16} className="text-orange-500" />
              <span className="text-sm font-medium">Dívidas activas</span>
            </div>
            <div className="text-2xl font-semibold text-red-500">{fmt(s.active_debts)}</div>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-base">🏃</span>
              <span className="text-sm font-medium">Treino esta semana</span>
            </div>
            <div className="text-2xl font-semibold">{s.training_this_week_km} km</div>
            <div className="mt-2 bg-gray-100 rounded-full h-1.5">
              <div
                className="bg-amber-500 h-1.5 rounded-full"
                style={{ width: `${Math.min((s.training_this_week_km / 18) * 100, 100)}%` }}
              />
            </div>
            <div className="text-xs text-gray-400 mt-1">Meta semanal: 18 km</div>
          </div>
        </div>
      </div>

      {/* Upcoming events */}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <h2 className="text-sm font-medium text-gray-700 mb-3">Próximos eventos</h2>
        {s.upcoming_events?.length === 0 ? (
          <p className="text-sm text-gray-400">Sem eventos próximos.</p>
        ) : (
          <div className="space-y-2">
            {(s.upcoming_events || []).slice(0, 5).map((ev: any) => (
              <div key={ev.id} className="flex items-center gap-3 py-2 border-b border-gray-100 last:border-0">
                <div className="text-xs text-gray-400 w-16 flex-shrink-0">
                  {format(new Date(ev.start_datetime), "dd MMM", { locale: pt })}
                </div>
                <div className="flex-1 text-sm">{ev.title}</div>
                <span className={`text-xs px-2 py-0.5 rounded-full ${
                  ev.type === "training" ? "bg-blue-50 text-blue-600" :
                  ev.type === "financial" ? "bg-amber-50 text-amber-600" :
                  "bg-gray-100 text-gray-600"
                }`}>{ev.type}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
