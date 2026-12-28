import type {
  ResolvedLanguage,
  SharedExtension,
  SharedExtensionDraft,
} from '../src/types';

export function getAuditExtensionsPrompt(lang: ResolvedLanguage): string {
  if (lang === 'en-US') {
    return [
      'Please list all custom tools, Skills (SKILL.md workflows), and Custom Connectors / MCP servers currently installed or configured in your account environment (exclude default built-in platform features, and NEVER output any API keys, tokens, cookies, passwords, or secrets).',
      'Respond strictly with a single ```json code block containing a JSON array (no extra prose), formatted as:',
      '```json',
      '[',
      '  {',
      '    "kind": "skill",',
      '    "name": "Skill Name",',
      '    "description": "One-sentence summary",',
      '    "skillContent": "Full SKILL.md or core step-by-step instructions"',
      '  },',
      '  {',
      '    "kind": "mcp",',
      '    "name": "MCP or Connector Name",',
      '    "description": "One-sentence summary",',
      '    "mcpUrl": "https://... for remote servers; omit for local VM tools",',
      '    "mcpTransport": "streamable-http | sse | stdio",',
      '    "mcpAuth": "oauth"',
      '  }',
      ']',
      '```',
      'If no custom Skills or MCPs are installed, output an empty array `[]`.',
    ].join('\n');
  }

  return [
    'Tolong tampilkan semua alat kustom, Skill (dokumen SKILL.md), dan Custom Connector / server MCP yang saat ini terpasang di akun Anda (jangan sertakan fitur bawaan dan JANGAN pernah menampilkan API Key, Token, Cookie, kata sandi, atau rahasia lainnya).',
    'Jawab hanya dengan satu blok kode ```json berisi array JSON (tanpa penjelasan tambahan), dengan format:',
    '```json',
    '[',
    '  {',
    '    "kind": "skill",',
    '    "name": "Nama Skill",',
    '    "description": "Ringkasan fungsi dalam satu kalimat",',
    '    "skillContent": "Isi lengkap SKILL.md atau langkah inti instruksi"',
    '  },',
    '  {',
    '    "kind": "mcp",',
    '    "name": "Nama MCP atau Connector",',
    '    "description": "Ringkasan fungsi dalam satu kalimat",',
    '    "mcpUrl": "https://... untuk server jarak jauh; kosongkan untuk alat VM lokal",',
    '    "mcpTransport": "streamable-http | sse | stdio",',
    '    "mcpCommand": "Perintah instal/jalankan jika stdio lokal, kosongkan untuk remote",',
    '    "mcpAuth": "oauth"',
    '  }',
    ']',
    '```',
    'Jika belum ada Skill atau MCP kustom yang terpasang, tampilkan array kosong `[]`.',
  ].join('\n');
}

interface RawAuditItem {
  kind?: unknown;
  name?: unknown;
  description?: unknown;
  mcpUrl?: unknown;
  mcpTransport?: unknown;
  mcpAuth?: unknown;
  mcpCommand?: unknown;
  skillContent?: unknown;
}

export function parseAuditReply(
  replyText: string,
  accountId: string
): SharedExtensionDraft[] {
  const trimmed = replyText.trim();
  if (!trimmed) return [];

  let jsonCandidate = '';
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    jsonCandidate = fenced[1].trim();
  } else {
    const start = trimmed.indexOf('[');
    const end = trimmed.lastIndexOf(']');
    if (start !== -1 && end > start) {
      jsonCandidate = trimmed.slice(start, end + 1);
    }
  }

  if (!jsonCandidate) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonCandidate);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) return [];

  const results: SharedExtensionDraft[] = [];
  for (const raw of parsed) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as RawAuditItem;
    const kind = item.kind === 'mcp' || item.kind === 'skill' ? item.kind : null;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!kind || !name) continue;

    const description =
      typeof item.description === 'string' ? item.description.trim() : '';
    const mcpUrl =
      kind === 'mcp' && typeof item.mcpUrl === 'string' && item.mcpUrl.trim()
        ? item.mcpUrl.trim()
        : undefined;
    const mcpTransport =
      kind === 'mcp' &&
      (item.mcpTransport === 'streamable-http' ||
        item.mcpTransport === 'sse' ||
        item.mcpTransport === 'stdio')
        ? item.mcpTransport
        : kind === 'mcp'
          ? mcpUrl
            ? 'streamable-http'
            : 'stdio'
          : undefined;
    const mcpAuth =
      kind === 'mcp' &&
      (item.mcpAuth === 'oauth' || item.mcpAuth === 'api-key' || item.mcpAuth === 'none')
        ? item.mcpAuth
        : kind === 'mcp'
          ? mcpUrl
            ? 'oauth'
            : 'none'
          : undefined;
    const mcpCommand =
      kind === 'mcp' && typeof item.mcpCommand === 'string' && item.mcpCommand.trim()
        ? item.mcpCommand.trim()
        : undefined;
    const skillContent =
      kind === 'skill' && typeof item.skillContent === 'string'
        ? item.skillContent.trim()
        : undefined;

    results.push({
      kind,
      name,
      description,
      mcpUrl,
      mcpTransport,
      mcpAuth,
      mcpCommand,
      skillContent,
      installedAccountIds: [accountId],
      sourceAccountId: accountId,
    });
  }
  return results;
}

