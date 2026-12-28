import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BroadcastBar } from './components/BroadcastBar';
import { CommandPalette } from './components/CommandPalette';
import { DownloadBar } from './components/DownloadBar';
import { FindBar } from './components/FindBar';
import { LockScreen } from './components/LockScreen';
import { Sidebar } from './components/Sidebar';
import { SplitBar } from './components/SplitBar';
import { StagePlaceholder } from './components/StagePlaceholder';
import { TabStrip } from './components/TabStrip';
import { TheaterBar } from './components/TheaterBar';
import { TitleBar } from './components/TitleBar';

const AccountModal = lazy(() =>
  import('./components/AccountModal').then((m) => ({ default: m.AccountModal }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const TasksModal = lazy(() =>
  import('./components/TasksModal').then((m) => ({ default: m.TasksModal }))
);
const ExtensionsModal = lazy(() =>
  import('./components/ExtensionsModal').then((m) => ({ default: m.ExtensionsModal }))
);
const ContextCardsModal = lazy(() =>
  import('./components/ContextCardsModal').then((m) => ({ default: m.ContextCardsModal }))
);
const HandoffModal = lazy(() =>
  import('./components/HandoffModal').then((m) => ({ default: m.HandoffModal }))
);
const ProxyVpnModal = lazy(() =>
  import('./components/ProxyVpnModal').then((m) => ({ default: m.ProxyVpnModal }))
);
import { ACCENT_PALETTES } from './constants';
import { I18nProvider } from './i18n';
import type {
  AcceleratorCommand,
  Account,
  AccountDraft,
  AppSettings,
  AppSnapshot,
  DownloadItem,
  HandoffRequest,
  ThemeMode,
  UpdateState,
} from './types';

export const App: React.FC = () => {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [downloadsOpen, setDownloadsOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findMatchInfo, setFindMatchInfo] = useState({ activeMatchOrdinal: 0, matches: 0 });

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [tasksModalOpen, setTasksModalOpen] = useState(false);
  const [extensionsModalOpen, setExtensionsModalOpen] = useState(false);
  const [extensionsOpenCreateSkill, setExtensionsOpenCreateSkill] = useState(false);
  const [contextCardsModalOpen, setContextCardsModalOpen] = useState(false);
  const [handoffModalOpen, setHandoffModalOpen] = useState(false);
  const [handoffTargetId, setHandoffTargetId] = useState<string | null>(null);
  const [proxyVpnModalOpen, setProxyVpnModalOpen] = useState(false);
  const [theaterOpen, setTheaterOpen] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [backdropImage, setBackdropImage] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<UpdateState>({
    status: 'idle',
    currentVersion: '1.6.6',
    canAutoInstall: false,
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const snapshotRef = useRef<AppSnapshot | null>(null);
  snapshotRef.current = snapshot;
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, isError = false) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToastMessage({ text, isError });
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 4200);
  }, []);

  const anyOverlayOpen =
    accountModalOpen ||
    settingsModalOpen ||
    commandPaletteOpen ||
    tasksModalOpen ||
    extensionsModalOpen ||
    contextCardsModalOpen ||
    handoffModalOpen ||
    proxyVpnModalOpen;

  // Apply resolved theme, language, and Mica attributes to root element
  useEffect(() => {
    if (!snapshot) return;
    document.documentElement.setAttribute('data-theme', snapshot.resolvedTheme);
    document.documentElement.setAttribute('data-mica', snapshot.micaActive ? 'true' : 'false');
    document.documentElement.lang = snapshot.resolvedLanguage;
  }, [snapshot?.resolvedTheme, snapshot?.micaActive, snapshot?.resolvedLanguage]);

  // Toggle native WebContentsView visibility when any modal overlay or lock screen is open
  useEffect(() => {
    const hasOverlay = anyOverlayOpen || Boolean(snapshot?.isLocked);
    window.museLihat.setOverlayVisible(hasOverlay);
    if (!hasOverlay) {
      setBackdropImage(null);
    }
  }, [anyOverlayOpen, snapshot?.isLocked]);

  const openModalWithBackdrop = useCallback(async (opener: () => void) => {
    try {
      const img = await Promise.race([
        window.museLihat.captureStageSnapshot(),
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 90)),
      ]);
      if (img) setBackdropImage(img);
    } catch {
      // Proceed cleanly without backdrop if capture fails
    }
    opener();
  }, []);

  // Unified Escape key dismissal for any open modal overlay
  useEffect(() => {
    if (!anyOverlayOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (commandPaletteOpen) return;
      e.preventDefault();
      if (accountModalOpen) {
        setAccountModalOpen(false);
        setEditingAccount(null);
      } else if (settingsModalOpen) {
        setSettingsModalOpen(false);
      } else if (tasksModalOpen) {
        setTasksModalOpen(false);
      } else if (extensionsModalOpen) {
        setExtensionsModalOpen(false);
        setExtensionsOpenCreateSkill(false);
      } else if (contextCardsModalOpen) {
        setContextCardsModalOpen(false);
      } else if (handoffModalOpen) {
        setHandoffModalOpen(false);
      } else if (proxyVpnModalOpen) {
        setProxyVpnModalOpen(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [
    anyOverlayOpen,
    commandPaletteOpen,
    accountModalOpen,
    settingsModalOpen,
    tasksModalOpen,
    extensionsModalOpen,
    contextCardsModalOpen,
    handoffModalOpen,
    proxyVpnModalOpen,
  ]);

  const handleAccelerator = useCallback((cmd: AcceleratorCommand) => {
    const snap = snapshotRef.current;
    if (!snap) return;

    switch (cmd.type) {
      case 'switch-index': {
        const target = snap.accounts[cmd.index];
        if (target) void window.museLihat.activateAccount(target.id);
        break;
      }
      case 'cycle-account': {
        if (snap.accounts.length < 2) break;
        const currentIdx = snap.accounts.findIndex((a) => a.id === snap.activeAccountId);
        const base = currentIdx === -1 ? 0 : currentIdx;
        const nextIdx =
          (base + cmd.delta + snap.accounts.length) % snap.accounts.length;
        void window.museLihat.activateAccount(snap.accounts[nextIdx].id);
        break;
      }
      case 'command-palette':
        if (commandPaletteOpen) {
          setCommandPaletteOpen(false);
        } else {
          void openModalWithBackdrop(() => setCommandPaletteOpen(true));
        }
        break;
      case 'find':
        setFindOpen((v) => !v);
        break;
      case 'toggle-split': {
        if (snap.split.enabled) {
          void window.museLihat.setSplitEnabled(false);
        } else if (snap.accounts.length >= 2) {
          const other = snap.accounts.find((a) => a.id !== snap.activeAccountId);
          if (other) void window.museLihat.setSplitEnabled(true, other.id);
        }
        break;
      }
      case 'reload':
        window.museLihat.reload(undefined, false);
        break;
      case 'zoom':
        window.museLihat.setZoom(cmd.mode);
        break;
      case 'new-account':
        setEditingAccount(null);
        void openModalWithBackdrop(() => setAccountModalOpen(true));
        break;
      case 'open-settings':
        void openModalWithBackdrop(() => setSettingsModalOpen(true));
        break;
      case 'new-tab':
        void window.museLihat.createTab();
        break;
      case 'close-tab': {
        const focusedId = snap.split.enabled
          ? snap.split.focusedPane === 'secondary' && snap.split.secondaryId
            ? snap.split.secondaryId
            : snap.split.primaryId
          : snap.activeAccountId;
        const rt = focusedId ? snap.runtime[focusedId] : undefined;
        if (focusedId && rt?.activeTabId && rt.tabs.length > 1) {
          void window.museLihat.closeTab(focusedId, rt.activeTabId);
        }
        break;
      }
      case 'lock-app':
        if (snap.settings.pinHash) {
          window.museLihat.lockApp();
        }
        break;
      case 'toggle-mini':
        void window.museLihat.toggleMiniMode();
        break;
      case 'toggle-broadcast':
        if (snap.accounts.length >= 2) {
          setTheaterOpen(false);
          setBroadcastOpen((v) => !v);
        }
        break;
      case 'open-handoff':
        if (snap.accounts.length >= 2) {
          setHandoffTargetId(null);
          void openModalWithBackdrop(() => setHandoffModalOpen(true));
        }
        break;
      case 'open-context-cards':
        void openModalWithBackdrop(() => setContextCardsModalOpen(true));
        break;
    }
  }, [commandPaletteOpen, openModalWithBackdrop]);

  // Subscribe to Electron IPC events
  useEffect(() => {
    void window.museLihat.getInitialSnapshot().then((initial) => {
      setSnapshot(initial);
    });
    void window.museLihat.getUpdateState().then((state) => {
      setUpdateState(state);
    });

    const unsubSnapshot = window.museLihat.onSnapshot((next) => setSnapshot(next));
    const unsubUpdate = window.museLihat.onUpdateState((next) => setUpdateState(next));
    const unsubDownload = window.museLihat.onDownloadUpdated((item) => {
      setDownloads((prev) => {
        const exists = prev.some((d) => d.id === item.id);
        return exists
          ? prev.map((d) => (d.id === item.id ? item : d))
          : [item, ...prev];
      });
      setDownloadsOpen(true);
    });
    const unsubAccel = window.museLihat.onAccelerator((cmd) => handleAccelerator(cmd));
    const unsubContext = window.museLihat.onContextAction((evt) => {
      const snap = snapshotRef.current;
      if (evt.action === 'edit' && evt.accountId && snap) {
        const acct = snap.accounts.find((a) => a.id === evt.accountId) ?? null;
        setEditingAccount(acct);
        void openModalWithBackdrop(() => setAccountModalOpen(true));
      } else if (evt.action === 'new-account') {
        setEditingAccount(null);
        void openModalWithBackdrop(() => setAccountModalOpen(true));
      } else if (evt.action === 'open-settings') {
        void openModalWithBackdrop(() => setSettingsModalOpen(true));
      } else if (evt.action === 'check-updates') {
        void openModalWithBackdrop(() => setSettingsModalOpen(true));
        void window.museLihat.checkForUpdates();
      } else if (evt.action === 'handoff' && evt.accountId && snap && snap.accounts.length >= 2) {
        setHandoffTargetId(evt.accountId);
        void openModalWithBackdrop(() => setHandoffModalOpen(true));
      }
    });
    const unsubFind = window.museLihat.onFindResult((res) => setFindMatchInfo(res));

    return () => {
      unsubSnapshot();
      unsubUpdate();
      unsubDownload();
      unsubAccel();
      unsubContext();
      unsubFind();
    };
  }, [handleAccelerator, openModalWithBackdrop]);

  // Renderer-level keyboard shortcuts (for when focus is inside the shell UI)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isCtrl = (e.ctrlKey || e.metaKey) && !e.altKey;
      if (!isCtrl) return;

      if (/^[1-9]$/.test(e.key) && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'switch-index', index: Number(e.key) - 1 });
        return;
      }

      const lower = e.key.toLowerCase();
      if (e.key === 'Tab') {
        e.preventDefault();
        handleAccelerator({ type: 'cycle-account', delta: e.shiftKey ? -1 : 1 });
      } else if (lower === 'b' && e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'toggle-broadcast' });
      } else if (lower === 'h' && e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'open-handoff' });
      } else if (lower === 'k' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'command-palette' });
      } else if (lower === 'f' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'find' });
      } else if (lower === 't' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'new-tab' });
      } else if (lower === 'w' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'close-tab' });
      } else if (lower === 'l' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'lock-app' });
      } else if (lower === 'm' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'toggle-mini' });
      } else if (e.key === '\\' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'toggle-split' });
      } else if (lower === 'r' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'reload' });
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        handleAccelerator({ type: 'zoom', mode: 'in' });
      } else if (e.key === '-') {
        e.preventDefault();
        handleAccelerator({ type: 'zoom', mode: 'out' });
      } else if (e.key === '0' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'zoom', mode: 'reset' });
      } else if (lower === 'n' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'new-account' });
      } else if (e.key === ',' && !e.shiftKey) {
        e.preventDefault();
        handleAccelerator({ type: 'open-settings' });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAccelerator]);

  const focusedAccount = useMemo(() => {
    if (!snapshot) return null;
    const focusedId = snapshot.split.enabled
      ? snapshot.split.focusedPane === 'secondary' && snapshot.split.secondaryId
        ? snapshot.split.secondaryId
        : snapshot.split.primaryId
      : snapshot.activeAccountId;
    return snapshot.accounts.find((a) => a.id === focusedId) ?? null;
  }, [snapshot]);

  const focusedRuntime =
    focusedAccount && snapshot ? snapshot.runtime[focusedAccount.id] ?? null : null;
  const focusedHasSubTabs = Boolean(focusedRuntime && focusedRuntime.tabs.length > 1);

  // Sync Stage bounds precisely with Electron WebContentsView (avoid runtime dependency churn)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const sendBounds = () => {
      const rect = el.getBoundingClientRect();
      window.museLihat.setStageBounds({
        x: rect.left + 1,
        y: rect.top + 1,
        width: Math.max(0, rect.width - 2),
        height: Math.max(0, rect.height - 2),
      });
    };

    sendBounds();
    const ro = new ResizeObserver(sendBounds);
    ro.observe(el);
    window.addEventListener('resize', sendBounds);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', sendBounds);
    };
  }, [
    snapshot !== null,
    findOpen,
    downloadsOpen,
    downloads.length,
    snapshot?.settings.sidebarCollapsed,
    snapshot?.activeAccountId,
    snapshot?.split.enabled,
    snapshot?.split.focusedPane,
    snapshot?.isMiniMode,
    theaterOpen,
    broadcastOpen,
    focusedHasSubTabs,
  ]);

  const totalMemoryMB = useMemo(() => {
    if (!snapshot) return 0;
    return Object.values(snapshot.runtime).reduce(
      (sum, rt) => sum + (rt.memoryMB ?? 0),
      0
    );
  }, [snapshot]);

  const totalTaskCount = useMemo(() => {
    if (!snapshot) return 0;
    return snapshot.accounts.reduce(
      (sum, a) => sum + (a.scheduledTasks?.length ?? 0),
      0
    );
  }, [snapshot]);

  // Dynamic Portrait Accent per focused Muse
  useEffect(() => {
    const rootStyle = document.documentElement.style;
    if (!snapshot || !snapshot.settings.dynamicAccent || !focusedAccount) {
      rootStyle.removeProperty('--wf-accent');
      rootStyle.removeProperty('--wf-accent-hover');
      rootStyle.removeProperty('--wf-accent-soft');
      return;
    }
    const isDark = snapshot.resolvedTheme === 'dark';
    const hex = isDark
      ? focusedAccount.accentHexDark
      : focusedAccount.accentHexLight;
    if (!hex) {
      rootStyle.removeProperty('--wf-accent');
      rootStyle.removeProperty('--wf-accent-hover');
      rootStyle.removeProperty('--wf-accent-soft');
      return;
    }
    rootStyle.setProperty('--wf-accent', hex);
    rootStyle.setProperty('--wf-accent-hover', hex);
    rootStyle.setProperty('--wf-accent-soft', `${hex}24`);
  }, [
    snapshot?.settings.dynamicAccent,
    snapshot?.resolvedTheme,
    focusedAccount?.id,
    focusedAccount?.accentHexLight,
    focusedAccount?.accentHexDark,
  ]);

  if (!snapshot) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[var(--wf-canvas)] text-[var(--wf-secondary)] text-[13px]">
        Memulai MuseLihat…
      </div>
    );
  }

  const cycleTheme = () => {
    const order: ThemeMode[] = ['light', 'dark', 'system'];
    const idx = order.indexOf(snapshot.settings.theme);
    const next = order[(idx + 1) % order.length];
    void window.museLihat.updateSettings({ theme: next });
  };

  const handleSaveAccount = async (draft: AccountDraft, editingId?: string) => {
    if (editingId) {
      await window.museLihat.updateAccount(editingId, draft);
    } else {
      await window.museLihat.createAccount(draft);
    }
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) =>
    window.museLihat.updateSettings(patch);

  const toggleBroadcastBar = () => {
    setTheaterOpen(false);
    setBroadcastOpen((v) => !v);
  };

  const openHandoffDialog = (targetId: string | null = null) => {
    setHandoffTargetId(targetId);
    void openModalWithBackdrop(() => setHandoffModalOpen(true));
  };

  const handleExecuteHandoff = async (req: HandoffRequest) => {
    const res = await window.museLihat.handoffConversation(req);
    const isEn = snapshot.resolvedLanguage === 'en-US';
    const targetName =
      snapshot.accounts.find((a) => a.id === req.targetAccountId)?.name ?? '';
    if (res.ok) {
      showToast(
        req.autoSend
          ? isEn
            ? `Context handed off & sent to "${targetName}"`
            : `Konteks diteruskan & dikirim ke "${targetName}"`
          : isEn
            ? `Context pre-filled into "${targetName}"`
            : `Konteks berhasil diisi ke "${targetName}"`
      );
    } else {
      showToast(
        res.error || (isEn ? 'Handoff failed' : 'Gagal meneruskan percakapan'),
        true
      );
    }
  };

  const handleInjectContextCard = async (
    cardId: string,
    accountId: string,
    autoSend: boolean
  ) => {
    const res = await window.museLihat.injectContextCard(cardId, accountId, autoSend);
    const isEn = snapshot.resolvedLanguage === 'en-US';
    const targetName = snapshot.accounts.find((a) => a.id === accountId)?.name ?? '';
    if (res.ok) {
      showToast(
        autoSend
          ? isEn
            ? `Context card sent to "${targetName}"`
            : `Kartu konteks dikirim ke "${targetName}"`
          : isEn
            ? `Context card pre-filled into "${targetName}"`
            : `Kartu konteks diisi ke kolom input "${targetName}"`
      );
    } else {
      showToast(res.error || (isEn ? 'Injection failed' : 'Gagal menyisipkan kartu konteks'), true);
    }
  };

  return (
    <I18nProvider lang={snapshot.resolvedLanguage}>
      <div className="h-screen w-screen flex flex-col bg-[var(--wf-canvas)] text-[var(--wf-ink)] overflow-hidden">
        <TitleBar
          accounts={snapshot.accounts}
          focusedAccount={focusedAccount}
          focusedRuntime={focusedRuntime}
          sidebarCollapsed={snapshot.settings.sidebarCollapsed}
          split={snapshot.split}
          isMaximized={snapshot.isMaximized}
          isAlwaysOnTop={snapshot.isAlwaysOnTop}
          isMiniMode={snapshot.isMiniMode}
          platform={snapshot.platform}
          hasPin={Boolean(snapshot.settings.pinHash)}
          totalTaskCount={totalTaskCount}
          extensionsCount={snapshot.extensions?.length ?? 0}
          contextCardsCount={snapshot.contextCards?.length ?? 0}
          updateDownloadedVersion={
            updateState.status === 'downloaded' ? updateState.latestVersion : undefined
          }
          hasDownloads={downloads.length > 0}
          downloadsOpen={downloadsOpen}
          findOpen={findOpen}
          broadcastOpen={broadcastOpen}
          onToggleSidebar={() =>
            void window.museLihat.updateSettings({
              sidebarCollapsed: !snapshot.settings.sidebarCollapsed,
            })
          }
          onSelectAccount={(id) => void window.museLihat.activateAccount(id)}
          onToggleFind={() => setFindOpen((v) => !v)}
          onToggleBroadcast={toggleBroadcastBar}
          onOpenHandoff={() => openHandoffDialog(null)}
          onToggleDownloads={() => setDownloadsOpen((v) => !v)}
          onOpenCommandPalette={() =>
            void openModalWithBackdrop(() => setCommandPaletteOpen(true))
          }
          onOpenTasks={() =>
            void openModalWithBackdrop(() => setTasksModalOpen(true))
          }
          onOpenExtensions={() => {
            setExtensionsOpenCreateSkill(false);
            void openModalWithBackdrop(() => setExtensionsModalOpen(true));
          }}
          onOpenContextCards={() =>
            void openModalWithBackdrop(() => setContextCardsModalOpen(true))
          }
          proxyActive={Boolean(snapshot.settings.globalProxyUrl.trim())}
          onOpenProxyVpn={() =>
            void openModalWithBackdrop(() => setProxyVpnModalOpen(true))
          }
          onToggleSplit={(secondaryId) =>
            void window.museLihat.setSplitEnabled(!snapshot.split.enabled, secondaryId)
          }
          onCreateTab={() => void window.museLihat.createTab()}
          onToggleAlwaysOnTop={() => void window.museLihat.toggleAlwaysOnTop()}
          onToggleMiniMode={() => void window.museLihat.toggleMiniMode()}
          onLockApp={() => window.museLihat.lockApp()}
          onInstallUpdate={() => window.museLihat.installUpdate()}
        />

        <div
          className={`flex-1 min-h-0 flex pb-3 gap-1 ${
            snapshot.isMiniMode ? 'px-2.5' : 'pr-3'
          }`}
        >
          {!snapshot.isMiniMode && (
            <Sidebar
              accounts={snapshot.accounts}
              runtime={snapshot.runtime}
              activeAccountId={snapshot.activeAccountId}
              split={snapshot.split}
              collapsed={snapshot.settings.sidebarCollapsed}
              theme={snapshot.settings.theme}
              totalMemoryMB={totalMemoryMB}
              hasUpdateAvailable={
                updateState.status === 'available' || updateState.status === 'downloaded'
              }
              onSelectAccount={(id) => void window.museLihat.activateAccount(id)}
              onOpenInSplit={(id) => void window.museLihat.setSplitEnabled(true, id)}
              onReorderAccounts={(orderedIds) => void window.museLihat.reorderAccounts(orderedIds)}
              onAddAccount={() => {
                setEditingAccount(null);
                void openModalWithBackdrop(() => setAccountModalOpen(true));
              }}
              onHibernateInactive={() => void window.museLihat.hibernateInactive()}
              onHibernateGroup={(groupName) =>
                void window.museLihat.hibernateGroup(groupName)
              }
              onSetTheme={(mode) => void window.museLihat.updateSettings({ theme: mode })}
              onOpenSettings={() =>
                void openModalWithBackdrop(() => setSettingsModalOpen(true))
              }
            />
          )}

          <main className="flex-1 min-w-0 min-h-0 flex flex-col">
            <SplitBar
              accounts={snapshot.accounts}
              runtime={snapshot.runtime}
              split={snapshot.split}
              theaterOpen={theaterOpen}
              broadcastOpen={broadcastOpen}
              onFocusPane={(pane) => void window.museLihat.setFocusedPane(pane)}
              onToggleTheater={() => {
                setBroadcastOpen(false);
                setTheaterOpen((v) => !v);
              }}
              onToggleBroadcast={toggleBroadcastBar}
              onCloseSplit={() => {
                setTheaterOpen(false);
                void window.museLihat.setSplitEnabled(false);
              }}
            />

            <BroadcastBar
              open={broadcastOpen}
              accounts={snapshot.accounts}
              activeAccountId={snapshot.activeAccountId}
              split={snapshot.split}
              onClose={() => setBroadcastOpen(false)}
            />

            <TheaterBar
              open={theaterOpen}
              accounts={snapshot.accounts}
              split={snapshot.split}
              onClose={() => setTheaterOpen(false)}
            />

            {focusedAccount && focusedRuntime && (
              <TabStrip
                accountId={focusedAccount.id}
                tabs={focusedRuntime.tabs}
                activeTabId={focusedRuntime.activeTabId}
                accentHex={ACCENT_PALETTES[focusedAccount.color].hex}
                onSwitchTab={(acctId, tabId) =>
                  void window.museLihat.switchTab(acctId, tabId)
                }
                onCloseTab={(acctId, tabId) =>
                  void window.museLihat.closeTab(acctId, tabId)
                }
                onCreateTab={(acctId) => void window.museLihat.createTab(acctId)}
              />
            )}

            <FindBar
              open={findOpen}
              matchInfo={findMatchInfo}
              onClose={() => setFindOpen(false)}
            />

            <StagePlaceholder
              accounts={snapshot.accounts}
              activeAccount={focusedAccount}
              activeRuntime={focusedRuntime}
              split={snapshot.split}
              backdropImage={backdropImage}
              overlayActive={anyOverlayOpen || snapshot.isLocked}
              stageRef={stageRef}
              onAddAccount={() => {
                setEditingAccount(null);
                void openModalWithBackdrop(() => setAccountModalOpen(true));
              }}
              onRetry={(accountId) => window.museLihat.reload(accountId, false)}
              onUpdateSplitRatio={(ratio, commit = true) =>
                void window.museLihat.setSplitRatio(ratio, commit)
              }
            />

            <DownloadBar
              open={downloadsOpen}
              downloads={downloads}
              accounts={snapshot.accounts}
              onClose={() => setDownloadsOpen(false)}
              onClearCompleted={() =>
                setDownloads((prev) => prev.filter((d) => d.state === 'progressing'))
              }
            />
          </main>
        </div>

        <Suspense fallback={null}>
          {accountModalOpen && (
            <AccountModal
              open={accountModalOpen}
              editingAccount={editingAccount}
              defaultUrl={snapshot.settings.defaultUrl}
              nextIndex={snapshot.accounts.length + 1}
              onClose={() => {
                setAccountModalOpen(false);
                setEditingAccount(null);
              }}
              onSave={handleSaveAccount}
            />
          )}

          {settingsModalOpen && (
            <SettingsModal
              open={settingsModalOpen}
              settings={snapshot.settings}
              webdavStatus={snapshot.webdavStatus}
              appVersion={snapshot.appVersion}
              totalMemoryMB={totalMemoryMB}
              updateState={updateState}
              onClose={() => setSettingsModalOpen(false)}
              onUpdateSettings={handleUpdateSettings}
              onHibernateInactive={() => window.museLihat.hibernateInactive()}
              onCheckUpdates={async () => {
                await window.museLihat.checkForUpdates();
              }}
              onDownloadUpdate={() => window.museLihat.downloadUpdate()}
              onInstallUpdate={() => window.museLihat.installUpdate()}
            />
          )}

          {tasksModalOpen && (
            <TasksModal
              open={tasksModalOpen}
              accounts={snapshot.accounts}
              onClose={() => setTasksModalOpen(false)}
              onSelectAccount={(id) => void window.museLihat.activateAccount(id)}
            />
          )}

          {extensionsModalOpen && (
            <ExtensionsModal
              open={extensionsModalOpen}
              accounts={snapshot.accounts}
              activeAccountId={snapshot.activeAccountId}
              extensions={snapshot.extensions ?? []}
              initialCreateSkill={extensionsOpenCreateSkill}
              onClose={() => {
                setExtensionsModalOpen(false);
                setExtensionsOpenCreateSkill(false);
              }}
              onSelectAccount={(id) => void window.museLihat.activateAccount(id)}
            />
          )}

          {handoffModalOpen && (
            <HandoffModal
              open={handoffModalOpen}
              accounts={snapshot.accounts}
              sourceAccountId={focusedAccount?.id ?? snapshot.activeAccountId}
              initialTargetAccountId={handoffTargetId}
              onClose={() => setHandoffModalOpen(false)}
              onExecuteHandoff={handleExecuteHandoff}
            />
          )}

          {contextCardsModalOpen && (
            <ContextCardsModal
              open={contextCardsModalOpen}
              accounts={snapshot.accounts}
              focusedAccountId={focusedAccount?.id ?? snapshot.activeAccountId}
              cards={snapshot.contextCards ?? []}
              onClose={() => setContextCardsModalOpen(false)}
              onInjectCard={handleInjectContextCard}
            />
          )}

          {proxyVpnModalOpen && (
            <ProxyVpnModal
              open={proxyVpnModalOpen}
              accounts={snapshot.accounts}
              settings={snapshot.settings}
              onClose={() => setProxyVpnModalOpen(false)}
              onUpdateSettings={handleUpdateSettings}
              onUpdateAccount={(id, patch) => window.museLihat.updateAccount(id, patch)}
            />
          )}
        </Suspense>

        <CommandPalette
          open={commandPaletteOpen}
          accounts={snapshot.accounts}
          split={snapshot.split}
          hasFocusedAccount={Boolean(focusedAccount)}
          hasPin={Boolean(snapshot.settings.pinHash)}
          isAlwaysOnTop={snapshot.isAlwaysOnTop}
          platform={snapshot.platform}
          onClose={() => setCommandPaletteOpen(false)}
          onSelectAccount={(id) => void window.museLihat.activateAccount(id)}
          onOpenInSplit={(id) => void window.museLihat.setSplitEnabled(true, id)}
          onAddAccount={() => {
            setEditingAccount(null);
            void openModalWithBackdrop(() => setAccountModalOpen(true));
          }}
          onCreateTab={() => void window.museLihat.createTab()}
          onToggleAlwaysOnTop={() => void window.museLihat.toggleAlwaysOnTop()}
          onToggleMiniMode={() => void window.museLihat.toggleMiniMode()}
          onToggleBroadcast={toggleBroadcastBar}
          onOpenHandoff={() => openHandoffDialog(null)}
          onOpenTasks={() =>
            void openModalWithBackdrop(() => setTasksModalOpen(true))
          }
          onOpenExtensions={() => {
            setExtensionsOpenCreateSkill(false);
            void openModalWithBackdrop(() => setExtensionsModalOpen(true));
          }}
          onAddSkill={() => {
            setExtensionsOpenCreateSkill(true);
            void openModalWithBackdrop(() => setExtensionsModalOpen(true));
          }}
          onOpenContextCards={() =>
            void openModalWithBackdrop(() => setContextCardsModalOpen(true))
          }
          onPopOutFocused={() => {
            if (focusedAccount) void window.museLihat.popOutAccount(focusedAccount.id);
          }}
          onLockApp={() => window.museLihat.lockApp()}
          onHibernateInactive={() => void window.museLihat.hibernateInactive()}
          onCycleTheme={cycleTheme}
          onOpenSettings={() =>
            void openModalWithBackdrop(() => setSettingsModalOpen(true))
          }
          onCheckUpdates={() => {
            void openModalWithBackdrop(() => setSettingsModalOpen(true));
            void window.museLihat.checkForUpdates();
          }}
        />

        {toastMessage && (
          <div
            className={`fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-full text-[12px] font-medium shadow-[var(--wf-shadow-card)] border backdrop-blur-md transition-all ${
              toastMessage.isError
                ? 'bg-[var(--wf-page)] border-[var(--wf-flag)]/40 text-[var(--wf-flag)]'
                : 'bg-[var(--wf-page)] border-[var(--wf-accent)]/35 text-[var(--wf-ink)]'
            }`}
          >
            {toastMessage.text}
          </div>
        )}

        <LockScreen
          open={snapshot.isLocked}
          onUnlock={(pin) => window.museLihat.unlockApp(pin)}
        />
      </div>
    </I18nProvider>
  );
};

export default App;
