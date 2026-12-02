export interface ProductResult {
  name?: string;
  brand?: string;
  imageUrl?: string;
  barcode?: string;
  sourceUrl?: string;
}

function firstMatch(html: string, patterns: RegExp[]) {
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return match[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();
  }
  return undefined;
}

export async function productFromUrl(url: string): Promise<ProductResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': 'Mozilla/5.0 Wardrop/1.0' } });
    const html = await response.text();
    const name = firstMatch(html, [
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i,
      /<title[^>]*>([^<]+)/i,
    ]);
    const imageUrl = firstMatch(html, [
      /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
    ]);
    return { name, imageUrl: imageUrl ? new URL(imageUrl, url).toString() : undefined, sourceUrl: url };
  } finally {
    clearTimeout(timer);
  }
}

// There is no universal fashion barcode database. UPCitemdb is a best-effort
// lookup; when it has no match the app falls back to manual entry.
export async function productFromBarcode(barcode: string): Promise<ProductResult | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(barcode)}`, {
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const json = await response.json();
    const item = json?.items?.[0];
    if (!item) return null;
    return {
      name: item.title || undefined,
      brand: item.brand || undefined,
      imageUrl: item.images?.[0] || undefined,
      barcode,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}