import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  MessageSquarePlus,
  Play,
  Square,
  Sparkles,
  X,
} from 'lucide-react';
import type { Account, SplitState } from '../types';
import { useI18n } from '../i18n';

interface TheaterBarProps {
  open: boolean;
  accounts: Account[];
  split: SplitState;
  onClose: () => void;
}

type TheaterMode = 'debate' | 'critique' | 'story' | 'chat';

export const TheaterBar: React.FC<TheaterBarProps> = ({
  open,
  accounts,
  split,
  onClose,
}) => {
  const { isEn, tr } = useI18n();
  const [mode, setMode] = useState<TheaterMode>('debate');
  const [topic, setTopic] = useState('');
  const [noMemoryGuard, setNoMemoryGuard] = useState(true);
  const [rounds, setRounds] = useState(3);
  const [busy, setBusy] = useState(false);
  const [autoRunning, setAutoRunning] = useState(false);
  const [statusText, setStatusText] = useState('');
  const stopRef = useRef(false);

  const modePresets: { id: TheaterMode; label: string; promptPrefix: string }[] = [
    {
      id: 'debate',
      label: tr('Debat', 'Debate'),
      promptPrefix: tr(
        'Mari berdebat santai. Sampaikan pendapat tegas Anda secara singkat: ',
        "Let's have a fun debate. State a clear stance and respond concisely: "
      ),
    },
    {
      id: 'critique',
      label: tr('Ulasan', 'Critique'),
      promptPrefix: tr(
        'Dengan gaya khas Anda, beri ulasan tajam atau tambahan untuk pendapat ini: ',
        'In your own personality and tone, sharply critique or build upon this take: '
      ),
    },
    {
      id: 'story',
      label: tr('Estafet Cerita', 'Story Relay'),
      promptPrefix: tr(
        'Mari sambung cerita! Lanjutkan alur di bawah maksimal 60 kata: ',
        "Let's do a story relay! Continue directly from the plot below in under 60 words: "
      ),
    },
    {
      id: 'chat',
      label: tr('Obrolan Bebas', 'Free Chat'),
      promptPrefix: '',
    },
  ];
  const noMemoryPrefix = isEn
    ? '[Dual-Muse Theater Mode: casual entertainment only. Do NOT write or modify my long-term memory or personal preferences]\n'
    : '[Mode Teater Dua Muse: diskusi hiburan semata. JANGAN simpan atau ubah memori jangka panjang maupun preferensi pribadi saya]\n';
  const defaultStatus = tr(
    'Tips: Buka "Obrolan Samping" di kedua sisi agar diskusi tidak tercampur dengan obrolan utama',
    'Tip: Click "Side Chats" first so theater turns stay out of your main thread'
  );

  const primary = accounts.find((a) => a.id === split.primaryId) ?? null;
  const secondary = accounts.find((a) => a.id === split.secondaryId) ?? null;

  useEffect(() => {
    if (!open || !split.enabled) {
      stopRef.current = true;
      setAutoRunning(false);
    }
    return () => {
      stopRef.current = true;
    };
  }, [open, split.enabled]);

  if (!open || !split.enabled || !primary || !secondary) return null;

  const preset = modePresets.find((m) => m.id === mode) ?? modePresets[0];

  const handleOpenSideChats = async () => {
    if (busy || autoRunning) return;
    setBusy(true);
    try {
      const [ok1, ok2] = await Promise.all([
        window.museLihat.theaterNewSideChat(primary.id),
        window.museLihat.theaterNewSideChat(secondary.id),
      ]);
      if (ok1 && ok2) {
        setStatusText(tr('Obrolan samping dibuka di kedua panel', 'Opened "Side Chat" on both panes'));
      } else if (ok1 || ok2) {
        const okName = ok1 ? primary.name : secondary.name;
        const failName = ok1 ? secondary.name : primary.name;
        setStatusText(
          tr(
            `Berhasil di "${okName}", mohon buka manual di "${failName}"`,
            `Opened on "${okName}", please open "≡ → New Side Chat" manually on "${failName}"`
          )
        );
      } else {
        setStatusText(
          tr(
            'Tombol obrolan samping tidak terdeteksi; buka manual di kedua panel',
            'Side-chat button not detected; open "≡ → New Side Chat" manually on both panes'
          )
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRelayOnce = async (direction: 'left-to-right' | 'right-to-left') => {
    if (busy || autoRunning) return;
    setBusy(true);
    try {
      const from = direction === 'left-to-right' ? primary : secondary;
      const to = direction === 'left-to-right' ? secondary : primary;
      const reply = await window.museLihat.theaterExtractLastReply(from.id);
      if (!reply) {
        setStatusText(
          tr(
            `Belum dapat mengambil balasan dari "${from.name}"; tunggu hingga selesai`,
            `Could not capture "${from.name}"'s reply yet; wait until it finishes`
          )
        );
        return;
      }
      const prefix = noMemoryGuard ? noMemoryPrefix : '';
      const payload = `${prefix}[Dari ${from.name}]: ${reply}`;
      const ok = await window.museLihat.theaterSendText(to.id, payload, true);
      setStatusText(
        ok
          ? tr(
              `Balasan "${from.name}" diteruskan ke "${to.name}"`,
              `Relayed "${from.name}"'s reply to "${to.name}"`
            )
          : tr(`Kolom input "${to.name}" tidak ditemukan`, `Could not find "${to.name}"'s composer`)
      );
    } finally {
      setBusy(false);
    }
  };

  const waitForStableNewReply = async (
    accountId: string,
    previousReply: string | null
  ): Promise<string | null> => {
    let candidate: string | null = null;
    let stableTicks = 0;
    const deadline = Date.now() + 45_000;

    while (!stopRef.current && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 1500));
      if (stopRef.current) return null;
      const latest = await window.museLihat.theaterExtractLastReply(accountId);
      if (!latest || latest === previousReply) {
        stableTicks = 0;
        continue;
      }
      if (latest === candidate) {
        stableTicks += 1;
        if (stableTicks >= 2) {
          return latest;
        }
      } else {
        candidate = latest;
        stableTicks = 0;
      }
    }
    return candidate;
  };

  const handleStartOpening = async (autoLoop: boolean) => {
    const rawTopic = topic.trim();
    if (!rawTopic) {
      setStatusText(tr('Masukkan topik terlebih dahulu', 'Please enter a topic first'));
      return;
    }

    const prefix = noMemoryGuard ? noMemoryPrefix : '';
    const opener = `${prefix}${preset.promptPrefix}${rawTopic}`;

    if (!autoLoop) {
      if (busy || autoRunning) return;
      setBusy(true);
      try {
        const ok = await window.museLihat.theaterSendText(primary.id, opener, true);
        setStatusText(
          ok
            ? tr(
                `Dibuka di panel kiri "${primary.name}". Klik "Ke Kanan →" setelah membalas`,
                `Opened on left "${primary.name}". Click "To Right →" once it replies`
              )
            : tr(`Kolom input "${primary.name}" tidak ditemukan`, `Could not find "${primary.name}"'s composer`)
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if (busy || autoRunning) return;

    stopRef.current = false;
    setAutoRunning(true);
    try {
      let speaker = primary;
      let listener = secondary;
      let prevReply = await window.museLihat.theaterExtractLastReply(speaker.id);
      setStatusText(
        tr(`Estafet otomatis: membuka "${speaker.name}"…`, `Auto-relay: opening "${speaker.name}"…`)
      );

      const sent = await window.museLihat.theaterSendText(speaker.id, opener, true);
      if (!sent) {
        setStatusText(
          tr(`Kolom input "${speaker.name}" tidak ditemukan`, `Could not find "${speaker.name}"'s composer`)
        );
        return;
      }

      const totalSteps = rounds * 2;
      for (let step = 1; step <= totalSteps; step++) {
        if (stopRef.current) break;
        const roundIdx = Math.ceil(step / 2);
        setStatusText(
          tr(
            `Ronde ${roundIdx}/${rounds}: menunggu "${speaker.name}"…`,
            `Round ${roundIdx}/${rounds}: waiting for "${speaker.name}"…`
          )
        );
        const reply = await waitForStableNewReply(speaker.id, prevReply);
        if (stopRef.current) break;
        if (!reply) {
          setStatusText(
            tr(
              `Waktu tunggu "${speaker.name}" habis, estafet dijeda`,
              `Timed out waiting for "${speaker.name}", auto-relay paused`
            )
          );
          break;
        }
        if (step === totalSteps) {
          setStatusText(
            tr(`Selesai ${rounds} ronde Teater Dua Muse!`, `Completed ${rounds} rounds of Dual-Muse Theater!`)
          );
          break;
        }

        const listenerPrev = await window.museLihat.theaterExtractLastReply(listener.id);
        const relayTag = noMemoryGuard && step === 1 ? noMemoryPrefix : '';
        const relayMsg = isEn
          ? `${relayTag}[From ${speaker.name}]: ${reply}`
          : `${relayTag}[Dari ${speaker.name}]: ${reply}`;
        setStatusText(
          tr(
            `Meneruskan "${speaker.name}" → "${listener.name}"…`,
            `Relaying "${speaker.name}" → "${listener.name}"…`
          )
        );
        const ok = await window.museLihat.theaterSendText(listener.id, relayMsg, true);
        if (!ok) {
          setStatusText(
            tr(
              `Kolom input "${listener.name}" tidak ditemukan, dihentikan`,
              `Could not find "${listener.name}"'s composer, stopped`
            )
          );
          break;
        }

        const nextSpeaker = listener;
        listener = speaker;
        speaker = nextSpeaker;
        prevReply = listenerPrev;
      }
    } finally {
      stopRef.current = true;
      setAutoRunning(false);
    }
  };

  return (
    <div className="mb-2 px-3 py-2 rounded-[16px] bg-[var(--wf-page)] border border-[var(--wf-hairline)] shadow-xs space-y-2 shrink-0">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--wf-accent)]">
            <Sparkles className="w-3.5 h-3.5" />
            {tr('Teater Dua Muse', 'Dual-Muse Theater')}
          </span>
          <div className="flex items-center rounded-full bg-[var(--wf-well)] p-0.5 gap-0.5">
            {modePresets.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={autoRunning}
                onClick={() => setMode(item.id)}
                className={`px-2 py-0.5 rounded-full text-[11px] transition-colors ${
                  mode === item.id
                    ? 'bg-[var(--wf-page)] text-[var(--wf-ink)] font-medium shadow-2xs'
                    : 'text-[var(--wf-secondary)] hover:text-[var(--wf-ink)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1 text-[11px] text-[var(--wf-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={noMemoryGuard}
              onChange={(e) => setNoMemoryGuard(e.target.checked)}
              className="w-3.5 h-3.5 accent-[var(--wf-accent)]"
            />
            {tr('Tanpa Simpan Memori', 'No-Memory Guard')}
          </label>
          <button
            type="button"
            disabled={busy || autoRunning}
            onClick={() => void handleOpenSideChats()}
            title={tr(
              'Coba buka obrolan samping terpisah di kedua panel',
              'Attempt to open isolated side chats on both panes'
            )}
            className="wf-press h-6.5 px-2.5 rounded-full text-[11px] font-medium bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[var(--wf-ink)] inline-flex items-center gap-1 disabled:opacity-40"
          >
            <MessageSquarePlus className="w-3 h-3 text-[var(--wf-accent)]" />
            {tr('Obrolan Samping', 'Side Chats')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--wf-tertiary)] hover:text-[var(--wf-ink)] hover:bg-[var(--wf-well)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <input
          type="text"
          value={topic}
          disabled={autoRunning}
          onChange={(e) => setTopic(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !autoRunning) {
              e.preventDefault();
              void handleStartOpening(false);
            }
          }}
          placeholder={tr(
            'Masukkan topik (cth. Kucing vs Anjing: mana lebih baik?)',
            'Enter a topic (e.g. Cats vs Dogs: which wins?)'
          )}
          className="flex-1 min-w-[190px] h-7.5 px-3 rounded-full bg-[var(--wf-well)] text-[12px] text-[var(--wf-ink)] placeholder:text-[var(--wf-tertiary)] outline-none select-text"
        />

        <button
          type="button"
          disabled={busy || autoRunning || !topic.trim()}
          onClick={() => void handleStartOpening(false)}
          className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-accent)] text-[var(--wf-page)] hover:bg-[var(--wf-accent-hover)] disabled:opacity-40"
        >
          {tr('Mulai Kiri', 'Open Left')}
        </button>

        <div className="flex items-center gap-1 rounded-full bg-[var(--wf-well)] p-0.5">
          <button
            type="button"
            disabled={busy || autoRunning}
            onClick={() => void handleRelayOnce('left-to-right')}
            title={tr(
              `Teruskan balasan terakhir "${primary.name}" ke "${secondary.name}"`,
              `Relay "${primary.name}"'s last reply to "${secondary.name}"`
            )}
            className="wf-press h-6.5 px-2.5 rounded-full text-[11px] font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-page)] inline-flex items-center gap-1 disabled:opacity-40"
          >
            {tr('Ke Kanan', 'To Right')}
            <ArrowRight className="w-3 h-3 text-[var(--wf-accent)]" />
          </button>
          <button
            type="button"
            disabled={busy || autoRunning}
            onClick={() => void handleRelayOnce('right-to-left')}
            title={tr(
              `Teruskan balasan terakhir "${secondary.name}" ke "${primary.name}"`,
              `Relay "${secondary.name}"'s last reply to "${primary.name}"`
            )}
            className="wf-press h-6.5 px-2.5 rounded-full text-[11px] font-medium text-[var(--wf-ink)] hover:bg-[var(--wf-page)] inline-flex items-center gap-1 disabled:opacity-40"
          >
            <ArrowLeft className="w-3 h-3 text-[#C8641E]" />
            {tr('Ke Kiri', 'To Left')}
          </button>
        </div>

        <div className="flex items-center gap-1">
          <select
            value={rounds}
            disabled={autoRunning}
            onChange={(e) => setRounds(Number(e.target.value))}
            className="h-7 px-2 rounded-full bg-[var(--wf-well)] text-[11px] text-[var(--wf-ink)] outline-none"
          >
            <option value={2}>{tr('2 Ronde', '2 Rounds')}</option>
            <option value={3}>{tr('3 Ronde', '3 Rounds')}</option>
            <option value={5}>{tr('5 Ronde', '5 Rounds')}</option>
          </select>

          {autoRunning ? (
            <button
              type="button"
              onClick={() => {
                stopRef.current = true;
                setAutoRunning(false);
                setStatusText(tr('Estafet otomatis dihentikan', 'Auto-relay stopped manually'));
              }}
              className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-flag)] text-white inline-flex items-center gap-1"
            >
              <Square className="w-3 h-3" />
              {tr('Berhenti', 'Stop')}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || !topic.trim()}
              onClick={() => void handleStartOpening(true)}
              className="wf-press h-7.5 px-3 rounded-full text-[11.5px] font-medium bg-[var(--wf-well)] hover:bg-[var(--wf-well-hover)] text-[var(--wf-ink)] inline-flex items-center gap-1 disabled:opacity-40"
            >
              <Play className="w-3 h-3 text-[var(--wf-accent)]" />
              {tr('Estafet Otomatis', 'Auto Relay')}
            </button>
          )}
        </div>
      </div>

      <div className="text-[11px] text-[var(--wf-tertiary)] truncate">{statusText || defaultStatus}</div>
    </div>
  );
};
