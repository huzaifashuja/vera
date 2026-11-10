import { File, Paths } from 'expo-file-system';

import type { StoredItem } from '../../modules/accessibility-reader';

// Captured items live in the native database (they survive the app being swiped away).
// This file only keeps the last few debug thumbnails and writes JSONL exports for sharing.

const EXPORT_NAME = 'sukoon-items.jsonl';
const THUMB_PREFIX = 'sukoon-thumb-';
const THUMB_COUNT = 5;

function getThumbFile(index: number): File {
  return new File(Paths.document, `${THUMB_PREFIX}${index}.jpg`);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Keeps the newest THUMB_COUNT thumbnails, whether or not OCR found text. */
export async function saveThumbnail(thumbBase64: string | null | undefined): Promise<void> {
  if (!thumbBase64) return;
  for (let i = THUMB_COUNT - 2; i >= 0; i -= 1) {
    const current = getThumbFile(i);
    if (!current.exists) continue;
    const bytes = await current.bytes();
    const next = getThumbFile(i + 1);
    if (next.exists) next.delete();
    next.create();
    await next.write(bytes);
  }

  const newest = getThumbFile(0);
  if (newest.exists) newest.delete();
  newest.create();
  await newest.write(base64ToBytes(thumbBase64));
}

export async function exportItemsJsonl(items: StoredItem[]): Promise<string> {
  const out = new File(Paths.cache, EXPORT_NAME);
  if (out.exists) out.delete();
  out.create();
  await out.write(items.map((item) => JSON.stringify(item)).join('\n') + '\n');
  return out.uri;
}

export function clearThumbnails(): void {
  for (let i = 0; i < THUMB_COUNT; i += 1) {
    const thumb = getThumbFile(i);
    if (thumb.exists) thumb.delete();
  }
}

export function getThumbnailUris(): string[] {
  const uris: string[] = [];
  for (let i = 0; i < THUMB_COUNT; i += 1) {
    const thumb = getThumbFile(i);
    if (thumb.exists) uris.push(thumb.uri);
  }
  return uris;
}

export async function createThumbnailsZip(): Promise<string | null> {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  let added = 0;

  for (let i = 0; i < THUMB_COUNT; i += 1) {
    const thumb = getThumbFile(i);
    if (!thumb.exists) continue;
    zip.file(`${THUMB_PREFIX}${i}.jpg`, await thumb.bytes());
    added += 1;
  }
  if (added === 0) return null;

  const zipBytes = await zip.generateAsync({ type: 'uint8array' });
  const out = new File(Paths.cache, 'sukoon-thumbs.zip');
  if (out.exists) out.delete();
  out.create();
  await out.write(zipBytes);
  return out.uri;
}
