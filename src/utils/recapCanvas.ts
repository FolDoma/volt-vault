import type {
  BrandDefinition,
  ConsumptionLog,
  DrinkCatalogItem,
  RarityTier
} from '../types/drink';
import { BRANDS } from '../data/brands';
import { computeStreak } from './progression';
import type { ThemeTokenSet } from './themeTokens';

export type RecapPeriod = 'month' | 'year';

export interface RecapBrandSlice {
  brand: BrandDefinition;
  count: number;
  pct: number;
}

export interface RecapSummary {
  period: RecapPeriod;
  periodTitle: string;
  fileSlug: string;
  totalCans: number;
  totalLiters: number;
  totalCaffeineMg: number;
  totalSugarG: number;
  longestStreak: number;
  topFlavor: { drink: DrinkCatalogItem; count: number } | null;
  rarestUnlock: { drink: DrinkCatalogItem; wasNew: boolean } | null;
  brandSplit: RecapBrandSlice[];
}

const RARITY_RANK: Record<RarityTier, number> = {
  Common: 1,
  Uncommon: 2,
  Rare: 3,
  Epic: 4,
  Legendary: 5
};

export function computeRecapSummary(
  period: RecapPeriod,
  logs: ConsumptionLog[],
  catalog: DrinkCatalogItem[],
  now = new Date()
): RecapSummary {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const yearPrefix = `${year}-`;

  const periodLogs = logs.filter((l) =>
    period === 'month' ? l.dateKey.startsWith(monthPrefix) : l.dateKey.startsWith(yearPrefix)
  );

  const periodTitle =
    period === 'month'
      ? now.toLocaleString('en-US', { month: 'long', year: 'numeric' })
      : `${year} Vault Recap`;

  const fileSlug = period === 'month' ? monthPrefix : String(year);

  const catalogMap = new Map<string, DrinkCatalogItem>();
  for (const d of catalog) catalogMap.set(d.id, d);

  let totalMl = 0;
  let totalCaffeineMg = 0;
  let totalSugarG = 0;
  const countByDrink = new Map<string, number>();
  const newUnlockIds = new Set<string>();
  const countByBrand = new Map<string, number>();

  for (const log of periodLogs) {
    const drink = catalogMap.get(log.drinkId);
    totalMl += drink?.volumeMl ?? 500;
    totalCaffeineMg += log.caffeineMg;
    totalSugarG += log.sugarG;
    countByDrink.set(log.drinkId, (countByDrink.get(log.drinkId) ?? 0) + 1);
    if (log.wasFirstUnlock) newUnlockIds.add(log.drinkId);
    if (drink) {
      countByBrand.set(drink.brand, (countByBrand.get(drink.brand) ?? 0) + 1);
    }
  }

  let topFlavor: { drink: DrinkCatalogItem; count: number } | null = null;
  for (const [drinkId, count] of countByDrink.entries()) {
    const drink = catalogMap.get(drinkId);
    if (!drink) continue;
    if (!topFlavor || count > topFlavor.count) {
      topFlavor = { drink, count };
    }
  }

  let rarestUnlock: { drink: DrinkCatalogItem; wasNew: boolean } | null = null;
  for (const drinkId of countByDrink.keys()) {
    const drink = catalogMap.get(drinkId);
    if (!drink) continue;
    const wasNew = newUnlockIds.has(drinkId);
    if (!rarestUnlock) {
      rarestUnlock = { drink, wasNew };
      continue;
    }
    const currRank = RARITY_RANK[drink.rarity];
    const bestRank = RARITY_RANK[rarestUnlock.drink.rarity];
    if (
      currRank > bestRank ||
      (currRank === bestRank && wasNew && !rarestUnlock.wasNew)
    ) {
      rarestUnlock = { drink, wasNew };
    }
  }

  const totalBrandCount = Array.from(countByBrand.values()).reduce((a, b) => a + b, 0);
  const brandSplit: RecapBrandSlice[] = BRANDS.map((brand) => {
    const count = countByBrand.get(brand.id) ?? 0;
    return {
      brand,
      count,
      pct: totalBrandCount > 0 ? Math.round((count / totalBrandCount) * 100) : 0
    };
  })
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count);

  const { longestStreak } = computeStreak(periodLogs);

  return {
    period,
    periodTitle,
    fileSlug,
    totalCans: periodLogs.length,
    totalLiters: totalMl / 1000,
    totalCaffeineMg,
    totalSugarG,
    longestStreak,
    topFlavor,
    rarestUnlock,
    brandSplit
  };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

