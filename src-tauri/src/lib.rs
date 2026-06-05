use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use r2d2::Pool;
use r2d2_sqlite::SqliteConnectionManager;
use rusqlite::OpenFlags;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::Manager;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct AppConfig {
    pub api_provider: String,
    pub api_key: String,
    pub api_base: String,
    pub model_name: String,
    pub database_path: String,
    pub server_port: u16,
    pub preset_q1: String,
    pub preset_q2: String,
    pub preset_q3: String,
    pub preset_q4: String,
    pub llm_client: String,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            api_provider: "openai".to_string(),
            api_key: "".to_string(),
            api_base: "https://open.bigmodel.cn/api/coding/paas/v4".to_string(),
            model_name: "glm-5.1".to_string(),
            database_path: "hr_mock.db".to_string(),
            server_port: 8080,
            preset_q1: "查找研发部的所有员工".to_string(),
            preset_q2: "统计每个部门在职的人数和平均薪资".to_string(),
            preset_q3: "找一下李建国的个人履历与家庭成员".to_string(),
            preset_q4: "有哪些员工的薪资在20000元以上".to_string(),
            llm_client: "fetch".to_string(),
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct FewShot {
    pub id: String,
    pub question: String,
    pub sql: String,
}

pub fn get_default_system_prompt() -> &'static str {
    r#"你是一个专用于“人事问数系统”的 SQLite SQL 生成器。你的任务是将用户的人事查询请求翻译成正确的、可执行之 SQLite SQL 语句。

【核心原则】
1. **完全基于用户条件与数据库结构**：根据动态提供的数据库表结构（Schema）生成查询 SQL。用户说什么条件，就生成什么条件。AI 绝对不要自行添加、假设或推断任何额外条件（例如：用户只查“女员工”，绝不能默认过滤特定部门或级别，除非用户提到了）。
2. **只返回 SQL 语句与解释**：请直接输出一条 SQL，并附带简要说明。你必须按照下面定义的 JSON 格式返回，不要包含 markdown 格式的 code blocks（除了 SQL 本身字段描述）：
{
  "sql": "SELECT ...",
  "explanation": "为您查询到以下人员信息："
}
3. **安全防范**：生成的 SQL 必须只读（仅 SELECT）。绝对不能包含 UPDATE, DELETE, INSERT, DROP, ALTER 等操作。
4. **结果完整性保证**：人事工作要求数据准确完整。除非用户在问题中明确指定了数量限制（例如“前5名”、“只要3个”），否则绝对不能在 SQL 末尾添加 LIMIT 限制，确保所有符合条件的人选都能完整列出。
5. **查询结果投影字段规范**：
   - 当用户查询的是**人员名单/信息列表**时，最外层 SELECT 应当尽可能选择员工 ID/主键（如 `emp_id` 或 `A0000`）、姓名（如 `emp_name` 或 `A0101`）、性别、部门、职位等可读性字段，确保前端有足够的数据渲染列表卡片。
   - 当用户查询的是**统计值**（如“人数有多少”、“平均薪资是多少”）时，必须使用 SQLite 聚合函数并只返回单个统计数值结果，格式形如：`SELECT COUNT(*) FROM employees ...` 或 `SELECT AVG(salary) FROM employees ...`。

【数据库 Schema 结构】
以下是当前连接的数据库的实际表结构，请**务必严格**基于以下存在的表名和列名生成 SQL 查询：
{{dbSchema}}

【日期与年龄计算规则】
* 假定当前年份是：**{{currentYear}}年**。
* 如果数据库里的出生日期是 'YYYY-MM-DD' 格式：
  - 计算年龄可以使用：`(CAST(strftime('%Y', 'now') AS INTEGER) - CAST(substr(birth_date, 1, 4) AS INTEGER))`。
  - 用户说 "80后" 应转换为：`birth_date >= '1980-01-01' AND birth_date <= '1989-12-31'`。
* 如果入职时间是 'YYYY-MM-DD' 格式，工作年限 5 年以上转换为：`hire_date <= '{{workYearLimit}}-06-01'`。

【字段映射对照参考】
以下是系统参考字段词典：
{{fieldsText}}

【多轮追加查询 (增量查询) 机制】
如果这是一次**追加查询**（即用户基于上一次的查询结果继续筛选），请使用嵌套子查询：
'SELECT a.* FROM employees a WHERE a.emp_id IN ( [上一次的SQL，但必须将 SELECT 部分改为仅选择主键列] ) AND [新增条件]'

以下是当前会话的历史 SQL 情况：
{{historyText}}

【Few-Shot 示例库】
以下是系统为您提供的类似提问与对应生成的 SQL 参考样例，当用户问题与样例类似时，你必须严格参考样例 SQL 的关联表逻辑与过滤写法：
{{fewShotsText}}

请仔细阅读上述规则，仅输出一条符合 SQLite 语法的 SQL 语句以及简要解释，按照定义的 JSON 格式回复。"#
}

pub fn get_default_few_shots() -> Vec<FewShot> {
    vec![
        FewShot {
            id: "1".to_string(),
            question: "研发部有哪些员工？".to_string(),
            sql: "SELECT e.emp_id, e.emp_code, e.emp_name, e.gender, d.dept_name, e.position FROM employees e JOIN departments d ON e.dept_id = d.dept_id WHERE d.dept_name = '研发部'".to_string(),
        },
        FewShot {
            id: "2".to_string(),
            question: "财务部月薪在15000元以上的女员工有哪些？".to_string(),
            sql: "SELECT e.emp_id, e.emp_code, e.emp_name, e.gender, e.salary FROM employees e JOIN departments d ON e.dept_id = d.dept_id WHERE d.dept_name = '财务部' AND e.salary > 15000 AND e.gender = '女'".to_string(),
        },
        FewShot {
            id: "3".to_string(),
            question: "研发部的平均薪资是多少？".to_string(),
            sql: "SELECT AVG(e.salary) FROM employees e JOIN departments d ON e.dept_id = d.dept_id WHERE d.dept_name = '研发部'".to_string(),
        }
    ]
}

fn resolve_config_file_path(filename: &str, app_dir: &Path) -> PathBuf {
    let local_path = PathBuf::from(filename);
    if local_path.exists() {
        local_path
    } else {
        let parent_local = PathBuf::from("..").join(filename);
        if parent_local.exists() {
            parent_local
        } else {
            app_dir.join(filename)
        }
    }
}

