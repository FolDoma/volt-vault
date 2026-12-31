import type { ThemeId } from '../types/drink';

export interface ThemeTokenSet {
  bg: string;
  stops: string[];
  accent: string;
  text: string;
  warn: string;
  light: boolean;
}

export const THEME_TOKENS: Record<ThemeId, ThemeTokenSet> = {
  'og-green': {
    bg: '#000000',
    stops: ['#050507', '#181A1E', '#0B0D10'],
    accent: '#95D600',
    text: '#F5F5F7',
    warn: '#FF9F0A',
    light: false
  },
  'hell-red': {
    bg: '#070506',
    stops: ['#0A0607', '#26080B', '#090506'],
    accent: '#E30613',
    text: '#FAF5F6',
    warn: '#FF9F0A',
    light: false
  },
  'redbull-racing': {
    bg: '#050814',
    stops: ['#050814', '#0F1B3D', '#070B1C'],
    accent: '#3B82F6',
    text: '#F8FAFC',
    warn: '#FACC15',
    light: false
  },
  'ultra-frost': {
    bg: '#F4F5F7',
    stops: ['#E8EEF5', '#F8FAFC', '#E2E8F0'],
    accent: '#0284C7',
    text: '#0B0D12',
    warn: '#B45309',
    light: true
  },
  'mango-loco': {
    bg: '#060712',
    stops: ['#060712', '#121836', '#090D1F'],
    accent: '#22D3EE',
    text: '#F8FAFC',
    warn: '#F59E0B',
    light: false
  },
  'pipeline-pink': {
    bg: '#0D070B',
    stops: ['#12080E', '#2A121E', '#0D070B'],
    accent: '#FB7185',
    text: '#FDF4F6',
    warn: '#FBBF24',
    light: false
  },
  'ultra-violet': {
    bg: '#080612',
    stops: ['#0B0719', '#22143B', '#080612'],
    accent: '#C084FC',
    text: '#F7F4FE',
    warn: '#FBBF24',
    light: false
  },
  'stealth-cyan': {
    bg: '#090B09',
    stops: ['#090B09', '#192214', '#0B0F0B'],
    accent: '#B4F000',
    text: '#F4F7F2',
    warn: '#FF9F0A',
    light: false
  }
};
