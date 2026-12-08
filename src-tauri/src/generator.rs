use crate::models::{FileTreeNode, GenerateConfig, GenerateResult, InjectionRule, ModuleManifest};
use crate::templates::{load_base, load_module, resolve_templates_dir};
use handlebars::Handlebars;
use serde_json::{Map, Value};
use std::collections::BTreeMap;
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;
use tauri::{AppHandle, Emitter};
use walkdir::WalkDir;

#[derive(Debug, Default)]
struct FileMeta {
    from_module: Option<String>,
    modified_by: Vec<String>,
}

#[derive(Debug, Default)]
struct TreeBuilderNode {
    name: String,
    path: String,
    is_dir: bool,
    from_module: Option<String>,
    modified_by: Vec<String>,
    children: BTreeMap<String, TreeBuilderNode>,
}

impl TreeBuilderNode {
    fn into_file_tree_node(self) -> FileTreeNode {
        let mut children: Vec<FileTreeNode> = self
            .children
            .into_values()
            .map(TreeBuilderNode::into_file_tree_node)
            .collect();

        children.sort_by(|a, b| match (a.is_dir, b.is_dir) {
            (true, false) => std::cmp::Ordering::Less,
            (false, true) => std::cmp::Ordering::Greater,
            _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
        });

        FileTreeNode {
            name: self.name,
            path: self.path,
            is_dir: self.is_dir,
            from_module: self.from_module,
            modified_by: self.modified_by,
            children,
        }
    }
}

pub fn validate_project_name(name: &str) -> Result<(), String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Project name cannot be empty.".to_string());
    }
    if trimmed == "." || trimmed == ".." {
        return Err("Project name cannot be '.' or '..'.".to_string());
    }
    let invalid_chars = ['/', '\\', '\0', '<', '>', ':', '"', '|', '?', '*'];
    if trimmed.chars().any(|c| invalid_chars.contains(&c)) || trimmed.contains("..") {
        return Err("Project name contains invalid filesystem characters.".to_string());
    }
    Ok(())
}

fn normalize_rel_path(path: &Path) -> String {
    path.components()
        .map(|c| c.as_os_str().to_string_lossy().to_string())
        .collect::<Vec<_>>()
        .join("/")
}

fn is_likely_binary(path: &Path) -> bool {
    let binary_exts = [
        "png", "jpg", "jpeg", "gif", "webp", "ico", "icns", "bmp", "pdf", "zip", "gz", "tar",
        "woff", "woff2", "ttf", "otf", "eot", "mp3", "mp4", "wav", "wasm", "exe", "dll", "so",
    ];
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| binary_exts.contains(&ext.to_lowercase().as_str()))
        .unwrap_or(false)
}