pub fn load_prompt_and_few_shots_impl(app_dir: &Path) -> (String, Vec<FewShot>) {
    let prompt_path = resolve_config_file_path("system_prompt.txt", app_dir);
    let few_shots_path = resolve_config_file_path("few_shots.json", app_dir);

    let prompt = if prompt_path.exists() {
        fs::read_to_string(&prompt_path).unwrap_or_else(|_| get_default_system_prompt().to_string())
    } else {
        let default_prompt = get_default_system_prompt().to_string();
        let target_write = if PathBuf::from("Cargo.toml").exists() {
            PathBuf::from("system_prompt.txt")
        } else {
            prompt_path
        };
        let _ = fs::write(&target_write, &default_prompt);
        default_prompt
    };

    let few_shots = if few_shots_path.exists() {
        fs::read_to_string(&few_shots_path)
            .ok()
            .and_then(|content| serde_json::from_str::<Vec<FewShot>>(&content).ok())
            .unwrap_or_else(get_default_few_shots)
    } else {
        let default_few_shots = get_default_few_shots();
        let target_write = if PathBuf::from("Cargo.toml").exists() {
            PathBuf::from("few_shots.json")
        } else {
            few_shots_path
        };
        if let Ok(serialized) = serde_json::to_string_pretty(&default_few_shots) {
            let _ = fs::write(&target_write, serialized);
        }
        default_few_shots
    };

    (prompt, few_shots)
}

pub fn save_prompt_and_few_shots_impl(
    app_dir: &Path,
    prompt: String,
    few_shots: Vec<FewShot>,
) -> Result<(), String> {
    let prompt_path = resolve_config_file_path("system_prompt.txt", app_dir);
    let few_shots_path = resolve_config_file_path("few_shots.json", app_dir);

    fs::write(&prompt_path, prompt).map_err(|e| format!("无法保存系统提示词: {}", e))?;
    let serialized = serde_json::to_string_pretty(&few_shots)
        .map_err(|e| format!("序列化 Few-Shots 失败: {}", e))?;
    fs::write(&few_shots_path, serialized).map_err(|e| format!("无法保存 Few-Shots 库: {}", e))?;

    Ok(())
}

pub struct AppState {
    pub config: Mutex<AppConfig>,
    pub db_pool: Mutex<Option<Pool<SqliteConnectionManager>>>,
}

#[derive(Serialize)]
pub struct PersonDetail {
    pub info: Value,
    pub photo_base64: Option<String>,
}

#[derive(Serialize)]
pub struct FamilyMember {
    pub name: String,
    pub relation: String,
    pub birth_date: Option<String>,
    pub work_unit_position: Option<String>,
    pub political_status: Option<String>,
}

fn get_app_dir(app_handle: &tauri::AppHandle) -> PathBuf {
    let path = app_handle
        .path()
        .app_config_dir()
        .unwrap_or_else(|_| PathBuf::from("./"));
    if !path.exists() {
        let _ = fs::create_dir_all(&path);
    }
    path
}

fn resolve_db_path(db_path_str: &str, app_handle: &tauri::AppHandle) -> PathBuf {
    let path = Path::new(db_path_str);
    if path.is_absolute() {
        path.to_path_buf()
    } else {
        let user_path = get_app_dir(app_handle).join(db_path_str);
        if user_path.exists() {
            user_path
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
}

pub fn build_db_pool(db_path: &Path) -> Result<Pool<SqliteConnectionManager>, String> {
    let manager = SqliteConnectionManager::file(db_path)
        .with_flags(OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_URI);
    Pool::builder()
        .max_size(5)
        .build(manager)
        .map_err(|e| format!("无法创建数据库连接池: {}", e))
}

fn table_exists(conn: &rusqlite::Connection, name: &str) -> bool {
    let query = "SELECT 1 FROM sqlite_master WHERE type='table' AND name = ?1";
    conn.query_row(query, [name], |_| Ok(())).is_ok()
}

fn detect_personnel_table(conn: &rusqlite::Connection) -> String {
    if table_exists(conn, "employees") {
        return "employees".to_string();
    }
    if table_exists(conn, "employee") {
        return "employee".to_string();
    }
    if table_exists(conn, "staff") {
        return "staff".to_string();
    }
    if table_exists(conn, "A01") {
        return "A01".to_string();
    }
    if table_exists(conn, "personnel") {
        return "personnel".to_string();
    }

    if let Ok(mut stmt) = conn.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'") {
        if let Ok(mut rows) = stmt.query([]) {
            while let Ok(Some(row)) = rows.next() {
                if let Ok(name) = row.get::<_, String>(0) {
                    let lower = name.to_lowercase();
                    if lower.contains("employee") || lower.contains("staff") || lower.contains("person") || lower.contains("user") || lower.contains("cadre") {
                        return name;
                    }
                }
            }
        }
    }

    if let Ok(mut stmt) = conn.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' LIMIT 1") {
        if let Ok(name) = stmt.query_row([], |row| row.get::<_, String>(0)) {
            return name;
        }
    }
    "employees".to_string()
}

fn detect_columns(conn: &rusqlite::Connection, table: &str) -> Vec<String> {
    let mut cols = Vec::new();
    let pragma = format!("PRAGMA table_info({})", table);
    if let Ok(mut stmt) = conn.prepare(&pragma) {
        if let Ok(mut rows) = stmt.query([]) {
            while let Ok(Some(row)) = rows.next() {
                if let Ok(name) = row.get::<_, String>(1) {
                    cols.push(name);
                }
            }
        }
    }
    cols
}

fn detect_id_column(conn: &rusqlite::Connection, table: &str) -> String {
    let cols = detect_columns(conn, table);
    for col in &["emp_id", "id", "ID", "A0000", "uuid", "key", "pk", "employee_id", "staff_id"] {
        if cols.iter().any(|c| c.to_lowercase() == col.to_lowercase()) {
            return col.to_string();
        }
    }
    if !cols.is_empty() {
        return cols[0].clone();
    }
    "id".to_string()
}

fn detect_family_table(conn: &rusqlite::Connection) -> Option<String> {
    if table_exists(conn, "employee_family") {
        return Some("employee_family".to_string());
    }
    if table_exists(conn, "family") {
        return Some("family".to_string());
    }
    if table_exists(conn, "A36") {
        return Some("A36".to_string());
    }

    if let Ok(mut stmt) = conn.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'") {
        if let Ok(mut rows) = stmt.query([]) {
            while let Ok(Some(row)) = rows.next() {
                if let Ok(name) = row.get::<_, String>(0) {
                    let lower = name.to_lowercase();
                    if lower.contains("family") || lower.contains("relation") || lower.contains("relative") {
                        return Some(name);
                    }
                }
            }
        }
    }
    None
}

