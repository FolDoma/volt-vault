import React from 'react';
import type { DevDatasetMode } from '../data/worstCaseFixtures';

interface DevDataToggleProps {
  mode: DevDatasetMode;
  onChange: (mode: DevDatasetMode) => void;
}

const MODES: { id: DevDatasetMode; label: string }[] = [
  { id: 'real', label: 'Real' },
  { id: 'worst', label: 'Worst case' },
  { id: 'empty', label: 'Empty' },
  { id: 'one', label: 'One' }
];

/**
 * Dev-only dataset switcher (break-ui skill).
 * Plain neutral chrome, instant swap with zero animation, persists via ?data= URL param.
 * Never rendered in production builds (gated by import.meta.env.DEV in App.tsx).
 */
export const DevDataToggle: React.FC<DevDataToggleProps> = ({ mode, onChange }) => {
  return (
    <div
      role="region"
      aria-label="Dev dataset switcher"
      style={{
        position: 'fixed',
        top: 'calc(6px + env(safe-area-inset-top, 0px))',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        padding: 3,
        borderRadius: 999,
        background: 'rgba(20, 20, 22, 0.9)',
        border: '1px solid rgba(255,255,255,0.14)',
        fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
        fontSize: 11,
        lineHeight: 1
      }}
    >
      {MODES.map((m) => {
        const active = mode === m.id;
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => onChange(m.id)}
            style={{
              border: 0,
              borderRadius: 999,
              padding: '5px 9px',
              cursor: 'pointer',
              background: active ? '#ffffff' : 'transparent',
              color: active ? '#0a0a0c' : 'rgba(255,255,255,0.7)',
              fontWeight: active ? 600 : 500
            }}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
};