pub fn build_preview_tree(
    templates_dir: &Path,
    base_id: &str,
    module_ids: &[String],
) -> Result<Vec<FileTreeNode>, String> {
    let (_base_manifest, base_files_dir) = load_base(templates_dir, base_id)?;

    let mut files: BTreeMap<String, FileMeta> = BTreeMap::new();

    for entry in WalkDir::new(&base_files_dir).into_iter() {
        let entry = entry.map_err(|e| format!("Failed walking base template files: {e}"))?;
        if !entry.file_type().is_file() {
            continue;
        }
        let rel = entry
            .path()
            .strip_prefix(&base_files_dir)
            .map_err(|e| format!("Failed computing relative base path: {e}"))?;
        let rel_str = normalize_rel_path(rel);
        files.insert(
            rel_str,
            FileMeta {
                from_module: None,
                modified_by: Vec::new(),
            },
        );
    }

    for module_id in module_ids {
        let (module_manifest, module_files_dir) = load_module(templates_dir, module_id)?;
        if !module_manifest.compatible_bases.is_empty()
            && !module_manifest
                .compatible_bases
                .iter()
                .any(|b| b == base_id)
        {
            return Err(format!(
                "Module '{}' is not compatible with base '{}'.",
                module_manifest.name, base_id
            ));
        }

        if module_files_dir.is_dir() {
            for entry in WalkDir::new(&module_files_dir).into_iter() {
                let entry =
                    entry.map_err(|e| format!("Failed walking module '{}' files: {e}", module_id))?;
                if !entry.file_type().is_file() {
                    continue;
                }
                let rel = entry
                    .path()
                    .strip_prefix(&module_files_dir)
                    .map_err(|e| format!("Failed computing relative module path: {e}"))?;
                let rel_str = normalize_rel_path(rel);
                files.insert(
                    rel_str,
                    FileMeta {
                        from_module: Some(module_manifest.id.clone()),
                        modified_by: Vec::new(),
                    },
                );
            }
        }

        let touches_pkg = !module_manifest.dependencies.is_empty()
            || !module_manifest.dev_dependencies.is_empty()
            || !module_manifest.scripts.is_empty();
        if touches_pkg {
            if let Some(pkg_meta) = files.get_mut("package.json") {
                if !pkg_meta.modified_by.contains(&module_manifest.id) {
                    pkg_meta.modified_by.push(module_manifest.id.clone());
                }
            }
        }

        for injection in &module_manifest.injections {
            let target = injection.target_file.replace('\\', "/");
            if let Some(meta) = files.get_mut(&target) {
                if !meta.modified_by.contains(&module_manifest.id) {
                    meta.modified_by.push(module_manifest.id.clone());
                }
            }
        }
    }

    let mut root = TreeBuilderNode::default();

    for (rel_path, meta) in files {
        let parts: Vec<&str> = rel_path.split('/').filter(|p| !p.is_empty()).collect();
        if parts.is_empty() {
            continue;
        }
        let mut current = &mut root;
        let mut acc_path = String::new();

        for (idx, part) in parts.iter().enumerate() {
            if !acc_path.is_empty() {
                acc_path.push('/');
            }
            acc_path.push_str(part);

            let is_last = idx == parts.len() - 1;
            current = current
                .children
                .entry((*part).to_string())
                .or_insert_with(|| TreeBuilderNode {
                    name: (*part).to_string(),
                    path: acc_path.clone(),
                    is_dir: !is_last,
                    from_module: None,
                    modified_by: Vec::new(),
                    children: BTreeMap::new(),
                });

            if is_last {
                current.is_dir = false;
                current.from_module = meta.from_module.clone();
                current.modified_by = meta.modified_by.clone();
            }
        }
    }

    Ok(root.into_file_tree_node().children)
}

fn merge_string_map(
    root: &mut Map<String, Value>,
    section: &str,
    entries: &BTreeMap<String, String>,
) -> Result<(), String> {
    if entries.is_empty() {
        return Ok(());
    }

    let existing = root
        .entry(section.to_string())
        .or_insert_with(|| Value::Object(Map::new()));

    let obj = existing.as_object_mut().ok_or_else(|| {
        format!("Expected '{section}' in package.json to be a JSON object.")
    })?;

    let mut sorted: BTreeMap<String, Value> = obj
        .iter()
        .map(|(k, v)| (k.clone(), v.clone()))
        .collect();

    for (k, v) in entries {
        sorted.insert(k.clone(), Value::String(v.clone()));
    }

    let mut new_map = Map::new();
    for (k, v) in sorted {
        new_map.insert(k, v);
    }
    *obj = new_map;
    Ok(())
}

pub fn deep_merge_package_json(
    base_json: &str,
    modules: &[ModuleManifest],
) -> Result<String, String> {
    let mut parsed: Value = serde_json::from_str(base_json)
        .map_err(|e| format!("Failed to parse package.json for merge: {e}"))?;

    let root = parsed
        .as_object_mut()
        .ok_or_else(|| "package.json root must be a JSON object.".to_string())?;

    for module in modules {
        merge_string_map(root, "dependencies", &module.dependencies)?;
        merge_string_map(root, "devDependencies", &module.dev_dependencies)?;
        merge_string_map(root, "scripts", &module.scripts)?;
    }

    let mut formatted = serde_json::to_string_pretty(&parsed)
        .map_err(|e| format!("Failed to serialize merged package.json: {e}"))?;
    formatted.push('\n');
    Ok(formatted)
}