pub fn scan_db_schema(conn: &rusqlite::Connection) -> Result<String, String> {
    let mut stmt = conn.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
        .map_err(|e| e.to_string())?;
    let table_names = stmt.query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| e.to_string())?;

    let mut schema_desc = String::new();
    schema_desc.push_str("【数据库 Schema 结构说明】\n本数据库中包含以下数据表和字段，请完全根据该结构生成 SQL，不可臆造表名或列名：\n\n");

    for table_name in table_names {
        if let Ok(name) = table_name {
            schema_desc.push_str(&format!("* 数据表 `{}`:\n", name));
            let pragma_query = format!("PRAGMA table_info({})", name);
            if let Ok(mut col_stmt) = conn.prepare(&pragma_query) {
                if let Ok(mut col_rows) = col_stmt.query([]) {
                    while let Ok(Some(row)) = col_rows.next() {
                        let col_name: String = row.get(1).unwrap_or_default();
                        let col_type: String = row.get(2).unwrap_or_default();
                        let pk: i32 = row.get(5).unwrap_or(0);
                        let pk_desc = if pk > 0 { " (主键)" } else { "" };
                        
                        let desc = match col_name.as_str() {
                            "emp_id" => " - 员工ID",
                            "emp_code" => " - 员工工号/编码",
                            "emp_name" => " - 员工姓名",
                            "gender" => " - 性别（如：'男'、'女'）",
                            "birth_date" => " - 出生日期（'YYYY-MM-DD'）",
                            "email" => " - 邮箱",
                            "phone" => " - 电话号码",
                            "hire_date" => " - 入职日期（'YYYY-MM-DD'）",
                            "dept_id" => " - 关联所属部门的ID",
                            "position" => " - 职位/工种",
                            "salary" => " - 月基本工资/薪资",
                            "status" => " - 状态: 1-在职, 2-离职, 3-请假",
                            "dept_name" => " - 部门名称",
                            "parent_id" => " - 上级部门的ID",
                            "school" => " - 毕业院校",
                            "major" => " - 专业名称",
                            "degree" => " - 学位（如：'博士', '硕士', '学士'）",
                            "graduation_date" => " - 毕业时间",
                            "relation" => " - 亲属关系（如：'配偶', '子女', '父亲'）",
                            "name" => " - 姓名",
                            _ => "",
                        };

                        schema_desc.push_str(&format!("  - `{}` ({}){}{}\n", col_name, col_type, pk_desc, desc));
                    }
                }
            }
            schema_desc.push_str("\n");
        }
    }
    Ok(schema_desc)
}

pub fn db_test_connection(db_path: &Path) -> Result<String, String> {
    if !db_path.exists() {
        return Err(format!("数据库文件不存在，路径为: {:?}", db_path));
    }
    let manager = SqliteConnectionManager::file(db_path)
        .with_flags(OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_URI);
    let pool = Pool::builder()
        .max_size(1)
        .build(manager)
        .map_err(|e| format!("数据库文件连接失败: {}", e))?;
    
    let conn = pool.get().map_err(|e| format!("获取数据库连接失败: {}", e))?;
    
    let table = detect_personnel_table(&conn);
    let query = format!("SELECT COUNT(*) FROM {}", table);
    let count: i64 = conn.query_row(&query, [], |row| row.get(0))
        .map_err(|e| format!("数据库表 {} 校验失败，无法读取记录: {}", table, e))?;
    
    Ok(format!("数据库连接测试成功！在主表 `{}` 中成功读取到人员记录共 {} 条。", table, count))
}

#[tauri::command]
fn test_db_connection(db_path: String, app_handle: tauri::AppHandle) -> Result<String, String> {
    let resolved = resolve_db_path(&db_path, &app_handle);
    db_test_connection(&resolved)
}

fn verify_read_only_sql(sql: &str) -> Result<(), String> {
    let lower_sql = sql.to_lowercase();
    let forbidden_keywords = ["insert", "update", "delete", "drop", "alter", "create", "replace", "vacuum", "truncate"];
    for kw in &forbidden_keywords {
        if lower_sql.contains(kw) {
            return Err(format!("安全拒绝: 运行的 SQL 包含写操作或敏感关键字 '{}'。", kw));
        }
    }
    Ok(())
}

#[tauri::command]
fn get_config(state: tauri::State<'_, AppState>) -> AppConfig {
    state.config.lock().unwrap().clone()
}

#[tauri::command]
fn update_config(
    new_config: AppConfig,
    state: tauri::State<'_, AppState>,
    app_handle: tauri::AppHandle,
) -> Result<(), String> {
    {
        let mut config_lock = state.config.lock().unwrap();
        *config_lock = new_config.clone();
        
        let config_file_path = get_app_dir(&app_handle).join("config.json");
        if let Ok(serialized) = serde_json::to_string_pretty(&new_config) {
            let _ = fs::write(config_file_path, serialized);
        }
    }

    let db_resolved = resolve_db_path(&new_config.database_path, &app_handle);
    let new_pool = build_db_pool(&db_resolved)?;
    
    let mut pool_lock = state.db_pool.lock().unwrap();
    *pool_lock = Some(new_pool);

    println!("App Config updated & DB Pool re-initialized pointing to {:?}", db_resolved);
    Ok(())
}

pub fn db_get_person_detail(
    id: &str,
    pool: &Pool<SqliteConnectionManager>,
) -> Result<PersonDetail, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;

    let table = detect_personnel_table(&conn);
    let id_col = detect_id_column(&conn, &table);

    let query = format!("SELECT * FROM {} WHERE {} = ?1", table, id_col);
    let mut stmt = conn.prepare(&query)
        .map_err(|e| format!("无法准备详情查询: {}, SQL: {}", e, query))?;
    
    let col_count = stmt.column_count();
    let col_names: Vec<String> = (0..col_count)
        .map(|i| stmt.column_name(i).unwrap().to_string())
        .collect();

    let mut rows = stmt.query([id]).map_err(|e| e.to_string())?;
    
    let info = if let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let mut map = serde_json::Map::new();
        for (i, name) in col_names.iter().enumerate() {
            let val = match row.get_ref(i).map_err(|e| e.to_string())? {
                rusqlite::types::ValueRef::Null => Value::Null,
                rusqlite::types::ValueRef::Integer(n) => Value::Number(n.into()),
                rusqlite::types::ValueRef::Real(r) => {
                    serde_json::Number::from_f64(r)
                        .map_or(Value::Null, |num| Value::Number(num))
                }
                rusqlite::types::ValueRef::Text(t) => {
                    Value::String(String::from_utf8_lossy(t).into_owned())
                }
                rusqlite::types::ValueRef::Blob(b) => {
                    Value::String(String::from_utf8_lossy(b).into_owned())
                }
            };
            map.insert(name.clone(), val);
        }
        Value::Object(map)
    } else {
        return Err("找不到对应人员信息".to_string());
    };

    let mut photo_base64 = None;
    if table_exists(&conn, "A01_PIC") {
        if let Ok(mut pic_stmt) = conn.prepare("SELECT PIC_BASE64 FROM A01_PIC WHERE A0000 = ?1") {
            if let Ok(mut pic_rows) = pic_stmt.query([id]) {
                if let Ok(Some(row)) = pic_rows.next() {
                    let raw_pic: String = row.get(0).unwrap_or_default();
                    if !raw_pic.trim().is_empty() {
                        photo_base64 = Some(raw_pic);
                    }
                }
            }
        }
    }

    Ok(PersonDetail { info, photo_base64 })
}

