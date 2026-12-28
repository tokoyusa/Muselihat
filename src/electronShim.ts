import type {
  AcceleratorCommand,
  Account,
  AccountDraft,
  AccountRuntimeState,
  AccountTab,
  AppSettings,
  AppSnapshot,
  BroadcastResult,
  ContextActionEvent,
  ContextCard,
  ContextCardDraft,
  DownloadItem,
  HandoffContextResult,
  HandoffRequest,
  MuseLihatAPI,
  FreeProxyItem,
  FreeProxyQuery,
  FreeProxyResult,
  ProxyProtocol,
  ProxyTestResult,
  QuickAskPayload,
  QuickAskSubmitRequest,
  ResolvedLanguage,
  SharedExtension,
  SharedExtensionDraft,
  SnipCapturePayload,
  SnipRect,
  SplitState,
  StageBounds,
  UpdateState,
  VpnAppId,
  WebDavSettingsPublic,
  WebDavUpdateInput,
} from './types';

const STORAGE_KEY = 'muselihat_web_config_v2';
const LEGACY_STORAGE_KEY = 'muselihat_web_config_v1';
const APP_VERSION = '1.6.6';

interface StoredWebConfig {
  version: number;
  accounts: Account[];
  settings: AppSettings;
  extensions: SharedExtension[];
  contextCards: ContextCard[];
  activeAccountId: string | null;
  split: SplitState;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  language: 'id-ID',
  sidebarCollapsed: false,
  defaultUrl: 'https://muse.ai',
  globalProxyUrl: '',
  autoHibernateMinutes: 30,
  minimizeToTray: true,
  globalShortcut: 'Alt+Shift+M',
  quickAskShortcut: 'Alt+Shift+Q',
  screenshotShortcut: 'Alt+Shift+S',
  muteNotifications: false,
  notifyOnReplyComplete: true,
  autoCheckUpdates: true,
  enableMica: false,
  pinHash: '',
  autoLockMinutes: 0,
  preloadAccounts: true,
  maxActiveAccounts: 3,
  dynamicAccent: true,
  webdavUrl: '',
  webdavUsername: '',
  githubRepo: '',
};

const DEFAULT_SPLIT: SplitState = {
  enabled: false,
  primaryId: null,
  secondaryId: null,
  focusedPane: 'primary',
  ratio: 0.5,
};

