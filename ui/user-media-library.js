// The desktop server picks a new port on each launch. Store original media in
// its app profile, not in origin-scoped storage or the volatile conversion cache.
// This module never calls a device endpoint. Reopening is a local edit only.
const endpoint = '/api/user-media';
const maxBytes = 12 * 1024 * 1024;
const maxFiles = 12;
const nameChars = 48;
const cleanName = value => String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f/\\]/g, ' ').trim().replace(/^\.{1,2}$/, '');
const excerpt = (text, length) => [...text].slice(0, length).join('').trim();

function filename(name) {
  const base = cleanName(String(name ?? '').split(/[\\/]/).pop()) || 'image';
  const ext = base.match(/\.(?:jpe?g|png|gif|webp|bmp)$/i)?.[0] || '';
  return ext ? excerpt(base.slice(0, -ext.length), 128 - ext.length) + ext : excerpt(base, 128);
}

function base64(file, failure) {
  // Let the browser encode the bytes, rather than expanding a large array into
  // function arguments or blocking the preview loop on a byte-by-byte encode.
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reader.onabort = () => reject(failure());
    reader.onload = () => {
      const data = String(reader.result).split(',', 2)[1];
      if (!data || data.length !== 4 * Math.ceil(file.size / 3)) reject(failure());
      else resolve(data);
    };
    reader.readAsDataURL(file);
  });
}

function decode(data, remaining, invalid) {
  if (typeof data !== 'string' || !data.length || data.length % 4 ||
      data.length > 4 * Math.ceil(remaining / 3)) throw invalid();
  let binary;
  try { binary = atob(data); } catch { throw invalid(); }
  if (!binary.length || binary.length > remaining) throw invalid();
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function imageType(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  const head = String.fromCharCode(...bytes.subarray(0, 12));
  if (head.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (head.startsWith('GIF87a') || head.startsWith('GIF89a')) return 'image/gif';
  if (head.startsWith('BM')) return 'image/bmp';
  if (head.startsWith('RIFF') && head.slice(8) === 'WEBP') return 'image/webp';
  return 'application/octet-stream';
}

export function createUserMediaLibrary(ctx) {
  const { t, api } = ctx;
  const invalid = () => Error(t('这份预设不完整，请重新导入。', 'This preset is incomplete. Import it again.'));
  const unavailable = () => Error(t('无法读取原图，请重新选择文件。', 'Cannot read the source image. Choose it again.'));
  const validKind = kind => kind === 'lcd' || kind === 'matrix';
  const validFit = (kind, fit) => fit === 'cover' || fit === 'contain' || (kind === 'matrix' && fit === 'grid');
  const validId = id => typeof id === 'string' && /^[0-9a-f]{16}$/.test(id);
  const validCount = (kind, n) => n >= 1 && n <= (kind === 'matrix' ? 1 : maxFiles);
  const validItem = item => validId(item?.id) && validKind(item.kind) && typeof item.name === 'string' && item.name.trim();
  const call = async body => {
    const result = await api(endpoint, body);
    if (!result || result.ok === false) throw Error(result?.error || t('无法打开本机预设库。', 'Cannot access the local preset library.'));
    return result;
  };

  async function list(kind) {
    if (kind !== undefined && !validKind(kind)) throw invalid();
    const { items } = await call();
    if (!Array.isArray(items)) throw invalid();
    return items.filter(item => validItem(item) && (kind === undefined || item.kind === kind));
  }

  async function save(kind, name, entries) {
    if (!validKind(kind) || !Array.isArray(entries) || !entries.length) throw invalid();
    if (!validCount(kind, entries.length)) {
      throw Error(kind === 'matrix'
        ? t('每份点阵预设只能选一个文件。', 'Choose one file per matrix preset.')
        : t('每份 LCD 预设最多保存 12 个文件。', 'Each LCD preset holds up to 12 files.'));
    }
    let total = 0;
    for (const entry of entries) {
      if (!(entry?.file instanceof Blob) || !entry.file.size) throw unavailable();
      if (!validFit(kind, entry.fit)) throw invalid();
      total += entry.file.size;
    }
    if (total > maxBytes) throw Error(t('每份预设最多保存 12 MiB，请缩小图片或减少文件。', 'Each preset holds up to 12 MiB. Use smaller or fewer files.'));
    const fallback = cleanName(filename(entries[0].file.name).replace(/\.[^.]+$/, ''));
    const label = excerpt(cleanName(name) || fallback || t('我的动画', 'My animation'), nameChars);
    const files = [];
    for (const { file, fit } of entries) {
      files.push({ name: filename(file.name), fit, data: await base64(file, unavailable) });
    }
    const { item } = await call({ op: 'save', kind, name: label, files });
    if (!validItem(item) || item.kind !== kind) throw invalid();
    return item;
  }

  async function load(id) {
    if (!validId(id)) throw invalid();
    const { item } = await call({ op: 'get', id });
    if (!validItem(item) || item.id !== id || !Array.isArray(item.files) ||
        !validCount(item.kind, item.files.length)) throw invalid();
    let remaining = maxBytes;
    const files = item.files.map(source => {
      if (!validFit(item.kind, source?.fit) || !source.name) throw invalid();
      const bytes = decode(source.data, remaining, invalid);
      remaining -= bytes.length;
      const file = new File([bytes], filename(source.name), { type: imageType(bytes) });
      return { file, fit: source.fit };
    });
    return { id, kind: item.kind, name: item.name, files };
  }

  async function remove(id) {
    if (!validId(id)) throw invalid();
    await call({ op: 'delete', id });
  }

  return { list, save, load, remove };
}