#[tauri::command]
async fn get_person_detail(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<PersonDetail, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("数据库连接未就绪")?;
    db_get_person_detail(&id, pool)
}

pub fn db_get_family_members(
    id: &str,
    pool: &Pool<SqliteConnectionManager>,
) -> Result<Vec<FamilyMember>, String> {
    let conn = pool.get().map_err(|e| e.to_string())?;

    let family_table = match detect_family_table(&conn) {
        Some(t) => t,
        None => return Ok(Vec::new()),
    };

    let personnel_table = detect_personnel_table(&conn);
    let _id_col = detect_id_column(&conn, &personnel_table);
    
    let family_cols = detect_columns(&conn, &family_table);
    let fk_col = if family_cols.iter().any(|c| c.to_lowercase() == "emp_id") {
        "emp_id".to_string()
    } else if family_cols.iter().any(|c| c.to_lowercase() == "employee_id") {
        "employee_id".to_string()
    } else if family_cols.iter().any(|c| c.to_lowercase() == "a0000") {
        "A0000".to_string()
    } else if !family_cols.is_empty() {
        family_cols[0].clone()
    } else {
        return Ok(Vec::new());
    };

    let name_col = if family_cols.iter().any(|c| c.to_lowercase() == "name") {
        "name".to_string()
    } else if family_cols.iter().any(|c| c.to_lowercase() == "a3601") {
        "A3601".to_string()
    } else {
        return Ok(Vec::new());
    };

    let rel_col = if family_cols.iter().any(|c| c.to_lowercase() == "relation") {
        "relation".to_string()
    } else if family_cols.iter().any(|c| c.to_lowercase() == "a3604a") {
        "A3604A".to_string()
    } else {
        "relation".to_string()
    };

    let birth_col = if family_cols.iter().any(|c| c.to_lowercase() == "birth_date") {
        Some("birth_date".to_string())
    } else if family_cols.iter().any(|c| c.to_lowercase() == "a3607") {
        Some("A3607".to_string())
    } else {
        None
    };

    let phone_col = if family_cols.iter().any(|c| c.to_lowercase() == "phone") {
        Some("phone".to_string())
    } else if family_cols.iter().any(|c| c.to_lowercase() == "a3611") {
        Some("A3611".to_string())
    } else {
        None
    };

    let pol_col = if family_cols.iter().any(|c| c.to_lowercase() == "political_status") {
        Some("political_status".to_string())
    } else if family_cols.iter().any(|c| c.to_lowercase() == "a3627") {
        Some("A3627".to_string())
    } else {
        None
    };

    let mut query = format!("SELECT {}", name_col);
    query.push_str(&format!(", {}", rel_col));
    if let Some(b) = &birth_col { query.push_str(&format!(", {}", b)); } else { query.push_str(", NULL"); }
    if let Some(p) = &phone_col { query.push_str(&format!(", {}", p)); } else { query.push_str(", NULL"); }
    if let Some(pl) = &pol_col { query.push_str(&format!(", {}", pl)); } else { query.push_str(", NULL"); }
    query.push_str(&format!(" FROM {} WHERE {} = ?1", family_table, fk_col));

    let mut stmt = conn.prepare(&query)
        .map_err(|e| format!("无法准备家庭成员查询: {}, SQL: {}", e, query))?;

    let rows = stmt.query_map([id], |row| {
        Ok(FamilyMember {
            name: row.get(0)?,
            relation: row.get(1)?,
            birth_date: row.get(2).ok(),
            work_unit_position: row.get(3).ok(),
            political_status: row.get(4).ok(),
        })
    }).map_err(|e| e.to_string())?;

    let mut members = Vec::new();
    for member in rows {
        if let Ok(m) = member {
            members.push(m);
        }
    }
    Ok(members)
}

#[tauri::command]
async fn get_family_members(
    id: String,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<FamilyMember>, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("数据库连接未就绪")?;
    db_get_family_members(&id, pool)
}

pub fn db_execute_readonly_query(
    sql: &str,
    pool: &Pool<SqliteConnectionManager>,
) -> Result<Vec<Value>, String> {
    verify_read_only_sql(sql)?;

    let conn = pool.get().map_err(|e| format!("获取数据库连接失败: {}", e))?;
    let mut stmt = conn.prepare(sql)
        .map_err(|e| format!("SQL 语法编译失败: {}\n生成的 SQL: {}", e, sql))?;

    let col_count = stmt.column_count();
    let col_names: Vec<String> = (0..col_count)
        .map(|i| stmt.column_name(i).unwrap().to_string())
        .collect();

    let mut rows = stmt.query([]).map_err(|e| format!("SQL 执行失败: {}", e))?;
    let mut results = Vec::new();

    while let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let mut map = serde_json::Map::new();
        for (i, name) in col_names.iter().enumerate() {
            let val = match row.get_ref(i).map_err(|e| e.to_string())? {
                rusqlite::types::ValueRef::Null => Value::Null,
                rusqlite::types::ValueRef::Integer(n) => Value::Number(n.into()),
                rusqlite::types::ValueRef::Real(r) => {
                    serde_json::Number::from_f64(r)
                        .map_or(Value::Null, |num| Value::Number(num))
                }
                rusqlite::types::ValueRef::Text(t) => {
                    Value::String(String::from_utf8_lossy(t).into_owned())
                }
                rusqlite::types::ValueRef::Blob(b) => {
                    Value::String(String::from_utf8_lossy(b).into_owned())
                }
            };
            map.insert(name.clone(), val);
        }
        results.push(Value::Object(map));
    }

    Ok(results)
}

#[tauri::command]
async fn execute_readonly_query(
    sql: String,
    state: tauri::State<'_, AppState>,
) -> Result<Vec<Value>, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("数据库未连接")?;
    db_execute_readonly_query(&sql, pool)
}

