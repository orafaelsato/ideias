import { handle } from './handler.ts';

Deno.serve((req) =>
  handle(req, {
    RESEND_API_KEY: Deno.env.get('RESEND_API_KEY') ?? '',
    ADMIN_EMAIL: Deno.env.get('ADMIN_EMAIL') ?? '',
    WEBHOOK_SECRET: Deno.env.get('WEBHOOK_SECRET') ?? '',
  })
);
