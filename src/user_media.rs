//! App-local originals for the matrix and LCD pickers. Never a device action.
//! The native UI's origin changes on restart, so browser storage cannot own these files.

use std::io::Cursor;
use std::path::PathBuf;

use base64::Engine;
use base64::engine::general_purpose::STANDARD as B64;
use image::ImageFormat;
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde_json::{Value, json};

use crate::error::{Error, Result, bad};

const MIB: usize = 1024 * 1024;
const MAX_PRESET: usize = 12 * MIB;
pub(super) const MAX_REQUEST: usize = 17 * MIB; // base64 + metadata, only on /user-media
const MAX_COUNT: usize = 64;
const MAX_TOTAL: usize = 96 * MIB;

fn db_error(err: rusqlite::Error) -> Error {
    Error::Internal(format!("无法访问本地动画库：{err}"))
}

fn missing() -> Error {
    Error::NotFound("未找到这组动画，请刷新后重试。".into())
}

fn valid_name(value: &Value, max: usize) -> Result<&str> {
    let raw = value.as_str().unwrap_or_default();
    let name = raw.trim();
    if name.is_empty()
        || name == "."
        || name == ".."
        || name.chars().count() > max
        || name.contains(['/', '\\'])
        || raw.chars().any(char::is_control)
    {
        return bad(format!("名称须为 1 至 {max} 个字符，不能包含路径。"));
    }
    Ok(name)
}

fn valid_id(data: &Value) -> Result<&str> {
    let id = data["id"].as_str().unwrap_or_default();
    if id.len() != 16
        || !id
            .bytes()
            .all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
    {
        return bad("无效的动画编号。");
    }
    Ok(id)
}

struct Source<'a> {
    name: &'a str,
    fit: &'a str,
    bytes: Vec<u8>,
}

fn validate_sources<'a>(kind: &str, files: &'a Value) -> Result<(Vec<Source<'a>>, usize)> {
    let Some(files) = files.as_array() else {
        return bad("请选择图片或 GIF。");
    };
    match kind {
        "matrix" if files.len() == 1 => (),
        "lcd" if (1..=12).contains(&files.len()) => (),
        _ => return bad("点阵请选 1 个文件，LCD 请选择 1 至 12 个文件。"),
    }
    let mut total = 0;
    let mut sources = Vec::with_capacity(files.len());
    for file in files {
        let name = valid_name(&file["name"], 128)?;
        let fit = match file["fit"].as_str() {
            Some(x @ ("cover" | "contain")) => x,
            Some("grid") if kind == "matrix" => "grid",
            _ => return bad("不支持此适配方式。"),
        };
        let encoded = file["data"].as_str().unwrap_or_default();
        if encoded.len() > (MAX_PRESET - total).div_ceil(3) * 4 {
            return bad("每组动画最多 12 MiB。");
        }
        let bytes = B64
            .decode(encoded)
            .map_err(|_| Error::Bad("图片编码无效。".into()))?;
        total += bytes.len();
        if total > MAX_PRESET {
            return bad("每组动画最多 12 MiB。");
        }
        let format = match image::guess_format(&bytes) {
            Ok(
                f @ (ImageFormat::Gif
                | ImageFormat::Png
                | ImageFormat::Jpeg
                | ImageFormat::WebP
                | ImageFormat::Bmp),
            ) => f,
            _ => return bad("仅支持 PNG、JPEG、GIF、WebP 或 BMP 图片。"),
        };
        // Import already decoded the animation. Check its header here, without preparing
        // a second set of frames or consuming the four-entry device upload cache.
        let (w, h) = image::ImageReader::with_format(Cursor::new(&bytes), format)
            .into_dimensions()
            .map_err(|_| Error::Bad("无法读取图片尺寸。".into()))?;
        if w == 0 || h == 0 || w > 4096 || h > 4096 {
            return bad("图片宽高不得超过 4096 像素。");
        }
        sources.push(Source { name, fit, bytes });
    }
    Ok((sources, total))
}

/// One lazily opened database per app; no profile path at all in demo mode.
/// App's mutex serializes requests within one process. SQLite also serializes
/// the quota check + insert with other concurrently running Studio windows.
pub(super) struct Library {
    path: Option<PathBuf>,
    db: Option<Connection>,
}

impl Library {
    pub(super) fn new(path: Option<PathBuf>) -> Self {
        Self { path, db: None }
    }

