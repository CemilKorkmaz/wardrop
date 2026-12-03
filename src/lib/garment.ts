import { decode as decodeBase64 } from 'base64-arraybuffer';
import * as FileSystem from 'expo-file-system/legacy';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { isTryOnAvailable, segmentGarment } from 'wardrop-tryon';
import type { Category } from '../types';
import { segmentGarmentFromJpegBase64, type GarmentSegmentation } from './garmentCore';

export interface GarmentImage extends GarmentSegmentation {
  mimeType: 'image/png';
}

function extensionFor(uri: string) {
  const clean = uri.split('?')[0].toLowerCase();
  if (clean.endsWith('.png')) return 'png';
  if (clean.endsWith('.webp')) return 'webp';
  return 'jpg';
}

function dataUriParts(uri: string) {
  const match = uri.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

function pngHasAlpha(base64: string) {
  try {
    const bytes = new Uint8Array(decodeBase64(base64.slice(0, 96)));
    return bytes.length > 25 && (bytes[25] === 6 || bytes[25] === 4);
  } catch {
    return false;
  }
}

async function localSourceUri(uri: string) {
  const data = dataUriParts(uri);
  if (data) {
    const extension = data.mimeType.includes('png') ? 'png' : 'jpg';
    const target = `${FileSystem.cacheDirectory}wardrop-source-${Date.now()}.${extension}`;
    await FileSystem.writeAsStringAsync(target, data.base64, { encoding: 'base64' });
    return target;
  }
  if (/^https?:\/\//i.test(uri)) {
    const target = `${FileSystem.cacheDirectory}wardrop-source-${Date.now()}.${extensionFor(uri)}`;
    const downloaded = await FileSystem.downloadAsync(uri, target);
    return downloaded.uri;
  }
  return uri;
}

/**
 * Ürün fotoğrafındaki arka planı ve mümkünse mankeni ayıklayıp
 * avatar üzerinde kullanılabilecek şeffaf bir PNG üretir.
 * Ayıklama güvenli değilse null döner; çağıran taraf orijinali kullanabilir.
 */
export async function extractGarmentImage(uri: string, category: Category): Promise<GarmentImage | null> {
  const data = dataUriParts(uri);
  if (data?.mimeType === 'image/png' && pngHasAlpha(data.base64)) {
    return {
      base64: data.base64,
      dataUri: uri,
      width: 0,
      height: 0,
      coverage: 1,
      mimeType: 'image/png',
    };
  }

  if (isTryOnAvailable) {
    try {
      const native = await segmentGarment(uri, category);
      const nativeBase64 = await FileSystem.readAsStringAsync(native.uri, { encoding: 'base64' });
      return {
        dataUri: `data:image/png;base64,${nativeBase64}`,
        base64: nativeBase64,
        width: 0,
        height: 0,
        coverage: 1,
        mimeType: 'image/png',
      };
    } catch {
      // Cihaz üzerindeki model başarısız olursa aşağıdaki güvenli yedeği kullan.
    }
  }

  const sourceUri = await localSourceUri(uri);
  const prepared = await manipulateAsync(
    sourceUri,
    [{ resize: { width: 512 } }],
    { compress: 1, format: SaveFormat.JPEG, base64: true },
  );
  if (!prepared.base64) return null;
  const segmented = segmentGarmentFromJpegBase64(prepared.base64, category);
  if (!segmented) return null;
  return { ...segmented, mimeType: 'image/png' };
}