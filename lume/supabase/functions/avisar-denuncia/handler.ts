// Tells the owner a report arrived. The e-mail carries no names, reasons or
// messages: the owner reads those in the Supabase dashboard.
export type Env = { RESEND_API_KEY: string; ADMIN_EMAIL: string; WEBHOOK_SECRET: string };

export const SUBJECT = 'Nova denúncia no Lume';
export const TEXT = 'Nova denúncia no Lume. Abra o painel do Supabase.';

export async function handle(req: Request, env: Env, send: typeof fetch = fetch): Promise<Response> {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  if (!env.WEBHOOK_SECRET || req.headers.get('x-webhook-secret') !== env.WEBHOOK_SECRET) {
    return new Response('unauthorized', { status: 401 });
  }
  // The webhook body is deliberately never read.
  const res = await send('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Lume <onboarding@resend.dev>',
      to: [env.ADMIN_EMAIL],
      subject: SUBJECT,
      text: TEXT,
    }),
  });
  return res.ok ? new Response('ok') : new Response('send failed', { status: 502 });
}