fn is_slot_marker_line(line: &str) -> bool {
    let trimmed = line.trim();
    if !trimmed.contains("@slot:") {
        return false;
    }
    (trimmed.starts_with("//") && trimmed.contains("@slot:"))
        || (trimmed.starts_with("{/*") && trimmed.ends_with("*/}"))
        || (trimmed.starts_with("/*") && trimmed.ends_with("*/"))
        || (trimmed.starts_with("<!--") && trimmed.ends_with("-->"))
}

pub fn apply_injections_and_clean_slots(content: &str, rules: &[&InjectionRule]) -> String {
    let mut by_slot: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
    for rule in rules {
        by_slot
            .entry(rule.slot.as_str())
            .or_default()
            .push(rule.content.as_str());
    }

    let has_trailing_newline = content.ends_with('\n');
    let mut output_lines: Vec<String> = Vec::new();

    for line in content.lines() {
        let trimmed = line.trim();
        let leading_ws: String = line.chars().take_while(|c| c.is_whitespace()).collect();

        if let Some(snippets) = by_slot.get(trimmed) {
            for snippet in snippets {
                for snippet_line in snippet.lines() {
                    if snippet_line.trim().is_empty() {
                        output_lines.push(String::new());
                    } else {
                        output_lines.push(format!("{leading_ws}{snippet_line}"));
                    }
                }
            }
            continue;
        }

        let mut replaced_inline = None;
        for (slot, snippets) in &by_slot {
            if line.contains(slot) {
                let joined = snippets.join("\n");
                replaced_inline = Some(line.replace(slot, &joined));
                break;
            }
        }
        if let Some(updated) = replaced_inline {
            output_lines.push(updated);
            continue;
        }

        if is_slot_marker_line(line) {
            continue;
        }

        output_lines.push(line.to_string());
    }

    while output_lines.first().map(|l| l.is_empty()).unwrap_or(false) {
        output_lines.remove(0);
    }

    let mut result = output_lines.join("\n");
    if has_trailing_newline && !result.is_empty() {
        result.push('\n');
    }
    result
}

pub fn render_handlebars(content: &str, project_name: &str) -> Result<String, String> {
    if !content.contains("{{") {
        return Ok(content.to_string());
    }

    let mut hbs = Handlebars::new();
    hbs.register_escape_fn(handlebars::no_escape);
    let data = serde_json::json!({
        "projectName": project_name,
    });

    hbs.render_template(content, &data)
        .map_err(|e| format!("Handlebars template error: {e}"))
}

fn copy_dir_files(src_dir: &Path, dst_dir: &Path) -> Result<usize, String> {
    let mut copied = 0usize;
    for entry in WalkDir::new(src_dir).into_iter() {
        let entry = entry.map_err(|e| format!("Error walking '{}': {e}", src_dir.display()))?;
        let rel = entry
            .path()
            .strip_prefix(src_dir)
            .map_err(|e| format!("Error computing relative path: {e}"))?;

        if rel.as_os_str().is_empty() {
            continue;
        }

        let target_path = dst_dir.join(rel);
        if entry.file_type().is_dir() {
            fs::create_dir_all(&target_path).map_err(|e| {
                format!(
                    "Failed to create directory '{}': {e}",
                    target_path.display()
                )
            })?;
        } else if entry.file_type().is_file() {
            if let Some(parent) = target_path.parent() {
                fs::create_dir_all(parent).map_err(|e| {
                    format!(
                        "Failed to create parent directory '{}': {e}",
                        parent.display()
                    )
                })?;
            }
            fs::copy(entry.path(), &target_path).map_err(|e| {
                format!(
                    "Failed to copy '{}' to '{}': {e}",
                    entry.path().display(),
                    target_path.display()
                )
            })?;
            copied += 1;
        }
    }
    Ok(copied)
}