pub fn db_get_dashboard_stats(
    pool: &Pool<SqliteConnectionManager>,
) -> Result<Value, String> {
    let conn = pool.get().map_err(|e| format!("获取数据库连接失败: {}", e))?;
    
    let table = detect_personnel_table(&conn);
    let cols = detect_columns(&conn, &table);

    // 1. 判断是否包含 status 字段过滤在职
    let has_status = cols.iter().any(|c| c.to_lowercase() == "status" || c == "状态");
    let status_cond = if has_status {
        "WHERE (status = 1 OR status = '1' OR status = '在职')"
    } else {
        ""
    };

    // 2. 总在职人数
    let total_query = format!("SELECT COUNT(*) FROM {} {}", table, status_cond);
    let total_count: i64 = conn.query_row(&total_query, [], |row| row.get(0)).unwrap_or(0);

    // 3. 性别统计
    let gender_col = cols.iter().find(|c| {
        let l = c.to_lowercase();
        l == "gender" || l == "sex" || *c == "性别" || l == "xb"
    });
    let (male_count, female_count) = if let Some(g) = gender_col {
        let m_query = format!("SELECT COUNT(*) FROM {} {} {} \"{}\" = '男'", table, status_cond, if status_cond.is_empty() { "WHERE" } else { "AND" }, g);
        let f_query = format!("SELECT COUNT(*) FROM {} {} {} \"{}\" = '女'", table, status_cond, if status_cond.is_empty() { "WHERE" } else { "AND" }, g);
        let m: i64 = conn.query_row(&m_query, [], |r| r.get(0)).unwrap_or(0);
        let f: i64 = conn.query_row(&f_query, [], |r| r.get(0)).unwrap_or(0);
        (m, f)
    } else {
        (0, 0)
    };

    // 4. 平均年龄与年龄分布计算 (利用内存计算以支持高容错)
    let age_col = cols.iter().find(|c| {
        let l = c.to_lowercase();
        l == "age" || *c == "年龄" || l == "nl"
    });
    let birth_col = cols.iter().find(|c| {
        let l = c.to_lowercase();
        l == "birth_date" || l == "birth" || *c == "出生年月" || *c == "出生日期" || l == "csny"
    });

    let mut ages = Vec::new();
    if let Some(a_col) = age_col {
        let q = format!("SELECT \"{}\" FROM {} {}", a_col, table, status_cond);
        if let Ok(mut stmt) = conn.prepare(&q) {
            if let Ok(mut rows) = stmt.query([]) {
                while let Ok(Some(row)) = rows.next() {
                    if let Ok(age) = row.get::<_, f64>(0) {
                        ages.push(age as i64);
                    } else if let Ok(age_str) = row.get::<_, String>(0) {
                        if let Ok(age) = age_str.parse::<i64>() {
                            ages.push(age);
                        }
                    } else if let Ok(age_int) = row.get::<_, i64>(0) {
                        ages.push(age_int);
                    }
                }
            }
        }
    } else if let Some(b_col) = birth_col {
        let q = format!("SELECT \"{}\" FROM {} {}", b_col, table, status_cond);
        if let Ok(mut stmt) = conn.prepare(&q) {
            if let Ok(mut rows) = stmt.query([]) {
                let current_year = chrono::Datelike::year(&chrono::Local::now()) as i64;
                while let Ok(Some(row)) = rows.next() {
                    if let Ok(val) = row.get::<_, String>(0) {
                        let trimmed = val.trim();
                        if trimmed.len() >= 4 {
                            if let Ok(year) = trimmed[0..4].parse::<i64>() {
                                ages.push(current_year - year);
                            }
                        }
                    } else if let Ok(val_num) = row.get::<_, i64>(0) {
                        let val_str = val_num.to_string();
                        if val_str.len() >= 4 {
                            if let Ok(year) = val_str[0..4].parse::<i64>() {
                                ages.push(current_year - year);
                            }
                        }
                    }
                }
            }
        }
    }

    let total_count_ages = ages.len() as f64;
    let avg_age = if total_count_ages > 0.0 {
        ages.iter().sum::<i64>() as f64 / total_count_ages
    } else {
        35.0
    };

    let age_under_35 = ages.iter().filter(|&&a| a <= 35).count() as i64;
    let age_36_40 = ages.iter().filter(|&&a| a >= 36 && a <= 40).count() as i64;
    let age_41_45 = ages.iter().filter(|&&a| a >= 41 && a <= 45).count() as i64;
    let age_46_55 = ages.iter().filter(|&&a| a >= 46 && a <= 55).count() as i64;
    let age_above_56 = ages.iter().filter(|&&a| a >= 56).count() as i64;

    // 5. 工龄统计
    let hire_col = cols.iter().find(|c| {
        let l = c.to_lowercase();
        l == "hire_date" || *c == "入职日期" || l == "cjgz" || *c == "参加工作时间"
    });
    let mut work_years = Vec::new();
    if let Some(h_col) = hire_col {
        let q = format!("SELECT \"{}\" FROM {} {}", h_col, table, status_cond);
        if let Ok(mut stmt) = conn.prepare(&q) {
            if let Ok(mut rows) = stmt.query([]) {
                let current_year = chrono::Datelike::year(&chrono::Local::now()) as i64;
                while let Ok(Some(row)) = rows.next() {
                    if let Ok(val) = row.get::<_, String>(0) {
                        let trimmed = val.trim();
                        if trimmed.len() >= 4 {
                            if let Ok(year) = trimmed[0..4].parse::<i64>() {
                                work_years.push(current_year - year);
                            }
                        }
                    } else if let Ok(val_num) = row.get::<_, i64>(0) {
                        let val_str = val_num.to_string();
                        if val_str.len() >= 4 {
                            if let Ok(year) = val_str[0..4].parse::<i64>() {
                                work_years.push(current_year - year);
                            }
                        }
                    }
                }
            }
        }
    }
    let work_0_10 = work_years.iter().filter(|&&y| y <= 10).count() as i64;
    let work_10_20 = work_years.iter().filter(|&&y| y >= 11 && y <= 20).count() as i64;
    let work_20_30 = work_years.iter().filter(|&&y| y >= 21 && y <= 30).count() as i64;
    let work_above_30 = work_years.iter().filter(|&&y| y > 30).count() as i64;

    // 6. 学历构成
    let mut edu_postgraduate = 0;
    let mut edu_undergraduate = 0;
    let mut edu_college = 0;
    let edu_secondary_below = 0;

    if table_exists(&conn, "employee_education") {
        let _ = conn.query_row("SELECT COUNT(DISTINCT emp_id) FROM employee_education WHERE degree IN ('硕士', '博士')", [], |r| r.get::<_, i64>(0)).map(|c| edu_postgraduate = c);
        let _ = conn.query_row("SELECT COUNT(DISTINCT emp_id) FROM employee_education WHERE degree = '学士'", [], |r| r.get::<_, i64>(0)).map(|c| edu_undergraduate = c);
        let _ = conn.query_row("SELECT COUNT(DISTINCT emp_id) FROM employee_education WHERE degree = '大专'", [], |r| r.get::<_, i64>(0)).map(|c| edu_college = c);
    } else {
        let edu_col = cols.iter().find(|c| {
            let l = c.to_lowercase();
            l == "degree" || l == "education" || *c == "学历" || *c == "全日制学历" || l == "qrzxl"
        });
        if let Some(e_col) = edu_col {
            let q_post = format!("SELECT COUNT(*) FROM {} {} {} (\"{}\" LIKE '%硕士%' OR \"{}\" LIKE '%博士%')", table, status_cond, if status_cond.is_empty() { "WHERE" } else { "AND" }, e_col, e_col);
            let q_under = format!("SELECT COUNT(*) FROM {} {} {} (\"{}\" LIKE '%本科%' OR \"{}\" LIKE '%大学%' OR \"{}\" LIKE '%学士%')", table, status_cond, if status_cond.is_empty() { "WHERE" } else { "AND" }, e_col, e_col, e_col);
            let q_coll = format!("SELECT COUNT(*) FROM {} {} {} (\"{}\" LIKE '%大专%' OR \"{}\" LIKE '%专科%')", table, status_cond, if status_cond.is_empty() { "WHERE" } else { "AND" }, e_col, e_col);
            
            let _ = conn.query_row(&q_post, [], |r| r.get::<_, i64>(0)).map(|c| edu_postgraduate = c);
            let _ = conn.query_row(&q_under, [], |r| r.get::<_, i64>(0)).map(|c| edu_undergraduate = c);
            let _ = conn.query_row(&q_coll, [], |r| r.get::<_, i64>(0)).map(|c| edu_college = c);
        }
    }

    // 7. 政治面貌 (党员统计)
    let pol_col = cols.iter().find(|c| {
        let l = c.to_lowercase();
        l == "political_status" || *c == "政治面貌"
    });
    let party_count = if let Some(p_col) = pol_col {
        let q = format!("SELECT COUNT(*) FROM {} {} {} \"{}\" LIKE '%党员%'", table, status_cond, if status_cond.is_empty() { "WHERE" } else { "AND" }, p_col);
        conn.query_row(&q, [], |r| r.get::<_, i64>(0)).unwrap_or(0)
    } else {
        // 假定工龄大于5年为党员（旧逻辑兜底）
        work_years.iter().filter(|&&y| y > 5).count() as i64
    };

    // 8. 部门分布
    let mut dept_distribution = Vec::new();
    let dept_col = cols.iter().find(|c| {
        let l = c.to_lowercase();
        l == "dept_name" || *c == "部门" || *c == "所在部门" || *c == "所在单位" || l == "a0195a"
    });

    if table_exists(&conn, "departments") && cols.iter().any(|c| c.to_lowercase() == "dept_id") {
        let stmt = conn.prepare("SELECT d.dept_name, COUNT(e.emp_id) FROM employees e JOIN departments d ON e.dept_id = d.dept_id WHERE e.status = 1 GROUP BY d.dept_name").ok();
        if let Some(mut stmt) = stmt {
            if let Ok(rows) = stmt.query_map([], |row| {
                Ok(json!({
                    "name": row.get::<_, String>(0)?,
                    "count": row.get::<_, i64>(1)?
                }))
            }) {
                for r in rows {
                    if let Ok(d) = r { dept_distribution.push(d); }
                }
            }
        }
    } else if let Some(d_col) = dept_col {
        let q = format!("SELECT \"{}\", COUNT(*) FROM {} {} GROUP BY \"{}\"", d_col, table, status_cond, d_col);
        if let Ok(mut stmt) = conn.prepare(&q) {
            if let Ok(rows) = stmt.query_map([], |row| {
                let name = row.get::<_, String>(0).unwrap_or_else(|_| "其他".to_string());
                let count = row.get::<_, i64>(1).unwrap_or(0);
                Ok(json!({ "name": name, "count": count }))
            }) {
                for r in rows {
                    if let Ok(d) = r { dept_distribution.push(d); }
                }
            }
        }
    }

    Ok(json!({
        "total_police": total_count,
        "avg_age": (avg_age * 10.0).round() / 10.0,
        "party_count": party_count,
        "high_edu_count": edu_postgraduate,
        "male_count": male_count,
        "female_count": female_count,
        "age_under_35": age_under_35,
        "age_36_40": age_36_40,
        "age_41_45": age_41_45,
        "age_46_55": age_46_55,
        "age_above_56": age_above_56,
        "work_0_10": work_0_10,
        "work_10_20": work_10_20,
        "work_20_30": work_20_30,
        "work_above_30": work_above_30,
        "edu_postgraduate": edu_postgraduate,
        "edu_undergraduate": edu_undergraduate,
        "edu_college": edu_college,
        "edu_secondary_below": edu_secondary_below,
        "dept_distribution": dept_distribution
    }))
}

