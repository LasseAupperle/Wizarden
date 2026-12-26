import { afterEach, describe, expect, it } from 'vitest';
import { storage } from './storage.js';

afterEach(() => localStorage.clear());

describe('storage (persistence §18)', () => {
  it('defaults settings to dark + english + sound on', () => {
    expect(storage.getSettings()).toEqual({
      sound: true,
      animations: true,
      theme: 'dark',
      look: 'bookplate',
      language: 'en',
    });
  });

  it('persists and reloads settings', () => {
    storage.setSettings({
      sound: false,
      animations: true,
      theme: 'light',
      look: 'runestone',
      language: 'nl',
    });
    expect(storage.getSettings()).toEqual({
      sound: false,
      animations: true,
      theme: 'light',
      look: 'runestone',
      language: 'nl',
    });
  });

  it('gives players from before the looks existed the default look', () => {
    localStorage.setItem('wizarden.settings', JSON.stringify({ theme: 'light', language: 'de' }));
    expect(storage.getSettings()).toMatchObject({
      theme: 'light',
      language: 'de',
      look: 'bookplate',
    });
  });

  it('persists name and session, and clears the session', () => {
    storage.setName('Lasse');
    storage.setSession({ token: 'tok', roomCode: 'ABCD' });
    expect(storage.getName()).toBe('Lasse');
    expect(storage.getSession()).toEqual({ token: 'tok', roomCode: 'ABCD' });
    storage.clearSession();
    expect(storage.getSession()).toBeNull();
    expect(storage.getName()).toBe('Lasse'); // name survives a session clear
  });
});
