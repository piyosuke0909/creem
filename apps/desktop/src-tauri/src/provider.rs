use crate::model::{CreatorSession, EditPlan, ProviderStatus};
use anyhow::{anyhow, Context, Result};
use chrono::Utc;
use serde_json::Value;
use std::path::PathBuf;
use std::process::{Command, Output, Stdio};
use std::time::{Duration, Instant};
use uuid::Uuid;

#[derive(Clone, Copy)]
struct ProviderSpec {
    id: &'static str,
    label: &'static str,
    command: &'static str,
}

const PROVIDERS: [ProviderSpec; 3] = [
    ProviderSpec {
        id: "agy",
        label: "Google Antigravity (AGY)",
        command: "agy",
    },
    ProviderSpec {
        id: "claude-code",
        label: "Claude Code",
        command: "claude",
    },
    ProviderSpec {
        id: "codex",
        label: "Codex",
        command: "codex",
    },
];

pub fn detect_providers() -> Vec<ProviderStatus> {
    PROVIDERS.iter().map(detect_provider).collect()
}

fn detect_provider(spec: &ProviderSpec) -> ProviderStatus {
    let executable = locate(spec.command);
    if executable.is_none() {
        return ProviderStatus {
            id: spec.id.into(),
            label: spec.label.into(),
            installed: false,
            authenticated: None,
            version: None,
            executable: None,
            detail: Some(format!("{} コマンドが見つかりません。", spec.command)),
        };
    }
    let path = executable.expect("checked above");
    let version = command_text(&path, &["--version"]);
    let authenticated = match spec.id {
        "codex" => command_auth_status(&path, &["login", "status"]),
        "claude-code" => command_auth_status(&path, &["auth", "status"]),
        // AGY authenticates through the OS keyring on first launch and does not
        // currently expose a stable machine-readable auth-status command.
        "agy" => None,
        _ => None,
    };
    ProviderStatus {
        id: spec.id.into(),
        label: spec.label.into(),
        installed: true,
        authenticated,
        version,
        executable: Some(path.to_string_lossy().into_owned()),
        detail: match authenticated {
            Some(false) => Some("ログインが必要です。認証情報はAI提供元が管理します。".into()),
            None => Some("認証状態は最初の実行時に確認します。".into()),
            _ => None,
        },
    }
}

pub fn connect_provider(provider: &str) -> Result<()> {
    let spec = spec(provider)?;
    let executable = match locate(spec.command) {
        Some(executable) => executable,
        None => {
            let setup_url = match provider {
                "codex" => {
                    "https://help.openai.com/en/articles/11096431-openai-codex-cli-getting-started"
                }
                "claude-code" => "https://docs.anthropic.com/en/docs/claude-code/getting-started",
                "agy" => "https://antigravity.google/docs/cli-getting-started",
                _ => return Err(anyhow!("未対応のAIプロバイダーです。")),
            };
            open::that(setup_url)?;
            return Ok(());
        }
    };
    let args: &[&str] = match provider {
        "codex" => &["login"],
        "claude-code" => &["auth", "login"],
        "agy" => &[],
        _ => return Err(anyhow!("未対応のAIプロバイダーです。")),
    };
    #[cfg(windows)]
    {
        let mut command = Command::new("cmd");
        command.args(["/C", "start", "", executable.to_string_lossy().as_ref()]);
        command.args(args);
        command.spawn()?;
    }
    #[cfg(not(windows))]
    {
        Command::new(executable).args(args).spawn()?;
    }
    Ok(())
}

pub async fn generate_plan(
    provider: &str,
    session: &CreatorSession,
    instruction: &str,
) -> Result<EditPlan> {
    let spec = spec(provider)?;
    let executable = locate(spec.command)
        .ok_or_else(|| anyhow!("{} が見つかりません。先に接続してください。", spec.label))?;
    let prompt = build_prompt(session, instruction)?;
    let output = match provider {
        "codex" => {
            hidden_async_command(&executable)
                .args([
                    "exec",
                    "--ephemeral",
                    "--sandbox",
                    "read-only",
                    "--skip-git-repo-check",
                    &prompt,
                ])
                .output()
                .await?
        }
        "claude-code" => {
            hidden_async_command(&executable)
                .args([
                    "-p",
                    &prompt,
                    "--permission-mode",
                    "plan",
                    "--output-format",
                    "text",
                ])
                .output()
                .await?
        }
        "agy" => {
            hidden_async_command(&executable)
                .args(["-p", &prompt, "--sandbox"])
                .output()
                .await?
        }
        _ => return Err(anyhow!("未対応のAIプロバイダーです。")),
    };
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let lower = stderr.to_ascii_lowercase();
        if lower.contains("not logged in") || lower.contains("not authenticated") {
            return Err(anyhow!(
                "{}へのログインが必要です。AI接続からログイン後、もう一度送信してください。",
                spec.label
            ));
        }
        if lower.contains("failed to connect")
            || lower.contains("error sending request")
            || lower.contains("os error 10013")
        {
            return Err(anyhow!(
                "{}がネットワークへ接続できませんでした。通信またはファイアウォールを確認して、CREEMを再起動後にもう一度送信してください。{}",
                spec.label,
                compact_error(&stderr)
            ));
        }
        return Err(anyhow!(
            "{} から編集案を受け取れませんでした。{}",
            spec.label,
            compact_error(&stderr)
        ));
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    normalize_plan(provider, parse_json(&stdout)?)
}

