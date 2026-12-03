import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { supabase } from './supabase';
import type { WardrobeItem } from '../types';

export async function prepareImage(uri: string) {
  const result = await manipulateAsync(
    uri,
    [{ resize: { width: 768 } }],
    { compress: 0.74, format: SaveFormat.JPEG, base64: true },
  );
  return {
    uri: result.uri,
    base64: result.base64 ?? '',
    dataUri: `data:image/jpeg;base64,${result.base64 ?? ''}`,
  };
}

export async function uploadWardrobeImage(
  userId: string,
  base64: string,
  mimeType: 'image/jpeg' | 'image/png' = 'image/jpeg',
  processed = false,
) {
  const extension = mimeType === 'image/png' ? 'png' : 'jpg';
  const marker = processed ? '.garment' : '';
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 9)}${marker}.${extension}`;
  const { error } = await supabase.storage.from('wardrobe').upload(path, decode(base64), {
    contentType: mimeType,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

export async function uploadProfileAvatar(userId: string, base64: string) {
  const path = `${userId}/avatar-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('avatars').upload(path, decode(base64), {
    contentType: 'image/jpeg',
    upsert: true,
  });
  if (error) throw error;
  const { data } = supabase.storage.from('avatars').getPublicUrl(path);
  return `${data.publicUrl}?v=${Date.now()}`;
}

export async function localBase64(uri: string) {
  return FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
}

export async function withSignedImageUrls<T extends WardrobeItem>(items: T[]): Promise<T[]> {
  const paths = items.map((item) => item.image_path).filter(Boolean) as string[];
  if (!paths.length) return items;
  const { data, error } = await supabase.storage.from('wardrobe').createSignedUrls(paths, 60 * 60 * 24 * 7);
  if (error || !data) return items;
  const urls = new Map<string, string>();
  data.forEach((entry) => {
    if (entry.path && entry.signedUrl) urls.set(entry.path, entry.signedUrl);
  });
  return items.map((item) => ({
    ...item,
    image_processed: item.image_processed || Boolean(item.image_path?.includes('.garment.')),
    image_url: item.image_path
      ? urls.get(item.image_path) ?? item.image_url
      : item.image_url ?? item.remote_image_url,
  }));
}

export async function withSignedLookUrls(items: import('../types').LookItem[]) {
  const paths = items.map((item) => item.image_path).filter(Boolean) as string[];
  if (!paths.length) return items;
  const { data } = await supabase.storage.from('wardrobe').createSignedUrls(paths, 60 * 60 * 24 * 7);
  const urls = new Map<string, string>();
  data?.forEach((entry) => {
    if (entry.path && entry.signedUrl) urls.set(entry.path, entry.signedUrl);
  });
  return items.map((item) => ({
    ...item,
    image_processed: item.image_processed || Boolean(item.image_path?.includes('.garment.')),
    image_url: item.image_path ? urls.get(item.image_path) ?? item.image_url : item.image_url,
  }));
}