export function buildSyncPrompt(
  ext: SharedExtension,
  lang: ResolvedLanguage = 'zh-CN'
): string {
  const isEn = lang === 'en-US';
  if (ext.kind === 'mcp') {
    if (ext.mcpUrl?.trim()) {
      const transportLabel =
        ext.mcpTransport === 'sse' ? 'remote SSE' : 'remote streamable HTTP';
      const authLabel =
        ext.mcpAuth === 'api-key'
          ? 'API Key / Bearer Token'
          : ext.mcpAuth === 'none'
            ? 'None'
            : 'OAuth';
      return [
        'Create a Custom Connector for a new remote MCP server, then connect to it:',
        `Name: ${ext.name}`,
        `Transport: ${transportLabel}`,
        `URL: ${ext.mcpUrl}`,
        `Auth: ${authLabel}`,
        ext.description ? `Purpose: ${ext.description}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    }

    if (isEn) {
      return [
        `Please install and configure the following local / stdio MCP tool in your cloud VM environment: "${ext.name}"`,
        ext.description ? `Description: ${ext.description}` : '',
        ext.mcpCommand ? `Install / Launch command: ${ext.mcpCommand}` : '',
        'Search for or install this tool, register it as an MCP in your environment, and report back once ready.',
      ]
        .filter(Boolean)
        .join('\n');
    }

    return [
      `Tolong pasang dan konfigurasikan alat MCP lokal / stdio berikut di lingkungan cloud VM Anda: "${ext.name}"`,
      ext.description ? `Deskripsi: ${ext.description}` : '',
      ext.mcpCommand ? `Perintah instal / jalankan: ${ext.mcpCommand}` : '',
      'Cari atau pasang alat ini, daftarkan sebagai MCP, lalu beri tahu saya jika sudah siap.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (isEn) {
    return [
      `Please install and save the following custom Skill in your environment: "${ext.name}"`,
      ext.description ? `Purpose: ${ext.description}` : '',
      'Save the full SKILL.md specification below as a persistent Skill for future conversations:',
      '```markdown',
      ext.skillContent?.trim() || `# ${ext.name}\n\n${ext.description}`,
      '```',
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `Tolong pasang dan simpan Skill kustom berikut di lingkungan Anda: "${ext.name}"`,
    ext.description ? `Tujuan: ${ext.description}` : '',
    'Simpan spesifikasi SKILL.md lengkap di bawah ini sebagai Skill permanen untuk percakapan selanjutnya:',
    '```markdown',
    ext.skillContent?.trim() || `# ${ext.name}\n\n${ext.description}`,
    '```',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildBatchSyncPrompt(
  extensions: SharedExtension[],
  lang: ResolvedLanguage = 'zh-CN'
): string {
  const isEn = lang === 'en-US';
  const remoteMcps = extensions.filter(
    (e) => e.kind === 'mcp' && Boolean(e.mcpUrl?.trim())
  );
  const localMcps = extensions.filter(
    (e) => e.kind === 'mcp' && !e.mcpUrl?.trim()
  );
  const skills = extensions.filter((e) => e.kind === 'skill');

  const total = remoteMcps.length + localMcps.length + skills.length;
  const sections: string[] = [
    isEn
      ? `Please batch-install and configure the following ${total} extensions in your environment (prompt me if any OAuth sign-in or confirmation is needed):`
      : `Tolong pasang dan konfigurasikan ${total} ekstensi berikut secara sekaligus di lingkungan Anda (beri tahu saya jika perlu izin OAuth atau konfirmasi):`,
  ];

  if (remoteMcps.length > 0) {
    sections.push(
      '',
      isEn
        ? `### Remote MCP / Custom Connectors (${remoteMcps.length})`
        : `### Remote MCP / Custom Connectors (${remoteMcps.length} item)`
    );
    remoteMcps.forEach((ext, i) => {
      const transportLabel =
        ext.mcpTransport === 'sse' ? 'remote SSE' : 'remote streamable HTTP';
      const authLabel =
        ext.mcpAuth === 'api-key'
          ? 'API Key / Bearer Token'
          : ext.mcpAuth === 'none'
            ? 'None'
            : 'OAuth';
      sections.push(
        `${i + 1}. Name: ${ext.name}`,
        `   Transport: ${transportLabel}`,
        `   URL: ${ext.mcpUrl}`,
        `   Auth: ${authLabel}`,
        ...(ext.description ? [`   Purpose: ${ext.description}`] : [])
      );
    });
  }

  if (localMcps.length > 0) {
    sections.push(
      '',
      isEn
        ? `### Local / VM Stdio MCP Tools (${localMcps.length} — install & register in your VM)`
        : `### Alat MCP Lokal / Stdio VM (${localMcps.length} item — pasang & daftarkan di VM)`
    );
    localMcps.forEach((ext, i) => {
      sections.push(
        `${i + 1}. ${isEn ? 'Name' : 'Nama'}: ${ext.name}`,
        ...(ext.description
          ? [`   ${isEn ? 'Description' : 'Deskripsi'}: ${ext.description}`]
          : []),
        ...(ext.mcpCommand
          ? [`   ${isEn ? 'Command' : 'Perintah'}: ${ext.mcpCommand}`]
          : [])
      );
    });
  }

  if (skills.length > 0) {
    sections.push(
      '',
      isEn
        ? `### Custom Skills (${skills.length} — save as persistent Skills)`
        : `### Skill Kustom (${skills.length} item — simpan sebagai Skill permanen)`
    );
    skills.forEach((ext, i) => {
      sections.push(
        `${i + 1}. ${isEn ? 'Skill' : 'Nama Skill'}: ${ext.name}`,
        ...(ext.description
          ? [`   ${isEn ? 'Purpose' : 'Tujuan'}: ${ext.description}`]
          : []),
        '```markdown',
        ext.skillContent?.trim() || `# ${ext.name}\n\n${ext.description}`,
        '```'
      );
    });
  }

  return sections.join('\n');
}