fn build_prompt(session: &CreatorSession, instruction: &str) -> Result<String> {
    let context = serde_json::json!({
        "idea": session.idea,
        "platform": session.platform,
        "targetDurationSeconds": session.target_duration,
        "currentApp": session.current_app,
        "assets": session.assets,
        "userInstruction": instruction,
    });
    Ok(format!(
        r#"You are CREEM's planning engine. Turn the creator's idea into an immediately executable, editable 70% base. Do not modify files or run tools. Return only one JSON object, with no markdown.

Allowed change types: trim, reorder, caption, music, text, color, import, create_sequence.
targetApp must be canva or premiere. risk must be safe, review, or destructive.
Use Canva for thumbnail/design text and Premiere for video sequences. If video assets exist, include import and create_sequence operations using their exact paths. Preserve creator-specific moments in protectedMoments.

Required JSON shape:
{{"title":"...","goal":"...","summary":"Japanese summary","changes":[{{"type":"import","label":"...","description":"...","targetApp":"premiere","target":"exact asset path or element","startSeconds":0,"endSeconds":10,"value":"optional","risk":"safe"}}],"protectedMoments":["..."]}}

Creator session:
{}"#,
        serde_json::to_string_pretty(&context)?
    ))
}

fn normalize_plan(provider: &str, value: Value) -> Result<EditPlan> {
    let object = value
        .as_object()
        .ok_or_else(|| anyhow!("AIの編集案がJSONオブジェクトではありません。"))?;
    let title = string_field(object, "title")?;
    let goal = string_field(object, "goal")?;
    let summary = string_field(object, "summary")?;
    let changes_value = object
        .get("changes")
        .and_then(Value::as_array)
        .ok_or_else(|| anyhow!("AIの編集案に changes がありません。"))?;
    if changes_value.is_empty() {
        return Err(anyhow!("AIの編集案に実行できる変更がありません。"));
    }
    let allowed_types = [
        "trim",
        "reorder",
        "caption",
        "music",
        "text",
        "color",
        "import",
        "create_sequence",
    ];
    let mut changes = Vec::new();
    for value in changes_value {
        let mut change: crate::model::EditChange =
            serde_json::from_value(value.clone()).context("AIの変更項目を読み取れませんでした")?;
        if !allowed_types.contains(&change.change_type.as_str()) {
            return Err(anyhow!("未対応の変更タイプです: {}", change.change_type));
        }
        if !["canva", "premiere"].contains(&change.target_app.as_str()) {
            return Err(anyhow!("未対応の編集アプリです: {}", change.target_app));
        }
        if !["safe", "review", "destructive"].contains(&change.risk.as_str()) {
            change.risk = "review".into();
        }
        change.id = Uuid::new_v4().to_string();
        changes.push(change);
    }
    let protected_moments = object
        .get("protectedMoments")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(Value::as_str)
                .map(String::from)
                .collect()
        })
        .unwrap_or_default();
    Ok(EditPlan {
        id: Uuid::new_v4().to_string(),
        title,
        goal,
        summary,
        provider: provider.into(),
        changes,
        protected_moments,
        status: "draft".into(),
        created_at: Utc::now().to_rfc3339(),
        applied_at: None,
    })
}

fn parse_json(output: &str) -> Result<Value> {
    let trimmed = output.trim();
    if let Ok(value) = serde_json::from_str(trimmed) {
        return Ok(value);
    }
    let start = trimmed
        .find('{')
        .ok_or_else(|| anyhow!("AI応答にJSONがありません。"))?;
    let end = trimmed
        .rfind('}')
        .ok_or_else(|| anyhow!("AI応答のJSONが途中で切れています。"))?;
    serde_json::from_str(&trimmed[start..=end]).context("AI応答のJSONを解析できませんでした")
}

fn string_field(object: &serde_json::Map<String, Value>, key: &str) -> Result<String> {
    object
        .get(key)
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .map(String::from)
        .ok_or_else(|| anyhow!("AIの編集案に {key} がありません。"))
}

fn spec(id: &str) -> Result<&'static ProviderSpec> {
    PROVIDERS
        .iter()
        .find(|item| item.id == id)
        .ok_or_else(|| anyhow!("未対応のAIプロバイダーです: {id}"))
}

