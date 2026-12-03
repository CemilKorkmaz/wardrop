import { decode as decodeBase64, encode as encodeBase64 } from 'base64-arraybuffer';
import { zlibSync } from 'fflate';
import { decode as decodeJpeg } from 'jpeg-js';
import type { Category } from '../types';

export interface GarmentSegmentation {
  base64: string;
  dataUri: string;
  width: number;
  height: number;
  coverage: number;
}

type Rect = { x: number; y: number; width: number; height: number };

const MAX_OUTPUT_SIZE = 384;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function colorDistanceSq(data: Uint8Array, offset: number, color: [number, number, number]) {
  const dr = data[offset] - color[0];
  const dg = data[offset + 1] - color[1];
  const db = data[offset + 2] - color[2];
  return dr * dr + dg * dg + db * db;
}

function dominantColor(data: Uint8Array, indices: number[]): [number, number, number] | null {
  if (!indices.length) return null;
  const bins = new Map<number, { count: number; r: number; g: number; b: number }>();
  for (const index of indices) {
    const offset = index * 4;
    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bin = bins.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bin.count += 1;
    bin.r += r;
    bin.g += g;
    bin.b += b;
    bins.set(key, bin);
  }
  let best: { count: number; r: number; g: number; b: number } | null = null;
  for (const bin of bins.values()) {
    if (!best || bin.count > best.count) best = bin;
  }
  if (!best) return null;
  const selected = best as { count: number; r: number; g: number; b: number };
  return [Math.round(selected.r / selected.count), Math.round(selected.g / selected.count), Math.round(selected.b / selected.count)];
}

function isSkin(r: number, g: number, b: number) {
  if (r < 55 || g < 25 || b < 15 || r <= b) return false;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173;
}

function cropForCategory(box: Rect, category: Category): Rect {
  const { x, y, width, height } = box;
  const make = (top: number, bottom: number, inset = 0.03): Rect => ({
    x: Math.max(0, Math.round(x + width * inset)),
    y: Math.max(0, Math.round(y + height * top)),
    width: Math.max(1, Math.round(width * (1 - inset * 2))),
    height: Math.max(1, Math.round(height * (bottom - top))),
  });
  switch (category) {
    case 'top':
      return make(0.12, 0.53);
    case 'bottom':
      return make(0.4, 0.96);
    case 'dress':
      return make(0.1, 0.88);
    case 'outerwear':
      return make(0.09, 0.6);
    case 'shoes':
      return make(0.78, 1, 0.08);
    case 'bag':
      return make(0.2, 0.85, 0.08);
    default:
      return box;
  }
}

function seedRegionForCategory(box: Rect, category: Category): Rect {
  const make = (x: number, y: number, width: number, height: number): Rect => ({
    x: Math.round(box.x + box.width * x),
    y: Math.round(box.y + box.height * y),
    width: Math.max(1, Math.round(box.width * width)),
    height: Math.max(1, Math.round(box.height * height)),
  });
  switch (category) {
    case 'top':
    case 'outerwear':
      return make(0.28, 0.2, 0.44, 0.35);
    case 'bottom':
      return make(0.25, 0.1, 0.5, 0.35);
    case 'dress':
      return make(0.28, 0.16, 0.44, 0.32);
    case 'shoes':
      return make(0.2, 0.35, 0.6, 0.4);
    default:
      return make(0.3, 0.3, 0.4, 0.4);
  }
}

function removeSmallComponents(alpha: Uint8Array, width: number, height: number) {
  const visited = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  const components: { pixels: number[]; area: number }[] = [];

  for (let start = 0; start < alpha.length; start += 1) {
    if (alpha[start] === 0 || visited[start]) continue;
    let top = 0;
    stack[top++] = start;
    visited[start] = 1;
    const pixels: number[] = [];
    while (top > 0) {
      const index = stack[--top];
      pixels.push(index);
      const x = index % width;
      const y = (index / width) | 0;
      const neighbors = [
        x > 0 ? index - 1 : -1,
        x + 1 < width ? index + 1 : -1,
        y > 0 ? index - width : -1,
        y + 1 < height ? index + width : -1,
      ];
      for (const next of neighbors) {
        if (next >= 0 && !visited[next] && alpha[next] > 0) {
          visited[next] = 1;
          stack[top++] = next;
        }
      }
    }
    components.push({ pixels, area: pixels.length });
  }

  if (!components.length) return alpha;
  const largest = components.reduce((max, component) => Math.max(max, component.area), 0);
  const minimum = Math.max(24, Math.round(largest * 0.025));
  for (const component of components) {
    if (component.area >= minimum) continue;
    for (const index of component.pixels) alpha[index] = 0;
  }
  return alpha;
}

function softenAlphaEdges(alpha: Uint8Array, width: number, height: number) {
  const source = alpha.slice();
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      if (source[index] === 0) continue;
      let empty = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (!dx && !dy) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height || source[ny * width + nx] === 0) empty += 1;
        }
      }
      if (empty) alpha[index] = Math.max(72, 255 - empty * 26);
    }
  }
  return alpha;
}

