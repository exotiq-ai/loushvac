type Outcome = 'verified' | 'denied' | 'outage' | 'configuration';
const hosts = new Set(['loushvac303.com', 'www.loushvac303.com']);

export async function verifyContact(token: unknown, live: boolean): Promise<Outcome> {
  if (typeof token !== 'string' || !token || token.length > 2048 || /\s/.test(token)) return 'denied';
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || (live && /^[123]x0{12,}/.test(secret))) return 'configuration';
  const signal = AbortSignal.timeout(3000);
  let response: Response;
  try {
    response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', signal, redirect: 'error',
      body: new URLSearchParams({ secret, response: token }),
    });
  } catch (error) {
    return signal.aborted || error instanceof TypeError ? 'outage' : 'denied';
  }
  if (response.status >= 500) return 'outage';
  if (!response.ok) return 'denied';
  try {
    const result = await response.json();
    if (result?.success !== true) return 'denied';
    // The published test secret may omit action. Only a non-delivering local test can use it.
    if (!live && /^[123]x0{12,}/.test(secret) && !result.action) return 'verified';
    if (result.action !== 'contact' || (live && !hosts.has(result.hostname))) return 'denied';
    return 'verified';
  } catch {
    return signal.aborted ? 'outage' : 'denied';
  }
}
