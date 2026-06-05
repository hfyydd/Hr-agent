use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::net::SocketAddr;
use axum::{
    routing::post,
    Json, Router, Extension,
    http::StatusCode,
    response::IntoResponse,
};
use serde_json::json;
use tower_http::cors::{Any, CorsLayer};
use r2d2::Pool;
use r2d2_sqlite::SqliteConnectionManager;
use rust_embed::RustEmbed;
use hr_agent_lib::{
    AppConfig, FewShot,
    db_get_person_detail, db_get_family_members,
    db_execute_readonly_query, db_get_dashboard_stats,
    build_db_pool,
    load_prompt_and_few_shots_impl, save_prompt_and_few_shots_impl,
};

#[derive(RustEmbed)]
#[folder = "../dist/"]
struct Assets;

async fn static_fallback(uri: axum::http::Uri) -> impl IntoResponse {
    let path = uri.path().trim_start_matches('/');
    let path = if path.is_empty() { "index.html" } else { path };

    match Assets::get(path) {
        Some(content) => {
            let mime = mime_guess::from_path(path).first_or_octet_stream();
            (
                [(axum::http::header::CONTENT_TYPE, mime.as_ref())],
                content.data,
            ).into_response()
        }
        None => {
            match Assets::get("index.html") {
                Some(content) => (
                    [(axum::http::header::CONTENT_TYPE, "text/html")],
                    content.data,
                ).into_response(),
                None => (StatusCode::NOT_FOUND, "Not Found").into_response(),
            }
        }
    }
}

struct ServerState {
    config: AppConfig,
    db_pool: Option<Pool<SqliteConnectionManager>>,
    reload_tx: tokio::sync::mpsc::Sender<()>,
}

type SharedState = Arc<Mutex<ServerState>>;

fn resolve_web_db_path(db_path_str: &str) -> PathBuf {
    let path = Path::new(db_path_str);
    if path.is_absolute() {
        path.to_path_buf()
    } else {
        let current_path = PathBuf::from(db_path_str);
        if current_path.exists() {
            current_path
        } else {
            let parent_path = PathBuf::from("..").join(db_path_str);
            if parent_path.exists() {
                parent_path
            } else {
                current_path
            }
        }
    }
}

async fn get_config_handler(Extension(_state): Extension<SharedState>) -> impl IntoResponse {
    let state_lock = _state.lock().unwrap();
    Json(state_lock.config.clone())
}

async fn get_prompt_and_few_shots_handler(Extension(state): Extension<SharedState>) -> impl IntoResponse {
    let state_lock = state.lock().unwrap();
    let app_dir = PathBuf::from(".");
    let (mut prompt, few_shots) = load_prompt_and_few_shots_impl(&app_dir);

    let db_schema_block = if let Some(pool) = &state_lock.db_pool {
        if let Ok(conn) = pool.get() {
            hr_agent_lib::scan_db_schema(&conn).unwrap_or_else(|e| format!("【数据库 Schema 结构】\n扫描表结构出错：{}", e))
        } else {
            "【数据库 Schema 结构】\n无法从连接池获取连接。".to_string()
        }
    } else {
        "【数据库 Schema 结构】\n数据库连接池未初始化，请在设置中配置有效的 SQLite 路径。".to_string()
    };

    if prompt.contains("{{dbSchema}}") {
        prompt = prompt.replace("{{dbSchema}}", &db_schema_block);
    } else {
        prompt = format!("{}\n\n{}", db_schema_block, prompt);
    }

    Json((prompt, few_shots)).into_response()
}

#[derive(serde::Deserialize)]
struct UpdatePromptReq {
    prompt: String,
    #[serde(rename = "fewShots")]
    few_shots: Vec<FewShot>,
}

async fn update_prompt_and_few_shots_handler(
    Json(payload): Json<UpdatePromptReq>,
) -> impl IntoResponse {
    let app_dir = PathBuf::from(".");
    match save_prompt_and_few_shots_impl(&app_dir, payload.prompt, payload.few_shots) {
        Ok(_) => Json(json!({ "status": "ok" })).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e }))).into_response(),
    }
}