pub fn generate_project_files<F>(
    templates_dir: &Path,
    config: &GenerateConfig,
    mut emit_log: F,
) -> Result<GenerateResult, String>
where
    F: FnMut(String),
{
    validate_project_name(&config.project_name)?;
    let project_name = config.project_name.trim();

    let target_parent = PathBuf::from(&config.target_dir);
    if config.target_dir.trim().is_empty() || !target_parent.is_dir() {
        return Err(format!(
            "Target directory does not exist: '{}'",
            config.target_dir
        ));
    }

    let project_path = target_parent.join(project_name);
    if project_path.exists() {
        let is_non_empty = fs::read_dir(&project_path)
            .map(|mut entries| entries.next().is_some())
            .unwrap_or(true);
        if is_non_empty {
            return Err(format!(
                "Destination folder '{}' already exists and is not empty.",
                project_path.display()
            ));
        }
    }

    let (base_manifest, base_files_dir) = load_base(templates_dir, &config.base_id)?;
    let mut loaded_modules: Vec<(ModuleManifest, PathBuf)> = Vec::new();
    for module_id in &config.module_ids {
        let (manifest, files_dir) = load_module(templates_dir, module_id)?;
        if !manifest.compatible_bases.is_empty()
            && !manifest.compatible_bases.iter().any(|b| b == &base_manifest.id)
        {
            return Err(format!(
                "Module '{}' is not compatible with base '{}'.",
                manifest.name, base_manifest.name
            ));
        }
        loaded_modules.push((manifest, files_dir));
    }

    fs::create_dir_all(&project_path).map_err(|e| {
        format!(
            "Failed to create project directory '{}': {e}",
            project_path.display()
        )
    })?;

    // 1. Copy base template files
    emit_log(format!(
        "[BoltStart] Copying base '{}' into {}...",
        base_manifest.name,
        project_path.display()
    ));
    let mut files_created = copy_dir_files(&base_files_dir, &project_path)?;

    // 2. Overlay selected module files
    for (module_manifest, module_files_dir) in &loaded_modules {
        if module_files_dir.is_dir() {
            emit_log(format!(
                "[BoltStart] Applying module '{}' files...",
                module_manifest.name
            ));
            let module_files = copy_dir_files(module_files_dir, &project_path)?;
            files_created += module_files;
        }
    }

    // 3. Deep-merge package.json
    let pkg_path = project_path.join("package.json");
    if pkg_path.is_file() && !loaded_modules.is_empty() {
        emit_log("[BoltStart] Deep-merging dependencies and scripts in package.json...".to_string());
        let raw_pkg = fs::read_to_string(&pkg_path)
            .map_err(|e| format!("Failed reading generated package.json: {e}"))?;
        let manifests: Vec<ModuleManifest> =
            loaded_modules.iter().map(|(m, _)| m.clone()).collect();
        let merged_pkg = deep_merge_package_json(&raw_pkg, &manifests)?;
        fs::write(&pkg_path, merged_pkg)
            .map_err(|e| format!("Failed writing merged package.json: {e}"))?;
    }

    // 4. Process injections and strip leftover @slot markers
    emit_log("[BoltStart] Processing @slot injections and cleaning markers...".to_string());
    let mut injections_by_file: BTreeMap<String, Vec<&InjectionRule>> = BTreeMap::new();
    for (module_manifest, _) in &loaded_modules {
        for rule in &module_manifest.injections {
            let normalized = rule.target_file.replace('\\', "/");
            injections_by_file.entry(normalized).or_default().push(rule);
        }
    }

    for entry in WalkDir::new(&project_path).into_iter() {
        let entry = entry.map_err(|e| format!("Failed walking generated project: {e}"))?;
        if !entry.file_type().is_file() || is_likely_binary(entry.path()) {
            continue;
        }
        let rel = entry
            .path()
            .strip_prefix(&project_path)
            .map_err(|e| format!("Failed computing generated relative path: {e}"))?;
        let rel_str = normalize_rel_path(rel);

        let Ok(content) = fs::read_to_string(entry.path()) else {
            continue;
        };

        let rules = injections_by_file
            .get(&rel_str)
            .map(Vec::as_slice)
            .unwrap_or(&[]);

        let after_injections = if !rules.is_empty() || content.contains("@slot:") {
            apply_injections_and_clean_slots(&content, rules)
        } else {
            content
        };

        // 5. Render Handlebars variables ({{projectName}})
        let rendered = render_handlebars(&after_injections, project_name).map_err(|e| {
            format!("Failed rendering Handlebars in '{}': {e}", rel_str)
        })?;

        fs::write(entry.path(), rendered)
            .map_err(|e| format!("Failed writing processed file '{}': {e}", rel_str))?;
    }

    emit_log("[BoltStart] Rendered template variables with Handlebars.".to_string());

    Ok(GenerateResult {
        project_path: project_path.to_string_lossy().to_string(),
        files_created,
    })
}

