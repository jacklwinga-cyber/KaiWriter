import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { setStorageOwner } from '../idb';
import { readScoped, writeScoped, removeScoped } from '../scopedLocal';
import { normalizePrintSettings, defaultPrintSettings } from '../printDesign';
import { PrintDesignStudio } from '../../components/ui/PrintDesignStudio';
import { BusinessCardMaker } from '../../components/ui/BusinessCardMaker';
import { exportBackupAssets, prepareBackupAssets, CARD_DRAFT, PRINT_DRAFT } from '../backupAssets';

afterEach(() => { cleanup(); localStorage.clear(); setStorageOwner('guest'); });

describe('workspace-scoped studio drafts', () => {
  it('keeps the guest key unchanged and gives another workspace its own copy once', () => {
    localStorage.setItem('kaiwriter-business-card-v1', '{"name":"Device card"}');
    expect(readScoped('kaiwriter-business-card-v1', 'guest')).toBe('{"name":"Device card"}');
    // A signed-in workspace adopts the old device-wide value the first time, so nothing looks lost…
    expect(readScoped('kaiwriter-business-card-v1', 'cloud:a')).toBe('{"name":"Device card"}');
    // …and from then on its changes stay in that workspace.
    writeScoped('kaiwriter-business-card-v1', '{"name":"A card"}', 'cloud:a');
    expect(readScoped('kaiwriter-business-card-v1', 'guest')).toBe('{"name":"Device card"}');
    expect(readScoped('kaiwriter-business-card-v1', 'cloud:a')).toBe('{"name":"A card"}');
    // Clearing it does not bring the device value back.
    removeScoped('kaiwriter-business-card-v1', 'cloud:a');
    expect(readScoped('kaiwriter-business-card-v1', 'cloud:a')).toBeNull();
    // A second workspace that never had one starts from the device copy, not from workspace A.
    expect(readScoped('kaiwriter-business-card-v1', 'cloud:b')).toBe('{"name":"Device card"}');
  });

  it('business cards no longer leak between workspaces', () => {
    setStorageOwner('cloud:a');
    render(<BusinessCardMaker />);
    const name = screen.getAllByRole('textbox')[0];
    fireEvent.change(name, { target: { value: 'Alpha Ltd' } });
    cleanup();
    setStorageOwner('cloud:b');
    render(<BusinessCardMaker />);
    expect((screen.getAllByRole('textbox')[0] as HTMLInputElement).value).not.toBe('Alpha Ltd');
    cleanup();
    setStorageOwner('cloud:a');
    render(<BusinessCardMaker />);
    expect((screen.getAllByRole('textbox')[0] as HTMLInputElement).value).toBe('Alpha Ltd');
  });
});

describe('Print Studio settings', () => {
  it('validates stored settings', () => {
    const now = new Date(2026, 11, 15);
    expect(normalizePrintSettings(null, now)).toEqual(defaultPrintSettings(now));
    expect(normalizePrintSettings({ preset: 'calendar', width: 5000, height: -3, scale: 200, heading: 'x'.repeat(99), year: 1500, month: 14 }, now))
      .toEqual({ preset: 'calendar', width: 420, height: 30, scale: 90, heading: 'x'.repeat(60), body: '', year: 1900, month: 11 });
    expect(normalizePrintSettings({ preset: '<script>' }, now).preset).toBe('front');
  });

  it('keeps the chosen product and size after leaving the section (the reset bug)', () => {
    render(<PrintDesignStudio logo="" />);
    fireEvent.change(screen.getByLabelText('Print product / placement'), { target: { value: 'back' } });
    fireEvent.change(screen.getByLabelText('Print width (mm)'), { target: { value: '250' } });
    cleanup(); // leaving Print Studio unmounts it
    render(<PrintDesignStudio logo="" />);
    expect((screen.getByLabelText('Print product / placement') as HTMLSelectElement).value).toBe('back');
    expect((screen.getByLabelText('Print width (mm)') as HTMLInputElement).value).toBe('250');
  });

  it('travels in workspace backups and restores without overwriting existing settings', async () => {
    writeScoped(PRINT_DRAFT, JSON.stringify({ preset: 'back', width: 250 }));
    writeScoped(CARD_DRAFT, JSON.stringify({ name: 'Card' }));
    const assets = await exportBackupAssets();
    expect(Object.keys(assets.studio)).toEqual([CARD_DRAFT, PRINT_DRAFT]);
    localStorage.clear();
    setStorageOwner('cloud:new');
    const restore = await prepareBackupAssets(JSON.parse(JSON.stringify(assets)));
    restore.applyLogos();
    expect(JSON.parse(readScoped(PRINT_DRAFT)!)).toMatchObject({ preset: 'back', width: 250 });
    // Junk in a backup is ignored.
    const bad = await prepareBackupAssets({ studio: { [PRINT_DRAFT]: '[1,2]', [CARD_DRAFT]: 42 } });
    localStorage.clear();
    bad.applyLogos();
    expect(readScoped(PRINT_DRAFT)).toBeNull();
  });
});
