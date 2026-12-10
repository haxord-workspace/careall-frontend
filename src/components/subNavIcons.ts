/**
 * Presentation-only: which small icon (keyed into icons.tsx's icon set) a sidebar
 * sub-item shows instead of the plain dot marker. Keyed by route path first, with a
 * label fallback for items reached by query string. Unmapped items keep the dot.
 */
const BY_PATH: Record<string, string> = {
  '/staff/candidates': 'users',
  '/staff/candidates/new': 'plus',
  '/staff/private-requests': 'lock',
  '/staff/cv-templates': 'doc',
  '/staff/agents': 'briefcase',
  '/staff/processing': 'clip',
  '/staff/costs': 'money',
  '/staff/guarantee': 'shield',
  '/staff/settings': 'building',
  '/staff/settings/lists': 'globe',
  '/staff/settings/users': 'user',
  '/staff/settings/periods': 'calendar',
  '/staff/settings/locks': 'lock',
  '/staff/accounting/vouchers': 'doc',
  '/staff/accounting/vouchers?group=receipt': 'money',
  '/staff/accounting/vouchers?group=payment': 'bank',
  '/staff/accounting/vouchers?group=contra': 'swap',
  '/staff/accounting/vouchers?group=journal': 'book',
  '/staff/accounting/reports/trial-balance': 'chart',
  '/staff/accounting/reports/profit-loss': 'chart',
  '/staff/accounting/reports/balance-sheet': 'doc',
  '/staff/accounting/reports/candidate-wise': 'user',
  '/staff/accounting/reports/client-wise': 'building',
};

const BY_LABEL: Record<string, string> = {
  'All candidates': 'users',
  'Add candidate': 'plus',
  'Private requests': 'lock',
  'CV templates': 'doc',
  Agents: 'briefcase',
  'LMIS board': 'clip',
  'Candidate costs': 'money',
  'Guarantee cases': 'shield',
  'Company and tax': 'building',
  'Countries and skills': 'globe',
  'Users and roles': 'user',
  'Accounting periods': 'calendar',
  'Editing locks': 'lock',
  'All vouchers': 'doc',
  Receipts: 'money',
  Payments: 'bank',
  Contra: 'swap',
  Journal: 'book',
  'Trial balance': 'chart',
  'Profit and loss': 'chart',
  'Balance sheet': 'doc',
  'Candidate-wise': 'user',
  'Client-wise': 'building',
};

/** Returns an icons.tsx key for a sub-item, or null to keep the dot. */
export function subNavIcon(to: string, label: string): string | null {
  return BY_PATH[to] ?? BY_LABEL[label] ?? null;
}