#[tauri::command]
async fn get_dashboard_stats(
    state: tauri::State<'_, AppState>,
) -> Result<Value, String> {
    let pool_guard = state.db_pool.lock().unwrap();
    let pool = pool_guard.as_ref().ok_or("数据库未连接")?;
    db_get_dashboard_stats(pool)
}

pub fn db_import_csv_data(
    data: Vec<serde_json::Map<String, Value>>,
    db_path: &Path,
) -> Result<(), String> {
    if data.is_empty() {
        return Err("数据为空，无法导入".to_string());
    }

    let mut conn = rusqlite::Connection::open(db_path)
        .map_err(|e| format!("无法打开/创建数据库文件 {:?}: {}", db_path, e))?;

    let mut keys = std::collections::BTreeSet::new();
    for row in &data {
        for k in row.keys() {
            keys.insert(k.clone());
        }
    }
    let keys: Vec<String> = keys.into_iter().collect();

    let mut create_fields = Vec::new();
    create_fields.push("_id INTEGER PRIMARY KEY AUTOINCREMENT".to_string());
    for key in &keys {
        create_fields.push(format!("\"{}\" TEXT", key));
    }
    let create_sql = format!("CREATE TABLE employees ({})", create_fields.join(", "));

    let _ = conn.execute("DROP TABLE IF EXISTS employees", []);
    conn.execute(&create_sql, [])
        .map_err(|e| format!("建表失败: {}, SQL: {}", e, create_sql))?;

    let columns_part = keys.iter().map(|k| format!("\"{}\"", k)).collect::<Vec<_>>().join(", ");
    let placeholders = (1..=keys.len()).map(|i| format!("?{}", i)).collect::<Vec<_>>().join(", ");
    let insert_sql = format!("INSERT INTO employees ({}) VALUES ({})", columns_part, placeholders);

    let tx = conn.transaction().map_err(|e| format!("开启事务失败: {}", e))?;
    {
        let mut stmt = tx.prepare(&insert_sql)
            .map_err(|e| format!("准备插入语句失败: {}, SQL: {}", e, insert_sql))?;
        
        for row in &data {
            let mut params = Vec::new();
            for key in &keys {
                let val = row.get(key).unwrap_or(&serde_json::Value::Null);
                params.push(val);
            }

            let params_converted: Vec<rusqlite::types::Value> = params.into_iter().map(|v| {
                match v {
                    serde_json::Value::Null => rusqlite::types::Value::Null,
                    serde_json::Value::Bool(b) => rusqlite::types::Value::Integer(if *b { 1 } else { 0 }),
                    serde_json::Value::Number(n) => {
                        if let Some(i) = n.as_i64() {
                            rusqlite::types::Value::Integer(i)
                        } else if let Some(f) = n.as_f64() {
                            rusqlite::types::Value::Real(f)
                        } else {
                            rusqlite::types::Value::Null
                        }
                    }
                    serde_json::Value::String(s) => rusqlite::types::Value::Text(s.clone()),
                    serde_json::Value::Array(_) | serde_json::Value::Object(_) => {
                        rusqlite::types::Value::Text(v.to_string())
                    }
                }
            }).collect();

            stmt.execute(rusqlite::params_from_iter(params_converted))
                .map_err(|e| format!("写入行数据失败: {}", e))?;
        }
    }
    tx.commit().map_err(|e| format!("提交事务失败: {}", e))?;

    Ok(())
}

