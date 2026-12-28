import React, { useEffect, useState } from 'react';
import {
  Blocks,
  Check,
  Download,
  FileText,
  Pencil,
  Plug,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import type {
  Account,
  SharedExtension,
  SharedExtensionDraft,
} from '../types';
import { useI18n } from '../i18n';

interface ExtensionsModalProps {
  open: boolean;
  accounts: Account[];
  activeAccountId: string | null;
  extensions: SharedExtension[];
  initialCreateSkill?: boolean;
  onClose: () => void;
  onSelectAccount: (accountId: string) => void;
}

type FilterKind = 'all' | 'mcp' | 'skill';
type InstallScope = 'all' | 'single' | 'custom';

const SKILL_TEMPLATES = [
  {
    id: 'summary',
    label: 'Ringkasan',
    name: 'Ringkasan Harian',
    description: 'Merangkum poin penting dari catatan atau tautan menjadi format ringkas.',
    content: `# Skill: Ringkasan Harian\n\nSaat pengguna mengirim teks atau tautan:\n1. Ambil maksimal 5 poin utama.\n2. Tambahkan daftar tindak lanjut (action items).\n3. Gunakan Bahasa Indonesia yang jelas dan ringkas.`,
  },
  {
    id: 'writer',
    label: 'Penulis',
    name: 'Editor Bahasa',
    description: 'Merapikan gaya bahasa tulisan agar lebih natural dan profesional.',
    content: `# Skill: Editor Bahasa\n\nTugas:\n- Perbaiki ejaan dan struktur kalimat tanpa mengubah makna inti.\n- Sediakan 1 versi ringkas dan 1 versi lebih formal jika diminta.`,
  },
  {
    id: 'research',
    label: 'Riset',
    name: 'Analis Riset',
    description: 'Membandingkan opsi secara terstruktur dengan kelebihan dan risiko.',
    content: `# Skill: Analis Riset\n\nSaat menganalisis topik:\n1. Pisahkan fakta utama dari asumsi.\n2. Sajikan tabel perbandingan (kelebihan, kekurangan, rekomendasi).`,
  },
];

function sanitizeSkillFilename(rawName: string): string {
  const cleaned = rawName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f\s_-]+/gi, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `${cleaned || 'skill-muselihat'}.md`;
}

function buildSkillMarkdown(title: string, desc: string, content: string): string {
  const safeTitle = title.trim() || 'Skill Tanpa Judul';
  const safeDesc = desc.trim();
  const safeContent = content.trim();

  if (safeContent.startsWith('---')) {
    return `${safeContent}\n`;
  }

  const frontmatter = [
    '---',
    `name: ${safeTitle}`,
    ...(safeDesc ? [`description: ${safeDesc}`] : []),
    '---',
  ].join('\n');

  const bodyParts: string[] = [];
  if (!safeContent.startsWith('#')) {
    bodyParts.push(`# ${safeTitle}`);
    if (safeDesc) bodyParts.push(safeDesc);
  }
  if (safeContent) {
    bodyParts.push(safeContent);
  }

  return `${frontmatter}\n\n${bodyParts.join('\n\n')}\n`;
}

