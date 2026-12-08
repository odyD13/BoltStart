import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import type {
  BaseManifest,
  FileTreeNode,
  GenerateConfig,
  GenerateResult,
  ModuleManifest,
  PackageManager,
  TemplatesCatalog,
} from "../types/scaffold";

export type GenerationStatus = "idle" | "running" | "success" | "error";

interface ScaffoldState {
  // Catalog
  bases: BaseManifest[];
  modules: ModuleManifest[];
  loadingTemplates: boolean;
  templatesError: string | null;

  // Configuration
  projectName: string;
  targetDir: string;
  selectedBaseId: string;
  selectedModuleIds: string[];
  initGit: boolean;
  installDeps: boolean;
  packageManager: PackageManager;

  // Preview
  fileTree: FileTreeNode[];
  loadingPreview: boolean;
  previewError: string | null;

  // Generation & Terminal
  generationStatus: GenerationStatus;
  generationError: string | null;
  generatedPath: string | null;
  filesCreated: number | null;
  logs: string[];

  // Actions
  loadTemplates: () => Promise<void>;
  setProjectName: (name: string) => void;
  setTargetDir: (dir: string) => void;
  selectBase: (baseId: string) => void;
  toggleModule: (moduleId: string) => void;
  setInitGit: (enabled: boolean) => void;
  setInstallDeps: (enabled: boolean) => void;
  setPackageManager: (pm: PackageManager) => void;
  refreshPreview: () => Promise<void>;
  appendLog: (line: string) => void;
  clearLogs: () => void;
  setActionError: (message: string | null) => void;
  generateProject: () => Promise<void>;
}

function formatError(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  return String(err);
}

export function isModuleCompatible(module: ModuleManifest, baseId: string): boolean {
  if (!baseId) return false;
  if (module.compatibleBases.length === 0) return true;
  return module.compatibleBases.includes(baseId);
}

export const useScaffoldStore = create<ScaffoldState>((set, get) => ({
  bases: [],
  modules: [],
  loadingTemplates: false,
  templatesError: null,

  projectName: "my-boltstart-app",
  targetDir: "",
  selectedBaseId: "",
  selectedModuleIds: [],
  initGit: true,
  installDeps: true,
  packageManager: "pnpm",

  fileTree: [],
  loadingPreview: false,
  previewError: null,

  generationStatus: "idle",
  generationError: null,
  generatedPath: null,
  filesCreated: null,
  logs: [],

  loadTemplates: async () => {
    set({ loadingTemplates: true, templatesError: null });
    try {
      const catalog = await invoke<TemplatesCatalog>("get_available_templates");
      const currentBase = get().selectedBaseId;
      const nextBaseId =
        catalog.bases.find((b) => b.id === currentBase)?.id ??
        catalog.bases[0]?.id ??
        "";

      const compatibleSelected = get().selectedModuleIds.filter((id) => {
        const mod = catalog.modules.find((m) => m.id === id);
        return mod ? isModuleCompatible(mod, nextBaseId) : false;
      });

      set({
        bases: catalog.bases,
        modules: catalog.modules,
        selectedBaseId: nextBaseId,
        selectedModuleIds: compatibleSelected,
        loadingTemplates: false,
      });

      if (nextBaseId) {
        await get().refreshPreview();
      }
    } catch (err) {
      set({
        loadingTemplates: false,
        templatesError: formatError(err),
      });
    }
  },

  setProjectName: (projectName) => set({ projectName }),

  setTargetDir: (targetDir) => set({ targetDir }),

  selectBase: (baseId) => {
    const { modules, selectedModuleIds } = get();
    const filteredModules = selectedModuleIds.filter((id) => {
      const mod = modules.find((m) => m.id === id);
      return mod ? isModuleCompatible(mod, baseId) : false;
    });
    set({ selectedBaseId: baseId, selectedModuleIds: filteredModules });
    void get().refreshPreview();
  },

  toggleModule: (moduleId) => {
    const { modules, selectedBaseId, selectedModuleIds } = get();
    const targetMod = modules.find((m) => m.id === moduleId);
    if (!targetMod || !isModuleCompatible(targetMod, selectedBaseId)) {
      return;
    }

    const exists = selectedModuleIds.includes(moduleId);
    const next = exists
      ? selectedModuleIds.filter((id) => id !== moduleId)
      : [...selectedModuleIds, moduleId];

    set({ selectedModuleIds: next });
    void get().refreshPreview();
  },

  setInitGit: (initGit) => set({ initGit }),

  setInstallDeps: (installDeps) => set({ installDeps }),

  setPackageManager: (packageManager) => set({ packageManager }),

  refreshPreview: async () => {
    const { selectedBaseId, selectedModuleIds } = get();
    if (!selectedBaseId) {
      set({ fileTree: [], previewError: null });
      return;
    }
    set({ loadingPreview: true, previewError: null });
    try {
      const tree = await invoke<FileTreeNode[]>("preview_project_tree", {
        baseId: selectedBaseId,
        moduleIds: selectedModuleIds,
      });
      set({ fileTree: tree, loadingPreview: false });
    } catch (err) {
      set({ loadingPreview: false, previewError: formatError(err) });
    }
  },

  appendLog: (line) =>
    set((state) => ({
      logs: [...state.logs, line],
    })),

  clearLogs: () => set({ logs: [] }),

  setActionError: (message) =>
    set((state) => ({
      generationError: message,
      generationStatus: message ? "error" : state.generationStatus,
    })),

  generateProject: async () => {
    const {
      projectName,
      targetDir,
      selectedBaseId,
      selectedModuleIds,
      initGit,
      installDeps,
      packageManager,
    } = get();

    set({
      generationStatus: "running",
      generationError: null,
      generatedPath: null,
      filesCreated: null,
      logs: [],
    });

    const config: GenerateConfig = {
      projectName: projectName.trim(),
      targetDir,
      baseId: selectedBaseId,
      moduleIds: selectedModuleIds,
      initGit,
      installDeps,
      packageManager,
    };

    try {
      const result = await invoke<GenerateResult>("generate_project", { config });
      set({
        generationStatus: "success",
        generatedPath: result.projectPath,
        filesCreated: result.filesCreated,
      });
    } catch (err) {
      set({
        generationStatus: "error",
        generationError: formatError(err),
      });
    }
  },
}));
