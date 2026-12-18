// Donations: anyone (including Free users) can support SafeNg by bank transfer. Details can be changed with
// DONATE_* environment variables. Admins record received donations in /admin/donations.

import * as db from './db.js';

/** Where people send payment and donation receipts on WhatsApp. An admin can change it in /admin/payments. */
export const DEFAULT_RECEIPT_WHATSAPP = '+2347040835022';
export const receiptWhatsapp = () => db.get('meta', 'payAccount')?.whatsapp || process.env.PAY_WHATSAPP || DEFAULT_RECEIPT_WHATSAPP;

/**
 * Nigeria doesn't use IBANs: international donors send to the account number with the bank's SWIFT code.
 * Note: a naira account may not receive foreign-currency transfers; set DONATE_USD_ACCOUNT for a
 * domiciliary account if you have one.
 */
export function donateInfo() {
  return {
    bank: process.env.DONATE_BANK || 'GTBank (Guaranty Trust Bank)',
    accountNumber: process.env.DONATE_ACCOUNT_NUMBER || '0560715991',
    accountName: process.env.DONATE_ACCOUNT_NAME || 'Scitylana',
    swift: process.env.DONATE_SWIFT || 'GTBINGLA',
    usdAccount: process.env.DONATE_USD_ACCOUNT || undefined,
    whatsapp: receiptWhatsapp(),
    email: process.env.CONTACT_EMAIL || 'info@scitylanalimited.com',
  };
}