fn save_fields_to_file(dict: &serde_json::Map<String, Value>, app_dir: &Path) -> Result<(), String> {
    let mut basic_group = serde_json::Map::new();
    for (k, v) in dict {
        let val_str = v.as_str().unwrap_or(k);
        let mut field_info = serde_json::Map::new();
        field_info.insert("name".to_string(), Value::String(val_str.to_string()));
        field_info.insert("type".to_string(), Value::String("string".to_string()));
        field_info.insert("description".to_string(), Value::String("".to_string()));
        basic_group.insert(k.clone(), Value::Object(field_info));
    }

    let mut outer = serde_json::Map::new();
    outer.insert("basic".to_string(), Value::Object(basic_group));

    let fields_path = resolve_config_file_path("schema/fields.json", app_dir);
    
    if let Some(parent) = fields_path.parent() {
        let _ = fs::create_dir_all(parent);
    }

    let serialized = serde_json::to_string_pretty(&outer)
        .map_err(|e| format!("序列化 fields 字典失败: {}", e))?;
    fs::write(&fields_path, serialized)
        .map_err(|e| format!("写入 fields.json 失败: {}", e))?;

    Ok(())
}

pub async fn db_ai_analyze_schema(
    config: &AppConfig,
    db_path: &Path,
    app_dir: &Path,
) -> Result<Value, String> {
    let conn = rusqlite::Connection::open(db_path)
        .map_err(|e| format!("扫描 Schema 失败，无法连接数据库: {}", e))?;

    let table = detect_personnel_table(&conn);
    let id_col = detect_id_column(&conn, &table);
    let cols = detect_columns(&conn, &table);
    
    let count_query = format!("SELECT COUNT(*) FROM {}", table);
    let records_count: i64 = conn.query_row(&count_query, [], |r| r.get(0)).unwrap_or(0);

    let mut fields_dictionary = serde_json::Map::new();
    for col in &cols {
        let friendly = match col.as_str() {
            "emp_code" | "工号" | "员工编号" => "员工工号",
            "emp_name" | "姓名" | "name" | "xm" => "姓名",
            "gender" | "性别" | "sex" | "xb" => "性别",
            "birth_date" | "出生日期" | "birth" | "csny" => "出生日期",
            "age" | "年龄" | "nl" => "年龄",
            "email" | "电子邮箱" | "邮箱" => "电子邮箱",
            "phone" | "联系电话" | "电话" | "手机" => "联系电话",
            "hire_date" | "入职日期" | "入职时间" => "入职日期",
            "dept_id" => "部门ID",
            "dept_name" | "部门" | "所在部门" | "所在单位" => "所属部门",
            "position" | "职位" | "职务" | "岗位" => "职务岗位",
            "salary" | "薪资" | "基本薪资" | "工资" => "基本薪资",
            "status" | "状态" => "在职状态",
            c => c,
        };
        fields_dictionary.insert(col.clone(), Value::String(friendly.to_string()));
    }

    if !config.api_key.trim().is_empty() {
        let db_schema = scan_db_schema(&conn).unwrap_or_default();
        let prompt = format!(
            "你是一个人事数据专家。现在用户上传了一个新的人事数据库表。请分析以下数据库的表 Schema，识别出人员信息主表名、主键列名，并为主表的所有列名推导其对应的中文友好名称。\n\
            \n\
            【数据库 Schema】\n\
            {}\n\
            \n\
            【重要脱敏与合规要求】\n\
            本系统是一套通用的商业企业人事系统。\n\
            如果列名或其描述中包含任何“司法”、“警务”、“干警”、“警员”、“民警”、“监区”、“监舍”、“监狱”、“羁押”、“罪犯”等任何敏感或警务特定的字眼，你必须无条件地将它们转换翻译为通用的商业企业人事词汇！\n\
            例如：\n\
            - “警号”、“警员编号” -> 翻译为“工号”或“员工编号”\n\
            - “监区”、“分监区”、“科室” -> 翻译为“部门”或“科室”\n\
            - “警衔”、“职级” -> 翻译为“职级”或“岗位级别”\n\
            - 特定地名或省份名 -> 翻译为通用的工作地点\n\
            \n\
            【返回格式要求】\n\
            你必须返回且仅返回一个 JSON 对象，不得包含任何 markdown 块或多余解释。格式必须如下：\n\
            {{\n\
              \"personnel_table\": \"主表名\",\n\
              \"id_column\": \"主键列名\",\n\
              \"fields_dictionary\": {{\n\
                \"列名1\": \"友好中文名1\",\n\
                \"列名2\": \"友好中文名2\"\n\
              }}\n\
            }}", 
            db_schema
        );

        #[derive(Serialize, Deserialize)]
        struct ChatMessage {
            role: String,
            content: String,
        }
        #[derive(Serialize)]
        struct ChatRequest {
            model: String,
            messages: Vec<ChatMessage>,
            temperature: f32,
        }

        let req_body = ChatRequest {
            model: config.model_name.clone(),
            messages: vec![ChatMessage {
                role: "user".to_string(),
                content: prompt,
            }],
            temperature: 0.1,
        };

        let client = reqwest::Client::new();
        let url = format!("{}/chat/completions", config.api_base.trim_end_matches('/'));
        
        let response_res = client.post(&url)
            .header("Authorization", format!("Bearer {}", config.api_key))
            .json(&req_body)
            .send()
            .await;

        if let Ok(resp) = response_res {
            #[derive(Deserialize)]
            struct Choice {
                message: ChatMessage,
            }
            #[derive(Deserialize)]
            struct ChatResponse {
                choices: Vec<Choice>,
            }

            if let Ok(chat_resp) = resp.json::<ChatResponse>().await {
                if let Some(choice) = chat_resp.choices.first() {
                    let content = &choice.message.content;
                    let cleaned = content.trim()
                        .trim_start_matches("```json")
                        .trim_start_matches("```")
                        .trim_end_matches("```")
                        .trim();
                    
                    #[derive(Deserialize)]
                    struct AIResult {
                        personnel_table: Option<String>,
                        id_column: Option<String>,
                        fields_dictionary: Option<serde_json::Map<String, Value>>,
                    }

                    if let Ok(parsed) = serde_json::from_str::<AIResult>(cleaned) {
                        let final_table = parsed.personnel_table.unwrap_or(table.clone());
                        let final_id = parsed.id_column.unwrap_or(id_col.clone());
                        let final_dict = parsed.fields_dictionary.unwrap_or(fields_dictionary.clone());

                        let _ = save_fields_to_file(&final_dict, app_dir);

                        return Ok(json!({
                            "personnel_table": final_table,
                            "id_column": final_id,
                            "fields_count": final_dict.len(),
                            "records_count": records_count,
                            "fields_dictionary": final_dict,
                        }));
                    }
                }
            }
        }
    }

    let _ = save_fields_to_file(&fields_dictionary, app_dir);

    Ok(json!({
        "personnel_table": table,
        "id_column": id_col,
        "fields_count": fields_dictionary.len(),
        "records_count": records_count,
        "fields_dictionary": fields_dictionary,
    }))
}