function downloadMarkdownFile(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const ExtensionsModal: React.FC<ExtensionsModalProps> = ({
  open,
  accounts,
  activeAccountId,
  extensions,
  initialCreateSkill = false,
  onClose,
  onSelectAccount,
}) => {
  const { isEn, tr } = useI18n();
  const [auditAccountId, setAuditAccountId] = useState<string>(
    activeAccountId || accounts[0]?.id || ''
  );
  const [filterKind, setFilterKind] = useState<FilterKind>('all');
  const [statusText, setStatusText] = useState('');
  const [busy, setBusy] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<'skill' | 'mcp'>('skill');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpTransport, setMcpTransport] = useState<
    'streamable-http' | 'sse' | 'stdio'
  >('streamable-http');
  const [mcpAuth, setMcpAuth] = useState<'oauth' | 'api-key' | 'none'>('oauth');
  const [mcpCommand, setMcpCommand] = useState('');
  const [skillContent, setSkillContent] = useState('');
  const [installScope, setInstallScope] = useState<InstallScope>('all');
  const [singleAccountId, setSingleAccountId] = useState<string>(
    activeAccountId || accounts[0]?.id || ''
  );
  const [installedIds, setInstalledIds] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      const defaultAcct = activeAccountId || accounts[0]?.id || '';
      setAuditAccountId((prev) =>
        prev && accounts.some((a) => a.id === prev) ? prev : defaultAcct
      );
      setSingleAccountId((prev) =>
        prev && accounts.some((a) => a.id === prev) ? prev : defaultAcct
      );
      setStatusText('');
      if (initialCreateSkill) {
        setEditingId(null);
        setKind('skill');
        setName('');
        setDescription('');
        setMcpUrl('');
        setMcpCommand('');
        setSkillContent('');
        setInstallScope('all');
        setInstalledIds(accounts.map((a) => a.id));
        setFormOpen(true);
      } else {
        setFormOpen(false);
      }
    }
  }, [open, activeAccountId, accounts, initialCreateSkill]);

  if (!open) return null;

  const resetForm = (targetKind: 'skill' | 'mcp' = 'skill') => {
    const defaultAcct = auditAccountId || activeAccountId || accounts[0]?.id || '';
    setEditingId(null);
    setKind(targetKind);
    setName('');
    setDescription('');
    setMcpUrl('');
    setMcpTransport('streamable-http');
    setMcpAuth('oauth');
    setMcpCommand('');
    setSkillContent('');
    setInstallScope('all');
    setSingleAccountId(defaultAcct);
    setInstalledIds(accounts.map((a) => a.id));
  };

  const openCreateForm = (targetKind: 'skill' | 'mcp') => {
    resetForm(targetKind);
    setFormOpen(true);
  };

  const openEditForm = (ext: SharedExtension) => {
    const allIds = accounts.map((a) => a.id);
    const validInstalled = ext.installedAccountIds.filter((id) =>
      allIds.includes(id)
    );
    let nextScope: InstallScope = 'custom';
    if (allIds.length > 0 && validInstalled.length === allIds.length) {
      nextScope = 'all';
    } else if (validInstalled.length === 1) {
      nextScope = 'single';
    }

    setEditingId(ext.id);
    setKind(ext.kind);
    setName(ext.name);
    setDescription(ext.description);
    setMcpUrl(ext.mcpUrl ?? '');
    setMcpTransport(
      ext.mcpTransport ?? (ext.mcpUrl ? 'streamable-http' : 'stdio')
    );
    setMcpAuth(ext.mcpAuth ?? 'oauth');
    setMcpCommand(ext.mcpCommand ?? '');
    setSkillContent(ext.skillContent ?? '');
    setInstallScope(nextScope);
    setSingleAccountId(
      validInstalled[0] || auditAccountId || activeAccountId || accounts[0]?.id || ''
    );
    setInstalledIds([...validInstalled]);
    setFormOpen(true);
  };

  const resolveSelectedAccountIds = (): string[] => {
    const allIds = accounts.map((a) => a.id);
    if (installScope === 'all') return allIds;
    if (installScope === 'single') {
      const picked = singleAccountId && allIds.includes(singleAccountId)
        ? singleAccountId
        : allIds[0];
      return picked ? [picked] : [];
    }
    return installedIds.filter((id) => allIds.includes(id));
  };

  const handleAuditSend = async () => {
    if (!auditAccountId || busy) return;
    setBusy(true);
    try {
      const ok = await window.museLihat.auditAccountExtensions(auditAccountId);
      const acctName =
        accounts.find((a) => a.id === auditAccountId)?.name ??
        tr('akun ini', 'this account');
      setStatusText(
        ok
          ? tr(
              `Perintah audit dikirim ke "${acctName}". Setelah membalas JSON lengkap, klik "② Baca Balasan & Impor".`,
              `Audit prompt sent to "${acctName}". Once it replies with JSON, click "② Parse & Import".`
            )
          : tr(
              `Gagal mengirim perintah audit ke "${acctName}". Pastikan halaman obrolan dan kolom input siap.`,
              `Failed to send audit prompt to "${acctName}". Ensure its chat page and composer are ready.`
            )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleImportReply = async () => {
    if (!auditAccountId || busy) return;
    setBusy(true);
    try {
      const res = await window.museLihat.importExtensionsFromReply(auditAccountId);
      if (res.ok) {
        setStatusText(
          tr(
            `Berhasil mengimpor ${res.imported} Skill / MCP ke pustaka bersama.`,
            `Parsed and imported ${res.imported} Skill(s) / MCP(s) into the hub.`
          )
        );
      } else {
        setStatusText(res.error || tr('Gagal mengimpor', 'Import failed'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setStatusText(
        tr('Mohon isi nama Skill atau MCP terlebih dahulu.', 'Please enter a Skill or MCP name.')
      );
      return;
    }
    if (kind === 'mcp' && mcpTransport !== 'stdio' && !mcpUrl.trim()) {
      setStatusText(
        tr(
          'MCP jarak jauh memerlukan URL layanan (ubah ke stdio untuk alat lokal).',
          'Remote MCP requires a server URL (switch to stdio for local VM tools).'
        )
      );
      return;
    }

    const targetAccountIds = resolveSelectedAccountIds();
    if (accounts.length > 0 && targetAccountIds.length === 0) {
      setStatusText(
        tr(
          'Pilih minimal satu akun Muse atau gunakan opsi "Semua Akun Muse".',
          'Select at least one Muse account or choose "All Muse Accounts".'
        )
      );
      return;
    }

    const draft: SharedExtensionDraft = {
      kind,
      name: trimmedName,
      description: description.trim(),
      mcpUrl:
        kind === 'mcp' && mcpTransport !== 'stdio' && mcpUrl.trim()
          ? mcpUrl.trim()
          : undefined,
      mcpTransport: kind === 'mcp' ? mcpTransport : undefined,
      mcpAuth: kind === 'mcp' ? mcpAuth : undefined,
      mcpCommand:
        kind === 'mcp' && mcpCommand.trim() ? mcpCommand.trim() : undefined,
      skillContent: kind === 'skill' ? skillContent.trim() : undefined,
      installedAccountIds: targetAccountIds,
      sourceAccountId: auditAccountId || targetAccountIds[0],
    };

    const scopeLabel =
      accounts.length > 0 && targetAccountIds.length === accounts.length
        ? tr('semua akun Muse', 'all Muse accounts')
        : targetAccountIds.length === 1
          ? accounts.find((a) => a.id === targetAccountIds[0])?.name ?? tr('1 akun', '1 account')
          : tr(`${targetAccountIds.length} akun`, `${targetAccountIds.length} accounts`);

    if (editingId) {
      await window.museLihat.updateExtension(editingId, draft);
      setStatusText(
        tr(
          `Memperbarui "${trimmedName}" (${scopeLabel}).`,
          `Updated "${trimmedName}" (${scopeLabel}).`
        )
      );
    } else {
      await window.museLihat.addExtension(draft);
      setStatusText(
        tr(
          `Skill/MCP "${trimmedName}" berhasil ditambahkan dan dipasang ke ${scopeLabel}.`,
          `Added "${trimmedName}" and installed on ${scopeLabel}.`
        )
      );
    }
    setFormOpen(false);
    resetForm('skill');
  };

  const handleToggleAccountInstall = async (ext: SharedExtension, acct: Account) => {
    const isInstalled = ext.installedAccountIds.includes(acct.id);
    const nextIds = isInstalled
      ? ext.installedAccountIds.filter((id) => id !== acct.id)
      : Array.from(new Set([...ext.installedAccountIds, acct.id]));
    await window.museLihat.updateExtension(ext.id, { installedAccountIds: nextIds });
    setStatusText(
      isInstalled
        ? tr(
            `"${ext.name}" dilepas dari akun "${acct.name}".`,
            `Removed "${ext.name}" from "${acct.name}".`
          )
        : tr(
            `"${ext.name}" dipasang ke akun "${acct.name}".`,
            `Installed "${ext.name}" on "${acct.name}".`
          )
    );
  };

  const handleInstallAllAccounts = async (ext: SharedExtension) => {
    const allIds = accounts.map((a) => a.id);
    await window.museLihat.updateExtension(ext.id, { installedAccountIds: allIds });
    setStatusText(
      tr(
        `"${ext.name}" sekarang terpasang di semua akun Muse (${allIds.length} akun).`,
        `"${ext.name}" is now installed on all Muse accounts (${allIds.length}).`
      )
    );
  };

  const handleUninstallAllAccounts = async (ext: SharedExtension) => {
    await window.museLihat.updateExtension(ext.id, { installedAccountIds: [] });
    setStatusText(
      tr(
        `"${ext.name}" dilepas dari semua akun.`,
        `"${ext.name}" removed from all accounts.`
      )
    );
  };

  const handleSyncToAccount = async (ext: SharedExtension, acct: Account) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await window.museLihat.syncExtensionToAccount(ext.id, acct.id);
      if (res.ok) {
        setStatusText(
          ext.kind === 'mcp'
            ? tr(
                `Instruksi koneksi MCP dikirim ke "${acct.name}". Beralih ke akun tersebut untuk konfirmasi/otorisasi.`,
                `Sent MCP setup instructions to "${acct.name}". Switch to confirm or authorize.`
              )
            : tr(
                `Instruksi pemasangan Skill dikirim ke "${acct.name}" dan ditandai terpasang.`,
                `Sent Skill installation instructions to "${acct.name}".`
              )
        );
      } else {
        setStatusText(res.error || tr('Gagal mengirim sinkronisasi', 'Sync dispatch failed'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSyncAllToAccount = async (acct: Account) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await window.museLihat.syncAllExtensionsToAccount(
        acct.id,
        filterKind
      );
      if (res.ok) {
        setStatusText(
          tr(
            `${res.count} Skill / MCP berhasil dipasang & disinkronkan ke "${acct.name}".`,
            `Batch-sent ${res.count} Skill(s) / MCP(s) to "${acct.name}".`
          )
        );
      } else {
        setStatusText(res.error || tr('Gagal menyinkronkan semua', 'Batch sync failed'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSkillFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (text) {
        setSkillContent(text);
        if (!name.trim()) {
          setName(file.name.replace(/\.(md|txt)$/i, ''));
        }
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleExportSkill = (title: string, desc: string, content: string) => {
    const filename = sanitizeSkillFilename(title);
    const md = buildSkillMarkdown(title, desc, content);
    downloadMarkdownFile(filename, md);
    setStatusText(
      tr(
        `Berhasil mengekspor "${filename}".`,
        `Exported "${filename}".`
      )
    );
  };

  const handleExportAllSkills = () => {
    const skills = extensions.filter((e) => e.kind === 'skill');
    if (skills.length === 0) return;
    const combined = skills
      .map((s) =>
        buildSkillMarkdown(s.name, s.description, s.skillContent ?? '')
      )
      .join('\n---\n\n');
    const filename = `muselihat-skills-${new Date().toISOString().slice(0, 10)}.md`;
    downloadMarkdownFile(filename, combined);
    setStatusText(
      tr(
        `Berhasil mengekspor ${skills.length} Skill ke "${filename}".`,
        `Exported ${skills.length} Skill(s) to "${filename}".`
      )
    );
  };

  const filtered = extensions.filter(
    (item) => filterKind === 'all' || item.kind === filterKind
  );
  const mcpCount = extensions.filter((e) => e.kind === 'mcp').length;
  const skillCount = extensions.filter((e) => e.kind === 'skill').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[720px] max-h-[88vh] flex flex-col rounded-[22px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--wf-hairline)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[var(--wf-accent-soft)] flex items-center justify-center">
              <Blocks className="w-4 h-4 text-[var(--wf-accent)]" />
            </div>
            <div>
              <h2 className="font-editorial text-[19px] text-[var(--wf-ink)]">
                {isEn ? (
                  <>
                    Skills &amp; MCP <em className="italic text-[var(--wf-accent)]">Hub</em>
                  </>
                ) : (
                  <>
                    Pusat Skill &amp; MCP <em className="italic text-[var(--wf-accent)]">MuseLihat</em>
                  </>
                )}
              </h2>
              <p className="text-[11.5px] text-[var(--wf-secondary)]">
                {tr(
                  `Kelola dan pasang Skill / MCP ke semua akun Muse atau hanya satu akun tertentu (${skillCount} Skill · ${mcpCount} MCP)`,
                  `Add & install Skills / MCPs across all Muse accounts or just one (${skillCount} Skill · ${mcpCount} MCP)`
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="wf-press w-8 h-8 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Bar */}
        <div className="px-5 py-3 bg-[var(--wf-well)]/55 border-b border-[var(--wf-hairline)] space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => openCreateForm('skill')}
                className="wf-press h-8 px-3.5 rounded-full text-[12px] font-medium bg-[var(--wf-accent)] text-[var(--wf-page)] hover:bg-[var(--wf-accent-hover)] inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                {tr('Tambah Skill', 'Add Skill')}
              </button>

              <button
                type="button"
                onClick={() => openCreateForm('mcp')}
                className="wf-press h-8 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-ink)] inline-flex items-center gap-1"
              >
                <Plug className="w-3 h-3 text-[var(--wf-accent)]" />
                {tr('Tambah MCP', 'Add MCP')}
              </button>

              {skillCount > 0 && (
                <button
                  type="button"
                  onClick={handleExportAllSkills}
                  title={tr('Ekspor semua Skill ke satu file .md', 'Export all Skills to a single .md file')}
                  className="wf-press h-8 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-ink)] inline-flex items-center gap-1"
                >
                  <Download className="w-3 h-3 text-[var(--wf-accent)]" />
                  {tr(`Ekspor Semua .md (${skillCount})`, `Export All .md (${skillCount})`)}
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <select
                value={auditAccountId}
                onChange={(e) => setAuditAccountId(e.target.value)}
                className="h-7.5 px-2.5 rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[11.5px] text-[var(--wf-ink)] outline-none"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={busy || !auditAccountId}
                onClick={() => void handleAuditSend()}
                className="wf-press h-7.5 px-2.5 rounded-full text-[11px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-ink)] inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Send className="w-3 h-3 text-[var(--wf-accent)]" />
                {tr('① Audit Daftar', '① Audit List')}
              </button>

              <button
                type="button"
                disabled={busy || !auditAccountId}
                onClick={() => void handleImportReply()}
                className="wf-press h-7.5 px-2.5 rounded-full text-[11px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-ink)] inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Download className="w-3 h-3 text-[var(--wf-accent)]" />
                {tr('② Impor Balasan', '② Parse & Import')}
              </button>
            </div>
          </div>

          {statusText && (
            <div className="text-[11.5px] text-[var(--wf-accent)] font-medium">
              {statusText}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {formOpen && (
            <form
              onSubmit={(e) => void handleSaveForm(e)}
              className="p-4 rounded-2xl bg-[var(--wf-well)]/75 border border-[var(--wf-hairline)] space-y-3.5"
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-1 rounded-full bg-[var(--wf-page)] p-0.5 border border-[var(--wf-hairline)]">
                  <button
                    type="button"
                    onClick={() => setKind('skill')}
                    className={`px-3 py-1 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1 ${
                      kind === 'skill'
                        ? 'bg-[var(--wf-accent)] text-[var(--wf-page)]'
                        : 'text-[var(--wf-secondary)]'
                    }`}
                  >
                    <FileText className="w-3 h-3" />
                    Skill (SKILL.md)
                  </button>
                  <button
                    type="button"
                    onClick={() => setKind('mcp')}
                    className={`px-3 py-1 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1 ${
                      kind === 'mcp'
                        ? 'bg-[var(--wf-accent)] text-[var(--wf-page)]'
                        : 'text-[var(--wf-secondary)]'
                    }`}
                  >
                    <Plug className="w-3 h-3" />
                    MCP / Connector
                  </button>
                </div>

                <span className="text-[11px] font-medium text-[var(--wf-secondary)]">
                  {editingId
                    ? tr('Ubah Skill / MCP', 'Edit Item')
                    : kind === 'skill'
                      ? tr('Tambah Skill Baru', 'New Skill')
                      : tr('Tambah MCP Baru', 'New MCP')}
                </span>
              </div>

              {kind === 'skill' && !editingId && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] text-[var(--wf-tertiary)]">
                    {tr('Template cepat:', 'Templates:')}
                  </span>
                  {SKILL_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setName(tpl.name);
                        setDescription(tpl.description);
                        setSkillContent(tpl.content);
                      }}
                      className="wf-press h-6.5 px-2.5 rounded-full text-[11px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-ink)]"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    kind === 'mcp'
                      ? tr('Nama MCP (cth. Notion MCP)', 'MCP name (e.g. Notion MCP)')
                      : tr('Nama Skill (cth. Ringkasan Harian)', 'Skill name (e.g. Daily Digest)')
                  }
                  className="h-9 px-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text"
                />
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={tr('Deskripsi singkat fungsi (opsional)', 'Short description (optional)')}
                  className="h-9 px-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12.5px] text-[var(--wf-ink)] outline-none select-text"
                />
              </div>

              {kind === 'mcp' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {mcpTransport === 'stdio' ? (
                    <input
                      type="text"
                      value={mcpCommand}
                      onChange={(e) => setMcpCommand(e.target.value)}
                      placeholder={tr(
                        'Perintah mulai (cth. npx -y ...)',
                        'Install / start command (e.g. npx -y ...)'
                      )}
                      className="sm:col-span-1 h-8.5 px-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none select-text"
                    />
                  ) : (
                    <input
                      type="text"
                      value={mcpUrl}
                      onChange={(e) => setMcpUrl(e.target.value)}
                      placeholder={tr('URL MCP jarak jauh (https://.../mcp)', 'Remote MCP URL (https://.../mcp)')}
                      className="sm:col-span-1 h-8.5 px-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none select-text"
                    />
                  )}
                  <select
                    value={mcpTransport}
                    onChange={(e) =>
                      setMcpTransport(
                        e.target.value as 'streamable-http' | 'sse' | 'stdio'
                      )
                    }
                    className="h-8.5 px-2.5 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none"
                  >
                    <option value="streamable-http">Streamable HTTP</option>
                    <option value="sse">SSE</option>
                    <option value="stdio">{tr('Lokal / stdio (dalam VM)', 'Local / stdio (in-VM)')}</option>
                  </select>
                  <select
                    value={mcpAuth}
                    onChange={(e) =>
                      setMcpAuth(e.target.value as 'oauth' | 'api-key' | 'none')
                    }
                    className="h-8.5 px-2.5 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none"
                  >
                    <option value="oauth">{tr('Otorisasi OAuth', 'OAuth')}</option>
                    <option value="api-key">API Key</option>
                    <option value="none">{tr('Tanpa autentikasi', 'None')}</option>
                  </select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[var(--wf-secondary)]">
                      {tr('Isi SKILL.md / Aturan & Instruksi Skill', 'SKILL.md Content / Rules')}
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <label className="wf-press cursor-pointer px-2.5 py-1 rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[11px] text-[var(--wf-ink)] inline-flex items-center gap-1">
                        <Upload className="w-3 h-3 text-[var(--wf-accent)]" />
                        {tr('Impor file .md', 'Import .md File')}
                        <input
                          type="file"
                          accept=".md,.txt"
                          onChange={handleSkillFilePick}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={!name.trim() && !skillContent.trim()}
                        onClick={() => handleExportSkill(name, description, skillContent)}
                        title={tr('Unduh Skill ini sebagai file .md', 'Download this Skill as a .md file')}
                        className="wf-press px-2.5 py-1 rounded-full bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[11px] text-[var(--wf-ink)] inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <Download className="w-3 h-3 text-[var(--wf-accent)]" />
                        {tr('Ekspor .md', 'Export .md')}
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={4}
                    value={skillContent}
                    onChange={(e) => setSkillContent(e.target.value)}
                    placeholder={tr(
                      'Tempel instruksi lengkap SKILL.md atau langkah kerja skill di sini…',
                      'Paste full SKILL.md instructions or steps…'
                    )}
                    className="w-full p-2.5 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none select-text resize-y"
                  />
                </div>
              )}

              {/* Install Target Selector */}
              <div className="p-3 rounded-xl bg-[var(--wf-page)] border border-[var(--wf-hairline)] space-y-2.5">
                <div className="text-[11.5px] font-medium text-[var(--wf-ink)]">
                  {tr('Pasang ke akun Muse:', 'Install target:')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setInstallScope('all');
                      setInstalledIds(accounts.map((a) => a.id));
                    }}
                    className={`h-8.5 px-3 rounded-xl text-[11.5px] font-medium border inline-flex items-center justify-center gap-1.5 transition-colors ${
                      installScope === 'all'
                        ? 'bg-[var(--wf-accent-soft)] border-[var(--wf-accent)] text-[var(--wf-accent)]'
                        : 'bg-[var(--wf-well)]/60 border-transparent text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    {tr(`Semua Akun (${accounts.length})`, `All Accounts (${accounts.length})`)}
                  </button>

                  <button
                    type="button"
                    onClick={() => setInstallScope('single')}
                    className={`h-8.5 px-3 rounded-xl text-[11.5px] font-medium border inline-flex items-center justify-center gap-1.5 transition-colors ${
                      installScope === 'single'
                        ? 'bg-[var(--wf-accent-soft)] border-[var(--wf-accent)] text-[var(--wf-accent)]'
                        : 'bg-[var(--wf-well)]/60 border-transparent text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    {tr('Hanya Satu Akun', 'Single Account')}
                  </button>

                  <button
                    type="button"
                    onClick={() => setInstallScope('custom')}
                    className={`h-8.5 px-3 rounded-xl text-[11.5px] font-medium border inline-flex items-center justify-center gap-1.5 transition-colors ${
                      installScope === 'custom'
                        ? 'bg-[var(--wf-accent-soft)] border-[var(--wf-accent)] text-[var(--wf-accent)]'
                        : 'bg-[var(--wf-well)]/60 border-transparent text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    {tr('Pilih Manual', 'Pick Manually')}
                  </button>
                </div>

                {installScope === 'single' && (
                  <div className="flex items-center gap-2 pt-0.5">
                    <span className="text-[11px] text-[var(--wf-secondary)] shrink-0">
                      {tr('Pilih akun tujuan:', 'Select account:')}
                    </span>
                    <select
                      value={singleAccountId}
                      onChange={(e) => setSingleAccountId(e.target.value)}
                      className="flex-1 h-8 px-2.5 rounded-lg bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-[12px] text-[var(--wf-ink)] outline-none"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {installScope === 'custom' && (
                  <div className="flex items-center gap-3 flex-wrap pt-0.5">
                    {accounts.map((a) => {
                      const checked = installedIds.includes(a.id);
                      return (
                        <label
                          key={a.id}
                          className="inline-flex items-center gap-1.5 text-[12px] text-[var(--wf-ink)] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setInstalledIds((prev) =>
                                e.target.checked
                                  ? [...prev, a.id]
                                  : prev.filter((id) => id !== a.id)
                              )
                            }
                            className="w-3.5 h-3.5 accent-[var(--wf-accent)]"
                          />
                          {a.name}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    resetForm('skill');
                  }}
                  className="h-8 px-3.5 rounded-full text-[12px] text-[var(--wf-secondary)] hover:bg-[var(--wf-page)]"
                >
                  {tr('Batal', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="wf-press h-8 px-4.5 rounded-full text-[12px] font-medium bg-[var(--wf-accent)] text-[var(--wf-page)] hover:bg-[var(--wf-accent-hover)]"
                >
                  {editingId
                    ? tr('Simpan Perubahan', 'Save Changes')
                    : installScope === 'all'
                      ? tr('Simpan & Pasang ke Semua', 'Save & Install on All')
                      : tr('Simpan & Pasang', 'Save & Install')}
                </button>
              </div>
            </form>
          )}

          {/* Filter tabs */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 rounded-full bg-[var(--wf-well)] p-0.5">
              {(
                [
                  { id: 'all', label: tr(`Semua (${extensions.length})`, `All (${extensions.length})`) },
                  { id: 'skill', label: `Skill (${skillCount})` },
                  { id: 'mcp', label: `MCP (${mcpCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterKind(tab.id)}
                  className={`px-3 py-1 rounded-full text-[11.5px] transition-colors ${
                    filterKind === tab.id
                      ? 'bg-[var(--wf-page)] text-[var(--wf-ink)] font-medium shadow-2xs'
                      : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filtered.length > 0 && accounts.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-[var(--wf-secondary)]">
                  {tr('Sinkronisasi cepat:', 'Quick Sync:')}
                </span>
                {accounts.map((acct) => {
                  const pendingCount = filtered.filter(
                    (e) => !e.installedAccountIds.includes(acct.id)
                  ).length;
                  return pendingCount > 0 ? (
                    <button
                      key={acct.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSyncAllToAccount(acct)}
                      className="wf-press h-7 px-3 rounded-full text-[11px] font-medium bg-[var(--wf-accent)] text-[var(--wf-page)] hover:bg-[var(--wf-accent-hover)] inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Send className="w-3 h-3" />
                      {tr(
                        `Pasang (${pendingCount}) → ${acct.name}`,
                        `Sync (${pendingCount}) → ${acct.name}`
                      )}
                    </button>
                  ) : (
                    <span
                      key={acct.id}
                      className="h-7 px-2.5 rounded-full text-[11px] text-[var(--wf-tertiary)] bg-[var(--wf-well)] inline-flex items-center gap-1"
                    >
                      <Check className="w-3 h-3 text-[var(--wf-accent)]" />
                      {tr(`${acct.name} lengkap`, `${acct.name} synced`)}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="py-10 text-center space-y-2.5">
              <Sparkles className="w-8 h-8 mx-auto text-[var(--wf-tertiary)] opacity-60" />
              <p className="font-editorial text-[16px] text-[var(--wf-ink)]">
                {tr('Belum ada Skill atau MCP tersimpan', 'No Skills or MCPs saved yet')}
              </p>
              <p className="text-[12px] text-[var(--wf-secondary)] max-w-md mx-auto leading-relaxed">
                {tr(
                  'Klik tombol "Tambah Skill" di atas untuk membuat Skill baru dan langsung memasangnya ke semua akun Muse atau hanya satu akun pilihan Anda.',
                  'Click "Add Skill" above to create a new Skill and install it on all Muse accounts or just a single account.'
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((ext) => {
                const validInstalledCount = ext.installedAccountIds.filter((id) =>
                  accounts.some((a) => a.id === id)
                ).length;
                const isAllInstalled =
                  accounts.length > 0 && validInstalledCount === accounts.length;

                return (
                  <div
                    key={ext.id}
                    className="p-3.5 rounded-2xl bg-[var(--wf-well)]/65 border border-[var(--wf-hairline)] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${
                              ext.kind === 'mcp'
                                ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]'
                                : 'bg-[var(--wf-chip)] text-[var(--wf-ink)]'
                            }`}
                          >
                            {ext.kind === 'mcp' ? 'MCP' : 'Skill'}
                          </span>
                          <span className="font-editorial text-[15px] text-[var(--wf-ink)] truncate">
                            {ext.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] text-[var(--wf-secondary)]">
                            {isAllInstalled
                              ? tr(`Semua akun (${accounts.length})`, `All accounts (${accounts.length})`)
                              : tr(`${validInstalledCount}/${accounts.length} akun`, `${validInstalledCount}/${accounts.length} accounts`)}
                          </span>
                        </div>
                        {ext.description && (
                          <p className="text-[12px] text-[var(--wf-secondary)] leading-snug">
                            {ext.description}
                          </p>
                        )}
                        {ext.kind === 'mcp' && ext.mcpUrl && (
                          <p className="text-[11px] font-mono text-[var(--wf-tertiary)] truncate">
                            {ext.mcpUrl}
                          </p>
                        )}
                        {ext.kind === 'mcp' && !ext.mcpUrl && (
                          <p className="text-[11px] font-mono text-[var(--wf-tertiary)] truncate">
                            {ext.mcpCommand
                              ? `stdio · ${ext.mcpCommand}`
                              : tr('MCP lokal / dalam VM', 'Local / in-VM stdio MCP')}
                          </p>
                        )}
                        {ext.kind === 'skill' && ext.skillContent && (
                          <p className="text-[11px] text-[var(--wf-tertiary)] line-clamp-2">
                            {ext.skillContent}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {ext.kind === 'skill' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleExportSkill(ext.name, ext.description, ext.skillContent ?? '')
                            }
                            title={tr('Ekspor ke file .md', 'Export as .md file')}
                            className="wf-press h-7 px-2.5 rounded-full flex items-center gap-1 text-[11px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-ink)] hover:text-[var(--wf-accent)]"
                          >
                            <Download className="w-3 h-3" />
                            <span>.md</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditForm(ext)}
                          title={tr('Ubah', 'Edit')}
                          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-page)]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void window.museLihat.deleteExtension(ext.id)}
                          title={tr('Hapus', 'Delete')}
                          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--wf-secondary)] hover:text-[var(--wf-flag)] hover:bg-[var(--wf-page)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Per-account install / uninstall controls */}
                    <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-[var(--wf-hairline)]/70">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {accounts.map((acct) => {
                          const hasInstalled = ext.installedAccountIds.includes(acct.id);
                          return (
                            <div key={acct.id} className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => void handleToggleAccountInstall(ext, acct)}
                                title={
                                  hasInstalled
                                    ? tr(`Klik untuk melepas dari "${acct.name}"`, `Click to remove from "${acct.name}"`)
                                    : tr(`Klik untuk memasang di "${acct.name}"`, `Click to install on "${acct.name}"`)
                                }
                                className={`wf-press h-6.5 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                                  hasInstalled
                                    ? 'bg-[var(--wf-accent-soft)] text-[var(--wf-accent)]'
                                    : 'bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                                }`}
                              >
                                {hasInstalled ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Plus className="w-3 h-3" />
                                )}
                                {acct.name}
                              </button>
                              {!hasInstalled && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleSyncToAccount(ext, acct)}
                                  title={tr(`Kirim instruksi ke "${acct.name}"`, `Send setup prompt to "${acct.name}"`)}
                                  className="h-6.5 w-6.5 rounded-full flex items-center justify-center bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-accent)] text-[var(--wf-accent)] disabled:opacity-40"
                                >
                                  <Send className="w-2.5 h-2.5" />
                                </button>
                              )}
                              {hasInstalled && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onSelectAccount(acct.id);
                                  }}
                                  title={tr(`Beralih ke "${acct.name}"`, `Switch to "${acct.name}"`)}
                                  className="sr-only"
                                >
                                  {acct.name}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {accounts.length > 1 && (
                        isAllInstalled ? (
                          <button
                            type="button"
                            onClick={() => void handleUninstallAllAccounts(ext)}
                            className="h-6.5 px-2.5 rounded-full text-[11px] font-medium bg-[var(--wf-page)] border border-[var(--wf-hairline)] hover:border-[var(--wf-flag)] text-[var(--wf-secondary)] hover:text-[var(--wf-flag)]"
                          >
                            {tr('Lepas Semua', 'Remove All')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleInstallAllAccounts(ext)}
                            className="wf-press h-6.5 px-2.5 rounded-full text-[11px] font-medium bg-[var(--wf-accent)] text-[var(--wf-page)] hover:bg-[var(--wf-accent-hover)] inline-flex items-center gap-1"
                          >
                            <Users className="w-3 h-3" />
                            {tr('Pasang ke Semua', 'Install on All')}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