function genId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function hashPin(pin: string): Promise<string> {
  if (!pin) return '';
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(`muselihat:${pin}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return btoa(`muselihat:${pin}`);
}

function resolveTheme(mode: AppSettings['theme']): 'light' | 'dark' {
  if (mode === 'light' || mode === 'dark') return mode;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function resolveLanguage(mode: AppSettings['language']): ResolvedLanguage {
  if (mode === 'id-ID' || mode === 'en-US' || mode === 'zh-CN') return mode;
  if (typeof navigator !== 'undefined') {
    const lang = navigator.language.toLowerCase();
    if (lang.startsWith('en')) return 'en-US';
    if (lang.startsWith('zh')) return 'zh-CN';
  }
  return 'id-ID';
}

function createStarterConfig(): StoredWebConfig {
  return {
    version: 1,
    accounts: [],
    settings: { ...DEFAULT_SETTINGS },
    extensions: [],
    contextCards: [],
    activeAccountId: null,
    split: { ...DEFAULT_SPLIT },
  };
}

function loadConfig(): StoredWebConfig {
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredWebConfig>;
      const accounts = Array.isArray(parsed.accounts) ? parsed.accounts : [];
      const settings: AppSettings = { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) };
      const extensions = Array.isArray(parsed.extensions) ? parsed.extensions : [];
      const contextCards = Array.isArray(parsed.contextCards) ? parsed.contextCards : [];
      const split: SplitState = { ...DEFAULT_SPLIT, ...(parsed.split ?? {}) };
      const activeAccountId =
        parsed.activeAccountId && accounts.some((a) => a.id === parsed.activeAccountId)
          ? parsed.activeAccountId
          : (accounts[0]?.id ?? null);
      return {
        version: 1,
        accounts,
        settings,
        extensions,
        contextCards,
        activeAccountId,
        split,
      };
    }
  } catch {
    // Ignore storage parse failures and fall back to starter config
  }
  const initial = createStarterConfig();
  saveConfig(initial);
  return initial;
}

function saveConfig(config: StoredWebConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

function makeTab(account: Account, url?: string): AccountTab {
  return {
    id: genId(),
    title: account.name,
    url: url || account.url,
    loading: false,
  };
}

function makeRuntime(account: Account, active = false): AccountRuntimeState {
  const tab = makeTab(account);
  return {
    status: active ? 'active' : 'sleeping',
    currentUrl: account.url,
    pageTitle: account.name,
    canGoBack: false,
    canGoForward: false,
    hasUnread: false,
    isGenerating: false,
    lastActiveAt: Date.now(),
    tabs: [tab],
    activeTabId: tab.id,
    memoryMB: active ? 48 : 0,
    authExpired: false,
  };
}

function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return 'https://muse.ai';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return `https://muse.ai/?q=${encodeURIComponent(trimmed)}`;
}

export function installMuseLihatWebShim(): void {
  if (typeof window === 'undefined' || window.museLihat) return;

  const config: StoredWebConfig = loadConfig();
  const runtime: Record<string, AccountRuntimeState> = {};
  const navHistory = new Map<string, { stack: string[]; index: number }>();

  for (const acct of config.accounts) {
    const isActive =
      acct.id === config.activeAccountId ||
      (config.split.enabled &&
        (acct.id === config.split.primaryId || acct.id === config.split.secondaryId));
    runtime[acct.id] = makeRuntime(acct, isActive);
    navHistory.set(acct.id, { stack: [acct.url], index: 0 });
  }

  let isMaximized = false;
  let isAlwaysOnTop = false;
  let isLocked = Boolean(config.settings.pinHash);
  let isMiniMode = false;
  let webdavHasPassword = false;
  let webdavHasPassphrase = false;
  let updateState: UpdateState = {
    status: 'idle',
    currentVersion: APP_VERSION,
    canAutoInstall: false,
  };

  const snapshotListeners = new Set<(snap: AppSnapshot) => void>();
  const downloadListeners = new Set<(item: DownloadItem) => void>();
  const accelListeners = new Set<(cmd: AcceleratorCommand) => void>();
  const contextListeners = new Set<(evt: ContextActionEvent) => void>();
  const findListeners = new Set<(res: { activeMatchOrdinal: number; matches: number }) => void>();
  const updateListeners = new Set<(state: UpdateState) => void>();
  const quickAskListeners = new Set<(payload: QuickAskPayload) => void>();

  const getWebDavPublicStatus = (): WebDavSettingsPublic => ({
    url: config.settings.webdavUrl || '',
    username: config.settings.webdavUsername || '',
    hasPassword: webdavHasPassword,
    hasPassphrase: webdavHasPassphrase,
    lastSyncAt: config.settings.webdavLastSyncAt,
  });

  const getSnapshot = (): AppSnapshot => ({
    accounts: config.accounts,
    runtime: { ...runtime },
    settings: { ...config.settings },
    extensions: [...config.extensions],
    contextCards: [...config.contextCards],
    webdavStatus: getWebDavPublicStatus(),
    activeAccountId: config.activeAccountId,
    split: { ...config.split },
    resolvedTheme: resolveTheme(config.settings.theme),
    resolvedLanguage: resolveLanguage(config.settings.language),
    isMaximized,
    isAlwaysOnTop,
    isLocked,
    micaActive: false,
    isMiniMode,
    platform: 'linux',
    appVersion: APP_VERSION,
  });

  const emitSnapshot = (): void => {
    saveConfig(config);
    const snap = getSnapshot();
    snapshotListeners.forEach((cb) => cb(snap));
  };

  const emitUpdate = (): void => {
    const next = { ...updateState };
    updateListeners.forEach((cb) => cb(next));
  };

  const getFocusedAccountId = (overrideId?: string): string | null => {
    if (overrideId) return overrideId;
    if (config.split.enabled) {
      return config.split.focusedPane === 'secondary' && config.split.secondaryId
        ? config.split.secondaryId
        : config.split.primaryId;
    }
    return config.activeAccountId;
  };

  const ensureRuntime = (account: Account): AccountRuntimeState => {
    if (!runtime[account.id]) {
      runtime[account.id] = makeRuntime(account, true);
      navHistory.set(account.id, { stack: [account.url], index: 0 });
    }
    return runtime[account.id];
  };

  // Follow OS theme changes when theme === 'system'
  if (typeof window.matchMedia === 'function') {
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onSchemeChange = () => {
      if (config.settings.theme === 'system') emitSnapshot();
    };
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onSchemeChange);
    }
  }

  const getQuickAskPayload = (): QuickAskPayload => ({
    accounts: config.accounts,
    activeAccountId: config.activeAccountId,
    resolvedTheme: resolveTheme(config.settings.theme),
    resolvedLanguage: resolveLanguage(config.settings.language),
    screenshotDataUrl: null,
    contextCards: config.contextCards,
  });

  const api: MuseLihatAPI = {
    getInitialSnapshot: async () => getSnapshot(),

    createAccount: async (draft: AccountDraft) => {
      const account: Account = {
        ...draft,
        id: genId(),
        createdAt: Date.now(),
      };
      config.accounts = [...config.accounts, account];
      runtime[account.id] = makeRuntime(account, true);
      navHistory.set(account.id, { stack: [account.url], index: 0 });
      config.activeAccountId = account.id;
      if (!config.split.primaryId) config.split.primaryId = account.id;
      else if (!config.split.secondaryId) config.split.secondaryId = account.id;
      emitSnapshot();
      return account;
    },

    updateAccount: async (id: string, patch: Partial<Account>) => {
      config.accounts = config.accounts.map((a) =>
        a.id === id ? { ...a, ...patch, id: a.id, createdAt: a.createdAt } : a
      );
      const updated = config.accounts.find((a) => a.id === id);
      if (updated && runtime[id] && patch.url && patch.url !== runtime[id].currentUrl) {
        runtime[id] = { ...runtime[id], currentUrl: patch.url, pageTitle: updated.name };
      }
      emitSnapshot();
    },

    deleteAccount: async (id: string) => {
      config.accounts = config.accounts.filter((a) => a.id !== id);
      delete runtime[id];
      navHistory.delete(id);
      if (config.activeAccountId === id) {
        config.activeAccountId = config.accounts[0]?.id ?? null;
      }
      if (config.split.primaryId === id) {
        config.split.primaryId = config.accounts[0]?.id ?? null;
      }
      if (config.split.secondaryId === id) {
        config.split.secondaryId =
          config.accounts.find((a) => a.id !== config.split.primaryId)?.id ?? null;
        if (!config.split.secondaryId) config.split.enabled = false;
      }
      config.extensions = config.extensions.map((ext) => ({
        ...ext,
        installedAccountIds: ext.installedAccountIds.filter((aid) => aid !== id),
      }));
      emitSnapshot();
    },

    reorderAccounts: async (orderedIds: string[]) => {
      const map = new Map(config.accounts.map((a) => [a.id, a]));
      const next: Account[] = [];
      for (const id of orderedIds) {
        const item = map.get(id);
        if (item) {
          next.push(item);
          map.delete(id);
        }
      }
      for (const rest of map.values()) next.push(rest);
      config.accounts = next;
      emitSnapshot();
    },

    activateAccount: async (id: string, pane?: 'primary' | 'secondary') => {
      const account = config.accounts.find((a) => a.id === id);
      if (!account) return;
      const rt = ensureRuntime(account);
      runtime[id] = { ...rt, status: 'active', lastActiveAt: Date.now(), hasUnread: false, memoryMB: rt.memoryMB || 48 };
      if (config.split.enabled && pane) {
        if (pane === 'secondary') config.split.secondaryId = id;
        else config.split.primaryId = id;
        config.split.focusedPane = pane;
      } else if (config.split.enabled) {
        if (config.split.secondaryId === id) {
          config.split.focusedPane = 'secondary';
        } else {
          config.split.primaryId = id;
          config.split.focusedPane = 'primary';
        }
      }
      config.activeAccountId = id;
      emitSnapshot();
    },

    hibernateAccount: async (id: string) => {
      const rt = runtime[id];
      if (!rt) return;
      runtime[id] = { ...rt, status: 'sleeping', memoryMB: 0 };
      emitSnapshot();
    },

    hibernateInactive: async () => {
      const keepIds = new Set<string>();
      if (config.activeAccountId) keepIds.add(config.activeAccountId);
      if (config.split.enabled) {
        if (config.split.primaryId) keepIds.add(config.split.primaryId);
        if (config.split.secondaryId) keepIds.add(config.split.secondaryId);
      }
      for (const id of Object.keys(runtime)) {
        if (!keepIds.has(id)) {
          runtime[id] = { ...runtime[id], status: 'sleeping', memoryMB: 0 };
        }
      }
      emitSnapshot();
    },

    hibernateGroup: async (groupName: string) => {
      for (const acct of config.accounts) {
        const g = (acct.group ?? '').trim();
        const matches = groupName === '__UNGROUPED__' ? !g : g === groupName;
        if (matches && runtime[acct.id] && acct.id !== config.activeAccountId) {
          runtime[acct.id] = { ...runtime[acct.id], status: 'sleeping', memoryMB: 0 };
        }
      }
      emitSnapshot();
    },

    clearAccountSession: async (id: string) => {
      const account = config.accounts.find((a) => a.id === id);
      if (!account) return;
      runtime[id] = makeRuntime(account, id === config.activeAccountId);
      emitSnapshot();
    },

    syncAccountProfile: async (accountId: string) => {
      const account = config.accounts.find((a) => a.id === accountId);
      return account ? { name: account.name, avatarUrl: account.avatarUrl } : null;
    },

    setSplitEnabled: async (enabled: boolean, secondaryId?: string | null) => {
      if (!enabled) {
        config.split = { ...config.split, enabled: false, focusedPane: 'primary' };
      } else {
        const primary = config.activeAccountId ?? config.accounts[0]?.id ?? null;
        const secondary =
          (secondaryId && secondaryId !== primary ? secondaryId : null) ??
          config.accounts.find((a) => a.id !== primary)?.id ??
          null;
        if (primary && secondary) {
          config.split = {
            ...config.split,
            enabled: true,
            primaryId: primary,
            secondaryId: secondary,
            focusedPane: 'primary',
          };
          const pAcct = config.accounts.find((a) => a.id === primary);
          const sAcct = config.accounts.find((a) => a.id === secondary);
          if (pAcct) runtime[primary] = { ...ensureRuntime(pAcct), status: 'active', memoryMB: runtime[primary]?.memoryMB || 48 };
          if (sAcct) runtime[secondary] = { ...ensureRuntime(sAcct), status: 'active', memoryMB: runtime[secondary]?.memoryMB || 48 };
        }
      }
      emitSnapshot();
    },

    setFocusedPane: async (pane: 'primary' | 'secondary') => {
      config.split = { ...config.split, focusedPane: pane };
      const targetId = pane === 'secondary' ? config.split.secondaryId : config.split.primaryId;
      if (targetId) config.activeAccountId = targetId;
      emitSnapshot();
    },

    setSplitRatio: async (ratio: number, commit = true) => {
      config.split = { ...config.split, ratio: Math.min(0.75, Math.max(0.25, ratio)) };
      if (commit) emitSnapshot();
    },

    setStageBounds: (_bounds: StageBounds) => {},

    setOverlayVisible: (_visible: boolean) => {},

    captureStageSnapshot: async () => null,

    createTab: async (accountId?: string, url?: string) => {
      const id = getFocusedAccountId(accountId);
      const account = config.accounts.find((a) => a.id === id);
      if (!account) return;
      const rt = ensureRuntime(account);
      const nextTab = makeTab(account, url ? normalizeUrl(url) : account.url);
      runtime[account.id] = {
        ...rt,
        status: 'active',
        tabs: [...rt.tabs, nextTab],
        activeTabId: nextTab.id,
        currentUrl: nextTab.url,
      };
      emitSnapshot();
    },

    switchTab: async (accountId: string, tabId: string) => {
      const rt = runtime[accountId];
      if (!rt) return;
      const tab = rt.tabs.find((t) => t.id === tabId);
      if (!tab) return;
      runtime[accountId] = { ...rt, activeTabId: tab.id, currentUrl: tab.url };
      emitSnapshot();
    },

    closeTab: async (accountId: string, tabId: string) => {
      const rt = runtime[accountId];
      if (!rt || rt.tabs.length <= 1) return;
      const nextTabs = rt.tabs.filter((t) => t.id !== tabId);
      const nextActive =
        rt.activeTabId === tabId
          ? nextTabs[Math.max(0, nextTabs.length - 1)]
          : nextTabs.find((t) => t.id === rt.activeTabId) ?? nextTabs[0];
      runtime[accountId] = {
        ...rt,
        tabs: nextTabs,
        activeTabId: nextActive.id,
        currentUrl: nextActive.url,
      };
      emitSnapshot();
    },

    toggleAlwaysOnTop: async () => {
      isAlwaysOnTop = !isAlwaysOnTop;
      emitSnapshot();
      return isAlwaysOnTop;
    },

    toggleMiniMode: async () => {
      isMiniMode = !isMiniMode;
      emitSnapshot();
      return isMiniMode;
    },

    popOutAccount: async (_accountId: string) => {},

    setAccountCooldown: async (accountId: string, minutes: number | null, label?: string) => {
      const cooldownUntil = minutes && minutes > 0 ? Date.now() + minutes * 60_000 : null;
      config.accounts = config.accounts.map((a) =>
        a.id === accountId ? { ...a, cooldownUntil, cooldownLabel: label } : a
      );
      emitSnapshot();
    },

    theaterExtractLastReply: async (_accountId: string) => null,
    theaterSendText: async (_accountId: string, _text: string, _autoSend: boolean) => true,
    theaterNewSideChat: async (_accountId: string) => true,

    extractConversationContext: async (
      _accountId: string,
      _maxMessages?: number
    ): Promise<HandoffContextResult> => ({
      messages: [],
      formatted: '',
    }),

    handoffConversation: async (req: HandoffRequest) => {
      const target = config.accounts.find((a) => a.id === req.targetAccountId);
      if (!target) return { ok: false, error: 'Akun tujuan tidak ditemukan' };
      config.activeAccountId = target.id;
      if (req.sourceCooldownMinutes && req.sourceCooldownMinutes > 0) {
        const until = Date.now() + req.sourceCooldownMinutes * 60_000;
        config.accounts = config.accounts.map((a) =>
          a.id === req.sourceAccountId ? { ...a, cooldownUntil: until } : a
        );
      }
      emitSnapshot();
      return { ok: true };
    },

    broadcastPrompt: async (
      targetAccountIds: string[],
      _text: string,
      options?: { openNewSideChat?: boolean; splitFirstTwo?: boolean }
    ): Promise<BroadcastResult> => {
      if (options?.splitFirstTwo && targetAccountIds.length >= 2) {
        config.split = {
          ...config.split,
          enabled: true,
          primaryId: targetAccountIds[0],
          secondaryId: targetAccountIds[1],
          focusedPane: 'primary',
        };
        emitSnapshot();
      }
      return {
        results: targetAccountIds.map((accountId) => ({ accountId, ok: true })),
      };
    },

    addContextCard: async (draft: ContextCardDraft) => {
      const now = Date.now();
      const card: ContextCard = {
        ...draft,
        id: genId(),
        createdAt: now,
        updatedAt: now,
      };
      config.contextCards = [card, ...config.contextCards];
      emitSnapshot();
      return card;
    },

    updateContextCard: async (id: string, patch: Partial<ContextCard>) => {
      config.contextCards = config.contextCards.map((c) =>
        c.id === id ? { ...c, ...patch, id: c.id, createdAt: c.createdAt, updatedAt: Date.now() } : c
      );
      emitSnapshot();
    },

    deleteContextCard: async (id: string) => {
      config.contextCards = config.contextCards.filter((c) => c.id !== id);
      emitSnapshot();
    },

    injectContextCard: async (cardId: string, accountId: string, _autoSend: boolean) => {
      const card = config.contextCards.find((c) => c.id === cardId);
      const acct = config.accounts.find((a) => a.id === accountId);
      if (!card || !acct) return { ok: false, error: 'Kartu konteks atau akun tidak ditemukan' };
      try {
        await navigator.clipboard.writeText(card.content);
      } catch {
        // Clipboard permission optional
      }
      config.activeAccountId = accountId;
      emitSnapshot();
      return { ok: true };
    },

    openQuickAsk: async () => {
      const payload = getQuickAskPayload();
      quickAskListeners.forEach((cb) => cb(payload));
    },

    startRegionScreenshot: async () => {},

    getQuickAskState: async () => getQuickAskPayload(),

    submitQuickAsk: async (_req: QuickAskSubmitRequest) => ({ ok: true }),

    clearQuickAskScreenshot: async () => {},

    closeQuickAsk: () => {},

    onQuickAskUpdated: (cb: (payload: QuickAskPayload) => void) => {
      quickAskListeners.add(cb);
      return () => quickAskListeners.delete(cb);
    },

    getSnipCapture: async (): Promise<SnipCapturePayload | null> => null,
    submitSnipRect: async (_rect: SnipRect) => {},
    cancelSnip: () => {},

    saveWebDavConfig: async (input: WebDavUpdateInput) => {
      config.settings = {
        ...config.settings,
        webdavUrl: input.url,
        webdavUsername: input.username,
      };
      if (typeof input.password === 'string') webdavHasPassword = Boolean(input.password);
      if (typeof input.passphrase === 'string') webdavHasPassphrase = Boolean(input.passphrase);
      emitSnapshot();
      return { ok: true };
    },

    testWebDavConnection: async () => ({
      ok: false,
      error: 'Sinkronisasi WebDAV memerlukan aplikasi desktop MuseLihat (dibatasi CORS di browser).',
    }),

    pushWebDavSync: async () => ({
      ok: false,
      error: 'Sinkronisasi WebDAV memerlukan aplikasi desktop MuseLihat.',
    }),

    pullWebDavSync: async () => ({
      ok: false,
      error: 'Sinkronisasi WebDAV memerlukan aplikasi desktop MuseLihat.',
    }),

    addExtension: async (draft: SharedExtensionDraft) => {
      const now = Date.now();
      const ext: SharedExtension = {
        ...draft,
        id: genId(),
        createdAt: now,
        updatedAt: now,
      };
      config.extensions = [...config.extensions, ext];
      emitSnapshot();
      return ext;
    },

    updateExtension: async (id: string, patch: Partial<SharedExtension>) => {
      config.extensions = config.extensions.map((e) =>
        e.id === id ? { ...e, ...patch, id: e.id, createdAt: e.createdAt, updatedAt: Date.now() } : e
      );
      emitSnapshot();
    },

    deleteExtension: async (id: string) => {
      config.extensions = config.extensions.filter((e) => e.id !== id);
      emitSnapshot();
    },

    auditAccountExtensions: async (_accountId: string) => true,

    importExtensionsFromReply: async (_accountId: string) => ({
      ok: true,
      imported: 0,
    }),

    syncExtensionToAccount: async (extensionId: string, targetAccountId: string) => {
      config.extensions = config.extensions.map((e) => {
        if (e.id !== extensionId) return e;
        const merged = Array.from(new Set([...e.installedAccountIds, targetAccountId]));
        return { ...e, installedAccountIds: merged, updatedAt: Date.now() };
      });
      emitSnapshot();
      return { ok: true };
    },

    syncAllExtensionsToAccount: async (
      targetAccountId: string,
      kind: 'all' | 'mcp' | 'skill' = 'all'
    ) => {
      let count = 0;
      config.extensions = config.extensions.map((e) => {
        if (kind !== 'all' && e.kind !== kind) return e;
        if (e.installedAccountIds.includes(targetAccountId)) return e;
        count += 1;
        return {
          ...e,
          installedAccountIds: [...e.installedAccountIds, targetAccountId],
          updatedAt: Date.now(),
        };
      });
      emitSnapshot();
      return { ok: true, count };
    },

    testProxy: async (proxyUrl: string): Promise<ProxyTestResult> => {
      if (proxyUrl.trim()) {
        return {
          ok: false,
          error: 'Pengujian proxy per akun memerlukan aplikasi desktop MuseLihat (Electron).',
        };
      }
      const start = Date.now();
      try {
        const res = await fetch('https://ipwho.is/');
        const latencyMs = Date.now() - start;
        if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
        const data = (await res.json()) as {
          ip?: string;
          country_code?: string;
          country?: string;
          city?: string;
        };
        const regionParts = [data.country_code || data.country, data.city].filter(Boolean);
        return {
          ok: true,
          latencyMs,
          ip: data.ip,
          region: regionParts.join(' · ') || undefined,
        };
      } catch {
        try {
          const s2 = Date.now();
          const res2 = await fetch('https://api.ipify.org?format=json');
          if (!res2.ok) return { ok: false, error: `HTTP ${res2.status}` };
          const d2 = (await res2.json()) as { ip?: string };
          return { ok: true, latencyMs: Date.now() - s2, ip: d2.ip };
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : 'Gagal memeriksa IP publik.',
          };
        }
      }
    },

    fetchFreeProxies: async (query?: FreeProxyQuery): Promise<FreeProxyResult> => {
      const protocolFilter = query?.protocol ?? 'all';
      const countryFilter = (query?.country ?? '').trim().toUpperCase();
      const limit = Math.min(50, Math.max(5, query?.limit ?? 25));
      const normProto = (raw: string): ProxyProtocol => {
        const lower = raw.toLowerCase();
        if (lower === 'socks5' || lower === 'socks4' || lower === 'https') return lower;
        return 'http';
      };
      const validHost = (host: string) => /^[a-zA-Z0-9.-]+$/.test(host) && host.length > 0 && host.length <= 253;

      try {
        const params = new URLSearchParams({
          limit: String(limit),
          page: '1',
          sort_by: 'lastChecked',
          sort_type: 'desc',
        });
        if (protocolFilter !== 'all') params.set('protocols', protocolFilter);
        if (countryFilter && countryFilter !== 'ALL') params.set('country', countryFilter);

        const res = await fetch(`https://proxylist.geonode.com/api/proxy-list?${params.toString()}`);
        if (res.ok) {
          const json = (await res.json()) as {
            data?: Array<{
              ip?: string;
              port?: string | number;
              protocols?: string[];
              country?: string;
              anonymityLevel?: string;
              latency?: number;
              upTime?: number;
            }>;
          };
          const items: FreeProxyItem[] = [];
          for (const row of json.data ?? []) {
            const ip = String(row.ip ?? '').trim();
            const port = Number(row.port);
            if (!validHost(ip) || !Number.isInteger(port) || port < 1 || port > 65535) continue;
            const list = Array.isArray(row.protocols) ? row.protocols : ['http'];
            const proto =
              protocolFilter !== 'all' && list.includes(protocolFilter)
                ? normProto(protocolFilter)
                : normProto(list[0] ?? 'http');
            items.push({
              id: `${proto}-${ip}-${port}`,
              ip,
              port,
              protocol: proto,
              url: `${proto}://${ip}:${port}`,
              country: row.country ? String(row.country).toUpperCase() : undefined,
              anonymity: row.anonymityLevel ? String(row.anonymityLevel) : undefined,
              latencyMs: typeof row.latency === 'number' ? Math.round(row.latency) : undefined,
              uptimePct: typeof row.upTime === 'number' ? Math.round(row.upTime) : undefined,
              source: 'geonode',
            });
          }
          if (items.length > 0) {
            return { ok: true, items, source: 'GeoNode', fetchedAt: Date.now() };
          }
        }
      } catch {
        // Fall through to ProxyScrape
      }

      try {
        const psProto = protocolFilter === 'all' ? 'http' : protocolFilter;
        const psCountry = countryFilter && countryFilter !== 'ALL' ? countryFilter : 'all';
        const url = `https://api.proxyscrape.com/v2/?request=displayproxies&protocol=${encodeURIComponent(
          psProto
        )}&timeout=5000&country=${encodeURIComponent(psCountry)}&ssl=all&anonymity=all`;
        const res = await fetch(url);
        if (!res.ok) {
          return { ok: false, items: [], fetchedAt: Date.now(), error: `HTTP ${res.status}` };
        }
        const text = await res.text();
        const proto = normProto(psProto);
        const items: FreeProxyItem[] = [];
        for (const line of text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, limit)) {
          const [ip, portStr] = line.split(':');
          const port = Number(portStr);
          if (!ip || !validHost(ip) || !Number.isInteger(port) || port < 1 || port > 65535) continue;
          items.push({
            id: `${proto}-${ip}-${port}`,
            ip,
            port,
            protocol: proto,
            url: `${proto}://${ip}:${port}`,
            country: psCountry !== 'all' ? psCountry : undefined,
            source: 'proxyscrape',
          });
        }
        return items.length > 0
          ? { ok: true, items, source: 'ProxyScrape', fetchedAt: Date.now() }
          : {
              ok: false,
              items: [],
              fetchedAt: Date.now(),
              error: 'Daftar proxy gratis kosong untuk filter ini.',
            };
      } catch (err) {
        return {
          ok: false,
          items: [],
          fetchedAt: Date.now(),
          error: err instanceof Error ? err.message : 'Gagal mengambil daftar proxy gratis.',
        };
      }
    },

    detectInstalledVpns: async () => [],
    launchVpnApp: async (_id: VpnAppId) => ({
      ok: false,
      error: 'Membuka aplikasi VPN lokal hanya tersedia di versi desktop MuseLihat (.exe / macOS).',
    }),

    setPin: async (pin: string) => {
      config.settings = { ...config.settings, pinHash: await hashPin(pin) };
      emitSnapshot();
    },

    clearPin: async () => {
      config.settings = { ...config.settings, pinHash: '' };
      isLocked = false;
      emitSnapshot();
    },

    lockApp: () => {
      if (config.settings.pinHash) {
        isLocked = true;
        emitSnapshot();
      }
    },

    unlockApp: async (pin: string) => {
      if (!config.settings.pinHash) {
        isLocked = false;
        emitSnapshot();
        return true;
      }
      const hashed = await hashPin(pin);
      const match = hashed === config.settings.pinHash;
      if (match) {
        isLocked = false;
        emitSnapshot();
      }
      return match;
    },

    backupEnvironment: async () => ({
      ok: false,
      error: 'Gunakan Ekspor Konfigurasi JSON untuk mencadangkan ruang kerja di mode browser.',
    }),

    restoreEnvironment: async () => ({
      ok: false,
      error: 'Gunakan Impor Konfigurasi JSON untuk memulihkan ruang kerja di mode browser.',
    }),

    goBack: (accountId?: string) => {
      const id = getFocusedAccountId(accountId);
      if (!id) return;
      const hist = navHistory.get(id);
      const rt = runtime[id];
      if (!hist || !rt || hist.index <= 0) return;
      hist.index -= 1;
      const url = hist.stack[hist.index];
      runtime[id] = {
        ...rt,
        currentUrl: url,
        canGoBack: hist.index > 0,
        canGoForward: hist.index < hist.stack.length - 1,
      };
      emitSnapshot();
    },

    goForward: (accountId?: string) => {
      const id = getFocusedAccountId(accountId);
      if (!id) return;
      const hist = navHistory.get(id);
      const rt = runtime[id];
      if (!hist || !rt || hist.index >= hist.stack.length - 1) return;
      hist.index += 1;
      const url = hist.stack[hist.index];
      runtime[id] = {
        ...rt,
        currentUrl: url,
        canGoBack: hist.index > 0,
        canGoForward: hist.index < hist.stack.length - 1,
      };
      emitSnapshot();
    },

    reload: (accountId?: string) => {
      const id = getFocusedAccountId(accountId);
      if (!id) return;
      const acct = config.accounts.find((a) => a.id === id);
      if (!acct) return;
      const rt = ensureRuntime(acct);
      runtime[id] = { ...rt, status: 'loading' };
      emitSnapshot();
      window.setTimeout(() => {
        if (runtime[id]) {
          runtime[id] = { ...runtime[id], status: 'active', lastActiveAt: Date.now() };
          emitSnapshot();
        }
      }, 280);
    },

    navigate: (url: string, accountId?: string) => {
      const id = getFocusedAccountId(accountId);
      if (!id) return;
      const acct = config.accounts.find((a) => a.id === id);
      if (!acct) return;
      const normalized = normalizeUrl(url);
      const rt = ensureRuntime(acct);
      const hist = navHistory.get(id) ?? { stack: [rt.currentUrl], index: 0 };
      const nextStack = hist.stack.slice(0, hist.index + 1);
      nextStack.push(normalized);
      hist.stack = nextStack;
      hist.index = nextStack.length - 1;
      navHistory.set(id, hist);

      const updatedTabs = rt.tabs.map((t) =>
        t.id === rt.activeTabId ? { ...t, url: normalized } : t
      );
      runtime[id] = {
        ...rt,
        status: 'active',
        currentUrl: normalized,
        tabs: updatedTabs,
        canGoBack: hist.index > 0,
        canGoForward: false,
      };
      emitSnapshot();
    },

    setZoom: (mode: 'in' | 'out' | 'reset', accountId?: string) => {
      const id = getFocusedAccountId(accountId);
      if (!id) return;
      config.accounts = config.accounts.map((a) => {
        if (a.id !== id) return a;
        const cur = a.zoomFactor || 1;
        const next =
          mode === 'reset'
            ? 1
            : mode === 'in'
              ? Math.min(2, Number((cur + 0.1).toFixed(2)))
              : Math.max(0.5, Number((cur - 0.1).toFixed(2)));
        return { ...a, zoomFactor: next };
      });
      emitSnapshot();
    },

    toggleMute: (accountId?: string) => {
      const id = getFocusedAccountId(accountId);
      if (!id) return;
      config.accounts = config.accounts.map((a) =>
        a.id === id ? { ...a, muted: !a.muted } : a
      );
      emitSnapshot();
    },

    openDevTools: () => {},

    findInPage: (text: string) => {
      if (!text.trim()) {
        findListeners.forEach((cb) => cb({ activeMatchOrdinal: 0, matches: 0 }));
        return;
      }
      findListeners.forEach((cb) => cb({ activeMatchOrdinal: 1, matches: 1 }));
    },

    stopFindInPage: () => {
      findListeners.forEach((cb) => cb({ activeMatchOrdinal: 0, matches: 0 }));
    },

    updateSettings: async (patch: Partial<AppSettings>) => {
      config.settings = { ...config.settings, ...patch };
      emitSnapshot();
      return { ok: true };
    },

    exportConfig: async () =>
      JSON.stringify(
        {
          version: 1,
          accounts: config.accounts,
          settings: config.settings,
          extensions: config.extensions,
          contextCards: config.contextCards,
        },
        null,
        2
      ),

    importConfig: async (jsonText: string) => {
      try {
        const parsed = JSON.parse(jsonText) as Partial<StoredWebConfig>;
        if (!Array.isArray(parsed.accounts)) {
          return { ok: false, error: 'Daftar akun (accounts) tidak ditemukan dalam file JSON' };
        }
        config.accounts = parsed.accounts;
        if (parsed.settings && typeof parsed.settings === 'object') {
          config.settings = { ...config.settings, ...parsed.settings };
        }
        if (Array.isArray(parsed.extensions)) config.extensions = parsed.extensions;
        if (Array.isArray(parsed.contextCards)) config.contextCards = parsed.contextCards;
        config.activeAccountId = config.accounts[0]?.id ?? null;
        config.split = {
          ...DEFAULT_SPLIT,
          primaryId: config.accounts[0]?.id ?? null,
          secondaryId: config.accounts[1]?.id ?? null,
        };
        for (const key of Object.keys(runtime)) delete runtime[key];
        for (const acct of config.accounts) {
          runtime[acct.id] = makeRuntime(acct, acct.id === config.activeAccountId);
          navHistory.set(acct.id, { stack: [acct.url], index: 0 });
        }
        emitSnapshot();
        return { ok: true, count: config.accounts.length };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Format JSON tidak valid' };
      }
    },

    getUpdateState: async () => ({ ...updateState }),

    checkForUpdates: async () => {
      const repo = (config.settings.githubRepo || '').trim();
      if (!repo) {
        updateState = {
          status: 'error',
          currentVersion: APP_VERSION,
          canAutoInstall: false,
          errorMessage: 'Repositori GitHub belum diatur. Isi kolom owner/repo di Pengaturan.',
          checkedAt: Date.now(),
        };
      } else {
        updateState = {
          status: 'up-to-date',
          currentVersion: APP_VERSION,
          latestVersion: APP_VERSION,
          canAutoInstall: false,
          releaseUrl: `https://github.com/${repo}/releases`,
          checkedAt: Date.now(),
        };
      }
      emitUpdate();
      return { ...updateState };
    },

    downloadUpdate: async () => {},
    installUpdate: () => {},
    openReleasesPage: (url?: string) => {
      const repo = (config.settings.githubRepo || '').trim();
      const target = url || (repo ? `https://github.com/${repo}/releases` : '');
      if (target) {
        const a = document.createElement('a');
        a.href = target;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.click();
      }
    },

    showAccountContextMenu: (accountId: string) => {
      contextListeners.forEach((cb) => cb({ action: 'edit', accountId }));
    },

    openDownloadFile: () => {},
    showDownloadInFolder: () => {},

    windowMinimize: () => {},
    windowToggleMaximize: () => {
      isMaximized = !isMaximized;
      emitSnapshot();
    },
    windowClose: () => {},

    onSnapshot: (cb) => {
      snapshotListeners.add(cb);
      return () => snapshotListeners.delete(cb);
    },
    onDownloadUpdated: (cb) => {
      downloadListeners.add(cb);
      return () => downloadListeners.delete(cb);
    },
    onAccelerator: (cb) => {
      accelListeners.add(cb);
      return () => accelListeners.delete(cb);
    },
    onContextAction: (cb) => {
      contextListeners.add(cb);
      return () => contextListeners.delete(cb);
    },
    onFindResult: (cb) => {
      findListeners.add(cb);
      return () => findListeners.delete(cb);
    },
    onUpdateState: (cb) => {
      updateListeners.add(cb);
      return () => updateListeners.delete(cb);
    },
  };

  window.museLihat = api;
}
