import { open } from "@tauri-apps/plugin-dialog";
import {
  AlertCircle,
  Atom,
  Box,
  Check,
  Database,
  FolderOpen,
  GitBranch,
  Layers,
  Package,
  Server,
  Sliders,
  Zap,
} from "lucide-react";
import { isModuleCompatible, useScaffoldStore } from "../store/useScaffoldStore";
import type { PackageManager } from "../types/scaffold";

const PACKAGE_MANAGERS: PackageManager[] = ["pnpm", "npm", "bun"];

function BaseIcon({ icon }: { icon?: string | null }) {
  switch (icon) {
    case "atom":
      return <Atom className="h-4 w-4" />;
    case "server":
      return <Server className="h-4 w-4" />;
    case "database":
      return <Database className="h-4 w-4" />;
    case "zap":
      return <Zap className="h-4 w-4" />;
    default:
      return <Layers className="h-4 w-4" />;
  }
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  icon,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-[#14171e] px-3 py-2.5 text-left transition hover:border-white/[0.14]"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="text-zinc-400">{icon}</div>
        <div className="min-w-0">
          <div className="text-xs font-medium text-zinc-200">{label}</div>
          <div className="truncate text-[11px] text-zinc-500">{description}</div>
        </div>
      </div>

      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
          checked
            ? "border-indigo-400/50 bg-indigo-500"
            : "border-white/[0.1] bg-zinc-800"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-4" : "translate-x-0.5"
          }`}
        />
      </span>
    </button>
  );
}

export function ConfigPanel() {
  const {
    bases,
    modules,
    loadingTemplates,
    templatesError,
    projectName,
    targetDir,
    selectedBaseId,
    selectedModuleIds,
    initGit,
    installDeps,
    packageManager,
    generationStatus,
    setProjectName,
    setTargetDir,
    selectBase,
    toggleModule,
    setInitGit,
    setInstallDeps,
    setPackageManager,
    setActionError,
  } = useScaffoldStore();

  const isRunning = generationStatus === "running";

  const handlePickFolder = async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Seleccionar carpeta destino",
      });
      if (typeof selected === "string" && selected.length > 0) {
        setTargetDir(selected);
        setActionError(null);
      }
    } catch (err) {
      setActionError(
        `No se pudo abrir el selector de carpetas: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  };

  const trimmedName = projectName.trim();
  const hasInvalidName =
    trimmedName.length > 0 &&
    (/[<>:"/\\|?*\0]/.test(trimmedName) ||
      trimmedName === "." ||
      trimmedName === ".." ||
      trimmedName.includes(".."));

  const resolvedOutputPath =
    targetDir && trimmedName
      ? `${targetDir.replace(/[\\/]+$/, "")}/${trimmedName}`
      : null;

  return (
    <aside className="h-full min-h-0 overflow-y-auto border-r border-white/[0.08] bg-[#0e1015] p-4">
      {templatesError && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="break-words">{templatesError}</div>
        </div>
      )}

      {/* Section 1: Project Info */}
      <section className="space-y-3 pb-5 border-b border-white/[0.07]">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          <Sliders className="h-3.5 w-3.5 text-zinc-500" />
          <span>Configuración del Proyecto</span>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="project-name-input"
            className="block text-xs font-medium text-zinc-300"
          >
            Nombre del proyecto
          </label>
          <input
            id="project-name-input"
            type="text"
            value={projectName}
            disabled={isRunning}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="my-awesome-app"
            className={`w-full rounded-lg border bg-[#14171e] px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 outline-none transition focus:ring-2 ${
              hasInvalidName
                ? "border-red-500/60 focus:border-red-500 focus:ring-red-500/20"
                : "border-white/[0.09] focus:border-indigo-500/70 focus:ring-indigo-500/20"
            }`}
          />
          {hasInvalidName && (
            <p className="text-[11px] text-red-400">
              Evita caracteres inválidos como /, \, :, *, ?, ", &lt;, &gt;, | o ..
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-zinc-300">
            Carpeta destino
          </label>
          <div className="flex gap-2">
            <div
              title={targetDir || "Sin carpeta seleccionada"}
              className="flex min-w-0 flex-1 items-center rounded-lg border border-white/[0.09] bg-[#14171e] px-3 py-2 font-mono text-xs text-zinc-300"
            >
              <span className="truncate">
                {targetDir || (
                  <span className="text-zinc-600">Selecciona una carpeta...</span>
                )}
              </span>
            </div>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => void handlePickFolder()}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#1a1e28] px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-white/[0.2] hover:bg-[#222735] disabled:opacity-50"
            >
              <FolderOpen className="h-3.5 w-3.5 text-indigo-400" />
              <span>Elegir</span>
            </button>
          </div>
          {resolvedOutputPath && !hasInvalidName && (
            <p
              title={resolvedOutputPath}
              className="truncate font-mono text-[11px] text-zinc-500"
            >
              → {resolvedOutputPath}
            </p>
          )}
        </div>
      </section>

      {/* Section 2: Base Selector */}
      <section className="space-y-2.5 py-5 border-b border-white/[0.07]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <Layers className="h-3.5 w-3.5 text-zinc-500" />
            <span>Template Base</span>
          </div>
          <span className="text-[11px] text-zinc-500">{bases.length} disp.</span>
        </div>

        {loadingTemplates && bases.length === 0 ? (
          <div className="rounded-lg border border-white/[0.07] bg-[#14171e] p-3 text-xs text-zinc-500">
            Cargando bases...
          </div>
        ) : (
          <div className="space-y-2">
            {bases.map((base) => {
              const selected = base.id === selectedBaseId;
              return (
                <button
                  key={base.id}
                  type="button"
                  disabled={isRunning}
                  onClick={() => selectBase(base.id)}
                  className={`group w-full rounded-xl border p-3 text-left transition ${
                    selected
                      ? "border-indigo-500/60 bg-indigo-500/[0.09] shadow-[0_0_0_1px_rgba(99,102,241,0.2)]"
                      : "border-white/[0.08] bg-[#14171e] hover:border-white/[0.16] hover:bg-[#171b24]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className={`flex h-7 w-7 items-center justify-center rounded-lg border ${
                          selected
                            ? "border-indigo-400/40 bg-indigo-500/20 text-indigo-300"
                            : "border-white/[0.08] bg-white/[0.03] text-zinc-400"
                        }`}
                      >
                        <BaseIcon icon={base.icon} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-zinc-100">
                            {base.name}
                          </span>
                          <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                            v{base.version}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div
                      className={`mt-0.5 flex h-4 w-4 items-center justify-center rounded-full border ${
                        selected
                          ? "border-indigo-400 bg-indigo-500 text-white"
                          : "border-white/[0.18] bg-transparent"
                      }`}
                    >
                      {selected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                    </div>
                  </div>

                  <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">
                    {base.description}
                  </p>

                  {base.tags.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {base.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-zinc-400"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Modules Checklist */}
      <section className="space-y-2.5 py-5 border-b border-white/[0.07]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <Package className="h-3.5 w-3.5 text-zinc-500" />
            <span>Módulos Opcionales</span>
          </div>
          <span className="text-[11px] text-zinc-500">
            {selectedModuleIds.length}/{modules.length} activos
          </span>
        </div>

        <div className="space-y-2">
          {modules.map((mod) => {
            const compatible = isModuleCompatible(mod, selectedBaseId);
            const checked = selectedModuleIds.includes(mod.id);
            const depCount =
              Object.keys(mod.dependencies).length +
              Object.keys(mod.devDependencies).length;

            return (
              <label
                key={mod.id}
                title={
                  compatible
                    ? mod.description
                    : `Incompatible con la base seleccionada. Compatible con: ${mod.compatibleBases.join(", ")}`
                }
                className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                  !compatible
                    ? "cursor-not-allowed border-white/[0.05] bg-[#111319] opacity-45"
                    : checked
                      ? "cursor-pointer border-emerald-500/45 bg-emerald-500/[0.07]"
                      : "cursor-pointer border-white/[0.08] bg-[#14171e] hover:border-white/[0.15]"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!compatible || isRunning}
                  onChange={() => toggleModule(mod.id)}
                  className="sr-only"
                />
                <span
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                    checked
                      ? "border-emerald-400 bg-emerald-500 text-zinc-950"
                      : "border-white/[0.2] bg-zinc-900"
                  }`}
                >
                  {checked && <Check className="h-3 w-3 stroke-[3]" />}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-zinc-100">
                      {mod.name}
                    </span>
                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-zinc-400">
                      {mod.category}
                    </span>
                    {!compatible && (
                      <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300">
                        Incompatible
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                    {mod.description}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2 font-mono text-[10px] text-zinc-500">
                    <span>+{depCount} pkg</span>
                    {mod.injections.length > 0 && (
                      <span>
                        • {mod.injections.length}{" "}
                        {mod.injections.length === 1 ? "inyección" : "inyecciones"}
                      </span>
                    )}
                  </div>
                </div>
              </label>
            );
          })}
        </div>
      </section>

      {/* Section 4: Post-Generation Options */}
      <section className="space-y-2.5 pt-5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          <Box className="h-3.5 w-3.5 text-zinc-500" />
          <span>Automatización</span>
        </div>

        <ToggleRow
          label="Inicializar Git"
          description="Ejecuta git init en la carpeta generada"
          checked={initGit}
          onChange={setInitGit}
          icon={<GitBranch className="h-4 w-4" />}
        />

        <ToggleRow
          label="Instalar dependencias"
          description={`Ejecuta ${packageManager} install automáticamente`}
          checked={installDeps}
          onChange={setInstallDeps}
          icon={<Package className="h-4 w-4" />}
        />

        <div className="space-y-1.5 pt-1">
          <span className="block text-[11px] font-medium text-zinc-400">
            Gestor de paquetes
          </span>
          <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-white/[0.07] bg-[#111319] p-1">
            {PACKAGE_MANAGERS.map((pm) => {
              const active = packageManager === pm;
              return (
                <button
                  key={pm}
                  type="button"
                  disabled={!installDeps || isRunning}
                  onClick={() => setPackageManager(pm)}
                  className={`rounded-md py-1.5 font-mono text-xs font-medium transition ${
                    active
                      ? "bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/50"
                      : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                  } disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  {pm}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </aside>
  );
}
