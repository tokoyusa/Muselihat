import { net, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type {
  FreeProxyItem,
  FreeProxyQuery,
  FreeProxyResult,
  InstalledVpnApp,
  ProxyProtocol,
  ProxyTestResult,
  VpnAppId,
} from '../src/types';

interface VpnCandidate {
  id: VpnAppId;
  name: string;
  paths: () => string[];
}

const VPN_CANDIDATES: VpnCandidate[] = [
  {
    id: 'protonvpn',
    name: 'Proton VPN',
    paths: () => {
      if (process.platform === 'win32') {
        const pf = process.env.ProgramFiles || 'C:\\Program Files';
        const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
        const local = process.env.LOCALAPPDATA || '';
        return [
          path.join(pf, 'Proton', 'VPN', 'ProtonVPN.Launcher.exe'),
          path.join(pf, 'Proton', 'VPN', 'ProtonVPN.exe'),
          path.join(pf86, 'Proton', 'VPN', 'ProtonVPN.Launcher.exe'),
          path.join(pf, 'Proton Technologies', 'ProtonVPN', 'ProtonVPN.exe'),
          ...(local ? [path.join(local, 'Programs', 'Proton', 'VPN', 'ProtonVPN.Launcher.exe')] : []),
        ];
      }
      if (process.platform === 'darwin') {
        return ['/Applications/ProtonVPN.app', '/Applications/Proton VPN.app'];
      }
      return ['/usr/bin/protonvpn-app', '/usr/bin/protonvpn'];
    },
  },
  {
    id: 'warp',
    name: 'Cloudflare WARP',
    paths: () => {
      if (process.platform === 'win32') {
        const pf = process.env.ProgramFiles || 'C:\\Program Files';
        return [
          path.join(pf, 'Cloudflare', 'Cloudflare WARP', 'Cloudflare WARP.exe'),
        ];
      }
      if (process.platform === 'darwin') {
        return ['/Applications/Cloudflare WARP.app'];
      }
      return ['/usr/bin/warp-cli'];
    },
  },
  {
    id: 'windscribe',
    name: 'Windscribe',
    paths: () => {
      if (process.platform === 'win32') {
        const pf = process.env.ProgramFiles || 'C:\\Program Files';
        return [
          path.join(pf, 'Windscribe', 'Windscribe.exe'),
        ];
      }
      if (process.platform === 'darwin') {
        return ['/Applications/Windscribe.app'];
      }
      return ['/usr/bin/windscribe-cli'];
    },
  },
  {
    id: 'wireguard',
    name: 'WireGuard',
    paths: () => {
      if (process.platform === 'win32') {
        const pf = process.env.ProgramFiles || 'C:\\Program Files';
        return [
          path.join(pf, 'WireGuard', 'wireguard.exe'),
        ];
      }
      if (process.platform === 'darwin') {
        return ['/Applications/WireGuard.app'];
      }
      return [];
    },
  },
];

function findInstalledVpnPath(id: VpnAppId): string | null {
  const entry = VPN_CANDIDATES.find((c) => c.id === id);
  if (!entry) return null;
  for (const candidatePath of entry.paths()) {
    try {
      if (fs.existsSync(candidatePath)) return candidatePath;
    } catch {
      // Skip unreadable path
    }
  }
  return null;
}

export function detectInstalledVpns(): InstalledVpnApp[] {
  return VPN_CANDIDATES.map((c) => ({
    id: c.id,
    name: c.name,
    installed: Boolean(findInstalledVpnPath(c.id)),
  }));
}

export async function launchVpnApp(
  id: VpnAppId
): Promise<{ ok: boolean; error?: string }> {
  const entry = VPN_CANDIDATES.find((c) => c.id === id);
  if (!entry) {
    return { ok: false, error: 'Aplikasi VPN tidak dikenali.' };
  }
  const resolved = findInstalledVpnPath(id);
  if (!resolved) {
    return {
      ok: false,
      error: `${entry.name} belum terpasang di komputer ini. Unduh dari situs resminya terlebih dahulu.`,
    };
  }
  try {
    const errMsg = await shell.openPath(resolved);
    if (errMsg) {
      return { ok: false, error: errMsg };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : `Gagal membuka ${entry.name}.`,
    };
  }
}

function isValidHost(host: string): boolean {
  return /^[a-zA-Z0-9.-]+$/.test(host) && host.length > 0 && host.length <= 253;
}

function normalizeProtocol(raw: string): ProxyProtocol {
  const lower = raw.toLowerCase();
  if (lower === 'socks5' || lower === 'socks4' || lower === 'https') return lower;
  return 'http';
}

export async function fetchFreeProxies(query?: FreeProxyQuery): Promise<FreeProxyResult> {
  const protocolFilter = query?.protocol ?? 'all';
  const countryFilter = (query?.country ?? '').trim().toUpperCase();
  const limit = Math.min(50, Math.max(5, query?.limit ?? 25));

  // Primary: GeoNode JSON API (rich metadata: country, anonymity, latency, uptime)
  try {
    const params = new URLSearchParams({
      limit: String(limit),
      page: '1',
      sort_by: 'lastChecked',
      sort_type: 'desc',
    });
    if (protocolFilter !== 'all') {
      params.set('protocols', protocolFilter);
    }
    if (countryFilter && countryFilter !== 'ALL') {
      params.set('country', countryFilter);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await net.fetch(
        `https://proxylist.geonode.com/api/proxy-list?${params.toString()}`,
        {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        }
      );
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
          if (!isValidHost(ip) || !Number.isInteger(port) || port < 1 || port > 65535) continue;
          const protoList = Array.isArray(row.protocols) ? row.protocols : ['http'];
          const pickedProto =
            protocolFilter !== 'all' && protoList.includes(protocolFilter)
              ? normalizeProtocol(protocolFilter)
              : normalizeProtocol(protoList[0] ?? 'http');
          items.push({
            id: `${pickedProto}-${ip}-${port}`,
            ip,
            port,
            protocol: pickedProto,
            url: `${pickedProto}://${ip}:${port}`,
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
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Fall through to ProxyScrape
  }

  // Fallback: ProxyScrape plain-text API
  try {
    const psProto = protocolFilter === 'all' ? 'http' : protocolFilter;
    const psCountry = countryFilter && countryFilter !== 'ALL' ? countryFilter : 'all';
    const url = `https://api.proxyscrape.com/v2/?request=displayproxies&protocol=${encodeURIComponent(
      psProto
    )}&timeout=5000&country=${encodeURIComponent(psCountry)}&ssl=all&anonymity=all`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await net.fetch(url, { signal: controller.signal });
      if (!res.ok) {
        return {
          ok: false,
          items: [],
          fetchedAt: Date.now(),
          error: `HTTP ${res.status}`,
        };
      }
      const text = await res.text();
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, limit);
      const proto = normalizeProtocol(psProto);
      const items: FreeProxyItem[] = [];
      for (const line of lines) {
        const [ip, portStr] = line.split(':');
        const port = Number(portStr);
        if (!ip || !isValidHost(ip) || !Number.isInteger(port) || port < 1 || port > 65535) {
          continue;
        }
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
      if (items.length === 0) {
        return {
          ok: false,
          items: [],
          fetchedAt: Date.now(),
          error: 'Daftar proxy gratis kosong untuk filter ini.',
        };
      }
      return { ok: true, items, source: 'ProxyScrape', fetchedAt: Date.now() };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return {
      ok: false,
      items: [],
      fetchedAt: Date.now(),
      error: err instanceof Error ? err.message : 'Gagal memuat daftar proxy gratis',
    };
  }
}

export async function testProxy(proxyUrl: string): Promise<ProxyTestResult> {
  const partition = `proxy-test-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const ses = session.fromPartition(partition);

  try {
    const trimmed = proxyUrl.trim();
    if (trimmed) {
      await ses.setProxy({ proxyRules: trimmed });
    } else {
      await ses.setProxy({ mode: 'system' });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const start = Date.now();

    try {
      const res = await ses.fetch('https://ipwho.is/', {
        signal: controller.signal,
        headers: { 'User-Agent': 'MuseLihat-ProxyCheck/1.1' },
      });
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        return { ok: false, error: `HTTP ${res.status}` };
      }
      const data = (await res.json()) as {
        success?: boolean;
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
      // Fallback to ipify if ipwho.is is unreachable
      const fallbackStart = Date.now();
      const res2 = await ses.fetch('https://api.ipify.org?format=json', {
        signal: controller.signal,
      });
      const latencyMs = Date.now() - fallbackStart;
      if (!res2.ok) {
        return { ok: false, error: `HTTP ${res2.status}` };
      }
      const data2 = (await res2.json()) as { ip?: string };
      return {
        ok: true,
        latencyMs,
        ip: data2.ip,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Koneksi proxy gagal',
    };
  } finally {
    try {
      await ses.clearStorageData();
    } catch {
      // Ignore temp session cleanup errors
    }
  }
}
