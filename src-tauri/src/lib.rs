mod generator;
mod models;
mod templates;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            templates::get_available_templates,
            generator::preview_project_tree,
            generator::generate_project,
            generator::open_in_vscode
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