async fn get_default_system_prompt_handler() -> impl IntoResponse {
    Json(hr_agent_lib::get_default_system_prompt()).into_response()
}

#[derive(serde::Deserialize)]
struct UpdateConfigReq {
    #[serde(rename = "newConfig")]
    new_config: AppConfig,
}

async fn update_config_handler(
    Extension(state): Extension<SharedState>,
    Json(payload): Json<UpdateConfigReq>,
) -> impl IntoResponse {
    let mut state_lock = state.lock().unwrap();
    let new_config = payload.new_config;

    let config_path = PathBuf::from("config.json");
    if let Ok(serialized) = serde_json::to_string_pretty(&new_config) {
        let _ = fs::write(&config_path, serialized);
    }

    let db_resolved = resolve_web_db_path(&new_config.database_path);
    println!("Web Server updating configuration. Connecting to DB: {:?}", db_resolved);
    let new_pool = match build_db_pool(&db_resolved) {
        Ok(pool) => Some(pool),
        Err(e) => {
            return (StatusCode::BAD_REQUEST, Json(json!({ "error": format!("连接数据库失败: {}", e) }))).into_response();
        }
    };

    state_lock.config = new_config;
    state_lock.db_pool = new_pool;

    Json(json!({ "status": "ok" })).into_response()
}

#[derive(serde::Deserialize)]
struct QueryReq {
    sql: String,
}

async fn execute_readonly_query_handler(
    Extension(state): Extension<SharedState>,
    Json(payload): Json<QueryReq>,
) -> impl IntoResponse {
    let state_lock = state.lock().unwrap();
    let pool = match &state_lock.db_pool {
        Some(p) => p,
        None => return (StatusCode::SERVICE_UNAVAILABLE, Json(json!({ "error": "数据库连接池未就绪" }))).into_response(),
    };

    match db_execute_readonly_query(&payload.sql, pool) {
        Ok(results) => Json(results).into_response(),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({ "error": e }))).into_response(),
    }
}

#[derive(serde::Deserialize)]
struct DetailReq {
    id: String,
}

async fn get_person_detail_handler(
    Extension(state): Extension<SharedState>,
    Json(payload): Json<DetailReq>,
) -> impl IntoResponse {
    let state_lock = state.lock().unwrap();
    let pool = match &state_lock.db_pool {
        Some(p) => p,
        None => return (StatusCode::SERVICE_UNAVAILABLE, Json(json!({ "error": "数据库连接池未就绪" }))).into_response(),
    };

    match db_get_person_detail(&payload.id, pool) {
        Ok(detail) => Json(detail).into_response(),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({ "error": e }))).into_response(),
    }
}

async fn get_family_members_handler(
    Extension(state): Extension<SharedState>,
    Json(payload): Json<DetailReq>,
) -> impl IntoResponse {
    let state_lock = state.lock().unwrap();
    let pool = match &state_lock.db_pool {
        Some(p) => p,
        None => return (StatusCode::SERVICE_UNAVAILABLE, Json(json!({ "error": "数据库连接池未就绪" }))).into_response(),
    };

    match db_get_family_members(&payload.id, pool) {
        Ok(members) => Json(members).into_response(),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({ "error": e }))).into_response(),
    }
}

async fn get_dashboard_stats_handler(
    Extension(state): Extension<SharedState>,
) -> impl IntoResponse {
    let state_lock = state.lock().unwrap();
    let pool = match &state_lock.db_pool {
        Some(p) => p,
        None => return (StatusCode::SERVICE_UNAVAILABLE, Json(json!({ "error": "数据库连接池未就绪" }))).into_response(),
    };

    match db_get_dashboard_stats(pool) {
        Ok(stats) => Json(stats).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e }))).into_response(),
    }
}

#[derive(serde::Deserialize)]
struct TestDbReq {
    #[serde(rename = "dbPath")]
    db_path: String,
}

