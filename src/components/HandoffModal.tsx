import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Clock,
  RefreshCw,
  Send,
  Sparkles,
  TextCursorInput,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type { Account, HandoffRequest } from '../types';
import { DefaultMuseAvatar } from './DefaultMuseAvatar';

interface HandoffModalProps {
  open: boolean;
  accounts: Account[];
  sourceAccountId: string | null;
  initialTargetAccountId?: string | null;
  onClose: () => void;
  onExecuteHandoff: (req: HandoffRequest) => Promise<void>;
}

function isMuseAccountUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'muse.ai' || host.endsWith('.muse.ai');
  } catch {
    return false;
  }
}

export const HandoffModal: React.FC<HandoffModalProps> = ({
  open,
  accounts,
  sourceAccountId,
  initialTargetAccountId,
  onClose,
  onExecuteHandoff,
}) => {
  const { isEn, tr } = useI18n();
  const [targetId, setTargetId] = useState<string>('');
  const [text, setText] = useState('');
  const [messageCount, setMessageCount] = useState(0);
  const [loadingContext, setLoadingContext] = useState(false);
  const [openNewSideChat, setOpenNewSideChat] = useState(true);
  const [cooldownMinutes, setCooldownMinutes] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const sourceAccount = accounts.find((a) => a.id === sourceAccountId) ?? null;
  const candidateTargets = accounts.filter((a) => a.id !== sourceAccountId);
  const selectedTarget =
    candidateTargets.find((a) => a.id === targetId) ?? candidateTargets[0] ?? null;

  const loadContext = async (acctId: string, sourceName: string) => {
    setLoadingContext(true);
    try {
      const res = await window.museLihat.extractConversationContext(acctId, 6);
      setMessageCount(res.messages.length);
      if (res.formatted.trim()) {
        setText(
          isEn
            ? `[Context Handoff from "${sourceName}"]\nPlease continue helping with this conversation:\n\n${res.formatted}\n\nMy next request: `
            : `[Oper Konteks dari "${sourceName}"]\nMohon lanjutkan membantu berdasarkan percakapan berikut:\n\n${res.formatted}\n\nPermintaan berikutnya: `
        );
      } else {
        setText(
          isEn
            ? `[Context Handoff from "${sourceName}"]\nPlease continue from my previous session:\n`
            : `[Oper Konteks dari "${sourceName}"]\nMohon lanjutkan dari sesi saya sebelumnya:\n`
        );
      }
    } finally {
      setLoadingContext(false);
    }
  };

  useEffect(() => {
    if (!open || !sourceAccount) return;
    const now = Date.now();
    const candidates = accounts.filter((a) => a.id !== sourceAccount.id);
    const preferred =
      (initialTargetAccountId &&
        candidates.find((a) => a.id === initialTargetAccountId)) ||
      candidates.find((a) => !a.cooldownUntil || a.cooldownUntil <= now) ||
      candidates[0];
    setTargetId(preferred?.id ?? '');
    setOpenNewSideChat(preferred ? isMuseAccountUrl(preferred.url) : true);
    setCooldownMinutes(null);
    setBusy(false);
    void loadContext(sourceAccount.id, sourceAccount.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sourceAccountId, initialTargetAccountId]);

  if (!open || !sourceAccount) return null;

  const now = Date.now();
  const isTargetMuse = selectedTarget ? isMuseAccountUrl(selectedTarget.url) : false;

  const handleSubmit = async (autoSend: boolean) => {
    if (!selectedTarget || !text.trim() || busy) return;
    setBusy(true);
    const req: HandoffRequest = {
      sourceAccountId: sourceAccount.id,
      targetAccountId: selectedTarget.id,
      text: text.trim(),
      autoSend,
      openNewSideChat: isTargetMuse ? openNewSideChat : false,
      sourceCooldownMinutes: cooldownMinutes,
    };
    onClose();
    await onExecuteHandoff(req);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[580px] max-h-[88vh] flex flex-col rounded-[22px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-[var(--wf-shadow-page)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--wf-hairline)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[var(--wf-accent-soft)] flex items-center justify-center">
              <ArrowRightLeft className="w-4 h-4 text-[var(--wf-accent)]" />
            </div>
            <div>
              <h2 className="font-editorial text-[19px] text-[var(--wf-ink)]">
                {isEn ? (
                  <>
                    Context <em className="italic text-[var(--wf-accent)]">Handoff</em>
                  </>
                ) : (
                  <>
                    Oper <em className="italic text-[var(--wf-accent)]">Konteks</em>
                  </>
                )}
              </h2>
              <p className="text-[11.5px] text-[var(--wf-secondary)]">
                {tr(
                  `Ambil konteks terbaru dari "${sourceAccount.name}" dan lanjutkan mulus di akun lain`,
                  `Extract recent context from "${sourceAccount.name}" and continue seamlessly in another account`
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

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {candidateTargets.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="font-editorial text-[16px] text-[var(--wf-ink)]">
                {tr('Tidak ada akun lain tersedia', 'No other accounts available')}
              </p>
              <p className="text-[12px] text-[var(--wf-secondary)]">
                {tr(
                  'Tambahkan minimal 2 akun terlebih dahulu untuk menggunakan fitur Oper Konteks.',
                  'Add at least 2 accounts first to use Context Handoff.'
                )}
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <label className="text-[11.5px] font-medium text-[var(--wf-secondary)]">
                  {tr('Akun Tujuan', 'Target Account')}
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  {candidateTargets.map((acct) => {
                    const active = selectedTarget?.id === acct.id;
                    const cooling = Boolean(acct.cooldownUntil && acct.cooldownUntil > now);
                    return (
                      <button
                        key={acct.id}
                        type="button"
                        onClick={() => {
                          setTargetId(acct.id);
                          setOpenNewSideChat(isMuseAccountUrl(acct.url));
                        }}
                        className={`wf-press h-9 px-3 rounded-full border inline-flex items-center gap-2 text-[12px] transition-all ${
                          active
                            ? 'bg-[var(--wf-accent-soft)] border-[var(--wf-accent)] text-[var(--wf-ink)] font-medium'
                            : 'bg-[var(--wf-well)]/70 border-[var(--wf-hairline)] text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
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
                        <span className="truncate max-w-[130px]">{acct.name}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                            cooling
                              ? 'bg-[#C8641E]/15 text-[#C8641E]'
                              : 'bg-[#2F855A]/15 text-[#2F855A]'
                          }`}
                        >
                          {cooling ? tr('Jeda', 'Cooldown') : tr('Siap', 'Ready')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-medium text-[var(--wf-secondary)]">
                    {tr(
                      `Pesan Oper Konteks${messageCount > 0 ? ` (${messageCount} pesan diambil)` : ''}`,
                      `Handoff Prompt${messageCount > 0 ? ` (${messageCount} messages captured)` : ''}`
                    )}
                  </span>
                  <button
                    type="button"
                    disabled={loadingContext}
                    onClick={() => void loadContext(sourceAccount.id, sourceAccount.name)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--wf-accent)] hover:underline disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingContext ? 'animate-spin' : ''}`} />
                    {tr('Ambil Ulang', 'Re-extract')}
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={tr(
                    'Mengambil pesan terbaru… atau ketik/tempel konteks Anda di sini',
                    'Extracting recent messages… or type/paste your context here'
                  )}
                  className="w-full p-3 rounded-2xl bg-[var(--wf-well)] border border-[var(--wf-hairline)] text-[12.5px] text-[var(--wf-ink)] leading-relaxed outline-none select-text resize-y"
                />
                <div className="flex items-center justify-between text-[10.5px] text-[var(--wf-tertiary)]">
                  <span>
                    {tr(
                      'Bebas edit ringkasan atau tambahkan instruksi lanjutan di bagian akhir',
                      'Feel free to edit the summary or append your next instruction'
                    )}
                  </span>
                  <span className="tabular-nums">
                    {tr(`${text.length} karakter`, `${text.length} chars`)}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--wf-hairline)] flex flex-col gap-2.5">
                {isTargetMuse && (
                  <label className="inline-flex items-center gap-2 text-[12px] text-[var(--wf-ink)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={openNewSideChat}
                      onChange={(e) => setOpenNewSideChat(e.target.checked)}
                      className="w-3.5 h-3.5 accent-[var(--wf-accent)]"
                    />
                    <Sparkles className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
                    <span>
                      {tr(
                        'Buka "Obrolan Samping" baru di akun tujuan',
                        'Open a fresh Muse "Side Chat" in target account'
                      )}
                    </span>
                  </label>
                )}

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--wf-secondary)]">
                    <Clock className="w-3.5 h-3.5 text-[#C8641E]" />
                    {tr(
                      `Pengingat jeda untuk "${sourceAccount.name}":`,
                      `Cooldown timer for "${sourceAccount.name}":`
                    )}
                  </span>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { val: null, label: tr('Tidak Ada', 'None') },
                        { val: 30, label: '30m' },
                        { val: 60, label: '1j' },
                        { val: 180, label: '3j' },
                        { val: 300, label: '5j' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={String(opt.val)}
                        type="button"
                        onClick={() => setCooldownMinutes(opt.val)}
                        className={`h-6.5 px-2.5 rounded-full text-[11px] transition-colors ${
                          cooldownMinutes === opt.val
                            ? 'bg-[#C8641E]/18 text-[#C8641E] font-medium'
                            : 'bg-[var(--wf-well)] text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {candidateTargets.length > 0 && (
          <div className="px-5 py-3.5 border-t border-[var(--wf-hairline)] flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-8.5 px-4 rounded-full text-[12px] text-[var(--wf-secondary)] hover:bg-[var(--wf-well)]"
            >
              {tr('Batal', 'Cancel')}
            </button>
            <button
              type="button"
              disabled={!selectedTarget || !text.trim() || busy}
              onClick={() => void handleSubmit(false)}
              className="wf-press h-8.5 px-4 rounded-full text-[12px] font-medium bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] border border-[var(--wf-hairline)] text-[var(--wf-ink)] inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <TextCursorInput className="w-3.5 h-3.5 text-[var(--wf-accent)]" />
              {tr('Pindah & Isi', 'Switch & Pre-fill')}
            </button>
            <button
              type="button"
              disabled={!selectedTarget || !text.trim() || busy}
              onClick={() => void handleSubmit(true)}
              className="wf-press h-8.5 px-4 rounded-full text-[12px] font-medium bg-[var(--wf-accent)] text-[var(--wf-page)] hover:bg-[var(--wf-accent-hover)] inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <Send className="w-3.5 h-3.5" />
              {tr('Pindah & Kirim', 'Switch & Send')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
