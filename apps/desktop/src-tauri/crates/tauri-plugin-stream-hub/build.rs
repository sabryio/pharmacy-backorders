const COMMANDS: &[&str] = &["unsubscribe"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS).build();
}
