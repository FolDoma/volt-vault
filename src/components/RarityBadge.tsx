import React from 'react';
import type { RarityTier } from '../types/drink';

const DARK_STYLES: Record<RarityTier, string> = {
  Common: 'bg-slate-500/25 text-slate-100 border-slate-400/40',
  Uncommon: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/45',
  Rare: 'bg-sky-500/25 text-sky-200 border-sky-400/45',
  Epic: 'bg-purple-500/25 text-purple-200 border-purple-400/45',
  Legendary: 'bg-amber-400/25 text-amber-200 border-amber-400/50'
};

const LIGHT_STYLES: Record<RarityTier, string> = {
  Common: 'bg-slate-200 text-slate-800 border-slate-300',
  Uncommon: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  Rare: 'bg-sky-100 text-sky-900 border-sky-300',
  Epic: 'bg-purple-100 text-purple-900 border-purple-300',
  Legendary: 'bg-amber-100 text-amber-900 border-amber-400'
};

export const RarityBadge: React.FC<{ rarity: RarityTier; light?: boolean }> = ({
  rarity,
  light = false
}) => (
  <span
    className={`inline-flex items-center rounded-full border px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider ${
      light ? LIGHT_STYLES[rarity] : DARK_STYLES[rarity]
    }`}
  >
    {rarity}
  </span>
);
