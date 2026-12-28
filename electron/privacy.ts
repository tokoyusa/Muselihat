import { BrowserWindow, app, dialog } from 'electron';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { ResolvedLanguage } from '../src/types';
import { tr } from './i18n';

const execFileAsync = promisify(execFile);

const SKIPPED_PARTITION_DIRS = new Set([
  'Cache',
  'Code Cache',
  'GPUCache',
  'DawnCache',
  'GrShaderCache',
  'ShaderCache',
  'blob_storage',
]);

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(pin, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function copyFilteredDir(src: string, dest: string): void {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.isDirectory() && SKIPPED_PARTITION_DIRS.has(entry.name)) {
      continue;
    }
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyFilteredDir(srcPath, destPath);
    } else if (entry.isFile()) {
      try {
        fs.copyFileSync(srcPath, destPath);
      } catch {
        // Skip locked Chromium journal files that may be held open transiently
      }
    }
  }
}

function escapePsLiteral(val: string): string {
  return val.replace(/'/g, "''");
}

export async function backupEnvironment(
  mainWindow: BrowserWindow,
  lang: ResolvedLanguage = 'id-ID'
): Promise<{ ok: boolean; path?: string; error?: string }> {
  const t = (idText: string, en: string) => tr(lang, idText, en);
  const defaultName = `MuseLihat-Env-${new Date().toISOString().slice(0, 10)}.zip`;
  const saveRes = await dialog.showSaveDialog(mainWindow, {
    title: t(
      'Ekspor Cadangan Lingkungan Lengkap (Konfigurasi & Sesi)',
      'Export Full Environment Backup (Config & Sessions)'
    ),
    defaultPath: path.join(app.getPath('documents'), defaultName),
    filters: [{ name: t('Arsip ZIP', 'ZIP Archive'), extensions: ['zip'] }],
  });

  if (saveRes.canceled || !saveRes.filePath) {
    return { ok: false };
  }

  const userData = app.getPath('userData');
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'muselihat-backup-'));

  try {
    const cfgSrc = path.join(userData, 'muselihat-config.json');
    if (fs.existsSync(cfgSrc)) {
      fs.copyFileSync(cfgSrc, path.join(tempRoot, 'muselihat-config.json'));
    }
    const partSrc = path.join(userData, 'Partitions');
    if (fs.existsSync(partSrc)) {
      copyFilteredDir(partSrc, path.join(tempRoot, 'Partitions'));
    }

    if (fs.existsSync(saveRes.filePath)) {
      fs.unlinkSync(saveRes.filePath);
    }

    if (process.platform === 'win32') {
      const psCmd = `Compress-Archive -Path '${escapePsLiteral(tempRoot)}\\*' -DestinationPath '${escapePsLiteral(saveRes.filePath)}' -Force`;
      await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psCmd], {
        windowsHide: true,
      });
    } else {
      await execFileAsync('zip', ['-r', '-q', saveRes.filePath, '.'], {
        cwd: tempRoot,
      });
    }

    return { ok: true, path: saveRes.filePath };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : t('Gagal membuat cadangan', 'Backup failed'),
    };
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

export async function restoreEnvironment(
  mainWindow: BrowserWindow,
  lang: ResolvedLanguage = 'id-ID'
): Promise<{ ok: boolean; error?: string }> {
  const t = (idText: string, en: string) => tr(lang, idText, en);
  const openRes = await dialog.showOpenDialog(mainWindow, {
    title: t('Pilih Cadangan Lingkungan MuseLihat (.zip)', 'Select MuseLihat Environment Backup (.zip)'),
    filters: [{ name: t('Arsip ZIP', 'ZIP Archive'), extensions: ['zip'] }],
    properties: ['openFile'],
  });

  if (openRes.canceled || !openRes.filePaths[0]) {
    return { ok: false };
  }

  const zipPath = openRes.filePaths[0];
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'muselihat-restore-'));

  try {
    if (process.platform === 'win32') {
      const psCmd = `Expand-Archive -Path '${escapePsLiteral(zipPath)}' -DestinationPath '${escapePsLiteral(tempRoot)}' -Force`;
      await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psCmd], {
        windowsHide: true,
      });
    } else {
      await execFileAsync('unzip', ['-o', '-q', zipPath, '-d', tempRoot]);
    }

    const cfgExtracted = path.join(tempRoot, 'muselihat-config.json');
    if (!fs.existsSync(cfgExtracted)) {
      return {
        ok: false,
        error: t(
          'Arsip cadangan tidak valid: muselihat-config.json tidak ditemukan',
          'Invalid backup archive: missing muselihat-config.json'
        ),
      };
    }

    const confirm = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: [t('Batal', 'Cancel'), t('Pulihkan & Mulai Ulang', 'Restore & Relaunch')],
      defaultId: 0,
      cancelId: 0,
      title: t('Pulihkan Lingkungan Lengkap', 'Restore Full Environment'),
      message: t(
        'Ganti konfigurasi akun dan sesi login saat ini dengan cadangan ini?',
        'Replace current account config and login sessions with this backup?'
      ),
      detail: t(
        'MuseLihat akan dimulai ulang otomatis untuk memuat sesi yang dipulihkan.',
        'MuseLihat will relaunch automatically to load the restored sessions.'
      ),
    });

    if (confirm.response !== 1) {
      return { ok: false };
    }

    const userData = app.getPath('userData');
    fs.copyFileSync(cfgExtracted, path.join(userData, 'muselihat-config.json'));

    const partExtracted = path.join(tempRoot, 'Partitions');
    if (fs.existsSync(partExtracted)) {
      const partDest = path.join(userData, 'Partitions');
      fs.rmSync(partDest, { recursive: true, force: true });
      copyFilteredDir(partExtracted, partDest);
    }

    app.relaunch();
    app.exit(0);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : t('Gagal memulihkan cadangan', 'Restore failed'),
    };
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}
