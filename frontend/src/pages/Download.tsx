import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Smartphone, Download, Shield, CheckCircle, ArrowLeft, AlertCircle } from "lucide-react";

const APK_PATH = "/downloads/governanta.apk";
const APK_NAME = "governanta.apk";

export default function DownloadPage() {
  const [available, setAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    fetch(APK_PATH, { method: "HEAD" })
      .then((r) => setAvailable(r.ok))
      .catch(() => setAvailable(false));
  }, []);

  return (
    <div className="min-h-screen bg-[#0F0F1A] flex flex-col items-center justify-center px-4 py-12">
      {/* Back link */}
      <div className="w-full max-w-md mb-6">
        <Link to="/login" className="flex items-center gap-2 text-sm text-gray-400 hover:text-amber-400 transition-colors">
          <ArrowLeft size={16} />
          Voltar ao login
        </Link>
      </div>

      {/* Card */}
      <div className="w-full max-w-md bg-[#1A1A2E] rounded-2xl border border-amber-500/20 overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="bg-gradient-to-br from-amber-500/20 to-amber-600/5 px-8 py-10 text-center border-b border-amber-500/20">
          <div className="w-20 h-20 bg-amber-500/20 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-amber-500/30">
            <span className="text-4xl">🏠</span>
          </div>
          <h1 className="text-2xl font-bold text-white mb-1">Governanta</h1>
          <p className="text-amber-400 text-sm font-medium tracking-widest uppercase">App Mobile</p>
          <p className="text-gray-400 text-sm mt-3">Gestão pessoal e financeira no teu telemóvel</p>
        </div>

        {/* Features */}
        <div className="px-8 py-6 space-y-3">
          {[
            "Dashboard com KPIs em tempo real",
            "Gestão de finanças, contratos e dívidas",
            "Agenda pessoal e treino",
            "Imóveis e contas da casa",
            "Notificações push",
          ].map((f) => (
            <div key={f} className="flex items-center gap-3 text-sm text-gray-300">
              <CheckCircle size={15} className="text-amber-400 flex-shrink-0" />
              {f}
            </div>
          ))}
        </div>

        {/* Download */}
        <div className="px-8 pb-8">
          {available === null && (
            <div className="w-full py-4 bg-amber-500/10 rounded-xl text-center text-amber-400 text-sm animate-pulse">
              A verificar disponibilidade…
            </div>
          )}

          {available === true && (
            <a
              href={APK_PATH}
              download={APK_NAME}
              className="flex items-center justify-center gap-3 w-full py-4 bg-amber-500 hover:bg-amber-400 text-[#1A1A2E] font-bold rounded-xl transition-colors text-base"
            >
              <Download size={20} />
              Descarregar APK (Android)
            </a>
          )}

          {available === false && (
            <div className="w-full py-4 bg-red-500/10 border border-red-500/30 rounded-xl text-center">
              <div className="flex items-center justify-center gap-2 text-red-400 text-sm font-medium">
                <AlertCircle size={16} />
                APK ainda não disponível
              </div>
              <p className="text-gray-500 text-xs mt-2">
                O build ainda não foi publicado. Volta em breve.
              </p>
            </div>
          )}

          {/* Install instructions */}
          <div className="mt-6 bg-[#0F0F1A] rounded-xl p-4 border border-white/5">
            <div className="flex items-center gap-2 text-gray-300 text-xs font-semibold mb-3">
              <Shield size={13} className="text-amber-400" />
              Como instalar no Android
            </div>
            <ol className="space-y-1.5 text-xs text-gray-400 list-decimal list-inside">
              <li>Descarrega o ficheiro APK</li>
              <li>Abre as <strong className="text-gray-300">Definições</strong> do telemóvel</li>
              <li>Vai a <strong className="text-gray-300">Segurança → Fontes desconhecidas</strong> e activa</li>
              <li>Abre o ficheiro APK descarregado e instala</li>
              <li>Inicia sessão com as tuas credenciais</li>
            </ol>
          </div>

          <div className="mt-4 flex items-center gap-2 justify-center">
            <Smartphone size={13} className="text-gray-600" />
            <span className="text-gray-600 text-xs">Android 8.0 ou superior</span>
          </div>
        </div>
      </div>

      <p className="text-gray-600 text-xs mt-8 text-center">
        © {new Date().getFullYear()} Governanta · Uso pessoal
      </p>
    </div>
  );
}
