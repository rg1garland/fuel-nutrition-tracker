export interface Mailer {
  send(to: string, subject: string, text: string): Promise<void>;
}

/** Sends through Resend's HTTP API. */
export function createResendMailer(opts: { apiKey: string; from: string; fetch?: typeof fetch }): Mailer {
  const f = opts.fetch ?? fetch;
  return {
    async send(to, subject, text) {
      const res = await f('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${opts.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: opts.from, to: [to], subject, text }),
      });
      if (!res.ok) throw new Error(`mail ${res.status}`);
    },
  };
}

/** For development: prints the message instead of sending it. */
export const consoleMailer: Mailer = {
  async send(to, subject, text) {
    console.log(`[mail to ${to}] ${subject}\n${text}`);
  },
};