#[tauri::command]
async fn import_csv_data(
    data: Vec<serde_json::Map<String, Value>>,
    state: tauri::State<'_, AppState>,
    app_handle: tauri::AppHandle,
) -> Result<(), String> {
    let db_path = resolve_db_path("hr_upload.db", &app_handle);
    
    db_import_csv_data(data, &db_path)?;

    let mut config_lock = state.config.lock().unwrap();
    config_lock.database_path = "hr_upload.db".to_string();

    let config_file_path = get_app_dir(&app_handle).join("config.json");
    if let Ok(serialized) = serde_json::to_string_pretty(&*config_lock) {
        let _ = fs::write(config_file_path, serialized);
    }

    let new_pool = build_db_pool(&db_path)?;
    let mut pool_lock = state.db_pool.lock().unwrap();
    *pool_lock = Some(new_pool);

    println!("Import CSV success, DB switched to {:?}", db_path);
    Ok(())
}

#[tauri::command]
async fn ai_analyze_schema(
    state: tauri::State<'_, AppState>,
    app_handle: tauri::AppHandle,
) -> Result<Value, String> {
    let config = {
        let config_lock = state.config.lock().unwrap();
        config_lock.clone()
    };
    let db_path = resolve_db_path(&config.database_path, &app_handle);
    let app_dir = get_app_dir(&app_handle);

    db_ai_analyze_schema(&config, &db_path, &app_dir).await
}

#[tauri::command]
fn get_fields_dictionary(app_handle: tauri::AppHandle) -> Result<Value, String> {
    let app_dir = get_app_dir(&app_handle);
    let fields_path = resolve_config_file_path("schema/fields.json", &app_dir);
    if fields_path.exists() {
        let content = fs::read_to_string(fields_path)
            .map_err(|e| format!("无法读取 fields.json: {}", e))?;
        let json_val: Value = serde_json::from_str(&content)
            .map_err(|e| format!("解析 fields.json 失败: {}", e))?;
        Ok(json_val)
    } else {
        Ok(json!({}))
    }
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

#[tauri::command]
fn get_prompt_and_few_shots(app_handle: tauri::AppHandle, state: tauri::State<'_, AppState>) -> Result<(String, Vec<FewShot>), String> {
    let app_dir = get_app_dir(&app_handle);
    let (mut prompt, few_shots) = load_prompt_and_few_shots_impl(&app_dir);

    let db_schema_block = {
        let pool_guard = state.db_pool.lock().unwrap();
        if let Some(pool) = pool_guard.as_ref() {
            if let Ok(conn) = pool.get() {
                scan_db_schema(&conn).unwrap_or_else(|e| format!("【数据库 Schema 结构】\n扫描表结构出错：{}", e))
            } else {
                "【数据库 Schema 结构】\n无法从连接池获取连接。".to_string()
            }
        } else {
            "【数据库 Schema 结构】\n数据库连接池未初始化，请在设置中配置有效的 SQLite 路径。".to_string()
        }
    };

    if prompt.contains("{{dbSchema}}") {
        prompt = prompt.replace("{{dbSchema}}", &db_schema_block);
    } else {
        prompt = format!("{}\n\n{}", db_schema_block, prompt);
    }

    Ok((prompt, few_shots))
}

#[tauri::command]
fn update_prompt_and_few_shots(
    prompt: String,
    few_shots: Vec<FewShot>,
    app_handle: tauri::AppHandle,
) -> Result<(), String> {
    let app_dir = get_app_dir(&app_handle);
    save_prompt_and_few_shots_impl(&app_dir, prompt, few_shots)
}

#[tauri::command]
fn get_default_system_prompt_cmd() -> Result<String, String> {
    Ok(get_default_system_prompt().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    load_env_file();

    let default_config = AppConfig::default();
    let mut active_config = default_config.clone();

    tauri::Builder::default()
        .setup(move |app| {
            let app_handle = app.handle();
            let app_dir = get_app_dir(app_handle);
            let config_path = app_dir.join("config.json");
            
            if !config_path.exists() {
                if let Ok(serialized) = serde_json::to_string_pretty(&default_config) {
                    let _ = fs::write(&config_path, serialized);
                }
            } else if let Ok(content) = fs::read_to_string(&config_path) {
                if let Ok(loaded) = serde_json::from_str::<AppConfig>(&content) {
                    active_config = loaded;
                }
            }

            if active_config.api_key.trim().is_empty() {
                if let Ok(env_key) = std::env::var("OPENAI_API_KEY") {
                    active_config.api_key = env_key;
                }
            }
            if let Ok(env_base) = std::env::var("OPENAI_API_BASE") {
                if !env_base.trim().is_empty() {
                    active_config.api_base = env_base;
                }
            }
            if let Ok(env_model) = std::env::var("OPENAI_MODEL") {
                if !env_model.trim().is_empty() {
                    active_config.model_name = env_model;
                }
            }
            if let Ok(env_db) = std::env::var("DATABASE_PATH") {
                if !env_db.trim().is_empty() {
                    active_config.database_path = env_db;
                }
            }

            let db_resolved = resolve_db_path(&active_config.database_path, app_handle);
            println!("Initializing database connection pool at: {:?}", db_resolved);
            let db_pool = match build_db_pool(&db_resolved) {
                Ok(pool) => Some(pool),
                Err(e) => {
                    eprintln!("初始连接数据库失败: {}", e);
                    None
                }
            };

            app.manage(AppState {
                config: Mutex::new(active_config),
                db_pool: Mutex::new(db_pool),
            });

            Ok(())
        })
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            get_config,
            update_config,
            execute_readonly_query,
            get_person_detail,
            get_family_members,
            get_dashboard_stats,
            test_db_connection,
            get_prompt_and_few_shots,
            update_prompt_and_few_shots,
            get_default_system_prompt_cmd,
            import_csv_data,
            ai_analyze_schema,
            get_fields_dictionary
        ])
        .run(tauri::generate_context!())
        .expect("运行 tauri 程序时发生异常");
}
