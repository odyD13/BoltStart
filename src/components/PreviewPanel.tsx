import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  FolderTree,
  Sparkles,
} from "lucide-react";
import { useScaffoldStore } from "../store/useScaffoldStore";
import type { FileTreeNode } from "../types/scaffold";

function collectDirPaths(nodes: FileTreeNode[]): string[] {
  const dirs: string[] = [];
  for (const node of nodes) {
    if (node.isDir) {
      dirs.push(node.path);
      dirs.push(...collectDirPaths(node.children));
    }
  }
  return dirs;
}

function countStats(nodes: FileTreeNode[]): { total: number; fromModules: number } {
  let total = 0;
  let fromModules = 0;
  for (const node of nodes) {
    if (node.isDir) {
      const sub = countStats(node.children);
      total += sub.total;
      fromModules += sub.fromModules;
    } else {
      total += 1;
      if (node.fromModule) {
        fromModules += 1;
      }
    }
  }
  return { total, fromModules };
}

function FileIcon({ name, isModuleFile }: { name: string; isModuleFile: boolean }) {
  const lower = name.toLowerCase();
  const color = isModuleFile ? "text-emerald-400" : "text-zinc-400";

  if (lower.endsWith(".json")) {
    return <FileJson className={`h-3.5 w-3.5 shrink-0 ${color}`} />;
  }
  if (
    lower.endsWith(".ts") ||
    lower.endsWith(".tsx") ||
    lower.endsWith(".js") ||
    lower.endsWith(".mjs") ||
    lower.endsWith(".css") ||
    lower.endsWith(".html")
  ) {
    return <FileCode2 className={`h-3.5 w-3.5 shrink-0 ${color}`} />;
  }
  return <FileText className={`h-3.5 w-3.5 shrink-0 ${color}`} />;
}

function TreeRow({
  node,
  depth,
  expanded,
  onToggle,
}: {
  node: FileTreeNode;
  depth: number;
  expanded: Set<string>;
  onToggle: (path: string) => void;
}) {
  const isOpen = expanded.has(node.path);
  const isFromModule = Boolean(node.fromModule);
  const isModified = !isFromModule && node.modifiedBy.length > 0;

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          if (node.isDir) onToggle(node.path);
        }}
        style={{ paddingLeft: `${depth * 18 + 10}px` }}
        className={`group flex w-full items-center justify-between gap-2 rounded-md py-1.5 pr-3 text-left font-mono text-xs transition ${
          node.isDir ? "cursor-pointer hover:bg-white/[0.04]" : "cursor-default"
        } ${
          isFromModule
            ? "bg-emerald-500/[0.06] text-emerald-200 hover:bg-emerald-500/[0.1]"
            : "text-zinc-300 hover:bg-white/[0.03]"
        }`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {node.isDir ? (
            <>
              {isOpen ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              )}
              {isOpen ? (
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-indigo-400/90" />
              ) : (
                <Folder className="h-3.5 w-3.5 shrink-0 text-indigo-400/80" />
              )}
            </>
          ) : (
            <>
              <span className="w-3.5 shrink-0" />
              <FileIcon name={node.name} isModuleFile={isFromModule} />
            </>
          )}
          <span className="truncate">{node.name}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isFromModule && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
              + {node.fromModule}
            </span>
          )}
          {isModified && (
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-300">
              <Sparkles className="h-2.5 w-2.5" />
              {node.modifiedBy.join(", ")}
            </span>
          )}
        </div>
      </button>

      {node.isDir && isOpen && node.children.length > 0 && (
        <div>
          {node.children.map((child) => (
            <TreeRow
              key={child.path}
              node={child}
              depth={depth + 1}
              expanded={expanded}
              onToggle={onToggle}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function PreviewPanel() {
  const { projectName, fileTree, loadingPreview, previewError } = useScaffoldStore();

  const allDirs = useMemo(() => collectDirPaths(fileTree), [fileTree]);
  const stats = useMemo(() => countStats(fileTree), [fileTree]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setExpanded(new Set(allDirs));
  }, [allDirs]);

  const toggleDir = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const rootLabel = projectName.trim() || "my-boltstart-app";

  return (
    <main className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-[#0a0b0e]">
      {/* Panel Header */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-white/[0.07] bg-[#0d0f14] px-4">
        <div className="flex items-center gap-2">
          <FolderTree className="h-4 w-4 text-indigo-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Vista Previa del Árbol
          </h2>
          <span className="rounded-md border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
            {stats.total} archivos
          </span>
          {stats.fromModules > 0 && (
            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[11px] text-emerald-300">
              +{stats.fromModules} de módulos
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setExpanded(new Set(allDirs))}
            title="Expandir todo"
            className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-white/[0.05] hover:text-zinc-200"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Expandir</span>
          </button>
          <button
            type="button"
            onClick={() => setExpanded(new Set())}
            title="Colapsar todo"
            className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-white/[0.05] hover:text-zinc-200"
          >
            <ChevronsDownUp className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Colapsar</span>
          </button>
        </div>
      </div>

      {/* Tree Content */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {previewError ? (
          <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{previewError}</span>
          </div>
        ) : loadingPreview && fileTree.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-xs text-zinc-500">
            Calculando estructura del proyecto...
          </div>
        ) : fileTree.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-xs text-zinc-500">
            Selecciona una base para previsualizar el árbol de archivos.
          </div>
        ) : (
          <div className="rounded-xl border border-white/[0.07] bg-[#101218] p-2.5">
            {/* Project Root Folder */}
            <div className="mb-1 flex items-center gap-2 border-b border-white/[0.06] px-2.5 pb-2 font-mono text-xs font-semibold text-zinc-200">
              <FolderOpen className="h-4 w-4 text-indigo-400" />
              <span>{rootLabel}/</span>
            </div>

            <div className="space-y-0.5">
              {fileTree.map((node) => (
                <TreeRow
                  key={node.path}
                  node={node}
                  depth={0}
                  expanded={expanded}
                  onToggle={toggleDir}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Legend Footer */}
      <div className="flex shrink-0 items-center justify-between border-t border-white/[0.06] bg-[#0c0e13] px-4 py-2 text-[11px] text-zinc-500">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Archivo añadido por módulo
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sky-400" />
            Archivo base modificado (slots / package.json)
          </span>
        </div>
        <span className="hidden font-mono text-[10px] text-zinc-600 lg:inline">
          Sin escritura en disco hasta generar
        </span>
      </div>
    </main>
  );
}
