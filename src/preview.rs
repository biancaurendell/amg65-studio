//! Ephemeral receipts from this process, never hardware framebuffer reads.
//! Separate upload targets are intentionally independent: a failed second
//! stage must not erase a successful first one. No file paths or tokens.
use crate::media;
use crate::registry::Upload;
use base64::{Engine, engine::general_purpose::STANDARD as B64};
use serde_json::{Value, json};
use std::collections::HashMap;
use std::sync::Arc;

pub fn target(upload: &Upload) -> &'static str {
    match upload {
        Upload::Matrix(_, opts) if opts.boot => "boot",
        Upload::Matrix(..) => "matrix",
        Upload::Lcd(..) => "lcd",
    }
}

#[derive(Clone)]
pub struct Receipt {
    info: Value,
    body: Option<(&'static str, Arc<String>)>,
}

impl Receipt {
    pub fn display(upload: &Upload) -> Self {
        match upload {
            Upload::Matrix(frames, opts) => {
                let count = frames.len().min(if opts.boot { 200 } else { 260 });
                let factor = opts.brightness.min(100) as u32 * 255 / 100;
                let mut bytes = Vec::with_capacity(count * 945);
                for frame in &frames[..count] {
                    for i in 0..315 {
                        let rgb = frame.get(i).copied().unwrap_or_default();
                        bytes.extend(rgb.map(|c| (c as u32 * factor / 255) as u8));
                    }
                }
                Self {
                    info: json!({"frames":count, "brightness":opts.brightness, "interval_ms":(102i32-opts.speed as i32).max(1)*10}),
                    body: Some(("pixels", Arc::new(B64.encode(bytes)))),
                }
            }
            Upload::Lcd(frames, slot) => {
                let count = frames.len().min(130);
                // A thumbnail, not a physical readback. Bound encoder input and output.
                let body = if count > 0
                    && frames[..count]
                        .iter()
                        .all(|f| f.image.dimensions() == (240, 135))
                {
                    let sampled = media::thin(frames[..count].to_vec(), 16);
                    media::preview_gif(&sampled)
                        .ok()
                        .filter(|s| s.len() <= 1_500_000)
                        .map(|s| ("preview", Arc::new(s)))
                } else {
                    None
                };
                Self {
                    info: json!({"frames":count,"slot":slot,"sampled":count>16}),
                    body,
                }
            }
        }
    }
    pub fn lighting(settings: Value) -> Self {
        Self {
            info: json!({"settings":settings}),
            body: None,
        }
    }
}

#[derive(Default, Clone)]
struct Device {
    entries: HashMap<&'static str, Receipt>,
    connection: Option<String>,
    generation: u64,
}

#[derive(Default)]
pub struct History {
    by_id: HashMap<String, Device>,
    generation: u64,
    last_ms: i64,
}

impl History {
    pub fn clear(&mut self) {
        self.by_id.clear();
    }
    pub fn observe(&mut self, id: &str, status: &Value) {
        if status["busy"] == true {
            return;
        }
        let Some(current) = status["connection"]
            .as_str()
            .filter(|_| status["linked"] == true)
        else {
            self.by_id.remove(id);
            return;
        };
        if self
            .by_id
            .get(id)
            .and_then(|d| d.connection.as_deref())
            .is_some_and(|old| old != current)
        {
            self.by_id.remove(id);
        }
        self.device(id).connection = Some(current.to_owned());
    }
    fn device(&mut self, id: &str) -> &mut Device {
        if !self.by_id.contains_key(id) {
            if self.by_id.len() >= 4 {
                if let Some(k) = self
                    .by_id
                    .iter()
                    .min_by_key(|(_, v)| v.generation)
                    .map(|(k, _)| k.clone())
                {
                    self.by_id.remove(&k);
                }
            }
            self.generation += 1;
            self.by_id.insert(
                id.to_string(),
                Device {
                    generation: self.generation,
                    ..Device::default()
                },
            );
        }
        self.by_id.get_mut(id).unwrap()
    }
    pub fn begin(&mut self, id: &str, target: &'static str) -> u64 {
        let dev = self.device(id);
        dev.entries.remove(target);
        dev.generation
    }
    pub fn finish(
        &mut self,
        id: &str,
        target: &'static str,
        generation: u64,
        receipt: Option<Receipt>,
    ) {
        let Some(dev) = self
            .by_id
            .get_mut(id)
            .filter(|d| d.generation == generation)
        else {
            return;
        };
        if let Some(mut receipt) = receipt {
            self.last_ms = chrono::Utc::now().timestamp_millis().max(self.last_ms + 1);
            receipt.info["at_ms"] = json!(self.last_ms);
            dev.entries.insert(target, receipt);
        }
    }
    pub fn snapshot(&self, id: &str) -> Snapshot {
        Snapshot(self.by_id.get(id).cloned().unwrap_or_default())
    }
}

pub struct Snapshot(Device);
impl Snapshot {
    pub fn json(self, demo: bool, job: Value, meta: bool) -> Value {
        let mut result = json!({"demo":demo,"scope":"session","readback":false,"job":job,
            "source":if demo {"simulation"}else{"studio_upload"},
            "external_changes_known":false,"physical_identity_verified":false,
            "matrix":null,"boot":null,"lcd":null,"lighting":null});
        for (key, receipt) in self.0.entries {
            let mut info = receipt.info;
            if !meta {
                if key == "lcd" {
                    info["preview"] = Value::Null;
                }
                if let Some((field, data)) = receipt.body {
                    info[field] = Value::String((*data).clone());
                }
            }
            result[key] = info;
        }
        result
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::{LcdFrame, MatrixOptions};
    #[test]
    fn receipts_only_follow_success_and_remain_target_specific() {
        let mut h = History::default();
        let first = h.snapshot("a").json(false, Value::Null, false);
        assert_eq!(first["readback"], false);
        assert!(first["matrix"].is_null());
        for boot in [false, true] {
            let u = Upload::Matrix(
                Arc::new(vec![vec![[255, 128, 0]; 315]; 261]),
                MatrixOptions {
                    boot,
                    brightness: 50,
                    speed: 100,
                },
            );
            let key = target(&u);
            let generation = h.begin("a", key);
            h.finish("a", key, generation, Some(Receipt::display(&u)));
        }
        let u = Upload::Lcd(
            Arc::new(vec![LcdFrame {
                image: image::RgbImage::new(240, 135),
                delay_ms: 100,
            }]),
            1,
        );
        let generation = h.begin("a", target(&u));
        h.finish("a", target(&u), generation, Some(Receipt::display(&u)));
        let r = h.snapshot("a").json(true, Value::Null, false);
        assert_eq!(r["demo"], true);
        assert_eq!(r["boot"]["frames"], 200);
        assert_eq!(r["matrix"]["frames"], 260);
        assert_eq!(r["matrix"]["interval_ms"], 20);
        assert_eq!(
            &B64.decode(r["matrix"]["pixels"].as_str().unwrap()).unwrap()[..3],
            &[127, 63, 0]
        );
        assert!(
            r["lcd"]["preview"]
                .as_str()
                .unwrap()
                .starts_with("data:image/gif;")
        );
        let failed = h.begin("a", "boot");
        h.finish("a", "boot", failed, None);
        let r = h.snapshot("a").json(true, Value::Null, true);
        assert!(r["boot"].is_null());
        assert!(r["matrix"]["at_ms"].is_number());
        assert!(r["matrix"].get("pixels").is_none());
        assert!(r["lcd"].get("preview").is_none());
        assert!(h.snapshot("other").json(true, Value::Null, false)["lcd"].is_null());
    }
    #[test]
    fn changes_invalidate_history_and_block_late_results() {
        let mut h = History::default();
        let g = h.begin("a", "lighting");
        h.finish(
            "a",
            "lighting",
            g,
            Some(Receipt::lighting(json!({"effect":1}))),
        );
        h.observe("a", &json!({"connection":"wired","linked":true}));
        h.observe("a", &json!({"busy":true}));
        assert!(h.snapshot("a").json(false, Value::Null, true)["lighting"].is_object());
        h.observe("a", &json!({"connection":"dongle","linked":true}));
        h.begin("a", "lighting");
        h.finish(
            "a",
            "lighting",
            g,
            Some(Receipt::lighting(json!({"effect":2}))),
        );
        assert!(h.snapshot("a").json(false, Value::Null, true)["lighting"].is_null());
        let g = h.begin("a", "lighting");
        h.observe("a", &json!({"linked":false}));
        h.finish("a", "lighting", g, Some(Receipt::lighting(json!({}))));
        assert!(h.snapshot("a").json(false, Value::Null, true)["lighting"].is_null());
    }
}