fn locate(command: &str) -> Option<PathBuf> {
    let home = std::env::var_os("USERPROFILE").map(PathBuf::from);
    let local = std::env::var_os("LOCALAPPDATA").map(PathBuf::from);
    let roaming = std::env::var_os("APPDATA").map(PathBuf::from);
    let mut candidates = Vec::new();
    if let Some(home) = home {
        candidates.push(
            home.join(".local")
                .join("bin")
                .join(format!("{command}.exe")),
        );
    }
    if let Some(local) = local {
        candidates.push(local.join("agy").join("bin").join("agy.exe"));
        candidates.push(
            local
                .join("Programs")
                .join("Antigravity")
                .join("bin")
                .join("agy.exe"),
        );
    }
    if command == "codex" {
        if let Some(roaming) = roaming {
            let package = roaming
                .join("npm")
                .join("node_modules")
                .join("@openai")
                .join("codex")
                .join("node_modules")
                .join("@openai")
                .join("codex-win32-x64")
                .join("vendor")
                .join("x86_64-pc-windows-msvc")
                .join("bin")
                .join("codex.exe");
            candidates.push(package);
        }
    }
    if let Some(candidate) = candidates.into_iter().find(|path| path.is_file()) {
        return Some(candidate);
    }

    if cfg!(windows) {
        // `where.exe` can block for a long time on managed PATH entries. These
        // providers ship native executables, so a bounded local PATH scan is enough.
        return std::env::var_os("PATH")
            .into_iter()
            .flat_map(|value| std::env::split_paths(&value).collect::<Vec<_>>())
            .map(|directory| directory.join(format!("{command}.exe")))
            .find(|path| path.is_file());
    }

    let output = Command::new("which").arg(command).output().ok()?;
    output
        .status
        .success()
        .then(|| first_existing_file(&output.stdout))
        .flatten()
}

fn first_existing_file(output: &[u8]) -> Option<PathBuf> {
    String::from_utf8_lossy(output)
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(PathBuf::from)
        .find(|path| path.is_file())
}

fn command_text(executable: &PathBuf, args: &[&str]) -> Option<String> {
    let output = command_output(executable, args, Duration::from_secs(3))?;
    let text = if output.stdout.is_empty() {
        &output.stderr
    } else {
        &output.stdout
    };
    let line = String::from_utf8_lossy(text)
        .lines()
        .next()?
        .trim()
        .to_owned();
    (!line.is_empty()).then_some(line)
}

fn command_auth_status(executable: &PathBuf, args: &[&str]) -> Option<bool> {
    let output = command_output(executable, args, Duration::from_secs(3))?;
    if auth_output_says_logged_out(&output.stdout, &output.stderr) {
        return Some(false);
    }
    Some(output.status.success())
}

fn auth_output_says_logged_out(stdout: &[u8], stderr: &[u8]) -> bool {
    let stdout = String::from_utf8_lossy(stdout);
    let stderr = String::from_utf8_lossy(stderr);
    let text = format!("{stdout}\n{stderr}").to_ascii_lowercase();
    let compact = text.split_whitespace().collect::<String>();
    text.contains("not logged in")
        || text.contains("not authenticated")
        || text.contains("ログインしていません")
        || compact.contains("\"loggedin\":false")
        || compact.contains("\"logged_in\":false")
}

fn command_output(executable: &PathBuf, args: &[&str], timeout: Duration) -> Option<Output> {
    let mut command = Command::new(executable);
    configure_hidden_command(&mut command);
    let mut child = command
        .args(args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .ok()?;
    let started = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(_)) => return child.wait_with_output().ok(),
            Ok(None) if started.elapsed() < timeout => {
                std::thread::sleep(Duration::from_millis(25));
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return None;
            }
        }
    }
}

fn compact_error(stderr: &str) -> String {
    let lines = stderr
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>();
    let start = lines.len().saturating_sub(3);
    lines[start..].join(" ")
}

fn hidden_async_command(executable: &PathBuf) -> tokio::process::Command {
    #[cfg(windows)]
    {
        let mut command = tokio::process::Command::new(executable);
        command.creation_flags(0x0800_0000);
        return command;
    }
    #[cfg(not(windows))]
    {
        tokio::process::Command::new(executable)
    }
}

#[cfg(windows)]
fn configure_hidden_command(command: &mut Command) {
    use std::os::windows::process::CommandExt;
    command.creation_flags(0x0800_0000);
}

#[cfg(not(windows))]
fn configure_hidden_command(_command: &mut Command) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_json_from_a_fenced_response() {
        let value = parse_json("```json\n{\"title\":\"test\"}\n```").unwrap();
        assert_eq!(value["title"], "test");
    }

    #[test]
    fn ignores_directories_reported_as_provider_commands() {
        let temp = tempfile::tempdir().unwrap();
        let directory = temp.path().join("codex");
        let executable = temp.path().join("codex.exe");
        std::fs::create_dir(&directory).unwrap();
        std::fs::write(&executable, b"test").unwrap();
        let output = format!("{}\n{}\n", directory.display(), executable.display());
        assert_eq!(first_existing_file(output.as_bytes()), Some(executable));
    }

    #[test]
    fn recognizes_logged_out_provider_output_even_if_exit_status_is_unreliable() {
        assert!(auth_output_says_logged_out(b"", b"Not logged in"));
        assert!(auth_output_says_logged_out(
            br#"{"loggedIn": false, "authMethod": "none"}"#,
            b""
        ));
        assert!(!auth_output_says_logged_out(
            b"Logged in using ChatGPT",
            b""
        ));
    }
}
