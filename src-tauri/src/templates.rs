use crate::models::{BaseManifest, ModuleManifest, TemplatesCatalog};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

pub fn resolve_templates_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join("templates"));
        if let Some(parent) = cwd.parent() {
            candidates.push(parent.join("templates"));
        }
    }

    let manifest_parent = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../templates");
    candidates.push(manifest_parent);

    if let Ok(resource_dir) = app.path().resource_dir() {
        candidates.push(resource_dir.join("templates"));
    }

    for candidate in &candidates {
        if candidate.is_dir() && candidate.join("bases").is_dir() {
            return candidate
                .canonicalize()
                .map_err(|e| format!("Failed to resolve templates path '{}': {e}", candidate.display()));
        }
    }

    Err(format!(
        "Could not locate templates directory. Checked: {}",
        candidates
            .iter()
            .map(|p| p.display().to_string())
            .collect::<Vec<_>>()
            .join(", ")
    ))
}

fn validate_template_id(id: &str, kind: &str) -> Result<(), String> {
    if id.is_empty()
        || id.contains('/')
        || id.contains('\\')
        || id.contains("..")
        || id.contains('\0')
    {
        return Err(format!("Invalid {kind} identifier: '{id}'"));
    }
    Ok(())
}

pub fn load_base(templates_dir: &Path, base_id: &str) -> Result<(BaseManifest, PathBuf), String> {
    validate_template_id(base_id, "base")?;
    let base_dir = templates_dir.join("bases").join(base_id);
    let manifest_path = base_dir.join("manifest.json");
    if !manifest_path.is_file() {
        return Err(format!(
            "Base template '{base_id}' manifest not found at {}",
            manifest_path.display()
        ));
    }

    let raw = fs::read_to_string(&manifest_path)
        .map_err(|e| format!("Failed to read base manifest '{}': {e}", manifest_path.display()))?;
    let manifest: BaseManifest = serde_json::from_str(&raw)
        .map_err(|e| format!("Invalid JSON in base manifest '{}': {e}", manifest_path.display()))?;

    let files_dir = base_dir.join("files");
    if !files_dir.is_dir() {
        return Err(format!(
            "Base template '{base_id}' is missing its 'files' directory at {}",
            files_dir.display()
        ));
    }

    Ok((manifest, files_dir))
}

pub fn load_module(
    templates_dir: &Path,
    module_id: &str,
) -> Result<(ModuleManifest, PathBuf), String> {
    validate_template_id(module_id, "module")?;
    let module_dir = templates_dir.join("modules").join(module_id);
    let manifest_path = module_dir.join("manifest.json");
    if !manifest_path.is_file() {
        return Err(format!(
            "Module template '{module_id}' manifest not found at {}",
            manifest_path.display()
        ));
    }

    let raw = fs::read_to_string(&manifest_path).map_err(|e| {
        format!(
            "Failed to read module manifest '{}': {e}",
            manifest_path.display()
        )
    })?;
    let manifest: ModuleManifest = serde_json::from_str(&raw).map_err(|e| {
        format!(
            "Invalid JSON in module manifest '{}': {e}",
            manifest_path.display()
        )
    })?;

    let files_dir = module_dir.join("files");
    Ok((manifest, files_dir))
}

pub fn load_catalog_from_dir(templates_dir: &Path) -> Result<TemplatesCatalog, String> {
    let bases_dir = templates_dir.join("bases");
    let modules_dir = templates_dir.join("modules");

    let mut bases = Vec::new();
    if bases_dir.is_dir() {
        let entries = fs::read_dir(&bases_dir).map_err(|e| {
            format!(
                "Failed to read bases directory '{}': {e}",
                bases_dir.display()
            )
        })?;

        for entry in entries {
            let entry = entry.map_err(|e| format!("Failed to inspect base entry: {e}"))?;
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let manifest_path = path.join("manifest.json");
            if !manifest_path.is_file() {
                continue;
            }
            let raw = fs::read_to_string(&manifest_path).map_err(|e| {
                format!(
                    "Failed to read base manifest '{}': {e}",
                    manifest_path.display()
                )
            })?;
            let manifest: BaseManifest = serde_json::from_str(&raw).map_err(|e| {
                format!(
                    "Invalid JSON in base manifest '{}': {e}",
                    manifest_path.display()
                )
            })?;
            bases.push(manifest);
        }
    }

    let mut modules = Vec::new();
    if modules_dir.is_dir() {
        let entries = fs::read_dir(&modules_dir).map_err(|e| {
            format!(
                "Failed to read modules directory '{}': {e}",
                modules_dir.display()
            )
        })?;

        for entry in entries {
            let entry = entry.map_err(|e| format!("Failed to inspect module entry: {e}"))?;
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let manifest_path = path.join("manifest.json");
            if !manifest_path.is_file() {
                continue;
            }
            let raw = fs::read_to_string(&manifest_path).map_err(|e| {
                format!(
                    "Failed to read module manifest '{}': {e}",
                    manifest_path.display()
                )
            })?;
            let manifest: ModuleManifest = serde_json::from_str(&raw).map_err(|e| {
                format!(
                    "Invalid JSON in module manifest '{}': {e}",
                    manifest_path.display()
                )
            })?;
            modules.push(manifest);
        }
    }

    bases.sort_by(|a, b| a.name.cmp(&b.name));
    modules.sort_by(|a, b| a.name.cmp(&b.name));

    Ok(TemplatesCatalog { bases, modules })
}

#[tauri::command]
pub fn get_available_templates(app: AppHandle) -> Result<TemplatesCatalog, String> {
    let templates_dir = resolve_templates_dir(&app)?;
    load_catalog_from_dir(&templates_dir)
}
