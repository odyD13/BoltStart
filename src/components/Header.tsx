import { Hammer, RefreshCw, Layers, Package } from "lucide-react";
import { useScaffoldStore } from "../store/useScaffoldStore";

export function Header() {
  const { bases, selectedBaseId, selectedModuleIds, loadingTemplates, loadTemplates } =
    useScaffoldStore();

  const activeBase = bases.find((b) => b.id === selectedBaseId);

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#0e1015] px-4">
      <div className="flex items-center gap-2.5">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/15 text-indigo-400 shadow-inner">
          <Hammer className="h-3.5 w-3.5" />
        </div>
        <div className="flex items-baseline gap-2">
          <h1 className="text-sm font-semibold tracking-tight text-zinc-100">
            BoltStart
          </h1>
          <span className="hidden text-xs text-zinc-500 sm:inline">
            Modular Project Generator
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {activeBase && (
          <div className="hidden items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-300 md:flex">
            <Layers className="h-3.5 w-3.5 text-indigo-400" />
            <span>{activeBase.name}</span>
          </div>
        )}

        <div className="flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-300">
          <Package className="h-3.5 w-3.5 text-emerald-400" />
          <span>
            {selectedModuleIds.length}{" "}
            {selectedModuleIds.length === 1 ? "módulo" : "módulos"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void loadTemplates()}
          disabled={loadingTemplates}
          title="Recargar templates locales"
          className="flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition hover:border-white/[0.15] hover:bg-white/[0.06] hover:text-zinc-200 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loadingTemplates ? "animate-spin" : ""}`}
          />
        </button>
      </div>
    </header>
  );
}