/**
 * Pure 2D high-DPI Canvas renderer (1080×1350, 4:5 portrait) for Android WebView reliability.
 * Uses only local same-origin PNG can assets so canvas export never taints.
 */
export async function renderRecapToBlob(
  summary: RecapSummary,
  theme: ThemeTokenSet
): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const isLight = theme.light;
  const accent = summary.topFlavor?.drink.palette.accent ?? theme.accent;
  const textPrimary = isLight ? '#0F172A' : '#F5F5F7';
  const textMuted = isLight ? 'rgba(15,23,42,0.58)' : 'rgba(245,245,247,0.58)';
  const cardBg = isLight ? 'rgba(255,255,255,0.78)' : 'rgba(255,255,255,0.055)';
  const cardBorder = isLight ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.11)';

  // 1. Base surface gradient
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, theme.stops[0] ?? theme.bg);
  bgGrad.addColorStop(0.5, theme.stops[1] ?? theme.bg);
  bgGrad.addColorStop(1, theme.stops[2] ?? theme.bg);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Dynamic flavor ambient glow
  const glow = ctx.createRadialGradient(W * 0.78, H * 0.22, 20, W * 0.78, H * 0.22, 540);
  glow.addColorStop(0, isLight ? `${accent}36` : `${accent}42`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // 3. Hairline outer frame
  drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 52);
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  const padX = 92;

  // 4. Header
  ctx.fillStyle = accent;
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('VOLTVAULT RECAP', padX, 134);

  ctx.fillStyle = textPrimary;
  ctx.font = '800 62px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateText(ctx, summary.periodTitle, W - padX * 2), padX, 206);

  // 5. Hero Top Flavor Panel
  const heroY = 252;
  const heroH = 344;
  drawRoundedRect(ctx, padX, heroY, W - padX * 2, heroH, 36);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  if (summary.topFlavor) {
    const canImg = await loadImage(summary.topFlavor.drink.imageUrl);
    // Soft spotlight behind can
    const canGlow = ctx.createRadialGradient(padX + 145, heroY + heroH / 2, 10, padX + 145, heroY + heroH / 2, 145);
    canGlow.addColorStop(0, `${accent}45`);
    canGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = canGlow;
    ctx.fillRect(padX, heroY, 290, heroH);

    if (canImg) {
      const targetH = 264;
      const aspect = canImg.naturalWidth / Math.max(canImg.naturalHeight, 1);
      const targetW = Math.min(200, targetH * aspect);
      const drawX = padX + 145 - targetW / 2;
      const drawY = heroY + (heroH - targetH) / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 16;
      ctx.drawImage(canImg, drawX, drawY, targetW, targetH);
      ctx.restore();
    }

    const infoX = padX + 296;
    const infoW = W - padX - infoX - 36;
    ctx.fillStyle = accent;
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.fillText('TOP FLAVOR', infoX, heroY + 96);

    ctx.fillStyle = textPrimary;
    ctx.font = '800 44px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(ctx, summary.topFlavor.drink.name, infoW), infoX, heroY + 154);

    ctx.fillStyle = textMuted;
    ctx.font = '600 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `${summary.topFlavor.drink.series} · ${summary.topFlavor.drink.rarity}`,
      infoX,
      heroY + 200
    );

    // Count pill
    const pillText = `${summary.topFlavor.count}× logged`;
    ctx.font = '700 24px system-ui, -apple-system, sans-serif';
    const pillW = ctx.measureText(pillText).width + 44;
    drawRoundedRect(ctx, infoX, heroY + 234, pillW, 54, 27);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.fillStyle = '#09090B';
    ctx.fillText(pillText, infoX + 22, heroY + 269);
  } else {
    ctx.fillStyle = textMuted;
    ctx.font = '600 30px system-ui, -apple-system, sans-serif';
    ctx.fillText('No cans logged in this period yet.', padX + 44, heroY + heroH / 2 + 10);
  }

  // 6. 2×2 Metrics Grid
  const gridY = heroY + heroH + 28;
  const gap = 24;
  const tileW = (W - padX * 2 - gap) / 2;
  const tileH = 164;

  const metrics = [
    { label: 'TOTAL CANS', value: summary.totalCans.toLocaleString(), unit: summary.totalCans === 1 ? 'can' : 'cans' },
    { label: 'VOLUME', value: summary.totalLiters.toFixed(1), unit: 'liters' },
    { label: 'CAFFEINE', value: summary.totalCaffeineMg.toLocaleString(), unit: 'mg' },
    { label: 'SUGAR', value: summary.totalSugarG.toLocaleString(), unit: 'g' }
  ];

  metrics.forEach((m, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = padX + col * (tileW + gap);
    const y = gridY + row * (tileH + gap);

    drawRoundedRect(ctx, x, y, tileW, tileH, 30);
    ctx.fillStyle = cardBg;
    ctx.fill();
    ctx.strokeStyle = cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = textMuted;
    ctx.font = '700 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(m.label, x + 32, y + 50);

    ctx.fillStyle = textPrimary;
    ctx.font = '800 52px system-ui, -apple-system, sans-serif';
    ctx.fillText(m.value, x + 32, y + 118);
    const valW = ctx.measureText(m.value).width;

    ctx.fillStyle = textMuted;
    ctx.font = '600 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(m.unit, x + 44 + valW, y + 118);
  });

  // 7. Highlights Row (Longest Streak + Rarest Unlock)
  const hiY = gridY + (tileH + gap) * 2;
  const hiH = 128;

  // Streak card
  drawRoundedRect(ctx, padX, hiY, tileW, hiH, 28);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.strokeStyle = cardBorder;
  ctx.stroke();
  ctx.fillStyle = textMuted;
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('LONGEST STREAK', padX + 32, hiY + 46);
  ctx.fillStyle = theme.warn;
  ctx.font = '800 38px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${summary.longestStreak} ${summary.longestStreak === 1 ? 'day' : 'days'}`,
    padX + 32,
    hiY + 96
  );

  // Rarest unlock card
  const rX = padX + tileW + gap;
  drawRoundedRect(ctx, rX, hiY, tileW, hiH, 28);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.strokeStyle = cardBorder;
  ctx.stroke();
  ctx.fillStyle = textMuted;
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('RAREST UNLOCK', rX + 32, hiY + 46);
  ctx.fillStyle = textPrimary;
  ctx.font = '700 30px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    summary.rarestUnlock
      ? truncateText(ctx, summary.rarestUnlock.drink.name, tileW - 64)
      : '—',
    rX + 32,
    hiY + 94
  );

  // 8. Brand Split Bar
  const splitY = hiY + hiH + 34;
  ctx.fillStyle = textMuted;
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('BRAND SPLIT', padX, splitY);

  const barY = splitY + 20;
  const barW = W - padX * 2;
  const barH = 22;
  drawRoundedRect(ctx, padX, barY, barW, barH, 11);
  ctx.fillStyle = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.08)';
  ctx.fill();

  if (summary.brandSplit.length > 0) {
    ctx.save();
    drawRoundedRect(ctx, padX, barY, barW, barH, 11);
    ctx.clip();
    let curX = padX;
    for (const slice of summary.brandSplit) {
      const segW = (slice.count / Math.max(summary.totalCans, 1)) * barW;
      ctx.fillStyle = slice.brand.accentColor;
      ctx.fillRect(curX, barY, segW + 1, barH);
      curX += segW;
    }
    ctx.restore();

    // Legend
    let legX = padX;
    const legY = barY + 56;
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    for (const slice of summary.brandSplit) {
      ctx.fillStyle = slice.brand.accentColor;
      ctx.beginPath();
      ctx.arc(legX + 8, legY - 7, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = textPrimary;
      const label = `${slice.brand.shortName} ${slice.pct}%`;
      ctx.fillText(label, legX + 24, legY);
      legX += ctx.measureText(label).width + 52;
    }
  }

  // 9. Minimal Footer
  ctx.fillStyle = textMuted;
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('VOLTVAULT · ENERGY COLLECTION', padX, H - 84);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode recap PNG'));
      },
      'image/png',
      1.0
    );
  });
}

export async function shareOrSaveRecap(
  blob: Blob,
  filename: string,
  title: string
): Promise<'shared' | 'saved'> {
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
  };
  if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
      return 'shared';
    } catch (err) {
      // User dismissed share sheet — do not trigger duplicate download if AbortError
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}