fn build_shell_command(program: &str, args: &[&str], cwd: &Path) -> Command {
    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("cmd");
        cmd.arg("/C").arg(program).args(args).current_dir(cwd);
        cmd
    }
    #[cfg(not(target_os = "windows"))]
    {
        let mut cmd = Command::new(program);
        cmd.args(args).current_dir(cwd);
        cmd
    }
}

fn run_command_streaming(
    app: &AppHandle,
    program: &str,
    args: &[&str],
    cwd: &Path,
) -> Result<(), String> {
    let display_cmd = format!("$ {} {}", program, args.join(" "));
    let _ = app.emit("cli-log", display_cmd);

    let mut cmd = build_shell_command(program, args, cwd);
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());

    let mut child = cmd.spawn().map_err(|e| {
        let msg = format!(
            "Failed to execute '{}': {e}. Ensure '{}' is installed and available in PATH.",
            program, program
        );
        let _ = app.emit("cli-log", format!("[error] {msg}"));
        msg
    })?;

    let stdout = child.stdout.take();
    let stderr = child.stderr.take();

    let app_out = app.clone();
    let out_handle = thread::spawn(move || {
        if let Some(stream) = stdout {
            let reader = BufReader::new(stream);
            for line in reader.lines().map_while(Result::ok) {
                let _ = app_out.emit("cli-log", line);
            }
        }
    });

    let app_err = app.clone();
    let err_handle = thread::spawn(move || {
        if let Some(stream) = stderr {
            let reader = BufReader::new(stream);
            for line in reader.lines().map_while(Result::ok) {
                let _ = app_err.emit("cli-log", line);
            }
        }
    });

    let status = child
        .wait()
        .map_err(|e| format!("Failed waiting for '{}': {e}", program))?;
    let _ = out_handle.join();
    let _ = err_handle.join();

    if !status.success() {
        let code = status
            .code()
            .map(|c| c.to_string())
            .unwrap_or_else(|| "terminated".to_string());
        let msg = format!("Command '{} {}' exited with status {code}.", program, args.join(" "));
        let _ = app.emit("cli-log", format!("[error] {msg}"));
        return Err(msg);
    }

    Ok(())
}

#[tauri::command]
pub fn preview_project_tree(
    app: AppHandle,
    base_id: String,
    module_ids: Vec<String>,
) -> Result<Vec<FileTreeNode>, String> {
    let templates_dir = resolve_templates_dir(&app)?;
    build_preview_tree(&templates_dir, &base_id, &module_ids)
}

