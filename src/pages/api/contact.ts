import type { APIRoute } from 'astro';
import { verifyContact } from '../../lib/turnstile-server.ts';
import { ContactFormSchema } from '../../lib/validation.ts';
import { sendLeadEmail, sendCustomerConfirmation } from '../../lib/resend.ts';
import { insertLead } from '../../lib/supabase.ts';


export const prerender = false;

const production = import.meta.env.LOUS_BUILD_CONTEXT === 'production';
const verificationError = (status: number) => Response.json({
  ok: false, conversionEligible: false, verificationFailed: true,
  error: "We couldn't verify this request. Please call (303) 949-8584.",
}, { status });

function redirectHtml(url: string): string {
  return `<!doctype html><html><head><meta http-equiv="refresh" content="0;url=${url}"></head><body><p>Redirecting… <a href="${url}">Click here</a>.</p></body></html>`;
}

async function hashIp(ip: string | null): Promise<string | undefined> {
  const salt = process.env.LEAD_IP_SALT;
  if (!ip || !salt) return undefined;
  const data = new TextEncoder().encode(`${ip}::${salt}`);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('').slice(0, 16);
}

export const POST: APIRoute = async ({ request }) => {
  // Only the production build on the public business hosts can contact delivery providers.
  const host = new URL(request.url).hostname;
  if (!production || !['loushvac303.com', 'www.loushvac303.com'].includes(host)) return verificationError(403);
  const now = Date.now();
  const ct = request.headers.get('content-type') || '';
  const isJson = ct.includes('application/json');

  let payload: unknown;
  try {
    if (isJson) {
      payload = await request.json();
    } else {
      const form = await request.formData();
      payload = Object.fromEntries(form.entries());
    }
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid request body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const parsed = ContactFormSchema.safeParse(payload);
  if (!parsed.success) {
    return new Response(JSON.stringify({
      ok: false,
      error: 'Please check the form and try again.',
      issues: parsed.error.flatten().fieldErrors,
    }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const check = await verifyContact(parsed.data['cf-turnstile-response'], production);
  if (check === 'configuration') return verificationError(503);
  if (check === 'denied') return verificationError(403);
  const verified = check === 'verified';
  const { name, phone, email, service, message, preferred_time, source_page } = parsed.data;
  const attribution = parsed.data.measurement_allowed === true && request.headers.get('Sec-GPC') !== '1'
    ? parsed.data.attribution : undefined;
  const enquiry_reference = crypto.randomUUID();
  const received_at = new Date(now).toISOString();
  const userAgent = request.headers.get('user-agent') || '';
  const ip_hash = await hashIp(request.headers.get('x-nf-client-connection-ip'));

  const emailRes = await sendLeadEmail({ unverified: !verified, name, phone, email, service, message, preferred_time, source_page, attribution, enquiry_reference, received_at });

  const dbRes = verified ? await insertLead({
    name, phone, email: email ?? null, service, message, preferred_time, source_page,
    attribution, enquiry_reference, received_at,
    user_agent: userAgent,
    ip_hash,
    email_sent: Boolean(emailRes.id) && !emailRes.error,
    notes: emailRes.error || undefined,
  }) : { id: undefined };

  const leadCaptured = Boolean(dbRes.id) || (Boolean(emailRes.id) && !emailRes.error);

  if (!leadCaptured) {
    if (!isJson) {
      return new Response(redirectHtml('/contact/?form=error'), {
        status: 303,
        headers: { 'Content-Type': 'text/html', 'Location': '/contact/?form=error' },
      });
    }
    return new Response(JSON.stringify({
      ok: false,
      error: "We couldn't deliver your message. Please call (303) 949-8584 directly.",
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (verified && email) await sendCustomerConfirmation({ name, email, service }).catch(() => {});

  if (!isJson) {
    return new Response(redirectHtml('/contact/thank-you/'), {
      status: 303,
      headers: { 'Content-Type': 'text/html', 'Location': '/contact/thank-you/' },
    });
  }

  return new Response(JSON.stringify({
    ok: true,
    conversionEligible: verified,
    leadId: dbRes.id,
    enquiryReference: enquiry_reference,
    message: 'Thanks — Lou’s team has received your request.',
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};

export const GET: APIRoute = () => new Response('Method Not Allowed', { status: 405 });
