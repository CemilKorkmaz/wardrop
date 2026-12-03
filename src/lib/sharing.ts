export const WARDROBE_SHARE_BASE_URL = 'https://tovonkgzgzmhbdbgneae.supabase.co/functions/v1/share-wardrobe';
export const APP_DOWNLOAD_URL = 'https://github.com/CemilKorkmaz/wardrop/releases/latest';

/** WhatsApp gibi uygulamaların tıklanabilir şekilde açabildiği HTTPS bağlantısı. */
export function wardrobeShareUrl(userId: string) {
  return `${WARDROBE_SHARE_BASE_URL}?u=${encodeURIComponent(userId)}`;
}

/** Kurulu uygulamada Expo Router'ın açacağı doğrudan bağlantı. */
export function wardrobeDeepLink(userId: string) {
  return `wardrop://friend/${encodeURIComponent(userId)}`;
}