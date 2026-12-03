import { requireNativeModule } from 'expo';

export type TryOnGender = 'female' | 'male';
export type TryOnCategory = 'top' | 'bottom' | 'dress' | 'outerwear' | 'shoes' | 'bag' | 'accessory';
export type TryOnView = 'front' | 'back';

export interface TryOnGarment {
  uri: string;
  category: TryOnCategory;
}

export interface TryOnResult {
  uri: string;
  maskUri?: string;
  width: number;
  height: number;
  garments: number;
  durationMs: number;
}

interface WardropTryOnNative {
  isAvailable(): boolean;
  composeOutfit(options: {
    mannequinUri: string;
    garments: TryOnGarment[];
    gender: TryOnGender;
    view: TryOnView;
  }): Promise<TryOnResult>;
  segmentGarment(options: { uri: string; category: TryOnCategory }): Promise<{ uri: string; maskUri: string }>;
}

let native: WardropTryOnNative | null = null;
try {
  native = requireNativeModule<WardropTryOnNative>('WardropTryOn');
} catch {
  native = null;
}

export const isTryOnAvailable = !!native?.isAvailable?.();

export async function composeOutfit(options: {
  mannequinUri: string;
  garments: TryOnGarment[];
  gender: TryOnGender;
  view?: TryOnView;
}): Promise<TryOnResult> {
  if (!native) {
    throw new Error('2D giydirme yalnızca Wardrop geliştirme sürümünde çalışır. Expo Go yerine development build kullan.');
  }
  return native.composeOutfit({ ...options, view: options.view ?? 'front' });
}

export async function segmentGarment(uri: string, category: TryOnCategory) {
  if (!native) throw new Error('Cihaz üzerinde giysi segmentasyonu kullanılamıyor.');
  return native.segmentGarment({ uri, category });
}