#[tauri::command]
pub async fn generate_project(
    app: AppHandle,
    config: GenerateConfig,
) -> Result<GenerateResult, String> {
    let templates_dir = resolve_templates_dir(&app)?;
    let app_handle = app.clone();

    tauri::async_runtime::spawn_blocking(move || {
        let result = generate_project_files(&templates_dir, &config, |line| {
            let _ = app_handle.emit("cli-log", line);
        })?;

        let project_path = PathBuf::from(&result.project_path);

        if config.init_git {
            let _ = app_handle.emit("cli-log", "[BoltStart] Initializing Git repository...");
            run_command_streaming(&app_handle, "git", &["init"], &project_path)?;
        }

        if config.install_deps {
            let pm = config.package_manager.as_str();
            let _ = app_handle.emit(
                "cli-log",
                format!("[BoltStart] Installing dependencies with {pm}..."),
            );
            run_command_streaming(&app_handle, pm, &["install"], &project_path)?;
        }

        let _ = app_handle.emit(
            "cli-log",
            format!(
                "[BoltStart] Done! Project created at {}",
                result.project_path
            ),
        );

        Ok(result)
    })
    .await
    .map_err(|e| format!("Generation task panicked: {e}"))?
}

#[tauri::command]
pub fn open_in_vscode(path: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    if !target.exists() {
        return Err(format!("Project path does not exist: '{path}'"));
    }

    let mut cmd = build_shell_command("code", &[&path], &target);
    cmd.spawn().map_err(|e| {
        format!(
            "Could not launch VS Code ('code' CLI): {e}. Make sure VS Code's 'code' command is in your PATH."
        )
    })?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::PackageManager;

    fn templates_root() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../templates")
    }

    #[test]
    fn test_deep_merge_package_json() {
        let base = r#"{
  "name": "{{projectName}}",
  "scripts": { "dev": "vite" },
  "dependencies": { "react": "^19.0.0" },
  "devDependencies": { "vite": "^6.0.0" }
}"#;

        let modules = vec![
            ModuleManifest {
                id: "tailwind".into(),
                name: "Tailwind".into(),
                description: "".into(),
                category: "Styling".into(),
                compatible_bases: vec!["react-vite-ts".into()],
                dependencies: BTreeMap::new(),
                dev_dependencies: BTreeMap::from([("tailwindcss".into(), "^4.1.0".into())]),
                scripts: BTreeMap::new(),
                injections: vec![],
            },
            ModuleManifest {
                id: "zustand".into(),
                name: "Zustand".into(),
                description: "".into(),
                category: "State".into(),
                compatible_bases: vec!["react-vite-ts".into()],
                dependencies: BTreeMap::from([("zustand".into(), "^5.0.0".into())]),
                dev_dependencies: BTreeMap::new(),
                scripts: BTreeMap::from([("typecheck".into(), "tsc --noEmit".into())]),
                injections: vec![],
            },
        ];

        let merged = deep_merge_package_json(base, &modules).expect("merge failed");
        let parsed: Value = serde_json::from_str(&merged).expect("invalid json");
        assert_eq!(parsed["dependencies"]["react"], "^19.0.0");
        assert_eq!(parsed["dependencies"]["zustand"], "^5.0.0");
        assert_eq!(parsed["devDependencies"]["tailwindcss"], "^4.1.0");
        assert_eq!(parsed["devDependencies"]["vite"], "^6.0.0");
        assert_eq!(parsed["scripts"]["dev"], "vite");
        assert_eq!(parsed["scripts"]["typecheck"], "tsc --noEmit");
    }

    #[test]
    fn test_apply_injections_and_clean_slots() {
        let src = "// @slot:imports\n\nexport default function App() {\n  return (\n    <div>\n      {/* @slot:content */}\n      {/* @slot:unused */}\n    </div>\n  );\n}\n";
        let r1 = InjectionRule {
            target_file: "src/App.tsx".into(),
            slot: "// @slot:imports".into(),
            content: "import { CounterDemo } from \"./components/CounterDemo\";".into(),
        };
        let r2 = InjectionRule {
            target_file: "src/App.tsx".into(),
            slot: "{/* @slot:content */}".into(),
            content: "<CounterDemo />".into(),
        };

        let out = apply_injections_and_clean_slots(src, &[&r1, &r2]);
        assert!(out.contains("import { CounterDemo } from \"./components/CounterDemo\";"));
        assert!(out.contains("      <CounterDemo />"));
        assert!(!out.contains("@slot:"));
    }

    #[test]
    fn test_render_handlebars_no_escape() {
        let tpl = "const title = \"{{projectName}}\"; // <tag>";
        let out = render_handlebars(tpl, "my-app").expect("render failed");
        assert_eq!(out, "const title = \"my-app\"; // <tag>");
    }

    #[test]
    fn test_preview_and_full_generation() {
        let templates = templates_root();
        let tree = build_preview_tree(
            &templates,
            "react-vite-ts",
            &["tailwind".into(), "zustand".into()],
        )
        .expect("preview failed");

        fn find_node<'a>(nodes: &'a [FileTreeNode], path: &str) -> Option<&'a FileTreeNode> {
            for n in nodes {
                if n.path == path {
                    return Some(n);
                }
                if let Some(found) = find_node(&n.children, path) {
                    return Some(found);
                }
            }
            None
        }

        let store_node =
            find_node(&tree, "src/store/useCounterStore.ts").expect("missing zustand store");
        assert_eq!(store_node.from_module.as_deref(), Some("zustand"));

        let postcss_node = find_node(&tree, "postcss.config.mjs").expect("missing postcss config");
        assert_eq!(postcss_node.from_module.as_deref(), Some("tailwind"));

        let temp_base = std::env::temp_dir().join(format!(
            "boltstart-test-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&temp_base);
        fs::create_dir_all(&temp_base).unwrap();

        let config = GenerateConfig {
            project_name: "demo-boltstart-app".into(),
            target_dir: temp_base.to_string_lossy().to_string(),
            base_id: "react-vite-ts".into(),
            module_ids: vec!["tailwind".into(), "zustand".into()],
            init_git: false,
            install_deps: false,
            package_manager: PackageManager::Pnpm,
        };

        let result = generate_project_files(&templates, &config, |_| {}).expect("generate failed");
        let generated_dir = PathBuf::from(&result.project_path);

        let pkg = fs::read_to_string(generated_dir.join("package.json")).unwrap();
        let pkg_json: Value = serde_json::from_str(&pkg).unwrap();
        assert_eq!(pkg_json["name"], "demo-boltstart-app");
        assert!(pkg_json["dependencies"]["zustand"].is_string());
        assert!(pkg_json["devDependencies"]["tailwindcss"].is_string());

        let app_tsx = fs::read_to_string(generated_dir.join("src/App.tsx")).unwrap();
        assert!(app_tsx.contains("CounterDemo"));
        assert!(app_tsx.contains("demo-boltstart-app"));
        assert!(!app_tsx.contains("@slot:"));

        let index_css = fs::read_to_string(generated_dir.join("src/index.css")).unwrap();
        assert!(index_css.contains("@import \"tailwindcss\";"));
        assert!(!index_css.contains("@slot:"));

        let _ = fs::remove_dir_all(&temp_base);
    }

    #[test]
    fn test_fastify_mongodb_generation_with_expo() {
        let templates = templates_root();
        let tree = build_preview_tree(
            &templates,
            "fastify-better-auth-mongodb",
            &["better-auth-expo".into()],
        )
        .expect("preview failed");

        fn find_node<'a>(nodes: &'a [FileTreeNode], path: &str) -> Option<&'a FileTreeNode> {
            for n in nodes {
                if n.path == path {
                    return Some(n);
                }
                if let Some(found) = find_node(&n.children, path) {
                    return Some(found);
                }
            }
            None
        }

        let auth_node = find_node(&tree, "src/lib/auth.ts").expect("missing src/lib/auth.ts");
        assert!(auth_node.modified_by.contains(&"better-auth-expo".to_string()));

        let pkg_node = find_node(&tree, "package.json").expect("missing package.json");
        assert!(pkg_node.modified_by.contains(&"better-auth-expo".to_string()));

        let temp_base = std::env::temp_dir().join(format!(
            "boltstart-test-fastify-mongo-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&temp_base);
        fs::create_dir_all(&temp_base).unwrap();

        let config = GenerateConfig {
            project_name: "my-mongo-api".into(),
            target_dir: temp_base.to_string_lossy().to_string(),
            base_id: "fastify-better-auth-mongodb".into(),
            module_ids: vec!["better-auth-expo".into()],
            init_git: false,
            install_deps: false,
            package_manager: PackageManager::Pnpm,
        };

        let result = generate_project_files(&templates, &config, |_| {}).expect("generate failed");
        let generated_dir = PathBuf::from(&result.project_path);

        let pkg = fs::read_to_string(generated_dir.join("package.json")).unwrap();
        let pkg_json: Value = serde_json::from_str(&pkg).unwrap();
        assert_eq!(pkg_json["name"], "my-mongo-api");
        assert!(pkg_json["dependencies"]["fastify"].is_string());
        assert!(pkg_json["dependencies"]["@fastify/mongodb"].is_string());
        assert!(pkg_json["dependencies"]["better-auth"].is_string());
        assert!(pkg_json["dependencies"]["@better-auth/expo"].is_string());

        let auth_ts = fs::read_to_string(generated_dir.join("src/lib/auth.ts")).unwrap();
        assert!(auth_ts.contains("import { expo } from \"@better-auth/expo\";"));
        assert!(auth_ts.contains("expo(),"));
        assert!(auth_ts.contains("\"my-mongo-api://\","));
        assert!(auth_ts.contains("mongodbAdapter(db, { client: db.client })"));
        assert!(!auth_ts.contains("@slot:"));

        let env_ts = fs::read_to_string(generated_dir.join("src/env.ts")).unwrap();
        assert!(env_ts.contains("\"my-mongo-api\""));
        assert!(!env_ts.contains("{{projectName}}"));

        let app_ts = fs::read_to_string(generated_dir.join("src/app.ts")).unwrap();
        assert!(!app_ts.contains("@slot:"));
        assert!(app_ts.contains("ProfileRoute"));

        let _ = fs::remove_dir_all(&temp_base);
    }

    #[test]
    fn test_fastify_postgres_generation_without_modules() {
        let templates = templates_root();

        let incompatible = build_preview_tree(
            &templates,
            "fastify-better-auth-postgres",
            &["tailwind".into()],
        );
        assert!(incompatible.is_err());

        let temp_base = std::env::temp_dir().join(format!(
            "boltstart-test-fastify-pg-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&temp_base);
        fs::create_dir_all(&temp_base).unwrap();

        let config = GenerateConfig {
            project_name: "my-pg-api".into(),
            target_dir: temp_base.to_string_lossy().to_string(),
            base_id: "fastify-better-auth-postgres".into(),
            module_ids: vec![],
            init_git: false,
            install_deps: false,
            package_manager: PackageManager::Pnpm,
        };

        let result = generate_project_files(&templates, &config, |_| {}).expect("generate failed");
        let generated_dir = PathBuf::from(&result.project_path);

        let pkg = fs::read_to_string(generated_dir.join("package.json")).unwrap();
        let pkg_json: Value = serde_json::from_str(&pkg).unwrap();
        assert_eq!(pkg_json["name"], "my-pg-api");
        assert!(pkg_json["dependencies"]["fastify"].is_string());
        assert!(pkg_json["dependencies"]["@fastify/postgres"].is_string());
        assert!(pkg_json["dependencies"]["pg"].is_string());
        assert!(pkg_json["dependencies"]["better-auth"].is_string());
        assert!(pkg_json["devDependencies"]["@types/pg"].is_string());
        assert!(pkg_json["dependencies"].get("@better-auth/expo").is_none());

        let auth_ts = fs::read_to_string(generated_dir.join("src/lib/auth.ts")).unwrap();
        assert!(auth_ts.contains("database: pool,"));
        assert!(!auth_ts.contains("@better-auth/expo"));
        assert!(!auth_ts.contains("@slot:"));

        let env_example = fs::read_to_string(generated_dir.join(".env.example")).unwrap();
        assert!(env_example.contains("DATABASE_URL=postgresql://postgres:postgres@localhost:5432/my-pg-api"));

        let _ = fs::remove_dir_all(&temp_base);
    }
}
