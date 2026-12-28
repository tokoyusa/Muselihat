import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Blocks,
  BookUser,
  CalendarClock,
  Camera,
  Columns2,
  ExternalLink,
  Lock,
  MessageSquarePlus,
  Minimize2,
  MoonStar,
  Pin,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Settings,
  SunMoon,
} from 'lucide-react';
import { EDITORIAL_SWATCHES } from '../theme/tokens';
import { useI18n } from '../i18n';
import type { Account, SplitState } from '../types';

interface CommandItem {
  id: string;
  label: string;
  sublabel?: string;
  badge?: string;
  colorHex?: string;
  icon?: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  accounts: Account[];
  split: SplitState;
  hasFocusedAccount: boolean;
  hasPin: boolean;
  isAlwaysOnTop: boolean;
  platform: 'win32' | 'darwin' | 'linux';
  onClose: () => void;
  onSelectAccount: (id: string) => void;
  onOpenInSplit: (id: string) => void;
  onAddAccount: () => void;
  onCreateTab: () => void;
  onToggleAlwaysOnTop: () => void;
  onToggleMiniMode: () => void;
  onToggleBroadcast: () => void;
  onOpenHandoff: () => void;
  onOpenTasks: () => void;
  onOpenExtensions: () => void;
  onAddSkill: () => void;
  onOpenContextCards: () => void;
  onPopOutFocused: () => void;
  onLockApp: () => void;
  onHibernateInactive: () => void;
  onCycleTheme: () => void;
  onOpenSettings: () => void;
  onCheckUpdates: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  accounts,
  split,
  hasFocusedAccount,
  hasPin,
  isAlwaysOnTop,
  platform,
  onClose,
  onSelectAccount,
  onOpenInSplit,
  onAddAccount,
  onCreateTab,
  onToggleAlwaysOnTop,
  onToggleMiniMode,
  onToggleBroadcast,
  onOpenHandoff,
  onOpenTasks,
  onOpenExtensions,
  onAddSkill,
  onOpenContextCards,
  onPopOutFocused,
  onLockApp,
  onHibernateInactive,
  onCycleTheme,
  onOpenSettings,
  onCheckUpdates,
}) => {
  const { lang, tr } = useI18n();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  const modKey = platform === 'darwin' ? '⌘' : 'Ctrl+';

  const items = useMemo<CommandItem[]>(() => {
    const accountItems: CommandItem[] = accounts.map((acct, i) => ({
      id: `switch-${acct.id}`,
      label: tr(`Beralih ke ${acct.name}`, `Switch to ${acct.name}`),
      sublabel: acct.note || acct.url,
      badge: i < 9 ? `${modKey}${i + 1}` : undefined,
      colorHex: (EDITORIAL_SWATCHES[acct.color] ?? EDITORIAL_SWATCHES.sage).hex,
      run: () => onSelectAccount(acct.id),
    }));

    const splitItems: CommandItem[] =
      accounts.length > 1
        ? accounts.map((acct) => ({
            id: `split-${acct.id}`,
            label: tr(`Buka ${acct.name} di layar kanan`, `Open ${acct.name} in Right Split`),
            sublabel: split.enabled
              ? tr('Ganti akun di panel kanan', 'Replace current right split pane')
              : tr('Bandingkan berdampingan', 'Compare side-by-side'),
            icon: <Columns2 className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
            run: () => onOpenInSplit(acct.id),
          }))
        : [];

    const actions: CommandItem[] = [
      {
        id: 'action-add-skill',
        label: tr('Tambah Skill Baru', 'Add New Skill'),
        sublabel: tr('Pasang ke semua akun Muse atau hanya satu akun', 'Install on all Muse accounts or just one'),
        icon: <Plus className="w-3.5 h-3.5 text-[var(--wf-accent)]" />,
        run: onAddSkill,
      },
      ...(hasFocusedAccount
        ? [
            {
              id: 'action-new-tab',
              label: tr('Buat sub-tab baru di akun aktif', 'New Sub-Tab in Current Account'),
              badge: `${modKey}T`,
              icon: <Plus className="w-3.5 h-3.5 text-[var(--wf-accent)]" />,
              run: onCreateTab,
            },
            {
              id: 'action-popout',
              label: tr('Buka akun aktif di jendela terpisah', 'Pop Out Current Account'),
              icon: <ExternalLink className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
              run: onPopOutFocused,
            },
          ]
        : []),
      {
        id: 'action-add',
        label: tr('Tambah akun Muse baru', 'Add New Account'),
        badge: `${modKey}N`,
        icon: <Plus className="w-3.5 h-3.5 text-[var(--wf-accent)]" />,
        run: onAddAccount,
      },
      {
        id: 'action-mini',
        label: tr('Ganti mode pendamping mini', 'Toggle Mini Companion Window'),
        badge: `${modKey}M`,
        icon: <Minimize2 className="w-3.5 h-3.5 text-[var(--wf-accent)]" />,
        run: onToggleMiniMode,
      },
      ...(accounts.length >= 2
        ? [
            {
              id: 'action-broadcast',
              label: tr('Siarkan prompt / Bandingkan AI', 'Prompt Broadcast / Multi-AI Compare'),
              badge: `${modKey}Shift+B`,
              icon: <Radio className="w-3.5 h-3.5 text-[var(--wf-accent)]" />,
              run: onToggleBroadcast,
            },
            ...(hasFocusedAccount
              ? [
                  {
                    id: 'action-handoff',
                    label: tr('Oper percakapan dengan konteks', 'Context Handoff to Another Account'),
                    badge: `${modKey}Shift+H`,
                    icon: <ArrowRightLeft className="w-3.5 h-3.5 text-[var(--wf-accent)]" />,
                    run: onOpenHandoff,
                  },
                ]
              : []),
          ]
        : []),
      {
        id: 'action-tasks',
        label: tr('Buka jadwal tugas multi-akun', 'Open Scheduled Tasks Digest'),
        icon: <CalendarClock className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
        run: onOpenTasks,
      },
      {
        id: 'action-extensions',
        label: tr('Buka Pusat Skill & MCP', 'Open Shared Skills & MCP Hub'),
        icon: <Blocks className="w-3.5 h-3.5 text-[var(--wf-accent)]" />,
        run: onOpenExtensions,
      },
      {
        id: 'action-context-cards',
        label: tr('Buka kartu konteks bersama', 'Open Shared Context Cards'),
        icon: <BookUser className="w-3.5 h-3.5 text-[var(--wf-accent)]" />,
        run: onOpenContextCards,
      },
      {
        id: 'action-quick-ask',
        label: tr('Buka jendela Tanya Cepat', 'Open Global Quick Ask Spotlight'),
        icon: <MessageSquarePlus className="w-3.5 h-3.5 text-[var(--wf-accent)]" />,
        run: () => void window.museLihat.openQuickAsk(),
      },
      {
        id: 'action-snip',
        label: tr('Tangkap area layar ke Muse', 'Capture Screen Region to Muse'),
        icon: <Camera className="w-3.5 h-3.5 text-[var(--wf-accent)]" />,
        run: () => void window.museLihat.startRegionScreenshot(),
      },
      {
        id: 'action-top',
        label: isAlwaysOnTop
          ? tr('Lepas semat selalu di atas', 'Unpin Always on Top')
          : tr('Sematkan jendela MuseLihat di atas', 'Keep Window Always on Top'),
        icon: <Pin className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
        run: onToggleAlwaysOnTop,
      },
      ...(hasPin
        ? [
            {
              id: 'action-lock',
              label: tr('Kunci aplikasi sekarang', 'Lock App'),
              badge: `${modKey}L`,
              icon: <Lock className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
              run: onLockApp,
            },
          ]
        : []),
      {
        id: 'action-hibernate',
        label: tr('Hibernasi semua akun pasif (hemat RAM)', 'Hibernate Inactive Accounts (Save RAM)'),
        icon: <MoonStar className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
        run: onHibernateInactive,
      },
      {
        id: 'action-theme',
        label: tr('Ganti tema Terang / Gelap / Sistem', 'Cycle Light / Dark / System Theme'),
        icon: <SunMoon className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
        run: onCycleTheme,
      },
      {
        id: 'action-settings',
        label: tr('Buka Pengaturan MuseLihat', 'Open Preferences'),
        badge: `${modKey},`,
        icon: <Settings className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
        run: onOpenSettings,
      },
      {
        id: 'action-check-updates',
        label: tr('Cek pembaruan aplikasi', 'Check for Updates'),
        sublabel: tr(
          'Periksa versi terbaru MuseLihat dari repositori GitHub Anda',
          'Check GitHub Releases for a newer version'
        ),
        icon: <RefreshCw className="w-3.5 h-3.5 text-[var(--wf-secondary)]" />,
        run: onCheckUpdates,
      },
    ];

    const all = [...accountItems, ...actions, ...splitItems];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.sublabel?.toLowerCase().includes(q) ?? false)
    );
  }, [
    accounts,
    lang,
    split.enabled,
    query,
    onSelectAccount,
    onOpenInSplit,
    onAddAccount,
    onAddSkill,
    hasFocusedAccount,
    hasPin,
    isAlwaysOnTop,
    modKey,
    onCreateTab,
    onToggleAlwaysOnTop,
    onToggleMiniMode,
    onToggleBroadcast,
    onOpenHandoff,
    onOpenTasks,
    onOpenExtensions,
    onOpenContextCards,
    onPopOutFocused,
    onLockApp,
    onHibernateInactive,
    onCycleTheme,
    onOpenSettings,
    onCheckUpdates,
  ]);

  if (!open) return null;

  const clampedIdx = Math.min(selectedIndex, Math.max(0, items.length - 1));

  const executeItem = (item?: CommandItem) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] bg-black/25 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[490px] rounded-[20px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden">
        <div className="px-4 h-12 border-b border-[var(--wf-hairline)] flex items-center gap-2.5">
          <Search className="w-4 h-4 text-[var(--wf-tertiary)] shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  items.length ? (prev - 1 + items.length) % items.length : 0
                );
              } else if (e.key === 'Enter') {
                e.preventDefault();
                executeItem(items[clampedIdx]);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder={tr('Beralih akun, tambah skill, atau jalankan perintah…', 'Switch account, split view, or run action…')}
            className="flex-1 bg-transparent text-[13px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text"
          />
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--wf-chip)] text-[var(--wf-secondary)]">
            ESC
          </span>
        </div>

        <div className="max-h-[330px] overflow-y-auto p-1.5">
          {items.length === 0 ? (
            <div className="py-8 text-center text-[12.5px] text-[var(--wf-tertiary)]">
              {tr('Tidak ada perintah atau akun yang cocok', 'No matching commands or accounts')}
            </div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => executeItem(item)}
                className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                  idx === clampedIdx
                    ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-ink)]'
                    : 'text-[var(--wf-secondary)] hover:bg-[var(--wf-well)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {item.colorHex ? (
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.colorHex }}
                    />
                  ) : (
                    <span className="w-4 h-4 flex items-center justify-center shrink-0">
                      {item.icon}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-[var(--wf-ink)] truncate">
                      {item.label}
                    </div>
                    {item.sublabel && (
                      <div className="text-[11px] text-[var(--wf-tertiary)] truncate">
                        {item.sublabel}
                      </div>
                    )}
                  </div>
                </div>

                {item.badge && (
                  <span className="shrink-0 text-[10.5px] px-2 py-0.5 rounded-full bg-[var(--wf-chip)] text-[var(--wf-secondary)]">
                    {item.badge}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
