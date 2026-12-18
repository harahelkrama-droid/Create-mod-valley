import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FolderOpen,
  PackageCheck,
} from "lucide-react";
import type {
  GeneratedModBundle,
  GeneratedModFile,
  ModVisualDesign,
} from "../types/mod";
import { generateBedrockGeometryJson } from "../utils/pixelArt";
import { buildDownloadableArchive } from "../utils/modPackager";

interface CodeExplorerProps {
  bundle: GeneratedModBundle;
  design: ModVisualDesign;
  onBackToVisual: () => void;
}

export function CodeExplorer({
  bundle,
  design,
  onBackToVisual,
}: CodeExplorerProps) {
  const allDisplayFiles = useMemo<GeneratedModFile[]>(() => {
    const extra: GeneratedModFile[] = [];
    if (bundle.edition === "bedrock") {
      for (const creature of design.creatures) {
        extra.push({
          path: `resource_pack/models/entity/${creature.id}.geo.json`,
          content: generateBedrockGeometryJson(creature),
          language: "json",
          description: `Modelo 3D Bedrock (.geo.json) gerado do visual aprovado de ${creature.displayName}`,
        });
      }
    }
    return [...bundle.files, ...extra];
  }, [bundle, design]);

  const [selectedPath, setSelectedPath] = useState<string>(
    allDisplayFiles[0]?.path || ""
  );
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const selectedFile =
    allDisplayFiles.find((f) => f.path === selectedPath) || allDisplayFiles[0];

  const handleCopy = async () => {
    if (!selectedFile) return;
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopiedPath(selectedFile.path);
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleDownloadArchive = async () => {
    setDownloading(true);
    setDownloadError(null);
    setDownloadSuccess(null);
    try {
      const { blob, filename } = await buildDownloadableArchive(bundle, design);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDownloadSuccess(filename);
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : "Falha ao empacotar arquivos do mod."
      );
    } finally {
      setDownloading(false);
    }
  };

  const textureAssetCount =
    design.creatures.length + design.items.length + design.blocks.length;

  return (
    <div className="space-y-6">
      {/* Top Ready-for-Download Banner */}
      <div className="rounded-xl border border-[#263244] bg-[#131922] p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>{bundle.edition === "bedrock" ? "Minecraft Bedrock Edition" : "Minecraft Java Edition"}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{bundle.version}</span>
            {bundle.loader && (
              <>
                <span aria-hidden="true">·</span>
                <span className="uppercase">{bundle.loader}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {allDisplayFiles.length} arquivos de código + {textureAssetCount} texturas PNG
            </span>
          </div>
          <h2 className="text-2xl font-semibold text-white">
            {bundle.modName} — Pronto para Download
          </h2>
          <p className="text-sm text-slate-400 max-w-2xl">
            {bundle.packageFormat}. Todos os códigos, modelos 3D, receitas, tabelas de
            loot e texturas PNG foram empacotados com base no visual aprovado.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onBackToVisual}
            className="px-4 py-2.5 rounded-lg border border-[#263244] text-sm font-medium text-slate-300 hover:bg-[#1A222E] transition-colors whitespace-nowrap shrink-0"
          >
            Voltar ao Visual 3D
          </button>
          <button
            type="button"
            onClick={handleDownloadArchive}
            disabled={downloading}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {downloading
              ? "Empacotando..."
              : bundle.edition === "bedrock"
              ? `Baixar ${bundle.modId}.mcaddon`
              : `Baixar Mod Completo (.zip)`}
          </button>
        </div>
      </div>

      {downloadSuccess && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 flex items-center gap-3 text-sm text-emerald-200">
          <PackageCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            Download concluído: <strong className="font-mono">{downloadSuccess}</strong>.
            Siga as instruções abaixo para colocar diretamente no Minecraft.
          </span>
        </div>
      )}

      {downloadError && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {downloadError}
        </div>
      )}

      {/* Main Split: File Explorer & Code Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-4 rounded-xl border border-[#263244] bg-[#131922] flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-[#263244] flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
              <FolderOpen className="w-4 h-4 text-emerald-400" />
              Arquivos do Pacote
            </div>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {allDisplayFiles.length} itens
            </span>
          </div>
          <div className="divide-y divide-[#1D2634] max-h-[500px] overflow-y-auto">
            {allDisplayFiles.map((file) => {
              const active = file.path === selectedFile?.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left px-4 py-2.5 transition-colors flex items-start gap-2.5 cursor-pointer ${
                    active
                      ? "bg-[#1A2433] text-emerald-300"
                      : "text-slate-300 hover:bg-[#18202B]"
                  }`}
                >
                  <FileCode2 className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" />
                  <div className="min-w-0">
                    <div className="text-xs font-mono truncate">{file.path}</div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">
                      {file.description}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 rounded-xl border border-[#263244] bg-[#0D1117] flex flex-col overflow-hidden">
          {selectedFile ? (
            <>
              <div className="px-4 py-3 border-b border-[#263244] bg-[#131922] flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs font-mono text-slate-200 truncate">
                    {selectedFile.path}
                  </div>
                  <div className="text-xs text-slate-400 truncate mt-0.5">
                    {selectedFile.description}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#263244] bg-[#1A222E] hover:bg-[#222D3D] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedPath === selectedFile.path ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiar Código
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 text-xs font-mono text-slate-200 overflow-auto max-h-[500px] leading-relaxed">
                <code>{selectedFile.content}</code>
              </pre>
            </>
          ) : (
            <div className="p-8 text-sm text-slate-400">
              Selecione um arquivo à esquerda para visualizar o código.
            </div>
          )}
        </div>
      </div>

      {/* Installation Instructions */}
      <section
        id="install-guide"
        className="rounded-xl border border-[#263244] bg-[#131922] p-6 space-y-4"
      >
        <h3 className="text-lg font-semibold text-white">
          Como colocar no Minecraft ({bundle.edition === "bedrock" ? "Bedrock Edition" : `Java Edition ${bundle.version}`})
        </h3>
        <ol className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {bundle.installSteps.map((step, i) => (
            <li
              key={i}
              className="rounded-lg border border-[#222C3C] bg-[#0D1117] p-4 flex items-start gap-3"
            >
              <span className="w-6 h-6 rounded bg-emerald-500/15 text-emerald-400 font-mono text-xs font-semibold flex items-center justify-center shrink-0">
                {String(i + 1).padStart(2, "0")}
              </span>
              <p className="text-sm text-slate-300 leading-relaxed">{step}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
