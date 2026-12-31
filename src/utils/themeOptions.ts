import type { ThemeId } from '../types/drink';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  subtitle: string;
  surface: string;
  accent: string;
  accent2: string;
  light?: boolean;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'og-green',
    name: 'Original Claw',
    subtitle: 'Obsidian · OLED black & acid-green',
    surface: '#0B0B0D',
    accent: '#95D600',
    accent2: '#3F6212'
  },
  {
    id: 'hell-red',
    name: 'HELL Red',
    subtitle: 'Inferno · Obsidian-charcoal & HELL crimson',
    surface: '#140A0C',
    accent: '#E30613',
    accent2: '#FF453A'
  },
  {
    id: 'redbull-racing',
    name: 'Red Bull Racing',
    subtitle: 'Cobalt · Midnight navy, silver & racing crimson',
    surface: '#0C1226',
    accent: '#3B82F6',
    accent2: '#E11D48'
  },
  {
    id: 'ultra-frost',
    name: 'Zero Ultra',
    subtitle: 'Alabaster Light · Matte white & icy chrome',
    surface: '#F3F5F8',
    accent: '#0284C7',
    accent2: '#94A3B8',
    light: true
  },
  {
    id: 'mango-loco',
    name: 'Mango Loco',
    subtitle: 'Midnight · Deep indigo, cyan & marigold',
    surface: '#0C1026',
    accent: '#22D3EE',
    accent2: '#F59E0B'
  },
  {
    id: 'pipeline-pink',
    name: 'Pipeline Punch',
    subtitle: 'Velvet · Charcoal-plum & coral-guava',
    surface: '#1A0E15',
    accent: '#FB7185',
    accent2: '#FDA4AF'
  },
  {
    id: 'ultra-violet',
    name: 'Ultra Violet',
    subtitle: 'Nebula · Obsidian-violet & electric lavender',
    surface: '#140E26',
    accent: '#C084FC',
    accent2: '#818CF8'
  },
  {
    id: 'stealth-cyan',
    name: 'Nitro Super Dry',
    subtitle: 'Volt · Dark graphite & hyper-lime',
    surface: '#131713',
    accent: '#B4F000',
    accent2: '#84CC16'
  }
];
