import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";
import { useAuthStore } from "./store";
import Layout from "./components/layout/Layout";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

// Lazy-loaded pages
const Login       = lazy(() => import("./pages/Login"));
const Dashboard   = lazy(() => import("./pages/Dashboard"));
const Agenda      = lazy(() => import("./pages/Agenda"));
const Financas    = lazy(() => import("./pages/Financas"));
const Contratos   = lazy(() => import("./pages/Contratos"));
const Dividas     = lazy(() => import("./pages/Dividas"));
const Imoveis     = lazy(() => import("./pages/Imoveis"));
const Documentos  = lazy(() => import("./pages/Documentos"));
const Treino      = lazy(() => import("./pages/Treino"));
const Utilizadores = lazy(() => import("./pages/Utilizadores"));
const Casa = lazy(() => import("./pages/Casa"));
const Notificacoes = lazy(() => import("./pages/Notificacoes"));
const Perfil      = lazy(() => import("./pages/Perfil"));
const Download    = lazy(() => import("./pages/Download"));

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)();
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
}

function Loader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="animate-spin w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full" />
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Toaster position="top-right" toastOptions={{ duration: 4000 }} />
        <Suspense fallback={<Loader />}>
          <Routes>
            <Route path="/login"    element={<Login />} />
            <Route path="/download" element={<Download />} />
            <Route path="/" element={
              <PrivateRoute>
                <Layout />
              </PrivateRoute>
            }>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard"     element={<Dashboard />} />
              <Route path="agenda"        element={<Agenda />} />
              <Route path="financas"      element={<Financas />} />
              <Route path="contratos"     element={<Contratos />} />
              <Route path="dividas"       element={<Dividas />} />
              <Route path="imoveis"       element={<Imoveis />} />
              <Route path="documentos"    element={<Documentos />} />
              <Route path="treino"        element={<Treino />} />
              <Route path="utilizadores"  element={<Utilizadores />} />
              <Route path="casa" element={<Casa />} />
              <Route path="notificacoes"  element={<Notificacoes />} />
              <Route path="perfil"        element={<Perfil />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
