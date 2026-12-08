export interface BaseManifest {
  id: string;
  name: string;
  description: string;
  version: string;
  tags: string[];
  icon?: string | null;
}

export interface InjectionRule {
  targetFile: string;
  slot: string;
  content: string;
}

export interface ModuleManifest {
  id: string;
  name: string;
  description: string;
  category: string;
  compatibleBases: string[];
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  scripts: Record<string, string>;
  injections: InjectionRule[];
}

export interface TemplatesCatalog {
  bases: BaseManifest[];
  modules: ModuleManifest[];
}

export type PackageManager = "pnpm" | "npm" | "bun";

export interface GenerateConfig {
  projectName: string;
  targetDir: string;
  baseId: string;
  moduleIds: string[];
  initGit: boolean;
  installDeps: boolean;
  packageManager: PackageManager;
}

export interface FileTreeNode {
  name: string;
  path: string;
  isDir: boolean;
  fromModule: string | null;
  modifiedBy: string[];
  children: FileTreeNode[];
}

export interface GenerateResult {
  projectPath: string;
  filesCreated: number;
}
