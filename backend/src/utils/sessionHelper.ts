import { getRedis } from '../config/redis.js';

const memoryStore = new Map<string, { value: string; expiresAt: number }>();

export async function setEphemeralCode(key: string, value: string, ttlSeconds: number): Promise<void> {
  const redis = getRedis();
  if (redis) {
    await redis.set(key, value, 'EX', ttlSeconds);
    return;
  }
  memoryStore.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

export async function getEphemeralCode(key: string): Promise<string | null> {
  const redis = getRedis();
  if (redis) {
    return redis.get(key);
  }
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }
  return entry.value;
}

export async function deleteEphemeralCode(key: string): Promise<void> {
  const redis = getRedis();
  if (redis) {
    await redis.del(key);
    return;
  }
  memoryStore.delete(key);
}

export function parseDeviceInfo(userAgent = '', ip = ''): {
  deviceName: string;
  platform: string;
  location: string;
  ip: string;
} {
  const ua = userAgent.toLowerCase();
  let os = 'Desktop';
  if (ua.includes('windows')) os = 'Windows';
  else if (ua.includes('mac os') || ua.includes('macintosh')) os = 'macOS';
  else if (ua.includes('android')) os = 'Android';
  else if (ua.includes('iphone') || ua.includes('ipad')) os = 'iOS';
  else if (ua.includes('linux')) os = 'Linux';

  let browser = 'Browser';
  if (ua.includes('edg/')) browser = 'Edge';
  else if (ua.includes('chrome/')) browser = 'Chrome';
  else if (ua.includes('firefox/')) browser = 'Firefox';
  else if (ua.includes('safari/')) browser = 'Safari';

  return {
    deviceName: `${os} • ${browser}`,
    platform: os,
    location: ip === '::1' || ip === '127.0.0.1' ? 'Localhost' : 'Active network',
    ip,
  };
}

export function maskContact(value: string): string {
  if (value.includes('@')) {
    const [local, domain] = value.split('@');
    const visible = local.slice(0, 2);
    return `${visible}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
  }
  const tail = value.slice(-2);
  return `${'*'.repeat(Math.max(4, value.length - 2))}${tail}`;
}
