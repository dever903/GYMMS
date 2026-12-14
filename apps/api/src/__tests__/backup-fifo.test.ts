import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { enforceDailyFifoRetention } from '../lib/backup-service';

describe('10-Day FIFO Daily Backup Retention', () => {
  it('deletes the oldest file on day 11 and keeps the latest 10 daily backups', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-fifo-test-'));
    try {
      for (let d = 1; d <= 11; d++) {
        const day = String(d).padStart(2, '0');
        fs.writeFileSync(path.join(tmpDir, `gym-daily-2026-12-${day}.json`), '{}', 'utf8');
      }

      const deleted = enforceDailyFifoRetention(10, tmpDir);
      expect(deleted).toEqual(['gym-daily-2026-12-01.json']);

      const remaining = fs.readdirSync(tmpDir).sort();
      expect(remaining).toHaveLength(10);
      expect(remaining[0]).toBe('gym-daily-2026-12-02.json');
      expect(remaining[9]).toBe('gym-daily-2026-12-11.json');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
