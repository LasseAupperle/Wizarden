import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SettingsPanel } from './SettingsPanel.js';
import { storage } from '../lib/storage.js';

afterEach(() => localStorage.clear());

describe('SettingsPanel', () => {
  it('switches the look and brightness for this player, right away and next time', () => {
    render(<SettingsPanel />);
    fireEvent.click(screen.getByRole('radio', { name: /rune stone/i }));
    fireEvent.click(screen.getByRole('radio', { name: /light/i }));
    expect(document.documentElement.dataset.look).toBe('runestone');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(storage.getSettings()).toMatchObject({ look: 'runestone', theme: 'light' });
  });
});
