import { BrowserWindow, app, net, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { ResolvedLanguage, UpdateState } from '../src/types';
import { tr } from './i18n';

function normalizeRepo(raw?: string): string {
  const cleaned = (raw ?? '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  if (!cleaned) return '';
  const parts = cleaned.split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return '';
  return `${parts[0]}/${parts[1]}`;
}

function parseSemver(ver: string): [number, number, number] {
  const clean = ver.trim().replace(/^v/i, '').split('-')[0] ?? '0.0.0';
  const parts = clean.split('.').map((n) => Number.parseInt(n, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function isNewerVersion(candidate: string, current: string): boolean {
  const a = parseSemver(candidate);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

function formatReleaseNotes(raw: unknown): string | undefined {
  if (!raw) return undefined;
  let text = '';
  if (typeof raw === 'string') {
    text = raw;
  } else if (Array.isArray(raw)) {
    text = raw
      .map((entry) =>
        typeof entry === 'object' && entry !== null && 'note' in entry
          ? String((entry as { note?: unknown }).note ?? '')
          : ''
      )
      .filter(Boolean)
      .join('\n');
  }
  const formatted = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<h[1-6][^>]*>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!formatted) return undefined;
  return formatted.length > 4000 ? `${formatted.slice(0, 4000)}…` : formatted;
}

export class UpdateService {
  private mainWindow: BrowserWindow;
  private onBeforeInstall: () => void;
  private getLang: () => ResolvedLanguage;
  private getGithubRepo: () => string;
  private startupTimer: NodeJS.Timeout | null = null;
  private state: UpdateState;

  constructor(
    mainWindow: BrowserWindow,
    onBeforeInstall: () => void,
    getLang: () => ResolvedLanguage = () => 'id-ID',
    getGithubRepo: () => string = () => ''
  ) {
    this.mainWindow = mainWindow;
    this.onBeforeInstall = onBeforeInstall;
    this.getLang = getLang;
    this.getGithubRepo = getGithubRepo;

    const canAutoInstall =
      app.isPackaged &&
      process.platform === 'win32' &&
      !process.env.PORTABLE_EXECUTABLE_DIR;
    this.state = {
      status: 'idle',
      currentVersion: app.getVersion(),
      canAutoInstall,
    };

    if (canAutoInstall && this.getNormalizedRepo()) {
      this.wireAutoUpdater();
    }
  }

  private getNormalizedRepo(): string {
    return normalizeRepo(this.getGithubRepo());
  }

  private getReleasesPage(): string {
    const repo = this.getNormalizedRepo();
    return repo ? `https://github.com/${repo}/releases/latest` : '';
  }

  private getReleasesApi(): string {
    const repo = this.getNormalizedRepo();
    return repo ? `https://api.github.com/repos/${repo}/releases/latest` : '';
  }

  private emitState(patch: Partial<UpdateState>): UpdateState {
    this.state = { ...this.state, ...patch };
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('update:state', this.state);
    }
    return this.state;
  }

  private wireAutoUpdater(): void {
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => {
      this.emitState({ status: 'checking', errorMessage: undefined });
    });

    autoUpdater.on('update-available', (info) => {
      const repo = this.getNormalizedRepo();
      this.emitState({
        status: 'available',
        latestVersion: info.version,
        releaseNotes: formatReleaseNotes(info.releaseNotes),
        releaseUrl: repo ? `https://github.com/${repo}/releases/tag/v${info.version}` : undefined,
        checkedAt: Date.now(),
        errorMessage: undefined,
      });
    });

    autoUpdater.on('update-not-available', (info) => {
      const repo = this.getNormalizedRepo();
      this.emitState({
        status: 'up-to-date',
        latestVersion: info.version,
        releaseNotes: formatReleaseNotes(info.releaseNotes) ?? this.state.releaseNotes,
        releaseUrl: repo ? `https://github.com/${repo}/releases/tag/v${info.version}` : undefined,
        checkedAt: Date.now(),
        errorMessage: undefined,
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      this.emitState({
        status: 'downloading',
        downloadPercent: Math.min(100, Math.max(0, Math.round(progress.percent))),
        bytesPerSecond: progress.bytesPerSecond,
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      this.emitState({
        status: 'downloaded',
        latestVersion: info.version,
        releaseNotes: formatReleaseNotes(info.releaseNotes) ?? this.state.releaseNotes,
        downloadPercent: 100,
      });
    });

    autoUpdater.on('error', (err) => {
      this.emitState({
        status: 'error',
        errorMessage: err instanceof Error ? err.message : String(err),
        checkedAt: Date.now(),
      });
    });
  }

  public getState(): UpdateState {
    return this.state;
  }

  public scheduleStartupCheck(enabled: boolean): void {
    if (!enabled || !this.getNormalizedRepo()) return;
    if (this.startupTimer) clearTimeout(this.startupTimer);
    this.startupTimer = setTimeout(() => {
      void this.checkForUpdates(true);
    }, 6000);
  }

  public async checkForUpdates(silentOnError = false): Promise<UpdateState> {
    if (this.state.status === 'downloading' || this.state.status === 'downloaded') {
      return this.state;
    }

    const repo = this.getNormalizedRepo();
    if (!repo) {
      if (silentOnError) {
        return this.emitState({ status: 'idle', errorMessage: undefined });
      }
      return this.emitState({
        status: 'error',
        errorMessage: tr(
          this.getLang(),
          'Repositori GitHub belum diatur. Masukkan format pemilik/repo di Pengaturan.',
          'GitHub repository is not configured. Enter owner/repo in Settings.'
        ),
        checkedAt: Date.now(),
      });
    }

    this.emitState({ status: 'checking', errorMessage: undefined });

    if (this.state.canAutoInstall) {
      try {
        const [owner, repoName] = repo.split('/');
        autoUpdater.setFeedURL({ provider: 'github', owner, repo: repoName });
        await autoUpdater.checkForUpdates();
        return this.state;
      } catch (err) {
        if (silentOnError) {
          return this.emitState({ status: 'idle', errorMessage: undefined });
        }
        return this.emitState({
          status: 'error',
          errorMessage:
            err instanceof Error
              ? err.message
              : tr(this.getLang(), 'Gagal memeriksa pembaruan', 'Update check failed'),
          checkedAt: Date.now(),
        });
      }
    }

    try {
      const apiUrl = this.getReleasesApi();
      const releasesPage = this.getReleasesPage();
      const res = await net.fetch(apiUrl, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'MuseLihat-Updater',
        },
      });
      if (!res.ok) {
        throw new Error(`GitHub API HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        tag_name?: string;
        body?: string;
        html_url?: string;
      };
      const latest = (data.tag_name ?? '').replace(/^v/i, '');
      if (latest && isNewerVersion(latest, this.state.currentVersion)) {
        return this.emitState({
          status: 'available',
          latestVersion: latest,
          releaseNotes: formatReleaseNotes(data.body),
          releaseUrl: data.html_url || releasesPage,
          checkedAt: Date.now(),
          errorMessage: undefined,
        });
      }
      return this.emitState({
        status: 'up-to-date',
        latestVersion: latest || this.state.currentVersion,
        releaseNotes: formatReleaseNotes(data.body),
        releaseUrl: data.html_url || releasesPage,
        checkedAt: Date.now(),
        errorMessage: undefined,
      });
    } catch (err) {
      if (silentOnError) {
        return this.emitState({ status: 'idle', errorMessage: undefined });
      }
      return this.emitState({
        status: 'error',
        errorMessage:
          err instanceof Error
            ? err.message
            : tr(
                this.getLang(),
                'Tidak dapat menghubungi GitHub Releases. Periksa koneksi jaringan atau repositori Anda.',
                'Could not reach GitHub Releases. Please check your network or repository.'
              ),
        checkedAt: Date.now(),
      });
    }
  }

  public async downloadUpdate(): Promise<void> {
    if (!this.state.canAutoInstall) {
      this.openReleasesPage(this.state.releaseUrl);
      return;
    }
    if (this.state.status === 'downloading' || this.state.status === 'downloaded') {
      return;
    }
    this.emitState({ status: 'downloading', downloadPercent: 0, errorMessage: undefined });
    try {
      await autoUpdater.downloadUpdate();
    } catch (err) {
      this.emitState({
        status: 'error',
        errorMessage:
          err instanceof Error
            ? err.message
            : tr(this.getLang(), 'Gagal mengunduh pembaruan', 'Failed to download update'),
      });
    }
  }

  public installUpdate(): void {
    if (!this.state.canAutoInstall || this.state.status !== 'downloaded') return;
    this.onBeforeInstall();
    autoUpdater.quitAndInstall(true, true);
  }

  public openReleasesPage(url?: string): void {
    const target = url || this.state.releaseUrl || this.getReleasesPage();
    if (target) {
      void shell.openExternal(target);
    }
  }

  public dispose(): void {
    if (this.startupTimer) {
      clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
  }
}
