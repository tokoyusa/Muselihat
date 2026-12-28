import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUpCircle,
  Blocks,
  BookUser,
  CalendarClock,
  Camera,
  Columns2,
  Copy,
  Download,
  Globe,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  PanelLeft,
  Pin,
  Plus,
  Radio,
  RotateCw,
  Search,
  Shield,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { EDITORIAL_SWATCHES } from '../theme/tokens';
import { useI18n } from '../i18n';
import type { Account, AccountRuntimeState, SplitState } from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';

interface TitleBarProps {
  accounts: Account[];
  focusedAccount: Account | null;
  focusedRuntime: AccountRuntimeState | null;
  sidebarCollapsed: boolean;
  split: SplitState;
  isMaximized: boolean;
  isAlwaysOnTop: boolean;
  isMiniMode: boolean;
  platform: 'win32' | 'darwin' | 'linux';
  hasPin: boolean;
  totalTaskCount: number;
  extensionsCount: number;
  contextCardsCount: number;
  updateDownloadedVersion?: string;
  hasDownloads: boolean;
  downloadsOpen: boolean;
  findOpen: boolean;
  broadcastOpen: boolean;
  onToggleSidebar: () => void;
  onSelectAccount: (id: string) => void;
  onToggleFind: () => void;
  onToggleBroadcast: () => void;
  onOpenHandoff: () => void;
  onToggleDownloads: () => void;
  onOpenCommandPalette: () => void;
  onOpenTasks: () => void;
  onOpenExtensions: () => void;
  onOpenContextCards: () => void;
  proxyActive: boolean;
  onOpenProxyVpn: () => void;
  onToggleSplit: (secondaryId?: string) => void;
  onCreateTab: () => void;
  onToggleAlwaysOnTop: () => void;
  onToggleMiniMode: () => void;
  onLockApp: () => void;
  onInstallUpdate: () => void;
}

function extractHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export const TitleBar: React.FC<TitleBarProps> = React.memo(({
  accounts,
  focusedAccount,
  focusedRuntime,
  sidebarCollapsed,
  split,
  isMaximized,
  isAlwaysOnTop,
  isMiniMode,
  platform,
  hasPin,
  totalTaskCount,
  extensionsCount,
  contextCardsCount,
  updateDownloadedVersion,
  hasDownloads,
  downloadsOpen,
  findOpen,
  broadcastOpen,
  onToggleSidebar,
  onSelectAccount,
  onToggleFind,
  onToggleBroadcast,
  onOpenHandoff,
  onToggleDownloads,
  onOpenCommandPalette,
  onOpenTasks,
  onOpenExtensions,
  onOpenContextCards,
  proxyActive,
  onOpenProxyVpn,
  onToggleSplit,
  onCreateTab,
  onToggleAlwaysOnTop,
  onToggleMiniMode,
  onLockApp,
  onInstallUpdate,
}) => {
  const { tr } = useI18n();
  const [urlInput, setUrlInput] = useState(
    focusedRuntime?.currentUrl || focusedAccount?.url || ''
  );
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isEditingUrl) {
      setUrlInput(focusedRuntime?.currentUrl || focusedAccount?.url || '');
    }
  }, [focusedRuntime?.currentUrl, focusedAccount?.url, isEditingUrl]);

  const swatch = focusedAccount
    ? EDITORIAL_SWATCHES[focusedAccount.color] ?? EDITORIAL_SWATCHES.sage
    : null;
  const zoomPct = Math.round((focusedAccount?.zoomFactor ?? 1) * 100);
  const isLoading = focusedRuntime?.status === 'loading';
  const isMac = platform === 'darwin';
  const modKey = isMac ? '⌘' : 'Ctrl+';

  const startEditingUrl = () => {
    if (!focusedAccount) return;
    setIsEditingUrl(true);
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 10);
  };

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!focusedAccount || !urlInput.trim()) return;
    window.museLihat.navigate(urlInput.trim(), focusedAccount.id);
    setIsEditingUrl(false);
    inputRef.current?.blur();
  };

  const handleSplitClick = () => {
    if (split.enabled) {
      void onToggleSplit();
      return;
    }
    const other = accounts.find((a) => a.id !== focusedAccount?.id);
    if (other) {
      void onToggleSplit(other.id);
    }
  };

  if (isMiniMode) {
    return (
      <header
        className={`app-drag h-11 shrink-0 px-2.5 flex items-center justify-between gap-2 ${
          isMac ? 'pl-[76px]' : ''
        }`}
      >
        <div className="app-no-drag flex items-center gap-1 overflow-x-auto">
          {accounts.map((acct) => {
            const active = acct.id === focusedAccount?.id;
            return (
              <button
                key={acct.id}
                type="button"
                onClick={() => onSelectAccount(acct.id)}
                title={acct.name}
                className={`wf-press h-7 pl-1 pr-2 rounded-full flex items-center gap-1.5 text-[11.5px] shrink-0 transition-all ${
                  active
                    ? 'bg-[var(--wf-page)] text-[var(--wf-ink)] font-medium shadow-2xs border border-[var(--wf-accent)]'
                    : 'bg-[var(--wf-well)] text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                }`}
              >
                {acct.avatarUrl ? (
                  <img
                    src={acct.avatarUrl}
                    alt={acct.name}
                    className="w-5 h-5 rounded-full object-cover"
                  />
                ) : (
                  <DefaultMuseAvatar color={acct.color} size={20} className="rounded-full" />
                )}
                <span className="font-editorial max-w-[74px] truncate">{acct.name}</span>
              </button>
            );
          })}
        </div>

        <div className="app-no-drag flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleMiniMode}
            title={tr(`Pulihkan jendela utama (${modKey}M)`, `Restore Main Window (${modKey}M)`)}
            className="wf-press h-7 px-2.5 rounded-full bg-[var(--wf-accent)] text-[var(--wf-page)] hover:bg-[var(--wf-accent-hover)] inline-flex items-center gap-1 text-[11px] font-medium"
          >
            <Maximize2 className="w-3 h-3" />
            <span>{tr('Perluas', 'Expand')}</span>
          </button>
          {!isMac && (
            <>
              <button
                type="button"
                onClick={() => window.museLihat.windowMinimize()}
                title={tr('Perkecil', 'Minimize')}
                className="h-7 w-7 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => window.museLihat.windowClose()}
                title={tr('Tutup', 'Close')}
                className="h-7 w-7 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-white hover:bg-[var(--wf-flag)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </header>
    );
  }

  const featureBtnBase =
    'wf-press h-8.5 px-3 rounded-xl border inline-flex items-center gap-1.5 text-[12px] font-semibold shrink-0 transition-all shadow-[0_1px_2px_rgba(35,37,29,0.06)] disabled:opacity-40 disabled:pointer-events-none';

  return (
    <header className="shrink-0 flex flex-col border-b border-[var(--wf-hairline)]/80 bg-[var(--wf-canvas)]">
      {/* Row 1: Window navigation, active Muse identity pill & window controls */}
      <div
        className={`app-drag h-11 px-3 flex items-center justify-between gap-2 ${
          isMac ? 'pl-[76px]' : ''
        }`}
      >
        {/* Left compact navigation well */}
        <div className="app-no-drag flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            title={
              sidebarCollapsed
                ? tr('Perluas Bilah Samping', 'Expand Sidebar')
                : tr('Ciutkan Bilah Samping', 'Collapse Sidebar')
            }
            className="wf-press h-7.5 w-7.5 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]"
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center rounded-full bg-[var(--wf-well)] border border-[var(--wf-hairline)] p-0.5">
            <button
              type="button"
              disabled={!focusedRuntime?.canGoBack}
              onClick={() => window.museLihat.goBack(focusedAccount?.id)}
              title={tr('Mundur', 'Back')}
              className="wf-press h-6.5 w-6.5 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-page)] disabled:opacity-30 disabled:pointer-events-none"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={!focusedRuntime?.canGoForward}
              onClick={() => window.museLihat.goForward(focusedAccount?.id)}
              title={tr('Maju', 'Forward')}
              className="wf-press h-6.5 w-6.5 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-page)] disabled:opacity-30 disabled:pointer-events-none"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={!focusedAccount}
              onClick={() => window.museLihat.reload(focusedAccount?.id, false)}
              title={tr(`Muat ulang (${modKey}R)`, `Reload (${modKey}R)`)}
              className="wf-press h-6.5 w-6.5 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-page)] disabled:opacity-30 disabled:pointer-events-none"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Center: Editorial Active Muse Identity Pill */}
        <div className="flex-1 max-w-[520px] flex items-center justify-center px-2 min-w-0">
          {isEditingUrl ? (
            <form
              onSubmit={handleUrlSubmit}
              className="app-no-drag relative w-full h-8 rounded-full bg-[var(--wf-page)] border border-[var(--wf-accent)] shadow-[var(--wf-shadow-card)] flex items-center gap-2 px-3 overflow-hidden"
            >
              <Globe className="w-3.5 h-3.5 text-[var(--wf-accent)] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={urlInput}
                onBlur={() => setIsEditingUrl(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setIsEditingUrl(false);
                  }
                }}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder={tr('Masukkan URL Muse atau pencarian…', 'Enter URL or search…')}
                className="flex-1 min-w-0 bg-transparent text-[12px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text"
              />
              <span className="text-[10px] text-[var(--wf-tertiary)] shrink-0">Enter</span>
            </form>
          ) : (
            <div
              onClick={startEditingUrl}
              title={tr('Klik untuk mengubah URL akun aktif', 'Click to edit URL')}
              className="app-no-drag relative h-8 max-w-full rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[0_1px_3px_rgba(35,37,29,0.04)] hover:border-[var(--wf-border-strong)] flex items-center gap-2 pl-1.5 pr-2 cursor-text overflow-hidden transition-colors"
            >
              {focusedAccount ? (
                <>
                  {focusedAccount.avatarUrl ? (
                    <img
                      src={focusedAccount.avatarUrl}
                      alt={focusedAccount.name}
                      className="w-5 h-5 rounded-full object-cover border border-[var(--wf-hairline)] shrink-0"
                    />
                  ) : (
                    <DefaultMuseAvatar
                      color={focusedAccount.color}
                      size={20}
                      className="rounded-full"
                    />
                  )}

                  <span className="font-editorial text-[13.5px] text-[var(--wf-ink)] truncate max-w-[180px]">
                    {focusedAccount.name}
                  </span>

                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isLoading ? 'animate-pulse' : ''
                    }`}
                    style={{ backgroundColor: swatch?.hex ?? 'var(--wf-accent)' }}
                  />

                  <span className="hidden sm:inline text-[11px] text-[var(--wf-tertiary)] truncate max-w-[140px]">
                    {extractHost(focusedRuntime?.currentUrl || focusedAccount.url)}
                  </span>
                </>
              ) : (
                <span className="text-[12px] text-[var(--wf-tertiary)] px-2">
                  MuseLihat Studio
                </span>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenCommandPalette();
                }}
                title={tr(`Palet Perintah Cepat (${modKey}K)`, `Command Palette (${modKey}K)`)}
                className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium text-[var(--wf-secondary)] bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] transition-colors"
              >
                {isMac ? '⌘K' : 'Ctrl K'}
              </button>

              {isLoading && (
                <div className="absolute bottom-0 left-3 right-3 h-[2px] overflow-hidden bg-transparent">
                  <div
                    className="h-full w-1/3 rounded-full loading-shimmer"
                    style={{ backgroundColor: swatch?.hex ?? 'var(--wf-accent)' }}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right badges & window controls */}
        <div className="app-no-drag flex items-center gap-1.5 shrink-0">
          {zoomPct !== 100 && focusedAccount && (
            <button
              type="button"
              onClick={() => window.museLihat.setZoom('reset', focusedAccount.id)}
              title={tr(`Atur ulang zoom (${modKey}0)`, `Reset Zoom (${modKey}0)`)}
              className="wf-press h-7 px-2.5 rounded-full text-[11px] font-medium tabular-nums text-[var(--wf-secondary)] bg-[var(--wf-well)] border border-[var(--wf-hairline)] hover:bg-[var(--wf-well-hover)]"
            >
              {zoomPct}%
            </button>
          )}

          {updateDownloadedVersion && (
            <button
              type="button"
              onClick={onInstallUpdate}
              title={tr(
                `v${updateDownloadedVersion} siap dipasang, klik untuk mulai ulang`,
                `v${updateDownloadedVersion} ready — click to restart & install`
              )}
              className="wf-press h-7 px-2.5 rounded-full inline-flex items-center gap-1 text-[11px] font-medium bg-[var(--wf-accent)] text-[var(--wf-page)] hover:bg-[var(--wf-accent-hover)]"
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">{tr('Pasang Update', 'Install Update')}</span>
            </button>
          )}

          {!isMac && (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => window.museLihat.windowMinimize()}
                title={tr('Perkecil', 'Minimize')}
                className="h-7 w-7 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)] transition-colors"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => window.museLihat.windowToggleMaximize()}
                title={isMaximized ? tr('Pulihkan', 'Restore') : tr('Perbesar', 'Maximize')}
                className="h-7 w-7 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)] transition-colors"
              >
                {isMaximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
              </button>

              <button
                type="button"
                onClick={() => window.museLihat.windowClose()}
                title={tr('Tutup', 'Close')}
                className="h-7 w-7 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-white hover:bg-[var(--wf-flag)] transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Distinct, colorful, button-styled feature toolbar */}
      <nav
        aria-label={tr('Menu Fitur', 'Feature Menu')}
        className="app-no-drag px-3 pb-2.5 pt-1 flex items-center gap-2 overflow-x-auto"
      >
        <button
          type="button"
          disabled={!focusedAccount}
          onClick={onCreateTab}
          title={tr(`Sub-tab baru (${modKey}T)`, `New Sub-Tab (${modKey}T)`)}
          className={`${featureBtnBase} bg-emerald-100 border-emerald-300 text-emerald-900 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-700/70 dark:text-emerald-200 dark:hover:bg-emerald-900/70`}
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{tr('Tab Baru', 'New Tab')}</span>
        </button>

        <button
          type="button"
          disabled={!focusedAccount}
          onClick={onToggleFind}
          title={tr(`Cari di halaman (${modKey}F)`, `Find in Page (${modKey}F)`)}
          className={`${featureBtnBase} ${
            findOpen
              ? 'bg-sky-600 border-sky-700 text-white shadow-sm ring-2 ring-sky-300 dark:ring-sky-700'
              : 'bg-sky-100 border-sky-300 text-sky-900 hover:bg-sky-200 dark:bg-sky-950/60 dark:border-sky-700/70 dark:text-sky-200 dark:hover:bg-sky-900/70'
          }`}
        >
          <Search className="w-4 h-4 shrink-0" />
          <span>{tr('Cari', 'Find')}</span>
        </button>

        <button
          type="button"
          disabled={accounts.length < 2}
          onClick={handleSplitClick}
          title={
            split.enabled
              ? tr(`Tutup layar terbagi (${modKey}\\)`, `Exit Split Screen (${modKey}\\)`)
              : tr(`Layar terbagi dua akun (${modKey}\\)`, `Split Screen (${modKey}\\)`)
          }
          className={`${featureBtnBase} ${
            split.enabled
              ? 'bg-indigo-600 border-indigo-700 text-white shadow-sm ring-2 ring-indigo-300 dark:ring-indigo-700'
              : 'bg-indigo-100 border-indigo-300 text-indigo-900 hover:bg-indigo-200 dark:bg-indigo-950/60 dark:border-indigo-700/70 dark:text-indigo-200 dark:hover:bg-indigo-900/70'
          }`}
        >
          <Columns2 className="w-4 h-4 shrink-0" />
          <span>{split.enabled ? tr('Bagi Aktif', 'Split On') : tr('Bagi Layar', 'Split')}</span>
        </button>

        <button
          type="button"
          disabled={accounts.length < 2}
          onClick={onToggleBroadcast}
          title={tr(`Siarkan prompt (${modKey}Shift+B)`, `Prompt Broadcast (${modKey}Shift+B)`)}
          className={`${featureBtnBase} ${
            broadcastOpen
              ? 'bg-amber-600 border-amber-700 text-white shadow-sm ring-2 ring-amber-300 dark:ring-amber-700'
              : 'bg-amber-100 border-amber-300 text-amber-900 hover:bg-amber-200 dark:bg-amber-950/60 dark:border-amber-700/70 dark:text-amber-200 dark:hover:bg-amber-900/70'
          }`}
        >
          <Radio className="w-4 h-4 shrink-0" />
          <span>{tr('Siarkan', 'Broadcast')}</span>
        </button>

        <button
          type="button"
          disabled={accounts.length < 2 || !focusedAccount}
          onClick={onOpenHandoff}
          title={tr(`Oper percakapan (${modKey}Shift+H)`, `Context Handoff (${modKey}Shift+H)`)}
          className={`${featureBtnBase} bg-violet-100 border-violet-300 text-violet-900 hover:bg-violet-200 dark:bg-violet-950/60 dark:border-violet-700/70 dark:text-violet-200 dark:hover:bg-violet-900/70`}
        >
          <ArrowRightLeft className="w-4 h-4 shrink-0" />
          <span>{tr('Oper', 'Handoff')}</span>
        </button>

        <button
          type="button"
          onClick={onOpenTasks}
          title={tr('Ringkasan tugas terjadwal', 'Scheduled Tasks Digest')}
          className={`${featureBtnBase} bg-teal-100 border-teal-300 text-teal-900 hover:bg-teal-200 dark:bg-teal-950/60 dark:border-teal-700/70 dark:text-teal-200 dark:hover:bg-teal-900/70`}
        >
          <CalendarClock className="w-4 h-4 shrink-0" />
          <span>{tr('Jadwal', 'Tasks')}</span>
          {totalTaskCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums leading-none bg-teal-600 text-white dark:bg-teal-400 dark:text-teal-950">
              {totalTaskCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenExtensions}
          title={tr('Pusat Skill & MCP MuseLihat', 'Shared Skills & MCP Hub')}
          className={`${featureBtnBase} bg-rose-100 border-rose-300 text-rose-900 hover:bg-rose-200 dark:bg-rose-950/60 dark:border-rose-700/70 dark:text-rose-200 dark:hover:bg-rose-900/70`}
        >
          <Blocks className="w-4 h-4 shrink-0" />
          <span>{tr('Skill & MCP', 'Skills')}</span>
          {extensionsCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums leading-none bg-rose-600 text-white dark:bg-rose-400 dark:text-rose-950">
              {extensionsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenContextCards}
          title={tr('Kartu konteks bersama', 'Shared Context Cards')}
          className={`${featureBtnBase} bg-orange-100 border-orange-300 text-orange-900 hover:bg-orange-200 dark:bg-orange-950/60 dark:border-orange-700/70 dark:text-orange-200 dark:hover:bg-orange-900/70`}
        >
          <BookUser className="w-4 h-4 shrink-0" />
          <span>{tr('Kartu', 'Cards')}</span>
          {contextCardsCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums leading-none bg-orange-600 text-white dark:bg-orange-400 dark:text-orange-950">
              {contextCardsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenProxyVpn}
          title={tr('Pusat VPN & Proxy Gratis', 'Free VPN & Proxy Hub')}
          className={`${featureBtnBase} ${
            proxyActive
              ? 'bg-green-600 border-green-700 text-white shadow-sm ring-2 ring-green-300 dark:ring-green-700'
              : 'bg-green-100 border-green-300 text-green-900 hover:bg-green-200 dark:bg-green-950/60 dark:border-green-700/70 dark:text-green-200 dark:hover:bg-green-900/70'
          }`}
        >
          {proxyActive ? (
            <ShieldCheck className="w-4 h-4 shrink-0" />
          ) : (
            <Shield className="w-4 h-4 shrink-0" />
          )}
          <span>{proxyActive ? tr('Proxy Aktif', 'Proxy On') : tr('VPN / Proxy', 'VPN / Proxy')}</span>
        </button>

        <button
          type="button"
          disabled={!focusedAccount}
          onClick={() => void window.museLihat.startRegionScreenshot()}
          title={tr('Tangkap layar area ke Muse', 'Capture Screen Region to Muse')}
          className={`${featureBtnBase} bg-blue-100 border-blue-300 text-blue-900 hover:bg-blue-200 dark:bg-blue-950/60 dark:border-blue-700/70 dark:text-blue-200 dark:hover:bg-blue-900/70`}
        >
          <Camera className="w-4 h-4 shrink-0" />
          <span>{tr('Tangkap', 'Capture')}</span>
        </button>

        {focusedAccount && (
          <button
            type="button"
            onClick={() => window.museLihat.toggleMute(focusedAccount.id)}
            title={
              focusedAccount.muted
                ? tr('Bunyikan akun', 'Unmute Account')
                : tr('Bisukan akun', 'Mute Account')
            }
            className={`${featureBtnBase} ${
              focusedAccount.muted
                ? 'bg-red-600 border-red-700 text-white shadow-sm ring-2 ring-red-300 dark:ring-red-700'
                : 'bg-lime-100 border-lime-300 text-lime-900 hover:bg-lime-200 dark:bg-lime-950/60 dark:border-lime-700/70 dark:text-lime-200 dark:hover:bg-lime-900/70'
            }`}
          >
            {focusedAccount.muted ? (
              <VolumeX className="w-4 h-4 shrink-0" />
            ) : (
              <Volume2 className="w-4 h-4 shrink-0" />
            )}
            <span>{focusedAccount.muted ? tr('Bisu', 'Muted') : tr('Suara', 'Audio')}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleAlwaysOnTop}
          title={
            isAlwaysOnTop
              ? tr('Lepas semat di atas', 'Unpin Always on Top')
              : tr('Selalu di atas', 'Keep Window Always on Top')
          }
          className={`${featureBtnBase} ${
            isAlwaysOnTop
              ? 'bg-pink-600 border-pink-700 text-white shadow-sm ring-2 ring-pink-300 dark:ring-pink-700'
              : 'bg-pink-100 border-pink-300 text-pink-900 hover:bg-pink-200 dark:bg-pink-950/60 dark:border-pink-700/70 dark:text-pink-200 dark:hover:bg-pink-900/70'
          }`}
        >
          <Pin className="w-4 h-4 shrink-0" />
          <span>{isAlwaysOnTop ? tr('Disemat', 'Pinned') : tr('Semat', 'Pin')}</span>
        </button>

        <button
          type="button"
          onClick={onToggleMiniMode}
          title={tr(`Mode pendamping mini (${modKey}M)`, `Mini Companion Window (${modKey}M)`)}
          className={`${featureBtnBase} bg-cyan-100 border-cyan-300 text-cyan-900 hover:bg-cyan-200 dark:bg-cyan-950/60 dark:border-cyan-700/70 dark:text-cyan-200 dark:hover:bg-cyan-900/70`}
        >
          <Minimize2 className="w-4 h-4 shrink-0" />
          <span>{tr('Mini', 'Mini')}</span>
        </button>

        {hasPin && (
          <button
            type="button"
            onClick={onLockApp}
            title={tr(`Kunci MuseLihat (${modKey}L)`, `Lock MuseLihat (${modKey}L)`)}
            className={`${featureBtnBase} bg-slate-200 border-slate-300 text-slate-900 hover:bg-slate-300 dark:bg-slate-800/80 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700`}
          >
            <Lock className="w-4 h-4 shrink-0" />
            <span>{tr('Kunci', 'Lock')}</span>
          </button>
        )}

        {hasDownloads && (
          <button
            type="button"
            onClick={onToggleDownloads}
            title={tr('Daftar unduhan', 'Downloads')}
            className={`${featureBtnBase} ${
              downloadsOpen
                ? 'bg-fuchsia-600 border-fuchsia-700 text-white shadow-sm ring-2 ring-fuchsia-300 dark:ring-fuchsia-700'
                : 'bg-fuchsia-100 border-fuchsia-300 text-fuchsia-900 hover:bg-fuchsia-200 dark:bg-fuchsia-950/60 dark:border-fuchsia-700/70 dark:text-fuchsia-200 dark:hover:bg-fuchsia-900/70'
            }`}
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{tr('Unduhan', 'Downloads')}</span>
          </button>
        )}
      </nav>
    </header>
  );
});
