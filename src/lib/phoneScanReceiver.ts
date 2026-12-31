/** Connects the currently open local KaiWriter tab to its on-demand LAN receiver. */
const ROOT = '/__kaiwriter/phone-scan/';
export type PhoneAddress = { address: string; name: string };
export type PhoneSession = { url: string; desktopToken: string; expires: number };
type PhoneReply = { status: 'waiting' | 'received' | 'saved' | 'cancelled'; scans?: { name: string; type: string; base64: string }[] };
async function request<T>(path: string, session?: PhoneSession, data?: object): Promise<T> {
  const response = await fetch(ROOT + path, {
    method: data === undefined ? 'GET' : 'POST',
    cache: 'no-store',
    headers: { ...(session ? { Authorization: 'Bearer ' + session.desktopToken } : {}), ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('Local phone receiver is not available in this installation.');
  const value = await response.json();
  if (!response.ok) throw new Error(value.error ?? 'Could not connect to the receiver.');
  return value as T;
}
export async function listPhoneAddresses(): Promise<PhoneAddress[]> {
  if (!['localhost','127.0.0.1','[::1]'].includes(location.hostname) || location.protocol !== 'http:') return [];
  try { return (await request<{ addresses: PhoneAddress[] }>('addresses')).addresses; } catch { return []; }
}
export const startPhoneSession = (address: string) => request<PhoneSession>('start', undefined, { address });
export const pollPhoneSession = (session: PhoneSession) => request<PhoneReply>('status', session);
export const finishPhoneSession = (session: PhoneSession, saved: boolean) => request<PhoneReply>(saved ? 'saved' : 'cancel', session, {});
export function phoneScanFiles(reply: PhoneReply): File[] {
  if (reply.status !== 'received' || !reply.scans?.length || reply.scans.length > 10) throw new Error('Invalid received scan.');
  let total = 0;
  return reply.scans.map(item => {
    if (!['image/jpeg','image/png','image/webp'].includes(item.type) || item.base64.length > Math.ceil(5 * 1024 * 1024 / 3) * 4) throw new Error('Invalid received photo.');
    const decoded = atob(item.base64), bytes = Uint8Array.from(decoded, ch => ch.charCodeAt(0));
    total += bytes.length;
    if (!bytes.length || total > 16 * 1024 * 1024) throw new Error('Received scan exceeds transfer size.');
    return new File([bytes], item.name, { type: item.type });
  });
}