async fn test_db_connection_handler(
    Json(payload): Json<TestDbReq>,
) -> impl IntoResponse {
    let resolved = resolve_web_db_path(&payload.db_path);
    match hr_agent_lib::db_test_connection(&resolved) {
        Ok(msg) => Json(json!({ "success": true, "message": msg })).into_response(),
        Err(e) => Json(json!({ "success": false, "message": e })).into_response(),
    }
}

async fn restart_service_handler(
    Extension(state): Extension<SharedState>,
) -> impl IntoResponse {
    let state_lock = state.lock().unwrap();
    let tx = state_lock.reload_tx.clone();
    tokio::spawn(async move {
        tokio::time::sleep(tokio::time::Duration::from_millis(200)).await;
        let _ = tx.send(()).await;
    });
    Json(json!({ "status": "restarting" }))
}

#[derive(serde::Deserialize)]
struct ImportCsvReq {
    data: Vec<serde_json::Map<String, serde_json::Value>>,
}

async fn import_csv_data_handler(
    Extension(state): Extension<SharedState>,
    Json(payload): Json<ImportCsvReq>,
) -> impl IntoResponse {
    let db_path = resolve_web_db_path("hr_upload.db");
    
    if let Err(e) = hr_agent_lib::db_import_csv_data(payload.data, &db_path) {
        return (StatusCode::BAD_REQUEST, Json(json!({ "error": e }))).into_response();
    }

    let mut state_lock = state.lock().unwrap();
    state_lock.config.database_path = "hr_upload.db".to_string();

    let config_path = PathBuf::from("config.json");
    if let Ok(serialized) = serde_json::to_string_pretty(&state_lock.config) {
        let _ = fs::write(&config_path, serialized);
    }

    let new_pool = match build_db_pool(&db_path) {
        Ok(pool) => Some(pool),
        Err(e) => {
            return (StatusCode::BAD_REQUEST, Json(json!({ "error": format!("重新加载数据库失败: {}", e) }))).into_response();
        }
    };
    state_lock.db_pool = new_pool;

    Json(json!({ "status": "ok" })).into_response()
}

async fn ai_analyze_schema_handler(
    Extension(state): Extension<SharedState>,
) -> impl IntoResponse {
    let (config, db_resolved) = {
        let state_lock = state.lock().unwrap();
        let config = state_lock.config.clone();
        let db_resolved = resolve_web_db_path(&config.database_path);
        (config, db_resolved)
    };
    
    let app_dir = PathBuf::from(".");
    match hr_agent_lib::db_ai_analyze_schema(&config, &db_resolved, &app_dir).await {
        Ok(res) => Json(res).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e }))).into_response(),
    }
}

async fn get_fields_dictionary_handler() -> impl IntoResponse {
    let fields_path = PathBuf::from("schema/fields.json");
    if fields_path.exists() {
        if let Ok(content) = fs::read_to_string(&fields_path) {
            if let Ok(json_val) = serde_json::from_str::<serde_json::Value>(&content) {
                return Json(json_val).into_response();
            }
        }
    }
    Json(json!({})).into_response()
}

fn load_env_file() {
    let paths = vec![
        PathBuf::from(".env"),
        PathBuf::from("../.env"),
        PathBuf::from("../../.env"),
    ];
    for path in paths {
        if path.exists() {
            if let Ok(content) = fs::read_to_string(&path) {
                for line in content.lines() {
                    let trimmed = line.trim();
                    if trimmed.is_empty() || trimmed.starts_with('#') {
                        continue;
                    }
                    if let Some((key, value)) = trimmed.split_once('=') {
                        std::env::set_var(key.trim(), value.trim());
                    }
                }
                break;
            }
        }
    }
}