    fn connection(&mut self) -> Result<&mut Connection> {
        if self.db.is_none() {
            let db = if let Some(path) = &self.path {
                if let Some(dir) = path.parent() {
                    std::fs::create_dir_all(dir)?;
                }
                Connection::open(path)
            } else {
                Connection::open_in_memory()
            }
            .map_err(db_error)?;
            db.execute_batch(
                "
                PRAGMA foreign_keys=ON;
                CREATE TABLE IF NOT EXISTS presets (
                    id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL,
                    file_count INTEGER NOT NULL, bytes INTEGER NOT NULL
                );
                CREATE TABLE IF NOT EXISTS sources (
                    preset TEXT NOT NULL REFERENCES presets(id) ON DELETE CASCADE,
                    position INTEGER NOT NULL, name TEXT NOT NULL, fit TEXT NOT NULL,
                    content BLOB NOT NULL, PRIMARY KEY(preset, position)
                );
            ",
            )
            .map_err(db_error)?;
            self.db = Some(db);
        }
        Ok(self.db.as_mut().expect("opened above"))
    }

    pub(super) fn list(&mut self) -> Result<Value> {
        let mut stmt = self
            .connection()?
            .prepare("SELECT id, kind, name, file_count, bytes FROM presets ORDER BY rowid DESC")
            .map_err(db_error)?;
        let items = stmt
            .query_map([], |r| {
                Ok(json!({
                    "id": r.get::<_,String>(0)?, "kind": r.get::<_,String>(1)?,
                    "name": r.get::<_,String>(2)?, "count": r.get::<_,i64>(3)?,
                    "bytes": r.get::<_,i64>(4)?
                }))
            })
            .map_err(db_error)?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(db_error)?;
        Ok(json!({"ok":true, "items":items}))
    }

    pub(super) fn post(&mut self, data: &Value) -> Result<Value> {
        match data["op"].as_str() {
            Some("save") => self.save(data),
            Some("get") => self.get(valid_id(data)?),
            Some("delete") => {
                let deleted = self
                    .connection()?
                    .execute("DELETE FROM presets WHERE id = ?", [valid_id(data)?])
                    .map_err(db_error)?;
                if deleted == 0 {
                    return Err(missing());
                }
                Ok(json!({"ok":true}))
            }
            _ => bad("不支持此动画库操作。"),
        }
    }

