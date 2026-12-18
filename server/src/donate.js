// Donations: anyone (including Free users) can support SafeNg by bank transfer. Details can be changed with
// DONATE_* environment variables. Admins record received donations in /admin/donations.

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
    whatsapp: process.env.PAY_WHATSAPP || undefined,
    email: process.env.CONTACT_EMAIL || 'info@scitylanalimited.com',
  };
}
