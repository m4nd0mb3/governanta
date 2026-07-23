// ─── Documentos ───────────────────────────────────────────────────────────────
import React, { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { documentsApi } from "../services/api";
import { Upload, Trash2, Download, FileText, Search } from "lucide-react";
import { useDropzone } from "react-dropzone";
import toast from "react-hot-toast";
import clsx from "clsx";

export function Documentos() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [uploading, setUploading] = useState(false);

  const { data: docs = [] } = useQuery({
    queryKey: ["documents", search, category],
    queryFn: () => documentsApi.list({ search: search || undefined, category: category || undefined }).then((r) => r.data),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => documentsApi.delete(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["documents"] }); toast.success("Removido"); },
  });

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    setUploading(true);
    for (const file of acceptedFiles) {
      try {
        await documentsApi.upload(file, { name: file.name, category: category || "geral" });
        toast.success(`${file.name} enviado!`);
      } catch { toast.error(`Erro ao enviar ${file.name}`); }
    }
    qc.invalidateQueries({ queryKey: ["documents"] });
    setUploading(false);
  }, [category, qc]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, accept: { "application/pdf": [], "image/*": [], "application/msword": [], "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [] } });

  const handleDownload = async (doc: any) => {
    const res = await documentsApi.download(doc.id);
    const url = URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement("a");
    a.href = url; a.download = doc.original_filename; a.click();
    URL.revokeObjectURL(url);
  };

  const fmtSize = (bytes: number) => bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  const CATEGORIES = ["geral", "contrato", "recibo", "fatura", "identificação", "outro"];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Documentos</h1>

      {/* Upload zone */}
      <div {...getRootProps()} className={clsx("border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors", isDragActive ? "border-amber-500 bg-amber-50" : "border-gray-300 hover:border-amber-400 hover:bg-gray-50")}>
        <input {...getInputProps()} />
        <Upload size={24} className="mx-auto text-gray-400 mb-2" />
        <p className="text-sm text-gray-600">{uploading ? "A enviar..." : isDragActive ? "Larga aqui!" : "Arrasta ficheiros ou clica para seleccionar"}</p>
        <p className="text-xs text-gray-400 mt-1">PDF, Word, imagens · máx 20 MB</p>
      </div>

      {/* Filters */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Pesquisar documentos..." className="w-full pl-8 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
          <option value="">Todas as categorias</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {/* List */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {docs.length === 0 && <div className="p-8 text-center text-gray-400 text-sm">Sem documentos. Faz upload do primeiro!</div>}
        {docs.map((doc: any, i: number) => (
          <div key={doc.id} className={clsx("flex items-center gap-3 p-3 hover:bg-gray-50", i > 0 && "border-t border-gray-100")}>
            <div className="w-9 h-9 bg-red-50 rounded-lg flex items-center justify-center flex-shrink-0">
              <FileText size={16} className="text-red-500" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-gray-900 truncate">{doc.name}</div>
              <div className="text-xs text-gray-400">{doc.original_filename} · {doc.file_size && fmtSize(doc.file_size)} · {doc.category || "geral"}</div>
            </div>
            <div className="flex gap-1 flex-shrink-0">
              <button onClick={() => handleDownload(doc)} className="p-1.5 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg"><Download size={14} /></button>
              <button onClick={() => deleteMutation.mutate(doc.id)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default Documentos;