    fn save(&mut self, data: &Value) -> Result<Value> {
        let kind = data["kind"].as_str().unwrap_or_default();
        let name = valid_name(&data["name"], 48)?;
        let (sources, total) = validate_sources(kind, &data["files"])?;
        let id = super::token();
        let tx = self
            .connection()?
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(db_error)?;
        let (count, used): (i64, i64) = tx
            .query_row(
                "SELECT COUNT(*), COALESCE(SUM(bytes),0) FROM presets",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .map_err(db_error)?;
        if count >= MAX_COUNT as i64 || used > (MAX_TOTAL - total) as i64 {
            return bad("动画库最多保存 64 组、共 96 MiB。请删除不需要的动画后重试。");
        }
        tx.execute(
            "INSERT INTO presets (id, kind, name, file_count, bytes) VALUES (?, ?, ?, ?, ?)",
            params![id, kind, name, sources.len() as i64, total as i64],
        )
        .map_err(db_error)?;
        for (position, src) in sources.iter().enumerate() {
            tx.execute(
                "INSERT INTO sources (preset, position, name, fit, content) VALUES (?, ?, ?, ?, ?)",
                params![id, position as i64, src.name, src.fit, src.bytes],
            )
            .map_err(db_error)?;
        }
        tx.commit().map_err(db_error)?;
        Ok(
            json!({"ok":true, "item":{"id":id, "kind":kind, "name":name, "count":sources.len(), "bytes":total}}),
        )
    }

    fn get(&mut self, id: &str) -> Result<Value> {
        let tx = self.connection()?.transaction().map_err(db_error)?;
        let (kind, name): (String, String) = tx
            .query_row("SELECT kind, name FROM presets WHERE id = ?", [id], |r| {
                Ok((r.get(0)?, r.get(1)?))
            })
            .optional()
            .map_err(db_error)?
            .ok_or_else(missing)?;
        let mut stmt = tx
            .prepare("SELECT name, fit, content FROM sources WHERE preset = ? ORDER BY position")
            .map_err(db_error)?;
        let files = stmt
            .query_map([id], |r| {
                Ok(json!({
                    "name": r.get::<_, String>(0)?, "fit": r.get::<_, String>(1)?,
                    "data": B64.encode(r.get::<_, Vec<u8>>(2)?)
                }))
            })
            .map_err(db_error)?
            .collect::<rusqlite::Result<Vec<_>>>()
            .map_err(db_error)?;
        Ok(json!({"ok":true, "item":{"id":id, "kind":kind, "name":name, "files":files}}))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn source(name: &str, fit: &str) -> Value {
        let mut data = Cursor::new(Vec::new());
        image::RgbaImage::new(63, 5)
            .write_to(&mut data, ImageFormat::Png)
            .unwrap();
        json!({"name":name,"fit":fit,"data":B64.encode(data.into_inner())})
    }

    fn draft() -> Value {
        json!({"op":"save","name":"爱弥斯","kind":"matrix","files":[source("点阵.png","grid")]})
    }

    #[test]
    fn persisted_sources_roundtrip_across_instances_with_order_and_fit() {
        let path =
            std::env::temp_dir().join(format!("amg65-media-{}.sqlite3", super::super::token()));
        let mut db = Library::new(Some(path.clone()));
        let mut second = Library::new(Some(path.clone()));
        let lcd = json!({"op":"save","name":"小屏","kind":"lcd","files":[source("a.png","cover"),source("b.png","contain")]});
        let saved = db.post(&lcd).unwrap()["item"].clone();
        assert_eq!(saved["count"], 2);
        assert!(saved.get("files").is_none());
        assert_eq!(second.list().unwrap()["items"][0], saved);
        let matrix = second.post(&draft()).unwrap()["item"].clone();
        drop(db);
        drop(second);

        let mut db = Library::new(Some(path.clone()));
        assert_eq!(db.list().unwrap()["items"], json!([matrix, saved]));
        for (item, original) in [(&saved, lcd), (&matrix, draft())] {
            let response = db.post(&json!({"op":"get","id":item["id"]})).unwrap();
            assert_eq!(response["item"]["files"], original["files"]);
        }
        db.post(&json!({"op":"delete","id":saved["id"]})).unwrap();
        assert_eq!(db.list().unwrap()["items"], json!([matrix]));
        assert_eq!(
            db.post(&json!({"op":"get","id":saved["id"]}))
                .unwrap_err()
                .status(),
            404
        );
        let count: i64 = db
            .connection()
            .unwrap()
            .query_row("SELECT COUNT(*) FROM sources", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 1);
        drop(db);
        std::fs::remove_file(path).unwrap();
    }

    #[test]
    fn demo_is_memory_only_and_failed_insert_rolls_back_the_whole_playlist() {
        let mut db = Library::new(None);
        db.post(&draft()).unwrap();
        assert_eq!(Library::new(None).list().unwrap()["items"], json!([]));
        db.connection()
            .unwrap()
            .execute_batch(
                "CREATE TRIGGER fail_second BEFORE INSERT ON sources WHEN NEW.position = 1
            BEGIN SELECT RAISE(ABORT,'simulated storage error'); END;",
            )
            .unwrap();
        let lcd = json!({"op":"save","name":"test","kind":"lcd","files":[source("1.png","cover"),source("2.png","contain")]});
        assert!(db.post(&lcd).is_err());
        assert_eq!(db.list().unwrap()["items"].as_array().unwrap().len(), 1);
        let count: i64 = db
            .connection()
            .unwrap()
            .query_row("SELECT COUNT(*) FROM sources", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 1);
    }

    #[test]
    fn rejects_invalid_inputs_before_adding_any_preset() {
        let mut db = Library::new(None);
        for (pointer, bad_value) in [
            ("/name", json!(" ")),
            ("/name", json!("a".repeat(49))),
            ("/name", json!("a\nb")),
            ("/kind", json!("lcd")),
            ("/kind", json!("boot")),
            ("/files", json!([])),
            (
                "/files",
                json!([source("a.png", "cover"), source("b.png", "cover")]),
            ),
            ("/files/0/fit", json!("bogus")),
            ("/files/0/name", json!("../oops")),
            ("/files/0/data", json!("bad!")),
            ("/files/0/data", json!(B64.encode(b"not an image"))),
            ("/files/0/data", json!(B64.encode(b"GIF89a"))),
        ] {
            let mut request = draft();
            *request.pointer_mut(pointer).unwrap() = bad_value;
            assert_eq!(db.post(&request).unwrap_err().status(), 400);
        }
        assert!(
            db.post(&json!({"op":"get","id":"../../state.json"}))
                .is_err()
        );
        assert!(db.post(&json!({"op":"delete","id":"__bad__"})).is_err());
        assert!(db.post(&json!({"op":"save","kind":"lcd","name":"x","files":vec![source("a.png","cover");13]})).is_err());
        assert_eq!(db.list().unwrap()["items"], json!([]));
    }

    #[test]
    fn enforces_byte_and_item_quotas_without_displacing_old_presets() {
        let mut db = Library::new(None);
        let mut large = draft();
        large["files"][0]["data"] = Value::String("A".repeat(4 * (MAX_PRESET / 3) + 4));
        assert!(db.post(&large).is_err());
        let s = db.post(&draft()).unwrap();
        db.connection()
            .unwrap()
            .execute("UPDATE presets SET bytes = ?", [MAX_TOTAL as i64])
            .unwrap();
        assert!(db.post(&draft()).is_err());
        db.post(&json!({"op":"delete","id":s["item"]["id"]}))
            .unwrap();
        for _ in 0..MAX_COUNT {
            db.post(&draft()).unwrap();
        }
        assert!(db.post(&draft()).is_err());
        assert_eq!(
            db.list().unwrap()["items"].as_array().unwrap().len(),
            MAX_COUNT
        );
    }
}