function alphaBounds(alpha: Uint8Array, width: number, height: number): Rect | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (alpha[y * width + x] === 0) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

function resizeRgba(source: Uint8Array, width: number, height: number, targetWidth: number, targetHeight: number) {
  const output = new Uint8Array(targetWidth * targetHeight * 4);
  for (let y = 0; y < targetHeight; y += 1) {
    const sourceY = Math.min(height - 1, Math.floor((y / targetHeight) * height));
    for (let x = 0; x < targetWidth; x += 1) {
      const sourceX = Math.min(width - 1, Math.floor((x / targetWidth) * width));
      const from = (sourceY * width + sourceX) * 4;
      const to = (y * targetWidth + x) * 4;
      output[to] = source[from];
      output[to + 1] = source[from + 1];
      output[to + 2] = source[from + 2];
      output[to + 3] = source[from + 3];
    }
  }
  return output;
}

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeUint32(value: number) {
  return new Uint8Array([(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255]);
}

function pngChunk(type: string, data: Uint8Array) {
  const typeBytes = new Uint8Array(type.length);
  for (let i = 0; i < type.length; i += 1) typeBytes[i] = type.charCodeAt(i);
  const crcInput = new Uint8Array(typeBytes.length + data.length);
  crcInput.set(typeBytes, 0);
  crcInput.set(data, typeBytes.length);
  const crc = writeUint32(crc32(crcInput));
  const chunk = new Uint8Array(4 + typeBytes.length + data.length + 4);
  chunk.set(writeUint32(data.length), 0);
  chunk.set(typeBytes, 4);
  chunk.set(data, 4 + typeBytes.length);
  chunk.set(crc, chunk.length - 4);
  return chunk;
}

function encodePng(width: number, height: number, rgba: Uint8Array) {
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = new Uint8Array(13);
  ihdr.set(writeUint32(width), 0);
  ihdr.set(writeUint32(height), 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (stride + 1);
    raw[row] = 0;
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), row + 1);
  }
  const compressed = zlibSync(raw, { level: 6 });
  const chunks = [signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', compressed), pngChunk('IEND', new Uint8Array())];
  const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const png = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    png.set(chunk, offset);
    offset += chunk.length;
  }
  return png;
}

