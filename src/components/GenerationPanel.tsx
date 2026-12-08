import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { openPath } from "@tauri-apps/plugin-opener";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  FolderOpen,
  Loader2,
  Play,
  Terminal,
  Trash2,
} from "lucide-react";
import { useScaffoldStore } from "../store/useScaffoldStore";

function logLineClass(line: string): string {
  if (line.startsWith("[error]") || line.toLowerCase().includes("error:")) {
    return "text-red-400";
  }
  if (line.startsWith("[BoltStart] Done!")) {
    return "text-emerald-400 font-semibold";
  }
  if (line.startsWith("[BoltStart]")) {
    return "text-indigo-300";
  }
  if (line.startsWith("$ ")) {
    return "text-amber-300";
  }
  return "text-zinc-300";
}

export function GenerationPanel() {
  const {
    projectName,
    targetDir,
    selectedBaseId,
    generationStatus,
    generationError,
    generatedPath,
    filesCreated,
    logs,
    generateProject,
    clearLogs,
    setActionError,
  } = useScaffoldStore();

  const [expandedTerminal, setExpandedTerminal] = useState(false);
  const terminalEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const trimmedName = projectName.trim();
  const isInvalidName =
    trimmedName.length === 0 ||
    /[<>:"/\\|?*\0]/.test(trimmedName) ||
    trimmedName === "." ||
    trimmedName === ".." ||
    trimmedName.includes("..");

  const canGenerate =
    !isInvalidName &&
    targetDir.trim().length > 0 &&
    selectedBaseId.length > 0 &&
    generationStatus !== "running";

  const handleOpenVsCode = async () => {
    if (!generatedPath) return;
    try {
      await invoke("open_in_vscode", { path: generatedPath });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleOpenFolder = async () => {
    if (!generatedPath) return;
    try {
      await openPath(generatedPath);
    } catch (err) {
      setActionError(
        `No se pudo abrir la carpeta: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  };

  const disabledHint = isInvalidName
    ? "Introduce un nombre de proyecto válido"
    : !targetDir
      ? "Selecciona una carpeta destino"
      : !selectedBaseId
        ? "Selecciona un template base"
        : "";

  return (
    <section
      className={`relative z-10 flex shrink-0 flex-col overflow-hidden border-t border-white/[0.08] bg-[#0e1015] transition-all duration-200 ${
        expandedTerminal ? "h-80" : "h-56"
      }`}
    >
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
            <Terminal className="h-3.5 w-3.5 text-indigo-400" />
            <span>Salida CLI</span>
          </div>

          {generationStatus === "running" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/35 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] text-indigo-300">
              <Loader2 className="h-3 w-3 animate-spin" />
              Generando proyecto...
            </span>
          )}

          {generationStatus === "success" && generatedPath && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Listo ({filesCreated ?? 0} archivos)
            </span>
          )}

          {generationStatus === "idle" && disabledHint && (
            <span className="hidden text-[11px] text-zinc-500 md:inline">
              {disabledHint}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {generationStatus === "success" && generatedPath && (
            <>
              <button
                type="button"
                onClick={() => void handleOpenVsCode()}
                className="flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/25"
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>Abrir en VS Code</span>
              </button>
              <button
                type="button"
                onClick={() => void handleOpenFolder()}
                className="flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.08]"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Abrir carpeta</span>
              </button>
            </>
          )}

          <button
            type="button"
            disabled={!canGenerate}
            onClick={() => void generateProject()}
            className="flex items-center gap-1.5 rounded-lg bg-indigo-500 px-4 py-1.5 text-xs font-semibold text-white shadow-sm shadow-indigo-500/30 transition hover:bg-indigo-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none"
          >
            {generationStatus === "running" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            <span>Generar Proyecto</span>
          </button>

          <button
            type="button"
            onClick={clearLogs}
            disabled={logs.length === 0}
            title="Limpiar terminal"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.08] text-zinc-400 transition hover:bg-white/[0.05] hover:text-zinc-200 disabled:opacity-35"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setExpandedTerminal((v) => !v)}
            title={expandedTerminal ? "Reducir terminal" : "Expandir terminal"}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.08] text-zinc-400 transition hover:bg-white/[0.05] hover:text-zinc-200"
          >
            {expandedTerminal ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {generationError && (
        <div className="flex items-center gap-2 border-b border-red-500/25 bg-red-500/10 px-4 py-2 text-xs text-red-300">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate" title={generationError}>
            {generationError}
          </span>
        </div>
      )}

      {/* Integrated Live Terminal */}
      <div className="min-h-0 flex-1 overflow-y-auto bg-[#08090c] px-4 py-3 font-mono text-[11px] leading-5">
        {logs.length === 0 ? (
          <div className="text-zinc-600">
            Esperando generación... Los eventos <span className="text-zinc-400">cli-log</span>{" "}
            de Rust aparecerán aquí en tiempo real.
          </div>
        ) : (
          <div className="space-y-0.5">
            {logs.map((line, index) => (
              <div
                key={`${index}-${line.slice(0, 16)}`}
                className={`whitespace-pre-wrap break-all ${logLineClass(line)}`}
              >
                {line}
              </div>
            ))}
            <div ref={terminalEndRef} />
          </div>
        )}
      </div>
    </section>
  );
}
