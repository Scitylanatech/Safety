// SMS delivery. Pick a provider with SMS_PROVIDER = console | termii | twilio.
// "console" only logs messages, which is handy for local development.

const provider = (process.env.SMS_PROVIDER || 'console').toLowerCase();

/** Normalise Nigerian numbers to international format: 08031234567 -> 2348031234567 */
export function toInternational(phone) {
  let p = String(phone).replace(/[^\d+]/g, '');
  if (p.startsWith('+')) p = p.slice(1);
  if (p.startsWith('0') && p.length === 11) p = '234' + p.slice(1);
  return p;
}

async function sendTermii(to, body) {
  const res = await fetch('https://api.ng.termii.com/api/sms/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: process.env.TERMII_API_KEY,
      to,
      from: process.env.TERMII_SENDER_ID || 'SafeNg',
      sms: body,
      type: 'plain',
      // "dnd" delivers to numbers on Do-Not-Disturb, which matters for emergencies.
      channel: process.env.TERMII_CHANNEL || 'dnd',
    }),
  });
  if (!res.ok) throw new Error(`Termii ${res.status}: ${await res.text()}`);
}

async function sendTwilio(to, body) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: '+' + to, From: process.env.TWILIO_FROM, Body: body }),
  });
  if (!res.ok) throw new Error(`Twilio ${res.status}: ${await res.text()}`);
}

/** Send one message to many numbers. Resolves to the count that really went out (0 in console mode); never throws. */
export async function sendSms(numbers, body) {
  const results = await Promise.allSettled(
    numbers.map(async (n) => {
      const to = toInternational(n);
      if (provider === 'termii') return sendTermii(to, body);
      if (provider === 'twilio') return sendTwilio(to, body);
      console.log(`[sms:console] -> ${to}\n${body}\n`);
      return 'not-sent'; // console mode: logged only, nobody received it
    }),
  );
  results.forEach((r) => r.status === 'rejected' && console.error('[sms] failed:', r.reason?.message));
  return results.filter((r) => r.status === 'fulfilled' && r.value !== 'not-sent').length;
}