#[tokio::main]
async fn main() {
    load_env_file();

    loop {
        let (reload_tx, mut reload_rx) = tokio::sync::mpsc::channel::<()>(1);

        let mut config = AppConfig::default();
        let config_path = PathBuf::from("config.json");
        if config_path.exists() {
            if let Ok(content) = fs::read_to_string(&config_path) {
                if let Ok(loaded) = serde_json::from_str::<AppConfig>(&content) {
                    config = loaded;
                }
            }
        }

        if config.api_key.trim().is_empty() {
            if let Ok(env_key) = std::env::var("OPENAI_API_KEY") {
                config.api_key = env_key;
            }
        }
        if let Ok(env_base) = std::env::var("OPENAI_API_BASE") {
            if !env_base.trim().is_empty() {
                config.api_base = env_base;
            }
        }
        if let Ok(env_model) = std::env::var("OPENAI_MODEL") {
            if !env_model.trim().is_empty() {
                config.model_name = env_model;
            }
        }
        if let Ok(env_db) = std::env::var("DATABASE_PATH") {
            if !env_db.trim().is_empty() {
                config.database_path = env_db;
            }
        }

        let port = config.server_port;

        let db_resolved = resolve_web_db_path(&config.database_path);
        println!("Web Server starting. Connecting SQLite at: {:?}", db_resolved);
        let db_pool = match build_db_pool(&db_resolved) {
            Ok(pool) => Some(pool),
            Err(e) => {
                eprintln!("初始连接 SQLite 数据库失败: {}", e);
                None
            }
        };

        let state = Arc::new(Mutex::new(ServerState {
            config,
            db_pool,
            reload_tx: reload_tx.clone(),
        }));

        let api_routes = Router::new()
            .route("/get_config", post(get_config_handler))
            .route("/update_config", post(update_config_handler))
            .route("/execute_readonly_query", post(execute_readonly_query_handler))
            .route("/get_person_detail", post(get_person_detail_handler))
            .route("/get_family_members", post(get_family_members_handler))
            .route("/get_dashboard_stats", post(get_dashboard_stats_handler))
            .route("/test_db_connection", post(test_db_connection_handler))
            .route("/restart_service", post(restart_service_handler))
            .route("/get_prompt_and_few_shots", post(get_prompt_and_few_shots_handler))
            .route("/update_prompt_and_few_shots", post(update_prompt_and_few_shots_handler))
            .route("/get_default_system_prompt_cmd", post(get_default_system_prompt_handler))
            .route("/import_csv_data", post(import_csv_data_handler))
            .route("/ai_analyze_schema", post(ai_analyze_schema_handler))
            .route("/get_fields_dictionary", post(get_fields_dictionary_handler));

        let cors = CorsLayer::new()
            .allow_origin(Any)
            .allow_headers(Any)
            .allow_methods(Any);

        let app = Router::new()
            .nest("/api", api_routes)
            .fallback(static_fallback)
            .layer(cors)
            .layer(Extension(state));

        let addr = SocketAddr::from(([127, 0, 0, 1], port));
        println!("--------------------------------------------------");
        println!("🎉 通用人事问数系统 Web 版运行中！");
        println!("👉 请使用浏览器访问: http://localhost:{}", port);
        println!("--------------------------------------------------");

        let open_url = format!("http://localhost:{}", port);
        tokio::spawn(async move {
            tokio::time::sleep(tokio::time::Duration::from_millis(500)).await;
            #[cfg(target_os = "macos")]
            let _ = std::process::Command::new("open").arg(&open_url).spawn();
            #[cfg(target_os = "windows")]
            let _ = std::process::Command::new("cmd").args(&["/C", "start", &open_url]).spawn();
            #[cfg(not(any(target_os = "macos", target_os = "windows")))]
            let _ = std::process::Command::new("xdg-open").arg(&open_url).spawn();
        });

        let listener = match tokio::net::TcpListener::bind(addr).await {
            Ok(l) => l,
            Err(e) => {
                eprintln!("无法绑定端口 {}: {}", port, e);
                break;
            }
        };

        let server_fut = axum::serve(listener, app);

        let graceful = server_fut.with_graceful_shutdown(async move {
            let _ = reload_rx.recv().await;
            println!("收到服务重启信号...");
        });

        if let Err(err) = graceful.await {
            eprintln!("服务运行出错: {}", err);
            break;
        }

        println!("正在重启 Web 服务...");
        tokio::time::sleep(tokio::time::Duration::from_millis(500)).await;
    }
}