function segmentPixels(data: Uint8Array, width: number, height: number, category: Category): GarmentSegmentation | null {
  const borderIndices: number[] = [];
  const borderStep = Math.max(1, Math.floor(Math.min(width, height) / 128));
  for (let x = 0; x < width; x += borderStep) {
    borderIndices.push(x, (height - 1) * width + x);
  }
  for (let y = 0; y < height; y += borderStep) {
    borderIndices.push(y * width, y * width + width - 1);
  }
  const background = dominantColor(data, borderIndices);
  if (!background) return null;

  let borderDistance = 0;
  for (const index of borderIndices) borderDistance += Math.sqrt(colorDistanceSq(data, index * 4, background));
  const threshold = clamp(20 + (borderDistance / borderIndices.length) * 1.6, 22, 68);
  const thresholdSq = threshold * threshold;

  const isBackground = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  let stackTop = 0;
  const pushIfBackground = (index: number) => {
    if (isBackground[index]) return;
    if (colorDistanceSq(data, index * 4, background) > thresholdSq) return;
    isBackground[index] = 1;
    stack[stackTop++] = index;
  };
  for (const index of borderIndices) pushIfBackground(index);
  while (stackTop > 0) {
    const index = stack[--stackTop];
    const x = index % width;
    const y = (index / width) | 0;
    if (x > 0) pushIfBackground(index - 1);
    if (x + 1 < width) pushIfBackground(index + 1);
    if (y > 0) pushIfBackground(index - width);
    if (y + 1 < height) pushIfBackground(index + width);
  }

  const alpha = new Uint8Array(width * height);
  let foregroundCount = 0;
  for (let i = 0; i < alpha.length; i += 1) {
    if (!isBackground[i]) {
      alpha[i] = 255;
      foregroundCount += 1;
    }
  }
  const backgroundRatio = 1 - foregroundCount / alpha.length;
  if (backgroundRatio < 0.025 || backgroundRatio > 0.985) return null;

  const initialBox = alphaBounds(alpha, width, height);
  if (!initialBox) return null;

  let skinCount = 0;
  let upperSkinCount = 0;
  let upperForeground = 0;
  for (let y = initialBox.y; y < initialBox.y + initialBox.height; y += 1) {
    for (let x = initialBox.x; x < initialBox.x + initialBox.width; x += 1) {
      const index = y * width + x;
      if (alpha[index] === 0) continue;
      const offset = index * 4;
      const skin = isSkin(data[offset], data[offset + 1], data[offset + 2]);
      if (skin) skinCount += 1;
      if (y < initialBox.y + initialBox.height * 0.45) {
        upperForeground += 1;
        if (skin) upperSkinCount += 1;
      }
    }
  }
  const isModel = initialBox.height > initialBox.width * 1.12 && skinCount / Math.max(1, foregroundCount) > 0.008 && upperSkinCount / Math.max(1, upperForeground) > 0.006;

  if (isModel && category !== 'bag' && category !== 'accessory') {
    const region = cropForCategory(initialBox, category);
    const seedRegion = seedRegionForCategory(region, category);
    const seedIndices: number[] = [];
    for (let y = seedRegion.y; y < Math.min(height, seedRegion.y + seedRegion.height); y += 1) {
      for (let x = seedRegion.x; x < Math.min(width, seedRegion.x + seedRegion.width); x += 1) {
        const index = y * width + x;
        if (alpha[index] === 0) continue;
        const offset = index * 4;
        if (isSkin(data[offset], data[offset + 1], data[offset + 2])) continue;
        seedIndices.push(index);
      }
    }
    const garmentColor = dominantColor(data, seedIndices);
    const colorThreshold = category === 'bottom' ? 105 : 95;
    const colorThresholdSq = colorThreshold * colorThreshold;
    let colorMatches = 0;
    const regionArea = region.width * region.height;

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = y * width + x;
        if (alpha[index] === 0) continue;
        const inside =
          x >= region.x && x < region.x + region.width &&
          y >= region.y && y < region.y + region.height;
        if (!inside) {
          alpha[index] = 0;
          continue;
        }
        const offset = index * 4;
        const r = data[offset];
        const g = data[offset + 1];
        const b = data[offset + 2];
        if (isSkin(r, g, b)) {
          alpha[index] = 0;
          continue;
        }
        if (garmentColor) {
          if (colorDistanceSq(data, offset, garmentColor) <= colorThresholdSq) {
            colorMatches += 1;
          } else {
            alpha[index] = 0;
          }
        }
      }
    }
    if (garmentColor && colorMatches < regionArea * 0.035) {
      // Renk maskesi kıyafeti kaçırdıysa ten ve arka plan temizliğine geri dön.
      for (let y = region.y; y < Math.min(height, region.y + region.height); y += 1) {
        for (let x = region.x; x < Math.min(width, region.x + region.width); x += 1) {
          const index = y * width + x;
          if (isBackground[index]) continue;
          const offset = index * 4;
          if (isSkin(data[offset], data[offset + 1], data[offset + 2])) continue;
          alpha[index] = 255;
        }
      }
    }
  }

  removeSmallComponents(alpha, width, height);
  softenAlphaEdges(alpha, width, height);
  const bounds = alphaBounds(alpha, width, height);
  if (!bounds) return null;
  const padding = Math.max(2, Math.round(Math.max(bounds.width, bounds.height) * 0.025));
  const crop: Rect = {
    x: Math.max(0, bounds.x - padding),
    y: Math.max(0, bounds.y - padding),
    width: Math.min(width - Math.max(0, bounds.x - padding), bounds.width + padding * 2),
    height: Math.min(height - Math.max(0, bounds.y - padding), bounds.height + padding * 2),
  };

  const cropped = new Uint8Array(crop.width * crop.height * 4);
  let visible = 0;
  for (let y = 0; y < crop.height; y += 1) {
    for (let x = 0; x < crop.width; x += 1) {
      const source = ((crop.y + y) * width + crop.x + x) * 4;
      const target = (y * crop.width + x) * 4;
      cropped[target] = data[source];
      cropped[target + 1] = data[source + 1];
      cropped[target + 2] = data[source + 2];
      cropped[target + 3] = alpha[(crop.y + y) * width + crop.x + x];
      if (cropped[target + 3] > 0) visible += 1;
    }
  }
  const coverage = visible / (crop.width * crop.height);
  if (coverage < 0.025 || coverage > 0.985) return null;

  const scale = Math.min(1, MAX_OUTPUT_SIZE / Math.max(crop.width, crop.height));
  const outputWidth = Math.max(1, Math.round(crop.width * scale));
  const outputHeight = Math.max(1, Math.round(crop.height * scale));
  const resized = scale < 1 ? resizeRgba(cropped, crop.width, crop.height, outputWidth, outputHeight) : cropped;
  const png = encodePng(outputWidth, outputHeight, resized);
  const base64 = encodeBase64(png.buffer);
  return {
    base64,
    dataUri: `data:image/png;base64,${base64}`,
    width: outputWidth,
    height: outputHeight,
    coverage,
  };
}

export function segmentGarmentFromJpegBase64(base64: string, category: Category): GarmentSegmentation | null {
  const clean = base64.includes(',') ? base64.slice(base64.indexOf(',') + 1) : base64;
  const bytes = new Uint8Array(decodeBase64(clean));
  const decoded = decodeJpeg(bytes, {
    useTArray: true,
    formatAsRGBA: true,
    tolerantDecoding: true,
    maxResolutionInMP: 12,
    maxMemoryUsageInMB: 192,
  });
  return segmentPixels(decoded.data as Uint8Array, decoded.width, decoded.height, category);
}